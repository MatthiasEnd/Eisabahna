"""
Stuttgarter Hauptbahnhof: entzerrt die Fassaden aus zwei Zeichnungen zu geraden Ansichten (assets/web/hauptbahnhof/).

Beide Vorlagen zeigen den Bau schräg von der Ecke. Jede Fassade wird hier einzeln in die Frontale gerechnet, station.js
setzt sie als räumliche Körper wieder zusammen. So stimmt die Perspektive in jedem Augenblick der Vorbeifahrt.
Die erste Vorlage zeigt Halle und Stirnseiten am besten, die zweite die lange Gleisfront und die Seite des Turms.
Was in den Vorlagen verdeckt ist (Turmfuß, Hallenwand hinter dem Seitenbau), wird aus sichtbarem Mauerwerk ergänzt.

Vorlagen (nicht im Repository, siehe .gitignore): assets/sprites/background/stuttgart_station.png, stuttgart_station_2.png

Aufruf: python3 scripts/build_hauptbahnhof.py   (braucht Pillow und numpy)
Wer Größen in Metern ändert, muss sie in station.js nachziehen.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from ink import Sheet

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "sprites" / "background"
OUT = ROOT / "assets" / "web" / "hauptbahnhof"
PPM = 56  # Pixel pro Meter, reicht für den Moment, in dem eine Fassade am Bildrand verschwindet
STONE = (196, 176, 138)
DARK = (92, 78, 60)

CORNER = Image.open(SRC / "stuttgart_station.png").convert("RGBA")
SIDE = Image.open(SRC / "stuttgart_station_2.png").convert("RGBA")


def rectify(source, corners, width, height, ppm=PPM):
    """Rechnet das Viereck corners (oben links, oben rechts, unten rechts, unten links) auf width × height Meter gerade."""
    w, h = round(width * ppm), round(height * ppm)
    rows, values = [], []
    for (u, v), (x, y) in zip([(0, 0), (w, 0), (w, h), (0, h)], corners):
        rows += [[u, v, 1, 0, 0, 0, -x * u, -x * v], [0, 0, 0, u, v, 1, -y * u, -y * v]]
        values += [x, y]
    flat = np.linalg.solve(np.array(rows, float), np.array(values, float))
    return mirror_gaps(source.transform((w, h), Image.PERSPECTIVE, tuple(flat), Image.BICUBIC))


def mirror_gaps(im):
    """Ragt eine Ecke ein paar Pixel über die Zeichnung hinaus, wird das Mauerwerk vom Rand her gespiegelt."""
    px = np.array(im)
    height, width = px.shape[:2]
    solid = px[..., 3] > 250
    for y in range(height):
        inside = np.flatnonzero(solid[y])
        if len(inside) in (0, width):
            continue
        first, last = inside[0] + 1, inside[-1] - 1
        at = np.arange(width)
        at = np.where(at < first, 2 * first - at, np.where(at > last, 2 * last - at, at))
        px[y] = px[y, np.clip(at, first, last)]
    empty = np.flatnonzero(~solid.any(axis=1))
    if len(empty):  # Bodenlinie der Zeichnung nicht ganz waagrecht
        px[empty] = px[empty[0] - 1]
    px[..., 3] = 255
    return Image.fromarray(px)


def tile(patch, w, h):
    """Füllt eine Fläche mit abwechselnd gespiegeltem Mauerwerk, damit an den Nähten nichts springt."""
    out = Image.new("RGBA", (w, h))
    for i in range(w // patch.width + 1):
        for j in range(h // patch.height + 1):
            piece = patch.transpose(Image.FLIP_LEFT_RIGHT) if i % 2 else patch
            out.paste(piece.transpose(Image.FLIP_TOP_BOTTOM) if j % 2 else piece, (i * patch.width, j * patch.height))
    return out


def part(im, x0, y0, x1, y1):
    """Ausschnitt in Anteilen der Bildgröße."""
    return im.crop((round(x0 * im.width), round(y0 * im.height), round(x1 * im.width), round(y1 * im.height)))


def save(name, im, quality=82):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.filter(ImageFilter.UnsharpMask(1.1, 45, 2)).save(path, "WEBP", quality=quality, method=6)
    print(f"{path.relative_to(ROOT)}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB")


def hall_front():
    """Schalterhalle mit dem großen Bogen. Das gemalte Vordach weicht, station.js setzt dort ein räumliches ein."""
    im = rectify(CORNER, [(498, 501), (890, 163), (890, 1357), (493, 1325)], 11, 14.5)
    y0, y1 = round(0.795 * im.height), round(0.857 * im.height)
    im.paste(im.crop((0, 2 * y0 - y1 - 6, im.width, y0 - 6)), (0, y0))
    save("hall_front", im)


def hall_side():
    """Hallenwand über dem Seitenbau: sichtbar sind nur Gesims und Fensterreihe, der Rest ist ergänztes Mauerwerk."""
    seen = rectify(CORNER, [(891, 162), (1625, 561), (1625, 1319), (889, 1359)], 20, 14.5, 40)
    im = tile(part(seen, 0.005, 0.05, 0.145, 0.24), round(12 * 40), seen.height)
    windows = part(seen, 0.30, 0.0, 0.72, 0.172)
    im.paste(windows, (im.width - windows.width, 0))
    im.paste(part(seen, 0.0, 0.0, 0.30, 0.05).resize((im.width - windows.width, round(0.05 * im.height))), (0, 0))
    save("hall_side", im)


def tower_front():
    """Turm mit Uhr. Unterhalb der dritten Fensterreihe steht in der Vorlage der Seitenbau davor: Das Feld wiederholt sich."""
    im = rectify(CORNER, [(2199, 339), (2432, 263), (2440, 1303), (2201, 1300)], 6.5, 25)
    y0, y1 = round(0.307 * im.height), round(0.4045 * im.height)
    course = im.crop((0, y0, im.width, y1))
    for y in range(y1, im.height, y1 - y0):
        im.paste(course, (0, y))
    save("tower_front", im)


def star():
    """Der drehbare Stern auf dem Turm, aus der leicht schrägen Ansicht gerade gezogen."""
    box = [round(v) for v in (1945 + 426 * 0.8103, 126.5 + 28 * 0.8103, 1945 + 549 * 0.8103, 126.5 + 156 * 0.8103)]
    im = CORNER.crop(box).resize((200, 208), Image.LANCZOS)
    ink = np.array(im)
    ink[..., :3] = (255 * (ink[..., :3] / 255.0) ** 1.5).astype(np.uint8)  # dunkler, sonst geht er vor dem hellen Himmel unter
    save("star", Image.fromarray(ink), 90)


def roof_edge():
    """Mauerkranz und Geländer auf dem Turmdach."""
    s = Sheet(5.3, 0.9, 60, 40)
    s.box(0, 0, 5.3, 0.9, STONE, spots=0.12, shade=(1.02, 0.94))
    s.box(0, 0, 5.3, 0.2, (208, 190, 154))
    s.line([(0, 0.2), (5.3, 0.2)], 1.6)
    s.line([(0, 0.55), (5.3, 0.55)], 0.8, alpha=130)
    s.frame(0, 0, 5.3, 0.9, 2.2)
    save("parapet", s.done())
    s = Sheet(5.5, 0.9, 60, 41)
    for y in (0.05, 0.45):
        s.line([(0, y), (5.5, y)], 3.2, DARK)
    for i in range(8):
        s.line([(0.05 + i * 0.771, 0.05), (0.05 + i * 0.771, 0.9)], 3.2, DARK)
    save("rail", s.done())


def canopy():
    """Vordach über den Eingängen: Stirnbrett und Untersicht."""
    s = Sheet(8, 0.42, 70, 42)
    s.box(0, 0, 8, 0.42, STONE, spots=0.1, shade=(1.08, 0.86))
    s.box(0, 0, 8, 0.1, DARK)
    s.line([(0, 0.1), (8, 0.1)], 1.6)
    s.line([(0, 0.38), (8, 0.38)], 1.4)
    s.frame(0, 0, 8, 0.42, 2.2)
    save("canopy_front", s.done())
    s = Sheet(4, 2.4, 40, 43)
    s.box(0, 0, 4, 2.4, (120, 102, 78), spots=0.1)
    for i in range(1, 14):
        s.line([(4 * i / 14, 0), (4 * i / 14, 2.4)], 0.8, alpha=150)
    s.frame(0, 0, 4, 2.4, 2)
    save("canopy_under", s.done())


def main():
    hall_front()
    hall_side()
    save("corner_front", rectify(CORNER, [(967, 583), (1163, 492), (1163, 1367), (969, 1352)], 3.4, 10.4))
    save("corner_side", rectify(CORNER, [(1163, 492), (1487, 653), (1486, 1343), (1163, 1367)], 5, 10.4))
    save("wing_front", rectify(CORNER, [(1489, 655), (1962, 491), (1962, 1363), (1487, 1343)], 8.4, 10.4))
    save("wing_side", rectify(SIDE, [(1427.5, 858), (2030, 1021), (2056, 1417.5), (1447.5, 1451)], 24, 10.4))
    tower_front()
    save("tower_side", rectify(SIDE, [(1982, 268), (2098, 375), (2211, 1411), (2101, 1421)], 6.5, 25, 40))
    link = rectify(SIDE, [(2179.5, 1078.5), (2364, 1125), (2392, 1401.5), (2214, 1410)], 12, 7)
    save("link_side", part(link, 0.24, 0, 1, 1))
    save("end_front", rectify(SIDE, [(2366, 1125), (2489, 1117.5), (2522, 1401.5), (2392, 1401.5)], 6, 7))
    save("end_side", rectify(SIDE, [(2489, 1117.5), (2624, 1165), (2651, 1392), (2522, 1401.5)], 10, 7))
    north = rectify(CORNER, [(117, 1064), (479, 931.5), (475, 1306), (117.5, 1286)], 22, 7)
    save("north_front", part(north, 0, 0, 0.82, 1))
    star()
    roof_edge()
    canopy()


if __name__ == "__main__":
    main()
