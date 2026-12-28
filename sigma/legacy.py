"""Read-only compatibility for legacy unsigned Sigma Mono v0.1 files."""

from hashlib import sha256
from struct import pack
from unicodedata import normalize


HEADER = b"SM01"
DEFAULT_MARK = "sigma-font"


def fingerprint(label):
    text = normalize("NFC", label.strip())
    if not text:
        raise ValueError("The mark must contain non-whitespace text")
    return sha256(b"SigmaID1" + text.encode()).digest()[:16]


def contours(glyph):
    start = 0
    for end in getattr(glyph, "endPtsOfContours", []):
        yield slice(start, end + 1)
        start = end + 1


def carriers(glyph, span):
    # Starting at another on-curve point traverses the same closed outline.
    # Sort by position, resolving ties by the full cyclic sequence.
    points = [(x, y, f & 1) for (x, y), f in zip(glyph.coordinates[span], glyph.flags[span])]
    candidates = [i for i, (_, _, on) in enumerate(points) if on]
    if len(candidates) < 2:
        raise ValueError("Degenerate contour, fewer than two on-curve points")
    candidates.sort(key=lambda i: points[i])
    if len(set(points[i] for i in candidates)) < len(candidates):
        candidates.sort(key=lambda i: points[i:] + points[:i])
    return candidates, len(candidates).bit_length() - 1


def tag(name, glyph, metrics, mark):
    # Separate receipts cover the metrics of inkless glyphs as well as ink.
    h = sha256(b"SigmaG01" + mark)
    h.update(name.encode() + b"\0" + pack(">Hh", *metrics))
    for span in contours(glyph):
        h.update(pack(">H", span.stop - span.start))
        for (x, y), f in zip(glyph.coordinates[span], glyph.flags[span]):
            h.update(pack(">hhB", x, y, f & 1))
    return h.digest()[:16]


def read_outline(font):
    """Recover a fingerprint using glyf only. Never consult names or SIGM."""
    bits = []
    for name in font.getGlyphOrder():
        glyph = font["glyf"][name]
        if glyph.isComposite():
            raise ValueError(f"Unexpected composite {name}")
        for span in contours(glyph):
            positions, width = carriers(glyph, span)
            if 0 not in positions or positions.index(0) >= 1 << width:
                raise ValueError(f"Invalid start point in {name}")
            bits.append(format(positions.index(0), f"0{width}b"))
    bits = "".join(bits)
    if len(bits) < 128 or bits[128:] != bits[:-128]:
        raise ValueError("Inconsistent or incomplete outline mark")
    return int(bits[:128], 2).to_bytes(16, "big"), len(bits)


def verify(font, label=None, outlines_only=False):
    mark, count = read_outline(font)
    if label is not None and mark != fingerprint(label):
        raise ValueError("The supplied label does not match")
    if not outlines_only:
        if "SIGM" not in font:
            raise ValueError("Missing SIGM receipts")
        data = font["SIGM"].data
        if not data.startswith(HEADER) or len(data) != 4 + 16 * len(font.getGlyphOrder()):
            raise ValueError("Invalid SIGM table")
        for i, name in enumerate(font.getGlyphOrder()):
            receipt = tag(name, font["glyf"][name], font["hmtx"][name], mark)
            if receipt != data[4 + 16 * i : 20 + 16 * i]:
                raise ValueError(f"Outline or metrics changed for {name}")
    return mark.hex(), count
