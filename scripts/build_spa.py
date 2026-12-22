"""Bereitet Biberach und das Jordanbad auf: Kirche, Saunahäuser, Badegäste und Bademeister (assets/web/spa/).

Die Badegäste werden in Paare und einen Einzelnen getrennt, damit sie in echter Tiefe beieinander stehen. Ihre Gesten
kommen aus vier Zeichnungen, Zwischenbilder rechnet build_sheep.py. Vom
wedelnden Bademeister entstehen mehrere Bilder des Handtuchs: An den Händen liegt es fest, zum freien Ende hin
schlägt es immer weiter aus. Bodenlinie und Schatten kommen aus plant() in build_site.py, Maße landen in spa-parts.js.

Dazu zeichnet ink.py das Material des Badegartens: Holzdeck, Becken, Liegen und Brennholz.

Vorlagen (nicht im Repository, siehe .gitignore) in assets/sprites/background/: biberach_church.png,
biberach_sauna.png, biberach_sauna_animation_1.png bis _4.png und biberach_sauna_master.png

Aufruf: python3 scripts/build_spa.py [guests ...]   (ohne Namen werden alle Teile gebaut, benötigt Pillow und NumPy)
"""
import json
import math
import re
import sys

import numpy as np
from PIL import Image

from build_sheep import WORK, between
from build_site import ROOT, SOURCES, Piece, cut, plant, premultiplied, source, straight
from ink import Sheet

OUT = ROOT / "assets" / "web" / "spa"
DATA = ROOT / "spa-parts.js"
PARTS = {}
TOWEL_FRAMES = 8


def store(name, im, quality=86):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=92)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


def shrink(im, scale):
    """Verkleinert mit vormultiplizierter Deckkraft, so entstehen keine hellen Säume."""
    size = (round(im.width * scale), round(im.height * scale))
    return im.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def save(key, name, piece, scale, **extra):
    box = piece.im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    im = shrink(piece.im.crop(box), scale)
    bottom = piece.y + box[3]
    tall = box[3] - box[1]
    PARTS[key] = {"px": list(im.size), "h": round(tall / piece.ppm, 3), "foot": round((bottom - piece.ground) / tall, 4), **extra}
    store(name, im)
    return piece.x + box[0], piece.y + box[1], box[2] - box[0], tall


def church():
    im = cut("biberach_church", [(110, 80), (1600, 80), (1600, 2130), (110, 2130)])
    piece = plant(im, 56, mud=0, rise=1.0)
    # Grasbüschel am Sockel, damit die Kirche in der Wiese steht
    tuft = Image.open(ROOT / "assets/web/grass_tuft.webp").convert("RGBA")
    tuft = tuft.crop(tuft.getbbox())
    rnd = np.random.default_rng(3)
    alpha = np.asarray(im.im.getchannel("A")) > 128
    low = alpha.shape[0] - 1 - np.argmax(alpha[::-1], axis=0)
    for x in range(20, im.im.width - 40, 13):
        if not alpha[:, x].any():
            continue
        h = round(24 + 26 * rnd.random())
        sprig = shrink(tuft, h / tuft.height)
        left, top = round(im.x + x - piece.x - sprig.width / 2), round(im.y + low[x] - piece.y - h * 0.72)
        if 0 <= left < piece.im.width - sprig.width and top + h < piece.im.height:
            piece.im.alpha_composite(sprig, (left, top))
    save("biberachChurch", "biberach_church", piece, 0.5)


def saunas():
    # Linkes Haus zeigt seine linke Wand, gehört also rechts vom Gleis, das rechte entsprechend links
    a = cut("biberach_sauna", [(60, 480), (1259, 480), (1259, 1280), (60, 1280)])
    b = cut("biberach_sauna", [(1261, 480), (2250, 480), (2250, 1280), (1261, 1280)])
    save("saunaRight", "sauna_right", plant(a, 100, mud=0, rise=1.2), 0.88, steam=[0.31, 0.16])
    save("saunaLeft", "sauna_left", plant(b, 100, mud=0, rise=1.2), 0.88, steam=[0.8, 0.12])


# Dieselben Stellen in Ausgangspose und Geste, abgelesen in einer 950 px breiten Ansicht des Ausschnitts (130, 400, 1610, 1300)
TALK = {  # Unterarm waagrecht, Hand auf Brusthöhe, Hand auf Schulterhöhe
    "ellbogen_u": [(235, 393), (240, 387), (237, 390)], "ellbogen_o": [(241, 343), (250, 330), (247, 330)],
    "gelenk_o": [(290, 365), (305, 295), (300, 290)], "gelenk_u": [(295, 397), (318, 326), (314, 325)],
    "daumen": [(345, 341), (345, 252), (332, 245)], "finger": [(380, 376), (385, 262), (383, 253)], "ballen": [(345, 403), (360, 312), (350, 302)],
    "mund": [(388, 168), (388, 168), (386, 168)],
}
TALK_FIXED = [(250, 420), (205, 380), (215, 300), (250, 270), (262, 440), (255, 220), (300, 440), (300, 200), (420, 230), (436, 280), (445, 400), (430, 440), (350, 130), (380, 200), (410, 90), (300, 100), (375, 60)]
SHAWL = {
    "auge_l": [(543, 133), (552, 140)], "auge_r": [(572, 134), (585, 139)], "nase": [(543, 155), (568, 158)], "mund": [(552, 172), (568, 175)], "kinn": [(557, 191), (568, 196)],
    "hand_o": [(572, 285), (570, 281)], "hand_u": [(560, 345), (560, 328)], "knoten": [(632, 158), (625, 158)], "scheitel": [(570, 72), (572, 72)],
}
SHAWL_FIXED = [(470, 330), (467, 380), (500, 240), (520, 510), (600, 510), (640, 220), (665, 300), (660, 400), (690, 200), (690, 60), (700, 160), (600, 440), (500, 440)]
NOD = {
    "haar_o": [(750, 18), (730, 23)], "haar_v": [(692, 40), (670, 63)], "auge": [(712, 95), (705, 113)], "nase": [(694, 118), (687, 139)], "mund": [(705, 145), (705, 163)],
    "kinn": [(720, 163), (722, 178)], "ohr": [(778, 103), (766, 105)], "haar_h": [(815, 70), (792, 63)], "nacken": [(800, 130), (795, 128)],
}
NOD_FIXED = [(660, 260), (690, 210), (720, 200), (745, 215), (810, 170), (850, 185), (900, 240), (750, 300), (650, 160), (650, 60), (640, 100), (900, 60), (900, 130)]
VIEW = (30, 395, 1660)  # quadratischer Ausschnitt der Vorlage: links, oben, Kantenlänge
COLUMNS = 4


def pose(i):
    x, y, size = VIEW
    im = source(f"biberach_sauna_animation_{i}").crop((x, y, x + size, y + size)).convert("RGBa").resize((WORK, WORK), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def gesture(images, points, fixed, steps):
    """Bilder einer Geste samt gerechneten Zwischenbildern. Liefert Bilder in der Größe der Vorlage."""
    x, y, size = VIEW
    metre = lambda p: ((130 + p[0] * 1480 / 950 - x) / size, (400 + p[1] * 1480 / 950 - y) / size)
    border = [(u, v) for u in (0, 0.5, 1) for v in (0, 0.5, 1)]
    at = [np.array([metre(p[i]) for p in points.values()] + [metre(p) for p in fixed] + border) for i in range(len(images))]
    drawn = [pose(i) for i in images]
    out = [source(f"biberach_sauna_animation_{images[0]}")]
    for i, n in enumerate(steps):
        for k in range(n):
            mix = between(drawn[i], drawn[i + 1], at[i], at[i + 1], (k + 1) / (n + 1))
            im = Image.frombytes("RGBa", (WORK, WORK), (np.clip(mix, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()).resize((size, size), Image.LANCZOS)
            full = Image.new("RGBA", out[0].size)
            full.paste(im.convert("RGBA"), (x, y))
            out.append(full)
        out.append(source(f"biberach_sauna_animation_{images[i + 1]}"))
    return out


def guests():
    """Badegäste mit Gesten aus vier Zeichnungen. Alle Bilder einer Gruppe liegen als Raster in einer Datei."""
    ppm = 1578 / 1.84
    split = [(838, 400), (838, 1000), (868, 1080), (873, 1160), (873, 1300), (862, 1500), (850, 2030)]
    left = [(130, 400), *split, (130, 2030)]
    right = [*split, (1610, 2030), (1610, 400)]
    # Der Mann mit dem Eimer steht vor dem Tuch seiner Nachbarin: Schnitt entlang der Tuschelinie seines Arms
    arm = [(1160, 420), (1160, 680), (1200, 690), (1212, 710), (1192, 740), (1184, 775), (1183, 830), (1185, 890), (1178, 960), (1161, 1010), (1156, 1060), (1152, 1110),
           (1142, 1180), (1123, 1230), (1123, 1270), (1135, 1300), (1157, 1321), (1176, 1322), (1168, 1500), (1112, 1880), (1112, 2030)]
    single = [*arm, (1610, 2030), (1610, 420)]
    talk = gesture([3, 1, 2], TALK, TALK_FIXED, [3, 1])
    shawl = gesture([1, 3], SHAWL, SHAWL_FIXED, [2])
    nod = gesture([1, 4], NOD, NOD_FIXED, [2])
    for key, name, shape, poses in (("guestsTalk", "guests_talk", left, talk), ("guestsShawl", "guests_shawl", right, shawl + nod[1:]), ("guestBucket", "guest_bucket", single, nod)):
        pieces = []
        for im in poses:
            SOURCES["pose"] = im
            pieces.append(plant(cut("pose", shape), ppm, mud=0, contact=0.7))
        boxes = [p.im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox() for p in pieces]
        box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
        small = [shrink(p.im.crop(box), 0.36) for p in pieces]
        w, h = small[0].size
        sheet = Image.new("RGBA", (COLUMNS * (w + 2), -(-len(small) // COLUMNS) * (h + 2)))
        for i, im in enumerate(small):
            sheet.paste(im, (i % COLUMNS * (w + 2), i // COLUMNS * (h + 2)))
        tall, first = box[3] - box[1], pieces[0]
        PARTS[key] = {"px": [w, h], "h": round(tall / ppm, 3), "foot": round((first.y + box[3] - first.ground) / tall, 4), "poses": len(small), "columns": COLUMNS}
        store(name, sheet, 84)


def master():
    ppm = 1850 / 1.9
    man = cut("biberach_sauna_master", [(170, 150), (1380, 150), (1380, 2160), (670, 2160), (670, 2040), (766, 1900), (766, 1640), (640, 1300), (170, 1300)])
    bucket = cut("biberach_sauna_master", [(350, 1640), (762, 1640), (762, 1800), (720, 1850), (690, 2000), (668, 2060), (350, 2060)])
    save("saunaBucket", "bucket", plant(bucket, ppm, mud=0, contact=0.7), 0.3)

    man = plant(man, ppm, mud=0, contact=0.7)
    ground = man.ground
    man = man.expand(left=70, top=20)  # Platz für das ausschlagende Tuch
    arr = premultiplied(man.im)
    rows, cols = arr.shape[:2]
    y, x = np.mgrid[0:rows, 0:cols].astype(np.float32)
    # Achse durch beide Hände, dist misst den Abstand zum freien Ende des Tuchs
    (ax, ay), (bx, by) = [(px - man.x, py - man.y) for px, py in ((502, 337), (711, 889))]
    length = math.hypot(bx - ax, by - ay)
    nx, ny = -(by - ay) / length, (bx - ax) / length
    dist = (x - ax) * nx + (y - ay) * ny
    free = np.clip((dist - 42) / 380, 0, 1.2)
    free[y + man.y > 1290] = 0
    scale = 0.33
    frames = []
    for i in range(TOWEL_FRAMES):
        swing = 62 * free ** 1.35 * np.sin(math.tau * i / TOWEL_FRAMES - 2.9 * free)
        sx, sy = x - swing * (nx * 0.55 + 0.1), y - swing * (ny * 0.55 + 0.75)
        x0, y0 = np.clip(sx.astype(int), 0, cols - 2), np.clip(sy.astype(int), 0, rows - 2)
        fx, fy = np.clip(sx - x0, 0, 1)[..., None], np.clip(sy - y0, 0, 1)[..., None]
        bent = (arr[y0, x0] * (1 - fx) + arr[y0, x0 + 1] * fx) * (1 - fy) + (arr[y0 + 1, x0] * (1 - fx) + arr[y0 + 1, x0 + 1] * fx) * fy
        frames.append(bent)
    # Körper ohne Tuch. Hände und Tuchansatz bleiben, dort decken sich alle Bilder genau
    body = arr.copy()
    body[free > 0.004] = 0
    whole = Piece(straight(np.maximum.reduce([arr, *frames])), man.x, man.y)
    box = whole.im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    out = Piece(straight(body).crop(box), man.x + box[0], man.y + box[1])
    w, h = box[2] - box[0], box[3] - box[1]
    region = [0, 0, 830 - out.x, 1300 - out.y]  # Tuch samt Händen
    im = shrink(out.im, scale)
    store("master", im)
    PARTS["saunaMaster"] = {"px": list(im.size), "h": round(h / ppm, 3), "foot": round((out.y + h - ground) / h, 4),
                            "towel": [round(region[2] / w, 4), round(region[3] / h, 4)], "frames": TOWEL_FRAMES}
    for i, bent in enumerate(frames):
        full = straight(bent).crop(box)
        store(f"towel_{i}", shrink(full.crop(tuple(region)), scale), 84)


def materials():
    wood, light = (150, 116, 82), (176, 142, 104)
    s = Sheet(4.0, 4.0, 110, 21)
    for i in range(20):
        s.plank(0, i * 0.2, 4.0, 0.2, wood, edge=0.8)
    store("deck_top", s.done().convert("RGB"), 82)
    s = Sheet(4.0, 0.3, 110, 22)
    s.box(0, 0, 4, 0.3, (52, 40, 30))
    s.plank(0, 0, 4.0, 0.17, wood, edge=1.0)
    store("deck_side", s.done().convert("RGB"), 82)

    # Becken: heller Steinrand, darin grünlich blaues Wasser mit kurzen Wellenstrichen
    s = Sheet(4.0, 6.0, 110, 23)
    s.box(0, 0, 4, 6, (206, 198, 178), cell=0.4)
    for i in range(12):
        s.line([(0, i * 0.5), (4, i * 0.5)], 0.7, alpha=170)
    for i in range(8):
        s.line([(i * 0.5, 0), (i * 0.5, 6)], 0.7, alpha=170)
    e = 0.42
    s.box(e, e, 4 - 2 * e, 6 - 2 * e, (112, 160, 156), spots=0.16, cell=0.9)
    for _ in range(170):
        x, y = e + 0.1 + (3.6 - 2 * e) * s.rnd.random(), e + 0.1 + (5.7 - 2 * e) * s.rnd.random()
        w = 0.12 + 0.3 * s.rnd.random()
        w = min(w, 4 - e - x)
        tone = ((226, 238, 226), 190) if s.rnd.random() < 0.5 else ((42, 78, 80), 150)
        s.line([(x, y), (x + w * 0.5, y + 0.05), (x + w, y)], 0.9, *tone)
    s.box(e, e, 4 - 2 * e, 0.12, (70, 104, 102))
    s.frame(e, e, 4 - 2 * e, 6 - 2 * e, 1.8)
    s.frame(0.01, 0.01, 3.98, 5.98, 1.4)
    store("pool_top", s.done().convert("RGB"), 86)
    s = Sheet(4.0, 0.18, 110, 24)
    s.box(0, 0, 4, 0.18, (170, 161, 142), shade=(1.05, 0.75))
    s.frame(0, 0.005, 4, 0.17, 1.2)
    store("pool_side", s.done().convert("RGB"), 82)

    # Liege von oben: Latten und ein ausgebreitetes Handtuch
    s = Sheet(0.7, 1.9, 200, 25)
    for i in range(19):
        s.plank(0, i * 0.1, 0.7, 0.1, light, edge=0.7)
    s.box(0.07, 0.25, 0.56, 1.5, (238, 228, 200), cell=0.3)
    s.hatch(0.08, 0.3, 0.54, 1.35, 0.09, 0.5, 90)
    for y in (0.36, 0.41, 1.6, 1.65):
        s.line([(0.08, y), (0.62, y)], 0.6, alpha=150)
    s.frame(0.07, 0.25, 0.56, 1.5, 1.3)
    s.frame(0.005, 0.005, 0.69, 1.89, 1.3)
    store("lounger_top", s.done().convert("RGB"), 84)

    # Brennholz: Hirnholz zum Betrachter, Scheite längs an der Seite
    s = Sheet(1.6, 1.2, 190, 26)
    s.box(0, 0, 1.6, 1.2, (48, 36, 26))
    r = 0.085
    for row in range(8):
        for col in range(10):
            cx, cy = 0.09 + col * 0.158 + (row % 2) * 0.075, 1.11 - row * 0.146
            if cx > 1.56:
                continue
            ring = [(min(1.6, max(0, cx + r * (0.88 + 0.16 * s.rnd.random()) * math.cos(a))), min(1.2, max(0, cy + r * (0.88 + 0.16 * s.rnd.random()) * math.sin(a)))) for a in np.arange(0, math.tau, 0.6)]
            tone = 0.86 + 0.26 * s.rnd.random()
            s.wash(ring, [c * tone for c in (204, 168, 122)], cell=0.1)
            s.line([*ring, ring[0]], 1.3)
            for k in (0.35, 0.65):
                s.line([(cx + r * k * math.cos(a), cy + r * k * math.sin(a)) for a in np.arange(0, 5.4, 0.8)], 0.45, alpha=130)
    store("wood_front", s.done().convert("RGB"), 84)
    s = Sheet(1.0, 1.2, 150, 27)
    for i in range(8):
        s.plank(0, i * 0.15, 1.0, 0.15, (122, 94, 66), edge=1.2)
    store("wood_side", s.done().convert("RGB"), 82)


if __name__ == "__main__":
    for key, part in re.findall(r"^  (\w+): (\{.*?\}),?$", DATA.read_text(encoding="utf-8"), re.M):
        PARTS[key] = json.loads(part)  # Teile, die dieser Lauf nicht neu baut
    for name in sys.argv[1:] or ["church", "saunas", "guests", "master", "materials"]:
        globals()[name]()
    rows = ",\n".join(f"  {key}: {json.dumps(part)}" for key, part in PARTS.items())
    DATA.write_text(
        "/**\n * Maße von Kirche, Saunahäusern und Badegästen, erzeugt von scripts/build_spa.py. Nicht von Hand ändern.\n"
        " * px: Bildgröße, h: Höhe in Metern samt Schatten, foot: Anteil unterhalb der Bodenlinie,\n"
        " * steam: Austritt des Dampfs, towel: Anteil des Bildes, den das bewegte Handtuch einnimmt,\n * poses, columns: Anzahl der Gesten im Raster und seine Spalten (Abstand 2 px).\n */\n"
        f"window.EisebahneSpaParts = {{\n{rows}\n}};\n",
        encoding="utf-8",
    )
