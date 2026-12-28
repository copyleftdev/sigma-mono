"""Bundle the published assets for offline use, including the original Web Crypto workflow."""

from base64 import b64encode
from pathlib import Path
import argparse
import json
import re

DIST = Path(__file__).resolve().parents[1] / "docs"


def encoded(name):
    return b64encode((DIST / name).read_bytes()).decode("ascii")


def build(target):
    html = (DIST / "index.html").read_text()
    html = re.sub(r'(story\.css|film\.js|story\.js)\?v=\d+', r'\1', html)
    css = (DIST / "story.css").read_text()
    html = re.sub('<link rel="preload".*?>', "", html)
    for face in (DIST / "fonts").glob("*.woff2"):
        path = face.relative_to(DIST).as_posix()
        css = css.replace(path, "data:font/woff2;base64," + encoded(path))
    html = html.replace(
        '<link rel="stylesheet" href="story.css">', "<style>" + css + "</style>"
    )
    for name, mime in [("signal.mp3", "audio/mpeg"), ("mark.svg", "image/svg+xml"), ("sigma-g.webp", "image/webp")]:
        html = html.replace(f'"{name}"', f'"data:{mime};base64,{encoded(name)}"')
    archive = "SigmaMono-v0.2.zip"
    html = html.replace(
        f'href="{archive}" download', f'href="{archive}" download="{archive}"'
    )
    js = "const releaseData=" + json.dumps(encoded(archive)) + ";\n"
    js += "const studioData=" + json.dumps(encoded("studio.html")) + ";\n"
    # The editor needs its own document. A local srcdoc shares the file's secure
    # context and keeps the signing key in memory across trips back to the story.
    js += """
    (()=>{
      const bytes = s=>Uint8Array.from(atob(s), c=>c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes(releaseData)],{type:'application/zip'}));
      for(const a of document.querySelectorAll('a[download]'))a.href=url;
      const panel=document.createElement('dialog');
      panel.style.cssText='padding:0;border:0;max-width:none;max-height:none;width:100%;height:100%;background:#050606';
      const studio=document.createElement('iframe');
      studio.title='Sigma Mono Studio';
      studio.style.cssText='display:block;width:100%;height:100%;border:0';
      const title=document.title;
      panel.onclose=()=>{
        document.title=title;
        document.documentElement.style.overflow='';
      };
      studio.onload=()=>{
        for(const a of studio.contentDocument.querySelectorAll('a[href="index.html"]')){
          a.onclick=e=>{e.preventDefault();panel.close()};
        }
      };
      for(const el of document.querySelectorAll('a[href="studio.html"]')){
        el.onclick=e=>{
          e.preventDefault();
          if(document.querySelector('.transport-btn').getAttribute('aria-label')==='Pause story')
            document.querySelector('.transport-btn').click();
          if(document.getElementById('sound').getAttribute('aria-pressed')==='true')document.getElementById('sound').click();
          if(!panel.isConnected){
            studio.srcdoc=new TextDecoder().decode(bytes(studioData));
            panel.append(studio);document.body.append(panel);
          }
          document.title=studio.title;
          document.documentElement.style.overflow='hidden';
          panel.showModal();studio.focus();
        };
      }
    })();
    """
    for name in ["regular.js", "film.js", "story.js"]:
        html = html.replace(f'<script defer src="{name}"></script>', "")
        js += (DIST / name).read_text() + "\n"
    assert "</script" not in js
    html = html.replace("</body>", "<script>" + js + "</script></body>")
    target.write_text(html)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output)
