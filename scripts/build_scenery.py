"""Erzeugt die Kulissen der Tiefenlandschaft (assets/web/scenery/) aus den vorhandenen Einzelbildern.

Hügel, Waldränder, Hecken, Dörfer, Wolken und die Straßenbrücke entstehen aus den handgezeichneten
Bäumen, Sträuchern und Mauern des Spiels, damit Strich und Farben zusammenpassen.

Aufruf: python3 scripts/build_scenery.py   (benötigt Pillow und NumPy)
"""
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "assets" / "web"
OUT = WEB / "scenery"
INK = (52, 43, 31)
SS = 2  # Supersampling beim Zeichnen


def load(name):
    im = Image.open(WEB / f"{name}.webp").convert("RGBA")
    return im.crop(im.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox())


SPRITES = {}


def sprite(name):
    if name not in SPRITES:
        SPRITES[name] = load(name)
    return SPRITES[name]


def tint(im, color, amount):
    """Mischt die Farbe eines Bildes in Richtung color, Alpha bleibt erhalten."""
    flat = Image.new("RGBA", im.size, color + (255,))
    out = Image.blend(im, flat, amount)
    out.putalpha(im.getchannel("A"))
    return out


def stamp(canvas, name, x, foot_y, height, rng=None, color=None, amount=0.0, flip=None, squash=1.0):
    im = sprite(name)
    w = max(2, round(im.width / im.height * height * squash))
    h = max(2, round(height))
    im = im.resize((w, h), Image.LANCZOS)
    if flip if flip is not None else (rng and rng.random() < 0.5):
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if color:
        im = tint(im, color, amount)
    paste_clipped(canvas, im, round(x - w / 2), round(foot_y - h))


def paste_clipped(canvas, im, x, y):
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(canvas.width, x + im.width), min(canvas.height, y + im.height)
    if x1 <= x0 or y1 <= y0:
        return
    canvas.alpha_composite(im.crop((x0 - x, y0 - y, x1 - x, y1 - y)), (x0, y0))


def smooth_noise(w, h, cells, rng):
    gw, gh = max(2, cells), max(2, round(cells * h / w) + 1)
    data = np.array([[rng.random() for _ in range(gw)] for _ in range(gh)], dtype=np.float32)
    im = Image.fromarray((data * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32) / 255.0


def save(im, name, quality=84):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=90)
    print(f"{path.relative_to(ROOT)}  {im.size[0]}x{im.size[1]}  {path.stat().st_size // 1024} KB")


# --- Straßenbrücke: Tunnelportal mit freigestellter Öffnung -------------------------------------
def build_bridge():
    im = Image.open(WEB / "tunnel_arch.webp").convert("RGBA")
    k = 4
    hole = Image.new("L", (im.width * k, im.height * k), 0)
    cx, rx, spring, crown, foot = 379.5, 153, 246, 167, 351
    arc = [(cx + rx * math.cos(a), spring - (spring - crown) * math.sin(a) ** 0.86) for a in np.linspace(math.pi, 0, 80)]
    points = [(cx - rx, foot)] + arc + [(cx + rx, foot)]
    ImageDraw.Draw(hole).polygon([(x * k, y * k) for x, y in points], fill=255)
    hole = hole.resize(im.size, Image.LANCZOS)
    im.putalpha(ImageChops.subtract(im.getchannel("A"), hole))
    # Mehr lichte Höhe, damit der Waggon unter dem Bogen durchpasst
    im = im.resize((im.width, round(im.height * 1.22)), Image.LANCZOS)
    im = im.crop((2, 2, 758, 426))
    w, h = 1560, im.height
    x0 = (w - im.width) // 2

    # Straßendämme links und rechts, damit die Brücke mit der Landschaft verbunden ist
    rng = random.Random(17)
    grass = np.asarray(Image.open(WEB / "grass.webp").convert("RGB"), dtype=np.float32)
    grass = np.tile(grass, (1, 4, 1))[:h, :w] * 0.5 + np.array([150, 158, 108], dtype=np.float32) * 0.5
    xs = np.arange(w, dtype=np.float32)
    dist = np.maximum(0, np.maximum(x0 + 10 - xs, xs - (x0 + im.width - 10)))
    fall = np.clip(1 - dist / (x0 - 6), 0, 1)
    fall = fall ** 1.15
    bumps = 5 * np.sin(xs * 0.045) + 3 * np.sin(xs * 0.11 + 1)
    top = h - (h * 0.70 * fall + bumps * np.clip(fall * 4, 0, 1))
    yy = np.arange(h, dtype=np.float32)[:, None]
    depth = (yy - top[None, :]) / np.maximum(1, h - top)[None, :]
    wash = 0.84 + 0.3 * smooth_noise(w, h, 22, rng)
    hatch = (np.abs((((yy * 0.8 + np.abs(xs - w / 2)[None, :]) / 9.0) % 1.0) - 0.5) < 0.08) * 0.2 * np.clip(depth * 1.4, 0, 1)
    ink = np.maximum(hatch, ((yy - top[None, :]) < 2.4) * 0.8)
    rgb = grass * (wash * (1.05 - 0.2 * np.clip(depth, 0, 1)))[..., None]
    rgb = rgb * (1 - ink[..., None]) + np.array(INK, dtype=np.float32) * ink[..., None]
    alpha = np.clip(yy - top[None, :], 0, 1) * np.clip((h - yy) / 8, 0, 1) * np.clip(fall * 14, 0, 1)
    bank = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), "RGBA")
    for _ in range(44):
        x = rng.uniform(20, w - 20)
        if abs(x - w / 2) < im.width / 2 - 20:
            continue
        ground = top[int(x)]
        y = ground + rng.random() ** 1.6 * (h - ground)
        kind = rng.choice(["bush_flowers", "berries", "grass_tuft", "meadow_mound", "bush_flowers"])
        stamp(bank, kind, x, y + 6, rng.uniform(26, 62), rng, (116, 132, 88), 0.12)
    for x, kind, size in [(120, "tree_apple", 150), (w - 150, "tree_oak", 170), (w - 300, "tree_birch", 130)]:
        stamp(bank, kind, x, top[x] + 12, min(size, top[x] + 8), rng, (116, 132, 88), 0.1)
    # Unter dem Bogen bleibt der Damm offen
    bank.paste((0, 0, 0, 0), (x0 + 60, 0, x0 + im.width - 60, h))
    bank.alpha_composite(im, (x0, 0))
    save(bank, "bridge_arch", 86)


# --- Waldrand und Hecke -------------------------------------------------------------------------
def build_forest(name, seed, mix, w=1200, h=330):
    rng = random.Random(seed)
    im = Image.new("RGBA", (w, h))
    rows = [(0.62, 0.86, 0.52, 40), (0.72, 0.93, 0.34, 34), (0.62, 1.0, 0.16, 26)]
    for size, foot, haze, count in rows:
        xs = [0.075 + 0.85 * (i + 0.5 + rng.uniform(-0.35, 0.35)) / count for i in range(count)]
        rng.shuffle(xs)
        for u in xs:
            # Zu den Rändern hin niedriger, damit der Wald organisch ausläuft
            edge = min(1.0, (min(u, 1 - u) - 0.06) / 0.14)
            kind = rng.choices([m[0] for m in mix], [m[1] for m in mix])[0]
            th = h * size * (0.62 + 0.38 * edge) * rng.uniform(0.84, 1.14)
            stamp(im, kind, u * w, h * foot - 6, min(th, h * foot - 8), rng, (112, 130, 102), haze)
    for i in range(46):
        u = rng.uniform(0.04, 0.96)
        stamp(im, rng.choice(["bush_flowers", "berries"]), u * w, h - rng.uniform(0, 5), rng.uniform(34, 62), rng, (104, 122, 82), 0.3)
    save(im, name)


def build_hedge():
    rng = random.Random(5)
    w, h = 900, 170
    im = Image.new("RGBA", (w, h))
    for i in range(58):
        u = rng.uniform(0.07, 0.93)
        edge = min(1.0, (min(u, 1 - u) - 0.04) / 0.09)
        stamp(im, rng.choice(["bush_flowers", "bush_flowers", "berries"]), u * w, h - rng.uniform(2, 14),
              rng.uniform(76, 122) * (0.6 + 0.4 * edge), rng, (116, 132, 88), rng.uniform(0.18, 0.36))
    for u in (0.2, 0.55, 0.81):
        stamp(im, rng.choice(["tree_apple", "tree_oak"]), (u + rng.uniform(-0.05, 0.05)) * w, h - 8, rng.uniform(140, 160), rng, (116, 132, 88), 0.2)
    for i in range(26):
        stamp(im, rng.choice(["meadow_mound", "grass_tuft"]), rng.uniform(0.05, 0.95) * w, h, rng.uniform(24, 44), rng)
    save(im, "hedge")


# --- Hügel ---------------------------------------------------------------------------------------
FIELD_COLORS = {
    "meadow": (158, 166, 118),
    "light": (182, 182, 134),
    "wheat": (207, 184, 134),
    "stubble": (196, 172, 126),
    "clover": (138, 152, 108),
    "plough": (176, 150, 114),
}


def build_hill(name, seed, w=1300, h=236, bumps=None, kinds=None, vineyard=False, crown="trees"):
    rng = random.Random(seed)
    W, H = w * SS, h * SS
    xs = np.arange(W) / W
    crest = np.zeros(W)
    for cx, amp, width in bumps:
        crest += amp * np.exp(-(((xs - cx) / width) ** 2))
    taper = np.clip(np.minimum(xs, 1 - xs) / 0.34, 0, 1)
    taper = taper * taper * (3 - 2 * taper)
    # Kleine Unregelmäßigkeiten im Kamm, damit die Kuppe nicht wie gezirkelt wirkt
    crest += 0.035 * np.sin(xs * 23 + seed) + 0.02 * np.sin(xs * 51 + seed * 2)
    crest = crest / crest.max() * 0.80 * taper
    crest_y = (H * (1 - crest) - 2).astype(np.float32)

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    height = np.maximum(1.0, H - crest_y)[None, :]
    t = (yy - crest_y[None, :]) / height  # 0 = Kamm, 1 = Fuß
    inside = t >= 0

    # Feldstreifen folgen dem Hang; pro Band eigene, schräg stehende Grenzen
    bands = [0.0, 0.2, 0.44, 0.7, 1.01]
    color = np.zeros((H, W, 3), dtype=np.float32)
    lines = np.zeros((H, W), dtype=np.float32)
    kinds = kinds or list(FIELD_COLORS)
    wobble = (smooth_noise(W, H, 9, rng) - 0.5) * 0.07
    tw = t + wobble
    hedge_points = []
    for b in range(len(bands) - 1):
        band = inside & (tw >= bands[b]) & (tw < bands[b + 1])
        if b == 0:
            band |= inside & (tw < 0)
        cuts = sorted([0.0, 1.0] + [min(0.97, max(0.03, (i + rng.uniform(0.2, 0.8)) / 6)) for i in range(6)])
        slant = rng.uniform(-0.1, 0.1)
        u = xx / W + (tw - bands[b]) * slant
        for c in range(len(cuts) - 1):
            sel = band & (u >= cuts[c]) & (u < cuts[c + 1])
            kind = rng.choice(kinds)
            base = np.array(FIELD_COLORS[kind], dtype=np.float32) * rng.uniform(0.94, 1.05)
            color[sel] = base
            if kind in ("wheat", "stubble", "plough") or vineyard:
                freq = 90 if vineyard else 62
                phase = (u * freq * (1.0 if vineyard else 1.6) + tw * 7)
                stripe = np.abs((phase % 1.0) - 0.5) < 0.16
                lines[sel & stripe] = 0.30 if vineyard else 0.17
            edge = band & (np.abs(u - cuts[c]) < 1.6 / W * SS)
            lines[edge] = 0.42
            if 0.05 < cuts[c] < 0.95:
                for k in range(5):
                    hedge_points.append((cuts[c] + rng.uniform(-0.004, 0.004), bands[b] + (bands[b + 1] - bands[b]) * (k + rng.random()) / 5))
        edge = inside & (np.abs(tw - bands[b]) < 0.007) & (b > 0)
        lines[edge] = 0.42

    # Aquarell: Körnung, Pigmentflecken und Licht von links oben
    grass = np.asarray(Image.open(WEB / "grass.webp").convert("L"), dtype=np.float32) / 255.0
    tile = np.tile(grass, (H // 512 + 1, W // 512 + 1))[:H, :W]
    wash = smooth_noise(W, H, 14, rng) * 0.6 + smooth_noise(W, H, 46, rng) * 0.4
    slope = np.gradient(crest_y)
    slope = np.convolve(slope, np.ones(41) / 41, mode="same")
    light = np.clip(1.0 - slope * 0.55, 0.78, 1.16)[None, :]
    shade = (0.86 + 0.26 * wash) * (0.9 + 0.28 * (tile - 0.42)) * light * (1.05 - 0.13 * np.clip(t, 0, 1))
    color *= shade[..., None]

    # Kupferstich-Schraffur auf der Schattenseite, folgt dem Hang
    hatch_phase = (yy + xx * 0.42 + wobble * 900) / (6.4 * SS)
    hatch = (np.abs((hatch_phase % 1.0) - 0.5) < 0.09).astype(np.float32)
    dark_side = np.clip((slope - 0.12) * 2.2, 0, 1)[None, :] * np.clip(1.1 - t, 0, 1)
    ink = np.maximum(lines, hatch * dark_side * 0.42)
    ink = np.maximum(ink, ((yy - crest_y[None, :]) < 1.5 * SS) * inside * 0.75)
    color = color * (1 - ink[..., None]) + np.array(INK, dtype=np.float32) * ink[..., None]

    alpha = np.clip((yy - crest_y[None, :]) / SS, 0, 1)
    alpha *= np.clip((H - 1 - yy) / (H * 0.05), 0, 1) ** 0.5
    rgba = np.dstack([np.clip(color, 0, 255), alpha * 255]).astype(np.uint8)
    im = Image.fromarray(rgba, "RGBA").resize((w, h), Image.LANCZOS)

    crest_small = crest_y[::SS] / SS

    def at(u, tt):
        x = min(w - 1, max(0, int(u * w)))
        return x, crest_small[x] + tt * (h - crest_small[x])

    items = []
    for u, tt in hedge_points:
        x, y = at(u, tt)
        if h - crest_small[x] > 40:
            items.append((y, x, rng.choice(["bush_flowers", "berries", "bush_flowers", "tree_oak"]), rng.uniform(9, 17)))
    for i in range(30):
        u = rng.uniform(0.12, 0.88)
        tt = rng.choice([0.2, 0.44, 0.7]) + rng.uniform(-0.02, 0.02)
        x, y = at(u, tt)
        if h - crest_small[x] > 60:
            items.append((y, x, rng.choice(["tree_oak", "tree_apple", "tree_birch", "pine"]), rng.uniform(15, 25) * (0.8 + tt * 0.5)))
    if crown == "trees":
        for i in range(24):
            x, y = at(rng.uniform(0.2, 0.8), 0.015)
            items.append((y + 2, x, rng.choice(["tree_oak", "pine", "pine", "tree_birch"]), rng.uniform(16, 30)))
    elif crown == "forest":
        for i in range(150):
            x, y = at(rng.uniform(0.14, 0.86), rng.uniform(0.0, 0.22))
            items.append((y + 3, x, rng.choice(["tree_oak", "pine", "pine", "tree_oak", "tree_birch"]), rng.uniform(22, 38)))
    for y, x, kind, size in sorted(items):
        stamp(im, kind, x, y + 1, size, rng, (86, 104, 82), 0.22)
    save(im, name)


# --- Albberge aus dem gezeichneten Panorama (layer_2) ----------------------------------------------
ALB_ORIGIN = (30, 518)
ALB_HILLS = {
    "alb_cliff": [(16, 112), (26, 92), (40, 70), (56, 50), (74, 34), (98, 17), (125, 13), (135, 9), (165, 12), (200, 13), (220, 17),
                  (233, 20), (240, 39), (250, 42), (262, 52), (275, 56), (290, 65), (300, 71), (312, 70), (325, 83), (340, 89),
                  (355, 93), (375, 91), (390, 100), (410, 111), (432, 121), (432, 126), (16, 126)],
    "alb_castle": [(290, 74), (300, 62), (318, 52), (335, 48), (352, 51), (368, 46), (390, 38), (404, 37), (404, 28), (410, 27),
                   (411, 31), (417, 30), (417, 16), (428, 16), (428, 29), (431, 24), (435, 24), (436, 29), (442, 29), (443, 40),
                   (452, 42), (460, 51), (470, 55), (482, 61), (495, 67), (506, 73), (518, 79), (545, 80), (590, 92), (590, 122), (290, 122)],
    "alb_round": [(640, 82), (690, 69), (735, 58), (768, 42), (776, 31), (800, 28), (850, 27), (866, 30), (882, 42), (905, 46),
                  (928, 52), (940, 60), (950, 70), (962, 84), (972, 104), (640, 112)],
    "alb_ridge": [(856, 103), (870, 95), (895, 82), (905, 79), (925, 71), (940, 63), (955, 61), (975, 51), (1000, 44), (1010, 27),
                  (1030, 23), (1060, 19), (1075, 15), (1110, 17), (1125, 21), (1146, 27), (1164, 42), (1180, 64), (1192, 88), (1200, 108),
                  (1200, 126), (856, 126)],
}


def build_alb_hill(name):
    k = 3
    pts = [(x + ALB_ORIGIN[0], y + ALB_ORIGIN[1]) for x, y in ALB_HILLS[name]]
    x0, y0 = min(p[0] for p in pts) - 4, min(p[1] for p in pts) - 3
    x1, y1 = max(p[0] for p in pts) + 4, max(p[1] for p in pts) + 1
    src = Image.open(WEB / "layer_2.webp").convert("RGBA").crop((x0, y0, x1, y1))
    big = src.resize((src.width * k, src.height * k), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2.2, 70, 2))
    mask = Image.new("L", (big.width * 2, big.height * 2), 0)
    ImageDraw.Draw(mask).polygon([((x - x0) * k * 2, (y - y0) * k * 2) for x, y in pts], fill=255)
    mask = np.asarray(mask.resize(big.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.7)), dtype=np.float32) / 255
    # Fuß und Flanken laufen weich in die Wiese aus
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    foot = np.clip((h - yy) / (h * 0.16), 0, 1)
    side = np.clip(np.minimum(xx, w - xx) / (w * 0.14), 0, 1)
    side = side * side * (3 - 2 * side)
    low = np.clip((yy / h - 0.30) / 0.25, 0, 1)
    mask *= foot * (1 - low * (1 - side))
    big.putalpha(Image.fromarray((mask * np.asarray(big.getchannel("A"), dtype=np.float32)).astype(np.uint8)))
    save(big, name)


# --- Dörfer ---------------------------------------------------------------------------------------
def shed_texture(box, size, color, amount):
    """Kachelt einen Ausschnitt des Bahnhöfles (Ziegel, Bretter) auf die gewünschte Fläche."""
    tile = Image.open(WEB / "station_shed.webp").convert("RGB").crop(box)
    out = Image.new("RGB", size)
    for y in range(0, size[1], tile.height):
        for x in range(0, size[0], tile.width):
            out.paste(tile, (x, y))
    return Image.blend(out, Image.new("RGB", size, color), amount).convert("RGBA")


def fill_texture(im, polygon, texture):
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).polygon(polygon, fill=255)
    im.paste(texture, (0, 0), mask)


def draw_house(rng, width, wall_h, roof_h, side=True, timber=True, tiles=0.42):
    """Kleines Fachwerkhaus: Giebelseite plus schräg gesehene Traufseite."""
    s = 4
    depth = int(width * rng.uniform(0.7, 1.15)) if side else 0
    W, H = (width + depth + 8) * s, (wall_h + roof_h + 8) * s
    im = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(im)
    x0, x1 = 4 * s, (4 + width) * s
    x2 = x1 + depth * s
    base, eave, ridge = H - 3 * s, H - (3 + wall_h) * s, H - (3 + wall_h + roof_h) * s
    mid = (x0 + x1) // 2
    lift = int(depth * 0.10) * s
    plaster = rng.choice([(233, 221, 190), (226, 208, 172), (238, 230, 208), (221, 198, 158)])
    roof = rng.choice([(176, 92, 66), (164, 82, 60), (186, 108, 76), (150, 78, 62)])
    ink = INK + (255,)
    lw = max(2, round(s * 0.75))

    def shade(c, f):
        return tuple(int(min(255, v * f)) for v in c) + (255,)

    if side:
        d.polygon([(x1, eave), (x2, eave - lift), (x2, base - lift), (x1, base)], fill=shade(plaster, 0.8), outline=ink)
        n = max(1, depth // 14)
        for i in range(n):
            wx = x1 + (i + 0.5) / n * (x2 - x1)
            wy = eave - lift * (i + 0.5) / n + wall_h * s * 0.34
            d.rectangle([wx - 1.9 * s, wy, wx + 1.9 * s, wy + wall_h * s * 0.3], fill=(70, 66, 58, 255), outline=ink)
        roof_poly = [(mid, ridge), (mid + depth * s, ridge - lift), (x2 + 2 * s, eave - lift + 2 * s), (x1 + s, eave + 2 * s)]
        texture = shed_texture((55, 40, 172, 120), (max(1, W // 2), max(1, H // 2)), roof, tiles).resize((W, H), Image.LANCZOS)
        fill_texture(im, roof_poly, texture)
        d.polygon(roof_poly, outline=ink, width=lw)
        rows = max(3, roof_h // 5)
        for i in range(1, rows):
            f = i / rows
            ax, ay = mid + (x1 - mid) * f, ridge + (eave - ridge) * f
            d.line([(ax, ay), (ax + depth * s, ay - lift)], fill=INK + (40,), width=max(1, lw // 2))
    d.polygon([(x0, eave), (mid, ridge), (x1, eave), (x1, base), (x0, base)], fill=shade(plaster, 1.0), outline=ink)
    if timber:
        beam = (104, 74, 48, 255)
        bw = max(2, round(s * 1.15))
        for f in (0.0, 0.5):
            y = eave + (base - eave) * f
            d.line([(x0, y), (x1, y)], fill=beam, width=bw)
        for f in (0.02, 0.33, 0.66, 0.98):
            x = x0 + (x1 - x0) * f
            d.line([(x, eave), (x, base)], fill=beam, width=bw)
        d.line([(x0, base), (x0 + (x1 - x0) * 0.33, eave)], fill=beam, width=bw)
        d.line([(x1, base), (x0 + (x1 - x0) * 0.66, eave)], fill=beam, width=bw)
        d.line([(mid, eave), (mid, ridge)], fill=beam, width=bw)
    for f in (0.24, 0.62) if width > 22 else (0.42,):
        wx = x0 + (x1 - x0) * f
        wy = eave + wall_h * s * 0.16
        d.rectangle([wx, wy, wx + 3.6 * s, wy + wall_h * s * 0.26], fill=(72, 68, 60, 255), outline=ink)
    d.line([(x0 - 2 * s, eave + 2 * s), (mid, ridge), (x1 + 2 * s, eave + 2 * s)], fill=shade(roof, 0.7), width=lw * 2, joint="curve")
    d.line([(x0, eave), (x0, base), (x1, base), (x1, eave)], fill=ink, width=lw)
    if rng.random() < 0.7:
        cx = mid + int(depth * s * 0.4)
        d.rectangle([cx, ridge - lift - 5 * s, cx + 4 * s, ridge + 2 * s], fill=(150, 96, 74, 255), outline=ink)
    # Leichte Aquarell-Unruhe
    noise = smooth_noise(W, H, 18, rng)
    arr = np.array(im).astype(np.float32)
    arr[..., :3] *= (0.93 + 0.11 * noise)[..., None]
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    return im.resize((W // s, H // s), Image.LANCZOS)


def draw_church(rng, height, onion):
    s = 4
    tw = int(height * 0.17)
    nave_w, nave_h = int(height * 0.52), int(height * 0.27)
    W, H = (tw + nave_w + 12) * s, (height + 6) * s
    im = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(im)
    ink = INK + (255,)
    base = H - 2 * s
    tx0, tx1 = 5 * s, (5 + tw) * s
    body = int(height * 0.56) * s
    lw = 3
    wall = (232, 219, 188, 255)
    # Kirchenschiff
    nx1 = tx1 + nave_w * s
    d.rectangle([tx1 - s, base - nave_h * s, nx1, base], fill=(218, 202, 166, 255), outline=ink, width=lw)
    d.polygon([(tx1 - s, base - nave_h * s), (tx1 + 3 * s, base - nave_h * s * 1.85), (nx1 - 5 * s, base - nave_h * s * 1.85), (nx1 + 2 * s, base - nave_h * s)], fill=(170, 90, 66, 255), outline=ink, width=lw)
    for i in range(1, 6):
        y = base - nave_h * s * (1 + 0.85 * i / 6)
        d.line([(tx1, y), (nx1 - i * 0.8 * s, y)], fill=INK + (90,), width=2)
    for i in range(4):
        x = tx1 + (i + 0.45) * nave_w * s / 4.2
        d.rectangle([x, base - nave_h * s * 0.72, x + 3 * s, base - nave_h * s * 0.24], fill=(78, 80, 78, 255), outline=ink)
        d.ellipse([x, base - nave_h * s * 0.84, x + 3 * s, base - nave_h * s * 0.6], fill=(78, 80, 78, 255), outline=ink)
    # Turm
    d.rectangle([tx0, base - body, tx1, base], fill=wall, outline=ink, width=lw)
    d.rectangle([tx0 + tw * s * 0.62, base - body, tx1, base], fill=(204, 188, 154, 255))
    d.rectangle([tx0, base - body, tx1, base], outline=ink, width=lw)
    mid = (tx0 + tx1) // 2
    for f in (0.36, 0.66):
        d.line([(tx0, base - body * f), (tx1, base - body * f)], fill=ink, width=2)
    d.ellipse([mid - 3.2 * s, base - body * 0.93, mid + 3.2 * s, base - body * 0.93 + 6.4 * s], fill=(244, 238, 220, 255), outline=ink, width=2)
    d.rectangle([mid - 1.6 * s, base - body * 0.62, mid + 1.6 * s, base - body * 0.48], fill=(70, 68, 62, 255), outline=ink)
    top = base - body
    if onion:
        r = tw * s * 0.62
        d.ellipse([mid - r, top - r * 1.5, mid + r, top + r * 0.1], fill=(96, 118, 104, 255), outline=ink, width=lw)
        d.polygon([(mid - r * 0.55, top - r * 1.32), (mid, top - r * 2.5), (mid + r * 0.55, top - r * 1.32)], fill=(96, 118, 104, 255), outline=ink)
        d.ellipse([mid - r * 0.34, top - r * 2.75, mid + r * 0.34, top - r * 2.1], fill=(110, 132, 116, 255), outline=ink, width=2)
        tip = top - r * 2.75
    else:
        tip = base - (height - 5) * s
        d.polygon([(tx0 - s, top), (mid, tip), (tx1 + s, top)], fill=(104, 104, 98, 255), outline=ink, width=lw)
        d.polygon([(mid, tip), (tx1 + s, top), (mid + tw * s * 0.12, top)], fill=(78, 78, 76, 255))
    d.line([(mid, tip + s), (mid, tip - 4 * s)], fill=ink, width=3)
    d.line([(mid - 1.6 * s, tip - 2.6 * s), (mid + 1.6 * s, tip - 2.6 * s)], fill=ink, width=3)
    return im.resize((W // s, H // s), Image.LANCZOS)


def build_village(name, seed, w=1100, h=330, onion=False, houses=26, church=True):
    rng = random.Random(seed)
    im = Image.new("RGBA", (w, h))
    order = []
    for row, (foot, scale, haze) in enumerate([(0.80, 0.72, 0.2), (0.89, 0.86, 0.1), (0.975, 1.0, 0.0)]):
        count = [houses // 3 + 1, houses // 3, houses // 3 - 1][row]
        for i in range(count):
            u = 0.08 + 0.84 * (i + rng.uniform(0.2, 0.8)) / count
            order.append((row, foot, scale, haze, u))
    church_u = rng.uniform(0.36, 0.6)
    church_done = not church
    for row, foot, scale, haze, u in sorted(order, key=lambda o: (o[0], rng.random())):
        if row >= 1 and not church_done:
            c = draw_church(rng, int(h * 0.82), onion)
            paste_clipped(im, tint(c, (150, 160, 146), 0.08), round(church_u * w - c.width * 0.3), round(h * 0.86 - c.height))
            church_done = True
        hw = int(rng.uniform(36, 54) * scale)
        house = draw_house(rng, hw, int(rng.uniform(26, 38) * scale), int(rng.uniform(26, 38) * scale), True, rng.random() < 0.72)
        if rng.random() < 0.4:
            house = house.transpose(Image.FLIP_LEFT_RIGHT)
        if haze:
            house = tint(house, (150, 160, 146), haze)
        paste_clipped(im, house, round(u * w - house.width / 2), round(h * foot - house.height))
        if rng.random() < 0.6:
            stamp(im, rng.choice(["tree_oak", "tree_apple", "bush_flowers"]), (u + rng.uniform(-0.035, 0.035)) * w, h * foot + 3,
                  rng.uniform(34, 74) * scale, rng, (100, 118, 90), 0.12 + haze)
    for i in range(34):
        u = rng.uniform(0.02, 0.98)
        stamp(im, rng.choice(["bush_flowers", "berries", "bush_flowers", "tree_apple"]), u * w, h - rng.uniform(0, 5), rng.uniform(22, 40), rng, (84, 100, 66), 0.16)
    save(im, name)


def build_farm():
    """Einzelner Hof mit Scheune, für die Wiesen neben der Strecke."""
    rng = random.Random(77)
    im = Image.new("RGBA", (620, 330))
    big = tint(draw_house(rng, 150, 92, 100, True, True, 0.3), (214, 200, 166), 0.18)
    small = tint(draw_house(rng, 96, 60, 66, True, True, 0.3), (214, 200, 166), 0.2)
    stamp(im, "tree_oak", 96, 304, 236, rng, (100, 118, 90), 0.1)
    paste_clipped(im, small, 372, 322 - small.height - 10)
    paste_clipped(im, big, 118, 322 - big.height)
    stamp(im, "tree_apple", 560, 320, 168, rng, (100, 118, 90), 0.06)
    for x, k, s in [(60, "bush_flowers", 60), (112, "berries", 44), (356, "bush_flowers", 46), (470, "berries", 46), (598, "bush_flowers", 50)]:
        stamp(im, k, x, 326, s, rng)
    stamp(im, "hay", 420, 326, 58, rng)
    stamp(im, "hay", 446, 328, 54, rng)
    save(im, "farm")


# --- Wolken ----------------------------------------------------------------------------------------
def build_cloud(name, seed, w=620, h=210, puffs=9):
    rng = random.Random(seed)
    im = Image.new("RGBA", (w, h))
    spots = []
    for i in range(puffs):
        u = (i + 0.5) / puffs
        bulge = math.sin(u * math.pi) ** 0.8
        spots.append((rng.random(), 0.17 + 0.66 * u + rng.uniform(-0.02, 0.02), bulge))
    smoke = sprite("smoke").crop((24, 0, 226, 214))
    sw, sh = smoke.size
    gy, gx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    r = np.hypot((gx - sw / 2) / (sw / 2), (gy - sh * 0.52) / (sh * 0.52))
    fade = np.clip((1.0 - r) / 0.16, 0, 1)
    smoke.putalpha(Image.fromarray((np.asarray(smoke.getchannel("A"), dtype=np.float32) * fade).astype(np.uint8)))
    for _, u, bulge in sorted(spots):
        s = h * (0.42 + 0.50 * bulge) * rng.uniform(0.86, 1.06)
        p = smoke.resize((round(s * 1.5), round(s)), Image.LANCZOS)
        if rng.random() < 0.5:
            p = p.transpose(Image.FLIP_LEFT_RIGHT)
        paste_clipped(im, p, round(u * w - p.width / 2), round(h * 0.93 - s))
    arr = np.array(im).astype(np.float32)
    yy = np.linspace(0, 1, h)[:, None]
    # Flache, weich auslaufende Unterseite und mehr Himmelston im Schatten
    arr[..., 3] *= np.clip((0.95 - yy) / 0.24, 0, 1) ** 0.8
    arr[..., :3] = arr[..., :3] * 0.72 + np.array([214, 208, 188], dtype=np.float32) * 0.28
    save(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA"), name, 80)


if __name__ == "__main__":
    build_bridge()
    build_forest("forest_mixed", 11, [("tree_oak", 4), ("pine", 3), ("tree_birch", 2)])
    build_forest("forest_pine", 23, [("pine", 7), ("tree_oak", 1), ("tree_birch", 1)])
    build_hedge()
    build_hill("hill_fields", 3, bumps=[(0.3, 0.62, 0.17), (0.66, 1.0, 0.2)], kinds=["meadow", "clover", "light", "wheat", "meadow", "stubble"])
    build_hill("hill_vineyard", 8, bumps=[(0.36, 1.0, 0.18), (0.7, 0.66, 0.17)], kinds=["meadow", "light", "clover"], vineyard=True)
    for hill in ALB_HILLS:
        build_alb_hill(hill)
    build_hill("hill_forest", 14, bumps=[(0.26, 0.6, 0.15), (0.54, 1.0, 0.2), (0.8, 0.6, 0.12)], kinds=["meadow", "clover", "light", "wheat"], crown="forest")
    build_village("village_spire", 41)
    build_village("village_onion", 59, onion=True)
    build_farm()
    build_cloud("cloud_a", 2)
    build_cloud("cloud_b", 9, w=460, h=150, puffs=6)
