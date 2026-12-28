"""Verify signed fonts, recover a historical record or authenticate a complete ZIP release."""

from argparse import ArgumentParser
from zipfile import BadZipFile
from fontTools.ttLib import TTFont, TTLibError
from . import legacy, mark
from .keys import public_pin
from .manifest import verify_archive


def main():
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("files", nargs="+")
    cli.add_argument("--mark", help="Compare the public label to its SHA-256 fingerprint")
    cli.add_argument(
        "--public-key", help="Trusted raw Ed25519 public key as 64 hex digits or path to a .pub file"
    )
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument(
        "--recover", action="store_true", help="Recover a signed record even from a changed file"
    )
    mode.add_argument(
        "--archive",
        action="store_true",
        help="Check a ZIP against its signed manifest and trusted public key",
    )
    mode.add_argument("--legacy", action="store_true", help="Read an unsigned v0.1 fingerprint")
    cli.add_argument(
        "--outlines-only", action="store_true", help="v0.1 only. Ignore its private receipt table"
    )
    args = cli.parse_args()
    if args.outlines_only and not args.legacy:
        cli.error("Use --legacy --outlines-only for unsigned v0.1 files or --recover for v0.2")
    if args.legacy and args.public_key:
        cli.error("Legacy fonts have no signing key")
    if args.archive and (args.mark or not args.public_key):
        cli.error("Use --archive with --public-key and no --mark")
    try:
        pin = public_pin(args.public_key) if args.public_key else None
        for path in args.files:
            if args.archive:
                n = verify_archive(path, pin)
                print(f"{path}  VERIFIED ARCHIVE  {n} signed files")
                continue
            with TTFont(path, recalcTimestamp=False) as font:
                if args.legacy:
                    value, count = legacy.verify(font, args.mark, args.outlines_only)
                    print(f"{path}  UNSIGNED v0.1  {value}  {count} bits")
                    continue
                result = mark.inspect(font, label=args.mark, pin=pin, recover=args.recover)
                state = "INTACT" if result.unchanged else "RECORD RECOVERED ONLY · FILE CHANGED OR INCOMPLETE"
                print(f"{path}  {state}  {'trusted key matched' if pin else 'signer identity unconfirmed'}")
                print("  Ed25519", result.record.signer.hex())
                print("  Mark   ", result.record.mark.hex())
                print("  Content", result.record.digest.hex())
                print("  Bands  ", ", ".join(f"{name} ({n} bytes corrected)" for name, n in result.recovered))
    except (ValueError, OSError, KeyError, TTLibError, BadZipFile) as exc:
        cli.error(str(exc))


if __name__ == "__main__":
    main()
