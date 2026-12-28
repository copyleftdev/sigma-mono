"""Verify a release archive before extracting any files."""

from hashlib import sha256
from pathlib import PurePosixPath
from zipfile import ZipFile
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

PREFIX = b"Sigma Mono/archive/v2\0"


def check_signature(pin, manifest, signature):
    try:
        Ed25519PublicKey.from_public_bytes(pin).verify(signature, PREFIX + manifest)
    except InvalidSignature as exc:
        raise ValueError("Release signature does not match trusted key") from exc


def verify_archive(path, pin):
    if pin is None:
        raise ValueError("Archive verification needs a trusted --public-key")
    with ZipFile(path) as z:
        names = set(z.namelist())
        if len(z.infolist()) != len(names) or sum(i.file_size for i in z.infolist()) > 64 * 1024 * 1024:
            raise ValueError("Duplicate entries or oversized archive")
        if any((i.external_attr >> 16) & 0o170000 not in (0, 0o100000) for i in z.infolist()):
            raise ValueError("Unexpected archive entry type")
        root = "SigmaMono/" if "SigmaMono/SHA256SUMS" in names else ""
        manifest = z.read(root + "SHA256SUMS")
        sig = z.read(root + "SHA256SUMS.sig")
        check_signature(pin, manifest, sig)
        if z.read(root + "SIGNER.pub") != (pin.hex() + "\n").encode():
            raise ValueError("Public key file mismatch")
        expected = {root + "SHA256SUMS", root + "SHA256SUMS.sig"}
        for line in manifest.decode("utf-8").splitlines():
            h, name = line.split("  ", 1)
            entry = PurePosixPath(name)
            if (
                entry.is_absolute()
                or ".." in entry.parts
                or "\\" in name
                or ":" in name
                or str(entry) != name
                or root + name in expected
            ):
                raise ValueError("Invalid manifest path")
            expected.add(root + name)
            if sha256(z.read(root + name)).hexdigest() != h:
                raise ValueError(f"File checksum mismatch for {name}")
        if expected != names or root + "SIGNER.pub" not in expected:
            raise ValueError("Unlisted or missing release files")
        return len(expected) - 2


def listing(files):
    return "".join(f"{sha256(data).hexdigest()}  {name}\n" for name, data in sorted(files.items())).encode()


def desktop_list(folder, mark):
    files = {p.name: p.read_bytes() for p in (folder / "ttf").glob("SigmaMono-*.ttf")}
    files["SIGNER.pub"] = (folder / "SIGNER.pub").read_bytes()
    files["FINGERPRINT.txt"] = (mark + "\n").encode()
    return listing(files)
