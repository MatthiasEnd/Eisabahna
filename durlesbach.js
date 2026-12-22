/**
 * Durlesbach: der kleine Bahnhof links am Gleis und das Kloster Reute, das in der Ferne auf seinem Hügel liegt.
 *
 * Der Bahnhof ist ein räumlicher Bau aus einzelnen Wänden und Dachflächen (props.js). Das Kloster besteht aus fünf
 * Gebäudegruppen in verschiedener Entfernung, die sich beim Vorbeifahren gegeneinander verschieben. Bilder und Maße:
 * scripts/build_durlesbach.py.
 */
(function () {
  const { SPECS, lerp, clamp } = window.EisebahneWorldSpecs;
  const Props = window.EisebahneProps;
  const { KINDS, box, sheet, ramp, sprite, stick, make } = Props;
  const DATA = window.EisebahneReuteParts;

  // Im offenen Tal steht keine Straßenbrücke vor dem Kloster (Meter um den Haltepunkt)
  const FROM = -110;
  const TO = 235;
  const HOUSE_AT = -6;

  // --- Bahnhof --------------------------------------------------------------------------------------
  // x vom Gleis weg, y nach oben, z in Fahrtrichtung. Der Vorbau steht vorne, dahinter Haupthaus und Querbau.
  const B = 0.14; // Bahnsteig, auf dem das Haus steht
  const EAVE = B + 3.6;
  const fine = (part) => ({ ...part, fine: true });

  /** Untersicht eines Dachüberstands, sonst sähe man von unten zwischen Rinne und Wand hindurch. */
  const soffit = (x, y, z, w, l) => ({ ...box(x, y, z, w, 0.1, l, null, null, null), under: "hbfCanopyUnder" });

  KINDS.durlesbach = {
    l: 21.5,
    parts: [
      box(-1.1, 0, -5, 9.6, B, 26, "platformFront", "platformSide", "platformTop"),
      // Güterschuppen mit weitem Vordach
      box(0.7, B, 16, 6, 2.7, 4.6, null, "dbShed", null),
      stick([0.7, B + 1.6, 17], [-0.5, B + 2.5, 17], 0.13),
      stick([0.7, B + 1.6, 20], [-0.5, B + 2.5, 20], 0.13),
      sheet("dbRoofMain", [-0.9, B + 2.4], [4.4, B + 5.4], 15.7, 5.2),
      // Haupthaus: Giebel mit Schindeln, Obergeschoss zum Gleis, Dach und Schornstein mit Rauch
      { type: "steam", x: 4.4, y: B + 12.7, z: 7.8, w: 0.3, l: 0.3, count: 7 },
      sprite("dbChimney", 4.5, B + 11, 7.75, 1.75),
      soffit(0.5, B + 5.95, 3.2, 1.2, 5.8),
      box(1, B + 4.4, 3.3, 6, 1.8, 5.7, null, "dbUpper", null),
      sheet("dbRoofMain", [0.5, B + 5.95], [4.4, B + 11.85], 3.2, 9.1),
      sprite("dbGable", 4.45, B + 3.4, 3.3, 8.7, { w: 8.9 }),
      // Querbau mit Giebel zum Gleis, davor der verglaste Windfang
      box(0, B + 3.4, 9, 1.05, 2.55, 0.05, "dbPlain", null, null),
      ramp("dbRoofCross", -0.4, 4.8, [8.6, B + 5.95], [13.3, B + 11.75]),
      fine(sheet("dbCross", [0, B], [0, B + 11.8], 8.9, 8)),
      box(-0.75, B, 9.15, 0.75, 1.95, 1.6, "dbPorchFront", "dbPorchSide", null),
      // Vorbau mit Schriftzug, Laubengang und Walmdach
      soffit(-0.4, EAVE, -0.4, 8.6, 9.5),
      { ...box(0, B, 0, 7.8, 3.6, 9, "dbFront", "dbArcade", null), fine: true },
      ramp("dbRoofFront", -0.4, 8.6, [-0.4, EAVE], [3.3, EAVE + 2.9]),
      sheet("dbRoofSide", [-0.4, EAVE], [3, EAVE + 2.9], -0.4, 9.5),
      sprite("dbFlue", 2.9, EAVE + 0.2, 0.2, 2.5),
      { type: "glow", x: -0.05, y: B + 3.05, z: 0.35, r: 0.75 },
      { type: "glow", x: 7.9, y: B + 3.05, z: 0, r: 0.75 }
    ]
  };

  // --- Kloster Reute --------------------------------------------------------------------------------
  for (const [kind, p] of Object.entries(DATA)) SPECS[kind] = { ax: 0.5, sway: 0, shadow: 0, wide: true, ...p, img: kind, src: null, w: (p.px[0] / p.px[1]) * p.h };
  SPECS.reuteHill = { ax: 0.5, sway: 0, shadow: 0, wide: true, img: "reuteHill", src: null, h: 11, w: (3200 / 140) * 11 };
  SPECS.reuteChapel.smoke = { at: [0.547, 0.545], size: 0.022, alpha: 0.6 }; // Kamin des weißen Pfarrhauses

  const REUTE_AT = 190; // Meter hinter dem Haltepunkt
  const EDGE = 46; // gleisnaher Rand der Anlage in Metern
  const SEEN_FROM = 250; // aus dieser Entfernung stehen die Gruppen genau wie in der Zeichnung zueinander
  // Gruppe und ihre Tiefe hinter der vordersten
  const GROUPS = [["reuteChurch", 14], ["reuteConvent", 11], ["reuteHospital", 3], ["reuteChapel", 0], ["reuteFarm", -2]];
  // Bäume am Hang: Art, Meter vom gleisnahen Rand, Höhe am Hang, Tiefe, Größe
  const TREES = [
    ["treeOak", 3, 2.4, -3, 1.1], ["treeApple", 12, 1.9, -5, 1], ["treeBirch", 22, 1.0, -7, 0.9], ["treeOak", 53, 1.6, -4, 0.95], ["treeApple", 60, 0.6, -8, 1.1],
    ["treeApple", 68, 0.9, -7, 0.9], ["treeBirch", 86, 0.5, -8, 0.8], ["treeApple", 104, 0.4, -9, 1], ["treeOak", 128, 0.6, -7, 1.05], ["treeApple", 142, 0, -9, 1.1],
    ["treeOak", 167, 1.2, 0, 1.2], ["pine", 173, 1.4, 4, 1.1], ["treeOak", -6, 2.4, 8, 1.15], ["pine", -11, 1.8, 10, 1]
  ];

  function monastery(S, view) {
    const k = lerp(0.62, 1, clamp((view.spread - 0.42) / 0.45, 0, 1)); // auf schmalen Bildschirmen rückt die Anlage zusammen
    const edge = EDGE * lerp(0.45, 1, clamp((view.spread - 0.42) / 0.45, 0, 1));
    const put = (kind, x, y, depth, size, i) => {
      const grow = (SEEN_FROM + depth) / SEEN_FROM;
      return { kind, side: -1, S: S + depth, x: (edge + x * k) * grow, y: y * k * grow, size: size * k * grow, flip: 1, far: 690, haze: 0.5, phase: i * 1.3 };
    };
    return [
      put("reuteHill", 80, -0.4, 24, 1, 0),
      ...GROUPS.map(([kind, depth], i) => put(kind, DATA[kind].x, DATA[kind].y, depth, 1, i)),
      ...TREES.map(([kind, x, y, depth, size], i) => put(kind, x, y, depth, size, i))
    ];
  }

  /** Alle Bauteile mit dem Haltepunkt bei Streckenmeter S. */
  function layout(S, view) {
    return [make("durlesbach", S + HOUSE_AT, -1, 3, { far: 300 }), ...monastery(S + REUTE_AT, view)];
  }

  const PLOTS = [[-1, HOUSE_AT - 3, HOUSE_AT + 24, 16]]; // hier wächst nichts: Seite, von, bis, Abstand vom Bahndamm

  window.EisebahneDurlesbach = { FROM, TO, PLOTS, layout };
})();
