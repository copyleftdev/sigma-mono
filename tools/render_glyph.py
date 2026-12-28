"""Bake the film's original Sigma Mono g once, so mobile clients can display it directly."""
from base64 import b64encode, b64decode
from pathlib import Path
from shutil import which

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "docs"


def render():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("google-chrome"))
        page = browser.new_page(offline=True)
        font = b64encode((SITE / "fonts/SigmaMono-Regular.woff2").read_bytes()).decode()
        page.set_content(
            "<style>@font-face{font-family:Sigma;src:url(data:font/woff2;base64,"
            + font
            + ")}</style>"
        )
        page.evaluate("document.fonts.load('10px Sigma')")
        page.add_script_tag(path=SITE / "regular.js")
        page.add_script_tag(path=ROOT / "tools/engraving.js")
        url = page.evaluate("engraving(1.6).toDataURL('image/webp',0.94)")
        assert url.startswith("data:image/webp;base64,")
        (SITE / "sigma-g.webp").write_bytes(b64decode(url.split(",")[1]))
        browser.close()


if __name__ == "__main__":
    render()
