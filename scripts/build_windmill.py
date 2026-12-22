"""Bereitet das Windrad für das Spiel auf: Turm, ein Flügel und die Nabe (assets/web/scenery/).

Der Rotor der Vorlage ist schräg von der Seite gemalt. Als ganzes Bild gedreht würde er eiern, weil die Flügel
verschieden lang sind und der Flansch hinter der Nabe mitwandert. Deshalb zeichnet das Spiel einen Flügel dreimal
und setzt die stehende Nabe davor.

Vorlagen (nicht im Repository, siehe .gitignore): windmill_tower.png und windmill_rotor.png in assets/sprites/background/
Aufruf: python3 scripts/build_windmill.py   (benötigt Pillow)
"""
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "sprites" / "background"
OUT = ROOT / "assets" / "web" / "scenery"
TOWER_SCALE = 0.6
ROTOR_SCALE = 1.475  # So viel größer ist der Rotor gemalt als der Turm
INK = (30, 24, 18, 255)

HUB_ON_TOWER = (796, 784)
HUB = (992, 1137)  # Drehpunkt in der Rotorvorlage
TIP = (1168, 128)
NOSE = (99, 90)  # Halbachsen der Nabe
BLADE = [(1155, 118), (1182, 118), (1180, 150), (1167, 260), (1132, 520), (1102, 740), (1077, 900), (1060, 980), (1048, 1030), (1054, 1046), (1054, 1070),
         (958, 1056), (960, 1036), (970, 1026), (972, 940), (958, 860), (958, 810), (998, 660), (1058, 430), (1128, 170)]


def load(name):
    im = Image.open(SRC / f"{name}.png").convert("RGBA")
    im.putalpha(im.getchannel("A").point(lambda a: 0 if a < 16 else a))
    return im


def only(im, draw_mask):
    m = Image.new("L", im.size, 0)
    draw_mask(ImageDraw.Draw(m))
    out = im.copy()
    out.putalpha(ImageChops.multiply(im.getchannel("A"), m.filter(ImageFilter.GaussianBlur(0.8))))
    return out


def save(name, im, scale):
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=88, method=6, alpha_quality=92)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    tower = load("windmill_tower")
    x0, y0, x1, y1 = tower.getbbox()
    tall = y1 - y0
    save("windmill_tower", tower.crop((x0, y0, x1, y1)), TOWER_SCALE)

    rotor = load("windmill_rotor")
    blade = only(rotor, lambda d: d.polygon(BLADE, fill=255))
    blade = blade.rotate(math.degrees(math.atan2(TIP[0] - HUB[0], HUB[1] - TIP[1])), Image.BICUBIC, center=HUB)
    half, root = 84, 74
    top = blade.getbbox()[1]
    save("windmill_blade", blade.crop((HUB[0] - half, top, HUB[0] + half, HUB[1] - root)), TOWER_SCALE / ROTOR_SCALE)

    box = (HUB[0] - NOSE[0] - 4, HUB[1] - NOSE[1] - 4, HUB[0] + NOSE[0] + 4, HUB[1] + NOSE[1] + 4)
    nose = only(rotor, lambda d: d.ellipse((HUB[0] - NOSE[0], HUB[1] - NOSE[1], HUB[0] + NOSE[0], HUB[1] + NOSE[1]), fill=255)).crop(box)
    # Unten rechts verdeckt ein Flügelansatz die Nabe: dort hilft die gespiegelte linke Hälfte aus
    w, h = nose.size
    low = h // 2 - 4
    nose.paste(nose.crop((0, low, w // 2, h)).transpose(Image.FLIP_LEFT_RIGHT), (w - w // 2, low))
    ImageDraw.Draw(nose).arc((4, 4, w - 5, h - 5), 0, 360, fill=INK, width=6)
    save("windmill_nose", nose, TOWER_SCALE / ROTOR_SCALE)

    k = ROTOR_SCALE * tall
    print("Für SPECS.windTurbine in world.js:")
    print(f"  hub: [{(HUB_ON_TOWER[0] - x0) / (x1 - x0):.4f}, {(HUB_ON_TOWER[1] - y0) / tall:.4f}], tip: {(HUB[1] - top) / k:.4f}, "
          f"root: {root / k:.4f}, width: {2 * half / k:.4f}, nose: [{w / k:.4f}, {h / k:.4f}]")
