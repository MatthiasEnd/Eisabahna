"""Kleiner Zeichenkasten im Stil der Vorlagen: Tuschelinien, Schraffur und fleckige Aquarellflächen (für Pillow)."""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

INK = (38, 29, 20)


def noise(w, h, cell, rnd):
    """Weiche Flecken zwischen 0 und 1."""
    small = rnd.random((max(2, int(h / cell) + 2), max(2, int(w / cell) + 2))) * 255
    return np.asarray(Image.fromarray(small.astype(np.uint8)).resize((w, h), Image.BICUBIC), dtype=np.float32) / 255


class Sheet:
    """Zeichenblatt mit m Metern Breite und Höhe. Alle Maße in Metern, Ursprung oben links."""

    def __init__(self, width, height, ppm, seed=1, ss=2):
        self.ppm, self.ss, self.k = ppm, ss, ppm * ss
        self.size = (round(width * self.k), round(height * self.k))
        self.w, self.h = width, height
        # Farbe und Deckkraft getrennt: Nur so mischt Pillow halbdurchsichtige Striche mit dem Untergrund
        self.rgb = Image.new("RGB", self.size, INK)
        self.alpha = Image.new("L", self.size, 0)
        self.rnd = np.random.default_rng(seed)
        self.pen = 0.012 * self.k  # Strichbreite als Grundmaß

    def px(self, pts):
        return [(x * self.k, y * self.k) for x, y in pts]

    def wash(self, pts, color, spots=0.12, fine=0.05, cell=0.5, shade=None):
        """Farbfläche mit Aquarellflecken. shade: (oben, unten) hellt nach Höhe auf oder dunkelt ab."""
        pts = self.px(pts)
        x0, y0 = max(0, int(min(p[0] for p in pts))), max(0, int(min(p[1] for p in pts)))
        x1, y1 = min(self.size[0], int(max(p[0] for p in pts)) + 1), min(self.size[1], int(max(p[1] for p in pts)) + 1)
        if x1 <= x0 or y1 <= y0:
            return
        w, h = x1 - x0, y1 - y0
        f = 1 + spots * (noise(w, h, cell * self.k, self.rnd) - 0.5) * 2 + fine * (noise(w, h, 0.05 * self.k, self.rnd) - 0.5) * 2
        if shade:
            f = f * np.linspace(shade[0], shade[1], h)[:, None]
        arr = np.clip(np.array(color, dtype=np.float32)[None, None, :] * f[..., None], 0, 255).astype(np.uint8)
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).polygon([(x - x0, y - y0) for x, y in pts], fill=255)
        self.rgb.paste(Image.fromarray(arr, "RGB"), (x0, y0), mask)
        self.alpha.paste(255, (x0, y0), mask)

    def box(self, x, y, w, h, color, **kw):
        self.wash([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], color, **kw)

    def line(self, pts, width=1.0, color=INK, alpha=255, wobble=1.0):
        """Tuschestrich mit leichtem Zittern und wechselnder Breite."""
        layers = [(ImageDraw.Draw(self.rgb, "RGBA"), (*color, alpha))]
        if alpha > 200:  # blasse Striche liegen immer auf schon bemalten Flächen
            layers.append((ImageDraw.Draw(self.alpha), 255))
        pts = self.px(pts)
        base = self.pen * width
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            length = math.hypot(bx - ax, by - ay)
            n = max(1, int(length / (self.k * 0.09)))
            nx, ny = (-(by - ay) / (length or 1), (bx - ax) / (length or 1))
            jit = self.rnd.normal(0, base * 0.22 * wobble, n + 1)
            jit[0] = jit[-1] = 0
            path = [(ax + (bx - ax) * i / n + nx * jit[i], ay + (by - ay) * i / n + ny * jit[i]) for i in range(n + 1)]
            for i in range(n):
                w = max(1, round(base * (0.8 + 0.45 * self.rnd.random())))
                x, y = path[i + 1]
                r = w / 2 - 0.5
                for d, fill in layers:
                    d.line((path[i], path[i + 1]), fill=fill, width=w)
                    if w > 3:
                        d.ellipse((x - r, y - r, x + r, y + r), fill=fill)

    def frame(self, x, y, w, h, width=1.0, **kw):
        self.line([(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)], width, **kw)

    def hatch(self, x, y, w, h, gap=0.06, width=0.5, alpha=110, slant=0.0, color=INK):
        """Schraffur aus kurzen, unregelmäßig langen Strichen."""
        t = x + gap * self.rnd.random()
        while t < x + w:
            a, b = y + h * 0.1 * self.rnd.random(), y + h * (0.75 + 0.25 * self.rnd.random())
            self.line([(t, a), (min(x + w, max(x, t + slant * (b - a))), b)], width, color, alpha)
            t += gap * (0.75 + 0.5 * self.rnd.random())

    def grain(self, x, y, w, h, count, vertical=False, alpha=120, width=0.45):
        """Holzmaserung entlang der längeren Seite."""
        for _ in range(count):
            if vertical:
                gx, a = x + w * self.rnd.random(), y + h * self.rnd.random() * 0.8
                self.line([(gx, a), (gx + 0.01, min(y + h, a + h * (0.1 + 0.4 * self.rnd.random())))], width, INK, alpha)
            else:
                gy, a = y + h * (0.12 + 0.76 * self.rnd.random()), x + w * self.rnd.random() * 0.8
                self.line([(a, gy), (min(x + w, a + w * (0.08 + 0.3 * self.rnd.random())), gy)], width, INK, alpha)

    def plank(self, x, y, w, h, color, vertical=False, edge=1.0, **kw):
        tone = 0.9 + 0.2 * self.rnd.random()
        self.box(x, y, w, h, [c * tone for c in color], cell=0.3, **kw)
        long, short = (h, w) if vertical else (w, h)
        self.grain(x, y, w, h, max(2, int(long * short * 40)), vertical)
        self.frame(x, y, w, h, edge)

    def paste(self, im, x, y, w, h):
        im = im.resize((max(1, round(w * self.k)), max(1, round(h * self.k))), Image.LANCZOS)
        at = (round(x * self.k), round(y * self.k))
        self.rgb.paste(im.convert("RGB"), at, im.getchannel("A"))
        self.alpha.paste(255, at, im.getchannel("A"))

    def cutout(self, *polygons):
        """Öffnungen: macht Vielecke durchsichtig."""
        d = ImageDraw.Draw(self.alpha)
        for p in polygons:
            d.polygon(self.px(p), fill=0)

    def done(self):
        full = self.rgb.convert("RGBA")
        full.putalpha(self.alpha)
        out = full.resize((self.size[0] // self.ss, self.size[1] // self.ss), Image.LANCZOS)
        return out.filter(ImageFilter.UnsharpMask(1.2, 60, 2))
