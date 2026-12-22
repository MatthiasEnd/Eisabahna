/**
 * Großbaustelle „Stuttgart 21“ vor dem Hauptbahnhof (station.js) von Schtuegert.
 *
 * Kran, Dampframme, Gerüst und Bauleitung sind einzelne Bilder (scripts/build_site.py), Balken, Kisten und
 * Absperrungen räumliche Körper (props.js). Jedes Teil steht an seinem eigenen Platz in Metern und läuft durch
 * dieselbe Kamera wie die übrige Landschaft (world.js).
 * Bewegung kommt nur aus der Uhrzeit des Spiels, deshalb muss nichts mitgezählt oder zurückgesetzt werden.
 */
(function () {
  const { SPECS, lerp, clamp } = window.EisebahneWorldSpecs;
  const Props = window.EisebahneProps;
  const Station = window.EisebahneStuttgart;

  // Baufeld in Metern vor und hinter dem Startpunkt sowie seitliche Ausdehnung neben dem Bahndamm
  const FROM = -16;
  const TO = 134;
  const REACH = 50;
  const STATION_AT = 78; // Hallenbogen des Hauptbahnhofs: So weit vorne passt der Turm mit Stern bei der Abfahrt ganz ins Bild

  // Maße, Bodenlinie und Ankerpunkte jedes Bildes (erzeugt von scripts/build_site.py)
  const DATA = window.EisebahneSiteParts;
  const lamp = (part, key, r) => [...DATA[part][key], r];
  const flag = (img, key, pole) => ({ img, box: [...DATA.siteGate[key], ...DATA.siteGate[`${key}end`]], pole });
  const smoke = (part, size, alpha) => ({ at: DATA[part].smoke, size, alpha });

  // Bewegte Teile und Lichter: Laternen [x, y, Radius], Rauch, Fahnen, Kranlast und Rammbär
  const EXTRAS = {
    siteGate: {
      lamps: [lamp("siteGate", "lampL", 0.05), lamp("siteGate", "lampR", 0.05)],
      flags: [flag("siteFlagL", "flagL", 1), flag("siteFlagR", "flagR", 0)]
    },
    siteCrane: {
      load: { img: "siteCraneLoad", px: DATA.siteCraneLoad.px, at: DATA.siteCrane.pivot, pivot: DATA.siteCraneLoad.pivot },
      smoke: smoke("siteCrane", 0.05, 0.8)
    },
    siteRam: { bear: { img: "siteRamBear", box: [...DATA.siteRam.bear, ...DATA.siteRam.bearEnd], stroke: DATA.siteRam.stroke, rope: DATA.siteRam.rope }, smoke: smoke("siteRam", 0.03, 0.6) },
    siteTower: { smoke: smoke("siteTower", 0.024, 0.55) },
    siteHut: { smoke: smoke("siteHut", 0.05, 0.5) },
    siteLamp: { lamps: [lamp("siteLamp", "lamp", 0.1)] }
  };
  for (const [kind, p] of Object.entries(DATA)) {
    if (p.h) SPECS[kind] = { ax: 0.5, sway: 0, shadow: 0, ...p, ...EXTRAS[kind], img: kind, src: null, w: (p.px[0] / p.px[1]) * p.h };
  }

  // Aufstellplan: Bild, Streckenmeter ab Startpunkt, Seite (-1 links, 1 rechts), Abstand vom Bahndamm, Größe, gespiegelt
  // Beschriftete Teile nie spiegeln. Absperrungen bleiben neben den Laufspuren, damit sie niemand für ein Hindernis hält.
  // Namen ohne „site“ sind räumliche Körper aus props.js: Dort zählt die nahe Ecke, und Größe und Spiegelung entfallen.
  const L = -1;
  const R = 1;
  // Auf schmalen Bildschirmen rücken die Abstände zusammen. Räumliche Körper enden deshalb vor dem nächsten Bild auf ihrer
  // Seite, sonst liegt etwa ein Kieshaufen oben auf den Trägern.
  // Links vor dem Hauptbahnhof liegt nur Niedriges, damit er vom Start weg frei zu sehen ist. Schweres Gerät steht rechts.
  const PLAN = [
    // Einfahrt, sichtbar ab der zweiten Runde
    ["siteWarn", -13, R, 1.6],
    ["barrierPair", -12, L, 0.9],
    ["siteGravel", -8, L, 1.2, 1.2],
    ["timber", -6, R, 2.6],
    // Rechts: Einfahrt, Bauleitung und Lager
    ["drums", 4.5, R, 4.4],
    ["siteLamp", 21, R, 1.0],
    ["siteGate", 16.5, R, 2.9],
    ["barrierLantern", 22.2, R, 0.9],
    ["crates", 24.2, R, 1.5],
    ["girders", 25.7, R, 1.9],
    ["siteHut", 31, R, 6.2],
    ["siteBench", 37, R, 2.4],
    ["siteStores", 42, R, 5.2],
    ["siteGravel", 45, R, 3.4, 1.6],
    ["siteLamp", 49, R, 1.0],
    ["barrierPair", 52, R, 0.9],
    // Links: Baugrube vor dem Hauptbahnhof
    ["crates", 5.2, L, 1.3],
    ["siteBarrow", 15, L, 2.2],
    ["barrierPair", 25.4, L, 0.9],
    ["siteGravel", 30, L, 10.5, 1.7],
    ["siteLamp", 31.5, L, 1.1, 1, true],
    ["ties", 34.6, L, 1.5],
    ["tiesLow", 37.7, L, 1.7],
    ["barrierPair", 42.4, L, 0.9],
    ["timberCrate", 47, L, 2.4],
    ["drums", 53, L, 1.4],
    ["crates", 58, L, 1.8],
    ["siteShed", 63, L, 10.3],
    ["siteGravel", 62.4, L, 10, 0.8],
    ["siteGravel", 62.5, L, 16, 0.75, true],
    ["barrierLantern", 66, L, 0.9],
    ["girders", 71, L, 2.2],
    ["siteGravel", 80, L, 10.5, 1.7],
    ["barrierPair", 86, L, 0.9],
    ["timber", 91, L, 2.4],
    ["siteRam", 101, L, 10.5],
    ["siteBarrow", 110, L, 1.8],
    // Schweres Gerät
    ["siteCrane", 60, R, 4.5],
    ["siteGravel", 59.4, R, 4.2, 0.8],
    ["siteGravel", 59.3, R, 19.5, 1.1, true],
    ["girders", 61.8, R, 2.0],
    ["siteShed", 68, R, 5.5, 1, true],
    ["siteGravel", 67.4, R, 5.3, 0.75, true],
    ["siteGravel", 67.5, R, 11.4, 0.8],
    ["siteBarrow", 73, R, 1.5, 1.05, true],
    ["siteTower", 80, R, 8, 1, true],
    ["ties", 84, R, 1.8],
    ["barrierPair", 90, R, 0.9],
    ["siteRam", 98, R, 9, 0.95, true],
    ["crates", 103, R, 1.7],
    ["siteGravel", 113, R, 3.4, 1.5],
    // Zweite Reihe in der Ferne, damit die Baustelle Tiefe bekommt
    ["siteTower", 50, R, 24, 1, true],
    ["siteCrane", 88, R, 30, 1.05],
    ["siteRam", 120, R, 28],
    ["siteCrane", 122, L, 11, 1, true],
    // Die Laterne steht hinter dem Kran, sonst sähe es aus, als trüge sie die Last am Haken
    ["siteLamp", 124.5, L, 1.1, 1, true],
    // Ortsende: Danach beginnt wieder die Landschaft
    ["siteExit", 119, R, 0.8]
  ];

  // Im Hochformat ist das Bild schmal: Das große Schild rückt weiter nach hinten, damit man es beim Start ganz lesen kann
  const NARROW_PLAN = PLAN.map((entry) => (entry[0] === "siteGate" ? ["siteGate", 21, R, 1.0, 0.8] : entry));

  // Links der Strecke liegen zwei Gleise zwischen dem Kleinkram am Damm und dem Baufeld, im Hochformat ist nur für eines Platz
  const SIDINGS = [5.2, 8.3];
  const CARS = [[96, 0], [104.2, 0], [112.4, 0], [66, 1], [74.2, 1]]; // abgestellte Wagen: [Streckenmeter, Gleis]

  /** Gleise neben der Strecke: Beide Laufspuren zweigen zuerst ab, dann die Nebengleise links. */
  function tracks(S0, narrow) {
    const lanes = [L, R].map((side) => ({ side, from: S0 - 120, to: S0 + 190 }));
    return [...lanes, ...SIDINGS.slice(0, narrow ? 1 : 2).map((off, i) => ({ side: L, off, from: S0 - 86 + i * 8, to: S0 + 158 - i * 4 }))];
  }

  /** Hauptbahnhof und alle Bauteile der Baustelle, deren Startpunkt bei Streckenmeter S0 liegt. */
  function layout(S0, narrow) {
    const works = (narrow ? NARROW_PLAN : PLAN).map(([kind, at, side, off, size = 1, mirrored = false], i) => {
      if (Props.KINDS[kind]) return Props.make(kind, S0 + at, side, off);
      const big = SPECS[kind].h * size > 4;
      return { kind, S: S0 + at, side, off, size, flip: mirrored ? -1 : 1, far: big ? 290 : 190, phase: i * 1.7 };
    });
    // Auf schmalen Bildschirmen stünden die Wagen vor dem Baufeld im Weg
    const cars = narrow ? [] : CARS.map(([at, track]) => Props.make("parkedCar", S0 + at, L, SIDINGS[track]));
    return [...Station.layout(S0 + STATION_AT), ...works, ...cars];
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
   * Teile, die hinter dem Hauptbild hängen. Der Ursprung liegt unten in der Bildmitte (samt Schattenstreifen).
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
      // Gezeichnet ist der Bär ganz oben. Fällt er auf den Pfahl, kommt das Seil von der Rolle nach
      const drop = (1 - ramLift(time + item.phase)) * spec.bear.stroke * h;
      const [ropeX, ropeY] = spec.bear.rope;
      if (drop > 1) {
        ctx.strokeStyle = "rgba(92, 74, 54, 0.95)";
        ctx.lineWidth = Math.max(0.7, 0.0045 * h);
        ctx.beginPath();
        for (const side of [-1, 1]) {
          ctx.moveTo(X(ropeX) + side * 0.008 * h, Y(ropeY) - 0.01 * h);
          ctx.lineTo(X(ropeX), Y(ropeY) + drop);
        }
        ctx.stroke();
      }
      if (img) ctx.drawImage(img, X(x0), Y(y0) + drop, (x1 - x0) * w, (y1 - y0) * h);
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

  window.EisebahneSite = { FROM, TO, REACH, layout, tracks, drawBehind, drawFront, lampGlow };
})();
