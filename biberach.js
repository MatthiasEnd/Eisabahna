/**
 * Bahnhof Biberach: das große Empfangsgebäude rechts am Gleis, mit Vordach, Türmchen und niedrigem Anbau.
 *
 * Ein räumlicher Bau aus einzelnen Wänden und Dachflächen (props.js). Bilder und Maße: scripts/build_biberach.py.
 */
(function () {
  const { KINDS, box, sheet, ramp, sprite, stick, make } = window.EisebahneProps;

  const HOUSE_AT = -8; // Giebelwand, gemessen vom Haltepunkt
  const B = 0.3; // Bahnsteig, auf dem das Haus steht
  const APRON = 4.2; // Bahnsteigkante bis Hauswand
  const W = 12.1;
  const L = 34.4;
  const EAVE = B + 11.35;
  const RIDGE = EAVE + 6.75;
  const OUT = 0.65; // Dachüberstand
  const X = APRON;
  const MID = X + W / 2;
  const ANNEX = 13.9;
  const LOW = B + 3.5;

  const fine = (part) => ({ ...part, fine: true });
  const soffit = (x, y, z, w, l) => ({ ...box(x, y, z, w, 0.1, l, null, null, null), under: "hbfCanopyUnder" });
  const platform = (from, n) => Array.from({ length: n }, (_, i) => box(0, 0, from + (n - 1 - i) * 8, X + W + 1, B, 8, i === n - 1 ? "platformFront" : null, "platformSide", "platformTop"));

  /** Dinge auf dem First oder der Dachschräge. z: Meter hinter der Giebelwand, t: 0 an der Traufe, 1 am First. */
  const onRoof = (img, z, t, h) => sprite(img, X - OUT + t * (W / 2 + OUT), EAVE + t * (RIDGE - EAVE), z, h);

  // Vordach vor den Türen
  const CANOPY = { x: X - 2.9, low: B + 3.95, high: B + 4.75, from: 0.2, l: L - 0.4 };
  const POSTS = [32.6, 27, 21.4, 15.8, 10.2, 4.6, 0.5];
  const bay = CANOPY.l / 4;

  KINDS.biberachStation = {
    parts: [
      ...platform(-5, 7),
      // Anbau am fernen Ende
      sheet("bbAnnexRoof", [X - 0.5, LOW], [X + 4.2, LOW + 4.2], L - 0.1, ANNEX + 0.8),
      fine(sheet("bbAnnex", [X, B], [X, LOW], L, ANNEX)),
      // Haupthaus: von hinten nach vorne Kamine, Türmchen, Dach, Wände
      onRoof("bbChimneyA", 28.6, 0.71, 2.95),
      onRoof("bbChimneyB", 25.5, 0.71, 3.25),
      onRoof("bbTurret", 15.8, 0.93, 5.7),
      onRoof("bbChimneyB", 11.2, 0.71, 2.9),
      soffit(X - OUT, EAVE - 0.12, -OUT, OUT + 0.1, L + OUT),
      fine(sheet("bbFront", [X, B], [X, EAVE], 0, L)),
      fine(sheet("bbRoof", [X - OUT, EAVE - 0.05], [MID, RIDGE], -OUT, L + 2 * OUT)),
      onRoof("bbChimneyA", 6.1, 0.71, 2.9),
      box(X, B, 0, W, EAVE - B, 0.05, "bbGable", null, null),
      ramp("bbHip", X - OUT, W + 2 * OUT, [-OUT, EAVE - 0.05], [5.5, RIDGE]),
      // Vordach: Untersicht, Blech, durchbrochener Rand und gusseiserne Säulen
      ...[3, 2, 1, 0].map((i) => ({ ...box(CANOPY.x, CANOPY.low, CANOPY.from + i * bay, 2.9, 0.05, bay, null, null, null), under: "hbfCanopyUnder" })),
      ...[3, 2, 1, 0].map((i) => sheet("bbCanopy", [CANOPY.x, CANOPY.low + 0.05], [X, CANOPY.high], CANOPY.from + i * bay, bay)),
      stick([CANOPY.x, CANOPY.low, CANOPY.from], [X, CANOPY.high, CANOPY.from], 0.14, "mbBeam"),
      ...POSTS.flatMap((z) => [box(CANOPY.x - 0.03, B, z - 0.18, 0.36, 0.2, 0.36, "platformSide", "platformSide", "platformTop"), stick([CANOPY.x + 0.15, CANOPY.low, z], [CANOPY.x + 0.15, B + 0.18, z], 0.18, "bbPost")]),
      ...[3, 2, 1, 0].map((i) => sheet("bbFringe", [CANOPY.x, CANOPY.low - 0.5], [CANOPY.x, CANOPY.low + 0.12], CANOPY.from + i * bay, bay)),
      sprite("platformLamp", 0.7, B, -3.6, 3.2, { glow: [[-0.147, 0.9, 0.17], [0.147, 0.9, 0.17]] })
    ]
  };

  /** Der Bahnhof mit dem Haltepunkt bei Streckenmeter S. */
  function layout(S) {
    return [make("biberachStation", S + HOUSE_AT, 1, 0.5, { far: 330 })];
  }

  // Hier wächst nichts [Seite, von, bis, Abstand], gemessen vom Haltepunkt
  const PLOTS = [[1, HOUSE_AT - 8, HOUSE_AT + L + ANNEX + 5, 60]];

  window.EisebahneBiberach = { PLOTS, layout };
})();
