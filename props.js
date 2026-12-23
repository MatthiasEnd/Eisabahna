/**
 * Räumliche Körper für „Auf de schwäbsche Eisebahne“: Kisten, Balkenstapel, Absperrungen, Bahnsteige, Häuser.
 *
 * Ein flaches Bild zeigt eine Kiste immer aus demselben Winkel und steht deshalb nur aus einer Entfernung richtig
 * auf dem Boden. Hier wird jede Fläche einzeln durch die Kamera aus world.js gerechnet: Alle Ecken treffen den
 * Boden, und beim Vorbeifahren dreht sich die Seite ins Bild. Senkrechte Seiten entstehen aus schmalen senkrechten
 * Streifen, waagrechte Flächen aus flachen Zeilen, denn innerhalb eines Streifens stimmt die Perspektive exakt.
 *
 * Maße in Metern: x von der gleiszugewandten Kante nach außen, y nach oben, z in Fahrtrichtung.
 */
(function () {
  const { HAZE } = window.EisebahneConfig;
  const { clamp } = window.EisebahneWorldSpecs;
  const NEAR = 1.7;

  /** Quader mit den Bildern front, side und top (jedes darf fehlen). fine: true zeichnet hohe Wände mit strengen Linien feiner. */
  const box = (x, y, z, w, h, l, front, side, top) => ({ type: "box", x, y, z, w, h, l, front, side, top });
  /** Schräge Fläche längs der Strecke zwischen den Kanten low und high, je [x, y]. */
  const sheet = (img, low, high, z, l) => ({ type: "sheet", img, low, high, z, l });
  /** Schmaler glatter Streifen längs der Strecke zwischen zwei Kanten, je [x, y]. Einfarbig [r, g, b] und fast umsonst zu zeichnen. beside: Bild daneben, ohne das der Streifen in der Luft hinge. */
  const band = (color, from, to, z, l, beside) => ({ type: "band", color, from, to, z, l, beside });
  /** Dachschräge quer zur Strecke: steigt von low nach high an, je [z, y]. Der linke Bildrand liegt am Gleis wie bei top. */
  const ramp = (img, x, w, low, high) => ({ type: "ramp", img, x, w, low, high });
  /** Senkrechtes Bild quer zur Strecke, Fuß bei (x, y, z), Mitte bei x. */
  const sprite = (img, x, y, z, h, extra) => ({ type: "sprite", img, x, y, z, h, ...extra });
  /** Latte zwischen zwei Punkten. */
  const stick = (a, b, w = 0.09, img = "woodPost") => ({ type: "stick", a, b, w, img });

  function trestle(width, x = 0, z = 0) {
    const y = 0.98;
    const leg = (at, front) => stick([x + at, y, z + (front ? -0.02 : 0.08)], [x + at + (at < width / 2 ? -0.05 : 0.05), 0, z + (front ? -0.36 : 0.42)]);
    return [
      leg(0.22, false),
      leg(width - 0.22, false),
      box(x, 0.76, z, width, 0.25, 0.05, "barrierBeam", null, "woodPost"),
      leg(0.22, true),
      leg(width - 0.22, true)
    ];
  }

  const timber = (x, y, z, w, h, l) => box(x, y, z, w, h, l, "timberFront", "timberSide", "timberTop");
  const ties = (x, y, z, w, h, l) => box(x, y, z, w, h, l, "tiesFront", "tiesSide", "tiesTop");
  const crate = (x, y, z, w, h, l = w) => box(x, y, z, w, h, l, "crateFront", "crateSide", "crateTop");
  const girders = (x, y, z, w, h, l) => box(x, y, z, w, h, l, "girderFront", "girderSide", "girderTop");
  const stones = (x, y, z, w, h, l) => box(x, y, z, w, h, l, "stoneFront", "stoneSide", "stoneTop");
  const lantern = (x, y, z, h = 0.5) => sprite("propLantern", x, y, z, h, { glow: [[0, 0.42, 0.85]] });
  const barrel = (x, z, h = 0.95) => sprite("propBarrel", x, 0, z, h, { shadow: 0.62 });

  // Teile von hinten nach vorne und von außen nach innen, so wie sie einander verdecken
  const KINDS = {
    timber: { parts: [timber(0, 0, 0, 1.25, 1.2, 3.6)] },
    timberCrate: { parts: [crate(0.25, 0, 4.0, 1.1, 0.95), timber(0, 0, 0, 1.25, 1.2, 3.6), crate(0.2, 1.2, 1.5, 0.8, 0.6)] },
    ties: { parts: [ties(0, 0, 0, 1.4, 1.05, 2.7), lantern(0.4, 1.05, 0.5)] },
    tiesLow: { parts: [ties(0, 0, 0, 1.4, 0.55, 2.7)] },
    crates: { parts: [crate(1.25, 0, 0.5, 1.0, 0.85), crate(0, 0, 0.1, 1.1, 0.95), crate(0.55, 0.95, 0.35, 0.8, 0.65), lantern(0.3, 0.95, 0.4)] },
    crate: { parts: [crate(0, 0, 0, 1.1, 0.95)] },
    girders: { parts: [girders(0, 0, 0, 2.1, 0.58, 5.2)] },
    stones: { parts: [stones(0, 0, 0, 1.2, 0.9, 1.6)] },
    drums: { parts: [crate(1.5, 0, 0.9, 1.1, 0.95), barrel(1.0, 0.75), barrel(0.35, 0.5), barrel(0.72, 0.05)] },
    barrier: { parts: trestle(1.9) },
    barrierPair: { parts: [...trestle(1.9, 0.35, 2.6), ...trestle(1.9)] },
    barrierLantern: { parts: [...trestle(1.9), lantern(1.55, 1.01, 0.02, 0.42)] }
  };
  function make(prop, S, side, off, extra) {
    const def = KINDS[prop];
    if (!def.l) def.l = Math.max(0.1, ...def.parts.map((p) => (p.z || 0) + (p.l || 0)));
    return { kind: "prop", prop, S, side, off, to: S + def.l, far: 220, ...extra };
  }

  // --- Zeichnen --------------------------------------------------------------------------------------
  class PropPainter {
    constructor(renderer) {
      this.r = renderer;
    }

    /** Namen aller Bilder, aus denen ein Körper besteht. */
    imagesOf(item) {
      const def = KINDS[item.prop];
      if (!def.images) {
        const parts = def.build ? def.build(this.r.game.world.view) : def.parts;
        def.images = [...new Set(parts.flatMap((p) => [p.img, p.front, p.side, p.top, p.under]).filter(Boolean))];
      }
      return def.images;
    }

    draw(ctx, item, dist, alpha) {
      const { r } = this;
      const { world, dpr, worldTime } = r.game;
      const v = world.view;
      this.ctx = ctx;
      this.world = world;
      this.v = v;
      this.dpr = dpr;
      this.detail = r.game.quality.detail; // unter 1: gröbere Streifen auf schwachen Geräten
      this.side = item.side;
      this.base = item.centered ? 0 : item.side * (v.edgeM + item.off * v.spread);
      this.fog = r.bank.fogAt(dist);
      const def = KINDS[item.prop];
      const parts = def.build ? def.build(v) : def.parts; // manches richtet sich nach der Breite der Spuren
      ctx.save();
      ctx.globalAlpha = alpha;
      if (dist < 120) for (const p of parts) this._ground(p, dist);
      for (const p of parts) {
        if (p.type === "box") this._box(p, dist);
        else if (p.type === "sheet") this._sheet(p.img, p.low, p.high, dist + p.z, dist + p.z + p.l, p.fine);
        else if (p.type === "ramp") this._ramp(p, dist);
        else if (p.type === "band") this._band(p, dist);
        else if (p.type === "glow") this._glow(p, dist, worldTime + item.S);
        else if (p.type === "stick") this._stick(p, dist);
        else if (p.type === "steam") this._steam(p, dist, worldTime + item.S);
        else this._sprite(p, dist, worldTime + item.S);
      }
      ctx.restore();
    }

    /** Bildpunkt zu einem Ort: x seitlich im Körper, y Höhe, d Entfernung zur Kamera. */
    _at(x, y, d) {
      const { world, v } = this;
      const px = v.focal / d;
      return [v.cx + (world.curveAt(d) + this.base + this.side * x - world.camX) * px, v.horizonY + (v.camH - y) * px, px];
    }

    _tex(key, height) {
      return this.r.bank.get(key, null, Math.max(3, height * this.dpr), this.fog);
    }

    /** Zeichnet einen Bildausschnitt auf das Parallelogramm mit Ecke o und den Kanten u (nach rechts) und w (nach unten). */
    _patch(img, sx, sy, sw, sh, ox, oy, ux, uy, wx, wy) {
      const k = this.dpr;
      this.ctx.setTransform((ux / sw) * k, (uy / sw) * k, (wx / sh) * k, (wy / sh) * k, ox * k, oy * k);
      this.ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    }

    _reset() {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    _box(p, dist) {
      const d0 = dist + p.z;
      const d1 = d0 + p.l;
      if (d1 < NEAR + 0.1) return;
      const top = p.y + p.h;
      if (p.top && top < this.v.camH) this._flat(p.top, p.x, p.x + p.w, top, d0, d1);
      if (p.under) this._flat(p.under, p.x, p.x + p.w, p.y, d0, d1);
      if (p.side) this._sheet(p.side, [p.x, p.y], [p.x, top], d0, d1, p.fine);
      if (p.front && d0 > NEAR) {
        const a = this._at(p.x, top, d0);
        const b = this._at(p.x + p.w, p.y, d0);
        const img = this._tex(p.front, b[1] - a[1]);
        if (img) this.ctx.drawImage(img, Math.min(a[0], b[0]), a[1], Math.abs(b[0] - a[0]), b[1] - a[1]);
      }
    }

    /**
     * Fläche längs der Strecke: Wand, Dachschräge oder Glasdach. low und high sind Unter- und Oberkante als [x, y].
     * Streifen quer zur Strecke geben die Perspektive, jeder ist noch einmal so oft unterteilt, dass die
     * Parallelogramme höchstens einen Punkt neben der wahren Fläche liegen. Sonst bekämen schräge Linien Treppen.
     * fine: doppelt so genau, dazu schneidet der wahre Umriss Traufe und Sockel sauber ab.
     */
    _sheet(key, low, high, d0, d1, fine = false) {
      const near = Math.max(NEAR, d0);
      const source = this.r.game.images[key];
      if (!source || d1 <= near) return;
      const { w: vw } = this.v;
      let a = this._at(low[0], low[1], near);
      let b = this._at(high[0], high[1], near);
      const farA = this._at(low[0], low[1], d1);
      const farB = this._at(high[0], high[1], d1);
      const width = Math.max(Math.hypot(a[0] - farA[0], a[1] - farA[1]), Math.hypot(b[0] - farB[0], b[1] - farB[1]));
      if (width < 0.4 || Math.max(a[0], b[0], farA[0], farB[0]) < 0 || Math.min(a[0], b[0], farA[0], farB[0]) > vw) return;
      if (Math.max(a[1], b[1], farA[1], farB[1]) < 0) return;
      const tall = Math.hypot(a[0] - b[0], a[1] - b[1]);
      // Schräg gesehen wird das Bild vor allem in der Breite kleiner: Auflösung danach wählen, sonst flimmert es
      const squeeze = width / tall / ((source.width * (d1 - near)) / (d1 - d0) / source.height);
      const img = this._tex(key, tall * clamp(squeeze * 1.5, 0.3, 1));
      const n = clamp(Math.ceil((width * this.detail) / (fine ? 7 : 12)), 1, fine ? 96 : 64);
      const step = (i) => 1 / (1 / near + ((1 / d1 - 1 / near) * i) / n);
      const crisp = fine && this.detail === 1;
      if (crisp) this._outline(low, high, step, n);
      let prevU = (near - d0) / (d1 - d0);
      for (let i = 1; i <= n; i++) {
        const d = step(i);
        const c = this._at(low[0], low[1], d);
        const e = this._at(high[0], high[1], d);
        const u = (d - d0) / (d1 - d0);
        // Rechts vom Gleis liegt das ferne Ende links im Bild
        const [lowL, highL, lowR, highR, ul, ur] = this.side > 0 ? [c, e, a, b, 1 - u, 1 - prevU] : [a, b, c, e, prevU, u];
        const onScreen = Math.max(lowL[0], highL[0], lowR[0], highR[0]) > 0 && Math.min(lowL[0], highL[0], lowR[0], highR[0]) < vw;
        if (onScreen && Math.max(lowL[1], lowR[1], highL[1], highR[1]) > 0) {
          const topX = highR[0] - highL[0];
          const topY = highR[1] - highL[1];
          const twist = Math.hypot(lowR[0] - lowL[0] - topX, lowR[1] - lowL[1] - topY);
          const bands = this.detail < 1 ? clamp(Math.ceil((twist * this.detail) / (fine ? 2.5 : 5)), 1, 4) : clamp(Math.ceil(twist / (fine ? 1.2 : 3)), 1, 10);
          const sx = ul * img.width;
          const sw = Math.max(0.01, (ur - ul) * img.width);
          const sh = img.height / bands;
          const lx = (lowL[0] - highL[0]) / bands;
          const ly = (lowL[1] - highL[1]) / bands;
          const rx = (lowR[0] - highR[0]) / bands;
          const ry = (lowR[1] - highR[1]) / bands;
          for (let k = 0; k < bands; k++) {
            const x0 = highL[0] + lx * k;
            const y0 = highL[1] + ly * k;
            const x1 = highR[0] + rx * k;
            const y1 = highR[1] + ry * k;
            // Parallelogramm durch die Mitte des Stücks, einen halben Punkt größer gegen Fugen
            let ux = x1 - x0 + (rx - lx) * 0.5;
            let uy = y1 - y0 + (ry - ly) * 0.5;
            let wx = (lx + rx) * 0.5;
            let wy = (ly + ry) * 0.5;
            const mx = (x0 + x1 + lx * 0.5 + rx * 0.5) * 0.5;
            const my = (y0 + y1 + ly * 0.5 + ry * 0.5) * 0.5;
            const wide = 1 + 0.5 / Math.max(0.5, Math.hypot(ux, uy));
            ux *= wide;
            uy *= wide;
            if (bands > 1) {
              const long = 1 + 0.5 / Math.max(0.5, Math.hypot(wx, wy));
              wx *= long;
              wy *= long;
            }
            if (my + Math.abs(uy) + Math.abs(wy) < 0 || my - Math.abs(uy) - Math.abs(wy) > this.v.h) continue;
            this._patch(img, sx, sh * k, sw, sh, mx - (ux + wx) * 0.5, my - (uy + wy) * 0.5, ux, uy, wx, wy);
          }
        }
        a = c;
        b = e;
        prevU = u;
      }
      if (crisp) this.ctx.restore();
      this._reset();
    }

    /** Beschneidet auf den genauen Umriss einer Wand. Ober- und Unterkante folgen der Gleiskurve. */
    _outline(low, high, step, n) {
      const { ctx } = this;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const [x, y] = this._at(high[0], high[1], step(i));
        ctx.lineTo(x, y);
      }
      for (let i = n; i >= 0; i--) {
        const [x, y] = this._at(low[0], low[1], step(i));
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.clip();
    }

    /** Waagrechte Fläche aus flachen Zeilen. Der linke Bildrand ist immer die Kante zum Gleis. */
    _flat(key, x0, x1, y, d0, d1) {
      const near = Math.max(NEAR, d0);
      const a = this._at(x0, y, near);
      const b = this._at(x0, y, d1);
      const tall = Math.abs(a[1] - b[1]);
      if (tall < 0.3) return;
      const source = this.r.game.images[key];
      if (!source) return;
      const wide = (x1 - x0) * a[2];
      const img = this._tex(key, (wide / source.width) * source.height * clamp((tall / wide) * (source.width / source.height) * 1.8, 0.3, 1));
      const n = clamp(Math.ceil((tall * this.detail) / 4), 1, 48);
      // Außen bilden die Zeilen kleine Stufen, der genaue Umriss schneidet sie ab
      const { ctx, side } = this;
      const crisp = wide > 60;
      if (crisp) {
        const lap = Math.sign(a[1] - b[1]) * 0.6;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(b[0] - side, b[1] - lap);
        ctx.lineTo(b[0] + side * (x1 - x0) * b[2], b[1] - lap);
        ctx.lineTo(a[0] + side * (x1 - x0) * a[2], a[1] + lap);
        ctx.lineTo(a[0] - side, a[1] + lap);
        ctx.clip();
      }
      let far = b;
      let farV = 0;
      for (let i = 1; i <= n; i++) {
        const d = 1 / (1 / d1 + ((1 / near - 1 / d1) * i) / n);
        const cur = this._at(x0, y, d);
        const v = 1 - (d - d0) / (d1 - d0);
        const w = side * (x1 - x0) * Math.max(far[2], cur[2]);
        const sh = Math.max(0.01, (v - farV) * img.height);
        const over = 1 + 0.5 / Math.max(0.5, Math.abs(cur[1] - far[1]));
        this._patch(img, 0, farV * img.height, img.width, sh, far[0], far[1], w, 0, (cur[0] - far[0]) * over, (cur[1] - far[1]) * over);
        far = cur;
        farV = v;
      }
      if (crisp) ctx.restore();
      this._reset();
    }

    /** Dachschräge quer zur Strecke. Jede Bildzeile liegt in fester Entfernung, deshalb genügen waagrechte Streifen. */
    _ramp({ img: key, x, w, low, high }, dist) {
      const d0 = dist + low[0];
      const d1 = dist + high[0];
      if (d0 < NEAR) return;
      const a = this._at(x, low[1], d0);
      const b = this._at(x, high[1], d1);
      const tall = a[1] - b[1];
      if (tall < 0.4) return; // aus der Nähe verschwindet die Fläche hinter ihrer Traufe
      const source = this.r.game.images[key];
      if (!source) return;
      const wide = w * a[2];
      const img = this._tex(key, (wide / source.width) * source.height * clamp((tall / wide) * (source.width / source.height) * 1.6, 0.3, 1));
      const n = clamp(Math.ceil((tall * this.detail) / 5), 1, 48);
      let far = b;
      for (let i = 1; i <= n; i++) {
        const t = i / n; // 0 am First, 1 an der Traufe
        const cur = this._at(x, high[1] + (low[1] - high[1]) * t, d1 + (d0 - d1) * t);
        const over = 1 + 0.5 / Math.max(0.5, cur[1] - far[1]);
        this._patch(img, 0, ((i - 1) / n) * img.height, img.width, img.height / n, far[0], far[1], this.side * w * (far[2] + cur[2]) * 0.5, 0, (cur[0] - far[0]) * over, (cur[1] - far[1]) * over);
        far = cur;
      }
      this._reset();
    }

    /** Höchstens so lang wie ein Bahnsteigstück, dann ist auch in der Kurve jede Kante gerade genug. */
    _band({ color, from, to, z, l, beside }, dist) {
      if (beside && !this.r.bank.shows(beside)) return;
      const near = Math.max(NEAR, dist + z);
      const far = dist + z + l;
      if (far <= near) return;
      const { ctx, fog } = this;
      const corners = [this._at(from[0], from[1], near), this._at(from[0], from[1], far), this._at(to[0], to[1], far), this._at(to[0], to[1], near)];
      ctx.fillStyle = `rgb(${color.map((c, i) => Math.round(c + (HAZE[i] - c) * fog)).join(", ")})`;
      ctx.beginPath();
      corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    }

    /** Lichtschein einer Lampe, die schon auf die Wand gezeichnet ist. */
    _glow(p, dist, time) {
      const d = dist + p.z;
      if (d < NEAR) return;
      const [x, y, px] = this._at(p.x, p.y, d);
      this.r._lampGlow(this.ctx, x, y, p.r * px, time);
    }

    _stick(p, dist) {
      const da = dist + p.a[2];
      const db = dist + p.b[2];
      if (da < NEAR || db < NEAR) return;
      const a = this._at(p.a[0], p.a[1], da);
      const b = this._at(p.b[0], p.b[1], db);
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const w = Math.max(1, p.w * (a[2] + b[2]) * 0.5);
      const img = this._tex(p.img, len);
      if (!img) return;
      const nx = (-dy / len) * w;
      const ny = (dx / len) * w;
      this._patch(img, 0, 0, img.width, img.height, a[0] + nx * 0.5, a[1] + ny * 0.5, -nx, -ny, dx, dy);
      this._reset();
    }

    _sprite(p, dist, time) {
      const d = dist + p.z;
      if (d < NEAR) return;
      const [x, y, px] = this._at(p.x, p.y, d);
      const h = p.h * px;
      const img = this._tex(p.img, h);
      if (!img) return;
      // spin: dreht sich um die Hochachse, von der Seite bleibt die Dicke des Rahmens sichtbar
      const turn = p.spin ? Math.max(0.09, Math.abs(Math.cos(time * p.spin))) : 1;
      const w = (p.w ? p.w * px : (img.width / img.height) * h) * turn;
      if (x + w < 0 || x - w > this.v.w) return;
      this.ctx.drawImage(img, x - w * 0.5, y - h, w, h);
      for (const [gx, gy, gr] of p.glow || []) this.r._lampGlow(this.ctx, x + gx * h, y - gy * h, gr * h, time);
    }

    /** Dampf über warmem Wasser: count Schwaden, die über der Fläche w × l aufsteigen und verwehen. */
    _steam(p, dist, time) {
      const { ctx, r } = this;
      const base = ctx.globalAlpha;
      const img = window.EisebahneSpa.whiteSteam(r.game.images.smoke);
      if (!img) return;
      for (let i = 0; i < p.count; i++) {
        const t = (time * 0.16 + i * 0.618) % 1;
        const d = dist + p.z + p.l * (0.5 - (i + 0.5) / p.count); // hinten beginnen
        if (d < NEAR) continue;
        const [x, y, px] = this._at(p.x + p.w * (((i * 0.382) % 1) - 0.5) + 0.5 * t, p.y + 1.5 * t, d);
        const size = (0.5 + 0.8 * t) * px;
        ctx.globalAlpha = base * 0.5 * Math.min(1, t * 5) * (1 - t);
        ctx.drawImage(img, x - size * 1.4, y - size * 1.1, size * 2.8, size * 1.6);
      }
      ctx.globalAlpha = base;
    }

    /** Schatten dort, wo ein Teil den Boden berührt: dicht an der Kante dunkel, nach außen schnell heller. */
    _ground(p, dist) {
      const { ctx, r, v } = this;
      if (p.type === "stick") {
        const d = dist + p.b[2];
        if (p.b[1] > 0 || d < NEAR) return;
        const [x, y, px] = this._at(p.b[0], 0, d);
        r._shadow(ctx, x, y, 0.17 * px, Math.max(1, (0.17 * px * v.camH) / d) * 1.3, 0.95);
      } else if (p.y > 0 || ["sheet", "steam", "ramp", "glow", "band"].includes(p.type)) {
        return;
      } else if (p.type === "sprite") {
        const d = dist + p.z;
        if (d < NEAR || !p.shadow) return;
        const [x, y, px] = this._at(p.x, 0, d);
        const rx = p.shadow * p.h * px;
        r._shadow(ctx, x, y - rx * 0.06, rx, Math.max(1, (rx * v.camH) / d) * 1.25, 1);
      } else {
        const d0 = dist + p.z;
        const d1 = d0 + p.l;
        for (const [grow, alpha] of dist < 45 ? [[0.26, 0.13], [0.15, 0.17], [0.06, 0.32]] : [[0.12, 0.35]]) {
          const near = Math.max(NEAR, d0 - grow);
          if (d1 <= near) continue;
          ctx.fillStyle = `rgba(30, 22, 13, ${alpha})`;
          ctx.beginPath();
          [[-grow, near], [p.w + grow, near], [p.w + grow, d1 + grow], [-grow, d1 + grow]].forEach(([x, d], i) => {
            const [sx, sy] = this._at(p.x + x, 0, d);
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  window.EisebahneProps = { NEAR, KINDS, box, sheet, band, ramp, sprite, stick, make, PropPainter };
})();
