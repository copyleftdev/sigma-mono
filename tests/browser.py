"""Optional integration check using Playwright and Chrome, with no network."""

from io import BytesIO
from zipfile import ZipFile
from pathlib import Path
from tempfile import TemporaryDirectory
from shutil import which
from fontTools.ttLib import TTFont
from fontTools.ttLib.sfnt import calcChecksum
from playwright.sync_api import sync_playwright, expect
from sigma.mark import verify, fingerprint
from sigma.keys import public, unlock, protect, load_key
from sigma.manifest import verify_archive
from secrets import token_urlsafe
from os import environ

root = Path(__file__).resolve().parents[1]
current = root / "docs/studio.html"
proof = Path(environ.get("SIGMA_PROOF", current if current.exists() else root / "dist/SigmaMono.html")).resolve()
screens = root / ".impeccable/review/studio-integration"
screens.mkdir(parents=True, exist_ok=True)
label = "Sïgma / browser check 42"
with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=which("google-chrome"), args=["--no-sandbox"])
    for name, width, height in [("desktop", 1440, 1000), ("mobile", 390, 844)]:
        errors = []
        page = browser.new_page(viewport={"width": width, "height": height}, offline=True)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("console", lambda msg: print(msg.text[:160]) if msg.type == "error" else None)
        page.goto(proof.as_uri())
        page.evaluate("document.fonts.ready")
        page.wait_for_function("!document.getElementById('checkState').textContent.startsWith('Checking')")
        assert page.evaluate("sourceOK"), page.locator("#checkState").text_content()
        if name == "desktop":
            with page.expect_download() as dl:
                page.locator("nav .download").click()
            assert (
                verify_archive(dl.value.path(), bytes.fromhex(page.locator("#signer").text_content())) == 12
            )
        assert not errors, errors
        print(
            name,
            page.evaluate(
                "[document.body.scrollWidth, document.documentElement.clientWidth, ...[...document.fonts].map(f=>f.status)]"
            ),
        )
        assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
        assert page.evaluate("Array.from(document.fonts).filter(f=>f.status==='loaded').length") == 10
        page.screenshot(path=screens / (name + ".png"), full_page=True)
        expect(page.locator("#bits")).to_have_text("0111011")
        # Click the first letter of the function name using an editor selection.
        page.locator("#code").evaluate("""e=>{
          e.focus()
          const pos=e.value.indexOf('inspect(')
          e.setSelectionRange(pos,pos+1)
          e.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))
        }""")
        expect(page.locator("#glyphName")).to_contain_text("U+0069")
        page.click('.view [data-mode="outline"]')
        expect(page.locator("#stage")).to_have_attribute('data-mode','outline')
        page.click('#larger')
        expect(page.locator('#scale')).to_have_text('125%')
        page.click('#scale')
        expect(page.locator('#scale')).to_have_text('100%')
        page.click("#italic")
        page.select_option("#weight", "700")
        page.select_option("#zero", "slash")
        page.uncheck("#calt")
        page.click("#invert")
        page.click('button:text("Python")')
        page.fill("#code", "abc\n123")
        assert page.locator("#colored").text_content().strip("\u200b") == "abc\n123"
        page.click("#reset")
        assert "def bounds" in page.locator("#code").input_value()
        page.click('nav a[href="#glyphs"]')
        page.fill('#search','U+0067')
        expect(page.locator('#matrix button')).to_have_count(1)
        page.fill('#search','U+FFFFFF')
        expect(page.locator('#matrix p')).to_contain_text('No match')
        page.select_option("#category", "Braille")
        assert page.locator("#matrix button").count() == 256
        page.select_option("#category", "Basic Latin")
        page.click('#matrix button[title="U+0067"]')
        page.click('nav a[href="#mark"]')
        page.fill("#label", label)
        expect(page.locator("#fingerprint")).to_have_text(fingerprint(label).hex())
        # Check the exact points drawn from the signed record. Some glyphs can
        # legitimately have the same few bits across unrelated marks.
        assert page.evaluate("""async()=>{
          const streams=await makeStreams(activeFace,mark,session);
          const id=cmap[selected];
          const starts=positionGlyph(glyphs[id],layout[id],streams).map(p=>[p[0][0],-p[0][1]]);
          return ['outline','mini'].every(name=>{
            const dots=[...document.getElementById(name).querySelectorAll('circle')];
            return dots.length===starts.length && dots.every((dot,i)=>
               Number(dot.getAttribute('cx'))===starts[i][0] && Number(dot.getAttribute('cy'))===starts[i][1]);
          });
        }""")
        page.click("#keys summary")
        password = token_urlsafe(24)
        page.fill("#password", password)
        page.fill("#confirm", password)
        page.locator("#mark").screenshot(path=screens / (name + "-mark.png"))
        if name == "desktop":
            with page.expect_download() as keydl:
                page.locator("#saveKey").click()
            keybytes = keydl.value.path().read_bytes()
            signer = public(unlock(keybytes, password))
            assert signer.hex() == page.locator("#signer").text_content()
            with page.expect_download(timeout=30000) as download:
                page.locator("#mark .download").click()
            target = Path(tmp) / "test.zip"
            download.value.save_as(target)
            assert verify_archive(target, signer) == 12
            with ZipFile(target) as z:
                assert not z.testzip()
                assert len(z.namelist()) == 14
                assert len([n for n in z.namelist() if n.endswith(".ttf")]) == 10
                for entry in z.namelist():
                    data = z.read(entry)
                    assert keybytes not in data and password.encode() not in data
                    if not entry.endswith(".ttf"):
                        continue
                    assert calcChecksum(data) == 0xB1B0AFBA
                    with TTFont(BytesIO(data), checkChecksums=2) as font:
                        print(entry, verify(font, label, pin=signer))
                    testfile = Path(tmp) / entry
                    testfile.write_bytes(data)
                page.set_content('<input id="files" type="file" multiple>')
                page.set_input_files("#files", list(Path(tmp).glob("*.ttf")))
                assert page.evaluate("""async()=>{for(const f of document.getElementById('files').files){
                    const loaded=await new FontFace('Check',await f.arrayBuffer()).load();
                    if(loaded.status!=='loaded') return false;
                } return true}""")
            for key_data, signer_id in [
                (keybytes, signer),
                (protect((key := load_key(None)), password), public(key)),
            ]:
                page.close()
                page = browser.new_page(offline=True)
                page.on("pageerror", lambda exc: errors.append(str(exc)))
                page.goto(proof.as_uri())
                page.click('nav a[href="#mark"]')
                expect(page.locator("#label")).to_be_enabled()
                page.click("#keys summary")
                page.set_input_files(
                    "#keyFile",
                    {"name": "test.sigmakey", "mimeType": "application/octet-stream", "buffer": key_data},
                )
                page.fill("#password", password)
                page.click("#loadKey")
                expect(page.locator("#keyNotice")).to_contain_text("unlocked")
                page.fill("#label", label)
                expect(page.locator("#signer")).to_have_text(signer_id.hex())
                with page.expect_download() as dl:
                    page.locator("#mark .download").click()
                assert verify_archive(dl.value.path(), signer_id) == 12
                if key_data == keybytes:
                    assert dl.value.path().read_bytes() == target.read_bytes()
        assert not errors, errors
        page.close()
    browser.close()
