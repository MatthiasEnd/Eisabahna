"""Zeichnet die Flächen der räumlichen Körper (assets/web/props/): Kisten, Balken, Träger, Absperrungen und Steine.

props.js klebt sie auf Quader, die durch dieselbe Kamera laufen wie die Landschaft. So steht jede Ecke auf dem Boden.
Farben und Strich folgen den Baustellenbildern. Aufruf: python3 scripts/build_props.py   (benötigt Pillow und NumPy)
"""
import math
from pathlib import Path

from ink import INK, Sheet

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "web" / "props"
WOOD = (178, 142, 98)
WOOD_SIDE = (146, 112, 76)
TIE = (134, 103, 73)
TIE_SIDE = (106, 80, 57)
STEEL = (128, 126, 124)
STEEL_DARK = (74, 72, 72)


def save(name, sheet, quality=84):
    OUT.mkdir(parents=True, exist_ok=True)
    im = sheet.done()
    if im.getchannel("A").getextrema()[0] == 255:
        im = im.convert("RGB")
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


def lumber(prefix, front, side, cols, rows, log, length, seed):
    """Balkenstapel: Hirnholz vorne, Bretter an der Seite, Auflage oben."""
    w, h = cols * log, rows * log
    s = Sheet(w, h, 170, seed)
    s.box(0, 0, w, h, (52, 38, 26))
    for r in range(rows):
        for c in range(cols):
            x, y = c * log + 0.008, r * log + 0.008
            a = log - 0.016
            tone = 0.88 + 0.22 * s.rnd.random()
            s.box(x, y, a, a, [v * tone for v in front], cell=0.12)
            # Jahresringe und Risse
            cx, cy = x + a * (0.3 + 0.4 * s.rnd.random()), y + a * (0.3 + 0.4 * s.rnd.random())
            for k in range(1, 4):
                rad = a * 0.13 * k
                arc = [(min(x + a, max(x, cx + rad * math.cos(t))), min(y + a, max(y, cy + rad * 0.8 * math.sin(t)))) for t in [i * 0.5 + k for i in range(8)]]
                s.line(arc, 0.45, INK, 105)
            for _ in range(3):
                t = s.rnd.random() * 6.28
                s.line([(cx, cy), (min(x + a, max(x, cx + a * 0.4 * math.cos(t))), min(y + a, max(y, cy + a * 0.4 * math.sin(t))))], 0.5, INK, 130)
            s.frame(x, y, a, a, 1.25)
    save(f"{prefix}_front", s)
    s = Sheet(length, h, 120, seed + 1)
    s.box(0, 0, length, h, (46, 34, 24))
    for r in range(rows):
        s.plank(0, r * log + 0.01, length, log - 0.02, side, edge=1.3)
        s.hatch(0, r * log + log * 0.62, length, log * 0.34, 0.05, 0.4, 70, 0.3)
    save(f"{prefix}_side", s)
    s = Sheet(w, length, 110, seed + 2)
    for c in range(cols):
        s.plank(c * log, 0, log, length, [v * 1.07 for v in front], vertical=True, edge=1.2)
    save(f"{prefix}_top", s)


def crate(seed):
    s = Sheet(1.2, 1.0, 190, seed)
    for i in range(5):
        s.plank(0.0, i * 0.2, 1.2, 0.2, WOOD, edge=0.9)
    s.hatch(0.12, 0.1, 0.96, 0.8, 0.07, 0.4, 60, 0.4)
    d = 0.13
    brace = [(d, 1 - d - 0.12), (1.2 - d - 0.12, d), (1.2 - d, d), (1.2 - d, d + 0.12), (d + 0.12, 1 - d), (d, 1 - d)]
    s.wash(brace, (186, 150, 104), cell=0.2)
    s.line([*brace, brace[0]], 1.1)
    for x, y, w, h, v in ((0, 0, 1.2, d, False), (0, 1 - d, 1.2, d, False), (0, 0, d, 1, True), (1.2 - d, 0, d, 1, True)):
        s.plank(x, y, w, h, (190, 154, 108), vertical=v, edge=1.3)
    for x in (d / 2, 1.2 - d / 2):
        for y in (d / 2, 1 - d / 2):
            s.line([(x - 0.012, y), (x + 0.012, y)], 2.2)
    save("crate_front", s)
    s = Sheet(1.2, 1.0, 170, seed + 1)
    for i in range(5):
        s.plank(0.0, i * 0.2, 1.2, 0.2, WOOD_SIDE, edge=0.9)
    s.hatch(0.1, 0.05, 1.0, 0.9, 0.045, 0.45, 85, 0.35)
    for x, y, w, h, v in ((0, 0, 1.2, d, False), (0, 1 - d, 1.2, d, False), (0, 0, d, 1, True), (0.535, d, d, 1 - 2 * d, True), (1.2 - d, 0, d, 1, True)):
        s.plank(x, y, w, h, (156, 121, 83), vertical=v, edge=1.3)
    save("crate_side", s)
    s = Sheet(1.2, 1.2, 150, seed + 2)
    for i in range(6):
        s.plank(i * 0.2, 0, 0.2, 1.2, (194, 159, 113), vertical=True, edge=0.9)
    for y in (0.0, 0.535, 1.2 - d):
        s.plank(0, y, 1.2, d, (200, 165, 119), edge=1.2)
    save("crate_top", s)


def girders(seed):
    """Stapel aus Doppel-T-Trägern."""
    cols, rows, a, b = 7, 2, 0.3, 0.3
    s = Sheet(cols * a, rows * b, 190, seed)
    s.box(0, 0, cols * a, rows * b, (34, 31, 30))
    for r in range(rows):
        for c in range(cols):
            x, y = c * a + 0.015, r * b + 0.008
            f, w = 0.05, 0.05
            shape = [(x, y), (x + a - 0.03, y), (x + a - 0.03, y + f), (x + a / 2 + w / 2, y + f + 0.02), (x + a / 2 + w / 2, y + b - f - 0.03), (x + a - 0.03, y + b - f - 0.01),
                     (x + a - 0.03, y + b - 0.012), (x, y + b - 0.012), (x, y + b - f - 0.01), (x + a / 2 - w / 2 - 0.015, y + b - f - 0.03), (x + a / 2 - w / 2 - 0.015, y + f + 0.02), (x, y + f)]
            s.wash(shape, STEEL, cell=0.2)
            s.line([*shape, shape[0]], 1.15)
    save("girder_front", s)
    length = 5.2
    s = Sheet(length, rows * b, 100, seed + 1)
    for r in range(rows):
        y = r * b
        s.box(0, y, length, 0.06, (150, 148, 146))
        s.box(0, y + 0.06, length, b - 0.12, STEEL_DARK, shade=(0.7, 1.15))
        s.box(0, y + b - 0.06, length, 0.06, (120, 118, 116))
        s.hatch(0, y + 0.07, length, b - 0.15, 0.045, 0.45, 110, 0.1)
        for t in (0.0, 0.06, b - 0.06, b - 0.004):
            s.line([(0, y + t), (length, y + t)], 1.1)
    for t in (0.01, length - 0.01):
        s.line([(t, 0), (t, rows * b)], 1.5)
    save("girder_side", s)
    s = Sheet(cols * a, length, 100, seed + 2)
    s.box(0, 0, cols * a, length, (40, 37, 36))
    for c in range(cols):
        s.box(c * a + 0.012, 0, a - 0.03, length, (152, 150, 148), cell=0.8)
        s.grain(c * a + 0.02, 0, a - 0.05, length, 12, True, 70)
        s.line([(c * a + 0.012, 0), (c * a + 0.012, length)], 1.1)
        s.line([(c * a + a - 0.018, 0), (c * a + a - 0.018, length)], 1.1)
    save("girder_top", s)


def barrier(seed):
    """Rot-weißer Balken und das Holz der Böcke."""
    s = Sheet(2.0, 0.26, 220, seed)
    s.box(0, 0, 2.0, 0.26, (228, 214, 188), cell=0.25)
    x = -0.15
    while x < 2.0:
        s.wash([(x, 0.26), (x + 0.2, 0.26), (x + 0.36, 0), (x + 0.16, 0)], (170, 84, 68), cell=0.15, spots=0.16)
        x += 0.4
    s.grain(0, 0, 2.0, 0.26, 40, alpha=90)
    s.frame(0.004, 0.004, 1.992, 0.252, 1.5)
    save("barrier_beam", s)
    s = Sheet(0.1, 1.2, 200, seed + 1)
    s.box(0, 0, 0.1, 1.2, (150, 112, 74), cell=0.2, shade=(1.08, 0.86))
    s.grain(0.01, 0, 0.08, 1.2, 12, True, 130)
    s.line([(0.006, 0), (0.006, 1.2)], 1.3)
    s.line([(0.094, 0), (0.094, 1.2)], 1.3)
    save("wood_post", s)


def stones(seed):
    """Aufgeschichtete helle Quader."""
    for name, w, tone in (("stone_front", 1.2, 1.0), ("stone_side", 1.6, 0.84)):
        s = Sheet(w, 0.9, 150, seed)
        for r in range(4):
            y, x = r * 0.225, -(r % 2) * 0.15
            while x < w:
                bw = 0.3
                a, b = max(0, x), min(w, x + bw)
                if b - a > 0.02:
                    t = tone * (0.92 + 0.14 * s.rnd.random())
                    s.box(a, y, b - a, 0.225, [v * t for v in (206, 200, 182)], cell=0.2)
                    s.hatch(a + 0.02, y + 0.1, b - a - 0.04, 0.11, 0.04, 0.4, 80, 0.3)
                    s.frame(a, y, b - a, 0.225, 1.1)
                x += bw
        save(name, s)
    s = Sheet(1.2, 1.6, 120, seed + 3)
    for r in range(7):
        x = -(r % 2) * 0.15
        while x < 1.2:
            a, b = max(0, x), min(1.2, x + 0.3)
            s.box(a, r * 0.23, b - a, 0.23, (222, 216, 198), cell=0.2)
            s.frame(a, r * 0.23, b - a, 0.23, 1.0)
            x += 0.3
    save("stone_top", s)


def wagon_side():
    """Seitenwand der Waggons vor dem letzten, zu sehen in den Kurven: Dachkante, Fenster, grüne Bretter, Trittbrett."""
    s = Sheet(7.2, 2.77, 56, 71)
    s.box(0, 0, 7.2, 0.4, (118, 124, 118), shade=(1.12, 0.8))
    for i in range(9):
        s.line([(0.1 + i * 0.875, 0.02), (0.1 + i * 0.875, 0.38)], 1.2)
    for i in range(11):
        s.plank(0, 0.4 + i * 0.19, 7.2, 0.19, (104, 122, 92), edge=0.8)
    s.box(0, 0.36, 7.2, 0.1, (70, 66, 54))
    for i in range(6):
        x = 0.42 + i * 1.1
        s.box(x, 0.72, 0.78, 0.82, (146, 104, 62))
        s.box(x + 0.08, 0.8, 0.62, 0.66, (76, 72, 62), shade=(0.8, 1.25))
        s.line([(x + 0.39, 0.8), (x + 0.39, 1.46)], 2)
        s.frame(x, 0.72, 0.78, 0.82, 1.6)
        s.hatch(x + 0.08, 0.8, 0.62, 0.4, 0.07, 0.7, 120)
    for x in (0, 7.06):
        s.box(x, 0.46, 0.14, 2.05, (82, 98, 74))
        s.frame(x, 0.46, 0.14, 2.05, 1.4)
    s.box(0, 2.45, 7.2, 0.14, (120, 88, 52))
    s.box(0, 2.59, 7.2, 0.18, (54, 48, 40))
    s.line([(0, 2.45), (7.2, 2.45)], 1.8)
    s.line([(0, 0.4), (7.2, 0.4)], 1.8)
    save("wagon_side", s)


if __name__ == "__main__":
    lumber("timber", WOOD, WOOD_SIDE, 5, 5, 0.24, 3.6, 11)
    lumber("ties", TIE, TIE_SIDE, 5, 4, 0.26, 2.7, 21)
    crate(31)
    girders(41)
    barrier(51)
    stones(61)
    wagon_side()
