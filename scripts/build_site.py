"""Zerlegt die Baustellenbilder in Einzelteile für die Großbaustelle „Stuttgart 21“ (assets/web/site/).

Als ein großes Bild stünde die Baustelle wie eine Tapete hinter der Strecke. Deshalb wird jedes Gerät einzeln
freigestellt und bekommt in site.js seinen eigenen Platz in der Tiefe. Bewegte Teile (Kranlast, Rammbär,
Fahnen) werden eigene Bilder, und die Lücken dahinter werden aus der Umgebung ergänzt.

Vorlagen (nicht im Repository, siehe .gitignore): assets/sprites/background/construction_small.png,
construction_mid.png, construction_big.png und stuttgart_21.png

Aufruf: python3 scripts/build_site.py   (benötigt Pillow und NumPy)
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "sprites" / "background"
OUT = ROOT / "assets" / "web" / "site"
AA = 4  # Kantenglättung der Schnittlinien

SOURCES = {}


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
    def __init__(self, im, x, y):
        self.im, self.x, self.y = im, x, y

    def expand(self, left=0, top=0, right=0, bottom=0):
        big = Image.new("RGBA", (self.im.width + left + right, self.im.height + top + bottom))
        big.paste(self.im, (left, top))
        return Piece(big, self.x - left, self.y - top)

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


def paste(canvas, im, x, y):
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(canvas.width, x + im.width), min(canvas.height, y + im.height)
    if x1 > x0 and y1 > y0:
        canvas.alpha_composite(im.crop((x0 - x, y0 - y, x1 - x, y1 - y)), (x0, y0))


def scaled(im, width, flip=False):
    im = im.resize((round(width), round(im.height / im.width * width)), Image.LANCZOS)
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


def save(name, piece, height=None, quality=86, marks=None):
    """Beschneidet auf den sichtbaren Inhalt und meldet Maße und Ankerpunkte für site.js."""
    im = piece.im
    box = im.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
    im = im.crop(box)
    k = 1.0
    if height and height < im.height:
        k = height / im.height
        im = im.resize((round(im.width * k), height), Image.LANCZOS)
    # Farbe unter durchsichtigen Pixeln glätten spart Platz und verhindert helle Säume
    arr = np.array(im)
    arr[arr[..., 3] == 0] = 0
    im = Image.fromarray(arr, "RGBA")
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=92)
    note = ""
    for key, (mx, my) in (marks or {}).items():
        note += f"  {key}: [{(mx - piece.x - box[0]) * k / im.width:.4f}, {(my - piece.y - box[1]) * k / im.height:.4f}]"
    print(f"{path.relative_to(ROOT)}  {im.size[0]}x{im.size[1]}  {path.stat().st_size // 1024} KB{note}")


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
    for name, shape, pole in (("site_flag_l", left_flag, (779, 612)), ("site_flag_r", right_flag, (1252, 673))):
        save(name, cut("construction_big", shape), quality=88)
    lamps = {"lampL": (774, 785), "lampR": (1233, 852)}
    save("site_gate", gate, marks={**lamps, "flagL": (711, 612), "flagLend": (780, 691), "flagR": (1251, 672), "flagRend": (1329, 756)})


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
    save("site_ram", Piece(clear, rig.x, rig.y), marks={"bear": (bear.x + 2, bear.y + 2), "bearEnd": (bear.x + bear.im.width - 2, bear.y + bear.im.height - 2), "smoke": (438, 650)})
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
    save("site_tower", tower, marks={"smoke": (1049, 206)})


def build_shed():
    g = grid(1240, 510, 2.6)
    shed = cut("construction_big", g((60, 56), (790, 90), (1008, 143), (1004, 168), (986, 176), (986, 288), (1118, 298), (1114, 452), (1050, 474), (960, 522), (790, 528),
                                     (520, 500), (516, 562), (320, 634), (234, 624), (236, 528), (172, 506), (152, 470), (122, 440), (92, 420), (92, 108), (84, 80)))
    shed = shed.expand(left=60, bottom=26)
    heap(shed, 1300, 768, 170)
    save("site_shed", shed)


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
    save("site_crane", crane, marks={"pivot": (1431, 112), "smoke": (1921, 402)})
    save("site_crane_load", load, marks={"pivot": (1431, 112)})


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
    save("site_hut", hut, marks={"smoke": (1840 + 899 / 1.8, 440 + 60 / 1.8)})


def build_stores():
    g = grid(1480, 770, 1.8)
    stores = cut("construction_big", g((18, 180), (160, 112), (168, 94), (184, 98), (184, 108), (218, 104), (240, 104), (385, 36), (674, 36), (658, 78), (652, 372), (770, 296), (1002, 344),
                                       (1038, 430), (1026, 520), (960, 540), (770, 690), (770, 704), (632, 768), (242, 664), (242, 604), (176, 594), (156, 632), (74, 612), (74, 560), (50, 526), (40, 206)))
    save("site_stores", stores)
    s = grid(1240, 510, 2.6)
    save("site_girders", cut("construction_big", s((202, 806), (208, 742), (252, 690), (508, 582), (540, 570), (600, 575), (760, 534), (808, 548), (908, 568), (930, 660), (940, 690), (930, 718),
                                                   (770, 800), (762, 832), (738, 838), (690, 800), (665, 830), (560, 812), (410, 850))))
    d = lambda *pts: [(100 + x, 540 + y) for x, y in pts]
    timber = cut("construction_big", d((77, 432), (77, 404), (112, 388), (116, 344), (142, 330), (142, 269), (240, 256), (302, 267), (303, 290), (345, 280), (471, 291), (471, 374),
                                                  (400, 403), (322, 427), (306, 455), (314, 474), (292, 506), (255, 507), (235, 482), (215, 497), (103, 462))).expand(right=20, bottom=14)
    heap(timber, 505, 1050, 215)
    save("site_timber", timber)
    e = grid(1540, 1150, 1.6)
    save("site_boxes", cut("construction_big", e((16, 199), (46, 206), (46, 176), (52, 176), (47, 122), (62, 116), (110, 92), (140, 63), (155, 60), (165, 22), (202, 22), (216, 70), (250, 90), (272, 54), (345, 64),
                                                 (346, 88), (406, 92), (446, 114), (447, 262), (418, 278), (420, 412), (396, 412), (362, 466), (338, 466), (346, 345), (200, 398), (120, 392), (104, 372), (80, 330), (48, 424),
                                                 (14, 424), (40, 254), (16, 246))))
    for name, shape in (
        ("site_barrier_a", e((483, 214), (510, 204), (511, 189), (533, 188), (537, 206), (857, 145), (863, 188), (838, 201), (874, 366), (850, 373), (772, 326), (770, 318), (798, 216), (546, 256), (580, 436), (555, 441), (476, 386), (508, 264), (485, 270))),
        ("site_barrier_b", e((902, 124), (925, 114), (927, 94), (951, 96), (954, 108), (1216, 26), (1220, 72), (1200, 80), (1240, 231), (1215, 237), (1128, 198), (1164, 86), (960, 166), (1000, 326), (975, 334), (886, 290), (924, 172), (904, 174))),
    ):
        save(name, cut("construction_big", shape))
    drums = cut("construction_big", [(2202, 1082), (2230, 1078), (2250, 1060), (2250, 1009), (2286, 994), (2440, 1018), (2440, 1090), (2422, 1108), (2424, 1140), (2460, 1150), (2460, 1190),
                                                (2372, 1226), (2308, 1222), (2310, 1160), (2268, 1167), (2262, 1172), (2236, 1184), (2203, 1184)])
    heap(drums, 2290, 1204, 120)
    save("site_drums", drums)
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
    save("site_lamp", out, marks={"lamp": (x, y + lantern.height * 0.62)})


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
    save("site_warn", warn, 480)

    g = grid(940, 220, 1.35)
    stack = [(1000, 470), (1032, 458), (1033, 425), (1062, 418), (1100, 408), (1126, 398), (1122, 300), (1140, 276), (1160, 266), (1182, 280), (1194, 330), (1196, 378)]
    stack += g((354, 212), (352, 90), (400, 72), (440, 72), (720, 34), (755, 34), (800, 44), (802, 100), (780, 110), (792, 190), (868, 208), (900, 100), (864, 100), (864, 42), (910, 28), (946, 32),
               (1205, 60), (1216, 18), (1242, 20), (1240, 62), (1280, 58), (1318, 62), (1370, 80), (1368, 144), (1346, 152), (1366, 336), (1340, 390), (1270, 405), (1120, 470), (1020, 480), (1015, 506), (950, 505),
               (905, 520), (858, 556), (770, 585), (685, 605), (620, 628), (590, 628), (530, 645), (490, 640), (440, 628), (350, 612), (260, 590), (180, 562), (82, 518))
    save("site_stack", cut("construction_mid", stack), 520)

    w = grid(2020, 360, 1.9)
    barrow = cut("construction_mid", w((62, 458), (150, 432), (415, 350), (508, 364), (516, 334), (566, 168), (572, 60), (596, 44), (676, 64), (650, 120), (612, 150), (560, 320), (620, 285), (672, 262), (686, 282),
                                       (590, 368), (706, 416), (706, 440), (690, 500), (830, 366), (912, 322), (936, 330), (936, 362), (850, 400), (712, 555), (780, 548), (860, 590), (1040, 722), (1040, 1030), (980, 1100), (780, 1125), (715, 1088),
                                       (612, 1052), (540, 1030), (400, 1018), (300, 960), (110, 888), (100, 830), (46, 790), (46, 760), (100, 720), (130, 655), (166, 640), (168, 556), (125, 525), (62, 478)))
    save("site_barrow", barrow, 460)

    b = grid(1180, 820, 1.1)
    bench = cut("construction_mid", b((0, 370), (75, 366), (130, 336), (200, 326), (260, 276), (330, 240), (425, 202), (520, 222), (590, 240), (584, 195), (530, 200), (530, 152), (640, 142), (664, 66), (666, 28), (735, 16),
                                      (800, 18), (960, 44), (1040, 66), (1150, 93), (1196, 102), (1256, 84), (1272, 92), (1262, 108), (1340, 122), (1344, 160), (1402, 194), (1510, 280), (1500, 332), (1420, 342), (1388, 376),
                                      (1330, 384), (1322, 520), (1290, 545), (1192, 545), (1192, 575), (1040, 600), (965, 588), (965, 545), (900, 555), (840, 632), (650, 636), (540, 582), (450, 605), (380, 630), (80, 592), (0, 520)))
    save("site_bench", bench, 460)
    save("site_gravel", GRAVEL)

    im = source("construction_small")
    save("site_tools", Piece(im.copy(), 0, 0), 620, marks={"lamp": (1380, 868)})


def build_exit():
    """Ortsende-Schild: Das ausgefranste Rohrende verschwindet in einem Kieshaufen."""
    im = source("stuttgart_21")
    sign = Piece(im.copy(), 0, 0)
    heap(sign, 850, 2170, 620)
    heap(sign, 1010, 2190, 420, True)
    save("site_exit", sign, 760)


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
