"""Baut die Animation des grasenden Schafs aus den fünf Zeichnungen sheep_0.png (Kopf oben) bis sheep_4.png (Maul am Gras).

Zwischen den Zeichnungen springt der Kopf weit. Deshalb werden Zwischenbilder gerechnet: Markante Punkte (Augen, Ohren,
Maul, Halsband, Glocke …) wandern von einer Zeichnung zur nächsten, beide werden darauf verzogen und ineinander geblendet.
Rumpf und Beine kommen immer aus sheep_0.png, damit das Schaf beim Grasen still steht.

Ergebnis: assets/web/scenery/sheep.webp, alle Bilder als Raster. Die Maße gibt das Skript aus, sie stehen in sheep.js.
Die Originale liegen in assets/sprites/background/. Benötigt Pillow und NumPy.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/sprites/background"
OUT = ROOT / "assets/web/scenery/sheep.webp"

WORK = 1024  # Kantenlänge beim Rechnen
UNIT = WORK / 1932  # Die Punkte unten sind in einer 1932 px großen Ansicht abgelesen
CROP = (66, 188, 1660, 1786)  # gemeinsamer Ausschnitt aller Bilder, dieselbe Einheit
FRAME_H = 330
COLUMNS = 4
BETWEEN = [2, 2, 3, 1]  # Zwischenbilder je Übergang

# Dieselben Stellen in allen fünf Zeichnungen
POINTS = {
    "ohr_l": [(252, 318), (170, 425), (110, 655), (80, 1160), (82, 1370)],
    "ohr_r": [(997, 325), (852, 435), (743, 632), (662, 1115), (658, 1312)],
    "ohransatz_l": [(450, 350), (345, 430), (270, 650), (225, 1140), (225, 1340)],
    "ohransatz_r": [(790, 345), (665, 430), (570, 640), (500, 1110), (500, 1310)],
    "auge_l": [(478, 412), (350, 517), (272, 745), (225, 1265), (230, 1478)],
    "auge_r": [(747, 414), (597, 517), (503, 738), (440, 1245), (443, 1450)],
    "nase": [(587, 600), (405, 720), (335, 965), (335, 1490), (350, 1705)],
    "kinn": [(590, 718), (420, 815), (355, 1047), (370, 1550), (380, 1758)],
    "maul_l": [(510, 620), (352, 745), (287, 960), (290, 1475), (300, 1680)],
    "maul_r": [(675, 640), (510, 745), (435, 965), (430, 1470), (437, 1680)],
    "stirn": [(610, 330), (470, 430), (375, 670), (310, 1200), (310, 1410)],
    "scheitel": [(620, 200), (525, 300), (440, 495), (290, 1015), (290, 1215)],
    "nacken": [(860, 450), (790, 480), (680, 535), (480, 830), (430, 965)],
    "wange": [(800, 600), (680, 690), (600, 890), (540, 1390), (560, 1580)],
    "band_r": [(850, 650), (805, 660), (762, 700), (690, 1010), (680, 1130)],
    "band_u": [(690, 815), (680, 840), (680, 930), (680, 1160), (685, 1260)],
    "glocke_o": [(595, 810), (568, 865), (565, 985), (640, 1255), (655, 1370)],
    "glocke_u": [(583, 970), (563, 1018), (565, 1120), (650, 1370), (675, 1485)],
}
# Rumpf und Beine: bleiben, wo sie sind
FIXED = [
    (1000, 525), (1000, 800), (1000, 1050), (1100, 500), (1100, 1200), (870, 1180), (900, 1300), (900, 1500), (880, 1760),
    (720, 1330), (705, 1500), (670, 1700), (760, 1230), (1300, 480), (1300, 1200), (1640, 800), (1230, 1590), (1530, 1640),
    (0, 0), (966, 0), (1932, 0), (0, 1932), (966, 1932), (1932, 1932),
]


def ease(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def load(i):
    """Zeichnung mit vormultipliziertem Alpha, 0..1."""
    im = Image.open(SRC / f"sheep_{i}.png").convert("RGBa").resize((WORK, WORK), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    alpha = ease(0.06, 0.94, a[..., 3:])  # schwachen Schleier rund um die Zeichnung entfernen
    return np.concatenate([np.minimum(a[..., :3] / np.maximum(a[..., 3:], 1e-3), 1) * alpha, alpha], 2)


def spline(at, to):
    """Dünne-Platten-Verzerrung: Funktion, die jeden Punkt aus `at` auf den passenden in `to` abbildet."""

    def kernel(p, q):
        r2 = ((p[..., None, :] - q) ** 2).sum(-1)
        return r2 * np.log(r2 + 1e-9)

    n = len(at)
    head = np.hstack([np.ones((n, 1)), at])
    system = np.zeros((n + 3, n + 3))
    system[:n, :n] = kernel(at, at) + np.eye(n) * 1e-4
    system[:n, n:] = head
    system[n:, :n] = head.T
    weights = np.linalg.solve(system, np.vstack([to, np.zeros((3, 2))]))
    return lambda p: kernel(p, at) @ weights[:n] + np.concatenate([np.ones((*p.shape[:-1], 1)), p], -1) @ weights[n:]


def warp(img, at, to):
    """Verzieht img so, dass die Punkte `to` der Zeichnung an den Stellen `at` landen."""
    grid = np.linspace(0, 1, 129)
    coarse = spline(at, to)(np.stack(np.meshgrid(grid, grid), -1))
    fine = [np.asarray(Image.fromarray(coarse[..., k].astype(np.float32)).resize((WORK, WORK), Image.BICUBIC, box=(0.5, 0.5, 128.5, 128.5))) for k in (0, 1)]
    x, y = (np.clip(f * WORK - 0.5, 0, WORK - 1.001) for f in fine)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    top = img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx
    low = img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx
    return top * (1 - fy) + low * fy


def between(a, b, pa, pb, t):
    at = pa * (1 - t) + pb * t
    # Ein Zwischenbild zeigt fast nur eine der beiden Zeichnungen, sonst sieht man Striche doppelt
    share = ease(0.2, 0.7, t)
    mix = warp(a, at, pa) * (1 - share) + warp(b, at, pb) * share
    # Wo nur eine der beiden Wolle hat, gilt die stärkere: klare Kante statt durchsichtiger Flecken
    alpha = ease(0.38, 0.62, mix[..., 3:])
    return np.concatenate([mix[..., :3] / np.maximum(mix[..., 3:], 1e-3) * alpha, alpha], 2)


def main():
    drawings = [load(i) for i in range(5)]
    fixed = np.array(FIXED, float) / 1932
    points = [np.vstack([np.array([p[i] for p in POINTS.values()], float) / 1932, fixed]) for i in range(5)]

    # Rumpf und Hinterbeine aus der ersten Zeichnung, weich überblendet entlang der Schulter
    body = ease(1060, 1200, np.arange(WORK) / UNIT)[None, :, None]

    frames, keys = [], []
    for i in range(5):
        keys.append(len(frames))
        frames.append(drawings[i])
        if i < 4:
            for k in range(BETWEEN[i]):
                frames.append(between(drawings[i], drawings[i + 1], points[i], points[i + 1], (k + 1) / (BETWEEN[i] + 1)))
    frames = [f * (1 - body) + drawings[0] * body for f in frames]

    box = tuple(v * UNIT for v in CROP)
    w = round(FRAME_H * (CROP[2] - CROP[0]) / (CROP[3] - CROP[1]))
    pad = 2
    rows = -(-len(frames) // COLUMNS)
    sheet = Image.new("RGBA", (COLUMNS * (w + pad), rows * (FRAME_H + pad)))
    for i, f in enumerate(frames):
        im = Image.fromarray((np.clip(f, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")
        im = Image.frombytes("RGBa", im.size, im.tobytes()).resize((w, FRAME_H), Image.LANCZOS, box=box).convert("RGBA")
        sheet.paste(im, (i % COLUMNS * (w + pad), i // COLUMNS * (FRAME_H + pad)))
    sheet.save(OUT, quality=84, method=6, alpha_quality=92)
    print(f"{OUT.name}: {OUT.stat().st_size // 1024} KB, {len(frames)} Bilder je {w}x{FRAME_H}, Abstand {pad}, {COLUMNS} Spalten, Zeichnungen auf {keys}")


if __name__ == "__main__":
    main()
