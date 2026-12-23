"""Bereitet die Stadttauben auf (assets/web/pigeon/).

Von vorne gibt es nur eine Zeichnung mit erhobenen Flügeln, einmal ruhig und einmal frech. Für die übrigen drei Bilder
des Flügelschlags werden die Flügel um die Schulter gedreht und dabei gebogen, der Körper bleibt stehen. Die vier
Seitenansichten liegen in einem Blatt und werden am Auge ausgerichtet, damit der Körper beim Schlagen ruhig bleibt.

Vorlagen (nicht im Repository, siehe .gitignore) in assets/sprites/pigeon/, alle vor grünem Hintergrund:
taube_vorne.jpeg, taube_angriff.jpeg und taube_seite.jpeg

Aufruf: python3 scripts/build_pigeon.py   (benötigt Pillow)
"""
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "sprites" / "pigeon"
OUT = ROOT / "assets" / "web" / "pigeon"
U = 2048 / 740  # die Punkte unten sind in einer 740 Pixel breiten Verkleinerung abgelesen

SHOULDER = (298, 326)
WING = [(0, 0), (312, 0), (312, 300), (306, 318), (299, 345), (297, 400), (297, 456), (250, 456), (0, 456)]
TUCK = (30, 6)
FRONT = (0, 84, 740, 654)  # Ausschnitt der Vorderansicht
# Flügelschlag wie beim Raben: oben, halb, unten, gleitend. Drehung an der Schulter, zusätzliche Biegung bis zur Spitze, Länge
FLAPS = [None, (-34, -24, 0.86), (-50, -34, 0.84), (-30, -8, 0.86)]

EYES = [(300, 216), (671, 216), (300, 503), (671, 504)]
SIDE = (-268, -190, 40, 218)  # Ausschnitt um das Auge


def store(name, im, width):
    OUT.mkdir(parents=True, exist_ok=True)
    im = im.convert("RGBa").resize((width, round(im.height * width / im.width)), Image.LANCZOS).convert("RGBA")
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=86, method=6, alpha_quality=92)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


def cutout(name):
    """Stellt den Vogel vor dem Grün frei. Der grünliche Hals bleibt, nur am Rand wird der grüne Schimmer entfernt."""
    im = Image.open(SRC / f"{name}.jpeg").convert("RGB")
    r, g, b = im.split()
    calm = ImageChops.lighter(r, b)
    green = ImageChops.subtract(g, calm)
    alpha = green.point(lambda v: 255 - max(0, min(255, round((v - 55) * 255 / 110))))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    rim = alpha.filter(ImageFilter.MinFilter(9)).point(lambda v: 255 if v < 250 else 0).filter(ImageFilter.GaussianBlur(1.5))
    g = Image.composite(ImageChops.darker(g, calm), g, rim)
    return Image.merge("RGBA", (r, g, b, alpha))


def bent(wing, pivot, turn, curl, length):
    """Dreht den linken Flügel um die Schulter, zur Spitze hin immer weiter."""
    px, py = pivot
    reach = 330 * U
    cell = 32

    def origin(x, y):
        dx, dy = x - px, y - py
        r = math.hypot(dx, dy) / length
        a = math.atan2(dy, dx) - math.radians(turn + curl * min(1.2, r / reach) ** 1.5)
        return px + r * math.cos(a), py + r * math.sin(a)

    mesh = []
    for y in range(0, wing.height, cell):
        for x in range(0, wing.width, cell):
            corners = [(x, y), (x, y + cell), (x + cell, y + cell), (x + cell, y)]
            mesh.append(((x, y, x + cell, y + cell), [v for c in corners for v in origin(*c)]))
    return wing.convert("RGBa").transform(wing.size, Image.MESH, mesh, Image.BICUBIC).convert("RGBA")


def front(source, name):
    im = cutout(source)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).polygon([(x * U, y * U) for x, y in WING], fill=255)
    left, body = im.copy(), im.copy()
    left.putalpha(ImageChops.multiply(im.getchannel("A"), mask))
    both = ImageChops.lighter(mask, mask.transpose(Image.FLIP_LEFT_RIGHT))
    body.putalpha(ImageChops.multiply(im.getchannel("A"), ImageChops.invert(both)))
    box = [round(v * U) for v in FRONT]
    for i, flap in enumerate(FLAPS):
        if flap is None:
            store(f"{name}_{i}", im.crop(box), 512)
            continue
        wing = bent(left, (SHOULDER[0] * U, SHOULDER[1] * U), *flap)
        out = Image.new("RGBA", im.size)
        wing = ImageChops.offset(wing, *TUCK)  # steckt etwas im Körper, sonst klafft an der Schulter eine Kerbe
        out.alpha_composite(wing)
        out.alpha_composite(wing.transpose(Image.FLIP_LEFT_RIGHT))
        out.alpha_composite(body)
        store(f"{name}_{i}", out.crop(box), 512)


def side():
    im = cutout("taube_seite")
    for i, (ex, ey) in enumerate(EYES):
        cx, cy = (i % 2) * 1024, (i // 2) * 1024
        cell = Image.new("RGBA", im.size)
        cell.paste(im.crop((cx, cy, cx + 1024, cy + 1024)), (cx, cy))
        store(f"pigeon_side_{i}", cell.crop([round((v + (ex, ey)[k % 2]) * U) for k, v in enumerate(SIDE)]), 360)


if __name__ == "__main__":
    front("taube_vorne", "pigeon")
    front("taube_angriff", "pigeon_attack")
    side()
