"""
Landschaft der Schwäbischen Alb.

    python3 scripts/build_alb.py    (braucht Pillow und numpy)

* alb_trauf.webp: durchgehender Albtrauf für den Horizont, zusammengesetzt aus den gemalten Albbergen.
* juniper.webp: Säulenwacholder aus lauter kleinen Zweigen der vorhandenen Tanne.
* rock_a.webp, rock_b.webp, sheep_a.webp, sheep_b.webp: Kalkfelsen und Schafe der Wacholderheide, gezeichnet mit ink.py.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from ink import INK, Sheet

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "assets" / "web"
OUT = WEB / "scenery"


def art(name):
    im = Image.open(WEB / name).convert("RGBA")
    return im.crop(im.getchannel("A").point(lambda a: 255 if a > 16 else 0).getbbox())


def save(name, im, quality=86):
    im.save(OUT / f"{name}.webp", "WEBP", quality=quality, method=6)
    print(f"{name}.webp  {im.width}x{im.height}  {(OUT / f'{name}.webp').stat().st_size // 1024} KB")


def fade(im, left=0.0, right=0.0, bottom=0.0):
    """Blendet ein Bild an den Rändern weich aus (Anteile der Breite und Höhe)."""
    w, h = im.size
    x, y = np.arange(w)[None, :] / w, np.arange(h)[:, None] / h
    ramp = np.ones((h, w), dtype=np.float32)
    for edge, span in ((x, left), (1 - x, right), (1 - y, bottom)):
        if span:
            ramp = ramp * np.clip(edge / span, 0, 1) ** 1.3
    out = im.copy()
    out.putalpha(ImageChops.multiply(im.getchannel("A"), Image.fromarray((ramp * 255).astype(np.uint8))))
    return out


def trauf():
    """Tafelberge mit weißen Felsbändern, dazwischen Kegelberge und Täler. Die Enden passen gespiegelt aneinander."""
    W, H = 3000, 250
    cliff, ridge, dome, castle = art("scenery/alb_cliff.webp"), art("scenery/alb_ridge.webp"), art("scenery/alb_round.webp"), art("scenery/alb_castle.webp")
    out = Image.new("RGBA", (W, H))
    rnd = np.random.default_rng(5)

    # Hintere Kette: lange, fast waagrechte Kante im blauen Dunst
    far = Image.new("RGB", (W, H))
    shape = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(far, "RGBA")
    x = np.arange(0, W + 8, 8)
    edge = 92 + 9 * np.sin(x / 260) + 6 * np.sin(x / 97 + 1) + 2 * rnd.random(len(x))
    ring = [(0, H), *zip(x.tolist(), edge.tolist()), (W, H)]
    d.polygon(ring, fill=(138, 156, 158))
    ImageDraw.Draw(shape).polygon(ring, fill=255)
    for i in range(0, W, 9):
        top = float(np.interp(i, x, edge))
        d.line([(i, top + 6 + 20 * rnd.random()), (i - 16, top + 34 + 40 * rnd.random())], fill=(92, 112, 118, 80), width=1)
    d.line(list(zip(x.tolist(), edge.tolist())), fill=(78, 92, 96, 220), width=2)
    far.putalpha(shape)
    out.alpha_composite(far)

    def put(im, at, width, height, flip=False, **edges):
        im = im.resize((width, height), Image.LANCZOS)
        if flip:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        cut = max(0, -at)
        out.alpha_composite(fade(im, **edges).crop((cut, 0, width, height)), (at + cut, H - height))

    put(dome, 560, 760, 170, right=0.2)
    put(dome, 1820, 760, 160, True, left=0.2)
    # Jeder Tafelberg besteht aus zwei Hälften, deren Hochflächen ineinander übergehen
    put(ridge, -420, 860, 212, right=0.25)
    put(cliff, 150, 860, 206, left=0.3)
    put(castle, 900, 700, 214, left=0.12)
    put(ridge, 1330, 900, 222, right=0.25)
    put(cliff, 1920, 880, 214, left=0.3)
    put(ridge, 2480, 860, 204)
    save("alb_trauf", out.filter(ImageFilter.UnsharpMask(1.2, 60, 2)), 84)


def juniper():
    """Säulenwacholder: viele kleine Tannenspitzen, von außen nach innen und von oben nach unten geschichtet."""
    twig = art("pine.webp")
    twig = twig.crop((0, 0, twig.width, round(twig.height * 0.5)))
    w, h = 210, 470
    out = Image.new("RGBA", (w, h))
    rnd = np.random.default_rng(11)
    for layer in range(3):
        for y in np.linspace(26, h - 30, 24):
            t = y / h
            half = 74 * min(1, (t / 0.42) ** 0.62) * (1 if t < 0.82 else 1 - (t - 0.82) * 1.5) * (1 - 0.3 * layer)
            for side in (-1, 1) if layer < 2 else (0,):
                size = round(44 + 30 * rnd.random())
                sprig = twig.resize((size, round(size * 1.05)), Image.LANCZOS).rotate(-side * (16 + 14 * rnd.random()), Image.BICUBIC, expand=True)
                tone = (0.7 + 0.16 * layer + 0.12 * rnd.random()) * (1.04 if side < 0 else 0.88)
                arr = np.array(sprig).astype(np.float32)
                arr[..., :3] = np.clip(arr[..., :3] * np.array([0.86, 0.98, 0.9]) * tone + np.array([6, 8, 8]), 0, 255)
                sprig = Image.fromarray(arr.astype(np.uint8), "RGBA")
                x = w / 2 + side * (half - size * 0.34) + rnd.normal(0, 5)
                out.alpha_composite(sprig, (max(0, round(x - sprig.width / 2)), max(0, min(h - sprig.height, round(y - sprig.height / 2)))))
    save("juniper", out.crop(out.getbbox()))


def rocks():
    """Kalkfelsen: helle, senkrecht zerklüftete Blöcke mit Grasnarbe, am Fuß mit Grasbüscheln verdeckt."""
    tuft = art("grass_tuft.webp")
    for name, seed, W, H, blocks in (
        ("rock_a", 4, 5.6, 3.0, ((0.3, 1.0, 1.1), (1.2, 1.5, 2.1), (2.5, 1.3, 2.75), (3.6, 1.0, 1.9), (4.4, 0.9, 0.9))),
        ("rock_b", 8, 3.4, 3.4, ((0.25, 0.9, 1.3), (0.9, 1.1, 3.1), (1.8, 0.8, 2.2), (2.4, 0.75, 1.0))),
    ):
        s = Sheet(W, H, 110, seed)
        rnd = s.rnd
        for x, w, h in sorted(blocks, key=lambda b: -b[2]):
            top = H - 0.12 - h
            left, right = x + 0.1 * rnd.random(), x + w
            ring = [(left - 0.12, H - 0.1), (left, H - h * 0.45), (left + 0.08, top + 0.16), (left + w * 0.3, top), (left + w * 0.72, top + 0.06), (right - 0.04, top + 0.24), (right + 0.02, H - h * 0.4), (right + 0.14, H - 0.1)]
            s.wash(ring, (222, 212, 186), spots=0.12, cell=0.3, shade=(1.05, 0.88))
            split = left + w * (0.5 + 0.16 * rnd.random())
            shade = [(split, top + 0.05), (right - 0.04, top + 0.24), (right + 0.02, H - h * 0.4), (right + 0.14, H - 0.1), (split + 0.1, H - 0.1), (split - 0.05, H - h * 0.5)]
            s.wash(shade, (176, 166, 144), spots=0.14, cell=0.25, shade=(1.05, 0.85))
            s.hatch(split, top + 0.2, right - split, h * 0.8, 0.07, 0.8, 120, 0.12)
            for _ in range(int(w * 5)):  # Klüfte
                fx, fy = left + w * (0.08 + 0.84 * rnd.random()), top + 0.12 + h * 0.5 * rnd.random()
                length = h * (0.15 + 0.35 * rnd.random())
                s.line([(fx, fy), (fx + 0.05 * rnd.normal(), fy + length * 0.5), (fx + 0.07 * rnd.normal(), min(H - 0.15, fy + length))], 1.0 + 0.6 * rnd.random(), alpha=200)
            for _ in range(int(h * 2)):  # Schichtfugen
                fy = top + 0.3 + (h - 0.5) * rnd.random()
                fx = left + w * 0.6 * rnd.random()
                s.line([(fx, fy), (min(right, fx + w * (0.2 + 0.25 * rnd.random())), fy + 0.03)], 0.8, alpha=150)
            s.line([*ring], 1.9)
            grass = [(left + 0.02, top + 0.2), (left + w * 0.3, top - 0.04), (left + w * 0.72, top + 0.02), (right - 0.02, top + 0.26)]
            low = [(gx, gy + 0.1 + 0.1 * rnd.random()) for gx, gy in reversed(grass)]
            s.wash([*grass, *low], (138, 148, 96), spots=0.2, cell=0.1)
            for gx in np.arange(left + 0.03, right - 0.03, 0.045):
                gy = float(np.interp(gx, *zip(*grass)))
                s.line([(gx, gy + 0.05), (gx + 0.03 * rnd.normal(), gy - 0.05 - 0.05 * rnd.random())], 0.9, (72, 82, 48), 230)
        im = s.done()
        for x in np.arange(0, W, 0.2):
            size = 0.34 + 0.24 * rnd.random()
            sprig = tuft.resize((round(size * 110), round(size * 70)), Image.LANCZOS)
            im.alpha_composite(sprig, (min(im.width - sprig.width, round(x * 110)), im.height - sprig.height))
        save(name, im.crop(im.getbbox()))


def sheep():
    """Weidendes und stehendes Schaf, gut 40 Pixel groß im Bild, deshalb mit kräftigem Strich."""
    for name, grazing, seed in (("sheep_a", True, 3), ("sheep_b", False, 9)):
        s = Sheet(1.5, 1.05, 170, seed)
        wool, face = (226, 214, 186), (74, 60, 48)
        for x in (0.42, 0.56, 0.98, 1.1):
            s.box(x, 0.66, 0.075, 0.36, face, spots=0.1)
            s.frame(x, 0.66, 0.075, 0.36, 1.3)

        def blob(cx, cy, rx, ry, bumps, color, size=0.09):
            ring = []
            for i in range(bumps * 8):
                a = i / (bumps * 8) * math.tau
                r = 1 + size * abs(math.sin(a * bumps / 2))
                ring.append((cx + rx * r * math.cos(a), cy + ry * r * math.sin(a)))
            s.wash(ring, color, spots=0.14, cell=0.12, shade=(1.08, 0.78))
            s.line([*ring, ring[0]], 1.5, wobble=0.4)

        hx, hy = (0.2, 0.74) if grazing else (0.24, 0.3)
        blob(0.78, 0.5, 0.45, 0.26, 15, wool)
        for _ in range(46):  # Wollkringel
            a, r = s.rnd.random() * math.tau, s.rnd.random() ** 0.5 * 0.82
            x, y = 0.78 + 0.45 * r * math.cos(a), 0.5 + 0.26 * r * math.sin(a)
            s.line([(x - 0.03, y), (x, y + 0.025), (x + 0.03, y)], 0.8, alpha=130)
        blob((hx + 0.42) / 2 + 0.02, (hy + 0.44) / 2, 0.13, 0.15, 7, wool)
        head = [(hx - 0.13, hy + 0.09), (hx - 0.09, hy - 0.02), (hx + 0.05, hy - 0.09), (hx + 0.12, hy + 0.0), (hx + 0.06, hy + 0.1), (hx - 0.06, hy + 0.15)]
        if grazing:
            head = [(hx - 0.08, hy + 0.2), (hx - 0.09, hy + 0.06), (hx, hy - 0.08), (hx + 0.12, hy - 0.02), (hx + 0.08, hy + 0.1), (hx, hy + 0.21)]
        s.wash(head, face)
        s.line([*head, head[0]], 1.3)
        s.line([(hx + 0.08, hy - 0.06), (hx + 0.19, hy - 0.02)], 3.2, face)
        im = s.done()
        save(name, im.crop(im.getbbox()))


if __name__ == "__main__":
    trauf()
    juniper()
    rocks()
    sheep()
