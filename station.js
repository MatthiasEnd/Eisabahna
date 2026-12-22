/**
 * Die großen Bahnhöfe Stuttgart und Ulm. Alles besteht aus räumlichen Körpern (props.js), die einzeln in der
 * Zeichenliste stehen. So liegt jedes Teil richtig zwischen Zug, Hindernissen und Landschaft.
 */

/** Hauptbahnhof Ulm: Empfangsgebäude, zwei Bahnsteige und eine Halle aus Eisen und Glas über dem Gleis. Bilder: scripts/build_ulm.py und build_station.py. */
(function () {
  const { KINDS, box, sheet, ramp, sprite, make } = window.EisebahneProps;
  const { clamp, lerp } = window.EisebahneWorldSpecs;

  const BAY = 8;
  const L = -1;
  const R = 1;
  const EDGE = 0.3; // Abstand der Bahnsteigkante vom Rand der Spuren
  const DECK = 0.55; // Höhe des Bahnsteigs
  const DEPTH = 5;
  // Reichweite in Metern vor und hinter dem Haltepunkt, für Bewuchs, Masten und Brücken
  const FROM = -26;
  const TO = 34;
  const REACH = 34;

  const GLOBES = [[-0.147, 0.9, 0.17], [0.147, 0.9, 0.17]]; // Glaskugeln der Laternen als Anteil ihrer Höhe

  /** Pflaster aus gleich großen Feldern von 10 x 10 m, damit die Steine nicht verzerrt werden. */
  const paving = (cols, rows, high) => Array.from({ length: cols * rows }, (_, i) => {
    const row = rows - 1 - Math.floor(i / cols);
    const col = cols - 1 - (i % cols);
    return box(col * 10, 0, row * 10, 10, high, 10, row ? null : "platformSide", col ? null : "platformSide", "squareTop");
  });

  const deck = () => box(0, 0, 0, DEPTH, DECK, BAY, "platformFront", "platformSide", "platformTop");

  // --- Empfangsgebäude (Bilder und Maße: scripts/build_ulm.py) ---
  const HOUSE = 8.9; // Tiefe
  const WINGS = [17.9, 18]; // Länge des nahen und des fernen Flügels samt Ecken
  const MIDDLE = 10.2;
  const fine = (part) => ({ ...part, fine: true });

  function station() {
    const x = DEPTH;
    const ridge = x + HOUSE / 2;
    const eave = DECK + 8.75;
    const top = DECK + 11.5;
    const far = WINGS[0] + MIDDLE;
    const roof = (z, l) => sheet("ulmRoofWing", [x - 0.4, eave - 0.05], [ridge, DECK + 11.85], z, l);
    const chimney = (z) => sprite("ulmChimney", ridge - 1.2, DECK + 10.7, z, 1.9);
    // Von hinten nach vorne: ferner Flügel, Mittelbau, naher Flügel, Giebelwand
    return [
      chimney(far + 13),
      chimney(far + 5),
      roof(far + 9, 9), roof(far, 9),
      fine(sheet("ulmWingFar", [x, DECK], [x, eave], far, WINGS[1])),
      sprite("ulmChimneyTall", ridge - 1.5, top + 0.6, far - 1, 2.2),
      sheet("ulmRoofMiddle", [x - 0.9, top - 0.05], [ridge, top + 2.9], WINGS[0] - 0.3, MIDDLE + 0.6),
      box(x - 0.5, DECK, WINGS[0], HOUSE + 1, 11.5, 0.05, "ulmFlank", null, null),
      ramp("ulmRoofHip", x - 0.9, HOUSE + 1.8, [WINGS[0] - 0.3, top - 0.05], [WINGS[0] + 3.2, top + 1.9]),
      fine(sheet("ulmMiddle", [x - 0.5, DECK], [x - 0.5, top], WINGS[0], MIDDLE)),
      sprite("ulmChimneyTall", ridge - 1.5, top + 0.4, WINGS[0] + 1, 2.2),
      chimney(12.5),
      chimney(5),
      roof(9, WINGS[0] - 9), roof(0, 9),
      fine(sheet("ulmWingNear", [x, DECK], [x, eave], 0, WINGS[0])),
      box(x, 0, 0, HOUSE, DECK, 0.05, "platformFront", null, null),
      sprite("ulmGable", ridge, DECK, -0.02, 12.6, { w: 9.65 })
    ];
  }

  /** Das Ulmer Stellwerk mit seiner dunklen Kanzel, dahinter das Treppenhaus aus Ziegeln. */
  const signalBox = () => [
    box(0, 0, 9.2, 2.6, 11.6, 3.6, "uhfStairsFront", "uhfStairsSide", null),
    sprite("uhfClock", -0.75, 8.1, 10.6, 1.3),
    fine(box(2.4, 0, 1.2, 10, 6, 7.6, "uhfFront", "uhfSide", null)),
    { ...box(1.3, 6, 0, 11.7, 0.1, 9.4, null, null, null), under: "uhfUnder" },
    fine(box(1.3, 6, 0, 12.6, 5.4, 9.4, "uhfCabFront", "uhfCabSide", null))
  ];

  // --- Gleisfeld rechts: zwei Gleise hinter dem Bahnsteig, ein Inselbahnsteig und noch ein Gleis ---
  const SIDINGS = [6.7, 11.2, 18.6]; // Gleismitten in Metern hinter der Bahnsteigkante
  const ISLAND = 12.9;
  const island = () => box(ISLAND, 0, 0, 4, DECK, BAY, "platformFront", "platformSide", "platformTop");

  /** Abgestellter Wagen mit der Mitte bei x, von hinten und von der Gleisseite gesehen. */
  const parkedCar = (x) => [sheet("wagonSide", [x - 1.06, 0.37], [x - 1.06, 3.14], 0, 7.2), sprite("wagon", x, -0.27, 0, 3.65)];

  Object.assign(KINDS, {
    ulmStation: { parts: station() },
    ulmSignalBox: { parts: signalBox() },
    ulmIsland: { parts: [island()] },
    ulmIslandLamp: { parts: [island(), sprite("platformLamp", ISLAND + 2, DECK, 4, 3.4, { glow: GLOBES })] },
    parkedCar: { parts: parkedCar(0) },
    ...Object.fromEntries(SIDINGS.map((x, i) => [`ulmCar${i}`, { parts: parkedCar(x) }])),
    ulmForecourt: { parts: paving(2, 1, 0.05) },
    ulmSquare: { parts: paving(6, 9, 0.1) },
    ulmDeck: { parts: [deck()] },
    ulmDeckLamp: { parts: [deck(), sprite("platformLamp", 2.6, DECK, 4, 3.4, { glow: GLOBES })] },
    ulmCanopy: {
      parts: [
        deck(),
        { ...box(1.7, DECK + 3.7, 0, 3.3, 0.1, BAY, null, null, null), under: "stationCanopy" },
        sprite("stationPost", 3.3, DECK, 0.4, 3.75),
        box(1.7, DECK + 3.28, 0, 3.3, 0.56, BAY, null, "stationValance", null)
      ]
    },
    ulmHallRib: { l: 0.1, build: (v) => [arch(v, "hallRib")] },
    ulmHallFront: { l: 0.1, build: (v) => [arch(v, "hallFront")] },
    ulmHallGlass: { l: BAY, build: glassRoof }
  });

  /** Halbe Breite und Höhe der Halle. Auf schmalen Bildschirmen rücken die Spuren zusammen und die Halle mit ihnen. */
  function hallSize(v) {
    const half = v.edgeM + EDGE * v.spread + 1.65;
    return { half, high: 10 * lerp(0.76, 1, clamp((half - 3.3) / 1.9, 0, 1)) };
  }

  function arch(v, img) {
    const { half, high } = hallSize(v);
    return sprite(img, 0, 0.02, 0, high, { w: half * 2 });
  }

  function glassRoof(v) {
    const { half, high } = hallSize(v);
    const spring = high * 0.49;
    const n = 8;
    const point = (i) => {
      const a = Math.PI * (1 - i / n);
      return [Math.cos(a) * (half - 0.28), spring + Math.sin(a) * (high - spring - 0.3)];
    };
    return Array.from({ length: n }, (_, i) => (i < n / 2 ? sheet("hallGlass", point(i), point(i + 1), 0, BAY) : sheet("hallGlass", point(i + 1), point(i), 0, BAY)));
  }

  const LEFT = [-24, -16, -8, 0, 8, 16, 24].map((at, i, all) => [at, i && i < all.length - 1 ? "ulmDeck" : "ulmDeckLamp"]);
  const RIGHT = [[-24, "ulmDeckLamp"], [-16, "ulmDeck"], [-8, "ulmCanopy"], [0, "ulmCanopy"], [8, "ulmCanopy"], [16, "ulmCanopy"], [24, "ulmDeckLamp"]];
  const ISLANDS = [-24, -16, -8, 0, 8, 16, 24].map((at, i) => [at, i % 2 ? "ulmIsland" : "ulmIslandLamp"]);
  const CARS = [[-19, 0], [-10.8, 0], [-2.6, 0], [10, 1], [18.2, 1], [-30, 2], [-21.8, 2]]; // [Meter hinter dem Halt, Gleis]
  const SIGNAL_BOX_AT = -82;
  const HALL = { from: -12, bays: 4 };

  // Gleise neben der Strecke, gemessen vom Haltepunkt: Die beiden Laufspuren zweigen zuerst ab, von rechts dann das Gleisfeld
  const TRACKS = [
    { side: L, from: -132, to: 106 },
    { side: R, from: -132, to: 106 },
    ...SIDINGS.map((x, i) => ({ side: R, off: EDGE, x, from: [-66, -76, -92][i], to: [68, 74, 94][i] }))
  ];

  // Münsterplatz: Der Platz ist gepflastert, dahinter stehen die Häuser der Stadt, an den Rändern Bäume.
  // [Bild, Meter hinter dem Halt, Abstand vom Bahndamm, Größe, gespiegelt]
  const MINSTER_AT = 118;
  const TOWN = [
    ["ulmOldTown", 169, 14, 1], ["ulmOldTown", 175, 58, 1.05, true],
    ["treeOak", 104, 27, 0.75], ["treeOak", 134, 24, 0.8, true], ["treeOak", 101, 69, 0.8], ["treeBirch", 106, 74, 0.85], ["treeOak", 128, 72, 0.9, true]
  ];
  const PLOTS = [[R, 62, 176, 100], [L, SIGNAL_BOX_AT - 14, 30, 70]]; // hier wächst nichts Wildes: Seite, von, bis, Abstand

  function minster(S) {
    const put = (kind, at, off, size, mirrored, i) => ({ kind, S: S + at, side: R, off, size, flip: mirrored ? -1 : 1, far: 420, phase: i * 1.3 });
    return [
      make("ulmSquare", S + MINSTER_AT - 40, R, 11, { far: 420, to: S + 175 }),
      put("ulmChurch", MINSTER_AT, 29, 1, false, 0),
      ...TOWN.map(([kind, at, off, size, mirrored], i) => put(kind, at, off, size, mirrored, i + 1))
    ];
  }

  /** Alle Bauteile des Bahnhofs mit Haltepunkt bei Streckenmeter S. */
  function layout(S) {
    const items = [
      make("ulmForecourt", S - 34, L, 3, { far: 330 }),
      make("ulmStation", S - 24, L, EDGE, { far: 330 }),
      make("ulmSignalBox", S + SIGNAL_BOX_AT, L, 1.8, { far: 330 }),
      ...minster(S)
    ];
    for (const [at, kind] of ISLANDS) items.push(make(kind, S + at, R, EDGE, { far: 330 }));
    for (const [at, track] of CARS) items.push(make(`ulmCar${track}`, S + at, R, EDGE, { far: 330 }));
    for (const [at, kind] of LEFT) items.push(make(kind, S + at, L, EDGE, { far: 330 }));
    for (const [at, kind] of RIGHT) items.push(make(kind, S + at, R, EDGE, { far: 330 }));
    for (let i = 0; i < HALL.bays; i++) items.push(make("ulmHallGlass", S + HALL.from + i * BAY, R, 0, { far: 330, centered: true }));
    for (let i = 0; i <= HALL.bays; i++) items.push(make(i ? "ulmHallRib" : "ulmHallFront", S + HALL.from + i * BAY, R, 0, { far: 330, centered: true }));
    return items;
  }

  window.EisebahneUlm = { FROM, TO, REACH, PLOTS, TRACKS, layout };
})();

/**
 * Hauptbahnhof Stuttgart: der Bau von Paul Bonatz links der Strecke, mit Schalterhalle, Seitenbau und Uhrturm.
 *
 * Die Fassaden stammen aus zwei schrägen Zeichnungen und sind einzeln gerade gerechnet (scripts/build_hauptbahnhof.py).
 * Maße in Metern: x vom gleisnahen Rand nach außen, at vom Hallenbogen aus in Fahrtrichtung.
 */
(function () {
  const { KINDS, box, sprite, make } = window.EisebahneProps;

  const OFF = 22; // Abstand vom Bahndamm, davor liegt das Baufeld
  const WING = 10.4; // Traufhöhe von Seitenbau und Eckbau
  const TOWER = 25;

  const block = (...args) => ({ ...box(...args), fine: true });
  const canopy = (x, y, z, w, l) => ({ ...box(x, y, z, w, 0.42, l, "hbfCanopy", "hbfCanopy", null), under: "hbfCanopyUnder" });

  Object.assign(KINDS, {
    hbfHall: { parts: [block(11.8, 0, 0, 11, 14.5, 26, "hbfHall", "hbfHallSide", null), canopy(13.1, 1.96, -2.4, 7.8, 2.4)] },
    hbfCorner: { parts: [block(8.4, 0, 0, 3.4, WING, 5, "hbfCorner", "hbfCornerSide", null)] },
    hbfWing: { parts: [block(0, 0, 0, 8.4, WING, 24, "hbfWing", "hbfWingSide", null)] },
    hbfTower: {
      parts: [
        block(-0.6, 0, 0, 6.5, TOWER, 6.5, "hbfTower", "hbfTowerSide", null),
        canopy(-2.6, 1.86, 1.1, 2, 5.3),
        box(0, TOWER, 0.6, 5.3, 0.9, 5.3, "hbfParapet", "hbfParapet", null),
        sprite("hbfStar", 2.65, TOWER + 0.95, 3.2, 3.1, { spin: 0.4 }),
        sprite("hbfRail", 2.65, TOWER + 0.9, 0.6, 0.8)
      ]
    },
    hbfLink: { parts: [block(1.4, 0, 0, 8, 7, 9, null, "hbfLinkSide", null)] },
    hbfEnd: { parts: [block(-0.4, 0, 0, 6, 7, 10, "hbfEnd", "hbfEndSide", null)] },
    hbfNorth: { parts: [block(22.8, 0, 0, 18, 7, 8, "hbfNorth", null, null)] }
  });

  // [Meter hinter dem Hallenbogen, Bauteil, Zeichentiefe]. Die Halle ragt hinter den Seitenbau und muss trotzdem vor ihm gezeichnet werden.
  const PARTS = [[0, "hbfHall", 31.2], [1.5, "hbfCorner"], [6.5, "hbfWing"], [30.5, "hbfTower"], [37, "hbfLink"], [46, "hbfEnd"], [3.5, "hbfNorth", 31.4]];

  /** Alle Bauteile mit dem Hallenbogen bei Streckenmeter S. */
  function layout(S) {
    return PARTS.map(([at, kind, depth]) => make(kind, S + at, -1, OFF, depth ? { far: 420, to: S + depth } : { far: 420 }));
  }

  window.EisebahneStuttgart = { layout };
})();
