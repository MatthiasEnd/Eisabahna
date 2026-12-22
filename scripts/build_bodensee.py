"""Zeichnet den Ausblick hinter Meckebeure: Bodensee, Schweizer Ufer und Alpen (assets/web/bodensee/).

Alles entsteht ohne Vorlagen mit Tuschelinien, Schraffur und Aquarellflächen wie in ink.py. bodensee.js setzt die Teile zu
einem Panorama zusammen: hinten die Alpen mit dem Säntis, davor der See mit Schiffen, ganz vorne das deutsche Ufer mit der
Schlosskirche von Friedrichshafen.

Aufruf: python3 scripts/build_bodensee.py   (benötigt Pillow und NumPy)
"""
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

import build_durlesbach
from build_alb import art
from build_durlesbach import ROOT
from ink import INK, Sheet

build_durlesbach.OUT = ROOT / "assets" / "web" / "bodensee"
store = build_durlesbach.store

PER_RAD = 1500  # Bildpunkte je Radiant Blickrichtung
FROM, TO = -1.6, 1.15  # Blickrichtung an den Bildrändern, 0 = Fahrtrichtung vor der Kurve
W = round((TO - FROM) * PER_RAD)
SS = 2
px = lambda azimuth: (azimuth - FROM) * PER_RAD


def wash(size, color, rnd, spots=0.1, cell=90):
    """Aquarellfläche mit weichen Flecken."""
    w, h = size
    small = rnd.random((h // cell + 3, w // cell + 3)) * 255
    f = np.asarray(Image.fromarray(small.astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
    return Image.fromarray(np.clip(np.array(color, np.float32) * (1 + spots * (f[..., None] - 0.5) * 2), 0, 255).astype(np.uint8))


def ridge(peaks, rnd, rough, step=3):
    """Grat durch die Gipfel (x, Höhe), dazwischen gezackt. Liefert x- und Höhenwerte."""
    xs = np.arange(0, W + step, step, dtype=float)
    ys = np.interp(xs, *zip(*peaks))
    for wave, share in ((90, 1.0), (38, 0.55), (15, 0.3), (7, 0.14)):
        n = int(W / wave) + 3
        ys += np.interp(xs, np.arange(n) * wave + rnd.random(n) * wave * 0.4, (rnd.random(n) - 0.5) * 2 * rough * share)
    return xs, ys


def fade_ends(im, left, right):
    """Weiche Enden links und rechts (Breite in Bildpunkten)."""
    x = np.arange(im.width)
    ramp = np.clip(x / left, 0, 1) * np.clip((im.width - x) / right, 0, 1)
    ramp = np.repeat((255 * ramp * ramp * (3 - 2 * ramp))[None].astype(np.uint8), im.height, 0)
    im.putalpha(ImageChops.multiply(im.getchannel("A"), Image.fromarray(ramp)))
    return im


def alps():
    H = 230
    rnd = np.random.default_rng(12)
    out = Image.new("RGBA", (W * SS, H * SS))

    def chain(peaks, rough, light, shade, ink, snow=None, stroke=1.0, base=0):
        """Eine Bergkette: helle Sonnenseite, schraffierte Schattenseite, Schnee über der Höhe snow."""
        xs, hs = ridge(peaks, rnd, rough)
        top = (H - base - hs) * SS
        sx = xs * SS
        body = wash(out.size, light, rnd)
        d = ImageDraw.Draw(body, "RGBA")
        # Jede Zacke wirft auf der sonnenabgewandten Seite Schatten: ein Keil vom Gipfel hinunter
        tips = [i for i in range(3, len(xs) - 3) if hs[i] == hs[i - 3 : i + 4].max()]
        for i in tips:
            away = -1 if xs[i] < px(0) else 1
            tall = hs[i]
            reach = tall * (0.5 + 0.35 * rnd.random())
            foot = [(sx[i], top[i])]
            for k in range(1, 6):
                foot.append((sx[i] + away * SS * reach * (0.05 * k + 0.05 * rnd.random()), top[i] + SS * reach * k / 5))
            edge = [(sx[j], top[j]) for j in range(i, max(0, min(len(xs), i + away * int(reach * 0.8 / 3))), away)]
            d.polygon([*foot, *reversed(edge)] if len(edge) > 1 else foot, fill=(*shade, 165))
        if snow:
            white = Image.new("L", out.size, 0)
            w = ImageDraw.Draw(white)
            line = snow + np.interp(xs, np.arange(0, W + 60, 9), (rnd.random(W // 9 + 8)[: len(np.arange(0, W + 60, 9))] - 0.5) * 34)
            w.polygon([*zip(sx, top), *zip(sx[::-1], np.maximum(top, (H - base - line) * SS)[::-1])], fill=205)
            body.paste(Image.new("RGB", out.size, (244, 240, 226)), (0, 0), white)
            for i in tips:  # Schattenseite im Schnee bleibt bläulich
                away = -1 if xs[i] < px(0) else 1
                deep = max(0, hs[i] - snow) * 0.9
                if deep > 4:
                    d.polygon([(sx[i], top[i]), (sx[i] + away * deep * 0.9 * SS, top[i] + deep * SS), (sx[i] + away * deep * 0.15 * SS, top[i] + deep * 1.1 * SS)], fill=(*shade, 120))
        # Schraffur läuft vom Grat schräg nach unten
        for i in range(0, len(xs) - 1, 2):
            away = -1 if xs[i] < px(0) else 1
            falling = (hs[min(i + 2, len(hs) - 1)] - hs[max(0, i - 2)]) * away < 0
            if falling and rnd.random() < 0.85:
                n = hs[i] * (0.12 + 0.34 * rnd.random())
                a = 2 + n * 0.12 * rnd.random()
                d.line([(sx[i] + away * a * 0.4 * SS, top[i] + a * SS), (sx[i] + away * n * 0.55 * SS, top[i] + n * SS)], fill=(*ink, 120), width=round(stroke * SS * 0.6))
        shape = Image.new("L", out.size, 0)
        ImageDraw.Draw(shape).polygon([(0, H * SS), *zip(sx, top), (W * SS, H * SS)], fill=255)
        d.line(list(zip(sx, top)), fill=(*ink, 235), width=round(stroke * SS))
        # Zum Fuß hin versinkt alles im Dunst
        haze = np.clip((np.arange(H * SS) / SS - (H - base - 100)) / 100, 0, 1) ** 1.2 * 150
        body.paste(Image.new("RGB", out.size, (206, 208, 196)), (0, 0), Image.fromarray(np.repeat(haze[:, None].astype(np.uint8), W * SS, 1)))
        body = body.convert("RGBA")
        body.putalpha(shape)
        out.alpha_composite(body)

    at = lambda *pts: [(px(a), h) for a, h in pts]
    # Hochgebirge hinten: Glarner Alpen links bis Bündner Berge, in der Mitte der Säntis mit seinem breiten Rücken
    chain(at((-1.6, 95), (-1.3, 128), (-1.05, 112), (-0.86, 150), (-0.66, 126), (-0.5, 152), (-0.36, 130), (0.35, 128), (0.5, 156), (0.66, 124), (0.84, 134), (1.0, 100), (1.15, 80)),
          15, (176, 190, 196), (128, 148, 162), (88, 104, 118), snow=108, stroke=1.4)
    chain(at((-1.6, 60), (-1.2, 84), (-0.9, 92), (-0.62, 84), (-0.42, 118), (-0.31, 150), (-0.25, 196), (-0.2, 160), (-0.12, 146), (-0.03, 168), (0.05, 138), (0.16, 156), (0.26, 178), (0.32, 142), (0.44, 108), (0.62, 116), (0.78, 88), (1.0, 62), (1.15, 46)),
          14, (170, 184, 182), (110, 132, 142), (58, 72, 82), snow=128, stroke=2.1)
    # Grüne Vorberge
    chain(at((-1.6, 44), (-1.25, 60), (-0.95, 46), (-0.7, 66), (-0.45, 54), (-0.2, 70), (0.0, 56), (0.22, 72), (0.45, 58), (0.7, 70), (0.95, 58), (1.15, 40)),
          3.2, (150, 168, 146), (112, 136, 128), (70, 86, 82), stroke=1.6)
    chain(at((-1.6, 25), (-1.2, 34), (-0.8, 26), (-0.5, 36), (-0.1, 27), (0.2, 37), (0.55, 28), (0.85, 40), (1.15, 26)),
          2, (164, 174, 134), (124, 142, 112), (74, 86, 70), stroke=1.5)
    out = out.resize((W, H), Image.LANCZOS).convert("RGBA")

    # Schweizer Ufer: helle Tupfen von Rorschach und Romanshorn zwischen Baumreihen
    d = ImageDraw.Draw(out, "RGBA")
    for _ in range(900):
        x, r = W * rnd.random(), 1.5 + 2.5 * rnd.random()
        d.ellipse((x - r, H - 3 - r * 1.5, x + r, H), fill=(104, 122, 100, 210))
    for middle, count in ((-1.0, 16), (-0.74, 26), (0.13, 22), (0.58, 26)):
        for _ in range(count):
            x, w, y = px(middle) + rnd.normal(0, 40), 3.5 + 4 * rnd.random(), H - 2 - 9 * rnd.random() ** 2
            d.rectangle((x, y - 4, x + w, y), fill=(236, 226, 200, 255), outline=(80, 74, 66, 200))
            d.polygon([(x - 1, y - 4), (x + w / 2, y - 7.5), (x + w + 1, y - 4)], fill=(172, 96, 74, 255), outline=(80, 60, 50, 200))
        x = px(middle) + 12
        d.rectangle((x, H - 19, x + 4, H - 4), fill=(232, 222, 198, 255), outline=(80, 74, 66, 220))
        d.polygon([(x - 1, H - 19), (x + 2, H - 29), (x + 5, H - 19)], fill=(110, 122, 118, 255), outline=(70, 70, 66, 220))
    store("alps", fade_ends(out, 260, 520), 84)


def water():
    """See von oben (fern, hell) nach unten (nah, dunkler). Wiederholt sich gespiegelt."""
    w, h = 2048, 110
    rnd = np.random.default_rng(4)
    v = (np.arange(h * SS) / (h * SS))[:, None, None]
    far, near = np.array([190, 206, 204], np.float32), np.array([98, 142, 152], np.float32)
    base = np.asarray(wash((w * SS, h * SS), (255, 255, 255), rnd, 0.06, 160), np.float32) / 255
    im = Image.fromarray(np.clip(base * (far + (near - far) * v**0.8), 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im, "RGBA")
    for _ in range(2600):
        t = rnd.random() ** 0.75
        x, y, n = rnd.random() * w * SS, t * h * SS, (10 + 46 * t) * (0.5 + rnd.random()) * SS
        bow = (rnd.random() - 0.5) * 3 * t * SS
        color = (44, 74, 86, int(60 + 90 * t)) if rnd.random() < 0.66 else (236, 236, 218, int(70 + 80 * t))
        d.line([(x, y), (x + n / 2, y + bow), (x + n, y)], fill=color, width=round((0.6 + 0.7 * t) * SS))
    d.line([(0, 1), (w * SS, 1)], fill=(70, 88, 90, 200), width=3)
    store("water", im.resize((w, h), Image.LANCZOS), 82)


def boats():
    """Lädine und Jolle mit Segeln sowie ein Raddampfer."""
    for name, sails, hull in (
        ("sail_a", [[(1.05, 0.15), (1.05, 3.1), (2.75, 3.1)], [(0.95, 0.5), (0.95, 3.1), (0.1, 3.1)]], [(0.05, 3.3), (2.9, 3.3), (2.5, 3.85), (0.45, 3.85)]),
        ("sail_b", [[(1.4, 0.3), (2.7, 0.75), (2.5, 3.0), (1.4, 3.0)], [(1.3, 0.6), (1.3, 3.0), (0.3, 3.0)]], [(0.1, 3.2), (3.0, 3.1), (2.6, 3.8), (0.5, 3.8)]),
    ):
        s = Sheet(3.1, 4.0, 40, 7)
        for k, sail in enumerate(sails):
            s.wash(sail, (240, 228, 200) if k == 0 else (222, 204, 172))
            s.line([*sail, sail[0]], 3)
        s.line([(sails[0][0][0] - 0.05, 0.05), (sails[0][0][0] - 0.05, 3.3)], 4)
        s.wash(hull, (120, 74, 52))
        s.line([*hull, hull[0]], 3.4)
        store(name, s.done(), 86)
    s = Sheet(12, 4.2, 26, 9)
    s.wash([(0.2, 2.7), (11.8, 2.5), (11.2, 3.8), (0.8, 3.8)], (232, 224, 204))
    s.line([(0.2, 2.7), (11.8, 2.5), (11.2, 3.8), (0.8, 3.8), (0.2, 2.7)], 5)
    s.box(0.8, 3.45, 10.45, 0.35, (150, 60, 48))
    s.box(1.8, 1.75, 7.8, 0.85, (244, 236, 214))
    s.frame(1.8, 1.75, 7.8, 0.85, 4)
    for i in range(11):
        s.box(2.1 + i * 0.68, 1.98, 0.34, 0.4, (74, 84, 88))
    s.box(1.3, 1.55, 8.9, 0.2, (176, 142, 98))
    s.line([(1.3, 1.55), (10.2, 1.55)], 4)
    s.box(5.1, 0.1, 0.62, 1.5, (60, 54, 50))
    s.box(5.1, 0.45, 0.62, 0.3, (178, 64, 50))
    s.frame(5.1, 0.1, 0.62, 1.5, 4)
    s.box(4.4, 2.35, 2.1, 1.4, (206, 178, 128))
    s.frame(4.4, 2.35, 2.1, 1.4, 4)
    for i in range(6):
        s.line([(5.45, 3.7), (4.55 + i * 0.36, 2.5)], 2)
    s.line([(1.2, 0.5), (1.2, 2.7)], 3.5)
    s.line([(10.6, 0.7), (10.6, 2.6)], 3.5)
    store("steamer", s.done(), 86)


def shore():
    """Deutsches Ufer: Baumreihen, Dächer und die zwei Türme der Schlosskirche. Rechts steigt ein Waldhang an, der zur Alb überleitet."""
    H = 150
    rnd = np.random.default_rng(23)
    out = Image.new("RGBA", (W, H))
    trees = [art(f"{n}.webp") for n in ("tree_oak", "tree_apple", "tree_birch")]
    trees = [im.resize((round(im.width * 60 / im.height), 60), Image.LANCZOS) for im in trees]

    def tree(x, height, lift=0.0):
        im = trees[int(rnd.random() * 3)]
        im = im.resize((max(2, round(im.width * height / 60)), max(2, round(height))), Image.LANCZOS)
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
    # Ufersaum mit Lücken, durch die das Wasser bis an die Wiese reicht
    for x in np.arange(0, px(0.48), 9):
        gap = np.sin(x / 210) + 0.6 * np.sin(x / 83 + 2)
        if gap > 0.1:
            tree(x + rnd.normal(0, 4), 9 + 11 * rnd.random() * min(1, gap + 0.3))

    # Friedrichshafen: Häuser am Wasser und die Schlosskirche mit ihren beiden Zwiebeltürmen
    s = Sheet(30, 11, 13, 31, ss=3)
    for i in range(17):
        x, w, h = 0.4 + i * 1.72 + 0.4 * s.rnd.random(), 1.5 + 0.7 * s.rnd.random(), 1.1 + 0.9 * s.rnd.random()
        if 11.5 < x + w and x < 19.5:
            continue
        s.box(x, 11 - h, w, h, [(236, 222, 192), (228, 206, 170), (216, 196, 172)][i % 3])
        s.wash([(x - 0.15, 11 - h), (x + 0.3, 11 - h - 0.9), (x + w - 0.3, 11 - h - 0.9), (x + w + 0.15, 11 - h)], (166, 84, 62))
        s.line([(x, 11), (x, 11 - h), (x + 0.3, 10.1 - h), (x + w - 0.3, 10.1 - h), (x + w, 11 - h), (x + w, 11)], 4)
        for k in range(2):
            s.box(x + 0.35 + k * 0.6, 11 - h + 0.35, 0.25, 0.4, (74, 70, 66))
    s.box(14.4, 7.4, 5.0, 3.6, (240, 226, 196))
    s.wash([(14.2, 7.4), (15.0, 5.6), (18.9, 5.6), (19.6, 7.4)], (160, 82, 60))
    s.line([(14.4, 11), (14.4, 7.4), (15.0, 5.6), (18.9, 5.6), (19.4, 7.4), (19.4, 11)], 4.5)
    for i in range(4):
        s.box(15.4 + i * 1.0, 8.2, 0.4, 1.6, (82, 78, 74))
    for x in (12.2, 13.6):
        s.box(x, 3.6, 1.1, 7.4, (244, 232, 204))
        s.box(x + 0.72, 3.6, 0.38, 7.4, (212, 196, 164))
        s.frame(x, 3.6, 1.1, 7.4, 4.5)
        s.line([(x, 6.0), (x + 1.1, 6.0)], 3)
        s.box(x + 0.38, 4.2, 0.34, 0.8, (74, 72, 70))
        c = x + 0.55
        bulb = [(c - 0.6, 3.6), (c - 0.78, 3.0), (c - 0.55, 2.4), (c - 0.2, 2.1), (c - 0.24, 1.6), (c, 0.9), (c + 0.24, 1.6), (c + 0.2, 2.1), (c + 0.55, 2.4), (c + 0.78, 3.0), (c + 0.6, 3.6)]
        s.wash(bulb, (92, 128, 116))
        s.line([*bulb, bulb[0]], 4.5)
        s.line([(c, 0.9), (c, 0.2)], 3)
    town = s.done()
    town = town.resize((round(town.width * 0.72), round(town.height * 0.72)), Image.LANCZOS)
    out.alpha_composite(town, (round(px(-0.47) - town.width / 2), H - town.height))
    for x in np.arange(px(-0.47) - 160, px(-0.47) + 160, 17):
        tree(x + rnd.normal(0, 5), 8 + 5 * rnd.random())

    # Luftperspektive
    haze = Image.new("RGBA", out.size, (204, 205, 182, 78))
    haze.putalpha(ImageChops.multiply(haze.getchannel("A"), out.getchannel("A")))
    out.alpha_composite(haze)
    store("shore", fade_ends(out, 260, 200), 84)


if __name__ == "__main__":
    alps()
    water()
    boats()
    shore()
