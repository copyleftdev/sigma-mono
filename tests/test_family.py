from io import BytesIO

import freetype
import pytest
import uharfbuzz as hb
from fontTools.ttLib import TTFont

from sigma import mark
from sigma.build import build, WEIGHTS, ROOT
from sigma.features import operators
from sigma.keys import public_pin
from sigma.pen import CELL, TOP, BOTTOM

FILES = sorted((ROOT / "dist/ttf").glob("SigmaMono-*.ttf"))


def shape(font, s, **features):
    buf = hb.Buffer()
    buf.add_str(s)
    buf.guess_segment_properties()
    hb.shape(font, buf, features)
    assert len(buf.glyph_infos) == len(s)
    assert [i.cluster for i in buf.glyph_infos] == list(range(len(s)))
    assert all(p.x_advance == CELL and p.x_offset == 0 for p in buf.glyph_positions)
    return [font.glyph_to_string(i.codepoint) for i in buf.glyph_infos]


def test_inventory():
    assert len(FILES) == 2 * len(WEIGHTS)
    assert len(set(f.stem for f in FILES)) == len(FILES)


@pytest.mark.parametrize("path", FILES, ids=lambda f: f.stem)
def test_coverage_and_geometry(path):
    with TTFont(path) as t:
        cmap = t.getBestCmap()
        assert len(cmap) >= 954 and len(t.getGlyphOrder()) >= 1019
        for lo, hi in [(32, 127), (160, 384), (0x2500, 0x25A0), (0x2800, 0x2900)]:
            assert all(cp in cmap for cp in range(lo, hi))
        assert t["post"].isFixedPitch and t["OS/2"].panose.bProportion == 9
        assert {pair[0] for pair in t["hmtx"].metrics.values()} == {CELL}
        assert t["hhea"].ascent == TOP and t["hhea"].descent == BOTTOM
        for name in t.getGlyphOrder():
            glyph = t["glyf"][name]
            if glyph.numberOfContours:
                assert BOTTOM <= glyph.yMin < glyph.yMax <= TOP, name
                assert t["hmtx"][name][1] == glyph.xMin
            else:
                assert name in {cmap[cp] for cp in [32, 0xA0, 0x2800]}, name
        for c in "─━═":
            p = t["glyf"][cmap[ord(c)]]
            assert (p.xMin, p.xMax) == (0, CELL)
        for c in "│┃║":
            p = t["glyf"][cmap[ord(c)]]
            assert (p.yMin, p.yMax) == (BOTTOM, TOP)
        p = t["glyf"][cmap[0x2588]]
        assert set(p.coordinates) == {(0, TOP), (0, BOTTOM), (CELL, TOP), (CELL, BOTTOM)}


@pytest.mark.parametrize("path", FILES, ids=lambda f: f.stem)
def test_shaping(path):
    hb_font = hb.Font(hb.Face(path.read_bytes()))
    for seq in operators(83):
        joined = shape(hb_font, seq, calt=True)
        plain = shape(hb_font, seq, calt=False)
        assert all(g.startswith("op") for g in joined), seq
        assert [g.rsplit("_", 1)[-1] for g in joined] == list(map(str, range(len(seq))))
        assert len({g.split("_")[0] for g in joined}) == 1
        assert not any(g.startswith("op") for g in plain)
    assert shape(hb_font, "0", zero=True) == ["zero.slash"]
    assert shape(hb_font, "ali0", ss01=True, ss02=True, ss03=True, ss04=True) == [
        "a.alt",
        "l.alt",
        "i.alt",
        "zero.empty",
    ]
    shape(hb_font, "fn valid(x: u8) -> bool { x != 0 && x <= 42 }")


@pytest.mark.parametrize("path", FILES, ids=lambda f: f.stem)
def test_raster(path):
    face = freetype.Face(str(path))
    assert face.is_fixed_width
    for pixels in (11, 13, 16, 18, 24, 36):
        face.set_pixel_sizes(0, pixels)
        bitmaps = {}
        for cp in range(33, 127):
            face.load_char(chr(cp), freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
            bm = face.glyph.bitmap
            bitmaps[chr(cp)] = (bm.width, bm.rows, face.glyph.bitmap_top, bytes(bm.buffer))
            assert any(bm.buffer)
        for group in ("0Oo", "1Il|i!", "2Z", "5S", "8B", ".,:;", "{}[]()", "-_=", "'\"`"):
            assert len({bitmaps[c] for c in group}) == len(group)


@pytest.mark.parametrize("path", FILES, ids=lambda f: f.stem)
def test_signature(path):
    with TTFont(path) as t, TTFont(ROOT / "dist/woff2" / (path.stem + ".woff2")) as web:
        assert t.getGlyphOrder() == web.getGlyphOrder()
        pin = public_pin(ROOT / "dist/SIGNER.pub")
        a = mark.inspect(t, pin=pin)
        b = mark.inspect(web, pin=pin)
        assert a == b and a.unchanged and a.damage == 0
        assert a.capacity >= 5600
        assert a.recovered == (("Latin", 0), ("Symbols", 0), ("Braille", 0))
        assert "SIGM" not in t and "SIGM" not in web


def canonical(g):
    for span in mark.contours(g):
        first = mark.carriers(g, span)[0][0]
        pts = list(zip(g.coordinates[span], g.flags[span]))
        yield pts[first:] + pts[:first]


def test_personalization_preserves_all_outlines():
    personal = "My non-secret test label 123"
    _, a = build(400, False)
    _, b = build(400, False, personal)
    assert mark.verify(a)[0] != mark.verify(b, personal)[0]
    with pytest.raises(ValueError, match="does not match"):
        mark.verify(b, mark.DEFAULT_MARK)
    output = BytesIO()
    b.save(output)
    assert personal.encode() not in output.getvalue()
    assert a["hmtx"].metrics == b["hmtx"].metrics
    for name in a.getGlyphOrder():
        assert list(canonical(a["glyf"][name])) == list(canonical(b["glyf"][name])), name
    b["hmtx"]["space"] = (599, 0)
    with pytest.raises(ValueError, match="changed"):
        mark.verify(b)
    a["glyf"]["A"].coordinates[2] = (104, 134)
    with pytest.raises(ValueError):
        mark.verify(a)


@pytest.mark.parametrize("path", FILES, ids=lambda f: f.stem)
def test_opentype_sanitizer(path):
    import ots

    for binary in (path, ROOT / "dist/woff2" / (path.stem + ".woff2")):
        result = ots.sanitize(str(binary), capture_output=True)
        assert result.returncode == 0, result.stderr
