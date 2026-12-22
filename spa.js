/**
 * Jordanbad kurz hinter Biberach: eine Saunalandschaft, durch die der Zug mitten hindurchfährt.
 *
 * Häuser, Badegäste und Bademeister sind einzelne Bilder (scripts/build_spa.py), Decks, Becken, Liegen und Brennholz
 * räumliche Körper aus props.js. Aufbau und Bewegung folgen dem Muster der Großbaustelle in site.js.
 */
(function () {
  const { SPECS, smooth } = window.EisebahneWorldSpecs;
  const Props = window.EisebahneProps;
  const { box, sprite, make } = Props;
  const DATA = window.EisebahneSpaParts;

  // Badegarten in Metern ab dem Ortsschild sowie seitliche Ausdehnung neben dem Bahndamm
  const FROM = -4;
  const TO = 94;
  const REACH = 30;
  const TOWEL_FPS = 9;

  for (const [kind, p] of Object.entries(DATA)) {
    SPECS[kind] = { ax: 0.5, sway: 0, shadow: 0, ...p, img: kind, src: null, w: (p.px[0] / p.px[1]) * p.h, drawFront };
  }

  /**
   * Gesten der Badegäste: Bildnummern im Raster von Ruhe bis Geste. Meistens stehen sie ruhig da, ab und zu erzählt der
   * Mann mit der Hand, seine Nachbarin lacht, die Frau zieht ihr Tuch enger, der Mann mit dem Eimer nickt.
   * Wie bei den Schafen folgt alles aus der Uhrzeit des Spiels und der phase der Gruppe.
   */
  const REACH_UP = [0, 1, 2, 3, 4];
  const LAUGH = [4, 5, 6];
  const TURN = [0, 1, 2, 3];
  const NOD_PAIR = [0, 4, 5, 6];
  const NOD = [0, 1, 2, 3];
  // [Beginn, Dauer] jeder Bewegung in Sekunden: hin, zurück
  const step = (row, t, there, back, speed) => row[Math.round((row.length - 1) * (smooth(there, there + speed, t) - smooth(back, back + speed, t)))];
  const GESTURES = {
    guestsTalk: { period: 6.4, pick: (t) => (t > 1.6 && t < 3.6 ? step(LAUGH, t, 1.7, 3.1, 0.25) : step(REACH_UP, t, 0.5, 4.4, 0.5)) },
    guestsShawl: { period: 7.4, pick: (t) => (t < 3.6 ? step(TURN, t, 0.6, 2.6, 0.4) : Math.max(step(NOD_PAIR, t, 4.3, 4.85, 0.32), step(NOD_PAIR, t, 5.4, 6, 0.32))) },
    guestBucket: { period: 5.2, pick: (t) => Math.max(step(NOD, t, 1, 1.55, 0.32), step(NOD, t, 2.1, 2.8, 0.32)) }
  };
  for (const [kind, { period, pick }] of Object.entries(GESTURES)) {
    const { px, poses, columns } = DATA[kind];
    const [fw, fh] = px;
    const frames = Array.from({ length: poses }, (_, i) => [(i % columns) * (fw + 2), Math.floor(i / columns) * (fh + 2), fw, fh]);
    Object.assign(SPECS[kind], {
      frames,
      frameAt: (time, phase) => pick((((time + phase * 2.3) % period) + period) % period),
      // Atmen und Gewicht verlagern: Die Füße bleiben stehen, nach oben hin wird die Bewegung größer
      sway: (time, phase) => [0.008 * Math.sin(time * 0.9 + phase * 2) + 0.003 * Math.sin(time * 2.1 + phase), 1 + 0.004 * Math.sin(time * 1.7 + phase)]
    });
  }

  // --- Räumliche Körper -----------------------------------------------------------------------------
  const DECK = 0.16;
  const deck = (x, z, w, l) => box(x, 0, z, w, DECK, l, "spaDeckSide", "spaDeckSide", "spaDeckTop");
  const lounger = (x, z) => [box(x + 0.06, 0, z + 0.1, 0.58, 0.26, 1.7, "woodPost", "spaDeckSide", null), box(x, 0.26, z, 0.7, 0.09, 1.9, "spaDeckSide", "spaDeckSide", "spaLoungerTop")];
  const pool = (w, l) => [box(0, 0, 0, w, 0.18, l, "spaPoolSide", "spaPoolSide", "spaPoolTop"), { type: "steam", x: w * 0.5, y: 0.2, z: l * 0.5, w: w * 0.7, l: l * 0.75, count: 9 }];

  Object.assign(Props.KINDS, {
    spaDeck: { parts: [deck(0, 0, 5.4, 5)] },
    spaPool: { parts: pool(6, 9) },
    spaLounger: { parts: lounger(0, 0) },
    spaWood: { parts: [box(0, 0, 0, 1.6, 1.2, 1.0, "spaWoodFront", "spaWoodSide", "spaWoodSide")] },
    spaLamp: { parts: [sprite("platformLamp", 0.2, 0, 0, 2.7, { glow: [[-0.147, 0.9, 0.17], [0.147, 0.9, 0.17]], shadow: 0.1 })] }
  });

  // Aufstellplan: Bild, Meter ab dem Ortsschild, Seite (-1 links, 1 rechts), Abstand vom Bahndamm, Größe, gespiegelt, Höhe über
  // dem Boden. Laternen stehen hinter den Badegästen und näher am Gleis, so verdecken sie bei der Vorbeifahrt niemanden.
  // Jedes Haus zeigt dem Gleis seine lange Wand: saunaRight rechts, saunaLeft links, gespiegelt umgekehrt.
  const L = -1;
  const R = 1;
  const PLAN = [
    // Einfahrt mit Hecken
    ["hedge", 1, R, 6, 0.55],
    ["hedge", 2, L, 5, 0.55],
    ["bushFlowers", 1.5, R, 3.6],
    ["bushFlowers", 3, L, 2.8, 0.9, true],
    // Plausch auf dem Holzdeck, gegenüber wedelt der Bademeister
    ["spaDeck", 11, L, 2.4],
    ["guestsTalk", 13.6, L, 5, 1, false, DECK],
    ["guestsShawl", 13.2, L, 3.1, 1, false, DECK],
    ["spaLamp", 17.5, R, 0.8],
    ["saunaMaster", 15, R, 2.1],
    ["saunaBucket", 14.4, R, 1.5],
    ["saunaRight", 23, R, 4.4],
    ["spaWood", 26.5, R, 1.9],
    ["guestBucket", 25, L, 2.6, 1, true],
    ["saunaLeft", 33, L, 4.6],
    ["spaWood", 37, L, 2.2],
    ["spaLamp", 28.5, L, 0.9],
    // Becken mit Liegen
    ["spaPool", 38, R, 4],
    ["spaLounger", 39, R, 1.7],
    ["spaLounger", 42, R, 1.7],
    ["spaLounger", 45, R, 1.7],
    ["spaLamp", 60.5, R, 0.8],
    ["treeBirch", 36, R, 12, 0.85],
    ["guestsTalk", 49.5, R, 3.2],
    ["spaPool", 45, L, 4.4],
    ["spaLounger", 47, L, 2.3],
    ["spaLounger", 50, L, 2.3],
    ["guestsShawl", 56.5, L, 2.4],
    // Hintere Häuser
    ["saunaMaster", 58, R, 2.4],
    ["saunaBucket", 57.4, R, 1.7],
    ["spaLamp", 60.5, L, 0.9],
    ["saunaLeft", 66, R, 4.8, 1, true],
    ["saunaRight", 66, L, 4.6, 1, true],
    ["spaDeck", 74, R, 2.2],
    ["guestsShawl", 76, R, 3.0, 1, false, DECK],
    ["spaWood", 71, L, 2.2],
    ["spaLamp", 80, R, 0.8],
    ["guestBucket", 78, L, 2.6],
    // Zweite Reihe, damit der Garten Tiefe bekommt
    ["saunaRight", 47, R, 20],
    ["saunaLeft", 56, L, 19],
    ["treeBirch", 30, L, 19],
    ["pine", 52, L, 13.5, 0.9],
    ["treeBirch", 60, R, 18, 0.9],
    ["treeOak", 80, L, 14, 0.9],
    ["treeBirch", 82, R, 10, 0.95],
    // Ausfahrt
    ["bushFlowers", 86, L, 3],
    ["bushFlowers", 87, R, 3.4, 1.1, true],
    ["hedge", 90, R, 6, 0.55, true],
    ["hedge", 90, L, 6, 0.55]
  ];

  /** Alle Bauteile des Badegartens, dessen Ortsschild bei Streckenmeter S0 steht. */
  function layout(S0) {
    const parts = PLAN.map(([kind, at, side, off, size = 1, mirrored = false, y = 0], i) => {
      if (Props.KINDS[kind]) return make(kind, S0 + at, side, off);
      return { kind, S: S0 + at, side, off, size, y, flip: mirrored ? -1 : 1, far: SPECS[kind].h * size > 4 ? 300 : 190, phase: i * 1.7 };
    });
    parts.push({ kind: "sign", side: R, S: S0, off: 0.35, far: 200, name: "Jordanbad" });
    return parts;
  }

  // --- Bewegte Teile --------------------------------------------------------------------------------
  /** Der Ursprung liegt unten in der Bildmitte. part(bild, höhe) liefert das Bild in passender Auflösung und mit Dunst. */
  function drawFront(ctx, spec, item, w, h, time, part, smokeImage) {
    if (spec.towel) {
      const [tw, th] = spec.towel;
      const frame = Math.floor(time * TOWEL_FPS + item.phase) % spec.frames;
      const img = part(`spaTowel${frame}`, th * h);
      if (img) ctx.drawImage(img, -0.5 * w, -h, tw * w, th * h);
    }
    const steamImage = spec.steam && whiteSteam(smokeImage);
    if (steamImage) {
      const [u, v] = spec.steam;
      drawSteam(ctx, steamImage, (u - 0.5) * w, (v - 1) * h, 0.075 * h, time * 0.17 + item.phase, 6, 0.75);
    }
  }

  /** Badedampf: die Dampfwolke des Spiels, fast weiß aufgehellt und klein gerechnet, damit sie weich bleibt. */
  let steam = null;
  function whiteSteam(image) {
    if (steam || !image) return steam;
    steam = document.createElement("canvas");
    steam.width = 160;
    steam.height = Math.round((image.height / image.width) * 160);
    const c = steam.getContext("2d");
    c.drawImage(image, 0, 0, steam.width, steam.height);
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = "rgba(250, 250, 244, 0.72)";
    c.fillRect(0, 0, steam.width, steam.height);
    return steam;
  }

  /** Weiße Dampfwolken: jede hat ihren festen Takt, steigt, wächst und verweht. */
  function drawSteam(ctx, img, x, y, size, t0, puffs, alpha) {
    const base = ctx.globalAlpha;
    for (let i = 0; i < puffs; i++) {
      const t = (t0 + i / puffs) % 1;
      const r = size * (0.45 + 1.5 * t);
      ctx.globalAlpha = base * alpha * Math.min(1, t * 6) * (1 - t) ** 1.2;
      ctx.drawImage(img, x + size * (1.6 * t * t + 0.4 * Math.sin(i * 2.4 + t * 3)) - r * 1.2, y - r * 1.5 - size * 4 * t, r * 2.4, r * 2);
    }
    ctx.globalAlpha = base;
  }

  window.EisebahneSpa = { FROM, TO, REACH, layout, whiteSteam };
})();
