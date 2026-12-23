/**
 * Die Donau hinter Ulm: eine eiserne Fachwerkbrücke mit vier steinernen Türmen, darunter der Fluss mit einer
 * Ulmer Schachtel, am Ulmer Ufer der Metzgerturm.
 *
 * Wasser, Böschung und den Bohlenbelag malt der Boden-Shader (ground.js), denn der Fluss reicht von Bildrand zu Bildrand.
 * Er liegt DROP Meter unter den Gleisen. Alles Übrige steht einzeln in der Zeichenliste. Bilder: scripts/build_donau.py.
 * Maße in Metern, gemessen vom Haltepunkt in Ulm in Fahrtrichtung.
 */
(function () {
  const { GOAT_DIST } = window.EisebahneConfig;
  const { KINDS, box, sheet, band, make } = window.EisebahneProps;
  const { SPECS, clamp, lerp } = window.EisebahneWorldSpecs;

  const L = -1;
  const R = 1;
  const FROM = 216; // Ulmer Ende der Brücke
  const BAY = 9; // ein Stück Fachwerk mit drei Feldern
  const BAYS = 7;
  const TO = FROM + BAY * BAYS;
  const INLET = 26; // so viel früher beginnt das Wasser links und rechts der Brücke, sonst verdeckte das Ufer den Fluss bis zuletzt
  const DROP = 1.7;
  const EDGE = 0.3; // Abstand des Fachwerks vom Rand der Seitenwege, wie bei den Bahnsteigen
  const TOWER_GAP = 0.5;

  /** Auf schmalen Bildschirmen ist die Brücke etwas zierlicher, sonst sähe man an den Türmen vorbei kein Wasser. */
  const roomy = (v) => clamp((v.spread - 0.42) / 0.58, 0, 1);

  const towerWide = (v) => lerp(2.8, 3.9, roomy(v));

  function tower(v) {
    const wide = towerWide(v);
    const high = wide * 1.618;
    // Das Gesims ragt über die Mauer hinaus. Um dieses Stück rückt die Vorderseite nach innen, dann treffen sich die Mauern an der Kante
    const ledge = wide * 0.058;
    return [{ ...sheet("donauTurmSeite", [0, 0], [0, high], 0, wide), fine: true }, box(-ledge, 0, ledge, wide, high, wide, "donauTurm", null, null)];
  }

  function truss(v) {
    const top = lerp(4.1, 4.5, roomy(v));
    return [
      // Obergurt von unten, Fachwerk und davor der niedrige Randbalken mit Innenseite und Oberkante
      band([38, 45, 43], [0, top - 0.04], [0.42, top - 0.04], 0, BAY, "donauTraeger"),
      { ...sheet("donauTraeger", [0, 0], [0, top], 0, BAY), fine: roomy(v) > 0.5 }, // auf dem Handy sieht man die gröberen Streifen nicht
      band([44, 51, 48], [-0.18, 0], [-0.18, 0.13], 0, BAY, "donauTraeger"),
      band([78, 88, 82], [-0.18, 0.13], [0, 0.13], 0, BAY, "donauTraeger")
    ];
  }

  Object.assign(KINDS, {
    donauTower: { l: 3.9, build: tower },
    donauTruss: { l: BAY, build: truss }
  });

  // line: Wasserlinie als Anteil der Bildhöhe, darunter liegt die Spiegelung
  const spec = (img, px, h, extra) => ({ img, src: [0, 0, ...px], h, w: (px[0] / px[1]) * h, ax: 0.5, shadow: 0, sway: 0, ...extra });
  Object.assign(SPECS, {
    donauMetzgerturm: spec("donauMetzgerturm", [341, 1111], 21, { foot: 0.01, wide: true }),
    donauWeide: spec("donauWeide", [456, 488], 8.4, { foot: 0.016 }),
    donauSchilf: spec("donauSchilf", [234, 330], 1.9),
    donauSchachtel: spec("donauSchachtel", [1300, 300], 1, { line: 200 / 300 }),
    donauSchwan: spec("donauSchwan", [260, 233], 1, { line: 155 / 233 })
  });

  // Am Ulmer Ufer bleibt der Blick aufs Wasser frei, im Fluss wächst ohnehin nichts: Seite, von, bis, Abstand
  const PLOTS = [L, R].flatMap((side) => [
    [side, 158, FROM - INLET - 3, 46],
    [side, FROM - INLET - 3, TO + 1, 1e4],
    [side, TO + 1, TO + 9, 18]
  ]);

  /** So schwingen die Ufer, x Meter neben der Gleismitte. Dieselbe Formel steht in ground.js. */
  const swing = (x) => 1.1 * Math.sin(x * 0.13 + 1) + 0.9 * Math.sin(x * 0.047);
  const nearShore = (x) => FROM - INLET + swing(x) - 0.9;
  const farShore = (x) => TO + swing(x) * 0.7 - 0.5;

  // An Land: [Art, Meter hinter dem Halt, Seite, Abstand, Größe, gespiegelt]
  const LAND = [
    ["donauMetzgerturm", FROM - 45, L, 8, 1],
    ["donauWeide", TO + 5, R, 12, 1], ["donauWeide", TO + 7, L, 20, 1.1, true], ["donauWeide", TO + 8, R, 46, 0.9, true],
    ["grassTuft", 164, R, 1.2, 1], ["grassTuft", 177, R, 2.6, 0.9, true], ["grassTuft", 188, R, 1, 1.1], ["meadowMound", 184, R, 3.4, 1],
    ["bushFlowers", 176, L, 2.4, 0.9, true], ["grassTuft", 187, L, 1.6, 1, true], ["grassTuft", 201, L, 1.1, 1], ["grassTuft", 207, R, 1.4, 0.9]
  ];
  // Schilf im Ulmer und im Neu-Ulmer Ufer: [Meter neben der Gleismitte, links negativ, Größe]
  const REEDS = [[12.5, 0.8], [13.6, 0.95], [25, 0.9], [38, 1], [39.2, 0.8], [-11.5, 0.85], [-19, 1], [-20, 0.8], [-33, 0.9]];
  const FAR_REEDS = [[8, 1.1], [9.4, 0.9], [22, 1.15], [35, 1], [-7.5, 1], [-15, 1.15], [-16.4, 0.95], [-30, 1.1]];

  /**
   * Was auf dem Wasser treibt, von rechts nach links wie die Donau. at: Meter hinter dem Halt, long: Länge auf schmalen und
   * breiten Bildschirmen, gap: freies Wasser bis zur Brücke, wenn der Zug vorbeifährt, drift: Meter je Zugmeter davor,
   * inlet: schwimmt in der Bucht vor der Brücke.
   */
  const AFLOAT = [
    { kind: "donauSchachtel", at: FROM + 7, side: R, long: [14, 21], gap: 0.3, drift: 0.05, inlet: true },
    { kind: "donauSchachtel", at: FROM + 47, side: L, long: [14, 21], gap: 0.6, drift: -0.05 },
    { kind: "donauSchwan", at: FROM - 6, side: L, long: [1.7, 2], gap: 0.6, drift: -0.02, inlet: true },
    { kind: "donauSchwan", at: FROM - 3, side: L, long: [1.6, 1.8], gap: 3.4, drift: -0.025, inlet: true },
    { kind: "donauSchwan", at: FROM + 30, side: R, long: [1.6, 1.8], gap: 2, drift: 0.03 }
  ];

  /** Halbe Breite der Fahrbahn: So weit reichen die Bohlen. */
  const deck = (v) => v.edgeM + EDGE * v.spread;
  /** Halbe Breite des Damms, auf dem die Türme am Ulmer Ufer stehen. Daneben beginnt die Bucht. */
  const pier = (v) => deck(v) + towerWide(v) + 0.3;

  /** Das Flussbett samt allen Bauteilen mit dem Haltepunkt in Ulm bei Streckenmeter S. */
  function layout(S) {
    const parts = [];
    for (const side of [L, R]) {
      for (let i = 0; i < BAYS; i++) parts.push(make("donauTruss", S + FROM + i * BAY, side, EDGE, { far: 330 }));
      parts.push(make("donauTower", S + FROM - TOWER_GAP - 3.9, side, EDGE, { far: 330 }));
      parts.push(make("donauTower", S + TO + TOWER_GAP, side, EDGE, { far: 330 }));
    }
    LAND.forEach(([kind, at, side, off, size, mirrored], i) => parts.push({ kind, S: S + at, side, off, size, flip: mirrored ? -1 : 1, far: 420, phase: i * 1.3 }));
    for (const [list, shore, y] of [[REEDS, nearShore, 0], [FAR_REEDS, farShore, -1.1]]) {
      list.forEach(([x, size], i) => parts.push({ kind: "donauSchilf", S: S + shore(x), side: Math.sign(x), x: Math.abs(x), size, y, flip: i % 2 ? -1 : 1, far: 330, phase: i }));
    }
    AFLOAT.forEach(({ at, ...item }, i) => parts.push({ ...item, S: S + at, far: 330, phase: i * 2.1 }));
    return { from: S + FROM, to: S + TO, inlet: INLET, stop: S, plots: PLOTS, parts };
  }

  /** Zeichnet ein Boot oder einen Schwan. Vom Ulmer Ufer Verdecktes wird unten abgeschnitten. */
  function drawAfloat(renderer, ctx, item, d, alpha) {
    const g = renderer.game;
    const { world } = g;
    const v = world.view;
    const { river } = world;
    const part = SPECS[item.kind];
    const long = lerp(item.long[0], item.long[1], roomy(v));
    // Der Blick geht über Fahrbahn und Damm hinweg schräg nach unten: So weit daneben taucht das Wasser erst auf
    const clear = (item.inlet ? pier(v) : deck(v)) * (1 + DROP / v.camH);
    const x = item.side * (clear + item.gap + long * 0.5 + Math.max(0, item.drift * (item.drift < 0 ? d - 110 : d)));
    const p = world.project(x, d, 0.035 * Math.sin(g.worldTime * 0.9 + item.phase) - DROP);
    const w = long * p.px;
    const h = w / (part.src[2] / part.src[3]);
    if (p.x + w < 0 || p.x - w > v.w) return;
    const top = p.y - h * part.line;
    const bank = river ? river.from - INLET + swing(x) - (world.S - GOAT_DIST) : 0;
    const seen = bank > 1 ? clamp((world.project(x, bank).y - top) / h, 0, 1) : 1;
    if (seen <= 0) return;
    const img = renderer.bank.get(part.img, part.src, h * g.dpr, renderer.bank.fogAt(d));
    if (!img) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, 0, 0, img.width, img.height * seen, p.x - w * 0.5, top, w, h * seen);
    ctx.globalAlpha = 1;
  }

  window.EisebahneDonau = { DROP, INLET, deck, pier, layout, drawAfloat };
})();
