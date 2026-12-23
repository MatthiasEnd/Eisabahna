"""Bereitet das Kloster Reute bei Durlesbach auf (assets/web/durlesbach/reute.webp).

Die Anlage bleibt ein einziges Bild. In Gruppen zerlegt, die sich beim Vorbeifahren gegeneinander verschieben, kämen
hinter den vorderen Häusern Stellen hervor, die in der Zeichnung fehlen. Den Hügel darunter malt build_durlesbach.py.

Vorlage (nicht im Repository, siehe .gitignore): assets/sprites/background/durlesbach_church.png

Aufruf: python3 scripts/build_reute.py   (benötigt Pillow)
Die ausgegebenen Maße stehen in durlesbach.js.
"""
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
METRE = 15  # Bildpunkte der Vorlage pro Meter, damit misst der Kirchturm gut 30 m
SHRINK = 0.8
RIGHT = 2552  # rechter Rand der Anlage, zeigt zum Gleis
FOOT = 1080  # Bildzeile am Fuß des Hügels
WALLS = 900  # ab dieser Bildzeile stehen Mauern auf dem Boden

im = Image.open(ROOT / "assets/sprites/background/durlesbach_church.png").convert("RGBA")
alpha = im.getchannel("A")
# Schmaler weicher Schatten dort, wo die Mauern auf der Wiese stehen
shade = ImageChops.offset(alpha, 0, 5).filter(ImageFilter.BoxBlur((2, 5)))
ImageDraw.Draw(shade).rectangle((0, 0, im.width, WALLS), fill=0)
ground = Image.new("RGBA", im.size, (40, 44, 28, 0))
ground.putalpha(shade.point(lambda v: round(v * 0.6)))
ground.alpha_composite(im)

x0, y0, x1, y1 = ground.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
out = ground.crop((x0, y0, x1, y1)).convert("RGBa")
out = out.resize((round(out.width * SHRINK), round(out.height * SHRINK)), Image.LANCZOS).convert("RGBA")
path = ROOT / "assets/web/durlesbach/reute.webp"
out.save(path, "WEBP", quality=84, method=6, alpha_quality=92)
print(f"{path.relative_to(ROOT)}  {out.width}x{out.height}  {path.stat().st_size // 1024} KB")
print("h", round((y1 - y0) / METRE, 2), " x", round((RIGHT - (x0 + x1) / 2) / METRE, 2), " y", round((FOOT - y1) / METRE, 2))
print("Kamin des Pfarrhauses", round((1992 - x0) / (x1 - x0), 3), round((906 - y0) / (y1 - y0), 3))
