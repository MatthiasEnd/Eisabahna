/**
 * Der Bodensee hinter Meckebeure: Panorama am Horizont mit Alpen, Schweizer Ufer, See und Schiffen.
 *
 * Es ersetzt den Albtrauf in einem Fenster der Blickrichtung. In der großen Kurve (world.js) wandert es wie jede echte
 * Ferne nach links aus dem Bild, und von rechts kommt die Alb zurück. Während der Anfahrt wird die Wasserfläche höher,
 * weil der Zug ihr näher kommt. Bilder: scripts/build_bodensee.py.
 */
(function () {
  const { smooth, clamp, lerp } = window.EisebahneWorldSpecs;

  // Alle Winkel in Radiant, 0 ist die Fahrtrichtung vor der Kurve. FROM und TO sind die Bildränder der Zeichnungen
  const FROM = -1.6;
  const TO = 1.15;
  const EDGE = [[-1.55, -1.35], [0.84, 1.06]]; // hier geht die Alb in den Ausblick über
  const HIGH = { alps: 0.19, shore: 0.1 };
  const LAKE = [0.034, 0.064]; // Höhe der Wasserfläche: am Bahnhof und in der Kurve
  // Meter: Der Blick öffnet sich vor dem Bahnhof und schließt sich nach der Kurve
  const OPEN = [-230, -70];
  const CLOSE = 120;

  // [Bild, Blickrichtung, Tiefe im See (0 fern, 1 nah), Höhe, Fahrt in Radiant pro Sekunde (die Zeichnungen fahren nach links)]
  const BOATS = [
    ["lakeSail", 0.29, 0.14, 0.014, -0.0005],
    ["lakeSail", -0.12, 0.2, 0.016, 0.0006],
    ["lakeSail", -0.72, 0.4, 0.03, 0.0008],
    ["lakeSteamer", 0.21, 0.46, 0.042, -0.0016],
    ["lakeSail", 0.37, 0.74, 0.042, -0.0009],
    ["lakeSail", -0.15, 0.8, 0.046, 0.001]
  ];

  class Bodensee {
    constructor(renderer) {
      this.r = renderer;
      this.level = 0;
      this.strip = document.createElement("canvas");
    }

    /** Sichtbarkeit 0..1, Blickrichtung und Höhe der Wasserfläche für dieses Bild. */
    update(world) {
      const { lake } = world;
      this.level = 0;
      if (!lake) return;
      const { S } = world;
      if (S > lake.to + CLOSE) {
        world.lake = null;
        return;
      }
      // Mit ruhiger Kamera dreht der Zug kaum, dann verschwindet der See stattdessen im Dunst
      const shut = smooth(lake.from, lake.to, S) * (1 - lake.turn.amount);
      this.level = smooth(lake.stop + OPEN[0], lake.stop + OPEN[1], S) * (1 - shut) * (1 - smooth(lake.to, lake.to + CLOSE, S));
      this.band = lerp(LAKE[0], LAKE[1], smooth(lake.stop - 90, lake.from + 90, S));
      const v = world.view;
      this.x0 = v.cx - (world.heading - lake.bearing) * v.focal;
      this.since = world.S - lake.stop;
    }

    /** Zeichnet den Albtrauf (paint) nur außerhalb des Ausblicks. */
    maskHills(ctx, v, top, height, dpr, paint) {
      if (this.level < 0.01) {
        paint(ctx);
        return;
      }
      if (ctx.isGL) {
        ctx.mask = { x: EDGE.flat().map((angle) => (this.x0 + angle * v.focal) * dpr), level: this.level };
        paint(ctx);
        ctx.mask = null;
        return;
      }
      const c = this.strip;
      const w = Math.ceil(v.w * dpr);
      const h = Math.ceil(height * dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      const s = c.getContext("2d");
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.clearRect(0, 0, w, h);
      s.setTransform(dpr, 0, 0, dpr, 0, -top * dpr);
      paint(s);
      const [[a, b], [e, f]] = EDGE;
      const window = s.createLinearGradient(this.x0 + a * v.focal, 0, this.x0 + f * v.focal, 0);
      const stop = (angle) => clamp((angle - a) / (f - a), 0, 1);
      window.addColorStop(0, "rgba(0, 0, 0, 0)");
      window.addColorStop(stop(b), `rgba(0, 0, 0, ${this.level.toFixed(3)})`);
      window.addColorStop(stop(e), `rgba(0, 0, 0, ${this.level.toFixed(3)})`);
      window.addColorStop(1, "rgba(0, 0, 0, 0)");
      s.globalCompositeOperation = "destination-out";
      s.fillStyle = window;
      s.fillRect(0, top, v.w, height);
      s.globalCompositeOperation = "source-over";
      ctx.drawImage(c, 0, top, w / dpr, h / dpr);
    }

    draw(ctx, v, time, light) {
      if (this.level < 0.01) return;
      const { images } = this.r.game;
      const f = v.focal;
      const left = this.x0 + FROM * f;
      const w = (TO - FROM) * f;
      if (left > v.w || left + w < 0) return;
      const far = v.horizonY - this.band * f; // Schweizer Ufer
      ctx.save();
      ctx.globalAlpha = this.level;
      if (images.lakeAlps) {
        const h = HIGH.alps * f;
        ctx.drawImage(this.r.bank.get("lakeAlps", null, h * this.r.game.dpr, 0), left, far - h, w, h + 0.5);
      }
      this._water(ctx, v, far, light, time);
      for (const [key, azimuth, depth, high, speed] of BOATS) {
        const img = this.r.bank.get(key, null, high * f * this.r.game.dpr, 0.1);
        if (!img) continue;
        const near = this.band / LAKE[1]; // mit der Wasserfläche wachsen auch die Schiffe
        const h = high * f * lerp(0.7, 1, near);
        const x = this.x0 + (azimuth + speed * this.since * 0.08) * f;
        const y = lerp(far, v.horizonY, depth) + Math.sin(time * 0.9 + azimuth * 9) * 0.02 * h;
        const bw = (img.width / img.height) * h;
        if (x + bw < 0 || x - bw > v.w) continue;
        ctx.save();
        ctx.translate(x, y);
        if (speed > 0) ctx.scale(-1, 1);
        // Gestauchte Spiegelung und der Schatten an der Wasserlinie
        ctx.globalAlpha = this.level * 0.3;
        ctx.scale(1, -0.35);
        ctx.drawImage(img, -bw * 0.5, -h, bw, h);
        ctx.scale(1, -1 / 0.35);
        ctx.globalAlpha = this.level;
        ctx.fillStyle = "rgba(42, 60, 66, 0.4)";
        ctx.fillRect(-bw * 0.42, -h * 0.01, bw * 0.84, Math.max(0.8, h * 0.035));
        ctx.drawImage(img, -bw * 0.5, -h, bw, h);
        ctx.restore();
        if (key === "lakeSteamer") this._smoke(ctx, this.r.bank.get("smoke", null, h * this.r.game.dpr, 0), x - bw * 0.03, y - h * 0.71, h * 0.8, time);
      }
      if (images.lakeShore) {
        const h = HIGH.shore * f;
        ctx.drawImage(this.r.bank.get("lakeShore", null, h * this.r.game.dpr, 0), left, v.horizonY + 1.5 - h, w, h);
      }
      ctx.restore();
    }

    /** Wasserfläche mit der Glitzerbahn unter der tief stehenden Sonne. */
    _water(ctx, v, far, light, time) {
      const { images } = this.r.game;
      const f = v.focal;
      const tall = v.horizonY + 1 - far;
      const a = Math.max(0, this.x0 + (EDGE[0][0] + 0.1) * f);
      const b = Math.min(v.w, this.x0 + 0.86 * f);
      if (b <= a) return;
      const image = images.lakeWater;
      if (image) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(a, far, b - a, tall);
        ctx.clip();
        const w = 1.37 * f;
        const img = this.r.bank.get("lakeWater", null, (image.height / image.width) * w * this.r.game.dpr, 0);
        for (let k = Math.floor((a - this.x0) / w); this.x0 + k * w < b; k++) {
          ctx.save();
          ctx.translate(this.x0 + (k % 2 ? k + 1 : k) * w, far);
          if (k % 2) ctx.scale(-1, 1);
          ctx.drawImage(img, 0, 0, w + 0.5, tall);
          ctx.restore();
        }
        ctx.restore();
      }
      if (Math.abs(this.x0 - v.cx) > v.w) return;
      const alpha = ctx.globalAlpha;
      const glow = ctx.createLinearGradient(this.x0 - 0.3 * f, 0, this.x0 + 0.3 * f, 0);
      glow.addColorStop(0, `rgba(${light.sun}, 0)`);
      glow.addColorStop(0.5, `rgba(${light.sun}, 0.5)`);
      glow.addColorStop(1, `rgba(${light.sun}, 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(this.x0 - 0.3 * f, far, 0.6 * f, tall);
      ctx.fillStyle = "rgb(255, 238, 196)";
      const rows = 9;
      for (let i = 0; i < rows; i++) {
        const t = (i + 0.5) / rows;
        const reach = lerp(0.05, 0.17, t) * f;
        for (let k = 0; k < 9; k++) {
          const seed = Math.sin(i * 12.99 + k * 78.23) * 43758.5;
          const at = (seed - Math.floor(seed)) * 2 - 1;
          const shine = 0.5 + 0.5 * Math.sin(time * (0.7 + 0.5 * Math.abs(at)) + seed); // langsam, damit nichts flackert
          const len = lerp(0.008, 0.024, t) * f * (0.5 + shine);
          ctx.globalAlpha = alpha * shine * 0.75 * (1 - at * at);
          ctx.fillRect(this.x0 + at * reach - len * 0.5, far + t * tall, len, Math.max(0.7, tall * 0.022 * (0.6 + t)));
        }
      }
      ctx.globalAlpha = alpha;
    }

    _smoke(ctx, img, x, y, h, time) {
      if (!img) return;
      const alpha = ctx.globalAlpha;
      for (let i = 0; i < 6; i++) {
        const t = (time * 0.09 + i / 6) % 1;
        const r = h * (0.16 + 0.42 * t);
        ctx.globalAlpha = alpha * 0.55 * Math.min(1, t * 8) * (1 - t);
        ctx.drawImage(img, x - h * 1.5 * t - r, y - h * 0.5 * t - r, r * 2, r * 2);
      }
      ctx.globalAlpha = alpha;
    }
  }

  window.EisebahneBodensee = Bodensee;
})();
