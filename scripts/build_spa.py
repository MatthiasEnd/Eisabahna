"""Bereitet Biberach und das Jordanbad auf: Kirche, Saunahäuser, Badegäste und Bademeister (assets/web/spa/).

Die Badegäste werden in Paare und einen Einzelnen getrennt, damit sie in echter Tiefe beieinander stehen. Vom
wedelnden Bademeister entstehen mehrere Bilder des Handtuchs: An den Händen liegt es fest, zum freien Ende hin
schlägt es immer weiter aus. Bodenlinie und Schatten kommen aus plant() in build_site.py, Maße landen in spa-parts.js.

Dazu zeichnet ink.py das Material des Badegartens: Holzdeck, Becken, Liegen und Brennholz.

Vorlagen (nicht im Repository, siehe .gitignore) in assets/sprites/background/: biberach_church.png,
biberach_sauna.png, biberach_sauna_humans.png und biberach_sauna_master.png

Aufruf: python3 scripts/build_spa.py   (benötigt Pillow und NumPy)
"""
import json
import math

import numpy as np
from PIL import Image

from build_site import ROOT, Piece, cut, plant, premultiplied, straight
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


def guests():
    ppm = 1578 / 1.84
    split = [(838, 400), (838, 1000), (868, 1080), (873, 1160), (873, 1300), (862, 1500), (850, 2030)]
    left = cut("biberach_sauna_humans", [(130, 400), *split, (130, 2030)])
    right = cut("biberach_sauna_humans", [*split, (1610, 2030), (1610, 400)])
    # Der Mann mit dem Eimer steht vor dem Tuch seiner Nachbarin: Schnitt entlang der Tuschelinie seines Arms
    arm = [(1200, 420), (1200, 680), (1212, 710), (1192, 740), (1184, 775), (1183, 830), (1185, 890), (1178, 960), (1161, 1010), (1156, 1060), (1152, 1110),
           (1142, 1180), (1123, 1230), (1123, 1270), (1135, 1300), (1157, 1321), (1176, 1322), (1168, 1500), (1112, 1880), (1112, 2030)]
    single = cut("biberach_sauna_humans", [*arm, (1610, 2030), (1610, 420)])
    for key, name, piece in (("guestsTalk", "guests_talk", left), ("guestsShawl", "guests_shawl", right), ("guestBucket", "guest_bucket", single)):
        save(key, name, plant(piece, ppm, mud=0, contact=0.7), 0.36)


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
    church()
    saunas()
    guests()
    master()
    materials()
    rows = ",\n".join(f"  {key}: {json.dumps(part)}" for key, part in PARTS.items())
    DATA.write_text(
        "/**\n * Maße von Kirche, Saunahäusern und Badegästen, erzeugt von scripts/build_spa.py. Nicht von Hand ändern.\n"
        " * px: Bildgröße, h: Höhe in Metern samt Schatten, foot: Anteil unterhalb der Bodenlinie,\n"
        " * steam: Austritt des Dampfs, towel: Anteil des Bildes, den das bewegte Handtuch einnimmt.\n */\n"
        f"window.EisebahneSpaParts = {{\n{rows}\n}};\n",
        encoding="utf-8",
    )
