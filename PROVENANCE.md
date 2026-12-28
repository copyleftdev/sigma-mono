# Sigma Mono v0.2 · Provenance and recovery

## Which result can I rely on?

| Check | What it establishes |
| --- | --- |
| Strict font verification with a trusted public key | The signature matches that key. The covered content matches the signed digest and all expected carrier bits are intact. |
| Strict verification without a trusted key | The font is internally consistent. The signer’s identity is unconfirmed. |
| Recovery | A signed historical record survived. The current font may be a subset, a modification or even a copy of the record in another font. |
| ZIP verification with a trusted key | The signed manifest matches the key, the listed files match their hashes, and the archive contains exactly those files and its manifest and signature. |
| Legacy check | An old unsigned fingerprint is readable. |

A signature shows control of a key. It cannot establish legal ownership, human identity or when a file was created. Compare the full public key with a copy you obtained independently. Even a self-consistent studio can be replaced together with its bundled key. Use a trusted copy before entering a passphrase. This implementation has automated tests and has not had an independent cryptographic audit.

## The hidden record

A contour is a closed path. Starting at a different on-curve point preserves geometry, winding and metrics. The encoder rotates the coordinate and flag lists together. For a contour with n eligible points, it uses floor(log2(n)) bits. The decoder orders on-curve points by coordinates and breaks ties by the full cyclic point sequence. Each nonempty glyph carries some bits. Empty glyphs, including spaces, are covered by signed glyph data and metrics. There is no private watermark table in this version.

The record contains 164 bytes. Fields are concatenated in the following order.

| Offset | Length | Field |
| --- | ---: | --- |
| 0 | 64 | Ed25519 signature |
| 64 | 4 | ASCII SM02 |
| 68 | 32 | Raw Ed25519 public key |
| 100 | 32 | Public label fingerprint |
| 132 | 32 | Canonical font digest |

The label fingerprint uses SHA-256 over ASCII `SigmaID2` and the trimmed NFC-normalized UTF-8 label. The signature covers ASCII `Sigma Mono/outline/v2`, a zero byte and bytes 64 through 163. The code uses [Ed25519](https://www.rfc-editor.org/rfc/rfc8032.html) via [Python cryptography](https://cryptography.io/en/latest/hazmat/primitives/asymmetric/ed25519/) and the browser’s [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign).

The content digest uses SHA-256 with a separate domain. It covers canonicalized quadratic contours, flags, bounding boxes and the GSUB, OS/2, cmap, head, hhea, hmtx, maxp, name and post tables. It normalizes the head checksum adjustment, WOFF2 transform flag, modification time and loca format. Different TrueType point encodings or container compression can represent the same geometry. Use the signed manifest for file-level checks. See `sigma/mark.py` for exact byte ordering.

## Three independent copies

Each band orders its mapped glyphs by Unicode value. Reed–Solomon encodes a cyclic shift of the record using [reedsolo](https://pypi.org/project/reedsolo/) and its default byte field. Public per-band masks vary the stored patterns. They provide no secrecy. Surplus capacity repeats the local stream. Remaining glyphs, including discretionary forms, carry additional masked record bits checked in strict mode.

| Band | Included mapped characters | Codeword bytes | Parity bytes | Unknown corrupt bytes correctable in a fixed-length word |
| --- | --- | ---: | ---: | ---: |
| Latin | U+0020–017F | 216 | 52 | 26 |
| Symbols | U+0180–27FF | 204 | 40 | 20 |
| Braille | U+2800–28FF | 248 | 84 | 42 |

These limits concern aligned codeword bytes. Deleting glyphs or changing the number of points can shift bit boundaries. A complete surviving band can still supply the record. Tests separately subset the current regular font to each of these three ranges and recover its signed record. A small ASCII-only subset does not have enough capacity. Conflicting valid records cause a hard failure.

Recovery verifies the signature after decoding. Strict mode additionally requires every band, the exact carrier pattern and the original covered content. Major redrawing, contour normalization, or removal of enough glyphs may destroy the mark. It adds no code execution or network requests to the font. Screenshots and ordinary text typed with the font carry no contour data.

## Keys and backups

Use the public mark for attribution only. Label guesses are testable. The signing key is generated independently. The desktop studio creates the private key in memory when you enter a handle, unless you restore a key first. Save a protected backup if you intend to use that identity again. A blank handle downloads the original project family.

The versioned `.sigmakey` backup uses a 9-byte `SigmaKey2` identifier, 16-byte random salt, 12-byte random nonce and 32-byte public key as authenticated header data. PBKDF2-HMAC-SHA256 with 1,000,000 iterations derives a 32-byte key from the UTF-8 passphrase. [AES-256-GCM](https://cryptography.io/en/latest/hazmat/primitives/aead/) protects the 48-byte Ed25519 PKCS#8 payload with a 16-byte authentication tag. The browser uses [Web Crypto key wrapping](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/wrapKey). Both implementations check that the public and private halves correspond.

A backup enables offline passphrase guesses. Use a unique, long random passphrase stored separately and protect the device that performs signing. Never distribute the backup with the fonts. Losing both the live key and its backup prevents further releases under that key. If the key leaks, use a new signing key and communicate the new public key through a trusted channel.

## Archive format

`SIGNER.pub` contains the 64 hex digits of the signing key’s public half. `FINGERPRINT.txt` contains the public label fingerprint. `SHA256SUMS.sig` is a 64-byte Ed25519 signature over ASCII `Sigma Mono/archive/v2`, one zero byte and the exact bytes of `SHA256SUMS`. The signed file list covers uncompressed file contents and relative paths. ZIP timestamps and compression settings are outside that scope. `DESKTOP.sig` covers the smaller desktop-only manifest generated by the studio when the mark is blank.
