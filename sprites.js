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
  const MAX_IDLE_FULL = 300; // Vorlagen in voller Größe brauchen am meisten Speicher
  const MAX_IDLE_SMALL = 900;
  const FREED_PER_TIDY = 12; // Auch Wegräumen kostet Zeit, darum nie alles auf einmal
  // Neue Fassungen je Bild: Mehr auf einmal gäbe einen Ruckler. Was warten kann, nimmt so lange die ähnlichste vorhandene
  const BAKES_PER_FRAME = 2;
  const URGENT_BAKES = 6; // zusätzlich für Fassungen, deren Ersatz sichtbar danebenläge
  // Diese Figuren sind plötzlich da und gleich groß im Bild: Was von ihnen fertig ist, bleibt für die ganze Fahrt
  const CAST = /^(goat|raven|pigeon|grandma|farmer|rollingPin|bicyclist)/;

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /** Safari gibt den Speicher einer Zeichenfläche sonst erst viel später zurück. */
  function free(sheet) {
    if (sheet.close) sheet.close();
    else sheet.width = sheet.height = 0;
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
      this.sheets = new Map(); // Bildname|Maßstab → entpackte Vorlage in ganzer, halber, viertel … Größe
      this.ordered = new Set(); // Vorlagen, die gerade im Hintergrund entpackt werden
      this.blank = makeCanvas(1, 1);
      this.frame = 0;
      this.baked = 0;
    }

    /** Wie viele Bilder noch entpackt werden. */
    get pending() {
      return this.ordered.size;
    }

    /** Dunstanteil 0..1 für eine Entfernung in Metern (gleiche Kurve wie im Boden-Shader). */
    fogAt(dist) {
      return 1 - Math.exp(-Math.max(0, dist - 6) / CLEAR_M);
    }

    /**
     * Passende Fassung eines Bildes. Ist noch nichts davon entpackt, für kurze Zeit eine durchsichtige Fläche.
     * @param key   Schlüssel in game.images
     * @param src   Ausschnitt [x, y, w, h] oder null für das ganze Bild
     * @param pxH   gewünschte Höhe in echten Bildschirmpixeln
     * @param fog   Dunstanteil 0..1
     */
    get(key, src, pxH, fog) {
      const img = this.images[key];
      if (!img) return null;
      const part = cut(img, src);
      const [w, h] = part ? [part[2], part[3]] : [img.width, img.height];
      // Größen in Stufen von √2, immer eine Spur größer als nötig
      const level = Math.max(0, Math.min(14, Math.floor(Math.log2(h / Math.max(2, pxH)) * 2)));
      const mist = this.coarse ? Math.round(Math.min(1, fog) * FOG_STEPS * 0.5) * 2 : Math.round(Math.min(1, fog) * FOG_STEPS);
      const name = src ? `${key}#${src[0]},${src[1]}` : key; // Ausschnitte und ganzes Bild getrennt halten
      // Die ganze Größe ist erst ab Stufe 1 nötig. Bestellt wird sie etwas früher, damit sie bis dahin da ist
      const full = level < 4 || this._isDrawn(img) ? this._sheet(name, img, part, 1) : null;
      if (full && level === 0 && mist === 0) return full.canvas;
      const id = `${name}|${level}|${mist}`;
      let hit = this.cache.get(id);
      if (!hit) {
        const half = full ? null : this._sheet(name, img, part, 0.5);
        const ready = full || (half && level > 1);
        const spare = (!ready || this.baked >= BAKES_PER_FRAME) && this._nearest(name, level, mist, !ready);
        if (spare) {
          spare.used = this.frame;
          return spare.canvas;
        }
        if (!ready) return half ? half.canvas : this.blank;
        this.baked++;
        hit = { name, level, mist, canvas: this._bake(name, full, w, h, 2 ** (-level / 2), mist / FOG_STEPS), used: 0 };
        this.cache.set(id, hit);
        if (!this.variants.has(name)) this.variants.set(name, new Set());
        this.variants.get(name).add(hit);
      }
      hit.used = this.frame;
      return hit.canvas;
    }

    /** Ähnlichste vorhandene Fassung für ein paar Bilder Wartezeit, oder null, wenn der Unterschied auffiele (any: egal wie sehr). */
    _nearest(name, level, mist, any) {
      let best = null;
      let least = Infinity;
      for (const hit of this.variants.get(name) || []) {
        const off = Math.abs(hit.level - level) * 1.5 + Math.abs(hit.mist - mist);
        if (off < least) {
          least = off;
          best = hit;
        }
      }
      return any || least <= (this.baked < BAKES_PER_FRAME + URGENT_BAKES ? 3.5 : 12) ? best : null;
    }

    /** Ist schon irgendeine Fassung des Bildes da? Sonst liefert get nur eine durchsichtige Fläche. */
    shows(key) {
      const img = this.images[key];
      if (!img) return false;
      const { variants, sheets } = this;
      return this._isDrawn(img) || !!(variants.get(key) || {}).size || sheets.has(`${key}|1`) || sheets.has(`${key}|0.5`);
    }

    /** Lässt ein Bild entpacken, das bald gebraucht wird, bevor ein ganzer Bahnhof auf einmal aus dem Dunst auftaucht. */
    warm(key, src) {
      const img = this.images[key];
      if (!img || this._isDrawn(img)) return;
      this._sheet(src ? `${key}#${src[0]},${src[1]}` : key, img, cut(img, src), 0.5);
    }

    /** Ortsschilder sind selbst gezeichnete Flächen und müssen nicht entpackt werden. */
    _isDrawn(img) {
      return img instanceof HTMLCanvasElement;
    }

    /** Entpackte Vorlage in ganzer (1) oder halber (0.5) Größe. Fehlt sie noch, ist sie bestellt und kommt ein paar Bilder später. */
    _sheet(name, img, part, scale) {
      if (this._isDrawn(img)) return { canvas: img };
      const id = `${name}|${scale}`;
      const sheet = this.sheets.get(id);
      if (sheet) sheet.used = this.frame;
      else if (!this.ordered.has(id)) {
        this.ordered.add(id);
        window.EisebahneUnpack.open(img, part, scale).then((canvas) => {
          this.ordered.delete(id);
          if (this.sheets.has(id)) free(canvas); // inzwischen aus der ganzen Größe entstanden
          else this.sheets.set(id, { name, canvas, idle: scale === 1 ? MAX_IDLE_FULL : MAX_IDLE_SMALL, used: this.frame });
        });
      }
      return sheet;
    }

    _bake(name, full, w, h, scale, fog) {
      // Schrittweise halbieren: jedes Pixel der Vorlage fließt ein, nichts wird übersprungen
      let from = full && full.canvas;
      for (let k = 0.5; scale <= k; k *= 0.5) {
        const id = `${name}|${k}`;
        if (!this.sheets.has(id)) this.sheets.set(id, { name, canvas: this._scaled(from, from.width * 0.5, from.height * 0.5), idle: MAX_IDLE_SMALL });
        const sheet = this.sheets.get(id);
        sheet.used = this.frame;
        from = sheet.canvas;
      }
      const out = this._scaled(from, w * scale, h * scale);
      if (fog > 0) {
        const ctx = out.getContext("2d");
        ctx.globalCompositeOperation = "source-atop";
        ctx.fillStyle = `rgba(${HAZE[0]}, ${HAZE[1]}, ${HAZE[2]}, ${fog})`;
        ctx.fillRect(0, 0, out.width, out.height);
      }
      return out;
    }

    _scaled(from, w, h) {
      const canvas = makeCanvas(w, h);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(from, 0, 0, canvas.width, canvas.height);
      return canvas;
    }

    /** Einmal pro Bild aufrufen: vergisst Fassungen, die lange nicht gebraucht wurden. covered: Hinter dem Standbild eilt nichts. */
    tick(covered) {
      this.frame++;
      this.baked = covered ? -Infinity : 0;
      if (this.frame % 12 !== 0) return;
      let left = FREED_PER_TIDY;
      for (const [id, hit] of this.cache) {
        if (this.frame - hit.used <= MAX_IDLE_FRAMES || CAST.test(id)) continue;
        this.cache.delete(id);
        this.variants.get(hit.name).delete(hit);
        free(hit.canvas);
        if (--left === 0) return;
      }
      for (const [id, sheet] of this.sheets) {
        if (this.frame - sheet.used <= sheet.idle || CAST.test(id)) continue;
        this.sheets.delete(id);
        free(sheet.canvas);
        if (--left === 0) return;
      }
    }

    /** Vergisst alle Fassungen eines Bildes, weil es neu gezeichnet wurde. Ohne Namen: alles, weil die Grafikkarte es verloren hat. */
    forget(name) {
      for (const [id, hit] of this.cache) if (!name || hit.name === name) this.cache.delete(id);
      for (const [id, sheet] of this.sheets) if (!name || sheet.name === name) this.sheets.delete(id);
      if (name) this.variants.delete(name);
      else this.variants.clear();
    }
  }

  window.EisebahneSprites = SpriteBank;
})();
