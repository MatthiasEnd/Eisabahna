"""Erzeugt assets/web-small/ und asset-sizes.js: verkleinerte Bilder für schwache Geräte und langsames Netz.

Jedes Bild aus ASSET_MANIFEST (config.js) wird auf SCALE verkleinert. Bringt das kaum etwas, gibt es keine kleine Fassung,
und das Spiel nimmt das Original. asset-sizes.js nennt je Bild [Breite, Höhe, Bytes, Bytes der kleinen Fassung oder 0]:
für den Ladebalken und weil Ausschnitte im Code in Bildpunkten des Originals angegeben sind.

Nach jeder Änderung an Bildern in assets/web/ oder am ASSET_MANIFEST neu ausführen (benötigt Pillow).
"""
import io
import json
import re
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/web-small"
SCALE = 0.6
QUALITY = 76
WORTH_IT = 0.85  # kleiner als dieser Anteil des Originals, sonst lohnt sich die zweite Datei nicht
# Groß im Vordergrund und ohnehin leicht: bleiben scharf
KEEP = {"wagon", "farmer", "sleeper", "cask", "suitcase", "buffer_stop"}


def manifest():
    text = (ROOT / "config.js").read_text(encoding="utf-8")
    block = re.search(r"ASSET_MANIFEST: \{(.*?)\n    \}", text, re.S).group(1)
    return dict(re.findall(r'(\w+): "([^"]+)"', block))


def shrink(path):
    image = Image.open(path)
    image = image.convert("RGBA" if image.mode in ("RGBA", "LA", "P") else "RGB")
    size = [max(1, round(side * SCALE)) for side in image.size]
    data = io.BytesIO()
    image.resize(size, Image.LANCZOS).save(data, "WEBP", quality=QUALITY, alpha_quality=85, method=6)
    return image.size, data.getvalue()


shutil.rmtree(OUT, ignore_errors=True)
sizes = {}
for key, name in manifest().items():
    path = ROOT / name
    full = path.stat().st_size
    (width, height), data = shrink(path)
    small = len(data) if key not in KEEP and len(data) < full * WORTH_IT else 0
    if small:
        target = OUT / Path(name).relative_to("assets/web")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    sizes[name] = [width, height, full, small]

rows = ",\n".join(f"  {json.dumps(name)}: {json.dumps(row)}" for name, row in sizes.items())
(ROOT / "asset-sizes.js").write_text(
    "// Automatisch erzeugt mit scripts/build_small.py – nicht von Hand ändern\n"
    f"window.EisebahneAssetSizes = {{\n{rows}\n}};\n",
    encoding="utf-8",
)
total = sum(row[2] for row in sizes.values())
light = sum(row[3] or row[2] for row in sizes.values())
print(f"{len(sizes)} Bilder: {total / 1e6:.1f} MB groß, {light / 1e6:.1f} MB klein")
