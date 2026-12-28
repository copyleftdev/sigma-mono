"""Optional offline browser tests. Run python3 tests/test_site.py with Playwright and Chromium."""

import shutil
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

SITE = Path(__file__).resolve().parents[1] / "docs"


class Story(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(
            executable_path=shutil.which("google-chrome")
        )

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.page = self.browser.new_page(
            offline=True, viewport={"width": 1280, "height": 800}
        )
        self.errors = []
        self.page.on("pageerror", lambda err: self.errors.append(err))
        self.page.set_default_timeout(6000)
        self.page.goto((SITE / "index.html").as_uri())
        self.page.evaluate("document.fonts.ready")

    def tearDown(self):
        self.page.close()
        self.assertFalse(self.errors)

    def test_proof(self):
        p = self.page
        for state in ["valid", "invalid", "valid"]:
            p.wait_for_function(
                "s=>document.querySelector('#result').value==='Signature '+s", arg=state
            )
            p.click("#change")
        with p.expect_download() as download:
            p.click(".download")
        self.assertEqual(
            download.value.path().read_bytes(),
            (SITE / "SigmaMono-v0.2.zip").read_bytes(),
        )

    def test_phone(self):
        p = self.page
        p.set_viewport_size({"width": 390, "height": 844})
        p.emulate_media(reduced_motion="reduce")
        p.click(".chapterbtn")
        names = p.locator("#chapters button span").all()
        self.assertEqual(len(names), 8)
        self.assertTrue(all(name.is_visible() for name in names))
        p.click("#chapters button:nth-child(5)")
        p.wait_for_selector('.scene.current[data-name="Inside the g"]')
        p.keyboard.press("ArrowRight")
        p.wait_for_selector('.scene.current[data-name="Signed record"]')
        self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"), 390)

    def test_play_and_pause(self):
        p = self.page
        p.click("#sound")
        p.click(".start")
        p.wait_for_function(
            "!document.querySelector('audio').paused && +document.querySelector('#seek').value > 0.5"
        )
        p.click(".transport-btn")
        self.assertTrue(p.evaluate("document.querySelector('audio').paused"))

    def test_studio_handoff(self):
        p = self.page
        p.click(".hero a")
        p.wait_for_function("sourceOK")
        self.assertEqual(p.title(), "Sigma Mono Studio")
        self.assertEqual(p.locator("#bits").text_content(), "0111011")
        p.click('a[href="#glyphs"]')
        p.fill("#search", "U+0030")
        p.select_option("#zero", "plain")
        p.wait_for_function(
            "document.getElementById('glyphName').textContent.includes('zero.empty')"
        )
        p.click('a[href="#proof"]')
        p.click("#expand")
        self.assertFalse(p.locator("#inspector").is_visible())
        p.keyboard.press("Escape")
        self.assertTrue(p.locator("#inspector").is_visible())
        p.click(".storyLink")
        p.wait_for_selector("#story")

    def test_studio_phone(self):
        for width in [320, 390]:
            p = self.page
            p.set_viewport_size({"width": width, "height": 844})
            p.goto((SITE / "studio.html").as_uri())
            p.wait_for_function("sourceOK")
            p.evaluate("document.fonts.ready")
            self.assertTrue(
                p.locator("#code").evaluate(
                    "e=>e.scrollWidth<=e.clientWidth && e.scrollHeight<=e.clientHeight"
                )
            )
            self.assertGreaterEqual(p.locator("#calt").bounding_box()["width"], 35)
            self.assertLess(p.locator("nav").bounding_box()["height"], 110)
            p.click("#typePanel")
            self.assertLess(
                p.locator("#deck").bounding_box()["y"],
                p.locator("#inspector").bounding_box()["y"],
            )
            p.click("#typePanel")
            self.assertGreater(
                p.locator("#deck").bounding_box()["y"],
                p.locator("#inspector").bounding_box()["y"],
            )

    def test_specimen(self):
        p = self.page
        p.click('nav a[href="#specimen"]')
        p.fill("#sample", "code 0O 1lI")
        p.select_option("#weight", "700")
        p.click("#italic")
        face = p.locator("#sample").evaluate(
            "e=>[getComputedStyle(e).fontWeight,getComputedStyle(e).fontStyle]"
        )
        self.assertEqual(face, ["700", "italic"])
        p.click("#restore")
        self.assertIn("glyph", p.input_value("#sample"))


if __name__ == "__main__":
    unittest.main()
