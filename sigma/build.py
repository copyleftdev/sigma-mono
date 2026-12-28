"""Build installable desktop and web fonts from the outlines in this package."""

import argparse
from io import BytesIO
from .keys import load_key, public
from .manifest import desktop_list, PREFIX
from pathlib import Path
from fontTools import agl
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables.O_S_2f_2 import Panose
from . import mark
from .features import contextual
from .extended import extended, technical
from .terminal import terminal
from .latin import capitals, lowercase
from .symbols import figures, ascii_marks
from .pen import glyph, sk, join, stroke, ring, TOP, BOTTOM, CAP, XH, CELL

WEIGHTS = {
    300: ("Light", 66),
    400: ("Regular", 83),
    500: ("Medium", 95),
    600: ("SemiBold", 107),
    700: ("Bold", 119),
}
FAMILY = "Sigma Mono"
VERSION = "0.200"
ROOT = Path(__file__).resolve().parents[1]


def outline_set(w, italic):
    g = capitals(w) | lowercase(w, italic) | figures(w) | ascii_marks(w)
    g[" "] = sk.Path()
    extended(g, w)
    technical(g, w)
    g.update(terminal(w))
    g[".notdef"] = join(ring(56, 0, 544, 700, 55, 55, 0.85, 240), stroke(55, (161, 142), (439, 558)))
    return g


def build(weight, italic, label=mark.DEFAULT_MARK, *, key=None):
    weightname, w = WEIGHTS[weight]
    style = ("Italic" if weight == 400 else weightname + " Italic") if italic else weightname
    style_id = style.replace(" ", "")
    full = FAMILY + " " + style
    ps = FAMILY.replace(" ", "") + "-" + style_id
    fam = FAMILY if weight in (400, 700) else FAMILY + " " + weightname
    subfam = style if weight in (400, 700) else ("Italic" if italic else "Regular")
    outlines = outline_set(w, italic)
    cmap = {ord(c): agl.UV2AGL.get(ord(c), f"uni{ord(c):04X}") for c in outlines if len(c) == 1}
    named = {cmap[ord(c)] if len(c) == 1 else c: p for c, p in outlines.items()}
    op_shapes, fea = contextual(w, italic, cmap)
    order = [".notdef"] + [cmap[k] for k in sorted(cmap)]
    order += sorted(set(named).difference(order)) + list(op_shapes)
    if len(set(order)) != len(order):
        raise ValueError("Glyph name collision")
    upright = {
        name for cp, name in cmap.items() if 0x2500 <= cp < 0x25A0 or 0x2800 <= cp < 0x2900 or cp >= 0xE000
    }
    upright.update({".notdef", "underscore", "emdash"})
    glyphs = {n: glyph(p, italic and n not in upright) for n, p in named.items()}
    glyphs.update({n: glyph(p) for n, p in op_shapes.items()})
    fb = FontBuilder(1000, isTTF=True)
    fb.font.recalcTimestamp = False
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({n: (CELL, getattr(v, "xMin", 0)) for n, v in glyphs.items()})
    fb.setupHorizontalHeader(
        ascent=TOP, descent=BOTTOM, lineGap=0, caretSlopeRise=1000, caretSlopeRun=158 if italic else 0
    )
    fb.setupNameTable(
        dict(
            familyName=fam,
            styleName=subfam,
            fullName=full,
            uniqueFontIdentifier=f"{VERSION};SGMA;{ps}",
            psName=ps,
            version="Version " + VERSION,
            typographicFamily=FAMILY,
            typographicSubfamily=style,
            description="Fixed-pitch coding typeface with cell-preserving operator forms.",
        )
    )
    panose = Panose()
    panose.bFamilyType = 2
    panose.bSerifStyle = 11
    panose.bProportion = 9
    panose.bWeight = {300: 4, 400: 5, 500: 6, 600: 7, 700: 8}[weight]
    flags = 128 | (1 if italic else 0) | (32 if weight == 700 else 0)
    fb.setupOS2(
        version=4,
        usWeightClass=weight,
        usWidthClass=5,
        panose=panose,
        fsType=0,
        fsSelection=flags | (64 if flags == 128 else 0),
        achVendID="SGMA",
        sxHeight=XH,
        sCapHeight=CAP,
        sTypoAscender=TOP,
        sTypoDescender=BOTTOM,
        sTypoLineGap=0,
        usWinAscent=TOP,
        usWinDescent=-BOTTOM,
        yStrikeoutPosition=300,
        yStrikeoutSize=round(w * 0.81),
    )
    fb.setupPost(
        isFixedPitch=1,
        italicAngle=-9 if italic else 0,
        underlinePosition=-147,
        underlineThickness=round(w * 0.81),
    )
    fb.setupHead(
        fontRevision=float(VERSION),
        created=3807648000,
        modified=3807648000,
        macStyle=(2 if italic else 0) | (1 if weight == 700 else 0),
    )
    addOpenTypeFeaturesFromString(fb.font, fea)
    # Finalize computed table fields before committing to the font contents.
    raw = BytesIO()
    fb.font.save(raw)
    font = TTFont(raw, recalcTimestamp=False)
    mark.embed(font, mark.fingerprint(label), key or load_key(None))
    return ps, font


def export(target, label, key):
    for weight in WEIGHTS:
        for italic in (False, True):
            name, font = build(weight, italic, label, key=key)
            for ext in ("ttf", "woff2"):
                path = target / ext / (name + "." + ext)
                path.parent.mkdir(parents=True, exist_ok=True)
                font.flavor = None if ext == "ttf" else ext
                font.save(path)
                with TTFont(path) as loaded:
                    stamp, count = mark.verify(loaded, label, pin=public(key))
            print(
                f"{name:30} {len(font.getBestCmap())} codepoints, {len(font.getGlyphOrder())} glyphs, {count} carrier bits"
            )
    (target / "SIGNER.pub").write_text(public(key).hex() + "\n")
    (target / "DESKTOP.sig").write_bytes(key.sign(PREFIX + desktop_list(target, stamp)))
    print("Verified both formats ·", stamp)
    print("Public key", public(key).hex())


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--mark", default=mark.DEFAULT_MARK, help="Non-sensitive personal label")
    cli.add_argument("--out", type=Path, default=ROOT / "dist")
    cli.add_argument("--key", type=Path, help="Encrypted SigmaKey2 file. Defaults to a fresh one-time key.")
    args = cli.parse_args()
    try:
        export(args.out, args.mark, load_key(args.key))
    except (OSError, ValueError) as exc:
        cli.error(str(exc))
