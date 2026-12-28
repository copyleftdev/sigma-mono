"""Ed25519 signing keys. Protected key backups are compatible with the offline studio."""

from getpass import getpass
from hashlib import pbkdf2_hmac
from pathlib import Path
import argparse
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

MAGIC = b"SigmaKey2"
ROUNDS = 1_000_000


def public(key):
    return key.public_key().public_bytes_raw()


def public_pin(value):
    """A public key is 32 raw bytes represented as 64 hexadecimal digits."""
    text = str(value).strip()
    if len(text) != 64 or not all(c in "0123456789abcdefABCDEF" for c in text):
        text = Path(value).read_text(encoding="ascii").strip()
    pin = bytes.fromhex(text)
    if len(pin) != 32:
        raise ValueError("Expected a 32-byte Ed25519 public key in hex")
    return pin


def derive(password, salt):
    return pbkdf2_hmac("sha256", password.encode(), salt, ROUNDS, dklen=32)


def protect(key, password):
    if len(password.strip()) < 14:
        raise ValueError("Use a long, unique passphrase of at least 14 characters")
    salt, nonce = os.urandom(16), os.urandom(12)
    header = MAGIC + salt + nonce + public(key)
    der = key.private_bytes(
        serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
    return header + AESGCM(derive(password, salt)).encrypt(nonce, der, header)


def unlock(data, password):
    if not data.startswith(MAGIC) or len(data) != 133:
        raise ValueError("Invalid SigmaKey2 backup")
    try:
        der = AESGCM(derive(password, data[9:25])).decrypt(data[25:37], data[69:], data[:69])
        key = serialization.load_der_private_key(der, password=None)
    except (InvalidTag, ValueError) as error:
        raise ValueError("Incorrect passphrase or damaged key backup") from error
    if not isinstance(key, Ed25519PrivateKey) or public(key) != data[37:69]:
        raise ValueError("Signing key mismatch")
    return key


def load_key(path):
    if not path:
        return Ed25519PrivateKey.generate()
    return unlock(Path(path).read_bytes(), getpass("Signing key passphrase: "))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("destination", type=Path, help="New .sigmakey file outside the release directory")
    args = cli.parse_args()
    password = getpass("New signing key passphrase: ")
    if password != getpass("Repeat passphrase: "):
        cli.error("Passphrases do not match")
    key = Ed25519PrivateKey.generate()
    try:
        data = protect(key, password)
        fd = os.open(args.destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as out:
            out.write(data)
        print("Ed25519 public key", public(key).hex())
    except (OSError, ValueError) as exc:
        cli.error(str(exc))


if __name__ == "__main__":
    main()
