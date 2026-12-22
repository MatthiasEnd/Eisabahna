/**
 * Großbaustelle „Stuttgart 21“ rund um den Bahnhof Schtuegert.
 *
 * Kran, Dampframme, Gerüst, Bauleitung und Kleinkram sind einzelne Bilder (scripts/build_site.py). Jedes steht
 * an seinem eigenen Platz in Metern und läuft durch dieselbe Kamera wie die übrige Landschaft (world.js).
 * Bewegung kommt nur aus der Uhrzeit des Spiels, deshalb muss nichts mitgezählt oder zurückgesetzt werden.
 */
(function () {
  const { SPECS, lerp, clamp } = window.EisebahneWorldSpecs;

  // Baufeld in Metern vor und hinter dem Startpunkt sowie seitliche Ausdehnung neben dem Bahndamm
  const FROM = -16;
  const TO = 69;
  const REACH = 40;

  // Bildgröße in Pixeln, Höhe in Metern. Ankerpunkte beweglicher Teile als Anteil der Bildgröße.
  const PARTS = {
    siteGate: {
      px: [856, 834], h: 6.6, shadow: 0,
      lamps: [[0.1005, 0.232, 0.05], [0.6367, 0.312, 0.05]],
      flags: [
        { img: "siteFlagL", box: [0.0269, 0.0144, 0.1075, 0.1091], pole: 1 },
        { img: "siteFlagR", box: [0.6577, 0.0863, 0.7488, 0.1871], pole: 0 }
      ]
    },
    siteCrane: {
      px: [597, 699], h: 17, shadow: 0,
      load: { img: "siteCraneLoad", px: [254, 415], at: [0.0268, 0.0529], pivot: [0.5118, -0.0072] },
      smoke: { at: [0.8476, 0.4678], size: 0.05, alpha: 0.8 }
    },
    siteRam: {
      px: [351, 649], h: 13.5, shadow: 0,
      bear: { img: "siteRamBear", box: [0.792, 0.2881, 0.9402, 0.5146], stroke: 0.095 },
      smoke: { at: [0.2023, 0.7011], size: 0.03, alpha: 0.6 }
    },
    siteTower: { px: [545, 612], h: 15, shadow: 0, smoke: { at: [0.5706, 0.1111], size: 0.024, alpha: 0.55 } },
    siteHut: { px: [696, 538], h: 8.4, shadow: 0, smoke: { at: [0.7032, 0.0025], size: 0.05, alpha: 0.5 } },
    siteShed: { px: [454, 235], h: 4.7, shadow: 0 },
    siteStores: { px: [564, 405], h: 4.9, shadow: 0 },
    siteGirders: { px: [283, 122], h: 1.35, shadow: 0.5 },
    siteTimber: { px: [415, 252], h: 2.2, shadow: 0.5 },
    siteBoxes: { px: [271, 278], h: 2.1, shadow: 0.5, lamps: [[0.374, 0.14, 0.1]] },
    siteDrums: { px: [259, 232], h: 1.9, shadow: 0.5 },
    siteBarrierA: { px: [248, 186], h: 1.15, shadow: 0.4 },
    siteBarrierB: { px: [219, 192], h: 1.2, shadow: 0.4 },
    siteLamp: { px: [255, 782], h: 3.6, shadow: 0, lamps: [[0.7804, 0.2728, 0.1]] },
    siteWarn: { px: [550, 480], h: 3.0, shadow: 0.5 },
    siteStack: { px: [954, 462], h: 2.4, shadow: 0.5, lamps: [[0.181, 0.3, 0.11], [0.725, 0.665, 0.1]] },
    siteBarrow: { px: [427, 460], h: 1.75, shadow: 0.45 },
    siteBench: { px: [1119, 460], h: 1.75, shadow: 0.5 },
    siteGravel: { px: [356, 170], h: 1.0, shadow: 0.5 },
    siteTools: { px: [771, 620], h: 2.0, shadow: 0.5, lamps: [[0.6173, 0.46, 0.09]] },
    siteExit: { px: [461, 760], h: 3.5, shadow: 0.35 }
  };
  for (const [kind, p] of Object.entries(PARTS)) {
    SPECS[kind] = { ax: 0.5, sway: 0, ...p, img: kind, src: null, w: (p.px[0] / p.px[1]) * p.h };
  }

  // Aufstellplan: Bild, Streckenmeter ab Startpunkt, Seite (-1 links, 1 rechts), Abstand vom Bahndamm, Größe, gespiegelt
  // Beschriftete Teile nie spiegeln. Absperrungen bleiben neben den Laufspuren, damit sie niemand für ein Hindernis hält.
  const L = -1;
  const R = 1;
  const PLAN = [
    // Einfahrt, sichtbar ab der zweiten Runde
    ["siteWarn", -13, R, 1.6],
    ["siteBarrierA", -11, L, 1.7],
    ["siteGravel", -8, L, 3.4, 1.3],
    ["siteTimber", -5, R, 4.2, 1, true],
    // Rund um den Bahnhof
    ["siteTools", 5.5, L, 1.6],
    ["siteDrums", 4.5, R, 4.6],
    ["siteGate", 13.5, L, 2.9],
    ["siteLamp", 11.5, R, 1.0],
    ["siteBarrow", 21, L, 2.2],
    ["siteHut", 27, L, 5.6],
    ["siteBoxes", 24, R, 1.5],
    ["siteStores", 31, R, 5.0],
    ["siteGirders", 29, R, 2.0, 1.2],
    ["siteBarrierB", 26.5, L, 1.8],
    ["siteLamp", 31.5, L, 1.1, 1, true],
    // Schweres Gerät
    ["siteCrane", 43, R, 6.5],
    ["siteRam", 41, L, 7.5],
    ["siteStack", 36.5, L, 2.0],
    ["siteBench", 37, R, 2.4],
    ["siteGravel", 40, R, 4.4, 1.6],
    ["siteShed", 50, R, 5.5],
    ["siteTimber", 47, L, 3.4, 1.05],
    ["siteBarrierA", 44, L, 1.7, 1, true],
    ["siteTower", 57, L, 9],
    ["siteLamp", 47.5, R, 1.0],
    ["siteDrums", 52, L, 3.2, 1, true],
    ["siteBarrierB", 51, R, 1.7, 1, true],
    ["siteGirders", 57, R, 3.0, 1.4, true],
    ["siteTools", 57.5, L, 2.2, 1, true],
    ["siteBarrow", 60, R, 5.6, 1.05, true],
    ["siteRam", 63, R, 13, 0.95, true],
    ["siteGravel", 63, L, 3.0, 1.5],
    ["siteBarrierA", 66, L, 1.6],
    // Zweite Reihe in der Ferne, damit die Baustelle Tiefe bekommt
    ["siteTower", 33, R, 24, 1, true],
    ["siteCrane", 62, L, 24, 1, true],
    ["siteShed", 45, L, 22, 1.1, true],
    ["siteCrane", 88, R, 36, 1.05],
    ["siteRam", 84, L, 40],
    // Ortsende: Danach beginnt wieder die Landschaft
    ["siteExit", 67.5, R, 0.8]
  ];

  // Im Hochformat ist das Bild schmal: Das große Schild rückt weiter nach hinten, damit man es beim Start ganz lesen kann
  const NARROW_PLAN = PLAN.map((entry) => (entry[0] === "siteGate" ? ["siteGate", 21, L, 1.0, 0.8] : entry));

  /** Alle Bauteile der Baustelle, deren Startpunkt bei Streckenmeter S0 liegt. */
  function layout(S0, narrow) {
    return (narrow ? NARROW_PLAN : PLAN).map(([kind, at, side, off, size = 1, mirrored = false], i) => {
      const big = SPECS[kind].h * size > 4;
      return { kind, S: S0 + at, side, off, size, flip: mirrored ? -1 : 1, far: big ? 290 : 190, phase: i * 1.7 };
    });
  }

  // --- Bewegte Teile --------------------------------------------------------------------------------
  let glow = null;
  function lampGlow() {
    if (glow) return glow;
    glow = document.createElement("canvas");
    glow.width = glow.height = 64;
    const g = glow.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255, 226, 150, 0.95)");
    grad.addColorStop(0.3, "rgba(255, 200, 104, 0.42)");
    grad.addColorStop(1, "rgba(255, 180, 80, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return glow;
  }

  /** Kohlenrauch: die Dampfwolke des Spiels, dunkel eingefärbt, damit sie sich vom hellen Himmel abhebt. */
  let soot = null;
  function coalSmoke(image) {
    if (soot || !image) return soot;
    soot = document.createElement("canvas");
    soot.width = 128;
    soot.height = Math.round((image.height / image.width) * 128);
    const c = soot.getContext("2d");
    c.drawImage(image, 0, 0, soot.width, soot.height);
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = "rgba(74, 66, 56, 0.55)";
    c.fillRect(0, 0, soot.width, soot.height);
    return soot;
  }

  /** Hub des Rammbärs (0 unten, 1 oben): langsam hochziehen, fallen lassen, kurz ruhen. */
  function ramLift(t) {
    const u = (((t / 2.3) % 1) + 1) % 1;
    if (u < 0.62) return 0.5 - 0.5 * Math.cos((u / 0.62) * Math.PI);
    if (u < 0.72) return 1 - ((u - 0.62) / 0.1) ** 2;
    return 0;
  }

  /**
   * Teile, die hinter dem Hauptbild hängen. Der Ursprung liegt unten in der Bildmitte.
   * part(bild, höhe) liefert das Bild in passender Auflösung und mit Dunst.
   */
  function drawBehind(ctx, spec, item, w, h, time, part) {
    const load = spec.load;
    if (!load) return;
    const lh = (load.px[1] / spec.px[1]) * h;
    const lw = (load.px[0] / load.px[1]) * lh;
    const img = part(load.img, lh);
    if (!img) return;
    ctx.save();
    ctx.translate((load.at[0] - 0.5) * w, (load.at[1] - 1) * h);
    ctx.rotate(0.04 * Math.sin(time * 0.85 + item.phase) + 0.011 * Math.sin(time * 2.3 + item.phase * 2));
    ctx.drawImage(img, -load.pivot[0] * lw, -load.pivot[1] * lh, lw, lh);
    ctx.restore();
  }

  function drawFront(ctx, spec, item, w, h, time, part, smokeImage, dusk) {
    const X = (u) => (u - 0.5) * w;
    const Y = (v) => (v - 1) * h;
    const base = ctx.globalAlpha;

    if (spec.bear) {
      const [x0, y0, x1, y1] = spec.bear.box;
      const img = part(spec.bear.img, (y1 - y0) * h);
      const lift = ramLift(time + item.phase) * spec.bear.stroke * h;
      if (img) ctx.drawImage(img, X(x0), Y(y0) - lift, (x1 - x0) * w, (y1 - y0) * h);
    }

    // Fahnen in senkrechten Streifen: am Mast fest, zum freien Ende hin immer mehr Welle
    for (const flag of spec.flags || []) {
      const [x0, y0, x1, y1] = flag.box;
      const fw = (x1 - x0) * w;
      const fh = (y1 - y0) * h;
      const img = part(flag.img, fh);
      if (!img) continue;
      const strips = fw > 14 ? 10 : 1;
      for (let i = 0; i < strips; i++) {
        const u = (i + 0.5) / strips;
        const free = strips === 1 ? 0 : flag.pole ? 1 - u : u;
        const wave = Math.sin(time * 5.2 - free * 4.6 + item.phase) * free * 0.13 * fh;
        const sx = (i / strips) * img.width;
        ctx.drawImage(img, sx, 0, img.width / strips, img.height, X(x0) + (i / strips) * fw, Y(y0) + wave, fw / strips + 0.4, fh);
      }
    }

    // Rauch aus den Schloten: jede Wolke hat ihren festen Takt, wächst, treibt mit dem Wind und verweht
    const smoke = spec.smoke && coalSmoke(smokeImage);
    if (smoke) {
      const { at, size, alpha } = spec.smoke;
      const puffs = 7;
      const wind = item.flip < 0 ? -1 : 1;
      for (let i = 0; i < puffs; i++) {
        const t = (((time * 0.23 + i / puffs + item.phase * 0.13) % 1) + 1) % 1;
        const r = size * h * (0.35 + 1.25 * t);
        const fade = Math.min(1, t * 7) * (1 - t) ** 1.3;
        ctx.globalAlpha = base * alpha * fade;
        const x = X(at[0]) + wind * size * h * (3.4 * t * t + 0.35 * Math.sin(i * 2.4 + t * 3));
        const y = Y(at[1]) - r * 0.7 - size * h * 4.6 * t;
        ctx.drawImage(smoke, x - r * 1.2, y - r, r * 2.4, r * 2);
      }
      ctx.globalAlpha = base;
    }

    for (const [u, v, r] of spec.lamps || []) {
      const flicker = 0.9 + 0.07 * Math.sin(time * 7.3 + item.phase + u * 9) + 0.03 * Math.sin(time * 17 + item.phase);
      const radius = r * h * lerp(1, 1.5, dusk) * flicker;
      ctx.globalAlpha = base * clamp(0.5 + 0.4 * dusk, 0, 1);
      ctx.drawImage(lampGlow(), X(u) - radius, Y(v) - radius, radius * 2, radius * 2);
      ctx.globalAlpha = base;
    }
  }

  window.EisebahneSite = { FROM, TO, REACH, layout, drawBehind, drawFront };
})();
