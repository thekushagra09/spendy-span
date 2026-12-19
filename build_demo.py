"""Build the standalone sample app from a fixed list of public web assets."""
from base64 import b64encode
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "static"


def build():
    def read(name):
        return (ASSETS / name).read_text(encoding="utf-8")

    icon = "data:image/svg+xml;base64," + b64encode((ASSETS / "leaf.svg").read_bytes()).decode()
    html = read("index.html").replace('data-mode="server"', 'data-mode="demo"')
    html = html.replace('leaf.svg', icon)
    html = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + read("style.css") + '</style>')
    html = html.replace('<script src="app.js" defer></script>', '')
    html = html.replace('</body>', '<script>' + read("app.js") + '</script></body>')
    html = html.replace('id="account" class="btn small">Sign in', 'id="account" class="btn small">Start empty')
    assert 'data-mode="demo"' in html and 'src="app.js"' not in html
    return html


if __name__ == "__main__":
    out = ROOT / "docs" / "index.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(build(), encoding="utf-8", newline="\n")
    print("Built docs/index.html")
