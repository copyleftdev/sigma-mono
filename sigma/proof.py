"""Pack this project's exact font binaries into a standalone type proof."""

from base64 import b64encode
import json
import argparse
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from .build import ROOT, VERSION
from .mark import inspect, groups, mask, CODECS, SHIFTS
from .keys import ROUNDS
from .manifest import check_signature, desktop_list
from .features import operators


def proof(folder, output=None):
    sources = ROOT / "specimen"
    faces = []
    checks = set()
    project = None
    for path in sorted((folder / "ttf").glob("SigmaMono-*.ttf")):
        with TTFont(path) as font:
            record = inspect(font).record
            key = record.mark.hex()
            signer = record.signer.hex()
            address = [[font.getGlyphID(n) for n in band] for band in groups(font)]
            checks.add((key, signer, tuple(font.getGlyphOrder()), json.dumps(address)))
            faces.append(
                dict(
                    file=path.name,
                    digest=record.digest.hex(),
                    signature=record.signature.hex(),
                    weight=font["OS/2"].usWeightClass,
                    italic=bool(font["post"].italicAngle),
                    data=b64encode(path.read_bytes()).decode(),
                )
            )
            if path.stem == "SigmaMono-Regular":
                pen = SVGPathPen(font.getGlyphSet())
                font.getGlyphSet()["g"].draw(pen)
                initial_g = pen.getCommands()
                names = font.getGlyphOrder()
                cmap = {chr(i): font.getGlyphID(n) for i, n in font.getBestCmap().items()}
                project = key
    if len(faces) != 10 or len(checks) != 1 or not project:
        raise ValueError("Incomplete family")
    sig = (folder / "DESKTOP.sig").read_bytes()
    check_signature(bytes.fromhex(signer), desktop_list(folder, project), sig)
    data = dict(
        desktopSig=sig.hex(),
        faces=faces,
        glyphNames=names,
        cmap=cmap,
        project=project,
        operatorList=list(operators(83)),
        bands=address,
        projectSigner=signer,
        shifts=SHIFTS,
        rounds=ROUNDS,
        rsGenerators=[list(c.gen[c.nsym]) for c in CODECS],
        bandMasks=[list(mask(i)) for i in range(4)],
    )
    html = (sources / "template.html").read_text()
    for token, value in [
        ("VERSION", VERSION),
        ("INITIAL_G", initial_g),
        ("CSS", (sources / "proof.css").read_text()),
        ("DATA", "\n".join(f"const {k}={json.dumps(v)};" for k, v in data.items())),
        ("PERSONALIZE", (sources / "personalize.js").read_text()),
        ("SCRIPT", (sources / "proof.js").read_text()),
    ]:
        html = html.replace("{{" + token + "}}", value)
    (output or folder / "SigmaMono.html").write_text(html)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "dist")
    parser.add_argument("--output", type=Path, help="Write the studio separately from a signed release")
    args = parser.parse_args()
    proof(args.out, args.output)
