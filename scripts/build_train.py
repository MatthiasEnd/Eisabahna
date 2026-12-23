"""Bereitet den Zug vor dem letzten Waggon auf (assets/web/train/): Seitenwand und Dach der Waggons, dazu die Dampflok.

Beide Vorlagen sind genau von der Seite gezeichnet. renderer.js stellt sie als räumliche Flächen auf, deshalb werden sie
zerlegt: Das Waggondach steigt zur Mitte hin an, und Kessel, Schornstein und Dome der Lok stehen weiter innen als ihre
Wasserkästen. Die Rückseite der Lok ist aus Teilen der Seitenansicht und dem Fahrgestell des Waggons zusammengesetzt.
Wer Maße in Metern ändert, muss sie in renderer.js nachziehen.

Vorlagen (nicht im Repository, siehe .gitignore) in assets/sprites/: railway_side.png, railway_locomotive.png, railway.png
Aufruf: python3 scripts/build_train.py   (benötigt Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "sprites"
OUT = ROOT / "assets" / "web" / "train"


def seen(name, longest=1400):
    """Ausschnitt einer Vorlage. Punkte wurden in 1400 px großen Fassungen abgelesen."""
    im = Image.open(SRC / f"{name}.png").convert("RGBA")
    k = max(im.size) / longest
    return lambda x0, y0, x1, y1: im.crop((round(x0 * k), round(y0 * k), round(x1 * k), round(y1 * k)))


def fit(im, width, height=None):
    height = height or round(im.height * width / im.width)
    return im.convert("RGBa").resize((round(width), round(height)), Image.LANCZOS).convert("RGBA")


def save(name, im):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=84, method=6, alpha_quality=90)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


def wagon():
    side = seen("railway_side")
    save("wagon_side", fit(side(124, 134, 1276, 567), 880))
    # Das Dach sieht man nur stark verkürzt: ein schmales Bild flimmert dabei nicht
    save("wagon_roof", fit(side(124, 47, 1276, 136), 400, 68))


def loco():
    """Bild von links (Schornstein) nach rechts (Kohlenkasten), Trittbrett bei 398, Räder unten bei 569."""
    side = seen("railway_locomotive")
    whole = side(128, 36, 1304, 569)
    k = whole.width / 1176
    inner = [(0, 0), (759, 0), (759, 217), (369, 217), (369, 362), (0, 362)]
    mask = Image.new("L", whole.size, 0)
    ImageDraw.Draw(mask).polygon([(x * k, y * k) for x, y in inner], fill=255)
    nothing = Image.new("RGBA", whole.size)
    save("loco_boiler", fit(Image.composite(whole, nothing, mask).crop((0, 0, round(759 * k), round(364 * k))), 420))
    save("loco_side", fit(Image.composite(nothing, whole, mask), 640))


def loco_back():
    """Rückwand: Führerhaus mit zwei Fenstern, davor der Kohlenkasten. Fahrgestell, Puffer und Dachbogen vom Waggon."""
    side = seen("railway_locomotive")
    car = seen("railway", 560)
    out = car(80, 20, 480, 520).copy()  # 1 Punkt der Vorlage: 1/153 m
    k = out.width / 400
    at = lambda x, y: (round((x - 80) * k), round((y - 20) * k))

    def put(im, x0, y0, x1, y1, dark=1.0):
        a, b = at(x0, y0), at(x1, y1)
        im = ImageEnhance.Brightness(fit(im, b[0] - a[0], b[1] - a[1])).enhance(dark)
        out.alpha_composite(im, a)

    put(side(640, 256, 900, 392), 121, 128, 439, 262, 0.82)
    for x in (160, 340):
        put(side(937, 140, 1010, 244), x, 142, x + 60, 226)
    for i in range(3):
        put(side(1214, 184, 1284, 206), 128 + i * 101, 226, 230 + i * 101, 262)
    put(side(640, 256, 900, 396), 121, 252, 439, 392)
    ImageDraw.Draw(out).rectangle([*at(121, 250), *at(439, 392)], outline=(28, 24, 18, 255), width=round(2 * k))
    save("loco_back", fit(out, 256))


if __name__ == "__main__":
    wagon()
    loco()
    loco_back()
