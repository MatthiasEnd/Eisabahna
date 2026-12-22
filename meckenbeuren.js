/**
 * Meckenbeuren: das Empfangsgebäude links am Gleis und gegenüber der Bahnsteig mit seinem Dach aus Stahl.
 *
 * Beides sind räumliche Bauten aus einzelnen Wänden, Dachflächen und Trägern (props.js). Bilder und Maße:
 * scripts/build_meckenbeuren.py.
 */
(function () {
  const Props = window.EisebahneProps;
  const { KINDS, box, sheet, ramp, sprite, stick, make } = Props;

  const HOUSE_AT = -9; // Vorderkante des Hauses, gemessen vom Haltepunkt
  const HOUSE_L = 30;
  const SHELTER_AT = -3;
  const SHELTER_L = 14;

  const fine = (part) => ({ ...part, fine: true });
  /** Untersicht eines Dachüberstands, sonst sähe man von unten zwischen Rinne und Wand hindurch. */
  const soffit = (x, y, z, w, l) => ({ ...box(x, y, z, w, 0.1, l, null, null, null), under: "hbfCanopyUnder" });

  /** Bahnsteig aus gleich langen Stücken, damit die Platten nicht verzerrt werden. */
  const platform = (x, w, h, from, n) => Array.from({ length: n }, (_, i) => box(x, 0, from + (n - 1 - i) * 8, w, h, 8, i === n - 1 ? "platformFront" : null, "platformSide", "platformTop"));

  // --- Empfangsgebäude ------------------------------------------------------------------------------
  // x von der Hauswand weg vom Gleis, y nach oben, z in Fahrtrichtung. Vorne der Vorbau mit seinem Anbau, dahinter das
  // Haupthaus mit Querbau und Vordach, am Ende ein niedriger Flügel.
  const B = 0.3; // Bahnsteig, auf dem das Haus steht
  const MAIN = 8.65; // Giebelwand des Haupthauses
  const bracket = (z) => [stick([0, B + 2.3, z], [-1.7, B + 3.3, z], 0.13, "mbBeam"), stick([-0.06, B + 2.1, z], [-0.06, B + 3.7, z], 0.16, "mbBeam")];

  KINDS.meckenbeuren = {
    parts: [
      ...platform(-3.3, 14, B, -5, 5),
      // Niedriger Flügel am fernen Ende
      sheet("mbWingRoof", [-0.4, B + 3.3], [4.2, B + 7.6], 19.8, 7.8),
      sheet("dbPlain", [0.02, B + 3.3], [0.02, B + 4.1], 0, 19.9), // Schatten unter der Traufe
      sheet("mbGround", [0, B], [0, B + 3.38], 0, 27.2),
      // Haupthaus: Kamine am First, Wand zum Gleis, Dach
      sprite("mbChimneySmall", 6, B + 14.1, 15.6, 1.1),
      { type: "steam", x: 5.2, y: B + 16.1, z: 13.2, w: 0.3, l: 0.3, count: 7 },
      sprite("mbChimney", 5.2, B + 13, 13.2, 3.1),
      fine(sheet("mbMainSide", [0, B + 3.7], [0, B + 8.3], MAIN, 11.25)),
      soffit(-0.4, B + 8.06, MAIN - 0.2, 0.9, 11.8),
      sheet("mbMainRoof", [-0.42, B + 8.02], [6, B + 14.5], MAIN - 0.2, 11.85),
      ramp("mbMainHip", 2.55, 6.85, [MAIN - 0.2, B + 11.15], [MAIN + 2, B + 14.5]),
      // Querbau mit Giebel zum Gleis
      ramp("mbCrossRoof", -0.42, 4.42, [12.35, B + 7.85], [15.75, B + 12.45]),
      sheet("mbCrossHip", [-0.46, B + 10.9], [0.9, B + 12.45], 14.5, 2.6),
      fine(sheet("mbCrossGable", [-0.44, B + 7.4], [-0.44, B + 11.3], 12.2, 6.5)),
      sprite("mbMainGable", 5.95, B + 4.2, MAIN, 7.2, { w: 12.9 }),
      // Vordach vor den Türen, von schrägen Balken getragen
      ...[19.2, 16.2, 13.2, 10.2].flatMap(bracket),
      sheet("mbCanopy", [-2.6, B + 3.1], [0, B + 4.0], 8.5, 11.8),
      stick([-2.6, B + 3.1, 8.5], [0, B + 4.0, 8.5], 0.17, "mbBeam"),
      // Vorbau mit Walmdach und seinem kleinen Kamin
      sprite("mbChimneySmall", 4.4, B + 7.95, 4.6, 0.95),
      soffit(-0.15, B + 3.95, 0, 0.9, 8.6),
      sheet("mbAnnexRoof", [-0.17, B + 3.95], [4.4, B + 8.2], -0.1, 8.75),
      // Anbau mit den vielen Fenstern unter dem Schleppdach
      soffit(-2.8, B + 2.5, 2.7, 0.7, 5),
      sheet("mbBayRoof", [-2.8, B + 2.45], [-0.1, B + 4.02], 2.7, 5.1),
      { ...box(-2.4, B, 2.9, 2.4, 2.5, 4.3, null, "mbBaySide", null), fine: true },
      sprite("mbBayFront", -1.2, B, 2.9, 3.73, { w: 2.4 }),
      ramp("mbAnnexHip", 2.65, 3.45, [-0.1, B + 6.72], [1.5, B + 8.2]),
      sprite("mbAnnexGable", 4.5, B, 0, 6.95, { w: 9.6 }),
      // Stationsschild mit Uhr an der Ecke des Anbaus
      sprite("mbSign", -2.35, B + 2.35, 2.6, 2.0)
    ]
  };

  // Die Maße oben zählen ab der Hauswand, aufgestellt wird das Ganze an der Bahnsteigkante. Sonst ragte der Bahnsteig auf
  // schmalen Bildschirmen, wo alles näher ans Gleis rückt, über die Schienen.
  const APRON = 3.3;
  const shift = ([x, ...rest]) => [x + APRON, ...rest];
  KINDS.meckenbeuren.parts = KINDS.meckenbeuren.parts.map((p) => {
    if (p.type === "sheet") return { ...p, low: shift(p.low), high: shift(p.high) };
    if (p.type === "stick") return { ...p, a: shift(p.a), b: shift(p.b) };
    return { ...p, x: p.x + APRON };
  });

  // --- Bahnsteigdach --------------------------------------------------------------------------------
  // x vom Rand des Bahnsteigs weg vom Gleis. Drei Querrahmen tragen ein hohes, schräges Dach und zwei niedrige daneben.
  const D = 0.3;
  const X = 0.9;
  const FRAMES = [12, 6, 0];
  const LAMP = { glow: [[-0.147, 0.9, 0.17], [0.147, 0.9, 0.17]] };
  const lowRoof = (x, y) => [
    sheet("mbShelterLow", [x + 2.8, y - 0.12], [x, y], -0.8, 13.6),
    stick([x, y, -0.8], [x + 2.8, y - 0.12, -0.8], 0.13, "mbShelterEdge")
  ];

  KINDS.meckenbeurenShelter = {
    parts: [
      ...platform(0, 8.8, D, -5, 3),
      sprite("platformLamp", 3.4, D, 17, 3.4, LAMP),
      ...lowRoof(X + 4.9, D + 3.35),
      sheet("mbShelterTop", [X + 6.2, D + 4.2], [X + 0.6, D + 5.05], -0.8, 13.6),
      ...FRAMES.map((z) => sprite("mbShelterFrame", X + 3.15, D - 0.02, z, 5.5, { w: 6.3 })),
      sheet("mbShelterGutter", [X + 0.6, D + 5], [X + 0.6, D + 5.17], -0.8, 13.6),
      stick([X + 0.6, D + 5.1, -0.8], [X + 6.2, D + 4.25, -0.8], 0.14, "mbShelterEdge"),
      ...lowRoof(X + 0.3, D + 3.55),
      sheet("mbShelterGutter", [X + 0.28, D + 3.42], [X + 0.28, D + 3.64], -0.8, 13.6),
      sprite("platformLamp", 3.4, D, -3.4, 3.4, LAMP)
    ]
  };

  /** Beide Bauten mit dem Haltepunkt bei Streckenmeter S. */
  function layout(S) {
    return [make("meckenbeuren", S + HOUSE_AT, -1, 0.8, { far: 330 }), make("meckenbeurenShelter", S + SHELTER_AT, 1, 0.5, { far: 330 })];
  }

  // Hier stehen keine Bäume, Garben und Masten [Seite, von, bis, Abstand], gemessen vom Haltepunkt. Der Abstand reicht weit
  // hinaus: Was neben den langen Bauten steht, würde sonst vor ihnen gezeichnet
  const PLOTS = [[-1, HOUSE_AT - 7, HOUSE_AT + HOUSE_L + 4, 90], [1, SHELTER_AT - 7, SHELTER_AT + SHELTER_L + 8, 60]];

  window.EisebahneMeckenbeuren = { PLOTS, layout };
})();
