"""Export the signed Regular glyph, binary record and updated studio without rebuilding the release."""

from pathlib import Path
import sys, json, shutil
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

src = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(src))
from sigma import mark
from sigma.proof import proof

release = src / "dist"
out = src / "docs"
(out / "fonts").mkdir(exist_ok=True, parents=True)
for f in (release / "woff2").glob("*.woff2"):
    shutil.copy(f, out / "fonts" / f.name)
proof(release, out / "studio.html")
# The published ZIP has its own archive signature. Never replace it with a local build.

f = TTFont(release / "ttf/SigmaMono-Regular.ttf")
g = f["glyf"]["g"]
contours = [
    [[x, y, int(flag) & 1] for (x, y), flag in zip(g.coordinates[s], g.flags[s])]
    for s in mark.contours(g)
]
pen = SVGPathPen(f.getGlyphSet())
f.getGlyphSet()["g"].draw(pen)
bits = mark.extract_bits(f, ["g"])
r = mark.inspect(f).record
assert (
    r.signer.hex() == (release / "SIGNER.pub").read_text().strip() and bits == "0111011"
)
data = dict(
    path=pen.getCommands(),
    contours=contours,
    bits=bits,
    record=r.encode().hex(),
    domain=mark.DOMAIN.decode(),
)
(out / "regular.js").write_text(
    "// Extracted from Sigma Mono Regular v0.2 by tools/export_site.py\nwindow.SIGMA="
    + json.dumps(data, separators=(",", ":"))
    + ";\n"
)
