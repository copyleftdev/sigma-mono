from io import BytesIO
from zipfile import ZipFile

from fontTools import subset
from fontTools.ttLib import TTFont
import pytest

from sigma import keys, mark
from sigma.build import ROOT, build
from sigma.manifest import verify_archive, listing, PREFIX

REGULAR = ROOT / "dist/ttf/SigmaMono-Regular.ttf"


def sample():
    return TTFont(BytesIO(REGULAR.read_bytes()), recalcTimestamp=False)


def rotate(glyph, span, offset):
    for seq in (glyph.coordinates, glyph.flags):
        data = seq[span]
        seq[span] = data[offset:] + data[:offset]


def test_pinned_key():
    key = keys.load_key(None)
    _, t = build(400, False, key=key)
    result = mark.inspect(t, pin=keys.public(key))
    assert result.record.signer == keys.public(key)
    with pytest.raises(ValueError, match="trusted public key"):
        mark.inspect(t, pin=keys.public(keys.load_key(None)))
    bad = bytearray(result.record.encode())
    bad[101] ^= 1
    with pytest.raises(ValueError, match="signature failed"):
        mark.Record.decode(bytes(bad))


def test_protected_key():
    key = keys.load_key(None)
    password = "Test only. No real credentials."
    locked = keys.protect(key, password)
    assert len(locked) == 133
    assert locked != keys.protect(key, password)
    assert keys.public(keys.unlock(locked, password)) == keys.public(key)
    assert key.private_bytes_raw() not in locked
    with pytest.raises(ValueError, match="Incorrect"):
        keys.unlock(locked, "no")
    with pytest.raises(ValueError, match="Incorrect"):
        keys.unlock(locked[:43] + bytes([locked[43] ^ 1]) + locked[44:], password)


@pytest.mark.parametrize("section", range(3))
def test_real_subset_recovers_signed_record(section):
    t = sample()
    original = mark.inspect(t)
    ss = subset.Subsetter()
    ss.populate(unicodes=[range(32, 384), range(384, 0x2800), range(0x2800, 0x2900)][section])
    ss.subset(t)
    out = BytesIO()
    t.save(out)
    with TTFont(out) as f:
        with pytest.raises(ValueError, match="changed"):
            mark.inspect(f)
        result = mark.inspect(f, pin=original.record.signer, recover=True)
        assert result.recovered == ((mark.BANDS[section], 0),)
        assert result.record == original.record
        assert not result.unchanged


def test_displaced_points_in_all_three_bands():
    t = sample()
    original = mark.inspect(t)
    for names in mark.groups(t)[:3]:
        for i, (glyph, span, positions, width) in enumerate(mark.cells(t, names)):
            if i == 10:
                break
            rotate(glyph, span, positions[positions.index(0) ^ 1])
    report = mark.inspect(t, recover=True)
    assert report.record == original.record and report.damage == 30
    assert not report.unchanged
    assert len(report.recovered) == 3 and all(errors > 0 for name, errors in report.recovered)
    with pytest.raises(ValueError, match="changed"):
        mark.inspect(t)


@pytest.mark.parametrize("section", range(3))
def test_correction_budget(section):
    record = mark.inspect(sample()).record
    code = bytearray(int(mark.streams(record)[section], 2).to_bytes(164 + mark.PARITY[section], "big"))
    n = mark.PARITY[section] // 2
    for i in range(n):
        code[i * 4] ^= 0x39
    assert mark.decode_strip(section, mark.bit_string(code)) == (record, n)


@pytest.mark.parametrize("edit", ["outline", "space", "mapping", "ligatures", "name", "alt", "metadata"])
def test_strict_content_binding(edit):
    t = sample()
    old = mark.inspect(t)
    if edit == "outline":
        g = t["glyf"]["A"]
        x, y = g.coordinates[1]
        g.coordinates[1] = (x + 1, y)
    elif edit == "space":
        t["hmtx"]["space"] = (599, 0)
    elif edit == "mapping":
        t["cmap"].tables[0].cmap[65] = "B"
    elif edit == "ligatures":
        t["GSUB"].table.FeatureList.FeatureRecord[0].Feature.LookupListIndex = []
    elif edit == "name":
        t["name"].setName("Other Mono", 1, 3, 1, 0x409)
    elif edit == "alt":
        g = t["glyf"]["a.alt"]
        x, y = g.coordinates[3]
        g.coordinates[3] = (x + 2, y)
    else:
        t["OS/2"].usWeightClass = 700
    with pytest.raises(ValueError):
        mark.inspect(t)
    report = mark.inspect(t, recover=True)
    assert not report.unchanged and report.record == old.record


def test_conflicting_bands():
    a, b = sample(), sample()
    mark.embed(b, mark.fingerprint("another family"), keys.load_key(None))
    for n in mark.groups(b)[2]:
        a["glyf"][n] = b["glyf"][n]
    with pytest.raises(ValueError, match="Conflicting"):
        mark.inspect(a, recover=True)


def test_release_signature(tmp_path):
    key = keys.load_key(None)
    pin = keys.public(key)
    payload = {"SIGNER.pub": (pin.hex() + "\n").encode(), "demo.ttf": REGULAR.read_bytes()}
    manifest = listing(payload)
    payload["SHA256SUMS"] = manifest
    payload["SHA256SUMS.sig"] = key.sign(PREFIX + manifest)
    path = tmp_path / "example.zip"

    def write():
        with ZipFile(path, "w") as z:
            for name, data in payload.items():
                z.writestr(name, data)

    write()
    assert verify_archive(path, pin) == 2
    with pytest.raises(ValueError):
        verify_archive(path, keys.public(keys.load_key(None)))
    payload["demo.ttf"] += b"x"
    write()
    with pytest.raises(ValueError, match="checksum"):
        verify_archive(path, pin)
    payload["SHA256SUMS"] = listing(
        {name: data for name, data in payload.items() if not name.startswith("SHA256")}
    )
    write()
    with pytest.raises(ValueError, match="signature"):
        verify_archive(path, pin)
