"""Bereitet das Ulmer Münster und den Platz davor auf (assets/web/ulm_church.webp, station/square_top.webp, scenery/ulm_row.webp).

Das Münster ist auf Augenhöhe gezeichnet, seine Unterkante liegt also fast waagrecht. plant() aus build_site.py legt ihm
einen schmalen Schatten an die Mauern. Das Pflaster zeichnet ink.py, die Häuserzeile am Platz entsteht aus Ziegeln, Putz und Bäumen
des Spiels.

Vorlage (nicht im Repository, siehe .gitignore): assets/sprites/background/ulm_minster.png
Aufruf: python3 scripts/build_ulm.py   (benötigt Pillow und NumPy). Die Maße gibt das Skript aus, sie stehen in world.js.
"""
import random

from PIL import Image, ImageDraw

from build_scenery import INK, fill_texture, shed_texture, stamp
from build_site import ROOT, Piece, plant, source
from ink import Sheet

TALL = 50  # Höhe des Münsters im Spiel in Metern


def store(name, im, quality=86):
    path = ROOT / "assets" / "web" / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=92)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


def minster():
    im = source("ulm_minster")
    box = im.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
    ppm = (box[3] - box[1]) / TALL
    piece = plant(Piece(im.crop(box), 0, 0), ppm, mud=0, contact=0.9, rise=1.5)
    seen = piece.im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    out = piece.im.crop(seen)
    foot = (piece.y + seen[3] - piece.ground) / out.height
    metres = out.height / ppm
    out = out.convert("RGBa").resize((round(out.width * 0.52), round(out.height * 0.52)), Image.LANCZOS).convert("RGBA")
    store("ulm_church", out)
    print(f"  src [0, 0, {out.width}, {out.height}], h {metres:.2f}, foot {foot:.4f}")


def square():
    """Pflaster in Reihen, 10 x 10 m. Der linke Bildrand liegt am Gleis."""
    s = Sheet(10, 10, 58, 31)
    s.box(0, 0, 10, 10, (150, 140, 120))
    rows = 20
    for r in range(rows):
        y, high = r * 10 / rows, 10 / rows
        x = -0.35 * (r % 2)
        while x < 10:
            w = 0.6 + 0.25 * s.rnd.random()
            a, b = max(0, x), min(10, x + w)
            if b - a > 0.05:
                tone = 0.9 + 0.18 * s.rnd.random()
                s.box(a, y, b - a, high, [c * tone for c in (186, 174, 150)], cell=0.4)
                s.frame(a, y, b - a, high, 0.9, alpha=150)
            x += w
    store("station/square_top", s.done().convert("RGB"), 80)


def gable_house(rng, ppm, width, floors, timber):
    """Giebelhaus einer Häuserzeile, gerade von vorn. Maße in Metern, ppm: Pixel je Meter."""
    s = ppm * 3
    wall, roof = 3.0 * floors + 0.4, width * rng.uniform(0.62, 0.78)
    im = Image.new("RGBA", (round((width + 0.8) * s), round((wall + roof + 0.4) * s)))
    d = ImageDraw.Draw(im)
    base, left, right = im.height, 0.4 * s, (0.4 + width) * s
    eave, ridge, mid = base - wall * s, 0.3 * s, im.width / 2
    plaster = rng.choice([(232, 219, 188), (222, 200, 160), (236, 228, 206), (214, 188, 150), (206, 204, 180), (220, 186, 158)])
    ink, thin, beam = INK + (255,), max(2, round(0.05 * s)), (104, 74, 48, 255)
    d.polygon([(left, eave), (mid, ridge), (right, eave), (right, base), (left, base)], fill=plaster + (255,), outline=ink, width=thin)

    def inside(y):
        """Halbe Giebelbreite auf der Höhe y."""
        return (right - left) / 2 * min(1, max(0, (y - ridge) / (eave - ridge)))

    def window(x, y, w=0.9, h=1.35):
        x0, y0, x1, y1 = x - w / 2 * s, y, x + w / 2 * s, y + h * s
        d.rectangle([x0 - 0.09 * s, y0 - 0.09 * s, x1 + 0.09 * s, y1 + 0.12 * s], fill=(240, 232, 212, 255), outline=ink, width=max(1, thin // 2))
        d.rectangle([x0, y0, x1, y1], fill=(78, 84, 82, 255))
        d.line([(x, y0), (x, y1)], fill=(236, 228, 208, 255), width=thin)
        d.line([(x0, y0 + h * 0.36 * s), (x1, y0 + h * 0.36 * s)], fill=(236, 228, 208, 255), width=thin)

    if timber:
        wide = round(0.17 * s)
        for i in range(floors):
            y = eave + i * 3.0 * s
            d.line([(left, y), (right, y)], fill=beam, width=wide)
        for y in (eave - (eave - ridge) * 0.45,):
            d.line([(mid - inside(y), y), (mid + inside(y), y)], fill=beam, width=wide)
        foot = base - 3.2 * s
        for f in (0.01, 0.25, 0.5, 0.75, 0.99):
            x = left + (right - left) * f
            d.line([(x, max(eave, ridge)), (x, foot)], fill=beam, width=wide)
        for i in range(floors - 1):
            y0, y1 = eave + i * 3.0 * s, eave + (i + 1) * 3.0 * s
            d.line([(left, y1), (left + (right - left) * 0.12, y0)], fill=beam, width=wide)
            d.line([(right, y1), (right - (right - left) * 0.12, y0)], fill=beam, width=wide)
        d.line([(left, foot), (right, foot)], fill=beam, width=wide)
    for i in range(floors - 1):
        for f in (0.19, 0.5, 0.81) if width > 6 else (0.28, 0.72):
            window(left + (right - left) * f, eave + (i * 3.0 + 0.85) * s)
    window(mid, eave - 1.75 * s, 0.8, 1.1)
    # Erdgeschoss: Haustür und Fenster
    door = rng.choice([0.22, 0.5, 0.78])
    for f in (0.22, 0.5, 0.78):
        x = left + (right - left) * f
        if f == door:
            d.rectangle([x - 0.6 * s, base - 2.3 * s, x + 0.6 * s, base], fill=(92, 62, 42, 255), outline=ink, width=thin)
        else:
            window(x, base - 2.3 * s, 1.0, 1.4)
    tone = rng.choice([(176, 92, 66), (164, 82, 60), (150, 78, 62)])
    rim = 0.5 * s
    tiles = shed_texture((55, 40, 172, 120), im.size, tone, 0.45)
    fill_texture(im, [(0, eave + 0.3 * s), (mid, 0), (im.width, eave + 0.3 * s), (im.width, eave + 0.3 * s + rim * 0.2), (mid, rim * 1.35), (0, eave + 0.3 * s + rim * 0.2)], tiles)
    d.line([(0, eave + 0.35 * s), (mid, rim * 1.35), (im.width, eave + 0.35 * s)], fill=ink, width=thin)
    return im.resize((im.width // 3, im.height // 3), Image.LANCZOS)


def row(name, seed, ppm=18, metres=62):
    """Häuserzeile am Münsterplatz mit Bäumen davor."""
    rng = random.Random(seed)
    im = Image.new("RGBA", (round(metres * ppm), round(17 * ppm)))
    x = 1.0
    while x < metres - 8:
        width = rng.uniform(5.6, 8.2)
        house = gable_house(rng, ppm, width, rng.choice([2, 3, 3]), rng.random() < 0.55)
        im.alpha_composite(house, (round(x * ppm), im.height - house.height))
        x += width + 0.15
    for i in range(7):
        stamp(im, rng.choice(["tree_oak", "bush_flowers", "bush_flowers"]), rng.uniform(1, metres - 6) * ppm, im.height, rng.uniform(1.6, 3.4) * ppm, rng, (96, 112, 78), 0.12)
    im = im.crop(im.getchannel("A").getbbox())
    store(name, im)
    print(f"  src [0, 0, {im.width}, {im.height}], h {im.height / ppm:.1f}")


if __name__ == "__main__":
    minster()
    square()
    row("scenery/ulm_row", 7)
