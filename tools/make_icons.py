"""Macht die App-Symbole in icons/ aus der Puppe in theme/doll-1.svg.

Start:  python tools/make_icons.py      (braucht Pillow und Microsoft Edge, zeichnet ohne Fenster)
"""
import pathlib
import subprocess
import tempfile

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
SIZE = 1024

# Hoehe der Puppe im Bild. Android schneidet "maskable" rund zu, darum ist sie dort kleiner.
ICONS = [
    ("apple-touch-icon.png", 180, 0.84),
    ("icon-192.png", 192, 0.84),
    ("icon-512.png", 512, 0.84),
    ("icon-maskable-512.png", 512, 0.66),
]

PAGE = """<!doctype html><meta charset="utf-8"><style>
@font-face {{ font-family: Rubik; font-weight: 700; src: url("{root}/fonts/rubik-latin.woff2"); }}
body {{ margin: 0; height: 100vh; display: grid; place-items: center; background: #0b7d81; }}
div {{ position: relative; height: {height}px; }}
img {{ height: 100%; display: block; }}
b {{ position: absolute; left: 0; right: 0; top: 69.2%; transform: translateY(-50%); text-align: center;
  font: 700 {number}px/1 Rubik; color: #3a1148; }}
</style><div><img src="{root}/theme/doll-1.svg"><b>90</b></div>"""


def draw(share, folder):
    page, shot = folder / "icon.html", folder / "icon.png"
    height = SIZE * share
    page.write_text(PAGE.format(root=ROOT.as_uri(), height=height, number=height * 0.235), "utf-8")
    subprocess.run([
        EDGE, "--headless", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={folder / 'edge'}",
        f"--window-size={SIZE},{SIZE}", "--force-device-scale-factor=1", "--virtual-time-budget=3000",
        f"--screenshot={shot}", page.as_uri(),
    ], check=True, capture_output=True, timeout=60)
    with Image.open(shot) as image:
        return image.convert("RGB")


def main():
    # Edge haelt seinen Ordner manchmal noch kurz fest, das stoert hier nicht.
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as name:
        for file, size, share in ICONS:
            image = draw(share, pathlib.Path(name))
            image.resize((size, size), Image.LANCZOS).save(ROOT / "icons" / file, optimize=True)
            print(f"{file}: {size} x {size}")


if __name__ == "__main__":
    main()
