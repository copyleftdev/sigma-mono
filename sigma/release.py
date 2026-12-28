"""Package a built family, web stylesheet, offline proof and sources."""

import argparse
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

from fontTools.ttLib import TTFont

from .build import ROOT, export
from .keys import public, load_key
from .manifest import PREFIX, check_signature, verify_archive, listing
from .mark import inspect, DEFAULT_MARK
from .proof import proof


def web_css(folder):
    rules = []
    for path in sorted((folder / "woff2").glob("SigmaMono-*.woff2")):
        with TTFont(path) as t:
            rules.append(f"""@font-face {{
  font-family: "Sigma Mono";
  font-style: {"italic" if t["post"].italicAngle else "normal"};
  font-weight: {t["OS/2"].usWeightClass};
  font-display: swap;
  src: url("./woff2/{path.name}") format("woff2");
}}
""")
    (folder / "SigmaMono.css").write_text("\n".join(rules))


def package(folder, key=None):
    binaries = [
        *sorted((folder / "ttf").glob("SigmaMono-*.ttf")),
        *sorted((folder / "woff2").glob("SigmaMono-*.woff2")),
    ]
    checks = set()
    styles = {}
    pin = bytes.fromhex((folder / "SIGNER.pub").read_text().strip())
    if key is not None and public(key) != pin:
        raise ValueError("Release signer differs from font signer")
    for p in binaries:
        with TTFont(p) as t:
            record = inspect(t, pin=pin).record
            checks.add(record.mark.hex())
            if styles.setdefault(p.stem, record) != record or t["name"].getDebugName(6) != p.stem:
                raise ValueError("Mismatched style pair")
    if len(binaries) != 20 or len(checks) != 1 or len(styles) != 10:
        raise ValueError("Expected 20 binaries with one fingerprint")
    proof(folder)
    web_css(folder)
    payload = {p.relative_to(folder).as_posix(): p.read_bytes() for p in binaries}
    for name in ["SigmaMono.html", "SigmaMono.css", "SIGNER.pub", "DESKTOP.sig"]:
        payload[name] = (folder / name).read_bytes()
    for name in [
        "requirements.txt",
        "README.md",
        "PROVENANCE.md",
        "PRODUCT.md",
        "DESIGN.md",
        ".impeccable/design.json",
    ]:
        if (ROOT / name).is_file():
            payload[name] = (ROOT / name).read_bytes()
    for source in ["sigma", "tests", "specimen"]:
        for path in sorted((ROOT / source).glob("*")):
            if path.is_file() and path.suffix in (".py", ".css", ".html", ".js"):
                payload[path.relative_to(ROOT).as_posix()] = path.read_bytes()
    payload["FINGERPRINT.txt"] = (checks.pop() + "\n").encode()
    payload["SHA256SUMS"] = listing(payload)
    if key is not None:
        payload["SHA256SUMS.sig"] = key.sign(PREFIX + payload["SHA256SUMS"])
    else:
        sig = folder / "SHA256SUMS.sig"
        if not sig.exists():
            raise ValueError("Use --build to sign a new release or pass the original --key")
        payload["SHA256SUMS.sig"] = sig.read_bytes()
    check_signature(pin, payload["SHA256SUMS"], payload["SHA256SUMS.sig"])
    for name in ("SHA256SUMS", "SHA256SUMS.sig"):
        (folder / name).write_bytes(payload[name])
    with ZipFile(folder / "SigmaMono.zip", "w") as z:
        for name, data in payload.items():
            entry = ZipInfo("SigmaMono/" + name, (2026, 12, 28, 0, 0, 0))
            entry.external_attr = 0o100644 << 16
            z.writestr(entry, data, compress_type=ZIP_DEFLATED)
    verify_archive(folder / "SigmaMono.zip", pin)
    print(folder / "SigmaMono.zip")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out", type=Path, default=ROOT / "dist")
    cli.add_argument("--key", type=Path, help="Encrypted .sigmakey file")
    cli.add_argument("--build", action="store_true", help="Build and sign fonts and archive together")
    cli.add_argument("--mark", help="Public handle for --build")
    args = cli.parse_args()
    if args.mark is not None and not args.build:
        cli.error("--mark requires --build")
    try:
        key = load_key(args.key) if args.build or args.key else None
        if args.build:
            export(args.out, args.mark if args.mark is not None else DEFAULT_MARK, key)
        package(args.out, key)
    except (ValueError, OSError) as exc:
        cli.error(str(exc))
