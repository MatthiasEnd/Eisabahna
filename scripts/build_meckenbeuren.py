"""Bereitet den Bahnhof Meckenbeuren auf: Empfangsgebäude und Bahnsteigdach (assets/web/meckenbeuren/).

Beide Vorlagen sind schräg von der Ecke gezeichnet. Wie bei Durlesbach wird jede Wand und jede Dachfläche einzeln gerade
gerechnet, meckenbeuren.js setzt daraus räumliche Bauten zusammen. Was in der Vorlage hinter einem anderen Bauteil
verschwindet, wird aus dem benachbarten Mauerwerk oder den Ziegeln daneben ergänzt.

Vorlagen (nicht im Repository, siehe .gitignore) in assets/sprites/background/: meckenbeuren_station.png und
meckenbeuren_station_2.png

Aufruf: python3 scripts/build_meckenbeuren.py   (benötigt Pillow und NumPy)
Wer Maße in Metern ändert, muss sie in meckenbeuren.js nachziehen.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

import build_durlesbach
from build_durlesbach import ROOT, SRC, Face, opaque
from ink import Sheet

build_durlesbach.OUT = ROOT / "assets" / "web" / "meckenbeuren"
store = build_durlesbach.store
PPM = 64  # Pixel pro Meter


class House(Face):
    source = SRC / "meckenbeuren_station.png"


class Shelter(Face):
    source = SRC / "meckenbeuren_station_2.png"


crisp = lambda im: im.filter(ImageFilter.UnsharpMask(1.0, 45, 2))
mirror = lambda im: im.transpose(Image.FLIP_LEFT_RIGHT)


def region(shape, ss=2):
    """Schablone in Bildgröße aus einem Vieleck."""
    size, pts = shape
    mask = Image.new("L", (size[0] * ss, size[1] * ss), 0)
    ImageDraw.Draw(mask).polygon([(x * ss, y * ss) for x, y in pts], fill=255)
    return mask.resize(size, Image.BOX)


def clip(im, pts):
    """Schneidet eine gerade gerechnete Fläche auf ihren wahren Umriss (Anteile von Breite und Höhe)."""
    im = im.convert("RGBA")
    mask = region((im.size, [(x * im.width, y * im.height) for x, y in pts]))
    im.putalpha(Image.fromarray(np.minimum(np.asarray(mask), np.asarray(im.getchannel("A")))))
    return im


def tiled(piece, w, h):
    """Füllt eine Fläche mit einem Stück Putz oder Ziegeln, abwechselnd gespiegelt, damit keine Naht entsteht."""
    out = Image.new("RGB", (w, h))
    for j, y in enumerate(range(0, h, piece.height)):
        for i, x in enumerate(range(0, w, piece.width)):
            p = mirror(piece) if i % 2 else piece
            out.paste(p.transpose(Image.FLIP_TOP_BOTTOM) if j % 2 else p, (x, y))
    return out


def under(base, top):
    """Legt eine teils durchsichtige Fläche auf einen Untergrund."""
    base = base.convert("RGBA")
    base.alpha_composite(top)
    return base


# --- Empfangsgebäude --------------------------------------------------------------------------------
def walls():
    # Giebel des Vorbaus und des Haupthauses. x zählt vom Gleis weg, im Bild also nach links
    front = House([(0, 0), (-7.4, 0), (-7.4, 3.9), (0, 3.9)], [(612, 1532), (146, 1498), (150, 1113), (614, 1072)])
    edge = [(61, 1086), (68, 1108), (112, 1112), (149, 1113), (146, 1500), (612, 1533), (613, 1078), (627, 1066), (622, 1052), (436, 797), (424, 784), (236, 808), (228, 830)]
    store("annex_gable", crisp(front.flat(-9.3, 0.3, 0.0, 6.95, edge, ppm=PPM)))

    gable = House([(0, 0), (0, 8.3), (-9.3, 0), (-9.3, 8.3)], [(1350, 1492), (1350, 650), (755, 1470), (755, 732)])
    edge = [(600, 730), (752, 474), (752, 464), (1145, 392), (1170, 400), (1295, 582), (1392, 660), (1372, 674), (1352, 662), (1350, 1092), (1312, 1056), (986, 788), (640, 742)]
    seen = gable.flat(-12.4, 0.5, 4.2, 11.4, edge, ppm=PPM)
    plaster = gable.flat(-1.7, -0.45, 5.2, 6.7, ppm=PPM).convert("RGB")
    wall = tiled(plaster, seen.width, seen.height)
    at = lambda x, y: ((x + 12.4) / 12.9, (11.4 - y) / 7.2)
    wall = clip(wall, [at(-11.4, 4.2), at(-11.4, 8.9), at(-9.0, 10.6), at(-3, 10.6), at(0, 8), at(0, 4.2)])
    store("main_gable", crisp(under(wall, seen)))

    # Gleisseite: Obergeschoss, Erdgeschoss mit Türen und Bank, dahinter der niedrige Flügel
    upper = House([(8.65, 0), (8.65, 8.3), (19.9, 0), (19.9, 8.3)], [(1350, 1492), (1350, 650), (1912, 1462), (1912, 818)])
    store("main_side", crisp(opaque(upper.flat(8.7, 19.85, 3.75, 8.3, ppm=PPM))))
    edge = [(1571, 768), (1562, 760), (1600, 700), (1674, 530), (1684, 517), (1796, 562), (1788, 572), (1860, 785), (1846, 797), (1774, 775), (1766, 790)]
    store("cross_gable", crisp(upper.flat(12.2, 18.7, 7.4, 11.3, edge, ppm=PPM)))
    low = House([(0, 0), (0, 3.9), (19.9, 0), (19.9, 3.9)], [(612, 1532), (614, 1072), (1912, 1462), (1912, 1193.5)])
    wall = opaque(low.flat(0.04, 27.2, 0.02, 3.4, ppm=PPM))
    # Der Anbau verdeckt in der Vorlage ein Stück Wand, er wird ein eigener Körper
    m = lambda z: round((z - 0.04) * PPM)
    plain = ImageEnhance.Brightness(wall.crop((m(2.25), 0, m(2.85), wall.height))).enhance(0.86)
    wall.paste(tiled(plain, m(10.85) - m(2.9), wall.height), (m(2.9), 0))
    store("ground_side", crisp(wall))

    # Anbau mit den vielen Fenstern: schmale Stirn und Gleisseite
    end = House([(0, 0), (-2.4, 0), (-2.4, 2.37), (0, 2.37)], [(1088, 1525), (905, 1512), (905, 1258), (1088, 1257)])
    face = opaque(end.flat(-2.4, 0, 0.02, 3.75, [(904, 1514), (1089, 1527), (1089, 1245), (1050, 1243), (1050, 1192), (965, 1097), (904, 1105)], ppm=PPM))
    at = lambda x, y: ((x + 2.4) / 2.4, (3.75 - y) / 3.73)
    store("bay_front", crisp(clip(face, [at(-2.4, 0), at(-2.4, 3.75), at(-2.2, 3.75), at(0, 2.6), at(0, 0)])))
    side = House([(0, 0), (4.3, 0), (0, 2.37), (4.3, 2.37)], [(1088, 1527), (1475, 1502), (1088, 1257), (1475, 1272)])
    store("bay_side", crisp(opaque(side.flat(0, 4.3, 0.02, 2.5, [(1088, 1528), (1475, 1503), (1475, 1268), (1190, 1262), (1190, 1248), (1088, 1246)], ppm=PPM))))


def roofs():
    # Dach des Vorbaus. s läuft von der Traufe (0) zum First (1)
    slope = 6.2
    annex = House([(-0.4, 0), (8.65, 0), (8.65, 1), (1.5, 1)], [(622, 1054), (1345, 1125), (968, 799), (395, 692)])
    roof = annex.flat(-0.1, 8.65, -0.012, 1, [(395, 688), (420, 692), (970, 796), (1352, 1116), (1340, 1132), (965, 1092), (622, 1068), (622, 1050), (437, 797), (424, 784)], ppm=200)
    roof = roof.resize((round(8.75 * PPM), round(slope * PPM)), Image.LANCZOS)
    tiles = roof.convert("RGB").crop((round(3.2 * PPM), round(1.2 * PPM), round(5.6 * PPM), round(3.6 * PPM)))
    hip = (8.2 - 6.75) / 4.2  # Anteil des Walms an der Dachhöhe
    store("annex_roof", crisp(clip(under(tiled(tiles, *roof.size), roof), [(0, 1), (0, hip), (1.6 / 8.75, 0), (1, 0), (1, 1)])))
    # Dieselben Ziegel decken den hinteren Flügel
    store("wing_roof", crisp(mirror(roof.crop((round(1.75 * PPM), 0, roof.width, roof.height)))).convert("RGB"))

    # Walme: vorne am Vorbau und am Haupthaus. Der linke Bildrand liegt am Gleis, deshalb gespiegelt
    def front_hip(name, corners, w, h):
        (lx, ly), (rx, ry), (ax, ay) = corners
        dx, dy = (rx - lx) / 2, (ry - ly) / 2
        face = House([(0, 0), (1, 0), (0, 1), (1, 1)], [(rx, ry), (lx, ly), (ax + dx, ay + dy), (ax - dx, ay - dy)])
        im = face.flat(-0.02, 1.02, -0.05, 1, [(ax, ay - 5), (rx + 8, ry - 3), (rx + 8, ry + 12), (lx - 8, ly + 12), (lx - 6, ly - 3)], ppm=600)
        store(name, crisp(im.resize((round(w * PPM), round(h * PPM)), Image.LANCZOS)))

    front_hip("annex_hip", [(222, 812), (428, 786), (396, 690)], 3.45, 2.2)
    front_hip("main_hip", [(758, 462), (1150, 392), (1064, 222)], 6.85, 4.0)

    # Hauptdach. Kamin und Querbau verdecken einen Teil, dort liegen dieselben Ziegel wie daneben
    main = House([(8.25, 0), (20.3, 0), (10.8, 1), (18.2, 1)], [(1368, 664), (1985, 822), (1065, 224), (1520, 404)])
    seen = main.flat(8.45, 20.3, -0.01, 1, [(1066, 222), (1300, 312), (1300, 372), (1332, 430), (1362, 432), (1362, 350), (1420, 376), (1424, 462), (1476, 560), (1556, 680), (1580, 716), (1368, 672), (1300, 584), (1168, 402)], ppm=200)
    seen = seen.resize((round(11.85 * PPM), round(9.1 * PPM)), Image.LANCZOS)
    tiles = seen.convert("RGB").crop((round(1.1 * PPM), round(3.7 * PPM), round(3.5 * PPM), round(5.7 * PPM)))
    hip = (14.5 - 11.2) / 6.44
    store("main_roof", crisp(clip(under(tiled(tiles, *seen.size), seen), [(0, 1), (0, hip), (2.2 / 11.85, 0), (1 - 2.2 / 11.85, 0), (1, hip), (1, 1)])))

    # Querbau: dunkle Dachseite quer zur Strecke, dazu sein kleiner Walm zum Gleis
    cross = House([(-0.42, 0), (-0.42, 0.66), (0.9, 1), (4.0, 1)], [(1605, 714), (1683, 525), (1631, 434), (1445, 469)])
    dark = cross.flat(-0.42, 4.0, 0, 1, [(1631, 430), (1688, 524), (1609, 712), (1592, 706), (1560, 648), (1500, 536), (1440, 466)], ppm=120)
    store("cross_roof", crisp(dark.resize((round(4.42 * PPM), round(5.7 * PPM)), Image.LANCZOS)))
    hip = House([(0, 0), (2.5, 0), (1.25, 1), (2.5, 1)], [(1684, 520), (1796, 561), (1632, 432), (1688, 452)])
    im = hip.flat(-0.05, 2.55, -0.06, 1, [(1630, 429), (1786, 546), (1798, 566), (1680, 526), (1676, 516)], ppm=200)
    store("cross_hip", crisp(im.resize((round(2.6 * PPM), round(2.0 * PPM)), Image.LANCZOS)))

    # Schleppdach über dem Anbau. In der Vorlage hängt die Uhr davor, deshalb wiederholt sich das freie Stück daneben
    lean = House([(0, 0), (5, 0), (0, 1), (5, 1)], [(1130, 1240), (1540, 1260), (962, 1092), (1345, 1125)])
    im = opaque(lean.flat(3.0, 4.7, -0.05, 1, ppm=150)).resize((round(1.7 * PPM), round(2.7 * PPM)), Image.LANCZOS)
    store("bay_roof", crisp(tiled(im, round(5.1 * PPM), im.height)))


def metal():
    """Das lange Vordach aus Blech und die Dachflächen, Träger und Rinnen des Bahnsteigdachs."""
    s = Sheet(11.8, 2.8, 56, 61)
    s.box(0, 0, 11.8, 2.8, (150, 92, 70), spots=0.16, cell=0.9, shade=(1.02, 0.94))
    for i in range(24):
        s.line([(i * 0.5, 0), (i * 0.5, 2.62)], 1.3)
        s.line([(i * 0.5 + 0.05, 0.05), (i * 0.5 + 0.05, 2.6)], 0.8, (196, 140, 112), 150)
        s.hatch(i * 0.5 + 0.06, 0.02, 0.4, 0.5, 0.07, 0.6, 90)
    s.box(0, 2.62, 11.8, 0.18, (104, 62, 48))
    s.line([(0, 2.62), (11.8, 2.62)], 1.8)
    s.line([(0, 2.77), (11.8, 2.77)], 2.2)
    store("canopy_roof", s.done().convert("RGB"), 82)
    # Dachflächen von unten: Bretterschalung quer, Stahlträger längs
    for name, seed, width, beams in (("shelter_top", 62, 5.8, (0.35, 1.6, 2.9, 4.2, 5.4)), ("shelter_low", 63, 2.8, (0.3, 1.45, 2.4))):
        s = Sheet(13.6, width, 50, seed)
        for i in range(68):
            tone = 0.9 + 0.2 * s.rnd.random()
            s.box(i * 0.2, 0, 0.2, width, [c * tone for c in (124, 111, 91)], cell=0.6)
            s.line([(i * 0.2, 0), (i * 0.2, width)], 0.9, alpha=190)
        for y in beams:
            s.box(0, y + 0.17, 13.6, 0.14, (74, 63, 51))
            s.box(0, y, 13.6, 0.17, (118, 82, 62), spots=0.2, cell=0.8)
            s.line([(0, y), (13.6, y)], 1.6)
            s.line([(0, y + 0.17), (13.6, y + 0.17)], 1.4)
            s.hatch(0, y + 0.02, 13.6, 0.13, 0.1, 0.6, 90, 0.4)
        store(name, s.done().convert("RGB"), 80)
    s = Sheet(6.8, 0.2, 90, 64)
    s.box(0, 0, 6.8, 0.2, (158, 156, 140), shade=(1.12, 0.72))
    s.line([(0, 0.015), (6.8, 0.015)], 1.6)
    s.line([(0, 0.185), (6.8, 0.185)], 1.8)
    for i in range(7):
        s.line([(0.5 + i, 0.01), (0.54 + i, 0.19)], 1.5)
    store("shelter_gutter", s.done().convert("RGB"), 82)
    # Balken des Vordachs, längs im Bild von oben nach unten
    s = Sheet(0.2, 2.2, 90, 66)
    s.box(0, 0, 0.2, 2.2, (96, 66, 50), spots=0.2)
    s.grain(0, 0, 0.2, 2.2, 14, True)
    s.frame(0.012, 0.01, 0.176, 2.18, 1.8)
    store("beam", s.done().convert("RGB"), 82)
    s = Sheet(1.2, 0.16, 120, 65)
    s.box(0, 0, 1.2, 0.16, (150, 140, 118), shade=(1.1, 0.8))
    s.frame(0.005, 0.01, 1.19, 0.14, 1.6)
    store("shelter_edge", s.done().convert("RGB").transpose(Image.ROTATE_90), 82)


def cutouts():
    """Kamine und das Stationsschild mit Uhr als flache Bilder."""
    source = Image.open(House.source).convert("RGBA")
    for name, shape in (
        ("chimney", [(1296, 246), (1335, 236), (1364, 250), (1358, 262), (1358, 418), (1334, 412), (1302, 378), (1302, 264)]),
        ("chimney_small", [(1366, 334), (1400, 324), (1426, 338), (1420, 350), (1420, 374), (1396, 366), (1372, 356)]),
        ("sign", [(1053, 1197), (1109, 1198), (1109, 1149), (1112, 1148), (1118, 1149), (1118, 1158), (1131, 1158), (1133, 1140), (1141, 1122), (1155, 1112), (1168, 1111), (1190, 1116), (1208, 1130), (1216, 1150), (1214, 1172), (1204, 1190), (1190, 1199), (1191, 1244), (1055, 1241)]),
    ):
        im = source.copy()
        mask = region((im.size, shape))
        if name == "sign":  # Durchblick zwischen Mast und Uhr
            ImageDraw.Draw(mask).polygon([(1120, 1166), (1132, 1166), (1139, 1183), (1150, 1194), (1156, 1197), (1120, 1197)], fill=0)
        im.putalpha(Image.fromarray(np.minimum(np.asarray(mask), np.asarray(im.getchannel("A")))))
        x, y = zip(*shape)
        store(name, crisp(im.crop((min(x), min(y), max(x) + 1, max(y) + 1))), 88)


# --- Bahnsteigdach ----------------------------------------------------------------------------------
def shelter():
    """Ein Querrahmen aus Stahl, der sich in meckenbeuren.js dreimal wiederholt, dazu Dachflächen, Träger und Rinnen."""
    frame = Shelter([(0, 0), (3.2, 0), (0, 2.9), (3.2, 2.9)], [(425, 1410), (890, 1450), (425, 888), (890, 855)])
    posts = [
        [(352, 1404), (390, 1392), (393, 634), (430, 636), (463, 640), (466, 770), (463, 1400), (487, 1406), (487, 1424), (425, 1430), (352, 1418)],  # hoher Pfosten
        [(378, 1396), (330, 960), (312, 926), (322, 900), (362, 900), (396, 1140), (396, 1396)],  # Strebe dazu
        [(348, 930), (395, 968), (395, 990), (348, 952)],
        [(820, 1446), (850, 1440), (855, 1410), (853, 856), (925, 856), (926, 1180), (916, 1440), (978, 1450), (978, 1466), (918, 1477), (820, 1464)],  # niedriger Pfosten
        [(892, 1446), (950, 960), (978, 800), (1034, 796), (1022, 900), (1012, 1000), (951, 1440)],
        [(912, 920), (965, 878), (960, 910), (925, 942), (912, 946)],
        [(812, 852), (860, 850), (860, 915)],
        [(706, 800), (760, 786), (1190, 784), (1190, 800), (1030, 852), (890, 858), (706, 842)],  # Längsträger am Kopf
        [(302, 672), (313, 660), (436, 618), (1094, 392), (1136, 398), (1136, 466), (1072, 480), (560, 640), (313, 730), (302, 728)],  # schräger Dachträger
        [(372, 718), (395, 710), (395, 772)],
        [(463, 690), (530, 648), (545, 655), (462, 770)],
        [(528, 652), (562, 640), (752, 776), (735, 790), (690, 780)],
        [(992, 708), (1018, 470), (1066, 462), (1048, 706)],  # kurzer Pfosten auf dem Seitendach
        [(960, 502), (1016, 488), (1012, 550), (990, 518)],
        [(1066, 480), (1110, 466), (1066, 520)],
    ]
    whole = None
    for shape in posts:
        im = frame.flat(-1.3, 5.0, -0.1, 5.4, shape, ppm=110)
        whole = im if whole is None else Image.alpha_composite(whole, im)
    store("shelter_frame", crisp(mirror(whole)))  # gespiegelt: Die offene Längsseite zeigt zum Gleis


if __name__ == "__main__":
    walls()
    roofs()
    metal()
    cutouts()
    shelter()
