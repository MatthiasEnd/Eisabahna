/**
 * Der Zug vor dem letzten Waggon und abgestellte Wagen als räumliche Körper (props.js). In den Kurven sieht man ihre Seite.
 * Bilder: scripts/build_train.py. Maße in Metern: x von der Wagenmitte aus, y über der Schiene, z ab dem hinteren Wagenende.
 */
(function () {
  const { KINDS, box, sheet, sprite } = window.EisebahneProps;

  const CARS = 4; // Wagen vor dem letzten Waggon, dahinter die Lok
  const PITCH = 8.2; // von Wagenende zu Wagenende
  const LENGTH = 7.3;
  const CHIMNEY = (CARS + 1) * PITCH + 6.4; // Schornstein der Lok vor dem letzten Wagenende

  const ground = (x) => box(x - 0.95, 0, 0, 1.9, 0, LENGTH - 0.2, null, null, null); // nur Schatten
  const back = (img, x, k) => sprite(img, x, -0.27 * k, 0, 3.65 * k);

  /** Dach und Seitenwand eines Waggons mit der Mitte bei x. dir: 1 rechte, -1 linke Seite. k: Vergrößerung in Höhe und Breite. */
  const carSide = (x, dir, k = 1) => [
    sheet("wagonRoof", [x + dir * 1.16 * k, 2.47 * k], [x + dir * 0.4 * k, 3 * k], -0.1, LENGTH),
    sheet("wagonSide", [x + dir * 1.05 * k, 0], [x + dir * 1.05 * k, 2.5 * k], -0.1, LENGTH)
  ];

  // Kessel, Schornstein und Dome stehen in der Mitte, Wasserkästen, Führerhaus und Triebwerk außen
  const locoSide = (dir, k) => [
    sheet("locoBoiler", [0, 1.05 * k], [0, 3.3 * k], LENGTH - 4.71, 4.71),
    sheet("locoSide", [dir * k, 0], [dir * k, 3.3 * k], 0, LENGTH)
  ];

  /** Im Hochformat ist der Zug etwas größer, siehe _wagonDrawHeight in game.js. */
  const grown = (v) => 1 + ((2 - v.laneM) * 0.9) / 3.65;

  // Je Fahrzeug drei Ansichten: genau von hinten, dazu mit linker oder rechter Seite
  for (const [name, dir] of [["", 0], ["L", -1], ["R", 1]]) {
    const kind = (parts) => ({ l: LENGTH, build: (v) => parts(grown(v)) });
    KINDS[`trainCar${name}`] = kind((k) => [ground(0), ...(dir ? carSide(0, dir, k) : []), back("wagon", 0, k)]);
    KINDS[`trainLoco${name}`] = kind((k) => [ground(0), ...(dir ? locoSide(dir, k) : []), back("locoBack", 0, k)]);
    // Das Heck des letzten Waggons zeichnet renderer.js selbst, mit Fenster und Laterne
    KINDS[`trainTail${name}`] = kind((k) => [ground(0), ...(dir ? carSide(0, dir, k) : [])]);
  }

  /** Abgestellter Wagen mit der Mitte bei x, von hinten und von der Gleisseite gesehen. */
  const parkedCar = (x) => [ground(x), ...carSide(x, -1), back("wagon", x, 1)];

  /** Welche Seite eines Fahrzeugs dreht die Kurve ins Bild? d: Entfernung seines hinteren Endes zur Kamera. */
  function sideInView(world, d) {
    const x = 1.05 * grown(world.view);
    for (const [dir, name] of [[-1, "L"], [1, "R"]]) {
      if ((world.project(dir * x, d + LENGTH).x - world.project(dir * x, d).x) * dir > 0.5) return name;
    }
    return "";
  }

  window.EisebahneTrain = { CARS, PITCH, CHIMNEY, parkedCar, sideInView };
})();
