"""Bereitet Durlesbach auf: den kleinen Bahnhof und das Kloster Reute auf seinem Hügel (assets/web/durlesbach/).

Der Bahnhof ist in der Vorlage schräg von der Ecke gezeichnet. Jede Wand und jede Dachfläche wird einzeln gerade
gerechnet, durlesbach.js setzt daraus einen räumlichen Bau zusammen. Das Kloster wird in fünf Gruppen zerlegt, die
hintereinander stehen und sich beim Vorbeifahren gegeneinander verschieben. Was dabei hinter einer vorderen Gruppe
hervorkommt, wird aus dem benachbarten Mauerwerk ergänzt. Maße landen in durlesbach-parts.js.

Vorlagen (nicht im Repository, siehe .gitignore) in assets/sprites/background/: durlesbach_station.png und
durlesbach_church.png

Aufruf: python3 scripts/build_durlesbach.py   (benötigt Pillow und NumPy)
Wer Maße des Bahnhofs in Metern ändert, muss sie in durlesbach.js nachziehen.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

import build_scenery
from build_site import cut, plant
from ink import Sheet

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "sprites" / "background"
OUT = ROOT / "assets" / "web" / "durlesbach"
DATA = ROOT / "durlesbach-parts.js"
PPM = 76  # Pixel pro Meter der Bahnhofswände
PARTS = {}


def store(name, im, quality=85):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=92)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


# --- Bahnhof ----------------------------------------------------------------------------------------
# Punkte wurden in vergrößerten Ausschnitten abgelesen: a = Giebel, b = Dächer, c = Gleisseite. Die Vorlage ist 1,152-mal so groß.
ZOOM = 2304 / 2000
a = lambda *pts: [((100 + x / 1.5) * ZOOM, (100 + y / 1.5) * ZOOM) for x, y in pts]
b = lambda *pts: [((900 + x / 2) * ZOOM, (250 + y / 2) * ZOOM) for x, y in pts]
c = lambda *pts: [((900 + x / 2) * ZOOM, (700 + y / 2) * ZOOM) for x, y in pts]


class Face:
    """Ebene Fläche des Hauses. plane: Punkte in Metern (nach rechts, nach oben), seen: dieselben Punkte in der Vorlage."""

    source = SRC / "durlesbach_station.png"

    def __init__(self, plane, seen):
        rows, values = [], []
        for (u, v), (x, y) in zip(plane, seen):
            rows += [[u, v, 1, 0, 0, 0, -x * u, -x * v], [0, 0, 0, u, v, 1, -y * u, -y * v]]
            values += [x, y]
        self.h = np.append(np.linalg.lstsq(np.array(rows, float), np.array(values, float), rcond=None)[0], 1).reshape(3, 3)

    def locate(self, x, y):
        """Bildpunkt zurück in Meter auf der Fläche."""
        u, v, w = np.linalg.solve(self.h, [x, y, 1])
        return u / w, v / w

    def flat(self, left, right, bottom, top, outline=None, ppm=PPM):
        """Gerade Ansicht des Bereichs. outline: Vieleck in der Vorlage, außerhalb wird durchsichtig."""
        im = Image.open(self.source).convert("RGBA")
        if outline:
            mask = Image.new("L", (im.width * 2, im.height * 2), 0)
            ImageDraw.Draw(mask).polygon([(x * 2, y * 2) for x, y in outline], fill=255)
            mask = mask.resize(im.size, Image.BOX)
            im.putalpha(Image.fromarray(np.minimum(np.asarray(mask), np.asarray(im.getchannel("A")))))
        k = ppm * 2
        w, h = round(abs(right - left) * k), round((top - bottom) * k)
        to_metres = np.array([[(right - left) / w, 0, left], [0, -(top - bottom) / h, top], [0, 0, 1]])
        m = self.h @ to_metres
        m /= m[2, 2]
        out = im.convert("RGBa").transform((w, h), Image.PERSPECTIVE, tuple(m.flatten()[:8]), Image.BICUBIC)
        return out.resize((w // 2, h // 2), Image.LANCZOS).convert("RGBA")


def opaque(im):
    """Wände ohne durchsichtige Ränder: fehlende Punkte übernehmen die Farbe der nächsten Zeile oder Spalte."""
    px = np.array(im)
    solid = px[..., 3] > 235
    for axis in (1, 0):
        grid, ok = (px, solid) if axis else (px.swapaxes(0, 1), solid.swapaxes(0, 1))
        for line, row in zip(grid, ok):
            good = np.flatnonzero(row)
            if len(good) and len(good) < len(row):
                line[:] = line[np.clip(np.arange(len(row)), good[0], good[-1])]
                row[:] = True
    px[..., 3] = 255
    return Image.fromarray(px).convert("RGB")


def patch(im, box, dx, soft=5):
    """Überdeckt box mit dem Stück, das um dx daneben liegt, mit weichem Rand. Durchsichtiges wird nicht übernommen."""
    x0, y0, x1, y1 = (round(v) for v in box)
    piece = im.crop((x0 + round(dx), y0, x1 + round(dx), y1))
    mask = Image.new("L", piece.size, 0)
    ImageDraw.Draw(mask).rectangle((soft, soft, piece.width - soft, piece.height - soft), fill=255)
    solid = piece.getchannel("A").point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(9))
    mask = ImageChops.darker(mask, solid).filter(ImageFilter.GaussianBlur(soft / 2))
    keep = im.getchannel("A")
    im.paste(piece, (x0, y0), mask)
    im.putalpha(keep)


def station():
    crisp = lambda im: im.filter(ImageFilter.UnsharpMask(1.0, 50, 2))
    # Vorbau: Stirnwand mit Schriftzug, Laubengang mit drei Bögen. Die Wände reichen bis unter die Dachrinne.
    front = Face([(-7.8, 0), (0, 0), (0, 3.4), (-7.8, 3.4)], [(175 * ZOOM, 1322 * ZOOM), (928 * ZOOM, 1345 * ZOOM), (928 * ZOOM, 960 * ZOOM), (182 * ZOOM, 968 * ZOOM)])
    store("annex_front", crisp(opaque(front.flat(-7.75, -0.02, 0.02, 3.62))))
    arcade = Face([(0, 0), (9, 0), (9, 3.4), (0, 3.4)], [(928 * ZOOM, 1345 * ZOOM), *c((882, 1222), (882, 628)), (928 * ZOOM, 960 * ZOOM)])
    store("annex_side", crisp(opaque(arcade.flat(0.02, 8.95, 0.03, 3.6))))

    # Giebel mit Schindeln. x zählt vom Gleis weg, im Bild also nach links
    gable = Face([(-7.8, 6.2), (-1, 6.2), (-4.4, 11.85), (-1, 4.79)], a((465, 922), (1475, 885), (925, 35), (1475, 1207)))
    edge = a((925, 33), (770, 280), (610, 535), (470, 770), (380, 885), (385, 925), (462, 940), (462, 1040), (462, 1300), (1475, 1300), (1475, 880), (1492, 838), (1400, 735), (1290, 590), (1220, 490), (1080, 265))
    store("plain", opaque(gable.flat(-1.7, -1.03, 5.5, 6.1)).resize((76, 190), Image.LANCZOS))  # verputzte Wand im Schatten
    store("gable", crisp(gable.flat(-8.9, 0, 3.4, 12.1, edge)))
    upper = Face([(3.3, 6.2), (9, 6.2), (9, 4.79), (3.3, 4.79)], b((365, 885), (870, 1035), (862, 1392), (365, 1310)))
    store("upper_side", crisp(opaque(upper.flat(3.32, 8.95, 4.75, 6.2))))

    # Hauptdach bis zur Kehle, die Lampe davor weicht den Ziegeln daneben
    main = Face([(3.2, 0), (3.2, 7.07), (8.6, 0), (12.3, 7.07)], [*a((1490, 838), (925, 35)), *b((890, 962), (520, 145))])
    roof = main.flat(3.2, 12.3, 0, 7.07, [*a((925, 33), (1245, 192), (1345, 232)), *b((420, 110), (520, 145), (560, 180), (640, 370), (720, 590), (800, 780), (892, 965), (385, 822)), *a((1488, 838))])
    at = lambda x, y: ((main.locate(x, y)[0] - 3.2) * PPM, (7.07 - main.locate(x, y)[1]) * PPM)
    lamp = np.array([at(*p) for p in b((90, 350), (430, 420), (330, 490), (110, 530), (265, 350))])
    lo, hi = lamp.min(axis=0) - 8, lamp.max(axis=0) + 8
    left, middle, right = max(0, lo[0]), (lo[0] + hi[0]) / 2, hi[0]
    patch(roof, (left, lo[1], middle + 20, hi[1]), right - left)
    patch(roof, (middle, lo[1], right, hi[1]), right - middle)
    store("roof_main", crisp(roof))
    print("Schornstein bei z =", round(main.locate(*a((1300, 215))[0])[0], 2))
    # Querbau: dunkle Dachseite (gespiegelt, denn waagrechte Flächen beginnen am Gleis) und Giebelwand zum Gleis
    cross = Face([(0.4, 1), (0.4, 0), (-4.4, 1), (-0.5, 0)], b((1265, 65), (948, 958), (480, 135), (890, 960)))
    dark = cross.flat(0.4, -4.4, 0, 1, b((1267, 63), (948, 962), (888, 962), (800, 780), (720, 590), (640, 370), (560, 180), (478, 133)), ppm=100)
    store("roof_cross", crisp(dark.resize((round(4.8 * PPM), round(6.8 * PPM)), Image.LANCZOS)))
    wing = Face([(9, 0), (15.6, 0), (15.6, 6.2), (9, 6.2)], [*c((890, 1225), (1401, 1183)), *b((1395, 1145), (930, 1015))])
    shape = [*b((945, 962), (1100, 580), (1265, 63), (1340, 380), (1405, 690), (1500, 1130), (1480, 1155), (1400, 1165)), *c((1402, 1184), (886, 1230), (886, 620), (900, 130)), *b((900, 1030), (935, 1000))]
    wall = wing.flat(8.9, 16.9, 0, 14.3, shape)
    # Die Zeichnung übertreibt die Höhe des Giebels, er wird auf die Firsthöhe des Hauptdachs gestaucht
    split = round((14.3 - 6.2) * PPM)
    roof_part = wall.crop((0, 0, wall.width, split)).resize((wall.width, round(5.6 * PPM)), Image.LANCZOS)
    low = Image.new("RGBA", (wall.width, roof_part.height + wall.height - split))
    low.paste(roof_part, (0, 0))
    low.paste(wall.crop((0, split, wall.width, wall.height)), (0, roof_part.height))
    wall = low
    print("First des Querbaus:", [round(float(v), 2) for v in wing.locate(*b((1265, 65))[0])])
    size = wall.height
    # Der Windfang steht davor und wird ein eigener Körper: dahinter die Wand vom fernen Ende wiederholen
    x0 = (wing.locate(*c((900, 1000))[0])[0] - 8.9) * PPM
    x1 = (wing.locate(*c((1190, 1000))[0])[0] - 8.9) * PPM
    x2, x3 = ((wing.locate(*c((x, 1000))[0])[0] - 8.9) * PPM for x in (1348, 1385))
    strip = wall.crop((round(x2), size - round(3.5 * PPM), round(x3), size))
    x = x0
    while x < x1:
        w = min(strip.width, round(x1 - x) + 1)
        wall.paste(strip.crop((0, 0, w, strip.height)), (round(x), size - strip.height))
        x += w
        strip = strip.transpose(Image.FLIP_LEFT_RIGHT)
    store("cross_side", crisp(wall))
    porch = Face([(0, 0), (1, 0), (1, 1), (0, 1)], c((910, 1218), (1014, 1230), (1014, 868), (910, 868)))
    store("porch_front", crisp(opaque(porch.flat(0, 1, 0, 1, ppm=140))).resize((60, 150), Image.LANCZOS))
    porch = Face([(0, 0), (1, 0), (1, 1), (0, 1)], c((1016, 1230), (1149, 1215), (1149, 868), (1016, 868)))
    store("porch_side", crisp(opaque(porch.flat(0, 1, 0, 1, ppm=150))).resize((128, 150), Image.LANCZOS))

    # Walmdach des Vorbaus, der kleine Schornstein wird ein eigenes Bild
    hip = Face([(-8.2, 0), (0.4, 0), (-3, 1), (-4.8, 1)], a((38, 1283), (1258, 1246), (1080, 803), (815, 826)))
    tiles = hip.flat(0.4, -8.2, 0, 1, a((30, 1288), (30, 1272), (815, 822), (1078, 800), (1262, 1232), (1262, 1254)), ppm=150)
    tiles = tiles.resize((round(8.6 * PPM), round(4.7 * PPM)), Image.LANCZOS)
    spots = np.array([hip.locate(*p) for p in a((792, 1225), (915, 1140), (905, 880), (812, 960))])
    left, right = (0.4 - spots[:, 0].max()) * tiles.width / 8.6 - 8, (0.4 - spots[:, 0].min()) * tiles.width / 8.6 + 8
    top, bottom = 12, (1 - spots[:, 1].min()) * tiles.height + 8
    for step in (left - right, right - left):
        patch(tiles, (left, top, right, bottom), step)
    store("roof_front", crisp(tiles))
    print("Kamin bei x =", round(-float(spots[0, 0]), 2), "s =", round(float(spots[0, 1]), 2))
    side = Face([(-0.4, 0), (9.1, 0), (3.3, 4.47), (3.3, 1.84), (9, 1.84)], [*a((1258, 1246)), *c((962, 594)), *a((1080, 803), (1475, 1207)), *c((858, 488))])
    store("roof_side", crisp(side.flat(-0.4, 9.1, 0, 4.47, [*a((1250, 1254), (1235, 1210), (1068, 800), (1085, 800), (1475, 1207)), *c((858, 488), (942, 560), (966, 585), (960, 600))])))

    for name, shape in (("flue", a((812, 890), (845, 876), (892, 890), (906, 915), (912, 978), (905, 1150), (866, 1212), (806, 1196), (806, 980), (800, 962), (812, 955))),
                        ("chimney", a((1241, 128), (1306, 119), (1348, 140), (1340, 262), (1248, 200)))):
        x, y = zip(*shape)
        im = Image.open(SRC / "durlesbach_station.png").convert("RGBA")
        mask = Image.new("L", im.size, 0)
        ImageDraw.Draw(mask).polygon(shape, fill=255)
        im.putalpha(Image.fromarray(np.minimum(np.asarray(mask), np.asarray(im.getchannel("A")))))
        store(name, im.crop((int(min(x)), int(min(y)), int(max(x)) + 1, int(max(y)) + 1)))

    # Güterschuppen aus Brettern, in der Vorlage nur an der Ecke zu sehen
    s = Sheet(4.6, 2.7, 70, 51)
    for i in range(23):
        s.plank(i * 0.2, 0, 0.2, 2.7, (112, 92, 68), vertical=True, edge=0.9)
    s.box(1.5, 0.5, 1.5, 2.2, (78, 62, 46))
    for i in range(7):
        s.line([(1.5 + i * 0.25, 0.5), (1.5 + i * 0.25, 2.7)], 0.8)
    s.frame(1.5, 0.5, 1.5, 2.2, 2)
    store("shed_side", s.done().convert("RGB"), 82)


# --- Kloster Reute ------------------------------------------------------------------------------------
METRE = 15  # Bildpunkte der Vorlage pro Meter, damit misst der Kirchturm gut 30 m
SHRINK = 0.8
LEVEL = 1040  # Bildzeile auf Höhe des Hügelfußes der vorderen Häuser
RIGHT = 2552  # rechter Rand der Anlage, zeigt zum Gleis
k = lambda *pts: [(1200 + x, 420 + y) for x, y in pts]  # Ausschnitt rechts
l = lambda *pts: [(x, 500 + y) for x, y in pts]  # Ausschnitt links

FARM = l((30, 325), (170, 328), (466, 334), (553, 402), (577, 456), (569, 464), (569, 575), (30, 575))
HOSPITAL_TOP = [*l((540, 310), (569, 243), (800, 240), (940, 241), (956, 229)), *k((130, 311), (328, 311), (328, 304), (342, 304), (342, 311), (379, 311), (402, 354))]
CHAPEL = k((488, 409), (552, 318), (534, 322), (534, 283), (548, 279), (563, 288), (563, 316), (755, 307), (796, 368), (796, 419), (832, 418), (832, 408), (845, 408), (845, 417), (932, 415), (932, 403),
           (942, 403), (942, 415), (1001, 414), (1044, 479), (1040, 480), (1040, 660), (690, 660), (690, 556), (488, 556))


def group(key, name, *shapes, holes=(), fills=()):
    """Schneidet eine Gruppe aus, ergänzt Verdecktes und stellt sie mit Schatten auf den Boden."""
    piece = cut("durlesbach_church", *shapes, holes=holes)
    source = Image.open(SRC / "durlesbach_church.png").convert("RGBA")
    for (x0, y0, x1, y1), (sx, sy), mirror in fills:
        # Verdeckte Fläche mit gespiegeltem Mauerwerk daneben unterlegen
        spot = source.crop((sx, sy, sx + x1 - x0, sy + y1 - y0))
        if mirror:
            spot = spot.transpose(Image.FLIP_LEFT_RIGHT)
        piece = piece.expand(left=max(0, piece.x - x0), right=max(0, x1 - piece.x - piece.im.width), bottom=max(0, y1 - piece.y - piece.im.height))
        piece.under(spot, x0, y0)
    piece = plant(piece, METRE, mud=0, contact=0.9, rise=5)
    box = piece.im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    im = piece.im.crop(box)
    x, bottom = piece.x + (box[0] + box[2]) / 2, piece.y + box[3]
    im = im.convert("RGBa").resize((round(im.width * SHRINK), round(im.height * SHRINK)), Image.LANCZOS).convert("RGBA")
    PARTS[key] = {"px": list(im.size), "h": round((box[3] - box[1]) / METRE, 2), "x": round((RIGHT - x) / METRE, 2), "y": round((LEVEL + 40 - bottom) / METRE, 2)}
    store(name, im, 84)


def monastery():
    hospital = [*HOSPITAL_TOP, *k((400, 640)), *l((540, 575))]
    group("reuteFarm", "reute_farm", FARM)
    group("reuteHospital", "reute_hospital", hospital, holes=[FARM], fills=[((549, 885, 575, 965), (549, 803), False), ((549, 965, 575, 1045), (549, 803), False)])
    group("reuteChapel", "reute_chapel", CHAPEL)
    group("reuteChurch", "reute_church", [(700, 540), *k((796, 0), (796, 300), (764, 301), (764, 345), (600, 372), (600, 580), (380, 580)), (700, 1000)], holes=[hospital, CHAPEL], fills=[
        *(((x, 786, x + 42, 975), (1649, 786), i % 2 == 0) for i, x in enumerate((1560, 1520, 1480))),  # gelber Flügel hinter dem weißen Bau
        *(((x, 728, x + 56, 787), (1604, 728), i == 0) for i, x in enumerate((1549, 1494))),  # sein Dach
        *(((1701, 700 + i * 60, 1791, 760 + i * 60), (1701, 638), False) for i in range(4)),  # Turmschaft hinter der Kapelle
    ])
    group("reuteConvent", "reute_convent", k((797, 280), (1400, 280), (1400, 620), (797, 620)), holes=[CHAPEL], fills=[((2070, 830, 2252, 990), (2248, 830), True), ((1998, 818, 2072, 990), (2270, 818), False)])


def hill():
    """Der flache Klosterhügel mit Wiesen und Obstbäumen, gebaut wie die übrigen Hügel."""
    build_scenery.OUT = OUT
    build_scenery.build_hill("reute_hill", 21, w=3200, h=140, bumps=[(0.32, 0.92, 0.22), (0.62, 1.0, 0.24)], kinds=["meadow", "light", "clover", "meadow", "wheat"], crown="none")


if __name__ == "__main__":
    station()
    monastery()
    hill()
    rows = ",\n".join(f"  {key}: {json.dumps(part)}" for key, part in PARTS.items())
    DATA.write_text(
        "/**\n * Maße der Klostergebäude von Reute, erzeugt von scripts/build_durlesbach.py. Nicht von Hand ändern.\n"
        " * px: Bildgröße, h: Höhe in Metern, x: Bildmitte in Metern vom gleisnahen Rand der Anlage, y: Unterkante über dem Hügelfuß.\n */\n"
        f"window.EisebahneReuteParts = {{\n{rows}\n}};\n",
        encoding="utf-8",
    )
