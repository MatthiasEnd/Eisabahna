"""
Hauptbahnhof Ulm: Flächen für das Empfangsgebäude, die Bahnsteige und die Halle aus Eisen und Glas.

    python3 scripts/build_station.py    (braucht Pillow und numpy, rechnet auf allen Kernen)

station.js setzt daraus räumliche Körper zusammen. Ein Bild deckt immer ein Feld von BAY Metern Länge ab,
alle Maße unten sind Meter. Wer hier Größen ändert, muss sie in station.js nachziehen.
"""
import math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from ink import Sheet

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "web" / "station"
BAY = 8
STONE = (208, 184, 142)
TRIM = (224, 206, 168)
PLINTH = (164, 146, 116)
GLASS = (84, 98, 100)
WOOD = (112, 74, 48)
IRON = (62, 88, 80)
SLATE = (112, 114, 112)
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"


def save(name, im, quality=86):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6)
    return f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB"


def arc(cx, cy, rx, ry, a0=180, a1=360, n=28):
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def ashlar(s, x, y, w, h, color, row=0.42):
    """Quadermauerwerk mit versetzten Fugen."""
    s.box(x, y, w, h, color, spots=0.12, cell=0.9, shade=(1.04, 0.95))
    rows = max(1, round(h / row))
    for r in range(rows):
        y0, y1 = y + h * r / rows, y + h * (r + 1) / rows
        if r:
            s.line([(x, y0), (x + w, y0)], 0.7, alpha=110)
        at = x + (0.45 if r % 2 else 0.9) * (0.8 + 0.4 * s.rnd.random())
        while at < x + w - 0.15:
            s.line([(at, y0), (at, y1)], 0.6, alpha=100)
            at += 0.9 * (0.8 + 0.4 * s.rnd.random())


def arched(s, cx, foot, w, spring, door=False):
    """Rundbogenfenster oder Tür. foot: Unterkante, spring: Höhe bis zum Bogenansatz."""
    r = w / 2
    top = foot - spring
    band = 0.17
    outer = [(cx - r - band, foot), *arc(cx, top, r + band, r + band), (cx + r + band, foot)]
    s.wash(outer, TRIM, spots=0.08)
    s.line(outer, 1.2)
    for i in range(1, 9):  # Keilsteine
        a = math.radians(180 + 180 * i / 9)
        s.line([(cx + r * math.cos(a), top + r * math.sin(a)), (cx + (r + band) * math.cos(a), top + (r + band) * math.sin(a))], 0.8, alpha=170)
    inner = [(cx - r, foot), *arc(cx, top, r, r), (cx + r, foot)]
    s.wash(inner, GLASS, spots=0.3, cell=0.7, shade=(0.8, 1.15))
    # Himmel spiegelt sich schräg in den Scheiben
    s.wash([(cx - r * 0.9, top + spring * 0.55), (cx - r * 0.1, top - r * 0.75), (cx + r * 0.25, top - r * 0.7), (cx - r * 0.55, top + spring * 0.75)], (128, 144, 142), spots=0.1)
    if door:
        leaf = foot - min(2.3, spring)
        for side in (-1, 1):
            x = cx - r if side < 0 else cx
            s.box(x, leaf, r, foot - leaf, WOOD, cell=0.3)
            s.grain(x, leaf, r, foot - leaf, 14, True)
            s.box(x + r * 0.22, leaf + 0.18, r * 0.56, (foot - leaf) * 0.42, (92, 104, 104))
            s.frame(x + r * 0.22, leaf + 0.18, r * 0.56, (foot - leaf) * 0.42, 0.9)
            s.frame(x + r * 0.2, leaf + (foot - leaf) * 0.56, r * 0.6, (foot - leaf) * 0.34, 0.9)
            s.frame(x, leaf, r, foot - leaf, 1.2)
    else:
        s.line([(cx, top - r), (cx, foot)], 2.6, (228, 218, 190))
        for k in range(1, 4):
            s.line([(cx - r, foot - spring * k / 3.0), (cx + r, foot - spring * k / 3.0)], 2.0 if k < 3 else 2.6, (228, 218, 190))
        s.box(cx - r - 0.24, foot, w + 0.48, 0.14, TRIM)
        s.frame(cx - r - 0.24, foot, w + 0.48, 0.14, 1.0)
    s.line([*inner, inner[0]], 1.4)


def cornice(s, y, w, h=0.34, teeth=True):
    s.box(0, y, w, h, TRIM, spots=0.08)
    s.line([(0, y), (w, y)], 1.4)
    s.line([(0, y + h * 0.4), (w, y + h * 0.4)], 0.8, alpha=170)
    s.line([(0, y + h), (w, y + h)], 1.4)
    if teeth:
        for i in range(round(w / 0.32)):
            s.box(i * 0.32 + 0.08, y + h, 0.16, 0.16, TRIM)
            s.frame(i * 0.32 + 0.08, y + h, 0.16, 0.16, 0.7)
    s.hatch(0, y + h + 0.02, w, 0.3, 0.09, 0.6, 80)


def pilaster(s, x, y0, y1, w=0.42):
    s.box(x - w / 2, y0, w, y1 - y0, TRIM, spots=0.08)
    s.line([(x - w / 2, y0), (x - w / 2, y1)], 1.0)
    s.line([(x + w / 2, y0), (x + w / 2, y1)], 1.3)
    s.hatch(x + w * 0.18, y0, w * 0.3, y1 - y0, 0.05, 0.5, 70)


def wing():
    """Seitenflügel: unten Arkaden mit Türen, oben Zwillingsfenster."""
    H = 8.6
    s = Sheet(BAY, H, 84, 21)
    ashlar(s, 0, 0, BAY, H, STONE)
    for bay in range(2):
        cx = 2 + bay * 4
        arched(s, cx, H - 0.05 if bay else H - 0.95, 1.9, 2.35 if bay else 1.5, door=bool(bay))
        for dx in (-0.62, 0.62):
            arched(s, cx + dx, 3.55, 0.86, 1.45)
        s.box(cx - 0.42, 0.98, 0.84, 0.5, TRIM)
        s.frame(cx - 0.42, 0.98, 0.84, 0.5, 0.8)
    s.box(0, H - 0.5, 0.82, 0.5, PLINTH)
    s.box(3.1, H - 0.5, 1.72, 0.5, PLINTH)
    s.box(7.2, H - 0.5, 0.8, 0.5, PLINTH)
    cornice(s, 4.25, BAY, 0.26, False)
    for x in (0, 4, 8):
        pilaster(s, x, 0.3, H)
    cornice(s, 0.0, BAY, 0.42)
    return save("wing", s.done())


def pavilion():
    """Mittelbau: drei Geschosse mit hohen Saalfenstern."""
    H = 12
    s = Sheet(BAY, H, 80, 22)
    ashlar(s, 0, 0, BAY, H, (214, 190, 148))
    for bay in range(2):
        cx = 2 + bay * 4
        arched(s, cx, H - 0.05, 2.3, 2.35, door=True)
        arched(s, cx, 7.15, 2.2, 2.3)
        for dx in (-0.95, 0, 0.95):
            s.box(cx + dx - 0.3, 1.35, 0.6, 1.25, GLASS, shade=(0.8, 1.2))
            s.line([(cx + dx, 1.35), (cx + dx, 2.6)], 2.0, (228, 218, 190))
            s.line([(cx + dx - 0.3, 1.9), (cx + dx + 0.3, 1.9)], 1.8, (228, 218, 190))
            s.frame(cx + dx - 0.36, 1.29, 0.72, 1.37, 1.6)
        # Balkonbrüstung
        s.box(cx - 1.5, 7.25, 3.0, 0.62, TRIM)
        for i in range(12):
            s.box(cx - 1.42 + i * 0.245, 7.34, 0.12, 0.44, (120, 104, 80))
        s.frame(cx - 1.5, 7.25, 3.0, 0.62, 1.3)
    cornice(s, 8.0, BAY, 0.28, False)
    cornice(s, 3.0, BAY, 0.26, False)
    for x in (0, 4, 8):
        pilaster(s, x, 0.4, H, 0.56)
    cornice(s, 0.0, BAY, 0.5)
    return save("pavilion", s.done())


def lettering(s, x, y, w, h, text, plate=(44, 66, 88)):
    """Emailletafel mit Schrift."""
    s.box(x, y, w, h, plate, spots=0.06)
    s.frame(x, y, w, h, 2.2)
    s.frame(x + 0.07, y + 0.07, w - 0.14, h - 0.14, 1.2, color=(232, 224, 200))
    font = ImageFont.truetype(FONT, round(h * 0.72 * s.k))
    d = ImageDraw.Draw(s.rgb)
    d.text(((x + w / 2) * s.k, (y + h / 2) * s.k), text, font=font, fill=(240, 232, 208), anchor="mm")


def dial(s, cx, cy, r):
    """Bahnhofsuhr, fünf vor halb elf."""
    ring = arc(cx, cy, r, r, 0, 360, 48)
    s.wash(arc(cx, cy, r * 1.16, r * 1.16, 0, 360, 48), (58, 50, 40))
    s.wash(ring, (242, 235, 214), spots=0.05)
    s.line(ring, 1.6)
    for i in range(12):
        a = math.radians(i * 30)
        s.line([(cx + r * 0.78 * math.cos(a), cy + r * 0.78 * math.sin(a)), (cx + r * 0.94 * math.cos(a), cy + r * 0.94 * math.sin(a))], 2.4 if i % 3 == 0 else 1.4)
    for hour, length, width in ((10.42 / 12, 0.52, 4.0), (25 / 60, 0.8, 2.6)):
        a = math.radians(hour * 360 - 90)
        s.line([(cx, cy), (cx + r * length * math.cos(a), cy + r * length * math.sin(a))], width, wobble=0.2)


def end_wall():
    """Giebelseite, auf die man zufährt: Uhr und Stationsname."""
    return gable("end_wall", 23, True)


def pavilion_end():
    """Giebel des Mittelbaus, er schaut über das Dach des Seitenflügels."""
    return gable("pavilion_end", 36, False)


def gable(name, seed, front):
    W, H, eave = 9, 11.6, 3.0
    s = Sheet(W, H, 84 if front else 60, seed)
    ashlar(s, 0, eave, W, H - eave, STONE)
    s.wash([(0, eave), (W / 2, 0.1), (W, eave)], STONE, spots=0.12, cell=0.8)
    for x in (1.7, 4.5, 7.3):
        arched(s, x, eave + 3.55, 1.15, 1.5)
        arched(s, x, H - (0.05 if x == 4.5 else 0.95), 1.7, 2.3 if x == 4.5 else 1.45, door=x == 4.5)
    s.box(0, H - 0.5, 3.45, 0.5, PLINTH)
    s.box(5.55, H - 0.5, 3.45, 0.5, PLINTH)
    cornice(s, eave + 4.25, W, 0.26, False)
    for x in (0.2, 3.1, 5.9, W - 0.2):
        pilaster(s, x, eave + 0.3, H, 0.4)
    if front:
        lettering(s, 2.55, eave + 0.42, 3.9, 0.98, "ULM")
        dial(s, W / 2, eave - 0.95, 0.72)
    else:
        arched(s, W / 2, eave - 0.2, 1.0, 0.9)
    for (ax, ay), (bx, by) in (((0, eave), (W / 2, 0.1)), ((W / 2, 0.1), (W, eave))):  # Giebelgesims
        s.wash([(ax, ay), (bx, by), (bx, by + 0.36), (ax, ay + 0.36)], TRIM)
        s.line([(ax, ay), (bx, by)], 2.2)
        s.line([(ax, ay + 0.36), (bx, by + 0.36)], 1.2)
    s.line([(0, eave), (0, H)], 2)
    s.line([(W, eave), (W, H)], 2)
    return save(name, s.done())


def roof():
    """Schieferdach, oben die Firstseite."""
    H = 5.4
    s = Sheet(BAY, H, 70, 24)
    s.box(0, 0, BAY, H, SLATE, spots=0.16, cell=1.2, shade=(1.12, 0.92))
    rows = 18
    for r in range(rows):
        y = H * r / rows
        s.line([(0, y), (BAY, y)], 0.8, alpha=130)
        x = (0.2 if r % 2 else 0.0) + 0.05 * s.rnd.random()
        while x < BAY:
            s.line([(x, y), (x, y + H / rows)], 0.6, alpha=105)
            if s.rnd.random() < 0.08:
                s.box(x, y, 0.4, H / rows, (134, 128, 116) if s.rnd.random() < 0.5 else (92, 98, 102))
            x += 0.4
    for x in (2, 6):  # Gauben
        s.wash([(x - 0.55, 3.6), (x - 0.55, 2.5), (x, 1.9), (x + 0.55, 2.5), (x + 0.55, 3.6)], TRIM)
        s.wash([(x - 0.32, 3.5), (x - 0.32, 2.75), (x, 2.45), (x + 0.32, 2.75), (x + 0.32, 3.5)], (70, 80, 82))
        s.line([(x - 0.7, 2.62), (x, 1.84), (x + 0.7, 2.62)], 3.4, (70, 62, 52))
        s.line([(x - 0.55, 2.5), (x - 0.55, 3.6), (x + 0.55, 3.6), (x + 0.55, 2.5)], 1.3)
    s.box(0, 0, BAY, 0.16, (84, 84, 82))
    s.line([(0, 0.16), (BAY, 0.16)], 1.2)
    s.box(0, H - 0.18, BAY, 0.18, (96, 108, 100))
    s.line([(0, H - 0.18), (BAY, H - 0.18)], 1.2)
    return save("roof", s.done(), 82)


def platform():
    """Bahnsteig: Pflaster mit heller Kante, gemauerte Seite und Stirnwand."""
    out = []
    W = 5
    s = Sheet(W, BAY, 58, 25)  # links die Gleiskante
    s.box(0, 0, W, BAY, (180, 168, 142), spots=0.12, cell=1.2)
    for r in range(16):
        y = BAY * r / 16
        s.line([(0.62, y), (W, y)], 0.7, alpha=110)
        for c in range(9):
            x = 0.62 + (c + (0.5 if r % 2 else 0)) * 0.52
            s.line([(x, y), (x, y + BAY / 16)], 0.6, alpha=90)
            if s.rnd.random() < 0.14:
                s.box(x, y, 0.5, BAY / 16, (168, 154, 126) if s.rnd.random() < 0.5 else (196, 184, 156))
    s.box(0, 0, 0.62, BAY, (206, 196, 170), spots=0.08)
    for r in range(5):
        s.line([(0, BAY * r / 5), (0.62, BAY * r / 5)], 1.0)
    s.line([(0.62, 0), (0.62, BAY)], 1.3)
    s.box(0.74, 0, 0.13, BAY, (238, 230, 206), spots=0.1)
    out.append(save("platform_top", s.done(), 80))
    for name, w, seed in (("platform_side", BAY, 26), ("platform_front", W, 27)):
        s = Sheet(w, 0.55, 110, seed)
        ashlar(s, 0, 0.16, w, 0.39, (150, 136, 110), 0.2)
        s.hatch(0, 0.17, w, 0.16, 0.05, 0.7, 120)
        s.box(0, 0, w, 0.16, (210, 200, 174))
        s.line([(0, 0), (w, 0)], 1.2)
        s.line([(0, 0.16), (w, 0.16)], 1.6)
        for i in range(round(w / 1.6) + 1):
            s.line([(i * 1.6, 0), (i * 1.6, 0.16)], 1.1)
        s.line([(0, 0.545), (w, 0.545)], 1.6)
        out.append(save(name, s.done()))
    return "\n".join(out)


def canopy():
    """Bahnsteigdach von unten, sein gezacktes Traufbrett und eine gusseiserne Stütze."""
    out = []
    s = Sheet(4.4, BAY, 58, 28)  # links die Gleisseite, von unten gesehen
    s.box(0, 0, 4.4, BAY, (150, 118, 82), spots=0.14, cell=0.8)
    for i in range(1, 28):
        s.line([(4.4 * i / 28, 0), (4.4 * i / 28, BAY)], 0.7, alpha=130)
    for r in range(5):
        y = BAY * r / 4 - (0.2 if r == 4 else 0)
        s.box(0, y, 4.4, 0.2, IRON)
        s.line([(0, y), (4.4, y)], 1.3)
        s.line([(0, y + 0.2), (4.4, y + 0.2)], 1.3)
    out.append(save("canopy", s.done(), 80))

    s = Sheet(BAY, 0.62, 100, 29)
    n = 32
    for i in range(n):
        x, w = BAY * i / n, BAY / n
        tone = (214, 200, 166) if i % 2 else (92, 122, 106)
        ring = [(x, 0.12), (x + w, 0.12), (x + w, 0.4), (x + w * 0.8, 0.5), (x + w / 2, 0.6), (x + w * 0.2, 0.5), (x, 0.4)]
        s.wash(ring, tone)
        s.line([*ring, ring[0]], 1.0)
    s.box(0, 0, BAY, 0.16, IRON)
    s.frame(0, 0, BAY, 0.16, 1.2)
    out.append(save("valance", s.done()))

    s = Sheet(1.9, 3.7, 110, 30)
    cx = 0.95
    s.box(cx - 0.2, 3.3, 0.4, 0.4, IRON)
    s.frame(cx - 0.2, 3.3, 0.4, 0.4, 1.4)
    s.box(cx - 0.085, 0.55, 0.17, 2.75, IRON, cell=0.2)
    s.hatch(cx + 0.02, 0.55, 0.06, 2.75, 0.02, 0.6, 130)
    s.frame(cx - 0.085, 0.55, 0.17, 2.75, 1.3)
    for y in (0.72, 1.0, 3.12):
        s.box(cx - 0.14, y, 0.28, 0.09, (84, 112, 102))
        s.frame(cx - 0.14, y, 0.28, 0.09, 1.1)
    for side in (-1, 1):  # geschwungene Kopfbänder
        curve = [(cx + side * (0.09 + 0.8 * t), 1.0 - 0.92 * math.sin(t * math.pi / 2) ** 0.9) for t in np.linspace(0, 1, 14)]
        s.line(curve, 6.2, wobble=0.2)
        s.line(curve, 3.4, (92, 122, 112), wobble=0.2)
        loop = arc(cx + side * 0.36, 0.36, 0.17, 0.17, 0, 360, 22)
        s.line(loop, 4.0, wobble=0.2)
        s.line(loop, 1.8, (92, 122, 112), wobble=0.2)
    s.box(0, 0, 1.9, 0.12, IRON)
    s.frame(0, 0, 1.9, 0.12, 1.2)
    out.append(save("post", s.done(), 90))
    return "\n".join(out)


HALL_W, HALL_H, SPRING = 10.4, 10.0, 4.9  # Breite samt Stützen, Scheitelhöhe, Höhe des Bogenansatzes


def rib(s):
    """Bogenbinder aus zwei Gurten mit Fachwerk, darunter zwei Stützen."""
    cx, base = HALL_W / 2, HALL_H - SPRING
    ro, ri = (cx - 0.04, base - 0.06), (cx - 0.52, base - 0.6)
    outer, inner = arc(cx, base, *ro, n=60), arc(cx, base, *ri, n=60)
    for i in range(0, 60, 2):
        for a, b in ((outer[i], inner[i + 1]), (inner[i + 1], outer[i + 2])):
            s.line([a, b], 4.2, wobble=0.2)
            s.line([a, b], 2.2, (92, 120, 110), wobble=0.2)
    for curve in (outer, inner):
        s.line(curve, 8.5, wobble=0.1)
        s.line(curve, 5.4, IRON, wobble=0.1)
        s.line([(x, y + 0.02) for x, y in curve], 1.6, (124, 150, 138), wobble=0.2)
    for x in (0.04, HALL_W - 0.52):
        s.box(x, base, 0.48, SPRING, IRON, cell=0.3, shade=(1.1, 0.9))
        s.box(x + 0.09, base + 0.4, 0.09, SPRING - 1.1, (96, 124, 114))
        s.hatch(x + 0.28, base, 0.18, SPRING, 0.03, 0.8, 120)
        s.frame(x, base, 0.48, SPRING, 1.8)
        for y, h in ((base, 0.22), (base + 0.3, 0.1), (HALL_H - 0.62, 0.62)):
            s.box(x - 0.03, y, 0.54, h, (80, 108, 98))
            s.frame(x - 0.03, y, 0.54, h, 1.5)


def hall_rib():
    s = Sheet(HALL_W, HALL_H, 80, 31)
    rib(s)
    return save("hall_rib", s.done(), 84)


def hall_front():
    """Vorderer Bogen: verglastes Feld mit Uhr und dem Namen der Stadt."""
    s = Sheet(HALL_W, HALL_H, 84, 32)
    cx, base = HALL_W / 2, HALL_H - SPRING
    rx, ry = cx - 0.5, base - 0.58
    field = [(cx - rx, base), *arc(cx, base, rx, ry, n=60), (cx + rx, base)]
    s.wash(field, (176, 194, 188), spots=0.12, cell=1.4, shade=(1.08, 0.94))
    for i in range(7):
        x = cx - rx + (0.3 + i * 1.35)
        s.wash([(x, base), (x + 0.5, base), (x + 1.7, base - 3.2), (x + 1.2, base - 3.2)], (194, 210, 202), spots=0.06)
    s.cutout([(0, 0), (HALL_W, 0), (HALL_W, base), *reversed(arc(cx, base, rx, ry, n=60)), (0, base)])
    for i in range(1, 16):  # Strahlen und Ringe der Verglasung
        a = math.radians(180 + 180 * i / 16)
        s.line([(cx + rx * 0.3 * math.cos(a), base + ry * 0.3 * math.sin(a)), (cx + rx * math.cos(a), base + ry * math.sin(a))], 2.8 if i % 2 == 0 else 1.6, IRON if i % 2 == 0 else (52, 60, 54), wobble=0.3)
    for f in (0.3, 0.55, 0.78):
        s.line(arc(cx, base, rx * f, ry * f, n=44), 2.4, IRON, wobble=0.3)
    # Glas leicht durchsichtig, Eisen deckend
    glass = np.asarray(s.rgb, dtype=np.int16).mean(axis=2) > 140
    alpha = np.asarray(s.alpha).copy()
    alpha[glass] = (alpha[glass] * 0.62).astype(np.uint8)
    s.alpha = Image.fromarray(alpha)
    rib(s)
    s.box(0.3, base - 0.16, HALL_W - 0.6, 0.3, IRON)
    s.frame(0.3, base - 0.16, HALL_W - 0.6, 0.3, 1.8)
    lettering(s, cx - 1.9, base - 0.5, 3.8, 1.02, "ULM")
    dial(s, cx, base - 1.75, 0.82)
    return save("hall_front", s.done(), 86)


def hall_glass():
    """Ein Streifen Glasdach zwischen zwei Bindern: Sprossen deckend, Scheiben durchsichtig."""
    s = Sheet(BAY, 2.2, 70, 33)
    s.box(0, 0, BAY, 2.2, (200, 212, 200), spots=0.14, cell=1.0)
    im = s.done()
    im.putalpha(92)
    bars = Sheet(BAY, 2.2, 70, 34)
    for i in range(1, 12):
        bars.line([(BAY * i / 12, 0), (BAY * i / 12, 2.2)], 2.4 if i % 3 == 0 else 1.4, IRON)
    for y in (0.04, 2.14):
        bars.line([(0, y), (BAY, y)], 5.0, IRON, wobble=0.2)
    im.alpha_composite(bars.done())
    return save("hall_glass", im, 84)


def lamp():
    """Bahnsteiglaterne mit zwei Glaskugeln."""
    s = Sheet(1.5, 3.4, 120, 35)
    cx = 0.75
    s.box(cx - 0.15, 3.1, 0.3, 0.3, IRON)
    s.frame(cx - 0.15, 3.1, 0.3, 0.3, 1.3)
    s.box(cx - 0.05, 0.3, 0.1, 2.8, IRON)
    s.frame(cx - 0.05, 0.3, 0.1, 2.8, 1.2)
    for y in (0.9, 2.5):
        s.box(cx - 0.1, y, 0.2, 0.08, (84, 112, 102))
        s.frame(cx - 0.1, y, 0.2, 0.08, 1.0)
    for side in (-1, 1):
        arm = [(cx + side * 0.05, 0.86), (cx + side * 0.24, 0.62), (cx + side * 0.48, 0.66), (cx + side * 0.5, 0.52)]
        s.line(arm, 5.0, wobble=0.2)
        s.line(arm, 2.6, (92, 122, 112), wobble=0.2)
        globe = arc(cx + side * 0.5, 0.34, 0.19, 0.21, 0, 360, 30)
        s.wash(globe, (246, 232, 186), spots=0.08, shade=(1.02, 0.9))
        s.line(globe, 1.5)
        s.box(cx + side * 0.5 - 0.08, 0.08, 0.16, 0.07, IRON)
        s.frame(cx + side * 0.5 - 0.08, 0.08, 0.16, 0.07, 1.0)
    s.line([(cx, 0.3), (cx, 0.06)], 4)
    return save("lamp", s.done(), 90)


if __name__ == "__main__":
    with ProcessPoolExecutor() as pool:
        for job in [pool.submit(f) for f in (end_wall, pavilion_end, wing, pavilion, hall_front, hall_rib, roof, platform, canopy, hall_glass, lamp)]:
            print(job.result())
