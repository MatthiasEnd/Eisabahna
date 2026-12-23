/**
 * Kupferstich-Canvas-Renderer für „Auf de schwäbsche Eisebahne“
 *
 * Zeichnet das Bild von hinten nach vorne: Himmel, Albpanorama, Boden (ground.js) und danach alle
 * Kulissen, Hindernisse, Zug und Ziege streng nach Entfernung sortiert. Positionen kommen immer aus world.js.
 */
(function () {
  const { ASSET_MANIFEST, PLAYER_Z, WAGON_Z, GOAT_DIST, HAZE, LAP_DISTANCE, TOSS_WINDUP, TOSS_FOLLOW } = window.EisebahneConfig;

  // cask.webp in Objekt-Einheiten: Bildhöhe, sichtbare Länge und halbe Dicke des Fasses
  const CASK_IMG_H = 162;
  const CASK_LEN = CASK_IMG_H * 0.82;
  const CASK_RADIUS = CASK_IMG_H * 0.3;
  // Das große Fass: so viel größer steht es auf dem Gleis und hält es das Bäurle
  const BARREL_SIZE = 1.57;
  const BARREL_HELD = 1.19;
  const { SPECS, BRIDGE_OPENING, GROUNDS, FAR_M, HILL_FAR_M, POLE_GAP_M, TURN_ANGLE, smooth, clamp, lerp } = window.EisebahneWorldSpecs;
  const Site = window.EisebahneSite;
  const Donau = window.EisebahneDonau;
  const Train = window.EisebahneTrain;
  const Sheep = window.EisebahneSheep;

  // Bilder, die nicht zur Landschaft gehören und jederzeit auftauchen können: Sie sind immer entpackt
  const CAST = Object.keys(ASSET_MANIFEST).filter((key) => /^(goat|raven|grandma|farmer|rollingPin|bicyclist|brezel|hay$|cask|suitcase|buffer_stop|smoke|cloud)/.test(key));
  const HAZE_RGB = HAZE.join(", ");
  const SIGN_KEY = (name) => `sign:${name}`;
  const BRIDGE_SHADOW_M = 5;

  // Lichtstimmung über eine Runde: Morgen in Schtuegert bis Abendrot in Meckebeure
  const LIGHT = [
    { at: 0.0, mul: [255, 250, 240], sun: [255, 236, 196], glow: 0.26, dusk: 0 },
    { at: 0.13, mul: [255, 255, 252], sun: [255, 246, 222], glow: 0.12, dusk: 0 },
    { at: 0.4, mul: [255, 254, 246], sun: [255, 240, 204], glow: 0.14, dusk: 0 },
    { at: 0.6, mul: [255, 241, 214], sun: [255, 212, 140], glow: 0.32, dusk: 0.3 },
    { at: 0.75, mul: [255, 224, 188], sun: [255, 172, 96], glow: 0.5, dusk: 0.9 },
    { at: 0.82, mul: [250, 216, 190], sun: [252, 164, 108], glow: 0.48, dusk: 1 },
    { at: 0.895, mul: [214, 206, 218], sun: [232, 164, 136], glow: 0.3, dusk: 0.85 },
    { at: 0.955, mul: [246, 228, 214], sun: [255, 206, 168], glow: 0.4, dusk: 0.35 },
    { at: 1.0, mul: [255, 250, 240], sun: [255, 236, 196], glow: 0.26, dusk: 0 }
  ];

  class EisebahneRenderer {
    constructor(game) {
      this.game = game;
      this.bank = new window.EisebahneSprites(game.images);
      this.warmed = new Set(); // Bilder, die prepare() schon weitergegeben hat
      this.ground = new window.EisebahneGround();
      this.props = new window.EisebahneProps.PropPainter(this);
      this.lake = new window.EisebahneBodensee(this);
      this._paintOnce();
      this.queue = [];
      this.queueLen = 0;
      this.frame = 0;
      this.gl = null; // Zeichenweg über die Grafikkarte (glpaint.js), siehe useGL
      this.glBlocked = window.location.protocol === "file:"; // direkt geöffnet darf die Grafikkarte keine Bilddateien lesen
      this.glLosses = 0;
      // Hat die Grafikkarte alles verloren, etwa weil das Handy lange im Hintergrund war, entsteht alles Gezeichnete neu
      game.canvas.addEventListener("contextrestored", () => {
        game._resize();
        this.bank.forget();
        this._paintOnce();
        this.repaintSigns();
      });
    }

    /** Was nur einmal gezeichnet und dann aufgehoben wird. */
    _paintOnce() {
      this.mist = new window.EisebahneMist(this);
      this.softShadow = this._createSoftShadow();
      this.shimmers = new Map();
      this.redGoats = new Map();
      this.dust = null;
    }

    // --- Zeichenweg über die Grafikkarte ------------------------------------------------------
    /** Schaltet den Weg über die Grafikkarte ein oder aus. Bis alle Bilder dort liegen, bleibt der 2D-Weg zu sehen. */
    useGL(on, trusted = false) {
      if (on === !!this.gl || (on && this.glBlocked)) return;
      if (!on) {
        this.gl.canvas.remove();
        this.gl = null;
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.className = "gl-canvas";
      canvas.setAttribute("aria-hidden", "true");
      try {
        const painter = new window.EisebahneGL.Painter(canvas, trusted);
        const ground = new window.EisebahneGround(painter.gl);
        if (ground.failed) throw new Error("Boden-Shader");
        ground.maxScale = this.ground.maxScale;
        ground.sharpness = this.ground.sharpness;
        const bank = new window.EisebahneGL.GLBank(this.game.images, painter.store);
        this.gl = { canvas, painter, ground, bank, props: new window.EisebahneGL.GLPropPainter(this), live: false, calm: 0, warmed: new Set() };
      } catch (e) {
        console.warn("Weiter ohne Grafikkarte:", e.message);
        this.glBlocked = true;
        return;
      }
      canvas.addEventListener("webglcontextlost", () => {
        if (!this.gl || this.gl.canvas !== canvas) return;
        this.useGL(false);
        // Passiert meist nur, wenn das Spiel länger im Hintergrund war
        if (++this.glLosses < 4) setTimeout(() => this.useGL(true, trusted), 1500);
      });
      this.game.canvas.after(canvas);
    }

    setGround(maxScale, sharpness) {
      for (const ground of [this.ground, this.gl && this.gl.ground]) if (ground) Object.assign(ground, { maxScale, sharpness });
    }

    /** Während des Ladens: lässt fertig geladene Bilder gleich entpacken und bringt sie, wenn die Grafikkarte zeichnet, auch dorthin. */
    prepare() {
      const { gl } = this;
      const { bank, warmed } = gl || this;
      for (const key of Object.keys(this.game.images)) {
        if (warmed.has(key)) continue;
        warmed.add(key);
        if (key === "grass" || key === "stones") continue; // braucht nur der Boden-Shader
        if (!gl && (key === "sky" || key === "hillsFar")) continue; // stehen in jedem Bild und werden direkt gezeichnet
        const cuts = Object.values(SPECS).filter((s) => s.img === key && s.src);
        for (const spec of cuts) (Array.isArray(spec.frames) ? spec.frames : [spec.src]).forEach((src) => bank.warm(key, src));
        if (!cuts.length || key === "hay") bank.warm(key, null);
      }
      if (gl) gl.painter.store.tick(8, 8);
    }

    _paintGL(dry) {
      const { gl, game } = this;
      const { painter, canvas } = gl;
      if (canvas.width !== game.canvas.width || canvas.height !== game.canvas.height) {
        canvas.width = game.canvas.width;
        canvas.height = game.canvas.height;
      }
      const flat = { bank: this.bank, props: this.props, ground: this.ground };
      Object.assign(this, { bank: gl.bank, props: gl.props, ground: gl.ground });
      painter.dry = dry;
      painter.begin(game.dpr);
      try {
        this._warmUp();
        this._paint(painter);
      } finally {
        painter.end();
        Object.assign(this, flat);
      }
    }

    /** Lässt die Bilder von Bauwerken, die gleich in Sicht kommen, im Voraus entpacken. */
    _warmUp() {
      if (this.frame % 15 !== 0) return;
      const { world } = this.game;
      for (const key of CAST) this.bank.warm(key, null);
      for (const s of world.structures) {
        if (GROUNDS.includes(s.kind) || s.kind === "sign" || s.S - world.S > (s.far || FAR_M) + 70) continue;
        if (s.kind === "prop") this.props.imagesOf(s).forEach((key) => this.bank.warm(key, null));
        else {
          const spec = SPECS[s.kind === "bridge" ? "bridgeArch" : s.kind];
          if (!spec.frames) this.bank.warm(spec.img, spec.src);
        }
      }
    }

    /** Weicher Lichtschein als fertiges Bild. stops: [Ort 0..1, Farbe] */
    _shimmer(name, stops) {
      let c = this.shimmers.get(name);
      if (!c) {
        c = document.createElement("canvas");
        c.width = c.height = 128;
        const s = c.getContext("2d");
        const glow = s.createRadialGradient(64, 64, 6, 64, 64, 64);
        for (const [at, color] of stops) glow.addColorStop(at, color);
        s.fillStyle = glow;
        s.fillRect(0, 0, 128, 128);
        this.shimmers.set(name, c);
      }
      return c;
    }

    _createSoftShadow() {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const sctx = c.getContext("2d");
      const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 63);
      grad.addColorStop(0, "rgba(26, 20, 12, 0.62)");
      grad.addColorStop(0.55, "rgba(26, 20, 12, 0.34)");
      grad.addColorStop(1, "rgba(26, 20, 12, 0)");
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
      return c;
    }

    _shadow(ctx, x, y, rx, ry, alpha = 1) {
      const before = ctx.globalAlpha;
      ctx.globalAlpha = before * alpha;
      ctx.drawImage(this.softShadow, x - rx, y - ry, rx * 2, ry * 2);
      ctx.globalAlpha = before;
    }

    /** Rote Silhouette der Ziege, blitzt beim Treffer kurz über ihr auf. Wird im Hintergrund vorbereitet, bis dahin null. */
    _redGoat(key) {
      const img = this.game.images[key];
      if (!img || this.redGoats.has(key)) return this.redGoats.get(key);
      this.redGoats.set(key, null);
      window.EisebahneUnpack.open(img, null, 0.5).then((half) => {
        const c = document.createElement("canvas");
        c.width = half.width;
        c.height = half.height;
        const rctx = c.getContext("2d");
        rctx.drawImage(half, 0, 0);
        rctx.globalCompositeOperation = "source-atop";
        rctx.fillStyle = "#b43c2d";
        rctx.fillRect(0, 0, c.width, c.height);
        this.redGoats.set(key, c);
      });
      return null;
    }

    /** Warmer Schein um eine Laterne. */
    _lampGlow(ctx, x, y, radius, time) {
      const { dusk } = this.light;
      const r = radius * lerp(1, 1.5, dusk) * (0.92 + 0.08 * Math.sin(time * 7.3));
      const before = ctx.globalAlpha;
      ctx.globalAlpha = before * clamp(0.5 + 0.4 * dusk, 0, 1);
      ctx.drawImage(Site.lampGlow(), x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = before;
    }

    /** Bild in passender Auflösung und mit Dunst für die Entfernung dist. */
    _img(key, height, dist) {
      return this.bank.get(key, null, height * this.game.dpr, this.bank.fogAt(dist));
    }

    /**
     * Ein Bild zeichnen. covered: Das Standbild verdeckt gerade alles, es geht nur um die Vorbereitung.
     * Liefert true, sobald die Szene vollständig und flüssig zu zeigen ist.
     */
    render(ctx, covered = false) {
      const g = this.game;
      const { gl } = this;
      this.frame++;
      this.light = this._lightAt(g.mode === "title" ? 0.12 : g.lapDistance / LAP_DISTANCE);

      this.mist.update(g.world);
      this.lake.update(g.world);
      this.bank.coarse = g.quality.simple;

      if (gl) {
        try {
          if (this._renderGL(gl, covered)) return true;
          if (covered) return false;
        } catch (e) {
          console.warn("Weiter ohne Grafikkarte:", e.message);
          this.glBlocked = true;
          this.useGL(false);
        }
      }
      this.bank.tick(covered);
      this._warmUp();
      this._paint(ctx);
      return this.frame > 12 && !this.bank.pending;
    }

    /** Liefert false, solange noch Bilder auf dem Weg zur Grafikkarte sind. */
    _renderGL(gl, covered) {
      const { store } = gl.painter;
      if (covered) store.tick(24, 8);
      else store.tick(3, 4);
      if (!gl.live) {
        // Zeichnet zur Probe, damit alle nötigen Bilder unterwegs sind. Ist keins mehr offen, übernimmt die Grafikkarte
        if (this.frame % 4 === 0) this._paintGL(true);
        gl.calm = store.pending ? 0 : gl.calm + 1;
        if (gl.calm > 8) {
          gl.live = true;
          gl.canvas.classList.add("live");
        }
      }
      if (gl.live) this._paintGL(false);
      return gl.live;
    }

    _paint(ctx) {
      const g = this.game;
      const v = g.world.view;
      ctx.save();
      this._drawSky(ctx);
      this.mist.drawSky(ctx, v);
      this._drawSkyRavens(ctx);
      this._drawGround(ctx);

      this._collect();
      let goatDrawn = false;
      for (let i = 0; i < this.queueLen; i++) {
        const q = this.queue[i];
        if (!goatDrawn && q.d <= GOAT_DIST) {
          this._drawRope(ctx);
          this._drawGoat(ctx);
          goatDrawn = true;
        }
        this[q.draw](ctx, q);
      }
      if (!goatDrawn) {
        this._drawRope(ctx);
        this._drawGoat(ctx);
      }

      this._drawParticles(ctx);
      if (g.mode === "finale" || g.mode === "ended") this._drawFinaleHead(ctx);
      this.mist.drawVeil(ctx, v);
      this._drawLight(ctx, v);
      this._drawPopups(ctx);
      ctx.restore();
    }

    _lightAt(u) {
      const t = ((u % 1) + 1) % 1;
      let i = 0;
      while (i < LIGHT.length - 2 && LIGHT[i + 1].at <= t) i++;
      const a = LIGHT[i];
      const b = LIGHT[i + 1];
      const f = smooth(0, 1, (t - a.at) / (b.at - a.at));
      return {
        mul: a.mul.map((x, k) => Math.round(lerp(x, b.mul[k], f))),
        sun: a.sun.map((x, k) => Math.round(lerp(x, b.sun[k], f))),
        glow: lerp(a.glow, b.glow, f),
        dusk: lerp(a.dusk, b.dusk, f)
      };
    }

    // --- Himmel & Ferne -----------------------------------------------------------------------
    /** Zeichnet ein Panorama gespiegelt aneinandergereiht, damit es in jeder Blickrichtung weitergeht. */
    _drawPanorama(ctx, img, src, x, y, w, h) {
      const v = this.game.world.view;
      const left = x - w * 0.5;
      const first = Math.floor(-left / w);
      for (let k = first; left + k * w < v.w; k++) {
        const x0 = left + k * w;
        if (k % 2 === 0) {
          ctx.drawImage(img, src[0], src[1], src[2], src[3], x0, y, w + 0.5, h);
        } else {
          ctx.save();
          ctx.translate(x0 + w, y);
          ctx.scale(-1, 1);
          ctx.drawImage(img, src[0], src[1], src[2], src[3], 0, 0, w + 0.5, h);
          ctx.restore();
        }
      }
    }

    _drawSky(ctx) {
      const g = this.game;
      const v = g.world.view;
      const pan = g.world.panX;
      const sky = g.images.sky;
      let skyW = TURN_ANGLE * v.focal;
      if (sky) {
        // Der vergilbte Papierrand links und rechts bleibt draußen, sonst sähe man die Spiegelnaht
        const rim = sky.width * 0.035;
        const src = [rim, 0, sky.width - rim * 2, sky.height];
        const least = ((v.horizonY + 30) / src[3]) * src[2]; // sonst reicht der Himmel nicht bis zum oberen Rand
        // Die große Kurve dreht genau um ganze Himmelsbilder weiter, so geht danach die Sonne wieder in Fahrtrichtung auf
        const turn = TURN_ANGLE * v.focal;
        const w = turn / clamp(Math.round(turn / Math.max(v.w * 1.12, least)), 1, Math.max(1, Math.floor(turn / least)));
        skyW = w;
        const h = (src[3] / src[2]) * w;
        this._drawPanorama(ctx, sky, src, v.cx + pan, v.horizonY + h * 0.035 - h, w, h);
      } else {
        ctx.fillStyle = "#d9d3bd";
        ctx.fillRect(0, 0, v.w, v.horizonY + 2);
      }

      // Lose Wolken in verschiedenen Höhen: tief = fern = langsam
      for (const c of g.clouds) {
        const img = g.images[c.key];
        if (!img) continue;
        const w = c.width * v.focal;
        const x = v.cx + pan + c.az * v.focal;
        const h = (img.height / img.width) * w;
        if (x + w * 0.5 < 0 || x - w * 0.5 > v.w) continue;
        ctx.globalAlpha = c.alpha;
        ctx.drawImage(this.bank.get(c.key, null, h * g.dpr, 0), x - w * 0.5, v.horizonY - c.el * v.focal - h * 0.5, w, h);
      }
      ctx.globalAlpha = 1;

      // Sonnenglut über dem Horizont
      const { sun, glow } = this.light;
      const r = v.focal * 0.62;
      // In jedem Himmelsbild steht eine Sonne. In der großen Kurve geht die eine links weg, während rechts die nächste kommt
      const first = Math.ceil((-r - v.cx - pan) / skyW);
      for (let k = first; v.cx + pan + k * skyW < v.w + r; k++) {
        const x = v.cx + pan + k * skyW;
        const halo = ctx.createRadialGradient(x, v.horizonY, 0, x, v.horizonY, r);
        halo.addColorStop(0, `rgba(${sun}, ${(glow * 1.2).toFixed(3)})`);
        halo.addColorStop(0.45, `rgba(${sun}, ${(glow * 0.5).toFixed(3)})`);
        halo.addColorStop(1, `rgba(${sun}, 0)`);
        ctx.fillStyle = halo;
        ctx.fillRect(x - r, Math.max(0, v.horizonY - r), r * 2, Math.min(r, v.horizonY) + 1);
      }

      this.lake.draw(ctx, v, g.worldTime, this.light);
      const hills = g.images.hillsFar;
      if (hills) {
        // Albtrauf: so hoch, als stünde er wenige Kilometer entfernt. Sein Fuß versinkt hinter den Feldern.
        const h = v.focal * 0.142;
        const w = (hills.width / hills.height) * h;
        const top = v.horizonY - h * 0.95;
        this.lake.maskHills(ctx, v, top, v.horizonY + 2 - top, g.dpr, (c) => {
          this._drawPanorama(c, hills, [0, 0, hills.width, hills.height], v.cx + pan, v.horizonY + h * 0.06 - h, w, h);
          // Luftperspektive: die Berge verblassen zum Horizont hin
          const veil = c.createLinearGradient(0, top, 0, v.horizonY + 1);
          veil.addColorStop(0, `rgba(${HAZE_RGB}, 0)`);
          veil.addColorStop(0.25, `rgba(${HAZE_RGB}, 0.22)`);
          veil.addColorStop(0.75, `rgba(${HAZE_RGB}, 0.5)`);
          veil.addColorStop(1, `rgba(${HAZE_RGB}, 0.94)`);
          c.fillStyle = veil;
          c.fillRect(0, top, v.w, v.horizonY + 2 - top);
        });
      }
    }

    _drawSkyRavens(ctx) {
      const g = this.game;
      if (!g.skyRavens || !g.skyRavens.length) return;

      // Von fern nach nah sortieren für saubere Tiefenstaffelung
      const sorted = [...g.skyRavens].sort((a, b) => a.depth - b.depth);
      for (const r of sorted) {
        const frameIdx = r.state === "glide" ? r.glideFrame : Math.floor(r.flapPhase) % 4;
        const key = g.images[`ravenSide${frameIdx}`] ? `ravenSide${frameIdx}` : "ravenSide0";
        const src = g.images[key];
        if (!src) continue;

        const { x, y, scale, baseW } = this._skyRavenPose(r.xNorm, r.yNorm, r.yOffset, r.depth);
        const dw = baseW * scale;
        const dh = (src.height / src.width) * dw;
        ctx.save();
        // Atmosphärische Tiefe: ferne Raben weicher & blasser im Himmelsdunst, nahe Raben knackig dunkel
        ctx.globalAlpha = 0.52 + r.depth * 0.46;
        ctx.translate(x, y);
        if (r.dir < 0) ctx.scale(-1, 1);
        ctx.rotate(r.pitch);
        ctx.drawImage(this.bank.get(key, null, dh * g.dpr, 0), -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
      }
    }

    _skyRavenPose(xNorm, yNorm, yOffset, depth) {
      const v = this.game.world.view;
      const scale = 0.34 + depth * 0.66;
      return { x: xNorm * v.w, y: v.horizonY * yNorm + yOffset * scale, scale, baseW: Math.min(v.w * 0.062, 54) };
    }

    _drawGround(ctx) {
      const g = this.game;
      const v = g.world.view;
      if (ctx.isGL) {
        if (this.ground.render(g.world, g.images, g.dpr, g.worldTime)) ctx.drawTexture(this.ground.target, 0, v.horizonY, v.w, v.h - v.horizonY);
      } else if (this.ground.render(g.world, g.images, g.dpr, g.worldTime)) {
        ctx.drawImage(this.ground.canvas, 0, v.horizonY, v.w, v.h - v.horizonY);
      } else {
        this.ground.draw2D(ctx, g.world, g.images, this.bank, { dpr: g.dpr, detail: g.quality.detail });
      }
    }

    // --- Tiefensortierung ---------------------------------------------------------------------
    _push(draw, d, item, spec, x) {
      let q = this.queue[this.queueLen];
      if (!q) {
        q = { draw: "", d: 0, item: null, spec: null, x: 0 };
        this.queue[this.queueLen] = q;
      }
      this.queueLen++;
      q.draw = draw;
      q.d = d;
      q.item = item;
      q.spec = spec;
      q.x = x;
    }

    _collect() {
      const g = this.game;
      const world = g.world;
      const cam = world.S - GOAT_DIST;
      this.queue.length = Math.max(this.queue.length, this.queueLen);
      this.queueLen = 0;

      for (const [chunks, far] of [[world.hillChunks, HILL_FAR_M], [world.chunks, FAR_M]]) {
        for (const items of chunks.values()) {
          for (const it of items) {
            const d = it.S - cam;
            if (d < 1.6 || d > far) continue;
            const spec = SPECS[it.kind];
            this._push("_drawScenery", d, it, spec, world.lateral(it.side, it.off, spec, it.size));
          }
        }
      }
      for (const s of world.structures) {
        if (GROUNDS.includes(s.kind)) continue; // nur das Gelände, die Bauteile stehen einzeln in der Liste
        const d = (s.to || s.S) - cam; // lange Körper zählen ab ihrem fernen Ende, sonst verdecken sie Dinge neben sich
        if (d < (s.kind === "bridge" ? 2 - BRIDGE_SHADOW_M : 1.6) || d > Math.max(FAR_M, s.far || 0)) continue;
        this._push(s.kind === "bridge" ? "_drawBridge" : "_drawStructure", d, s, null, 0);
      }
      for (const e of g.entities) {
        // Raben im Sturzflug kommen aus dem Himmel und fliegen immer VOR Waggon und Brücke
        const d = e.kind === "raven" ? Math.min(world.distOf(e.z), world.wagonDist - 0.1) : world.distOf(e.z);
        this._push("_drawEntity", d, e, null, 0);
      }
      for (const p of g.steam) this._push("_drawSteam", p.S - cam, p, null, 0);

      this.mist.collect(world);

      const wagonDist = world.wagonDist;
      for (let i = Train.CARS + 1; i >= 1; i--) this._push("_drawTrainCar", wagonDist + i * Train.PITCH, i, null, 0);
      this._push("_drawWagon", wagonDist, null, null, 0);

      // Nur der belegte Teil wird sortiert, der Rest der Liste ist Vorrat
      const spare = this.queue.splice(this.queueLen);
      this.queue.sort((a, b) => b.d - a.d);
      this.queue.push(...spare);
    }

    _drawMistBank(ctx, q) {
      this.mist.drawBank(ctx, q.item, q.d);
    }

    _drawMistWisp(ctx, q) {
      this.mist.drawWisp(ctx, q.item, q.d);
    }

    // --- Landschaft ---------------------------------------------------------------------------
    _drawScenery(ctx, q) {
      const g = this.game;
      const world = g.world;
      const v = world.view;
      const { item, spec, d } = q;
      const p = world.project(q.x, d);
      const h = spec.h * item.size * p.px;
      const w = spec.w * item.size * p.px;
      if (h < (g.quality.simple ? 3 : 1.2) || p.x + w < 0 || p.x - w > v.w) return;

      const far = spec.hill ? HILL_FAR_M : FAR_M;
      let alpha = 1 - smooth(far * 0.8, far * 0.985, d);
      // Hügel sind Fernkulissen: kämen sie größer als gemalt ins Bild, lösen sie sich vorher sanft auf
      if (spec.hill) alpha *= 1 - smooth(1.1, 1.75, h / spec.src[3]);
      if (alpha <= 0.01) return;
      const src = spec.frames ? spec.frames[Sheep.frameAt(g.worldTime, item.phase)] : spec.src;
      // Im Nebel verblasst jedes Ding als Ganzes. Sonst verschluckten die Schwaden nur den Fuß, und der Rest schwebte
      const img = this.bank.get(spec.img, src, h * g.dpr, Math.max(this.bank.fogAt(d), this.mist.fogAt(d)));
      if (!img) return;
      ctx.globalAlpha = alpha;

      if (spec.hooves && d < 90) this._hoofShadows(ctx, spec, item, p, w, h);
      if (spec.shadow && d < 90) {
        const rx = w * spec.shadow;
        this._shadow(ctx, p.x, p.y, rx, Math.max(1, (rx * v.camH) / d) * 1.1, 0.75);
      }

      const ax = item.flip < 0 ? 1 - spec.ax : spec.ax;
      const foot = (spec.foot || 0) * h;
      const sway = spec.sway && d < 45 ? Math.sin(g.worldTime * 1.3 + item.phase) * spec.sway : 0;
      if (item.flip > 0 && !sway) {
        ctx.drawImage(img, p.x - w * ax, p.y - h + foot, w, h);
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (sway) ctx.rotate(sway);
        if (item.flip < 0) ctx.scale(-1, 1);
        ctx.drawImage(img, -w * spec.ax, -h + foot, w, h);
        ctx.restore();
      }
      if (item.kind === "pole") this._drawPoleFoot(ctx, p, d);
      if (item.kind === "pole") this._drawWires(ctx, item, spec, d, alpha);
      ctx.globalAlpha = 1;
    }

    /** Schatten eines Tiers: weich unter dem Bauch, kräftig unter jedem Huf. */
    _hoofShadows(ctx, spec, item, p, w, h) {
      const left = p.x - w * 0.5;
      const top = p.y - h * (1 - spec.foot);
      const at = (x) => left + w * (item.flip < 0 ? 1 - x : x);
      this._shadow(ctx, at(0.62), p.y, w * 0.46, h * 0.1, 0.75);
      for (const [x, y] of spec.hooves) this._shadow(ctx, at(x), top + h * y, w * 0.085, h * 0.03);
    }

    /** Telegrafenleitung von diesem Mast zum nächsten, der näher an der Kamera steht. */
    /** Kieshaufen am Fuß eines Masts: Er verdeckt die Schnittkante, der Mast steckt sichtbar im Boden. */
    _drawPoleFoot(ctx, p, d) {
      if (d > 110) return;
      const h = 0.42 * p.px;
      const img = this._img("siteGravel", h, d);
      if (!img) return;
      const w = (img.width / img.height) * h;
      ctx.drawImage(img, p.x - w * 0.5, p.y - h * 0.62, w, h);
    }

    _drawWires(ctx, item, spec, d, alpha) {
      const world = this.game.world;
      const next = d - POLE_GAP_M;
      if (next < -POLE_GAP_M * 0.8 || !world.hasPole(item.S - POLE_GAP_M)) return;
      const x = world.lateral(item.side, item.off, spec, 1);
      const near = Math.max(1.3, next);
      const top = spec.h * 0.9;
      const fade = alpha * (1 - smooth(70, 170, d));
      if (fade <= 0.02) return;
      ctx.strokeStyle = `rgba(48, 39, 28, ${(fade * 0.62).toFixed(3)})`;
      for (const off of [-0.98, 0.98]) {
        const a = world.project(x + off, d, top);
        const b = world.project(x + off, near, top);
        const m = world.project(x + off, (d + near) * 0.5, top - 0.42);
        ctx.lineWidth = clamp(0.016 * a.px, 0.5, 2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        // Kontrollpunkt so, dass die Kurve in Feldmitte wirklich durch den Durchhang läuft
        const t = (1 / d - 1 / m.d) / (1 / d - 1 / near) || 0.5;
        const k = 2 * t * (1 - t);
        ctx.quadraticCurveTo(
          (m.x - (1 - t) * (1 - t) * a.x - t * t * b.x) / k,
          (m.y - (1 - t) * (1 - t) * a.y - t * t * b.y) / k,
          b.x,
          b.y
        );
        ctx.stroke();
      }
    }

    _drawBridge(ctx, q) {
      const g = this.game;
      const world = g.world;
      const v = world.view;
      const spec = SPECS.bridgeArch;
      const img = g.images.bridgeArch;
      if (!img) return;
      const p = world.project(0, q.d);
      const wM = (v.edgeM * 2 + 0.7) / BRIDGE_OPENING;
      const hM = Math.max((spec.src[3] / spec.src[2]) * wM, 7.9); // Der Waggon muss immer drunter durchpassen
      const w = wM * p.px;
      const h = hM * p.px;
      const alpha = 1 - smooth(FAR_M * 0.8, FAR_M * 0.98, q.d);
      ctx.globalAlpha = alpha;

      // Schatten der Brücke liegt auf dem Boden: hinter dem Bogen, unter ihm und ein Stück davor
      if (q.d < 90) {
        const back = world.project(0, q.d + BRIDGE_SHADOW_M);
        const near = world.project(0, Math.max(1.2, q.d - 2));
        const yAt = (d) => clamp((world.project(0, Math.max(1.2, d)).y - back.y) / (near.y - back.y), 0, 1);
        const reach = wM * 0.3;
        const shade = ctx.createLinearGradient(0, back.y, 0, near.y);
        shade.addColorStop(0, "rgba(28, 22, 14, 0)");
        shade.addColorStop(yAt(q.d + 2.4), "rgba(28, 22, 14, 0.3)");
        shade.addColorStop(yAt(q.d + 0.6), "rgba(28, 22, 14, 0.3)");
        shade.addColorStop(1, "rgba(28, 22, 14, 0)");
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.moveTo(back.x - reach * back.px, back.y);
        ctx.lineTo(back.x + reach * back.px, back.y);
        ctx.lineTo(near.x + reach * near.px, near.y);
        ctx.lineTo(near.x - reach * near.px, near.y);
        ctx.closePath();
        ctx.fill();
      }
      if (q.d < 1.6) {
        ctx.globalAlpha = 1;
        return; // Der Bogen selbst ist schon hinter der Kamera
      }
      const baked = this.bank.get("bridgeArch", spec.src, h * g.dpr, this.bank.fogAt(q.d));
      ctx.drawImage(baked, p.x - w * 0.5, p.y - h, w, h * 1.004);
      ctx.globalAlpha = 1;
    }

    /** Bahnhof, Ortsschild oder Wahrzeichen an fester Stelle der Strecke. */
    _drawStructure(ctx, q) {
      const g = this.game;
      const world = g.world;
      const { item, d } = q;
      const alpha = 1 - smooth(item.far * 0.72, item.far, d);
      if (alpha <= 0.01) return;
      if (item.kind === "prop") {
        this.props.draw(ctx, item, item.S - (world.S - GOAT_DIST), alpha);
        return;
      }

      if (item.kind === "sign") {
        const img = this._stationSign(item.name);
        const hM = 2.2 * lerp(0.66, 1, clamp((world.view.spread - 0.42) / 0.58, 0, 1)); // im Hochformat kleiner, damit der Name ganz ins Bild passt
        const wM = (img.width / img.height) * hM;
        const p = world.project(item.side * (world.view.edgeM + item.off + wM * 0.5), d);
        const h = hM * p.px;
        const w = wM * p.px;
        ctx.globalAlpha = alpha;
        const baked = this.bank.get(SIGN_KEY(item.name), null, h * g.dpr, this.bank.fogAt(d));
        ctx.drawImage(baked || img, p.x - w * 0.5, p.y - h, w, h);
        ctx.globalAlpha = 1;
        return;
      }

      const spec = SPECS[item.kind];
      if (spec.line) {
        Donau.drawAfloat(this, ctx, item, d, alpha); // schwimmt auf dem Fluss
        return;
      }
      const size = item.size || 1;
      // x: fester Abstand der Bildmitte vom Gleis, für Gruppen, die auf jedem Bildschirm zusammenbleiben müssen
      const x = item.side * (item.x ?? world.view.edgeM + item.off * world.view.spread + spec.w * size * 0.5);
      const p = world.project(x, d);
      const h = spec.h * size * p.px;
      const w = spec.w * size * p.px;
      if (p.x + w < 0 || p.x - w > world.view.w) return;
      const sight = d * (item.haze ?? 1); // haze < 1: Wahrzeichen, die auch weit weg klar zu sehen sein sollen
      const src = spec.frameAt ? spec.frames[spec.frameAt(g.worldTime, item.phase)] : spec.src;
      const img = this.bank.get(spec.img, src, h * g.dpr, this.bank.fogAt(sight));
      if (!img) return;
      ctx.globalAlpha = alpha;
      if (spec.shadow) this._shadow(ctx, p.x, p.y - (item.y || 0) * p.px, w * 0.56, Math.max(1, (w * 0.4 * world.view.camH) / d), 0.7);
      ctx.save();
      ctx.translate(p.x, p.y + (spec.foot || 0) * h - (item.y || 0) * p.px); // foot: Schattenstreifen unterhalb der Bodenlinie
      if (item.flip < 0) ctx.scale(-1, 1);
      if (spec.frameAt) {
        const [lean, breath] = spec.sway(g.worldTime, item.phase);
        ctx.translate(0, -(spec.foot || 0) * h);
        ctx.transform(1, 0, lean, breath, 0, 0);
        ctx.translate(0, (spec.foot || 0) * h);
      }
      if (item.onSite) {
        const part = (key, height) => this._img(key, height, sight);
        Site.drawBehind(ctx, spec, item, w, h, g.worldTime, part);
        ctx.drawImage(img, -w * 0.5, -h, w, h);
        (spec.drawFront || Site.drawFront)(ctx, spec, item, w, h, g.worldTime, part, g.images.smoke, this.light.dusk);
      } else {
        ctx.drawImage(img, -w * 0.5, -h, w, h);
        if (spec.rotor) this._drawRotor(ctx, spec.rotor, item, w, h, d);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    /** Drei Flügel und die Nabe eines Windrads. Der Rotor steht leicht schräg zum Betrachter, daher die Stauchung. */
    _drawRotor(ctx, rotor, item, w, h, d) {
      const { hub, tip, root, width, nose } = rotor;
      const blade = this._img("windmillBlade", (tip - root) * h, d);
      const cap = this._img("windmillNose", nose[1] * h, d);
      if (!blade || !cap) return;
      const turn = this.game.worldTime * 0.62 + item.phase;
      ctx.save();
      ctx.translate((hub[0] - 0.5) * w, (hub[1] - 1) * h);
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.scale(0.93, 1);
        ctx.rotate(turn + (i * Math.PI * 2) / 3);
        ctx.drawImage(blade, -width * 0.5 * h, -tip * h, width * h, (tip - root) * h);
        ctx.restore();
      }
      ctx.drawImage(cap, -nose[0] * 0.5 * h, -nose[1] * 0.5 * h, nose[0] * h, nose[1] * h);
      ctx.restore();
    }

    /** Emailleschild mit Stationsnamen auf zwei Holzpfosten. */
    _stationSign(name) {
      const images = this.game.images;
      const key = SIGN_KEY(name);
      if (images[key]) return images[key];
      const c = document.createElement("canvas");
      c.width = 520;
      c.height = 400;
      const s = c.getContext("2d");
      s.lineWidth = 5;
      s.strokeStyle = "#2a2118";
      for (const x of [70, 424]) {
        s.fillStyle = "#6d5238";
        s.fillRect(x, 20, 26, 378);
        s.strokeRect(x, 20, 26, 378);
        s.fillStyle = "rgba(36, 28, 21, 0.28)";
        s.fillRect(x + 16, 22, 8, 374);
      }
      // Kleine Kieshaufen am Fuß, damit die Pfosten im Boden stecken
      if (images.siteGravel) for (const x of [83, 437]) s.drawImage(images.siteGravel, x - 62, 340, 124, 60);
      const plate = images.stationSign;
      if (plate) s.drawImage(plate, 4, 48, 512, 146);
      else {
        s.fillStyle = "#efe7d0";
        s.fillRect(6, 50, 508, 142);
        s.strokeRect(6, 50, 508, 142);
      }
      s.fillStyle = "#24384a";
      s.textAlign = "center";
      s.textBaseline = "middle";
      let size = 70;
      do s.font = `800 ${(size -= 2)}px Cinzel, Georgia, serif`;
      while (s.measureText(name).width > 430 && size > 24);
      s.fillText(name, 260, 123);
      if (plate) images[key] = c;
      return c;
    }

    /** Die Schrift kam erst nach den Schildern an oder die Schilder gingen verloren: Beim nächsten Zeichnen entstehen sie neu. */
    repaintSigns() {
      const { images } = this.game;
      for (const key of Object.keys(images)) {
        if (!key.startsWith("sign:")) continue;
        delete images[key];
        this.bank.forget(key);
      }
    }

    // --- Zug ----------------------------------------------------------------------------------
    /** Fahrzeuge vor dem letzten Waggon: in Kurven schaut der Rest des Zuges seitlich hervor. */
    _drawTrainCar(ctx, q) {
      this._drawTrainPart(ctx, q.item > Train.CARS ? "trainLoco" : "trainCar", q.d);
    }

    _drawTrainPart(ctx, name, d) {
      const prop = name + Train.sideInView(this.game.world, d);
      this.props.draw(ctx, { prop, side: 1, centered: true, S: 0 }, d, 1);
    }

    _drawWagon(ctx) {
      const g = this.game;
      const m = g._wagonMetrics();
      const { dh, dw } = m;

      this._drawTrainPart(ctx, "trainTail", g.world.wagonDist);
      ctx.save();
      ctx.translate(m.x, m.y);
      this._shadow(ctx, 0, -dh * 0.004, dh * 0.4, dh * 0.066, 1);

      const img = g.images.wagon;
      if (img) {
        ctx.drawImage(this._img("wagon", dh, 6), -dw * 0.5, m.top, dw, dh);
        this._drawWindowGuests(ctx, m);
        // Schlusslaterne glüht in der Abendstimmung
        if (this.light.dusk > 0.02) {
          const lx = -dw * 0.004;
          const ly = m.top + dh * 0.566;
          const pulse = 0.9 + Math.sin(g.worldTime * 3.1) * 0.06;
          const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, dh * 0.3 * pulse);
          glow.addColorStop(0, `rgba(255, 96, 60, ${(0.6 * this.light.dusk).toFixed(3)})`);
          glow.addColorStop(0.35, `rgba(255, 90, 50, ${(0.22 * this.light.dusk).toFixed(3)})`);
          glow.addColorStop(1, "rgba(255, 90, 50, 0)");
          ctx.fillStyle = glow;
          ctx.fillRect(lx - dh * 0.32, ly - dh * 0.32, dh * 0.64, dh * 0.64);
        }
      }
      ctx.restore();
    }

    /** Bäurle mit Pfeife oder wütende Oma im Fenster des letzten Waggons. */
    _drawWindowGuests(ctx, m) {
      const g = this.game;
      if (g.mode === "finale" || g.mode === "ended") return;
      const { dh, dw } = m;
      const u = dh / 168;
      const gm = g.grandma;
      const gmKey = gm && gm.thrown && g.images.grandma2 ? "grandma2" : "grandma";
      const gmImg = g.images[gmKey];

      if (gm && gm.active && gmImg) {
        const sillY = m.winY + m.winH;
        // Nur an der unteren Fensterkante clippen, damit Kopf & erhobenes Nudelholz frei herausragen!
        ctx.save();
        ctx.beginPath();
        ctx.rect(-dw * 0.65, -dh * 1.8, dw * 1.3, sillY + dh * 1.8);
        ctx.clip();

        const t = gm.timer;
        const inU = Math.min(1, t / 0.28);
        // Federndes easeOutBack beim Hochschnellen
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const popIn = 1 + c3 * Math.pow(inU - 1, 3) + c1 * Math.pow(inU - 1, 2);
        const outU = Math.min(1, Math.max(0, (gm.dur - t) / 0.34));
        const pop = t < 0.35 ? popIn : 1 - Math.pow(1 - outU, 3);

        // 3-Phasen-Animation: Schimpfen (Zittern) -> Ausholen & Wurf-Schwung -> Hinterherschimpfen
        let rot = Math.sin(t * 26) * 0.085;
        let lungeScale = 1.0;
        if (t >= 0.62 && t < 0.85) {
          // Ausholen nach hinten/rechts
          const w = (t - 0.62) / 0.23;
          rot = w * 0.24;
          lungeScale = 1.0 + w * 0.06;
        } else if (t >= 0.85 && t < 1.1) {
          // Ruckartiger Abwurf-Schwung nach vorne
          const w = (t - 0.85) / 0.25;
          rot = 0.24 - Math.sin(w * Math.PI) * 0.46;
          lungeScale = 1.06 + Math.sin(w * Math.PI) * 0.1;
        }

        const gmh = m.winH * 2.25;
        const gmw = (gmImg.width / gmImg.height) * gmh;
        const hop = Math.abs(Math.sin(t * 15)) * 2.8 * u;
        const baseY = sillY + (1 - pop) * (gmh * 0.92) - hop;

        ctx.translate(0, baseY - gmh * 0.42);
        ctx.rotate(rot);
        ctx.scale(lungeScale, lungeScale);
        ctx.drawImage(this.bank.get(gmKey, null, gmh * g.dpr, 0), -gmw * 0.5, -gmh * 0.5, gmw, gmh);
        ctx.restore();
        return;
      }

      if (g.toss) {
        this._drawToss(ctx, m);
        return;
      }

      const f = g.farmer;
      const fImg = g.images.farmer;
      if (!f || !f.active || !fImg) return;
      const slideIn = Math.min(1, f.timer / 0.32);
      const slideOut = Math.min(1, Math.max(0, (f.dur - f.timer) / 0.32));
      const eased = 1 - Math.pow(1 - Math.min(slideIn, slideOut), 3);

      ctx.save();
      ctx.beginPath();
      ctx.rect(m.winX, m.winY, m.winW, m.winH);
      ctx.clip();
      const fh = m.winH * 1.18;
      const fw = (fImg.width / fImg.height) * fh;
      const sway = Math.sin(f.timer * 7.5) * 0.12;
      const hop = Math.abs(Math.sin(f.timer * 7.5)) * 2.2 * u;
      const baseY = m.winY + m.winH + (1 - eased) * (fh * 0.85) - hop;
      ctx.translate(0, baseY - fh * 0.34);
      ctx.rotate(sway);
      ctx.drawImage(this.bank.get("farmer", null, fh * g.dpr, 0), -fw * 0.5, -fh * 0.5, fw, fh);
      ctx.restore();
    }

    /** Bäurle stemmt ein Fass aus dem Fenster über den Kopf und wirft es aufs Gleis. */
    _drawToss(ctx, m) {
      const g = this.game;
      const img = g.images.farmer;
      const caskImg = g.images.cask;
      if (!img || !caskImg) return;
      const { cask, t, fromPeek } = g.toss;
      const u = m.dh / 168;
      const sill = m.winY + m.winH;
      const start = -TOSS_WINDUP;
      const rise = fromPeek ? 1 : smooth(start, start + 0.25, t);
      const lift = smooth(start + 0.12, -0.24, t); // Fass hoch über den Kopf
      const back = smooth(-0.26, -0.1, t) * (1 - smooth(-0.1, 0, t)); // Schwung holen
      const swing = smooth(-0.1, 0.12, t); // Oberkörper und Arme nach vorne
      const leave = smooth(TOSS_FOLLOW - 0.25, TOSS_FOLLOW, t);

      const fh = m.winH * lerp(1.18, 1.62, Math.min(smooth(start, -0.3, t), 1 - leave));
      const fw = (img.width / img.height) * fh;
      const bodyY = sill + (1 - rise + leave) * fh * 0.95 + (swing * (1 - leave) * 0.1 - back * 0.05) * fh;

      ctx.save();
      // Nur an der Fensterbank abschneiden, Hut und Arme ragen frei heraus
      ctx.beginPath();
      ctx.rect(-m.dw * 0.65, -m.dh * 1.8, m.dw * 1.3, sill + m.dh * 1.8);
      ctx.clip();
      ctx.drawImage(this.bank.get("farmer", null, fh * g.dpr, 0), -fw * 0.5, bodyY - fh * 0.9, fw, fh);

      // Fass in den Händen, solange es noch nicht fliegt
      const size = cask.kind === "barrel" ? BARREL_HELD : 1;
      const scale = this._caskScale(WAGON_Z) * size;
      const held = this._tossHold(m) + CASK_RADIUS * scale * (1 - 1 / size);
      const caskW = CASK_LEN * scale;
      const caskR = CASK_RADIUS * scale;
      const caskY = lerp(sill + caskR * 1.2, -held, lift) - back * 3 * u;
      const holding = !cask.flight;
      if (holding) {
        ctx.save();
        ctx.translate(0, caskY);
        ctx.rotate(Math.PI * 0.5 + Math.sin(t * 21) * 0.03);
        this._caskAt(ctx, scale, 6);
        ctx.restore();
      }

      // Arme: erst am Fass, nach dem Abwurf nach vorne unten gestreckt
      const handY = holding ? caskY + caskR * 0.72 : lerp(-held + caskR, sill - fh * 0.08, smooth(0, 0.16, t)) + leave * fh;
      const handX = holding ? caskW * 0.36 : lerp(caskW * 0.36, fw * 0.5, smooth(0, 0.16, t));
      for (const side of [-1, 1]) this._drawArm(ctx, side * fw * 0.43, bodyY - fh * 0.1, side * handX, handY, side, fh);
      ctx.restore();
    }

    /** Arm im Tuschestil: kurzer Ärmel, Unterarm und zupackende Hand. */
    _drawArm(ctx, x0, y0, x1, y1, side, fh) {
      const ex = (x0 + x1) * 0.5 + side * fh * 0.075; // Ellbogen
      const ey = y0 + (y1 - y0) * 0.42 + fh * 0.03;
      const ink = Math.max(0.7, fh * 0.014);
      const line = (color, w, ...pts) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
        ctx.stroke();
      };
      const wide = fh * 0.085;
      const sx = lerp(x0, ex, 0.75);
      const sy = lerp(y0, ey, 0.75);
      ctx.lineCap = ctx.lineJoin = "round";
      line("#2a1f18", wide + ink * 2, x0, y0, ex, ey, x1, y1);
      line("#b5835f", wide, x0, y0, ex, ey, x1, y1);
      line("rgba(232, 188, 150, 0.7)", wide * 0.35, ex - side * wide * 0.2, ey, x1 - side * wide * 0.2, y1);
      line("#1d1c19", wide * 1.45 + ink * 2, x0, y0, sx, sy);
      line("#3f3f38", wide * 1.45, x0, y0, sx, sy);
      // Finger greifen nach innen um das Fass
      line("#2a1f18", wide * 1.15 + ink * 2, x1, y1, x1 - side * wide * 0.7, y1 - wide * 0.25);
      line("#c08e69", wide * 1.15, x1, y1, x1 - side * wide * 0.7, y1 - wide * 0.25);
    }

    /** Höhe des Fasses über den Schienen, wenn das Bäurle es über dem Kopf hält (Pixel am Waggon). */
    _tossHold(m) {
      return -(m.winY + m.winH) + m.winH * 1.62 * 0.92 + CASK_RADIUS * this._caskScale(WAGON_Z) * 0.8;
    }

    _caskScale(z) {
      const g = this.game;
      return g._project(0, z).scale * g.world.view.entityScale;
    }

    /** Fass mit seiner Mitte im Ursprung zeichnen (ungedreht steht es aufrecht). */
    _caskAt(ctx, s, dist) {
      const img = this.game.images.cask;
      const dh = CASK_IMG_H * s;
      const dw = (img.width / img.height) * dh;
      ctx.drawImage(this._img("cask", dh, dist), -dw * 0.5, -dh * 0.511, dw, dh);
    }

    /** Dampf steht in der Landschaft: Der Zug fährt weiter, die Wölkchen ziehen über uns hinweg. */
    _drawSteam(ctx, q) {
      const g = this.game;
      const s = q.item;
      if (q.d < 3) return;
      const p = g.world.project(s.x, q.d, s.y);
      const t = 1 - s.life / s.maxLife;
      const r = s.r * p.px * (0.7 + t * 1.5);
      const alpha = s.alpha * Math.min(1, t * 9) * (1 - t) * smooth(s.near, s.near + 6, q.d);
      if (alpha <= 0.01) return;
      const src = g.images[s.key];
      if (!src) return;
      const h = r * 2;
      const w = (src.width / src.height) * h;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(s.rot);
      ctx.drawImage(this.bank.get(s.key, null, h * g.dpr, 0), -w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    }

    // --- Ziege & Seil -------------------------------------------------------------------------
    _getFinaleHeadPose() {
      const g = this.game;
      const f = g.finale;
      const gp = g._project(g.goat.laneX, PLAYER_Z);
      const wp = g._project(0, WAGON_Z);
      const gh = g._goatDrawHeight();
      const wh = g._wagonDrawHeight();

      const u = clamp((f.t - 0.12) / 0.7, 0, 1);
      const startY = gp.y - gh * 0.84;
      const endY = wp.y - wh * 0.58;
      const hx = gp.x + (wp.x - gp.x) * u;
      const hy = startY + (endY - startY) * u - Math.sin(u * Math.PI) * (g.h * 0.24);
      const hs = 1.0 - u * 0.42;
      return { hx, hy, hs, u, wp, gh, wh, endY };
    }

    _drawRope(ctx) {
      const g = this.game;
      const unit = g.world.view.unit;
      const wm = g._wagonMetrics();
      const wagonHookX = wm.x;
      const wagonHookY = wm.y - wm.dh * 0.16;

      let goatCollarX;
      let goatCollarY;
      let midX;
      let midY;

      if (g.mode === "finale" || g.mode === "ended") {
        // Das Seil reißt NICHT ab – es bleibt am abgerissenen Ziegenkopf befestigt!
        const hp = this._getFinaleHeadPose();
        goatCollarX = hp.hx;
        goatCollarY = hp.hy + 12 * hp.hs * unit;
        midX = (wagonHookX + goatCollarX) * 0.5 + Math.sin(g.worldTime * 7) * 6;
        midY = Math.max(wagonHookY, goatCollarY) + 18 + Math.sin(g.worldTime * 5) * 3;
      } else {
        const gp = g._project(g.goat.laneX, PLAYER_Z);
        const gh = g._goatDrawHeight();
        const m = g._goatMotion();

        // Verankerung sauber am roten Halsband unterhalb der Hörner (folgt auch Sprung & tiefem Slide!)
        const localCollarY = -gh * (m.collarFactor || 0.675) * m.scaleY;
        goatCollarX = gp.x + Math.sin(m.rot) * -localCollarY;
        goatCollarY = gp.y - m.totalY * unit + localCollarY * Math.cos(m.rot);

        midX = (wagonHookX + goatCollarX) * 0.5 + m.alt * 5 * unit;
        midY = (wagonHookY + goatCollarY) * 0.5 + (18 - m.air * 7 + Math.sin(g.worldTime * 6) * 1.6) * unit;
      }

      // Perspektivisch verjüngtes Hanfseil im feinen Kupferstich-Stil
      const segments = 18;
      const evalQuad = (t) => {
        const mt = 1 - t;
        return {
          x: mt * mt * wagonHookX + 2 * mt * t * midX + t * t * goatCollarX,
          y: mt * mt * wagonHookY + 2 * mt * t * midY + t * t * goatCollarY
        };
      };

      ctx.save();
      ctx.lineCap = "round";
      let prev = evalQuad(0);
      for (let i = 1; i <= segments; i++) {
        const t = i / segments;
        const cur = evalQuad(t);
        const wide = lerp(0.42, 1, t) * unit;

        // Feine Sepia-Tusche-Kontur
        ctx.strokeStyle = "rgba(36, 28, 21, 0.88)";
        ctx.lineWidth = Math.max(1.6, 4.8 * wide);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(cur.x, cur.y);
        ctx.stroke();

        // Gedämpfter Hanfseil-Kern
        ctx.strokeStyle = i % 2 === 0 ? "#bfa26a" : "#9c7e47";
        ctx.lineWidth = Math.max(0.8, 2.6 * wide);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(cur.x, cur.y);
        ctx.stroke();

        prev = cur;
      }
      ctx.restore();
    }

    _drawGoat(ctx) {
      const g = this.game;
      const unit = g.world.view.unit;
      const p = g._project(g.goat.laneX, PLAYER_Z);
      const gh = g._goatDrawHeight();
      const m = g._goatMotion();
      const lift = m.totalY * unit;

      const shadowScale = Math.max(0.38, 1.08 - m.totalY / 155);
      this._shadow(
        ctx,
        p.x,
        p.y + 3 * unit,
        gh * (0.33 + m.duckT * 0.14) * shadowScale * m.scaleX,
        gh * (0.092 + m.duckT * 0.024) * shadowScale,
        0.9
      );

      ctx.save();
      // Treffer: Nur das Böckle wackelt, die Kamera bleibt ruhig
      ctx.translate(p.x + g.bumpX * unit, p.y - lift);
      ctx.rotate(m.rot);
      ctx.scale(m.scaleX, m.scaleY);

      if (g.goat.invuln > 0 && Math.floor(g.worldTime * 9) % 2 === 0) {
        ctx.globalAlpha = 0.58;
      }

      const isFinale = g.mode === "finale" || g.mode === "ended";
      const key = !isFinale && g.images[m.frameKey] ? m.frameKey : "goat";
      const img = g.images[key];
      if (img) {
        const dw = (img.width / img.height) * gh;
        const sink = 6 * unit;
        const draw = (pic) => {
          if (!isFinale) {
            ctx.drawImage(pic, -dw * 0.5, -gh + sink, dw, gh);
          } else {
            const sy = pic.height * 0.31;
            const bodyH = gh * 0.69;
            ctx.drawImage(pic, 0, sy, pic.width, pic.height - sy, -dw * 0.5, -bodyH + sink, dw, bodyH);
          }
        };
        draw(this.bank.get(key, null, gh * g.dpr, 0));
        const red = this._redGoat(key);
        if (red && g.goat.flash > 0) {
          ctx.globalAlpha *= clamp(g.goat.flash / 0.3, 0, 1) * 0.5;
          draw(red);
        }
      }

      ctx.restore();
    }

    // --- Hindernisse & Sammelobjekte ----------------------------------------------------------
    _drawEntity(ctx, q) {
      const g = this.game;
      const e = q.item;
      const view = g.world.view;
      const dist = g.world.distOf(e.z);
      if (dist < 1.5) return;
      const p = g._project(e.lane, e.z);
      p.scale *= view.entityScale;
      const s = p.scale;

      // Seitenspuren tauchen weit vorne aus dem Dunst auf, auf dem Gleis kommt alles unter dem Waggon hervor
      let fade;
      if (e.kind === "raven") {
        fade = clamp((e.z - 0.04) / 0.08, 0, 1);
      } else if (e.type === "high_obstacle") {
        fade = clamp((e.z - WAGON_Z) / 0.06, 0, 1);
      } else if (e.lane === 0 && (e.kind === "cask" || e.kind === "barrel")) {
        fade = e.flight ? 1 : 0; // bis zum Abwurf hält es das Bäurle
      } else if (e.lane === 0) {
        fade = clamp((e.z - (WAGON_Z - 0.01)) / 0.08, 0, 1);
      } else {
        const born = e.bornDist || 64;
        fade = 1 - smooth(born * 0.8, born * 0.985, dist);
      }
      // Knapp an der Kamera vorbei: weich ausblenden statt riesig werden
      fade *= smooth(1.9, 2.9, dist);
      if (fade <= 0.01) return;

      ctx.save();
      ctx.globalAlpha = fade;
      if (e.kind === "raven") this._drawDivingRaven(ctx, e, p);
      else if (e.type === "high_obstacle") this._drawRollingPin(ctx, e, p);
      else {
        ctx.translate(p.x, p.y);
        if (e.type === "collect") this._drawCollectible(ctx, e, s, dist);
        else if (e.kind === "bicyclist") this._drawBicyclist(ctx, e, p, dist);
        else this._drawObstacle(ctx, e, s, dist);
      }
      ctx.restore();
    }

    _groundShadow(ctx, s, rx, dist, alpha) {
      const v = this.game.world.view;
      this._shadow(ctx, 0, 2 * s, rx * s, Math.max(1, (rx * s * v.camH) / dist) * 0.9, alpha);
    }

    _drawObstacle(ctx, e, s, dist) {
      const g = this.game;
      if (e.kind === "cask") {
        this._drawCask(ctx, e, s, dist);
        return;
      }
      if (e.kind === "barrel") {
        this._drawBarrel(ctx, e, s, dist);
        return;
      }
      this._groundShadow(ctx, s, e.kind === "buffer_stop" ? 96 : 76, dist, 1);
      const img = g.images[e.kind];
      if (!img) return;
      const dh = (e.kind === "buffer_stop" ? 200 : 152) * s;
      const dw = (img.width / img.height) * dh;
      // Transparente Unterkante ausgleichen (suitcase: 17.4%, buffer_stop: 14.3%) → fest am Boden!
      const groundSink = e.kind === "buffer_stop" ? dh * 0.165 : dh * 0.21;
      ctx.drawImage(this._img(e.kind, dh, dist), -dw * 0.5, -dh + groundSink, dw, dh);
    }

    /** Liegendes Fass: seitlich ruht es auf dem Boden, in der Mitte kommt es aus dem Waggonfenster geflogen. */
    _drawCask(ctx, e, s, dist) {
      const g = this.game;
      if (!g.images.cask) return;
      let up = 0; // Höhe über der Ruhelage
      let turn = 0;
      if (e.flight) {
        const { phase, u } = g._caskFlight(e);
        const hop = u * (1 - u) * 4;
        if (phase === 0) {
          const hand = this._tossHold(g._wagonMetrics()) / this._caskScale(WAGON_Z) - CASK_RADIUS;
          up = hand * (1 - u * u) + hop * 26;
          turn = Math.PI * 2 * u;
        } else if (phase < 3) {
          up = hop * (phase === 1 ? 40 : 12);
          turn = hop * (phase === 1 ? 0.2 : -0.07);
        }
      }
      const high = clamp(up / 220, 0, 1);
      this._groundShadow(ctx, s, 84 * (1 - high * 0.3), dist, 1 - high * 0.6);
      ctx.translate(0, -(CASK_RADIUS * 0.96 + up) * s);
      ctx.rotate(Math.PI * 0.5 + turn);
      this._caskAt(ctx, s, dist);
    }

    /** Großes Fass: überschlägt sich im Flug, kommt hochkant auf und wackelt kurz nach. */
    _drawBarrel(ctx, e, s, dist) {
      const g = this.game;
      if (!g.images.cask || !e.flight) return;
      const { phase, u } = g._caskFlight(e);
      const hop = u * (1 - u) * 4;
      let size = BARREL_SIZE;
      let turn = 0;
      let up = 0;
      if (phase === 0) {
        size = lerp(BARREL_HELD, BARREL_SIZE, smooth(0, 0.8, u));
        turn = -Math.PI * 1.5 * (1 - u); // von quer über dem Kopf bis aufrecht
        up = (this._tossHold(g._wagonMetrics()) / this._caskScale(WAGON_Z) - CASK_RADIUS) * (1 - u * u) + hop * 26;
      } else if (phase < 3) {
        up = hop * (phase === 1 ? 26 : 8);
        turn = hop * (phase === 1 ? 0.09 : -0.04);
      }
      const high = clamp(up / 220, 0, 1);
      this._groundShadow(ctx, s, 96 * (1 - high * 0.3), dist, 1 - high * 0.6);
      ctx.translate(0, -(CASK_LEN * 0.5 * size * 0.97 + up) * s);
      ctx.rotate(turn);
      this._caskAt(ctx, s * size, dist);
    }

    _drawCollectible(ctx, e, s, dist) {
      const g = this.game;
      const isHay = e.kind === "hay";
      const airH = (e.airHeight || 0) / g.world.view.entityScale; // auf schmalen Bildschirmen sind die Dinge kleiner, der Bock springt aber gleich hoch

      // Dezenter Bodenschatten (zeigt klar die Höhe der schwebenden Sprungbogen-Brezeln!)
      if (isHay) this._groundShadow(ctx, s, 66, dist, 0.8);
      else this._groundShadow(ctx, s, airH > 10 ? 30 : 26, dist, airH > 10 ? 0.62 : 0.42);

      const floatY = isHay
        ? -44 * s + Math.sin(e.bob) * 4 * s
        : Math.sin(e.bob) * 5 * s - (34 + airH) * s;
      ctx.translate(0, floatY);

      // Warmer Gold-Schimmer für Brezeln; grüngoldener Heil-Schimmer für Strohballen bei Kraft < 3
      if (dist < 40) {
        const pulse = 0.9 + Math.sin(g.worldTime * 4 + e.bob) * 0.08;
        const r = (isHay ? 70 : 52) * s * pulse;
        let glow;
        if (isHay && g.lives < 3) {
          glow = this._shimmer("heal", [[0, "rgba(218, 255, 182, 0.86)"], [0.5, "rgba(130, 196, 98, 0.44)"], [1, "rgba(130, 196, 98, 0)"]]);
        } else if (isHay) {
          glow = this._shimmer("hay", [[0, "rgba(255, 242, 182, 0.72)"], [0.52, "rgba(218, 188, 92, 0.34)"], [1, "rgba(218, 188, 92, 0)"]]);
        } else {
          glow = this._shimmer("brezel", [[0, "rgba(255, 240, 178, 0.88)"], [0.45, "rgba(232, 194, 96, 0.42)"], [1, "rgba(232, 194, 96, 0)"]]);
        }
        ctx.drawImage(glow, -r, -r, r * 2, r * 2);
      }

      const img = g.images[e.kind];
      if (!img) return;
      if (isHay) {
        const dh = 128 * s;
        const dw = (img.width / img.height) * dh;
        ctx.rotate(Math.PI * 0.5 + Math.sin(g.worldTime * 5 + e.z * 8) * 0.07);
        ctx.drawImage(this._img("hay", dh, dist), -dw * 0.5, -dh * 0.5, dw, dh);
      } else {
        const dh = 76 * s;
        const dw = (img.width / img.height) * dh;
        ctx.drawImage(this._img("brezel", dh, dist), -dw * 0.5, -dh * 0.5, dw, dh);
      }
    }

    _speedLines(ctx, s, xs, y0, y1, alpha) {
      ctx.strokeStyle = `rgba(36, 28, 21, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, 2.2 * s);
      ctx.lineCap = "round";
      for (const ox of xs) {
        ctx.beginPath();
        ctx.moveTo(ox * s, y0 * s);
        ctx.lineTo(ox * s * 0.72, y1 * s);
        ctx.stroke();
      }
    }

    _drawDivingRaven(ctx, e, p) {
      const g = this.game;
      const v = g.world.view;
      const s = p.scale;
      const flightU = clamp((e.z - 0.05) / (PLAYER_Z - 0.05), 0, 1.32);
      const clampedU = Math.min(1, flightU);
      const laneBlend = 1 - Math.pow(1 - clampedU, 2.15);

      // Startet exakt an der Position des abgedrehten Himmels-Raben und stürzt auf die Zielspur!
      const startDepth = e.startDepth !== undefined ? e.startDepth : 0.65;
      const start = this._skyRavenPose(
        e.startXNorm !== undefined ? e.startXNorm : 0.74,
        e.startYNorm !== undefined ? e.startYNorm : 0.28,
        0,
        startDepth
      );
      // Nach dem Angriff zieht er über die Kamera hinweg nach oben weg, statt den Blick zu verdecken
      const past = Math.max(0, flightU - 1);
      const climb = (0.7 + (past / 0.13) ** 1.5 * (v.camH - 0.4)) * p.px;
      const targetY = p.y - climb;
      ctx.globalAlpha *= 1 - smooth(0.04, 0.17, past);
      const curX = start.x + (p.x - start.x) * laneBlend;
      const diveCurve = Math.pow(clampedU, 1.32);
      const wingBob = Math.sin((e.flapPhase / 4) * Math.PI * 2) * (4 + clampedU * 5) * v.unit;
      const curY = start.y + (targetY - start.y) * diveCurve + wingBob;

      // Deutlicher Bodenschatten direkt auf der Zielspur (zeigt dem Spieler klar, wo der Rabe einschlägt!)
      const ground = Math.max(0.45, s);
      this._shadow(ctx, curX, p.y + 4 * s, (46 + clampedU * 46) * ground, (11 + clampedU * 10) * ground, (0.25 + clampedU * 0.75) * (1 - smooth(0, 0.08, past)));

      // Kino-Übergang:
      // 1) flightU < 0.10: Seitenansicht dreht ein (ravenSide)
      // 2) flightU < 0.20: ruhige Frontalansicht fixiert die Ziege (raven0..3)
      // 3) flightU >= 0.20: frecher Sturzflug mit Zwinker-/Schreigesicht (ravenAttack0..3)
      ctx.translate(curX, curY);
      if (clampedU > 0.22) this._speedLines(ctx, s, [-46, 0, 46], -24, -58, 0.28 * clampedU);

      const frameIdx = Math.floor(e.flapPhase) % 4;
      const startBaseW = start.baseW * start.scale;
      const pose = clampedU < 0.1 ? "ravenSide" : clampedU < 0.2 ? "raven" : "ravenAttack";
      const key = g.images[pose + frameIdx] ? pose + frameIdx : "raven0";
      const img = g.images[key];
      if (!img) return;
      // Flügelspannweite am Ende = ca. 80% EINER Spurbreite, damit der Rabe nur eine der drei Bahnen abdeckt
      const laneW = Math.abs(g._project(1, e.z).x - g._project(0, e.z).x);
      const endW = Math.min(265 * Math.max(0.58 * v.unit, s), laneW * 0.86);
      const dw = Math.max(startBaseW * 0.9, startBaseW + (endW - startBaseW) * Math.pow(clampedU, 1.32));
      const dh = (img.height / img.width) * dw;
      const bank = (p.x - start.x) * (1 - laneBlend) * 0.00055 + Math.sin(e.flapPhase * 1.6) * 0.04;
      ctx.rotate(clamp(bank, -0.24, 0.24));
      if (pose === "ravenSide" && e.startDir < 0) ctx.scale(-1, 1);
      ctx.drawImage(this.bank.get(key, null, dh * g.dpr, 0), -dw * 0.5, -dh * 0.5, dw, dh);
    }

    _drawRollingPin(ctx, e, p) {
      // Echter Wurf direkt aus der erhobenen Hand der Oma am Waggonfenster auf die Zielspur!
      const g = this.game;
      const s = p.scale;
      const unit = g.world.view.unit;
      const wm = g._wagonMetrics();
      const flightU = clamp((e.z - WAGON_Z) / (PLAYER_Z - WAGON_Z), 0, 1.35);
      const clampedU = Math.min(1, flightU);
      const laneBlend = 1 - Math.pow(1 - clampedU, 2.2);

      // Abwurfpunkt exakt an der erhobenen Hand der Oma (links oben über dem Waggonfenster)
      const handX = wm.x - wm.dh * 0.14;
      const handY = wm.y - wm.dh * 0.92;
      const targetY = p.y - 110 * s;
      const curX = handX + (p.x - handX) * laneBlend;
      const arcLift = Math.sin(clampedU * Math.PI) * 62 * unit * (0.45 + clampedU * 0.55);
      const curY = handY + (targetY - handY) * clampedU - arcLift + Math.max(0, flightU - 1) * 90 * unit;

      // Deutlicher Bodenschatten wandert unterhalb des fliegenden Nudelholzes mit
      this._shadow(ctx, curX, p.y + 4 * s, 78 * s, 19 * s, 0.85);

      // Wirbelndes Nudelholz mit voller 360°-Drehung & Kupferstich-Tempo-Strichen
      ctx.translate(curX, curY);
      this._speedLines(ctx, s, [-32, 0, 32], -16, -38, 0.36);
      const img = g.images.rollingPin;
      if (img) {
        const dw = (92 + clampedU * 104) * Math.max(0.55 * unit, s);
        const dh = (img.height / img.width) * dw;
        ctx.rotate(e.rot);
        ctx.drawImage(this.bank.get("rollingPin", null, dh * g.dpr, 0), -dw * 0.5, -dh * 0.5, dw, dh);
      }
    }

    _drawBicyclist(ctx, e, p, dist) {
      const g = this.game;
      const src = g.images.bicyclistBody;
      if (!src) return;

      const phase = e.pedalPhase || 0;
      const s = Math.sin(phase); // -1..+1 (180° gegenläufig für beide Beine)
      const dh = 262 * p.scale;
      const dw = (src.width / src.height) * dh;
      const bodyImg = this._img("bicyclistBody", dh, dist);
      const legL = g.images.bicyclistLegL && this._img("bicyclistLegL", dh, dist);
      const legR = g.images.bicyclistLegR && this._img("bicyclistLegR", dh, dist);

      // Bodenschatten unter Vorderrad & Pedalen
      this._groundShadow(ctx, p.scale, 72, dist, 0.95);

      // Wiegetritt (leichtes seitliches Wiegen + sanfte Gabelfederung synchron zum Tritt)
      const rock = s * 0.052;
      const bounce = Math.abs(s) * 3.2 * p.scale;

      ctx.save();
      ctx.translate(0, -bounce);
      ctx.rotate(rock);

      const topY = -dh + 6 * p.scale;
      const hipY = topY + dh * 0.584;

      // 1. Linkes Bein (Ausgangspose = unten; hebt & winkelt sich bei s -> +1 an)
      if (legL) {
        const liftL = (s + 1) * 0.5;
        const dyL = -liftL * dh * 0.085;
        const scaleYL = 1.03 - liftL * 0.22;
        const rotL = -liftL * 0.075;
        const hipXL = -dw * 0.16;

        ctx.save();
        ctx.translate(hipXL, hipY + dyL);
        ctx.rotate(rotL);
        ctx.scale(1, scaleYL);
        ctx.drawImage(legL, -dw * 0.5 - hipXL, topY - hipY, dw, dh);
        ctx.restore();
      }

      // 2. Rechtes Bein (Ausgangspose = oben; drückt & streckt sich bei s -> +1 nach unten)
      if (legR) {
        const pushR = (s + 1) * 0.5;
        const dyR = pushR * dh * 0.088;
        const scaleYR = 0.98 + pushR * 0.22;
        const rotR = (1 - pushR) * 0.065;
        const hipXR = dw * 0.16;

        ctx.save();
        ctx.translate(hipXR, hipY + dyR);
        ctx.rotate(rotR);
        ctx.scale(1, scaleYR);
        ctx.drawImage(legR, -dw * 0.5 - hipXR, topY - hipY, dw, dh);
        ctx.restore();
      }

      // 3. Oberkörper, Helm, Lenker, Gabel & Vorderrad sauber ÜBER den Bein-Ansätzen
      ctx.drawImage(bodyImg, -dw * 0.5, topY, dw, dh);

      // 4. Dezente ablaufende Stollen-Bewegung auf dem Vorderradreifen
      const tireTop = topY + dh * 0.72;
      const tireH = dh * 0.25;
      const tireW = dw * 0.075;
      const treadFrac = ((phase * 0.75) % 1 + 1) % 1;
      ctx.strokeStyle = "rgba(224, 214, 186, 0.36)";
      ctx.lineWidth = Math.max(1, 1.8 * p.scale);
      for (let i = 0; i < 4; i++) {
        const ty = tireTop + ((i + treadFrac) / 4) * tireH;
        ctx.beginPath();
        ctx.moveTo(-tireW, ty);
        ctx.lineTo(tireW, ty);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawFinaleHead(ctx) {
      const g = this.game;
      const f = g.finale;
      const unit = g.world.view.unit;
      const { hx, hy, hs, wp, gh, endY } = this._getFinaleHeadPose();

      const frames = ["goat", "goatLeft", "goat", "goatRight"];
      const frameKey =
        g.goat.jumpTimer > 0.04
          ? "goatLeft"
          : frames[Math.floor(g.goat.runPhase) % frames.length];
      const key = g.images[frameKey] ? frameKey : "goat";
      const img = g.images[key];
      if (img) {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.scale(hs, hs);
        ctx.rotate(f.impactDone ? 0.28 : f.t * 10);
        const share = 0.32; // Der Kopf nimmt das obere Drittel des Bildes ein
        const dh = gh * 0.34;
        const dw = (img.width / (img.height * share)) * dh;
        const pic = this.bank.get(key, null, (dh / share) * g.dpr, 0);
        ctx.drawImage(pic, 0, 0, pic.width, pic.height * share, -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
      }

      if (f.impactDone) {
        for (let i = 0; i < 4; i++) {
          const a = g.worldTime * 5 + (i * Math.PI) / 2;
          ctx.fillStyle = "#241c15";
          ctx.font = `bold ${Math.round(16 * unit)}px Georgia, serif`;
          ctx.textAlign = "center";
          ctx.fillText("✦", wp.x + Math.cos(a) * 28 * unit, endY - (22 - Math.sin(a) * 9) * unit);
        }
      }
    }

    _dustPuff() {
      if (this.dust) return this.dust;
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      for (const [x, y, r, a] of [[32, 34, 30, 0.5], [21, 37, 19, 0.45], [43, 36, 20, 0.45], [33, 26, 18, 0.4]]) {
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(216, 203, 172, ${a})`);
        grad.addColorStop(0.5, `rgba(212, 198, 166, ${a * 0.5})`);
        grad.addColorStop(1, "rgba(208, 194, 160, 0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
      }
      this.dust = c;
      return c;
    }

    _drawParticles(ctx) {
      const g = this.game;
      for (const p of g.particles) {
        const t = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = t * (p.alphaScale || 1);
        const img = p.sprite && g.images[p.sprite];
        if (img) {
          const expand = 1 + (1 - t) * 0.85;
          const dh = p.r * 2.4 * expand;
          const dw = (img.width / img.height) * dh;
          ctx.translate(p.x, p.y);
          if (p.rot) ctx.rotate(p.rot);
          ctx.drawImage(this.bank.get(p.sprite, null, dh * g.dpr, 0), -dw * 0.5, -dh * 0.5, dw, dh);
        } else if (p.dust) {
          // Staub: ein weiches Wölkchen, das flach über dem Boden aufgeht und verweht
          const r = p.r * (1.6 + 2.4 * (1 - t));
          ctx.globalAlpha *= 0.55;
          ctx.drawImage(this._dustPuff(), p.x - r * 1.35, p.y - r * 0.85, r * 2.7, r * 1.7);
        } else {
          ctx.fillStyle = p.color;
          ctx.strokeStyle = "rgba(36,28,21,0.28)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    /** Tageslicht als zarte Lasur über dem ganzen Bild. */
    _drawLight(ctx, v) {
      const { mul, dusk } = this.light;
      if (mul[2] > 250 && dusk < 0.01) return;
      if (this.game.quality.simple) {
        // Multiplizieren ist auf einfachen Grafikchips teuer: eine Lasur, die mittlere Töne genauso trifft
        const a = (1 - Math.min(...mul) / 255) * 0.8;
        if (a < 0.01) return;
        const tint = mul.map((m) => Math.round(clamp((153 * (m / 255 - 1 + a)) / a, 0, 255)));
        ctx.fillStyle = `rgba(${tint}, ${a.toFixed(3)})`;
        ctx.fillRect(0, 0, v.w, v.h);
        return;
      }
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      const wash = ctx.createLinearGradient(0, 0, 0, v.h);
      const top = [lerp(mul[0], 214, dusk * 0.5), lerp(mul[1], 206, dusk * 0.5), lerp(mul[2], 224, dusk * 0.7)].map(Math.round);
      wash.addColorStop(0, `rgb(${top})`);
      wash.addColorStop(clamp(v.horizonY / v.h, 0.1, 0.9), `rgb(${mul})`);
      wash.addColorStop(1, `rgb(${mul})`);
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, v.w, v.h);
      ctx.restore();
    }

    _drawPopups(ctx) {
      const g = this.game;
      const size = Math.round(20 * clamp(g.world.view.unit, 0.95, 1.4));
      for (const p of g.popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.font = `bold ${size}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.lineJoin = "round";

        // Horizontales Clamping, damit lange Ausrufe auf schmalen Screens nie abgeschnitten werden
        const halfW = ctx.measureText(p.text).width * 0.5 + 14;
        const px = Math.max(halfW, Math.min(g.w - halfW, p.x));

        // Dunkler Schlagschatten + Pergament-Kontur für hohen Kontrast auf hellem Fell & dunklem Schotter
        ctx.lineWidth = 6;
        ctx.strokeStyle = "rgba(36, 28, 21, 0.55)";
        ctx.strokeText(p.text, px, p.y + 1.5);

        ctx.lineWidth = 4.5;
        ctx.strokeStyle = "#f4edd9";
        ctx.strokeText(p.text, px, p.y);

        ctx.fillStyle = p.color;
        ctx.fillText(p.text, px, p.y);
        ctx.restore();
      }
    }
  }

  window.EisebahneRenderer = EisebahneRenderer;
})();
