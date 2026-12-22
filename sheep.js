/**
 * Schafe am Streckenrand: Sie grasen, heben ab und zu den Kopf, schauen dem Zug nach und grasen weiter.
 *
 * Die Bilder vom erhobenen Kopf (0) bis zum Maul im Gras (LAST) baut scripts/build_sheep.py als Raster.
 * Welches gerade dran ist, folgt nur aus der Uhrzeit des Spiels und der `phase` des Schafs. So muss nichts mitgezählt
 * werden, in der Pause steht die Herde still, und jedes Schaf hat seinen eigenen Rhythmus.
 */
(function () {
  const { SPECS, smooth, lerp } = window.EisebahneWorldSpecs;

  // Raster des Bildes, ausgegeben von scripts/build_sheep.py
  const W = 329;
  const H = 330;
  const GAP = 2;
  const COLUMNS = 4;
  const COUNT = 13;
  const LAST = COUNT - 1;

  const FRAMES = Array.from({ length: COUNT }, (_, i) => [(i % COLUMNS) * (W + GAP), Math.floor(i / COLUMNS) * (H + GAP), W, H]);
  const HEIGHT_M = 1.3; // bis zum Scheitel bei erhobenem Kopf, der Rücken liegt bei gut einem Meter

  SPECS.sheep = {
    img: "sheep", src: FRAMES[0], frames: FRAMES, h: HEIGHT_M, w: (W / H) * HEIGHT_M, ax: 0.5, shadow: 0, sway: 0,
    foot: 0.045, // Die Hufe stehen verschieden weit vorne: Der Bodenpunkt liegt in ihrer Mitte
    // Hufe als Anteil des Bildes [x, y]: Dort liegt je ein kleiner Schatten, damit alle vier Beine fest im Gras stehen
    hooves: [[0.38, 0.965], [0.512, 0.992], [0.73, 0.886], [0.915, 0.912]]
  };

  /** Bildnummer zur Zeit `time`. phase: 0..2π, für jedes Schaf anders. */
  function frameAt(time, phase) {
    const own = phase / (Math.PI * 2);
    const period = 8 + own * 6;
    const clock = time / period + own * 7.3;
    const round = Math.floor(clock);
    const t = (clock - round) * period;
    const mood = (own * 13.7 + round * 0.618) % 1; // jede Runde etwas anders
    // Meistens ganz hoch, manchmal nur ein kurzer Blick über das Gras
    const top = mood < 0.68 ? 0 : 4;
    const look = 1.6 + mood * 2.2;
    const up = smooth(0, 1.1, t) - smooth(1.1 + look, 2.5 + look, t);
    // Beim Grasen zupft das Schaf: Das Maul ruckt immer wieder ein kleines Stück hoch
    const pull = Math.max(0, Math.sin(t * 4.2 + phase)) * 1.6 * smooth(-0.3, 0.3, Math.sin(t * 0.9 + phase * 3));
    return Math.round(lerp(LAST - pull, top, up));
  }

  window.EisebahneSheep = { frameAt };
})();
