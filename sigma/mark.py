"""Version 2. Recoverable Ed25519 records stored in the outlines, without a private font table."""

from dataclasses import dataclass
from hashlib import sha256
from struct import pack
from unicodedata import normalize

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from reedsolo import RSCodec, ReedSolomonError

from .legacy import carriers, contours, DEFAULT_MARK as DEFAULT_MARK
from .keys import public

MAGIC = b"SM02"
DOMAIN = b"Sigma Mono/outline/v2\0"
BODY_SIZE = 164
BANDS = ("Latin", "Symbols", "Braille", "Other")
PARITY = (52, 40, 84)
CODECS = tuple(RSCodec(n) for n in PARITY)
SHIFTS = (0, 47, 99)
TABLES = ("GSUB", "OS/2", "cmap", "head", "hhea", "hmtx", "maxp", "name", "post")
REQUIRED = set(TABLES) | {"glyf", "loca"}


def fingerprint(label):
    text = normalize("NFC", label.strip())
    if not text:
        raise ValueError("The mark must contain non-whitespace text")
    return sha256(b"SigmaID2" + text.encode("utf-8")).digest()


def groups(font):
    """Address independent strips by Unicode rather than order in the glyph array."""
    result = [[], [], [], []]
    seen = set()
    for cp, name in sorted(font.getBestCmap().items()):
        if name in seen:
            continue
        if 32 <= cp < 384:
            band = 0
        elif 384 <= cp < 0x2800:
            band = 1
        elif 0x2800 <= cp < 0x2900:
            band = 2
        else:
            continue
        result[band].append(name)
        seen.add(name)
    result[3] = [n for n in font.getGlyphOrder() if n not in seen]
    return result


def glyph_record(glyph):
    """Canonical curve data includes every coordinate, regardless of the chosen start."""
    if glyph.isComposite() or getattr(getattr(glyph, "program", None), "getBytecode", lambda: b"")():
        raise ValueError("Expected simple unhinted Sigma Mono outlines")
    out = bytearray(pack(">H", glyph.numberOfContours))
    if glyph.numberOfContours:
        out.extend(pack(">hhhh", glyph.xMin, glyph.yMin, glyph.xMax, glyph.yMax))
    for span in contours(glyph):
        first = carriers(glyph, span)[0][0]
        seq = list(zip(glyph.coordinates[span], glyph.flags[span]))
        out.extend(pack(">H", len(seq)))
        for (x, y), flag in seq[first:] + seq[:first]:
            if flag & ~1:
                raise ValueError("Unexpected glyph flag")
            out.extend(pack(">hhB", x, y, flag))
    return out


def content_digest(font):
    """Bind geometry, mapping, names, metrics, features and the family metadata."""
    if set(font.keys()) - {"GlyphOrder"} != REQUIRED:
        raise ValueError("Unexpected or missing font tables")
    h = sha256(b"Sigma Mono/content/v2\0")
    for tag in TABLES:
        data = bytearray(font.getTableData(tag))
        if tag == "head":
            # Exclude only container-specific fields and modification time.
            data[8:12] = bytes(4)
            data[16] &= 0xF7
            data[28:36] = bytes(8)
            data[50:52] = bytes(2)
        h.update(tag.encode() + pack(">I", len(data)) + data)
    for name in font.getGlyphOrder():
        h.update(glyph_record(font["glyf"][name]))
    return h.digest()


@dataclass(frozen=True)
class Record:
    signer: bytes
    mark: bytes
    digest: bytes
    signature: bytes

    def payload(self):
        return MAGIC + self.signer + self.mark + self.digest

    def encode(self):
        return self.signature + self.payload()

    @classmethod
    def sign(cls, key, stamp, digest):
        message = MAGIC + public(key) + stamp + digest
        return cls(public(key), stamp, digest, key.sign(DOMAIN + message))

    @classmethod
    def decode(cls, raw):
        if len(raw) != BODY_SIZE or raw[64:68] != MAGIC:
            raise ValueError("Invalid provenance record")
        record = cls(raw[68:100], raw[100:132], raw[132:], raw[:64])
        try:
            Ed25519PublicKey.from_public_bytes(record.signer).verify(
                record.signature, DOMAIN + record.payload()
            )
        except InvalidSignature as exc:
            raise ValueError("Ed25519 signature failed") from exc
        return record


def mask(band):
    # Public decorrelation pattern. Confidentiality is not a property of this encoding.
    return sha256(b"Sigma Mono/band/v2" + bytes([band])).digest()


def bit_string(data):
    return "".join(format(b, "08b") for b in data)


def streams(record):
    packet = record.encode()
    output = []
    for i in range(4):
        if i == 3:
            block = packet
        else:
            split = SHIFTS[i]
            block = CODECS[i].encode(packet[split:] + packet[:split])
        pattern = mask(i)
        output.append(bit_string(bytes(x ^ pattern[j % 32] for j, x in enumerate(block))))
    return output


def cells(font, names):
    for name in names:
        glyph = font["glyf"][name]
        if glyph.isComposite():
            raise ValueError("Unexpected composite glyph")
        for span in contours(glyph):
            positions, width = carriers(glyph, span)
            yield glyph, span, positions, width


def embed(font, stamp, key):
    record = Record.sign(key, stamp, content_digest(font))
    for band, (names, bits) in enumerate(zip(groups(font), streams(record))):
        cursor = 0
        for glyph, span, positions, width in cells(font, names):
            index = cursor % len(bits)
            offset = positions[int((bits + bits)[index : index + width], 2)]
            for seq in (glyph.coordinates, glyph.flags):
                data = seq[span]
                seq[span] = data[offset:] + data[:offset]
            cursor += width
        if band < 3 and cursor < len(bits):
            raise ValueError(f"Insufficient capacity in {BANDS[band]}")
    return record


def extract_bits(font, names):
    bits = []
    for _, _, positions, width in cells(font, names):
        if 0 not in positions or positions.index(0) >= 1 << width:
            bits.append("?" * width)
        else:
            bits.append(format(positions.index(0), f"0{width}b"))
    return "".join(bits)


def decode_strip(i, bits):
    size = BODY_SIZE + PARITY[i]
    if len(bits) < size * 8:
        raise ValueError("Incomplete band")
    chunks = [bits[j * 8 : j * 8 + 8] for j in range(size)]
    erasures = [j for j, s in enumerate(chunks) if "?" in s]
    pattern = mask(i)
    code = bytes(int(s.replace("?", "0"), 2) ^ pattern[j % 32] for j, s in enumerate(chunks))
    data, _, errors = CODECS[i].decode(code, erase_pos=erasures)
    n = SHIFTS[i]
    return Record.decode(bytes(data[-n:] + data[:-n])), len(errors)


@dataclass(frozen=True)
class Report:
    record: Record
    capacity: int
    recovered: tuple
    damage: int
    unchanged: bool


def inspect(font, *, pin=None, label=None, recover=False):
    """Recovery authenticates the historical record only. Strict checks also bind the present font."""
    sections = groups(font)
    bits = []
    records = {}
    for i, names in enumerate(sections):
        try:
            data = extract_bits(font, names)
        except ValueError:
            data = ""
        bits.append(data)
        if i == 3:
            continue
        try:
            rec, errors = decode_strip(i, data)
        except (ValueError, ReedSolomonError, IndexError, ZeroDivisionError):
            continue
        records.setdefault(rec, []).append((BANDS[i], errors))
    if not records:
        raise ValueError("No valid signed v2 record recovered")
    if len(records) != 1:
        raise ValueError("Conflicting signed records across bands")
    record, hits = next(iter(records.items()))
    if pin is not None and record.signer != pin:
        raise ValueError("Signer differs from the trusted public key")
    if label is not None and fingerprint(label) != record.mark:
        raise ValueError("The supplied label does not match")
    damage = sum(
        x != expected[j % len(expected)]
        for data, expected in zip(bits, streams(record))
        for j, x in enumerate(data)
    )
    try:
        same = content_digest(font) == record.digest
    except ValueError:
        same = False
    intact = same and not damage and len(hits) == 3 and all(bits)
    if not recover and not intact:
        raise ValueError("Font content or watermark changed. Use --recover to inspect the signed record.")
    return Report(record, sum(map(len, bits)), tuple(hits), damage, intact)


def verify(font, label=None, *, pin=None):
    info = inspect(font, label=label, pin=pin)
    return info.record.mark.hex(), info.capacity
