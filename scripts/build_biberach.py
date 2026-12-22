"""Bereitet den Bahnhof Biberach auf (assets/web/biberach/).

Die Vorlage zeigt die Gleisseite genau von vorne. biberach.js stellt daraus einen räumlichen Bau auf: Wände, Dachflächen,
Vordach, Kamine und Türmchen einzeln. Die Giebelwand ist nicht gezeichnet, sie entsteht aus dem linken Teil der Fassade.
Dort hängt das Vordach vor dem Erdgeschoss, deshalb steht unten noch einmal das Geschoss darüber.

Vorlage (nicht im Repository, siehe .gitignore): assets/sprites/background/biberach_station.png
Aufruf: python3 scripts/build_biberach.py   (benötigt Pillow und NumPy)
Wer Maße in Metern ändert, muss sie in biberach.js nachziehen.
"""
import numpy as np
from PIL import Image, ImageEnhance

import build_durlesbach
import build_meckenbeuren  # stellt beim Laden den Zielordner um, deshalb erst danach setzen
from build_durlesbach import ROOT, SRC, opaque
from build_meckenbeuren import clip, crisp, tiled

build_durlesbach.OUT = ROOT / "assets" / "web" / "biberach"
store = build_durlesbach.store

IM = Image.open(SRC / "biberach_station.png").convert("RGBA")
K = 1900 / 2580  # Die Punkte unten sind in einer 1900 px breiten Ansicht ab (60, 120) abgelesen
PPM = 49.4


def view(x0, y0, x1, y1):
    return IM.crop((round(60 + x0 / K), round(120 + y0 / K), round(60 + x1 / K), round(120 + y1 / K)))


def paint(im, at, piece):
    im.paste(piece, tuple(round(v / K) for v in at))


def walls():
    store("front", crisp(opaque(view(572, 441, 1822, 853))))
    store("annex", crisp(opaque(view(66, 726, 571, 853))))
    # Giebelwand: linker Teil der Fassade ohne Vordach
    wall = opaque(view(572, 441, 1012, 853))
    # Putz über die ganze Höhe strecken, darauf die Fensterreihe
    plain = opaque(view(572, 541, 1012, 581))
    paint(wall, (0, 672 - 441), plain.resize((plain.width, round((833 - 672) / K))))
    paint(wall, (0, 722 - 441), opaque(view(572, 584, 1012, 654)))
    base = opaque(view(728, 833, 746, 853))
    paint(wall, (0, 832 - 441), base.resize((wall.width, wall.height - round((832 - 441) / K))))
    store("gable", crisp(ImageEnhance.Brightness(wall).enhance(0.93)))
    # Schmale Stirn des Anbaus
    store("annex_end", crisp(opaque(view(430, 726, 571, 853))))


def roofs():
    roof = view(546, 193, 1846, 440)
    store("roof", crisp(roof))
    tiles = view(1184, 226, 1296, 312).convert("RGB")
    w, h = round(13.3 * PPM), round(9.0 * PPM)
    store("hip", crisp(ImageEnhance.Brightness(clip(tiled(tiles, w, h), [(0, 1), (0.47, 0), (0.53, 0), (1, 1)])).enhance(0.9)))
    store("annex_roof", crisp(view(38, 570, 571, 724)))
    # Vordach: Blech, durchbrochener Rand. Beim Rand wird die Wand dahinter durchsichtig
    store("canopy", crisp(opaque(view(600, 676, 960, 693))).resize((round(14 * 40), 110), Image.LANCZOS))
    post = opaque(view(625, 742, 632, 838))
    store("post", crisp(post.resize((24, 260), Image.LANCZOS)))
    edge = view(640, 692, 960, 722)
    arr = np.array(edge)
    lum = arr[..., :3].mean(-1)
    row = np.arange(arr.shape[0])[:, None]
    arr[..., 3] = np.where(row < 9 / K, 255, np.clip((128 - lum) * 5, 0, 255)).astype(np.uint8)
    store("fringe", Image.fromarray(arr))


def tops():
    store("chimney_a", crisp(view(769, 156, 794, 261)))
    store("chimney_b", crisp(view(880, 143, 907, 261)))
    x0, y0, x1, y1 = 1196, 8, 1305, 216
    shape = [(1196, 8), (1305, 8), (1305, 131), (1294, 135), (1294, 186), (1274, 216), (1228, 216), (1206, 186), (1206, 135), (1196, 131)]
    store("turret", crisp(clip(view(x0, y0, x1, y1), [((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)) for x, y in shape])))


if __name__ == "__main__":
    walls()
    roofs()
    tops()
