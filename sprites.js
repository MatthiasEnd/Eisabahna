/**
 * Bildvorrat für „Auf de schwäbsche Eisebahne“: verkleinerte, dunstige Fassungen aller Sprites.
 *
 * Ein 480 px hoher Baum, der 200 m entfernt nur 30 px misst, würde beim direkten Verkleinern flimmern.
 * Deshalb wird jede Größe einmal sauber vorgerechnet und gleich mit Dunst (Luftperspektive) eingefärbt.
 */
(function () {
  const { HAZE, CLEAR_M } = window.EisebahneConfig;
  const FOG_STEPS = 20;
  const MAX_IDLE_FRAMES = 240;
  const MAX_IDLE_HALVES = 900;
  // Neue Fassungen je Bild: Mehr auf einmal gäbe einen Ruckler. Was warten kann, nimmt so lange die ähnlichste vorhandene
  const BAKES_PER_FRAME = 2;
  const URGENT_BAKES = 6; // zusätzlich für Fassungen, deren Ersatz sichtbar danebenläge
  const WARM_EVERY = 6; // Abstand in Bildern, in dem kommende Bauwerke vorbereitet werden

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /** Ausschnitte stehen im Code in Bildpunkten des Originals. Hier werden sie auf die kleine Fassung umgerechnet (loader.js). */
  function cut(img, src) {
    if (!src || !img.full) return src;
    const kx = img.width / img.full[0];
    const ky = img.height / img.full[1];
    return [src[0] * kx, src[1] * ky, src[2] * kx, src[3] * ky];
  }

  class SpriteBank {
    static cut(img, src) {
      return cut(img, src);
    }

    constructor(images) {
      this.coarse = false; // schwache Geräte: nur halb so viele Dunststufen, also seltener neue Fassungen
      this.images = images;
      this.cache = new Map();
      this.variants = new Map(); // Bildname → alle vorhandenen Fassungen
      this.half = new Map();
      this.frame = 0;
      this.baked = 0;
      this.warmQueue = [];
      this.warmed = new Set();
    }

    /** Dunstanteil 0..1 für eine Entfernung in Metern (gleiche Kurve wie im Boden-Shader). */
    fogAt(dist) {
      return 1 - Math.exp(-Math.max(0, dist - 6) / CLEAR_M);
    }

    /**
     * Passende Fassung eines Bildes.
     * @param key   Schlüssel in game.images
     * @param src   Ausschnitt [x, y, w, h] oder null für das ganze Bild
     * @param pxH   gewünschte Höhe in echten Bildschirmpixeln
     * @param fog   Dunstanteil 0..1
     */
    get(key, src, pxH, fog) {
      const img = this.images[key];
      if (!img) return null;
      const part = cut(img, src);
      const sh = part ? part[3] : img.height;
      // Größen in Stufen von √2, immer eine Spur größer als nötig
      const level = Math.max(0, Math.min(14, Math.floor(Math.log2(sh / Math.max(2, pxH)) * 2)));
      const mist = this.coarse ? Math.round(Math.min(1, fog) * FOG_STEPS * 0.5) * 2 : Math.round(Math.min(1, fog) * FOG_STEPS);
      if (level === 0 && mist === 0 && !src) return img;
      const name = src ? `${key}#${src[0]},${src[1]}` : key; // Ausschnitte und ganzes Bild getrennt halten
      const id = `${name}|${level}|${mist}`;
      let hit = this.cache.get(id);
      if (!hit) {
        const spare = this.baked >= BAKES_PER_FRAME && this._nearest(name, level, mist);
        if (spare) {
          spare.used = this.frame;
          return spare.canvas;
        }
        this.baked++;
        hit = { name, level, mist, canvas: this._bake(name, img, part || [0, 0, img.width, img.height], 2 ** (-level / 2), mist / FOG_STEPS), used: 0 };
        this.cache.set(id, hit);
        if (!this.variants.has(name)) this.variants.set(name, new Set());
        this.variants.get(name).add(hit);
      }
      hit.used = this.frame;
      return hit.canvas;
    }

    /** Ähnlichste vorhandene Fassung für ein paar Bilder Wartezeit, oder null, wenn der Unterschied auffiele. */
    _nearest(name, level, mist) {
      let best = null;
      let least = Infinity;
      for (const hit of this.variants.get(name) || []) {
        const off = Math.abs(hit.level - level) * 1.5 + Math.abs(hit.mist - mist);
        if (off < least) {
          least = off;
          best = hit;
        }
      }
      return least <= (this.baked < BAKES_PER_FRAME + URGENT_BAKES ? 3.5 : 12) ? best : null;
    }

    /**
     * Bereitet ein Bild vor, das bald gebraucht wird. Der Browser entpackt es im Hintergrund und nicht erst in dem
     * Moment, in dem ein ganzer Bahnhof auf einmal aus dem Dunst auftaucht.
     */
    warm(key, src) {
      const name = src ? `${key}#${src[0]},${src[1]}` : key;
      if (this.warmed.has(name) || this.half.has(`${name}|1`) || !this.images[key]) return;
      this.warmed.add(name);
      this.warmQueue.push({ name, img: this.images[key], src: cut(this.images[key], src) });
    }

    _warmNext() {
      const next = this.warmQueue.shift();
      if (!next || !window.createImageBitmap) return;
      const { name, img, src } = next;
      const [x, y, w, h] = src || [0, 0, img.width, img.height];
      createImageBitmap(img, x, y, w, h).then((bitmap) => {
        if (!this.half.has(`${name}|1`)) this._halve(name, 1, bitmap, 0, 0, w, h);
        bitmap.close();
      }, () => {}); // dann wird es wie bisher beim ersten Zeichnen entpackt
    }

    _halve(name, k, from, sx, sy, sw, sh) {
      const canvas = makeCanvas(sw * 0.5, sh * 0.5);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(from, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const half = { name, canvas, used: this.frame };
      this.half.set(`${name}|${k}`, half);
      return half;
    }

    _bake(name, img, src, scale, fog) {
      // Schrittweise halbieren: jedes Pixel der Vorlage fließt ein, nichts wird übersprungen
      let from = img;
      let [sx, sy, sw, sh] = src;
      let k = 1;
      while (scale <= k * 0.5) {
        const half = this.half.get(`${name}|${k}`) || this._halve(name, k, from, sx, sy, sw, sh);
        half.used = this.frame;
        from = half.canvas;
        sx = sy = 0;
        sw = from.width;
        sh = from.height;
        k *= 0.5;
      }
      const out = makeCanvas(src[2] * scale, src[3] * scale);
      const ctx = out.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(from, sx, sy, sw, sh, 0, 0, out.width, out.height);
      if (fog > 0) {
        ctx.globalCompositeOperation = "source-atop";
        ctx.fillStyle = `rgba(${HAZE[0]}, ${HAZE[1]}, ${HAZE[2]}, ${fog})`;
        ctx.fillRect(0, 0, out.width, out.height);
      }
      return out;
    }

    /** Einmal pro Bild aufrufen: vergisst Fassungen, die lange nicht gebraucht wurden. */
    tick() {
      this.frame++;
      this.baked = 0;
      if (this.frame % WARM_EVERY === 0) this._warmNext();
      if (this.frame % 60 !== 0) return;
      for (const [id, hit] of this.cache) {
        if (this.frame - hit.used <= MAX_IDLE_FRAMES) continue;
        this.cache.delete(id);
        this.variants.get(hit.name).delete(hit);
        this._free(hit.canvas);
      }
      for (const [id, half] of this.half) {
        if (this.frame - half.used <= MAX_IDLE_HALVES) continue;
        this.half.delete(id);
        this.warmed.delete(half.name);
        this._free(half.canvas);
      }
    }

    /** Vergisst alle Fassungen eines Bildes, weil es neu gezeichnet wurde. */
    forget(name) {
      for (const [id, hit] of this.cache) if (hit.name === name) this.cache.delete(id);
      for (const [id, half] of this.half) if (half.name === name) this.half.delete(id);
      this.variants.delete(name);
    }

    /** Safari gibt den Speicher einer Zeichenfläche sonst erst viel später zurück. */
    _free(canvas) {
      canvas.width = canvas.height = 0;
    }
  }

  window.EisebahneSprites = SpriteBank;
})();
