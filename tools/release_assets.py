"""Assemble public downloads from the signed v0.2 files, without any private key."""

from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from shutil import copyfile
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from sigma.keys import public_pin
from sigma.manifest import verify_archive, listing
from sigma.mark import inspect
from fontTools.ttLib import TTFont
from standalone import build as bundle_story


def assemble(out):
    dist, docs = ROOT / "dist", ROOT / "docs"
    out.mkdir(parents=True, exist_ok=True)
    pin = public_pin(dist / "SIGNER.pub")
    archive = docs / "SigmaMono-v0.2.zip"
    verify_archive(archive, pin)
    fonts = {}
    with ZipFile(archive) as source:
        for parent in ["ttf", "woff2"]:
            paths = sorted((dist / parent).glob("SigmaMono-*." + parent))
            if len(paths) != 10:
                raise ValueError("Expected ten styles")
            for path in paths:
                data = path.read_bytes()
                if data != source.read("SigmaMono/" + parent + "/" + path.name):
                    raise ValueError(f"{path.name} differs from the signed release")
                with TTFont(path) as font:
                    record = inspect(font, label="sigma-font", pin=pin).record
                if parent == "ttf":
                    fonts[path.name] = data
                elif data != (docs / "fonts" / path.name).read_bytes():
                    raise ValueError("Web fonts are out of sync")
    fonts["SIGNER.pub"] = (dist / "SIGNER.pub").read_bytes()
    fonts["FINGERPRINT.txt"] = (record.mark.hex() + "\n").encode()
    fonts["SHA256SUMS"] = listing(fonts)
    fonts["SHA256SUMS.sig"] = (dist / "DESKTOP.sig").read_bytes()
    desktop = out / "SigmaMono-Desktop-v0.2.zip"
    with ZipFile(desktop, "w") as z:
        for name, data in fonts.items():
            info = ZipInfo(name, (2026, 12, 28, 0, 0, 0))
            info.external_attr = 0o100644 << 16
            z.writestr(info, data, compress_type=ZIP_DEFLATED)
    verify_archive(desktop, pin)
    assets = [desktop]
    for src, name in [
        (archive, archive.name),
        (docs / "studio.html", "SigmaMono-Studio.html"),
        (dist / "SIGNER.pub", "SIGNER.pub"),
    ]:
        assets.append(copyfile(src, out / name))
    story = out / "SigmaMono-Story.html"
    bundle_story(story)
    assets.append(story)
    (out / "SHA256SUMS.txt").write_text(
        "".join(
            f"{sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in sorted(assets)
        )
    )


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    assemble(parser.parse_args().output)
