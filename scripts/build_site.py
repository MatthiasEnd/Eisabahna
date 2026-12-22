"""Zerlegt die Baustellenbilder in Einzelteile für die Großbaustelle „Stuttgart 21“ (assets/web/site/).

Als ein großes Bild stünde die Baustelle wie eine Tapete hinter der Strecke. Deshalb wird jedes Gerät einzeln
freigestellt und bekommt in site.js seinen eigenen Platz in der Tiefe. Bewegte Teile (Kranlast, Rammbär,
Fahnen) werden eigene Bilder, und die Lücken dahinter werden aus der Umgebung ergänzt.

Die Vorlagen sind steil von oben gemalt, die Kamera im Spiel steht aber nur gut zwei Meter hoch. Deshalb werden
Standlinien flacher gelegt (shear, squash), und jedes Teil bekommt an seinen Füßen Schatten und Lehm (plant).
Maße, Bodenlinie und Ankerpunkte landen in site-parts.js.

Vorlagen (nicht im Repository, siehe .gitignore): assets/sprites/background/construction_small.png,
construction_mid.png, construction_big.png und stuttgart_21.png

Aufruf: python3 scripts/build_site.py   (benötigt Pillow und NumPy)
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "sprites" / "background"
OUT = ROOT / "assets" / "web" / "site"
DATA = ROOT / "site-parts.js"
AA = 4  # Kantenglättung der Schnittlinien
SHADE = (44, 32, 20)
CLAY = (156, 131, 97)

SOURCES = {}
PARTS = {}


def source(name):
    if name not in SOURCES:
        SOURCES[name] = Image.open(SRC / f"{name}.png").convert("RGBA")
    return SOURCES[name]


def grid(x0, y0, zoom):
    """Schnittpunkte wurden in vergrößerten Ausschnitten abgelesen: rechnet sie in Bildkoordinaten zurück."""
    return lambda *pts: [(x0 + x / zoom, y0 + y / zoom) for x, y in pts]


def cut(name, *shapes, holes=()):
    """Stellt Vielecke aus einer Vorlage frei. Liefert Bild und linke obere Ecke in Bildkoordinaten."""
    im = source(name)
    xs = [p[0] for s in shapes for p in s]
    ys = [p[1] for s in shapes for p in s]
    x0, y0 = max(0, int(min(xs)) - 2), max(0, int(min(ys)) - 2)
    x1, y1 = min(im.width, int(max(xs)) + 3), min(im.height, int(max(ys)) + 3)
    mask = Image.new("L", ((x1 - x0) * AA, (y1 - y0) * AA), 0)
    d = ImageDraw.Draw(mask)
    for group, fill in ((shapes, 255), (holes, 0)):
        for s in group:
            d.polygon([((x - x0) * AA, (y - y0) * AA) for x, y in s], fill=fill)
    part = im.crop((x0, y0, x1, y1))
    part.putalpha(ImageChops.multiply(part.getchannel("A"), mask.resize(part.size, Image.BOX)))
    return Piece(part, x0, y0)


class Piece:
    """Bildteil mit seiner Lage in der Vorlage. marks sind Ankerpunkte, die jede Verformung mitmachen."""

    def __init__(self, im, x, y, marks=None):
        self.im, self.x, self.y = im, x, y
        self.marks = dict(marks or {})
        self.ground = None  # Bodenlinie und Pixel pro Meter, setzt plant()
        self.ppm = None

    def expand(self, left=0, top=0, right=0, bottom=0):
        big = Image.new("RGBA", (self.im.width + left + right, self.im.height + top + bottom))
        big.paste(self.im, (left, top))
        return Piece(big, self.x - left, self.y - top, self.marks)

    def shear(self, *points):
        """Schiebt jede Bildspalte nach unten. points: (x, Pixel), dazwischen gleichmäßig. Senkrechtes bleibt senkrecht."""
        xs, dys = zip(*points)
        out = self.expand(bottom=int(max(dys)) + 2)
        arr = premultiplied(out.im)
        cols = np.arange(arr.shape[1])
        dy = np.interp(cols + out.x, xs, dys)
        whole = np.floor(dy).astype(int)
        part = (dy - whole)[None, :, None]
        rows = np.arange(arr.shape[0])[:, None]
        take = lambda k: np.where((rows - whole - k >= 0)[..., None], arr[np.clip(rows - whole - k, 0, None), cols[None, :]], 0)
        out.im = straight(take(0) * (1 - part) + take(1) * part)
        for key, (x, y, *pivot) in out.marks.items():
            out.marks[key] = (x, y + float(np.interp(pivot[0] if pivot else x, xs, dys)), *pivot)
        return out

    def squash(self, k):
        """Staucht das Teil in der Höhe, die Unterkante bleibt liegen."""
        h = round(self.im.height * k)
        bottom = self.y + self.im.height
        marks = {key: (x, bottom - (bottom - y) * k, *rest) for key, (x, y, *rest) in self.marks.items()}
        return Piece(self.im.resize((self.im.width, h), Image.LANCZOS), self.x, bottom - h, marks)

    def under(self, other, x, y):
        """Legt other hinter dieses Teil (Bildkoordinaten der linken oberen Ecke)."""
        base = Image.new("RGBA", self.im.size)
        paste(base, other, round(x - self.x), round(y - self.y))
        base.alpha_composite(self.im)
        self.im = base
        return self

    def over(self, other, x, y):
        paste(self.im, other, round(x - self.x), round(y - self.y))
        return self


def premultiplied(im):
    arr = np.asarray(im, dtype=np.float32).copy()
    arr[..., :3] *= arr[..., 3:] / 255
    return arr


def straight(arr):
    arr[..., :3] /= np.maximum(arr[..., 3:], 1) / 255
    return Image.fromarray(np.clip(arr + 0.5, 0, 255).astype(np.uint8), "RGBA")


def blur(field, radius):
    return np.asarray(Image.fromarray(np.clip(field * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) / 255


def lower_hull(points):
    hull = []
    for p in points:
        while len(hull) > 1 and (hull[-1][0] - hull[-2][0]) * (p[1] - hull[-2][1]) >= (hull[-1][1] - hull[-2][1]) * (p[0] - hull[-2][0]):
            hull.pop()
        hull.append(p)
    return hull


def plant(piece, ppm, floor=(), span=None, mud=1.0, contact=0.8, rise=0.7):
    """Stellt ein Teil auf den Boden.

    Gesucht wird die Linie, auf der es steht. Dicht an ihr liegt ein schmaler dunkler Schatten, und die Füße stecken
    ein paar Zentimeter im Lehm. Ein breiter weicher Schatten sähe aus, als schwebte das Teil darüber.
    ppm: Pixel pro Meter. span: Bereich mit Bodenkontakt (x0, x1). floor: Vielecke im Bild, unter denen es dunkel ist.
    contact: Stärke des Schattens, bei Kieshaufen klein, weil sie flach auslaufen.
    rise: So viele Meter über dem tiefsten Punkt darf ein Fuß im Bild noch stehen, weil er weiter hinten ist.
    """
    side = round(0.3 * ppm)
    out = piece.expand(left=side, right=side, bottom=round(0.4 * ppm))
    alpha = np.asarray(out.im.getchannel("A"), dtype=np.float32) / 255
    rows, cols = alpha.shape
    xs = np.arange(cols)
    x0, x1 = (span[0] - out.x, span[1] - out.x) if span else (0, cols)
    solid_px = alpha > 0.5
    low = rows - 1 - np.argmax(solid_px[::-1], axis=0)
    # Ausleger, Dächer und Schilder ragen seitlich über, stehen aber nicht auf dem Boden
    deepest = max(int(low[x]) for x in xs if solid_px[:, x].any())
    used = [int(x) for x in xs if solid_px[:, x].any() and x0 <= x <= x1 and deepest - low[x] < rise * ppm]
    line = np.interp(xs, *zip(*lower_hull([(x, int(low[x])) for x in used])))
    feet = [x for x in used if line[x] - low[x] < 0.16 * ppm]
    ground = np.interp(xs, feet, low[feet])
    pad = np.pad(ground, 3 * side, mode="edge")
    kernel = np.exp(-0.5 * (np.arange(-side, side + 1) / (0.03 * ppm)) ** 2)
    ground = np.convolve(pad, kernel / kernel.sum(), "same")[3 * side:-3 * side]
    touch = np.zeros(cols)
    touch[feet] = 1

    rel = np.arange(rows)[:, None] - ground[None, :]
    edge = np.exp(-(np.where(rel > 0, rel / 0.085, rel / 0.05) / ppm) ** 2) * touch[None, :]
    dark = contact * blur(edge, 0.03 * ppm)
    for shape in floor:
        base = Image.new("L", (cols, rows), 0)
        ImageDraw.Draw(base).polygon([(x - out.x, y - out.y) for x, y in shape], fill=255)
        dark = 1 - (1 - dark) * (1 - 0.55 * blur(np.asarray(base, dtype=np.float32) / 255, 0.08 * ppm))

    if mud:
        rnd = np.random.default_rng(cols * 7 + rows)
        knots = np.arange(0, cols + ppm * 0.06, max(2, ppm * 0.06))
        height = np.interp(xs, knots, 0.03 + 0.1 * rnd.random(len(knots)) ** 1.5) * ppm * mud
        cover = np.clip(1 + rel / np.maximum(height, 1), 0, 1) * touch[None, :]
        cover = (blur(cover, 0.008 * ppm) * 0.85)[..., None]
        arr = np.asarray(out.im, dtype=np.float32).copy()
        grain = 1 + 0.16 * (rnd.random((rows, cols, 1)) - 0.5)
        arr[..., :3] = arr[..., :3] * (1 - cover) + np.array(CLAY) * grain * cover
        out.im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    shade = np.zeros((rows, cols, 4), dtype=np.uint8)
    shade[..., :3] = SHADE
    shade[..., 3] = np.clip(dark * 255, 0, 255)
    under = Image.fromarray(shade, "RGBA")
    under.alpha_composite(out.im)
    out.im = under
    out.ground = out.y + float(np.median(np.sort(ground[feet])[-max(1, len(feet) // 3):]))
    out.ppm = ppm
    return out


def paste(canvas, im, x, y):
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(canvas.width, x + im.width), min(canvas.height, y + im.height)
    if x1 > x0 and y1 > y0:
        canvas.alpha_composite(im.crop((x0 - x, y0 - y, x1 - x, y1 - y)), (x0, y0))


def scaled(im, width, flip=False):
    im = im.resize((round(width), round(im.height / im.width * width)), Image.LANCZOS)
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


def save(name, piece, scale=1.0, quality=86):
    """Beschneidet auf den sichtbaren Inhalt, speichert und merkt sich Maße und Ankerpunkte für site-parts.js."""
    im = piece.im
    box = im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    im = im.crop(box)
    x, y, w, h = piece.x + box[0], piece.y + box[1], *im.size
    if scale < 1:
        im = im.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
    # Farbe unter durchsichtigen Pixeln glätten spart Platz und verhindert helle Säume
    arr = np.array(im)
    arr[arr[..., 3] == 0] = 0
    im = Image.fromarray(arr, "RGBA")
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=92)
    part = {"px": list(im.size)}
    if piece.ppm:
        part["h"] = round(h / piece.ppm, 3)  # Höhe in Metern samt Schatten
        part["foot"] = round((y + h - piece.ground) / h, 4)  # Anteil unterhalb der Bodenlinie
    for key, (mx, my, *_) in piece.marks.items():
        part[key] = [round((mx - x) / w, 4), round((my - y) / h, 4)]
    PARTS["site" + "".join(word.capitalize() for word in name.split("_")[1:])] = part
    print(f"{path.relative_to(ROOT)}  {im.size[0]}x{im.size[1]}  {path.stat().st_size // 1024} KB")


def save_part(name, im, zoom=1):
    im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox())
    if zoom > 1:
        im = im.resize((im.width * zoom, im.height * zoom), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 120, 2))
    path = ROOT / "assets" / "web" / "props" / f"{name}.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "WEBP", quality=88, method=6)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}")


def write_data():
    rows = ",\n".join(f"  {key}: {json.dumps(part)}" for key, part in PARTS.items())
    DATA.write_text(
        "/**\n * Maße der Baustellenteile, erzeugt von scripts/build_site.py. Nicht von Hand ändern.\n"
        " * px: Bildgröße, h: Höhe in Metern samt Schatten, foot: Anteil unterhalb der Bodenlinie,\n"
        " * übrige Einträge: Ankerpunkte als Anteil der Bildgröße.\n */\n"
        f"window.EisebahneSiteParts = {{\n{rows}\n}};\n",
        encoding="utf-8",
    )


# --- Bausteine zum Abdecken von Schnittkanten -----------------------------------------------------
def gravel():
    """Kieshaufen aus dem mittleren Bild. Unten links verdeckt ihn eine Werkbank, dort hilft die gespiegelte rechte Hälfte aus."""
    g = grid(2020, 360, 1.9)
    pile = cut("construction_mid", g((358, 966), (380, 950), (398, 946), (394, 934), (432, 905), (458, 904), (474, 910), (502, 884), (530, 888), (540, 866), (572, 840), (592, 844), (622, 820),
                                     (658, 814), (696, 803), (724, 812), (770, 832), (850, 865), (930, 900), (985, 945), (1035, 965), (1035, 1040), (960, 1075), (905, 1125), (780, 1125),
                                     (715, 1088), (612, 1052), (540, 1026), (440, 1022), (400, 1010)))
    top = round(2020 + 696 / 1.9 - pile.x)
    right = pile.im.crop((top, 0, pile.im.width, pile.im.height))
    out = Image.new("RGBA", (right.width * 2, pile.im.height))
    out.paste(right.transpose(Image.FLIP_LEFT_RIGHT), (0, 0))
    paste(out, pile.im, right.width - top, 0)
    return Piece(out, 0, 0)


GRAVEL = None


def ink_only(piece, shape, paper=196):
    """Macht den gemalten Untergrund in einem Vieleck durchsichtig und behält nur dessen dunkle Striche."""
    mask = Image.new("L", piece.im.size, 0)
    ImageDraw.Draw(mask).polygon([(x - piece.x, y - piece.y) for x, y in shape], fill=255)
    arr = np.array(piece.im)
    inside = np.asarray(mask) > 0
    lum = arr[..., :3].astype(np.float32) @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
    ink = np.clip((paper - lum) / (paper - 40) * 1.15 - 0.12, 0, 1) * arr[..., 3]
    arr[inside, :3] = SHADE
    arr[inside, 3] = ink[inside].astype(np.uint8)
    piece.im = Image.fromarray(arr, "RGBA")


def heap(piece, x, y, width, flip=False):
    """Kieshaufen mit Mitte x und Fußlinie y vor das Teil setzen."""
    im = scaled(GRAVEL.im, width, flip)
    piece.over(im, x - im.width / 2, y - im.height)


# --- Großes Bild ----------------------------------------------------------------------------------
def build_gate():
    """Das große Baustellenschild, seine Fahnen kommen als eigene Bilder zum Flattern dazu."""
    a = grid(670, 820, 3.2)
    b = grid(1130, 880, 3.0)
    c = grid(670, 580, 2.0)
    d = lambda *pts: [(100 + x, 540 + y) for x, y in pts]
    e = lambda *pts: [(1240 + x, 740 + y) for x, y in pts]
    left_flag = [(711, 649), (727, 646), (738, 640), (743, 627), (752, 620), (779, 612), (779, 661), (762, 660), (756, 664), (753, 675),
                 (747, 679), (730, 682), (717, 691), (721, 668), (719, 658)]
    right_flag = [(1252, 673), (1268, 677), (1290, 684), (1296, 691), (1303, 704), (1315, 711), (1329, 713), (1320, 731), (1326, 756),
                  (1312, 747), (1291, 743), (1284, 737), (1277, 724), (1267, 721), (1252, 724)]
    gate = cut(
        "construction_big",
        c((126, 241), (150, 236), (207, 247), (205, 208), (262, 203), (274, 210), (276, 254), (1117, 359), (1119, 326), (1140, 321),
          (1192, 324), (1194, 371), (1266, 383), (1267, 682), (1243, 691), (128, 509)),
        [(778, 603), (781, 600), (785, 603), (786, 684), (779, 686)],
        [(1246, 662), (1250, 657), (1255, 660), (1254, 745), (1247, 745)],
        c((520, 560), (540, 560), (540, 596), (775, 640), (778, 610), (795, 612), (795, 646), (848, 656), (846, 750), (826, 750), (470, 692), (470, 594), (522, 598)),
        a((332, 60), (448, 78), (450, 1195), (338, 1175)),
        a((553, 98), (668, 116), (428, 352), (400, 348), (400, 262)),
        a((343, 715), (393, 732), (393, 800), (346, 957), (224, 1292), (172, 1306), (116, 1283)),
        a((57, 1308), (124, 1277), (235, 1212), (345, 1162), (450, 1110), (588, 1045), (680, 1019), (723, 1036), (723, 1090), (147, 1386), (57, 1359)),
        a((446, 660), (678, 1032), (640, 1068), (588, 1058), (446, 824)),
        b((305, 95), (421, 110), (421, 1200), (310, 1200)),
        b((70, 60), (195, 88), (310, 233), (310, 380)),
        b((318, 718), (374, 731), (374, 860), (312, 1032), (224, 1314), (180, 1342), (118, 1324)),
        b((67, 1343), (124, 1308), (245, 1235), (312, 1187), (420, 1111), (512, 1049), (600, 1080), (600, 1200), (440, 1265), (393, 1265), (155, 1423), (67, 1396)),
        b((418, 672), (590, 965), (590, 1090), (512, 1062), (418, 868)),
        # Leiter und Werkzeugkiste stehen am rechten Pfosten
        d((1168, 463), (1190, 445), (1200, 452), (1250, 615), (1232, 640), (1222, 640), (1165, 500)),
        e((22, 536), (88, 505), (98, 414), (170, 428), (276, 455), (264, 552), (256, 552), (254, 600), (296, 594), (306, 604), (300, 684), (242, 690),
          (180, 700), (168, 690), (172, 676), (225, 652), (195, 666), (24, 625)),
    )
    for name, shape in (("site_flag_l", left_flag), ("site_flag_r", right_flag)):
        save(name, cut("construction_big", shape), quality=88)
    # Dritter Wert: Die Fahne wandert mit ihrem Mast, sonst würde sie verzerrt
    gate.marks = {"lampL": (774, 785), "lampR": (1233, 852), "flagL": (711, 612, 780), "flagLend": (780, 691, 780), "flagR": (1251, 672, 1251), "flagRend": (1329, 756, 1251)}
    save("site_gate", plant(gate.shear((688, 185), (1545, 0)), 126))


def build_ram():
    """Dampframme. Der Rammbär wird ein eigenes Bild, dahinter läuft der Mast weiter."""
    g = grid(340, 170, 2.0)
    rig = cut("construction_big", g((528, 85), (590, 52), (625, 46), (665, 58), (694, 80), (692, 130), (742, 660), (724, 660), (701, 520), (701, 1176),
                                    (742, 1182), (754, 1242), (702, 1290), (702, 1346), (634, 1346), (636, 1318), (480, 1326), (430, 1312), (330, 1290),
                                    (56, 1232), (52, 1128), (82, 1108), (80, 1030), (182, 1004), (182, 956), (212, 956), (214, 990), (262, 940), (528, 220)))
    bear_shape = g((636, 424), (680, 426), (683, 462), (700, 474), (702, 553), (712, 562), (706, 628), (692, 632), (696, 712), (650, 716), (624, 697),
                   (624, 668), (633, 660), (630, 629), (611, 622), (611, 560), (619, 545), (620, 474), (636, 462))
    bear = cut("construction_big", bear_shape)
    im = source("construction_big")
    # Mast von weiter oben und das hintere Bein von weiter unten schließen die Lücke
    patch = Image.new("RGBA", rig.im.size)
    mast = im.crop((657, 236, 679, 376))
    for y in (370, 505):
        paste(patch, mast, 657 - rig.x, y - rig.y)
    leg = im.crop((641, 540, 659, 640))
    for y in (376, 470):
        paste(patch, leg, 641 - rig.x, y - rig.y)
    mask = Image.new("L", (rig.im.width * AA, rig.im.height * AA), 0)
    ImageDraw.Draw(mask).polygon([((x - rig.x) * AA, (y - rig.y) * AA) for x, y in bear_shape], fill=255)
    mask = mask.resize(rig.im.size, Image.BOX)
    clear = rig.im.copy()
    clear.putalpha(ImageChops.multiply(rig.im.getchannel("A"), ImageChops.invert(mask)))
    patch.putalpha(ImageChops.multiply(patch.getchannel("A"), mask))
    clear.alpha_composite(patch)
    marks = {"bear": (bear.x + 2, bear.y + 2), "bearEnd": (bear.x + bear.im.width - 2, bear.y + bear.im.height - 2), "smoke": (438, 650)}
    save("site_ram", plant(Piece(clear, rig.x, rig.y, marks).shear((362, 34), (690, 0)), 48))
    save("site_ram_bear", bear)


def build_tower():
    g = grid(780, 100, 2.0)
    tower = cut("construction_big", g((300, 232), (520, 180), (760, 70), (800, 75), (800, 325), (720, 325), (850, 380), (862, 520), (842, 610), (940, 615), (940, 640),
                                      (930, 640), (930, 862), (880, 862), (880, 640), (864, 690), (862, 760), (846, 800), (862, 960), (862, 1010), (848, 1020), (848, 1130),
                                      (805, 1170), (805, 1225), (770, 1278), (560, 1246), (300, 1222), (70, 1196), (70, 1005), (60, 1000), (60, 740), (70, 640), (240, 590)))
    tower = tower.expand(left=80, right=80, bottom=46)
    foot = 748
    for x, w, flip in ((900, 210, False), (1160, 250, True), (1030, 190, True), (832, 190, True)):
        heap(tower, x, foot + (4 if flip else 0), w, flip)
    tower.marks = {"smoke": (1049, 206)}
    save("site_tower", plant(tower, 41, mud=0.5, contact=0.4))


def build_shed():
    g = grid(1240, 510, 2.6)
    # Unten läuft der Schnitt auf dem Boden entlang, die Balken davor bleiben weg
    shed = cut("construction_big", g((60, 56), (790, 90), (1008, 143), (1004, 168), (986, 176), (986, 288), (1118, 298), (1114, 452), (1050, 474), (960, 510), (870, 508), (790, 524))
                                   + [(1470, 703), (1440, 698), (1415, 691), (1400, 687), (1330, 676), (1300, 673), (1275, 671)] + g((92, 108), (84, 80)))
    shed = shed.expand(left=60, bottom=26)
    heap(shed, 1312, 678, 130)
    shed = shed.shear((1240, 36), (1541, 0), (1670, 24))
    save("site_shed", plant(shed, 50, floor=[[(1290, 690), (1541, 690), (1541, 712), (1290, 712)]]))


def build_crane():
    """Dampfkran. Seile, Haken und Träger hängen als eigenes Bild an der Auslegerspitze und schwingen."""
    h = grid(1280, 60, 2.4)
    g = grid(1590, 400, 2.6)
    load_shape = h((330, 128), (386, 158), (398, 158), (398, 600), (414, 640), (398, 735), (402, 800), (520, 960), (662, 956), (662, 1040), (125, 1132), (45, 1118), (45, 1036),
                   (195, 1012), (330, 815), (330, 735), (314, 650), (326, 610))
    crane = cut(
        "construction_big",
        h((318, 95), (340, 45), (375, 34), (430, 50), (440, 90), (768, 340), (768, 900), (750, 900), (392, 190), (384, 170), (340, 148))
        + [],
        [(1440, 95), (1600, 190), (1810, 350), (1905, 480), (1905, 398), (1938, 398), (1938, 490), (1986, 512), (1986, 632), (1950, 648), (2011, 652), (2011, 674)]
        + g((1035, 752), (920, 803), (785, 853), (715, 884), (650, 914), (495, 973), (330, 968), (28, 912), (28, 872), (192, 800), (192, 762), (212, 722), (226, 672), (292, 648), (296, 560), (236, 420), (0, 36)),
        holes=[load_shape],
    )
    load = cut("construction_big", load_shape)
    # Umlenkrolle liegt vor den Seilen: Die Last hängt leicht unter ihr
    crane.marks = {"pivot": (1431, 112), "smoke": (1921, 402)}
    load.marks = {"pivot": (1431, 112)}
    save("site_crane", plant(crane.shear((1905, 0), (2015, 34)), 41, span=(1590, 2020)))
    save("site_crane_load", load)


def build_hut():
    g = grid(1840, 440, 1.8)
    hut = cut(
        "construction_big",
        g((274, 325), (422, 240), (414, 134), (436, 126), (456, 132), (456, 228), (560, 168), (830, 110), (872, 130), (870, 72), (898, 56), (926, 74), (918, 164), (1092, 266),
          (1086, 288), (1064, 296), (1064, 437), (1188, 444), (1192, 552), (1186, 580), (1186, 764), (1256, 774), (1272, 816), (1268, 878), (1200, 930), (1172, 945), (1120, 984),
          (1030, 974), (1026, 910), (912, 972), (830, 994), (735, 992), (640, 1028), (538, 1006), (450, 958), (370, 922), (260, 908), (168, 902), (160, 876), (18, 858),
          (18, 840), (34, 738), (162, 700), (148, 625), (152, 520), (165, 512), (306, 462), (306, 332)),
        holes=[g((1112, 606), (1132, 588), (1167, 630), (1167, 712), (1120, 704))],
    )
    hut.marks = {"smoke": (1840 + 899 / 1.8, 440 + 60 / 1.8)}
    # Knick am vorderen Eckpfosten: Nur die rechte Hausseite läuft im Bild zu steil nach hinten
    save("site_hut", plant(hut.shear((1850, 62), (2245, 0), (2541, 82)), 64, floor=[[(1945, 985), (2245, 985), (2245, 1000), (1945, 1000)]]))


def build_stores():
    """Offenes Lager. Der Trägerstapel davor kommt als räumlicher Körper aus props.js."""
    g = grid(1480, 770, 1.8)
    rack = cut("construction_big", g((18, 180), (160, 112), (168, 94), (184, 98), (184, 108), (218, 104), (240, 104), (385, 36), (674, 36), (658, 78), (648, 372)) + [(1840, 966), (1645, 1080), (1645, 1096), (1632, 1098)]
                                   + g((242, 604), (176, 594), (156, 632), (74, 612), (74, 560), (50, 526), (40, 206)))
    # Knick am Eckpfosten, danach liegen beide Seiten fast waagrecht auf dem Boden
    rack = rack.shear((1495, 34), (1642, 0), (1845, 88)).expand(bottom=20)
    back = Image.new("RGBA", rack.im.size)
    ImageDraw.Draw(back).polygon([(x - rack.x, y - rack.y) for x, y in ((1650, 1060), (1834, 1030), (1834, 1074), (1650, 1078))], fill=(66, 51, 36, 255))
    post = rack.im.crop((1822 - rack.x, 930 - rack.y, 1840 - rack.x, 1030 - rack.y))
    paste(back, post, 1822 - rack.x, 990 - rack.y)
    back.alpha_composite(rack.im)
    rack.im = back
    heap(rack, 1784, 1090, 128, True)
    heap(rack, 1700, 1096, 136)
    save("site_stores", plant(rack, 83, floor=[[(1520, 1075), (1642, 1075), (1642, 1100), (1520, 1100)]]))
    # Einzelne Kleinteile für die räumlichen Körper
    drum = cut("construction_big", [(2203, 1095), (2212, 1086), (2230, 1080), (2250, 1082), (2262, 1090), (2265, 1100), (2264, 1168), (2256, 1176), (2236, 1183), (2214, 1180), (2203, 1170)])
    lantern = cut("construction_mid", [(1124, 396), (1121, 372), (1126, 330), (1124, 300), (1138, 274), (1160, 264), (1183, 278), (1195, 308), (1192, 336), (1198, 372), (1196, 396), (1160, 402)])
    save_part("barrel", drum.im, 2)
    save_part("lantern", lantern.im)
    build_lamp()


def build_lamp():
    """Laternenpfahl. Er steht nah an der Strecke, deshalb vergrößert und mit der fein gezeichneten Laterne aus dem mittleren Bild."""
    k = 4
    post = cut("construction_big", [(323, 592), (346, 592), (374, 606), (374, 617), (363, 617), (357, 624), (346, 634), (344, 700), (344, 782), (323, 782)]).im
    post = post.resize((post.width * k, post.height * k), Image.LANCZOS).filter(ImageFilter.UnsharpMask(3, 160, 2))
    g = grid(680, 140, 1.9)
    lantern = scaled(cut("construction_mid", g((912, 255), (885, 275), (868, 305), (862, 350), (855, 362), (848, 480), (862, 505), (858, 535), (880, 548), (945, 548), (968, 535), (962, 505),
                                               (978, 485), (968, 365), (955, 300), (940, 275))).im, 118)
    out = Piece(Image.new("RGBA", (post.width + 130, post.height + 60)), 0, 0)
    out.over(post, 60, 0)
    x, y = 60 + 38 * k + 1, 21 * k
    out.over(lantern, x - lantern.width / 2, y)
    heap(out, 60 + 12 * k, post.height + 34, 190)
    out.marks = {"lamp": (x, y + lantern.height * 0.62)}
    save("site_lamp", plant(out, 217, mud=0, contact=0.3))


# --- Mittleres und kleines Bild ---------------------------------------------------------------------
def build_near():
    warn = cut("construction_mid", [(699, 185), (754, 178), (754, 160), (786, 157), (786, 172), (846, 170), (853, 285), (794, 298), (796, 342), (1036, 300), (1036, 296), (1072, 293), (1076, 300),
                                    (1112, 302), (1112, 358), (998, 380), (998, 632), (936, 625), (936, 642), (868, 642), (868, 612), (806, 598),
                                    (704, 600), (712, 560), (706, 528), (740, 420), (708, 420), (707, 360), (752, 350), (762, 338), (764, 298), (706, 306)])
    warn = warn.expand(right=200, bottom=60)
    # Der rechte Bock steckt im Bild hinter dem Holzstapel: Der linke springt ein
    legs = cut("construction_mid", [(700, 604), (704, 520), (764, 418), (800, 412), (842, 604)]).im
    warn.under(legs, 1062 - 82, 345)
    heap(warn, 1040, 690, 530)
    heap(warn, 800, 672, 240, True)
    save("site_warn", plant(warn, 183, mud=0.6, contact=0.3), 480 / 550)

    w = grid(2020, 360, 1.9)
    barrow = cut("construction_mid", w((60, 474), (60, 454), (95, 437), (415, 350), (510, 356), (566, 168), (580, 150), (576, 60), (598, 44), (676, 64), (650, 124), (606, 162), (548, 356), (585, 310), (610, 290),
                                       (680, 262), (688, 285), (625, 320), (580, 376), (702, 408), (708, 434), (660, 536), (790, 395), (850, 355), (922, 326), (930, 352), (860, 388), (800, 408), (630, 602),
                                       (628, 780), (608, 814), (420, 866), (320, 890), (200, 904), (150, 888), (108, 842), (96, 826), (46, 790), (46, 762), (78, 734), (102, 730), (120, 686), (164, 640), (172, 590), (166, 548), (98, 482)))
    # Der gemalte Boden zwischen Rad und Stützen: Nur seine Schraffur bleibt, als Schatten auf dem Lehm
    ink_only(barrow, w((302, 706), (330, 700), (388, 690), (402, 756), (440, 752), (456, 700), (470, 700), (560, 798), (600, 816), (320, 895), (262, 890), (318, 800)))
    ink_only(barrow, w((498, 672), (560, 640), (604, 664), (602, 786), (566, 780)))
    ink_only(barrow, w((166, 816), (226, 802), (224, 862), (196, 864)))
    save("site_barrow", plant(barrow, 330, span=(2072, 2352), mud=0.5, contact=0.4), 460 / 577)

    b = grid(1180, 820, 1.1)
    bench = cut("construction_mid", b((0, 370), (75, 366), (130, 336), (200, 326), (260, 276), (330, 240), (425, 202), (520, 222), (590, 240), (584, 195), (530, 200), (530, 152), (640, 142), (664, 66), (666, 28), (735, 16),
                                      (800, 18), (960, 44), (1040, 66), (1150, 93), (1196, 102), (1256, 84), (1272, 92), (1262, 108), (1340, 122), (1344, 160), (1402, 194), (1510, 280), (1500, 332), (1420, 342), (1388, 376),
                                      (1330, 384), (1322, 520), (1290, 545), (1192, 545), (1192, 575), (1040, 600), (965, 588), (965, 545), (900, 555), (840, 632), (650, 636), (540, 582), (450, 605), (380, 630), (80, 592), (0, 520)))
    save("site_bench", plant(bench, 325), 460 / 569)
    save("site_gravel", plant(GRAVEL, 170, contact=0.25))


def build_exit():
    """Ortsende-Schild: Das ausgefranste Rohrende verschwindet in einem Kieshaufen."""
    im = source("stuttgart_21")
    sign = Piece(im.copy(), 0, 0)
    heap(sign, 850, 2170, 620)
    heap(sign, 1010, 2190, 420, True)
    save("site_exit", plant(sign, 560, mud=0, contact=0.3), 760 / 1960)


if __name__ == "__main__":
    GRAVEL = gravel()
    build_gate()
    build_ram()
    build_tower()
    build_shed()
    build_crane()
    build_hut()
    build_stores()
    build_near()
    build_exit()
    write_data()
