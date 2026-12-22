/**
 * Hauptbahnhof Ulm: Empfangsgebäude, zwei Bahnsteige und eine Halle aus Eisen und Glas über dem Gleis.
 *
 * Alles besteht aus räumlichen Körpern (props.js) in Feldern von BAY Metern Länge. Jedes Feld steht einzeln in der
 * Zeichenliste, so liegt es richtig zwischen Zug, Hindernissen und Landschaft. Bilder: scripts/build_station.py.
 */
(function () {
  const { KINDS, box, sheet, sprite, make } = window.EisebahneProps;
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

  const deck = () => box(0, 0, 0, DEPTH, DECK, BAY, "platformFront", "platformSide", "platformTop");

  /** Ein Feld des Gebäudes: Wand mit Dach, das zum First hin ansteigt. end: Giebelwand am nahen Ende. */
  function house(wall, height, x, end) {
    const eave = DECK + height;
    const parts = [
      sheet("stationRoof", [x - 0.4, eave - 0.12], [x + 4.5, eave + 3.0], 0, BAY),
      box(x, DECK, 0, 9, height, BAY, null, wall, null)
    ];
    if (end) parts.push(box(x, eave - 8.6, 0, 9, 11.6, 0.1, end, null, null));
    return parts;
  }

  Object.assign(KINDS, {
    ulmWing: { parts: [...house("stationWing", 8.6, DEPTH, null), deck()] },
    ulmWingEnd: { parts: [...house("stationWing", 8.6, DEPTH, "stationEnd"), deck(), sprite("platformLamp", 2.6, DECK, 4, 3.4, { glow: GLOBES })] },
    ulmPavilion: { parts: [...house("stationPavilion", 12, DEPTH - 0.5, null), deck()] },
    ulmPavilionEnd: { parts: [...house("stationPavilion", 12, DEPTH - 0.5, "pavilionEnd"), deck()] },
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

  const LEFT = [[-24, "ulmWingEnd"], [-16, "ulmWing"], [-8, "ulmPavilionEnd"], [0, "ulmPavilion"], [8, "ulmWing"], [16, "ulmWing"], [24, "ulmDeckLamp"]];
  const RIGHT = [[-24, "ulmDeckLamp"], [-16, "ulmDeck"], [-8, "ulmCanopy"], [0, "ulmCanopy"], [8, "ulmCanopy"], [16, "ulmCanopy"], [24, "ulmDeckLamp"]];
  const HALL = { from: -12, bays: 4 };

  /** Alle Bauteile des Bahnhofs mit Haltepunkt bei Streckenmeter S. */
  function layout(S) {
    const items = [];
    for (const [at, kind] of LEFT) items.push(make(kind, S + at, L, EDGE, { far: 330 }));
    for (const [at, kind] of RIGHT) items.push(make(kind, S + at, R, EDGE, { far: 330 }));
    for (let i = 0; i < HALL.bays; i++) items.push(make("ulmHallGlass", S + HALL.from + i * BAY, R, 0, { far: 330, centered: true }));
    for (let i = 0; i <= HALL.bays; i++) items.push(make(i ? "ulmHallRib" : "ulmHallFront", S + HALL.from + i * BAY, R, 0, { far: 330, centered: true }));
    return items;
  }

  window.EisebahneUlm = { FROM, TO, REACH, layout };
})();
