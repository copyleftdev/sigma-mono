# Working on Sigma Mono

The site and fonts are checked in. To run the story and studio locally, serve the static files and open [localhost:4173](http://localhost:4173/).

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory docs
```

## Setup

Run the commands from the repository root. The tested environment uses Python 3.14 on Linux, FreeType and Chrome. The browser checks use Playwright. If Chrome is missing, install Chromium with the last command.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 -m pip install playwright==1.58.0
python3 -m playwright install chromium
```

## What lives where

| Path | Purpose |
| --- | --- |
| [sigma/](sigma) | The original outline drawings, metric rules, OpenType features, signing and verification code |
| [specimen/](specimen) | Editable HTML, CSS and JavaScript for the studio |
| [docs/](docs) | The GitHub Pages site. The story draws the actual Regular glyph from `regular.js`. |
| [dist/](dist) | Ten TTFs, ten WOFF2 files, CSS, the public key and the desktop manifest signature |
| [tests/](tests) | Rendering, shaping, signature, recovery and browser checks |

## Edit the studio or story

Edit the studio sources under `specimen/`. Regenerate its standalone HTML, the public glyph data and the web fonts with the first command. The second command bundles the entire site into one offline page.

```sh
python3 tools/export_site.py
mkdir -p build
python3 tools/standalone.py build/SigmaMono-Story.html
```

Edit the story directly in `docs/index.html`, `story.css`, `film.js` and `story.js`. The optional score starts muted. The opening letter loads as a transparent image before the animation runs. Use `python3 tools/render_glyph.py` to regenerate it from the Regular outline with Playwright and Chromium. The export checks that the published Regular glyph still holds the seven bits shown in the story. A different signing key can change those bits. Update the example and tests together for a new release.

## Build a local family

Use a separate output directory so the published fonts stay untouched. This command makes a fresh signing key in memory for a test build.

```sh
python3 -m sigma.release --build --out build/trial
python3 -m sigma.verify --archive --public-key build/trial/SIGNER.pub build/trial/SigmaMono.zip
```

For a signing identity you can use again, save a protected key outside the checkout. Skip the first command if you already have an encrypted backup from the studio.

```sh
python3 -m sigma.keys ~/sigma-owner.sigmakey
python3 -m sigma.release --build --key ~/sigma-owner.sigmakey --out build/personal --mark "example-handle"
python3 -m sigma.verify --public-key build/personal/SIGNER.pub --mark "example-handle" build/personal/ttf/*.ttf
```

The mark is public. Keep secrets out of it. Never publish a private key or an encrypted backup.

## Test

```sh
python3 -m pytest -q
PYTHONPATH=. python3 tests/browser.py
python3 -m sigma.verify --public-key dist/SIGNER.pub dist/ttf/*.ttf dist/woff2/*.woff2
```

The last command checks consistency with this checkout’s key. For an independent check, compare that key with one you obtained through another trusted channel. The additional browser script checks signing, protected backups, restore and downloads offline.

## Release files

The [original v0.2 bundle](docs/SigmaMono-v0.2.zip) retains its signed manifest, earlier studio and source snapshot. The current studio and story ship separately. Reassemble the downloadable assets from these signed inputs with the following command.

```sh
python3 tools/release_assets.py build/downloads
(cd build/downloads && sha256sum -c SHA256SUMS.txt)
```

The desktop ZIP has its own signed list for the ten fonts, fingerprint and key. The plain checksum list covers standalone HTML files too. It detects accidental changes when compared with a known copy. See [Provenance](PROVENANCE.md) for verification details.
