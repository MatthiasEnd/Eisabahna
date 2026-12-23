"""Bereitet die Donau hinter Ulm auf: Brücke, Ulmer Schachtel, Metzgerturm und Ufer (assets/web/donau/).

Wasser und Bohlen werden zu nahtlosen Kacheln in Graustufen, die Farbe mischt der Boden-Shader (ground.js). Fachwerk und
Turm sind genau von vorne gezeichnet und werden nur zugeschnitten, donau.js baut daraus die Brücke. Was schwimmt, bekommt
seine Spiegelung gleich mit ins Bild. Maße in Metern und die Lage der Wasserlinie stehen in donau.js.

Vorlagen (nicht im Repository, siehe .gitignore) in assets/sprites/background/: donau_wasser.jpeg, donau_bohlen.jpeg,
donau_traeger.png, donau_turm.png, donau_schachtel.png, ulm_metzgerturm.png und ulm_ufer.png
Aufruf: python3 scripts/build_donau.py   (benötigt Pillow), danach build_small.py und embed_assets.py
"""
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "sprites" / "background"
OUT = ROOT / "assets" / "web" / "donau"
TILE = 512
MIRROR = 0.5  # Höhe der Spiegelung als Anteil des Bildes über der Wasserlinie


def store(name, im, quality=86):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=92)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


def scaled(im, width=None, height=None):
    """Verkleinert mit richtig gewichteten Rändern, sonst bekämen freigestellte Kanten einen Saum."""
    k = width / im.width if width else height / im.height
    size = (round(im.width * k), round(im.height * k))
    return im.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


# --- Kacheln für den Boden --------------------------------------------------------------------------
def ramp(size, across):
    """Verlauf von 255 nach 0, von links nach rechts oder von oben nach unten."""
    line = Image.new("L", (size[0], 1) if across else (1, size[1]))
    n = line.width * line.height
    line.putdata([round(255 * (0.5 + 0.5 * math.cos(math.pi * (i + 0.5) / n))) for i in range(n)])
    return line.resize(size)


def seamless(im, lap, across):
    """Blendet den Rand hinter der Kachel über ihren Anfang, danach passen Anfang und Ende zusammen."""
    w, h = im.size
    if across:
        out = im.crop((0, 0, w - lap, h))
        head, tail = im.crop((0, 0, lap, h)), im.crop((w - lap, 0, w, h))
    else:
        out = im.crop((0, 0, w, h - lap))
        head, tail = im.crop((0, 0, w, lap)), im.crop((0, h - lap, w, h))
    out.paste(Image.composite(tail, head, ramp(head.size, across)), (0, 0))
    return out


def even(im, radius):
    """Nimmt großflächige Helligkeitsunterschiede heraus: Sie verrieten sonst die Wiederholung."""
    return ImageChops.subtract(im, im.filter(ImageFilter.GaussianBlur(radius)), 1, 128)


def smeared(im, share):
    """Verwischt eine Kachel in Fahrtrichtung (senkrecht) über den Anteil share ihrer Höhe, für die Bewegungsunschärfe."""
    w, h = im.size
    tall = Image.new("L", (w, h * 3))
    for i in range(3):
        tall.paste(im, (0, h * i))
    return tall.filter(ImageFilter.BoxBlur((0, share * h / 2))).crop((0, h, w, h * 2))


def river():
    water = Image.open(SRC / "donau_wasser.jpeg").convert("L")
    water = seamless(seamless(even(water, 260), 300, True), 300, False)
    water = ImageOps.autocontrast(water, cutoff=0.5).resize((TILE, TILE), Image.LANCZOS)
    # Bohlen: Die Kachel reicht von Fuge zu Fuge, nur in Längsrichtung wird überblendet
    planks = Image.open(SRC / "donau_bohlen.jpeg").convert("L").crop((0, 208, 2048, 1844))
    planks = seamless(planks, 260, True).resize((TILE, TILE), Image.LANCZOS).transpose(Image.ROTATE_90)  # sie liegen in Fahrtrichtung
    # Links scharf, rechts verwischt. Die Längen kommen aus ground.js: BLUR_M, WATER_M und PLANKS_M
    sheet = Image.new("L", (TILE * 2, TILE * 2))
    sheet.paste(water, (0, 0))
    sheet.paste(smeared(water, 0.17 / 4.8), (TILE, 0))
    sheet.paste(planks, (0, TILE))
    sheet.paste(smeared(planks, 0.17 / 1.92), (TILE, TILE))
    store("fluss", sheet.convert("RGB"), 82)


# --- Brücke -----------------------------------------------------------------------------------------
def bridge():
    truss = Image.open(SRC / "donau_traeger.png").convert("RGBA")
    # Drei Felder von Pfostenmitte zu Pfostenmitte, so lassen sie sich endlos aneinanderreihen
    store("traeger", scaled(truss.crop((534, 213, 1971, 1068)), width=978))

    tower = Image.open(SRC / "donau_turm.png").convert("RGBA")
    solid = tower.getchannel("A").point(lambda a: 255 if a > 40 else 0)
    left, top, right, _ = solid.crop((0, 0, tower.width, 2020)).getbbox()
    tower = scaled(tower.crop((left, top, right, 2084)), width=400)
    store("turm", tower)
    side = ImageEnhance.Brightness(ImageOps.mirror(tower).convert("RGB")).enhance(0.8)
    side.putalpha(ImageOps.mirror(tower).getchannel("A"))
    store("turm_seite", side)
    print(f"  Turm: Höhe = {tower.height / tower.width:.3f} x Breite")


# --- Auf dem Wasser ---------------------------------------------------------------------------------
def afloat(im):
    """Hängt unter die Wasserlinie (den unteren Bildrand) eine gewellte Spiegelung und legt einen dunklen Saum an den Rumpf."""
    w, h = im.size
    deep = round(h * MIRROR)
    lap = 1.6 * h / 100
    twin = ImageOps.flip(im).resize((w, deep), Image.LANCZOS)
    tone = Image.blend(twin.convert("RGB"), Image.new("RGB", twin.size, (92, 116, 112)), 0.45)
    wavy = Image.new("RGBA", twin.size)
    for y in range(deep):
        # Unten schwanken die Zeilen stärker, die Wellen werden dort länger
        t = y / deep
        shift = round((0.35 + 1.6 * t) * lap * math.sin(9 * math.sqrt(t + 0.02) * math.pi))
        row = tone.crop((0, y, w, y + 1))
        row.putalpha(twin.getchannel("A").crop((0, y, w, y + 1)).point(lambda a, t=t: round(a * 0.62 * (1 - t) ** 1.3)))
        wavy.paste(row, (shift, y))
    out = Image.new("RGBA", (w, h + deep))
    out.paste(wavy.filter(ImageFilter.GaussianBlur(0.8)), (0, h))
    # Saum: der Schatten des Rumpfs auf dem Wasser
    base = im.getchannel("A").crop((0, h - max(2, h // 60), w, h)).resize((w, 1), Image.BOX)
    rim = max(3, round(h * 0.035))
    dark = Image.new("L", (w, h + deep))
    dark.paste(base.resize((w, rim)).point(lambda a: a * 5 // 10), (0, h - rim // 4))
    shadow = Image.new("RGBA", out.size, (30, 44, 44, 0))
    shadow.putalpha(dark.filter(ImageFilter.GaussianBlur(rim * 0.45)))
    out.alpha_composite(shadow)
    hull = Image.new("RGBA", out.size)
    hull.paste(im, (0, 0))
    out.alpha_composite(hull)
    return out


def boat():
    im = Image.open(SRC / "donau_schachtel.png").convert("RGBA")
    # Der flache Boden liegt bei 905. Etwas darüber geschnitten, taucht die Schachtel ein, und die Ruder reichen ins Wasser
    im = scaled(im.crop((82, 438, 2985, 884)), width=1300)
    out = afloat(im)
    store("schachtel", out)
    print(f"  Schachtel: Wasserlinie bei {im.height / out.height:.4f}, {out.width / out.height:.3f} x so breit wie hoch")


# --- Am Ufer ----------------------------------------------------------------------------------------
def grounded(im, reach, strength=0.55):
    """Schmaler weicher Schatten am Fuß, damit nichts über dem Boden schwebt. reach: Höhe des Fußes in Bildpunkten."""
    w, h = im.size
    out = Image.new("RGBA", (w, h + reach // 2))
    foot = Image.new("L", out.size)
    foot.paste(im.getchannel("A").crop((0, h - reach, w, h)), (0, h - reach + reach // 4))
    shadow = Image.new("RGBA", out.size, (34, 28, 16, 0))
    shadow.putalpha(foot.filter(ImageFilter.GaussianBlur(reach / 5)).point(lambda a: round(a * strength)))
    out.alpha_composite(shadow)
    body = Image.new("RGBA", out.size)
    body.paste(im, (0, 0))
    out.alpha_composite(body)
    return out


def shore():
    im = Image.open(SRC / "ulm_metzgerturm.png").convert("RGBA")
    clear = Image.new("L", im.size, 255)
    pen = ImageDraw.Draw(clear)
    # Die feine Bodenlinie neben dem Turm verschwindet
    pen.rectangle((0, 2140, 581, im.height), fill=0)
    pen.rectangle((1195, 2140, im.width, im.height), fill=0)
    pen.polygon([(0, im.height), (581, 2196), (720, 2215), (955, 2215), (1195, 2196), (im.width, im.height)], fill=0)
    im.putalpha(ImageChops.multiply(im.getchannel("A"), clear))
    box = im.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox()
    store("metzgerturm", grounded(scaled(im.crop(box), height=1100), 22))

    im = Image.open(SRC / "ulm_ufer.png").convert("RGBA")
    swan = scaled(im.crop((136, 562, 1104, 1138)), width=260)
    store("schwan", afloat(swan))
    store("schilf", scaled(im.crop((1167, 244, 1810, 1149)), height=330), 80)
    store("weide", grounded(scaled(im.crop((1884, 123, 2874, 1164)), height=480), 16, 0.7), 80)


if __name__ == "__main__":
    river()
    bridge()
    boat()
    shore()
