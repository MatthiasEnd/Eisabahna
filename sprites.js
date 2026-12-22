/**
 * Bildvorrat für „Auf de schwäbsche Eisebahne“: verkleinerte, dunstige Fassungen aller Sprites.
 *
 * Ein 480 px hoher Baum, der 200 m entfernt nur 30 px misst, würde beim direkten Verkleinern flimmern.
 * Deshalb wird jede Größe einmal sauber vorgerechnet und gleich mit Dunst (Luftperspektive) eingefärbt.
 */
(function () {
  const { HAZE, CLEAR_M } = window.EisebahneConfig;
  const FOG_STEPS = 20;
  const MAX_IDLE_FRAMES = 300;

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  class SpriteBank {
    constructor(images) {
      this.images = images;
      this.cache = new Map();
      this.half = new Map();
      this.frame = 0;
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
      const sw = src ? src[2] : img.width;
      const sh = src ? src[3] : img.height;
      // Größen in Stufen von √2, immer eine Spur größer als nötig
      const level = Math.max(0, Math.min(14, Math.floor(Math.log2(sh / Math.max(2, pxH)) * 2)));
      const mist = Math.round(Math.min(1, fog) * FOG_STEPS);
      if (level === 0 && mist === 0 && !src) return img;
      const name = src ? `${key}#${src[0]},${src[1]}` : key; // Ausschnitte und ganzes Bild getrennt halten
      const id = `${name}|${level}|${mist}`;
      let hit = this.cache.get(id);
      if (!hit) {
        hit = { canvas: this._bake(name, img, src || [0, 0, img.width, img.height], 2 ** (-level / 2), mist / FOG_STEPS), used: 0 };
        this.cache.set(id, hit);
      }
      hit.used = this.frame;
      return hit.canvas;
    }

    _bake(name, img, src, scale, fog) {
      // Schrittweise halbieren: jedes Pixel der Vorlage fließt ein, nichts wird übersprungen
      let from = img;
      let [sx, sy, sw, sh] = src;
      let k = 1;
      while (scale <= k * 0.5) {
        const id = `${name}|${k}`;
        let c = this.half.get(id);
        if (!c) {
          c = makeCanvas(sw * 0.5, sh * 0.5);
          const cctx = c.getContext("2d");
          cctx.imageSmoothingQuality = "high";
          cctx.drawImage(from, sx, sy, sw, sh, 0, 0, c.width, c.height);
          this.half.set(id, c);
        }
        from = c;
        sx = sy = 0;
        sw = c.width;
        sh = c.height;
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
      if (this.frame % 60 !== 0) return;
      for (const [id, hit] of this.cache) {
        if (this.frame - hit.used > MAX_IDLE_FRAMES) this.cache.delete(id);
      }
    }
  }

  window.EisebahneSprites = SpriteBank;
})();
