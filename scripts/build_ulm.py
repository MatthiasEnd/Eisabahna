"""Bereitet Ulm auf: Münster, Münsterplatz, Bahnhof, Altstadt und das Stellwerk „UHF“ (assets/web/ulm_church.webp, assets/web/ulm/).

Das Münster ist auf Augenhöhe gezeichnet, seine Unterkante liegt also fast waagrecht. plant() aus build_site.py legt ihm
einen schmalen Schatten an die Mauern. Das Pflaster zeichnet ink.py. Bahnhof und Altstadt sind genau von vorne gezeichnet
und werden nur zerlegt, das Stellwerk ist schräg gesehen, seine Wände werden einzeln gerade gerechnet.
station.js stellt daraus räumliche Körper auf. Wer Maße in Metern ändert, muss sie dort nachziehen.

Vorlagen (nicht im Repository, siehe .gitignore) in assets/sprites/background/: ulm_minster.png, ulm_station_old.png,
ulm_station_old_2.png, ulm_old_town.png, ulm_uhf.png
Aufruf: python3 scripts/build_ulm.py   (benötigt Pillow und NumPy)
"""
from PIL import Image, ImageDraw

from build_durlesbach import SRC, Face, opaque
from build_meckenbeuren import clip, crisp, tiled
from build_site import ROOT, Piece, plant, source
from ink import Sheet

TALL = 50  # Höhe des Münsters im Spiel in Metern


def store(name, im, quality=86):
    path = ROOT / "assets" / "web" / f"{name}.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=92)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


def save(name, im):
    store(f"ulm/{name}", im)


def minster():
    im = source("ulm_minster")
    box = im.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
    ppm = (box[3] - box[1]) / TALL
    piece = plant(Piece(im.crop(box), 0, 0), ppm, mud=0, contact=0.9, rise=1.5)
    seen = piece.im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    out = piece.im.crop(seen)
    foot = (piece.y + seen[3] - piece.ground) / out.height
    metres = out.height / ppm
    out = out.convert("RGBa").resize((round(out.width * 0.52), round(out.height * 0.52)), Image.LANCZOS).convert("RGBA")
    store("ulm_church", out)
    print(f"  src [0, 0, {out.width}, {out.height}], h {metres:.2f}, foot {foot:.4f}")


def square():
    """Pflaster in Reihen, 10 x 10 m. Der linke Bildrand liegt am Gleis."""
    s = Sheet(10, 10, 58, 31)
    s.box(0, 0, 10, 10, (150, 140, 120))
    rows = 20
    for r in range(rows):
        y, high = r * 10 / rows, 10 / rows
        x = -0.35 * (r % 2)
        while x < 10:
            w = 0.6 + 0.25 * s.rnd.random()
            a, b = max(0, x), min(10, x + w)
            if b - a > 0.05:
                tone = 0.9 + 0.18 * s.rnd.random()
                s.box(a, y, b - a, high, [c * tone for c in (186, 174, 150)], cell=0.4)
                s.frame(a, y, b - a, high, 0.9, alpha=150)
            x += w
    store("station/square_top", s.done().convert("RGB"), 80)


# --- Bahnhof ----------------------------------------------------------------------------------------
# Beide Ansichten sind genau von vorne gezeichnet. Punkte wurden in 1500 px breiten bzw. hohen Fassungen abgelesen.
def seen(name, longest=1500):
    im = Image.open(SRC / f"{name}.png").convert("RGBA")
    k = max(im.size) / longest
    return lambda x0, y0, x1, y1: im.crop((round(x0 * k), round(y0 * k), round(x1 * k), round(y1 * k)))


def station():
    long = seen("ulm_station_old")
    end = seen("ulm_station_old_2")
    # Gleisseite: Ecke, Flügel, Mittelbau, Flügel, Ecke. Traufe bei 416, Mittelbau bei 332, Boden bei 677
    save("wing_near", crisp(opaque(long(60, 414, 597, 677))))
    save("wing_far", crisp(opaque(long(903, 414, 1443, 677))))
    save("middle", crisp(opaque(long(597, 331, 903, 677))))
    save("roof_wing", crisp(opaque(long(264, 360, 594, 417))))
    save("roof_middle", crisp(long(588, 244, 912, 332)))
    wall_end = end(125, 248, 1001, 1391)
    save("gable", crisp(wall_end.resize((wall_end.width * 6 // 10, wall_end.height * 6 // 10), Image.LANCZOS)))
    save("flank", crisp(tiled(opaque(end(424, 700, 492, 868)), 470, 575)))
    save("roof_hip", crisp(clip(tiled(opaque(long(345, 376, 412, 404)), 560, 200), [(0, 1), (0.36, 0), (0.64, 0), (1, 1)])))
    save("chimney", crisp(long(459, 331, 477, 380)))
    save("chimney_tall", crisp(long(878, 274, 897, 321)))


def old_town():
    """Häuserzeile am Münsterplatz, auch sie genau von vorne gezeichnet."""
    row = seen("ulm_old_town")(40, 156, 1460, 706)
    row = row.convert("RGBa").resize((round(row.width * 0.62), round(row.height * 0.62)), Image.LANCZOS).convert("RGBA")
    save("old_town", crisp(row))


# --- Stellwerk „UHF“ ----------------------------------------------------------------------------------
class Tower(Face):
    source = SRC / "ulm_uhf.png"


def wall(corners, w, h):
    """Rechnet eine schräg gesehene Wand gerade. corners: links oben, rechts oben, rechts unten, links unten."""
    k = 2304 / 1500
    face = Tower([(0, h), (w, h), (w, 0), (0, 0)], [(x * k, y * k) for x, y in corners])
    return face.flat(0, w, 0, h, ppm=48)


def signal_box():
    save("uhf_front", crisp(opaque(wall([(278, 588), (804, 549), (804, 1007), (278, 971)], 10, 6.0))))
    save("uhf_side", crisp(opaque(wall([(805, 549), (1092, 579), (1092, 965), (805, 1007)], 7.6, 6.0))))
    save("uhf_cab_front", crisp(wall([(135, 257), (828, 116), (828, 539), (135, 596)], 12.6, 5.4)))
    save("uhf_cab_side", crisp(opaque(wall([(828, 120), (1166, 246), (1166, 582), (828, 539)], 9.4, 5.4))))
    stairs = opaque(wall([(1196, 244), (1272, 304), (1272, 949), (1196, 969)], 3.6, 11.6))
    # Die Uhr hängt vor der Wand: Ziegel darüber, sie selbst kommt als eigenes Bild
    stairs.paste(stairs.crop((95, 310, 173, 420)), (95, 70))
    save("uhf_stairs_side", crisp(stairs))
    k = 2304 / 1500
    dial = Image.open(SRC / "ulm_uhf.png").convert("RGBA").crop(tuple(round(v * k) for v in (1257, 394, 1281, 474))).resize((240, 240), Image.LANCZOS)
    round_shape = Image.new("L", (960, 960), 0)
    ImageDraw.Draw(round_shape).ellipse((8, 8, 952, 952), fill=255)
    dial = opaque(dial).convert("RGBA")
    dial.putalpha(round_shape.resize(dial.size, Image.LANCZOS))
    save("uhf_clock", dial.resize((120, 120), Image.LANCZOS))
    bricks = opaque(wall([(1100, 605), (1192, 596), (1192, 940), (1100, 936)], 2.4, 5.2))
    save("uhf_stairs_front", crisp(tiled(bricks, bricks.width, round(11.6 * 48))))
    # Dachrand und dunkle Untersicht des Kanzelgeschosses
    save("uhf_under", crisp(tiled(opaque(wall([(330, 470), (440, 456), (440, 560), (330, 570)], 2, 2)), 300, 300).point(lambda v: v * 0.6)))


if __name__ == "__main__":
    minster()
    square()
    station()
    old_town()
    signal_box()
