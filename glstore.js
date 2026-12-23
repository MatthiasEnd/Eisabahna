/**
 * Bildvorrat auf der Grafikkarte, für glpaint.js.
 *
 * Kleine Bilder liegen gemeinsam auf großen Seiten (Atlas), damit viele Dinge in einem Zug gezeichnet werden können.
 * Jedes Bild bekommt einmal verkleinerte Fassungen (Mipmaps), aus denen die Grafikkarte selbst die passende wählt. Neue Größen
 * und Dunststufen muss deshalb niemand mehr ausrechnen. Entpackt wird im Hintergrund, hochgeladen nur wenig je Bild.
 */
(function () {
  const { HAZE, CLEAR_M } = window.EisebahneConfig;
  const PAGE_W = 2048;
  const PAGE_H = 2048; // Seiten einzelner Orte sind halb so hoch
  const LEVELS = 5;
  const PAD = 1 << (LEVELS - 1); // Rand um jedes Bild, damit sich Nachbarn auch in der kleinsten Fassung nicht mischen
  const ATLAS_MAX = [980, 660]; // größere Bilder bekommen eine eigene Textur
  const IDLE_MS = 7000; // so lange unbenutzt, dann wird der Platz frei
  const FOG_STEPS = 64;
  // Bilder, die nur an einem Ort der Strecke vorkommen: Jeder Ort hat eigene Seiten. Liegt er hinter uns, werden sie frei
  const PLACES = [
    ["stuegert", /^(hbf|site(?!Gravel))/],
    ["ulm", /^(uhf|platform(?!Lamp)|station[CV]|square|hall|ulm)/],
    ["biberach", /^(biberach|bb[A-Z]|spa|sauna|guest)/],
    ["durlesbach", /^(db[A-Z]|reute)/],
    ["meckebeure", /^mb(?!Beam)[A-Z]/]
  ];

  // Was am Streckenrand wild durcheinander steht, liegt zusammen mit den Schatten auf einer Seite: So reicht dafür meist ein Zug
  const FIELD = /^(pine|tree|bush|berries|grassTuft|meadow|hay|pole|hedge|juniper|rock|farm$|forest|village|windmill|siteGravel|sheep)/;
  const groupOf = (key, image) => {
    const place = PLACES.find(([, names]) => names.test(key));
    if (place) return place[0];
    return FIELD.test(key) || (image instanceof HTMLCanvasElement && image.width <= 256) ? "field" : "base";
  };

  class TextureStore {
    constructor(gl) {
      this.gl = gl;
      this.pages = [];
      this.whole = new WeakMap(); // Bild oder Zeichenfläche → Eintrag
      this.parts = new WeakMap(); // Bild → Ausschnitt → Eintrag
      this.big = new Set(); // Einträge mit eigener Textur
      this.queue = [];
      this.arrived = [];
      this.opening = 0;
      this.frame = 0;
      this.now = performance.now();
      this.scratch = [0, 1].map(() => document.createElement("canvas").getContext("2d", { willReadFrequently: true }));
      const white = document.createElement("canvas");
      white.width = white.height = 16;
      const c = white.getContext("2d");
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 16, 16);
      this.white = this.entry(white, null, "").handles[0];
    }

    /** Wie viele Bilder noch auf dem Weg zur Grafikkarte sind. */
    get pending() {
      return this.queue.length + this.arrived.length + this.opening;
    }

    /** Eintrag für ein Bild oder einen Ausschnitt [x, y, w, h] davon. Zeichenflächen sind sofort da, Bilder etwas später. */
    entry(image, src, key) {
      let known = this.whole;
      let id = image;
      if (src) {
        known = this.parts.get(image);
        if (!known) this.parts.set(image, (known = new Map()));
        id = `${src[0]},${src[1]}`;
      }
      let e = known.get(id);
      if (!e) {
        const width = src ? src[2] : image.width;
        const height = src ? src[3] : image.height;
        e = { image, src, width, height, group: groupOf(key || "", image), state: "new", page: null, tex: null, used: 0, u: 0, v: 0, du: 0, dv: 0 };
        e.handles = [{ entry: e, width, height, fog: 0 }];
        known.set(id, e);
      }
      if (e.state === "new") {
        if (image instanceof HTMLCanvasElement) this._upload(e, image);
        else {
          e.state = "waiting";
          this.queue.push(e);
        }
      }
      return e;
    }

    /** Eintrag samt Dunstanteil. Je Dunststufe gibt es nur ein Objekt, damit nichts weggeräumt werden muss. */
    handle(image, src, key, fog) {
      const e = this.entry(image, src, key);
      const step = Math.round(Math.min(1, Math.max(0, fog)) * FOG_STEPS);
      return e.handles[step] || (e.handles[step] = { entry: e, width: e.width, height: e.height, fog: step / FOG_STEPS });
    }

    touch(e) {
      e.used = this.now;
      if (e.page) e.page.used = this.now;
      else if (e.state === "waiting") e.wanted = this.now; // wird gerade gezeichnet: kommt zuerst dran
    }

    /** Einmal pro Bild: entpackt und lädt hoch, bis die Zeit budget (ms) verbraucht ist. */
    tick(budget) {
      this.frame++;
      this.now = performance.now();
      while (this.opening < 4 && this.queue.length) this._open(this._next());
      const end = performance.now() + budget;
      while (this.arrived.length && performance.now() < end) {
        const { e, bitmap } = this.arrived.shift();
        this._upload(e, bitmap);
        if (bitmap.close) bitmap.close();
      }
      if (this.frame % 120 === 0) this._tidy();
    }

    _next() {
      let at = 0;
      for (let i = 1; i < this.queue.length; i++) if ((this.queue[i].wanted || 0) > (this.queue[at].wanted || 0)) at = i;
      return this.queue.splice(at, 1)[0];
    }

    _open(e) {
      this.opening++;
      const done = (bitmap) => {
        this.opening--;
        this.arrived.push({ e, bitmap });
      };
      const [x, y, w, h] = (e.src || [0, 0, e.image.width, e.image.height]).map(Math.round);
      const direct = () => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d").drawImage(e.image, x, y, w, h, 0, 0, w, h);
        done(c);
      };
      if (!window.createImageBitmap) direct();
      else createImageBitmap(e.image, x, y, w, h).then(done, direct);
    }

    _upload(e, source) {
      const w = source.width;
      const h = source.height;
      e.state = "ready";
      if (w <= ATLAS_MAX[0] && h <= ATLAS_MAX[1]) this._intoAtlas(e, source, w, h);
      else this._ownTexture(e, source, w, h);
    }

    _params(max) {
      const { gl } = this;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (max) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, max);
      const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 2); // schräge Wände bleiben scharf
    }

    _bind(tex) {
      const { gl } = this;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    }

    _ownTexture(e, source, w, h) {
      const { gl } = this;
      e.tex = gl.createTexture();
      this._bind(e.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      this._params(0);
      Object.assign(e, { page: null, u: 0, v: 0, du: 1 / w, dv: 1 / h, used: this.now });
      this.big.add(e);
    }

    _intoAtlas(e, source, w, h) {
      const { gl } = this;
      const bw = Math.ceil((w + PAD * 2) / PAD) * PAD;
      const bh = Math.ceil((h + PAD * 2) / PAD) * PAD;
      const [page, x, y] = this._place(bw, bh, e.group);
      this._bind(page.tex);
      let from = null;
      for (let level = 0; level < LEVELS; level++) {
        const c = this.scratch[level % 2];
        const cw = bw >> level;
        const ch = bh >> level;
        c.canvas.width = cw; // leert die Fläche zugleich
        c.canvas.height = ch;
        if (level === 0) {
          // Rand: die äußersten Bildpunkte nach außen fortgesetzt, sonst bekämen Wände helle Fugen
          const right = bw - PAD - w;
          const below = bh - PAD - h;
          c.drawImage(source, 0, 0, w, 1, PAD, 0, w, PAD);
          c.drawImage(source, 0, h - 1, w, 1, PAD, PAD + h, w, below);
          c.drawImage(source, 0, 0, 1, h, 0, PAD, PAD, h);
          c.drawImage(source, w - 1, 0, 1, h, PAD + w, PAD, right, h);
          c.drawImage(source, PAD, PAD);
        } else c.drawImage(from, 0, 0, cw, ch);
        gl.texSubImage2D(gl.TEXTURE_2D, level, x >> level, y >> level, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas);
        from = c.canvas;
      }
      page.entries.push(e);
      page.used = this.now;
      Object.assign(e, { page, tex: page.tex, u: (x + PAD) / PAGE_W, v: (y + PAD) / page.h, du: 1 / PAGE_W, dv: 1 / page.h });
    }

    /** Freier Platz auf einer Seite. Gesucht wird entlang der „Skyline“ der schon belegten Fläche die tiefste passende Lücke. */
    _place(w, h, group) {
      const fit = (page) => {
        const line = page.skyline; // Stücke [x, Breite, Höhe] von links nach rechts
        let best = null;
        for (let i = 0; i < line.length; i++) {
          const x = line[i][0];
          if (x + w > PAGE_W) break;
          let y = 0;
          for (let k = i; k < line.length && line[k][0] < x + w; k++) y = Math.max(y, line[k][2]);
          if (y + h <= page.h && (!best || y < best[1])) best = [x, y];
        }
        if (!best) return null;
        const [x, y] = best;
        const next = [];
        for (const [at, wide, high] of line) {
          if (at < x) next.push([at, Math.min(wide, x - at), high]);
          if (at + wide > x + w) next.push([Math.max(at, x + w), at + wide - Math.max(at, x + w), high]);
        }
        next.push([x, w, y + h]);
        page.skyline = next.sort((p, q) => p[0] - q[0]);
        return [page, x, y];
      };
      for (const page of this.pages) {
        const spot = page.group === group && fit(page);
        if (spot) return spot;
      }
      const tall = PLACES.some(([place]) => place === group) ? PAGE_H / 2 : PAGE_H;
      let page = this.pages.find((p) => !p.group && p.h === tall);
      if (!page) {
        const { gl } = this;
        page = { tex: gl.createTexture(), h: tall };
        this._bind(page.tex);
        gl.texStorage2D(gl.TEXTURE_2D, LEVELS, gl.RGBA8, PAGE_W, tall);
        this._params(LEVELS - 1);
        this.pages.push(page);
      }
      Object.assign(page, { group, entries: [], skyline: [[0, PAGE_W, 0]], used: this.now });
      return fit(page);
    }

    /** Gibt frei, was lange nicht zu sehen war. Kommt es wieder, wird es erneut geladen. */
    _tidy() {
      for (const page of this.pages) {
        if (!PLACES.some(([place]) => place === page.group) || this.now - page.used <= IDLE_MS) continue;
        for (const e of page.entries) Object.assign(e, { state: "new", page: null, tex: null });
        Object.assign(page, { group: null, entries: [] });
      }
      // Zwei leere Seiten bleiben für den nächsten Bahnhof liegen
      const spare = this.pages.filter((p) => !p.group).slice(2);
      for (const page of spare) this.gl.deleteTexture(page.tex);
      if (spare.length) this.pages = this.pages.filter((p) => !spare.includes(p));
      for (const e of this.big) {
        if (this.now - e.used <= IDLE_MS) continue;
        this.gl.deleteTexture(e.tex);
        this.big.delete(e);
        Object.assign(e, { state: "new", tex: null });
      }
    }
  }

  /** Gleiche Schnittstelle wie SpriteBank in sprites.js, nur dass die Grafikkarte die Arbeit macht. */
  class GLBank {
    constructor(images, store) {
      this.images = images;
      this.store = store;
    }

    fogAt(dist) {
      return 1 - Math.exp(-Math.max(0, dist - 6) / CLEAR_M);
    }

    get(key, src, pxH, fog) {
      const img = this.images[key];
      return img ? this.store.handle(img, window.EisebahneSprites.cut(img, src), key, fog) : null;
    }

    warm(key, src) {
      const img = this.images[key];
      if (img) this.store.entry(img, window.EisebahneSprites.cut(img, src), key);
    }

    tick() {} // macht der Painter
    forget() {}
  }

  window.EisebahneGLStore = { TextureStore, GLBank, HAZE };
})();
