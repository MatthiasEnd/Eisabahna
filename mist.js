/**
 * Nebel vor Ulm: zieht über den Wiesen auf, verschluckt die Alb und lichtet sich kurz vor dem Bahnhof.
 *
 * Der Nebel liegt in Bänken fest auf der Strecke, eine alle GAP Meter. Jede ist eine Lage in der Zeichenliste und
 * verschleiert genau das, was hinter ihr steht. So kommt er näher wie alles andere auch, statt vor dem Bild zu kleben.
 * Nahe am Zug löst er sich auf: Hindernisse bleiben rechtzeitig zu sehen.
 */
(function () {
  const { GOAT_DIST } = window.EisebahneConfig;
  const { smooth, clamp, lerp } = window.EisebahneWorldSpecs;

  const GAP = 18;
  const WISP_GAP = 2.4;
  const FAR = 190;
  const CLEAR = [21, 46]; // davor kein Nebel, dahinter voller Nebel, in Metern vor der Kamera
  // Meter vor dem Halt in Ulm, gemessen an der Ziege: zieht auf von..bis, lichtet sich von..bis
  const RISE = [345, 255];
  const LIFT = [108, 50];
  const END = 30; // die letzten Meter vor der Halle bleiben frei
  const RGB = "222, 224, 211";

  /** Nahtlos wiederholbare Nebelschwaden: oben ausgefranst, unten weich auslaufend. */
  function bankTexture() {
    const w = 512;
    const h = 128;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(w, h);
    const waves = [[1, 0.6, 0.3], [2, 1.9, 0.26], [3, 4.1, 0.2], [5, 0.4, 0.14], [8, 2.7, 0.1]];
    const [r, g, b] = RGB.split(",").map(Number);
    for (let x = 0; x < w; x++) {
      const a = (x / w) * Math.PI * 2;
      const crest = waves.reduce((sum, [k, phase, amp]) => sum + amp * Math.sin(k * a + phase), 0);
      for (let y = 0; y < h; y++) {
        const v = y / h;
        const swirl = 0.5 + 0.5 * Math.sin(3 * a + v * 7 + 1.4 * Math.sin(2 * a + v * 4)) * Math.sin(5 * a - v * 5);
        const top = 0.3 - crest * 0.2;
        const alpha = smooth(top - 0.22, top + 0.42, v) * (1 - smooth(0.8, 1, v)) * (0.72 + 0.28 * swirl);
        const i = (y * w + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  /** Einzelne flache Schwade am Wiesenrand. */
  function wispTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext("2d");
    for (const [x, y, rx, ry, alpha] of [[96, 38, 92, 20, 0.6], [160, 34, 88, 24, 0.55], [128, 44, 120, 16, 0.5], [70, 46, 60, 12, 0.4]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(${RGB}, ${alpha})`);
      g.addColorStop(0.5, `rgba(${RGB}, ${alpha * 0.45})`);
      g.addColorStop(1, `rgba(${RGB}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    }
    return c;
  }

  /** Fester Zufallswert 0..1 je Nebelbank. */
  const hash = (k, salt) => {
    const s = Math.sin(k * 127.1 + salt * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  class Mist {
    constructor(renderer) {
      this.r = renderer;
      this.bank = bankTexture();
      this.wisp = wispTexture();
      this.level = 0;
      this.stop = 0;
    }

    /** Dichte 0..1 für dieses Bild. */
    update(world) {
      const yard = world.yard;
      this.level = 0;
      if (!yard) return;
      this.stop = yard.stop;
      const left = yard.stop - world.S;
      this.level = smooth(-RISE[0], -RISE[1], -left) * (1 - smooth(-LIFT[0], -LIFT[1], -left));
    }

    /** Dunst auf einem einzelnen Ding in d Metern Entfernung. */
    fogAt(d) {
      return this.level * 0.72 * smooth(16, 75, d);
    }

    /** Dunst vor Himmel und Alb. Unten dicht, oben bleibt der Himmel zu ahnen. */
    drawSky(ctx, v) {
      if (this.level < 0.01) return;
      const m = this.level;
      const veil = ctx.createLinearGradient(0, 0, 0, v.horizonY + 2);
      veil.addColorStop(0, `rgba(${RGB}, ${(0.3 * m).toFixed(3)})`);
      veil.addColorStop(0.5, `rgba(${RGB}, ${(0.55 * m).toFixed(3)})`);
      veil.addColorStop(0.82, `rgba(${RGB}, ${(0.86 * m).toFixed(3)})`);
      veil.addColorStop(1, `rgba(${RGB}, ${(0.95 * m).toFixed(3)})`);
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, v.w, v.horizonY + 2);
    }

    /** Hauch über dem ganzen Bild, damit auch der Vordergrund im Nebel liegt. */
    drawVeil(ctx, v) {
      if (this.level < 0.01) return;
      ctx.fillStyle = `rgba(${RGB}, ${(0.09 * this.level).toFixed(3)})`;
      ctx.fillRect(0, 0, v.w, v.h);
    }

    /** Reiht Nebelbänke und Schwaden nach Entfernung in die Zeichenliste ein. */
    collect(world) {
      if (this.level < 0.01) return;
      const cam = world.S - GOAT_DIST;
      const last = this.stop - END;
      for (let k = Math.ceil((cam + CLEAR[0]) / GAP); k * GAP < Math.min(cam + FAR, last); k++) this.r._push("_drawMistBank", k * GAP - cam, k, null, 0);
      for (let k = Math.ceil((cam + 3) / WISP_GAP); k * WISP_GAP < Math.min(cam + 80, last); k++) this.r._push("_drawMistWisp", k * WISP_GAP - cam, k, null, 0);
    }

    drawBank(ctx, k, d) {
      const { world, worldTime } = this.r.game;
      const v = world.view;
      const alpha = this.level * smooth(CLEAR[0], CLEAR[1], d) * (1 - smooth(FAR * 0.8, FAR, d)) * lerp(0.54, 0.72, hash(k, 1));
      if (alpha < 0.01) return;
      const p = world.project(0, d);
      // Die Bank beginnt am Boden ein Stück vor ihr und steigt mit der Dichte höher
      const foot = world.project(0, Math.max(6, d - GAP * 1.1)).y;
      const top = p.y - lerp(3, 11 + 5 * hash(k, 2), this.level) * p.px;
      const w = 74 * p.px;
      const drift = (hash(k, 3) + worldTime * lerp(0.004, 0.012, hash(k, 4)) * (k % 2 ? 1 : -1)) % 1;
      let x = p.x + (drift - 1) * w;
      x -= Math.ceil(x / w) * w;
      ctx.globalAlpha = alpha;
      for (; x < v.w; x += w) ctx.drawImage(this.bank, x, top, w + 0.5, foot - top);
      ctx.globalAlpha = 1;
    }

    drawWisp(ctx, k, d) {
      const { world, worldTime } = this.r.game;
      const v = world.view;
      const side = k % 2 ? 1 : -1;
      const wide = 10 + 12 * hash(k, 5);
      const high = 1.1 + 1.3 * hash(k, 6);
      const off = 0.6 + 20 * hash(k, 7) ** 1.4 + Math.sin(worldTime * 0.35 + k) * 0.6;
      const p = world.project(side * (v.edgeM + off * v.spread + wide * 0.5), d);
      const w = wide * p.px;
      if (p.x + w < 0 || p.x - w > v.w) return;
      ctx.globalAlpha = clamp(this.level * 0.7 * smooth(3, 9, d) * (1 - smooth(50, 76, d)), 0, 1);
      ctx.drawImage(this.wisp, p.x - w * 0.5, p.y - high * p.px * 0.8, w, high * p.px);
      ctx.globalAlpha = 1;
    }
  }

  window.EisebahneMist = Mist;
})();
