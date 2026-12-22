"""Baut den Ausblick hinter Meckebeure: Bodensee, Friedrichshafen und Alpen (assets/web/bodensee/).

Vorlagen in assets/sprites/background/ (nicht im Repository): bodensee_alps.png, bodensee_lakeside.png,
bodensee_water.jpeg, bodensee_sail_boat.png und bodensee_big_boat.png. bodensee.js setzt die Teile zu einem Panorama
zusammen: hinten die Alpen mit dem Säntis, davor der See mit Schiffen, ganz vorne das deutsche Ufer mit Friedrichshafen.

Aufruf: python3 scripts/build_bodensee.py   (benötigt Pillow und NumPy)
"""
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

import build_durlesbach
from build_alb import art
from build_durlesbach import ROOT

SRC = ROOT / "assets" / "sprites" / "background"
build_durlesbach.OUT = ROOT / "assets" / "web" / "bodensee"
store = build_durlesbach.store

PER_RAD = 1500  # Bildpunkte je Radiant Blickrichtung
FROM, TO = -1.6, 1.15  # Blickrichtung an den Bildrändern, 0 = Fahrtrichtung vor der Kurve
W = round((TO - FROM) * PER_RAD)
px = lambda azimuth: (azimuth - FROM) * PER_RAD


def source(name, box):
    """Vorlage ohne die ausgefransten Ränder und ohne die schwarze Grundlinie."""
    return Image.open(SRC / f"bodensee_{name}").convert("RGBA").crop(box)


def scaled(im, height):
    return im.resize((max(1, round(im.width * height / im.height)), max(1, round(height))), Image.LANCZOS)


def haze(im, color, top, bottom):
    """Luftperspektive: mischt die Dunstfarbe ein, oben top und unten bottom (0 bis 1)."""
    ramp = np.linspace(top, bottom, im.height)[:, None] * 255
    veil = Image.new("RGB", im.size, color)
    out = Image.composite(veil, im.convert("RGB"), Image.fromarray(np.repeat(ramp.astype(np.uint8), im.width, 1)))
    out.putalpha(im.getchannel("A"))
    return out


def join(left, right, overlap):
    """Hängt zwei gleich hohe Bilder aneinander. Die Naht sucht sich im Überlapp den Weg, auf dem sich beide am ähnlichsten sind."""
    a = np.asarray(left.crop((left.width - overlap, 0, left.width, left.height)), np.float32)
    b = np.asarray(right.crop((0, 0, overlap, right.height)), np.float32)
    cost = np.abs(a - b).sum(2)
    total = cost.copy()
    for y in range(1, len(total)):
        before = np.pad(total[y - 1], 1, constant_values=np.inf)
        total[y] += np.minimum(np.minimum(before[:-2], before[1:-1]), before[2:])
    x = int(total[-1].argmin())
    mask = np.zeros(cost.shape, np.uint8)
    for y in range(len(total) - 1, -1, -1):
        mask[y, x:] = 255
        if y:
            near = range(max(0, x - 1), min(overlap, x + 2))
            x = min(near, key=lambda k: total[y - 1, k])
    out = Image.new("RGBA", (left.width + right.width - overlap, left.height))
    out.paste(left, (0, 0))
    out.paste(right.crop((overlap, 0, right.width, right.height)), (left.width, 0))
    seam = Image.composite(right.crop((0, 0, overlap, right.height)), left.crop((left.width - overlap, 0, left.width, left.height)), Image.fromarray(mask).filter(ImageFilter.GaussianBlur(1.5)))
    out.paste(seam, (left.width - overlap, 0))
    return out


def fade_ends(im, left, right):
    """Weiche Enden links und rechts (Breite in Bildpunkten)."""
    x = np.arange(im.width)
    ramp = np.clip(x / left, 0, 1) * np.clip((im.width - x) / right, 0, 1)
    ramp = np.repeat((255 * ramp * ramp * (3 - 2 * ramp))[None].astype(np.uint8), im.height, 0)
    im.putalpha(ImageChops.multiply(im.getchannel("A"), Image.fromarray(ramp)))
    return im


ALPS_H = 285
SHORE_H = 150


def alps():
    """Alpenpanorama: in der Mitte die ganze Zeichnung mit dem Säntis, links und rechts setzen ihre Randberge die Kette fort."""
    whole = source("alps.png", (75, 415, 2910, 908))
    peak = 1746 / whole.width  # hier steht der Säntis in der Zeichnung
    west = whole.crop((0, 0, round(whole.width * 0.35), whole.height))
    east = whole.crop((round(whole.width * 0.71), 0, whole.width, whole.height))

    def part(im, size):
        im = scaled(im, ALPS_H * size)
        out = Image.new("RGBA", (im.width, ALPS_H))
        out.paste(im, (0, ALPS_H - im.height))
        return out

    chain = [part(east, 1), part(west, 0.9), part(east, 0.86), part(west, 1), part(east, 1), part(whole, 1), part(west, 1), part(east, 0.92)]
    lap = 120
    start = px(0.2) - peak * chain[5].width - sum(im.width - lap for im in chain[:5])
    band = chain[0]
    for im in chain[1:]:
        band = join(band, im, lap)
    out = Image.new("RGBA", (W, ALPS_H))
    out.paste(band, (round(start), 0))
    out = haze(out, (205, 209, 202), 0.22, 0.5)

    # Schweizer Ufer: Baumreihen und die Dörfer Rorschach und Romanshorn, winzig klein aus der Zeichnung von Friedrichshafen
    drawn = source("lakeside.png", (110, 480, 2880, 915))
    trees = [drawn.crop((x, 180, x + 480, drawn.height)) for x in (60, 2060)]
    village = drawn.crop((1480, 160, 2480, drawn.height))
    far = Image.new("RGBA", (W, 24))
    for i, x in enumerate(range(0, W, 26)):
        row = scaled(trees[i % 2], 15 + 3 * np.sin(i * 1.7))
        far.alpha_composite(fade_ends(row, 8, 8), (min(x, W - row.width), far.height - row.height))
    for azimuth, size in ((-1.0, 19), (-0.74, 23), (0.13, 20), (0.58, 23)):
        row = scaled(village, size)
        far.alpha_composite(fade_ends(row, 8, 8), (round(px(azimuth) - row.width / 2), far.height - row.height))
    out.alpha_composite(haze(far, (205, 209, 202), 0.3, 0.3), (0, ALPS_H - far.height))
    store("alps", fade_ends(out, 260, 520), 82)


def water():
    """See von oben (fern, hell) nach unten (nah, dunkler). Wiederholt sich gespiegelt."""
    w, h = 2048, 180
    # Der Blick ist viel flacher als in der Vorlage: Nur das obere Stück mit den kleinen Wellen, und das gestaucht
    im = Image.open(SRC / "bodensee_water.jpeg").convert("RGB").crop((90, 60, 2598, 960)).resize((w, h), Image.LANCZOS)
    a = np.asarray(im, np.float32)
    # Die helle Mitte ausgleichen, die Glitzerbahn setzt das Spiel dorthin, wo die Sonne steht
    soft = np.asarray(im.filter(ImageFilter.GaussianBlur(60)), np.float32)
    waves = (a - soft) * 1.7
    t = (np.arange(h) / h)[:, None, None]
    far, near = np.array([186, 202, 200], np.float32), np.array([92, 128, 134], np.float32)
    store("water", Image.fromarray(np.clip(far + (near - far) * t**0.8 + waves * (0.55 + 0.45 * t), 0, 255).astype(np.uint8)), 82)


def boats():
    """Lädine und Raddampfer, beide fahren nach links."""
    store("sail", scaled(source("sail_boat.png", (190, 150, 2140, 1504)), 200), 86)
    store("steamer", scaled(source("big_boat.png", (80, 285, 2610, 1175)), 200), 86)


def shore():
    """Deutsches Ufer: Friedrichshafen mit der Schlosskirche, daneben Baumreihen. Rechts steigt ein Waldhang an, der zur Alb überleitet."""
    H = SHORE_H
    rnd = np.random.default_rng(23)
    out = Image.new("RGBA", (W, H))
    trees = [art(f"{n}.webp") for n in ("tree_oak", "tree_apple", "tree_birch")]
    trees = [scaled(im, 60) for im in trees]

    def tree(x, height, lift=0.0):
        im = scaled(trees[int(rnd.random() * 3)], height)
        x = round(x - im.width / 2)
        if 0 <= x < W - im.width:
            out.alpha_composite(im, (x, round(H - lift - im.height + 2)))

    # Waldhang rechts, von hinten nach vorne bepflanzt
    slope = lambda x: 122 * np.clip((x - px(0.44)) / (px(0.84) - px(0.44)), 0, 1) ** 1.2 * (1 - 0.3 * np.clip((x - px(0.86)) / (px(1.15) - px(0.86)), 0, 1))
    xs = np.arange(int(px(0.4)), W, 4)
    ImageDraw.Draw(out).polygon([(px(0.4), H), *((float(x), float(H - slope(x))) for x in xs), (W, H)], fill=(126, 142, 100, 255))
    for row in np.linspace(1, 0, 13):
        for x in np.arange(px(0.43), W, 13):
            x += rnd.normal(0, 5)
            if slope(x) * row > 1 or row == 0:
                tree(x, 12 + 7 * rnd.random(), slope(x) * row)

    # Friedrichshafen und die Baumreihen von seinen beiden Rändern. Dazwischen reicht das Wasser bis an die Wiese
    drawn = source("lakeside.png", (110, 480, 2880, 915))
    town = scaled(drawn, 104)
    left, right = (drawn.crop(box) for box in ((300, 0, 660, drawn.height), (2060, 0, 2560, drawn.height)))
    for azimuth, im, height in ((-1.42, left, 84), (-1.2, right, 92), (-0.88, right, 78), (0.0, left, 62), (0.33, right, 70)):
        im = scaled(im, height)
        out.alpha_composite(fade_ends(im, im.width * 0.25, im.width * 0.25), (round(px(azimuth) - im.width / 2), H - im.height))
    church = 1085 / drawn.width
    out.alpha_composite(fade_ends(town, 60, 60), (round(px(-0.4) - church * town.width), H - town.height))
    store("shore", fade_ends(haze(out, (204, 205, 182), 0.16, 0.22), 260, 200), 84)


if __name__ == "__main__":
    alps()
    water()
    boats()
    shore()
