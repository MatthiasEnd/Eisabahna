/**
 * Kamera, Streckenverlauf & Tiefenlandschaft für „Auf de schwäbsche Eisebahne“
 *
 * Alles im Bild hängt an EINER Lochkamera: Größe, Bodenhöhe und Bewegung eines Objekts folgen nur aus
 * seiner Entfernung (~1/d). Boden, Bäume, Dörfer und Berge laufen dadurch auf denselben Fluchtpunkt zu,
 * und das Auge bekommt keine widersprüchlichen Bewegungen zu sehen.
 */
(function () {
  const CFG = window.EisebahneConfig;
  const { PLAYER_Z, WAGON_Z, TIE_M, M_PER_Z, GOAT_DIST, UNIT_PX } = CFG;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, v) => {
    const t = clamp((v - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // Sanfte Kurven: Richtung des Gleises (Radiant) als Summe zweier langer Wellen.
  // Die Richtung pendelt um 0, deshalb bleibt die Sonne immer in Fahrtrichtung.
  const CURVES = [
    { amp: 0.17, len: 74, phase: 0 },
    { amp: 0.058, len: 31, phase: 0 }
  ];

  /**
   * Die große Kurve hinter Meckebeure: vom Bodensee zurück nach Schtuegert. Gebaut wie bei der echten Bahn: Die Krümmung
   * nimmt am Anfang gleichmäßig zu (Anteil EASE der Länge), bleibt dann gleich und nimmt am Ende wieder ab.
   * Der Himmel dreht sich genau um ein ganzes Bild weiter, deshalb steht die Sonne danach wieder in Fahrtrichtung.
   */
  const TURN_ANGLE = 1.75; // Radiant, gut 100 Grad nach rechts
  const EASE = 0.3;
  const CALM_BEND = 0.22; // Mit „Ruhiger Kamera“ nur ein sanfter Bogen, der zur alten Richtung zurückkehrt

  /** Richtung der Kurve und ihr Integral über die Strecke am Streckenmeter S. */
  function bendAt(turn, S) {
    const length = turn.to - turn.from;
    const u = clamp((S - turn.from) / length, 0, 1);
    const k = TURN_ANGLE / (1 - EASE);
    let angle;
    let path;
    if (u < EASE) {
      angle = (k * u * u) / (2 * EASE);
      path = (k * u * u * u) / (6 * EASE);
    } else if (u <= 1 - EASE) {
      angle = k * (u - EASE / 2);
      path = k * ((u * u) / 2 - (EASE * u) / 2 + (EASE * EASE) / 6);
    } else {
      const v = 1 - u;
      angle = TURN_ANGLE - (k * v * v) / (2 * EASE);
      path = TURN_ANGLE / 2 - TURN_ANGLE * v + (k * v * v * v) / (6 * EASE);
    }
    const wave = Math.PI * 2 * u;
    const calmAngle = CALM_BEND * 0.5 * (1 - Math.cos(wave));
    const calmPath = CALM_BEND * 0.5 * (u - Math.sin(wave) / (Math.PI * 2));
    const beyond = Math.max(0, S - turn.to) * TURN_ANGLE;
    return [lerp(calmAngle, angle, turn.amount), lerp(calmPath * length, path * length + beyond, turn.amount)];
  }

  // Trittsteine für die Landschaft: Bildausschnitt, Höhe in Metern und Fußpunkt je Kulisse
  const SPECS = {
    pine: { img: "pine", src: [28, 2, 323, 449], h: 8.6, ax: 0.5, shadow: 0.3, sway: 0.012 },
    treeOak: { img: "treeOak", src: [0, 0, 413, 480], h: 8.2, ax: 0.49, shadow: 0.36, sway: 0.01 },
    treeApple: { img: "treeApple", src: [0, 0, 432, 480], h: 5.4, ax: 0.5, shadow: 0.34, sway: 0.012 },
    treeBirch: { img: "treeBirch", src: [0, 0, 310, 480], h: 7.8, ax: 0.5, shadow: 0.3, sway: 0.016 },
    bushFlowers: { img: "bushFlowers", src: [0, 0, 485, 340], h: 1.6, ax: 0.5, shadow: 0.42, sway: 0.018 },
    berries: { img: "berries", src: [1, 49, 392, 241], h: 1.15, ax: 0.52, shadow: 0.42, sway: 0.018 },
    grassTuft: { img: "grassTuft", src: [1, 1, 246, 358], h: 0.92, ax: 0.5, shadow: 0, sway: 0.03 },
    meadowMound: { img: "meadowMound", src: [1, 1, 418, 199], h: 0.62, ax: 0.5, shadow: 0, sway: 0 },
    hay: { img: "hay", src: [73, 28, 239, 331], h: 1.5, ax: 0.49, shadow: 0.5, sway: 0 },
    pole: { img: "pole", src: [1, 1, 189, 449], h: 5.8, ax: 0.5, shadow: 0.27, sway: 0 },
    hedge: { img: "hedge", src: [14, 11, 886, 159], h: 3.0, ax: 0.5, shadow: 0, sway: 0, wide: true },
    juniper: { img: "juniper", src: [0, 0, 179, 470], h: 3.4, ax: 0.5, shadow: 0.55, sway: 0.006 },
    rockA: { img: "rockA", src: [0, 0, 616, 330], h: 3.6, ax: 0.5, shadow: 0, sway: 0 },
    rockB: { img: "rockB", src: [0, 0, 374, 372], h: 4.4, ax: 0.5, shadow: 0, sway: 0 },
    farm: { img: "farm", src: [0, 68, 620, 260], h: 9.2, ax: 0.5, shadow: 0, sway: 0, wide: true },
    forestMixed: { img: "forestMixed", src: [39, 32, 1152, 298], h: 12, ax: 0.5, shadow: 0, sway: 0, wide: true },
    forestPine: { img: "forestPine", src: [31, 32, 1133, 298], h: 12.5, ax: 0.5, shadow: 0, sway: 0, wide: true },
    villageSpire: { img: "villageSpire", src: [0, 13, 1028, 317], h: 17, ax: 0.5, shadow: 0, sway: 0, wide: true },
    villageOnion: { img: "villageOnion", src: [17, 50, 1072, 280], h: 16, ax: 0.5, shadow: 0, sway: 0, wide: true },
    // Bild und Maße aus scripts/build_ulm.py
    ulmChurch: { img: "ulmChurch", src: [0, 0, 820, 1083], h: 50.14, foot: 0.0062, ax: 0.5, shadow: 0, sway: 0, wide: true },
    ulmOldTown: { img: "ulmOldTown", src: [0, 0, 1577, 611], h: 15.2, ax: 0.5, shadow: 0, sway: 0, wide: true },
    hillFields: { img: "hillFields", src: [55, 44, 1200, 192], h: 9.5, stretch: 1.9, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    hillVineyard: { img: "hillVineyard", src: [59, 27, 1185, 209], h: 13, stretch: 1.4, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    hillForest: { img: "hillForest", src: [48, 31, 1208, 205], h: 11, stretch: 1.7, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    albCliff: { img: "albCliff", src: [21, 9, 1210, 345], h: 38, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    albCastle: { img: "albCastle", src: [12, 9, 900, 313], h: 40, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    albRound: { img: "albRound", src: [12, 10, 961, 250], h: 30, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    albRidge: { img: "albRidge", src: [17, 14, 1023, 323], h: 37, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    windTurbine: {
      img: "windmillTower", src: [0, 0, 174, 934], h: 25, ax: 0.5, shadow: 0.36, sway: 0,
      // Drehpunkt als Anteil des Turmbilds, Längen als Anteil seiner Höhe
      rotor: { hub: [0.1759, 0.0887], tip: 0.4475, root: 0.0322, width: 0.0732, nose: [0.0898, 0.0819] }
    },
    bridgeArch: { img: "bridgeArch", src: [0, 0, 1560, 424], h: 9.4, ax: 0.5, shadow: 0, sway: 0, wide: true }
  };
  // stretch: zieht einen Hügel in die Breite, denn die Alb ist weit und flach gewellt
  for (const s of Object.values(SPECS)) s.w = (s.src[2] / s.src[3]) * s.h * (s.stretch || 1);

  // Lichte Weite der Straßenbrücke im Bild (Anteil der Bildbreite)
  const BRIDGE_OPENING = 306 / 1560;

  // Landschaftscharakter je Streckenabschnitt (Fortschritt der Runde: Schtuegert 0, Ulm 0.2, Biberach 0.4,
  // Durlesbach 0.6, Meckebeure 0.8). Alle Werte sind Wahrscheinlichkeiten je Streckenstück und Seite:
  // near: Baum in Gleisnähe, orchard: Streuobst, hay: Garben, heath: Wacholderheide, sheep: Schafherde,
  // hedge: Feldhecke, grove: Baumgruppe in der Ferne, forest: Waldrand, village: Dorf oder Hof, alb: Albberg.
  // open: Auf diesen Seiten (-1 links, 1 rechts) steht nichts Hohes, damit ein Wahrzeichen in der Ferne frei zu sehen ist.
  // Weite entsteht vor allem durch das, was fehlt: Der Blick soll meistens bis zum Albtrauf reichen.
  const BASE = { near: 0.14, orchard: 0.05, hay: 0.12, heath: 0, sheep: 0.04, hedge: 0.1, grove: 0.3, forest: 0.16, village: 0.1, alb: 0.3 };
  const MIXED = ["treeOak", "treeBirch", "treeApple"];
  const REGIONS = [
    // Schtuegert: Weinberge und Obstwiesen im Neckartal
    { at: 0.0, trees: ["treeApple", "treeOak", "treeBirch"], near: 0.3, orchard: 0.22, village: 0.16, hills: ["hillVineyard", "hillVineyard", "hillFields"] },
    { at: 0.055, trees: MIXED, orchard: 0.12, hay: 0.2, hills: ["hillFields", "hillVineyard", "hillFields"], alb: 0.4 },
    // Albaufstieg durch den Hangwald, dann Wacholderheide und weite Hochfläche
    { at: 0.09, trees: ["pine", "treeOak", "treeBirch"], near: 0.35, forest: 0.6, grove: 0.4, hay: 0, hills: ["hillForest"], alb: 0.6 },
    { at: 0.112, trees: ["treeOak", "pine"], near: 0.05, heath: 0.75, sheep: 0.3, hay: 0, hedge: 0, village: 0.03, forest: 0.1, hills: ["hillFields", "hillForest"], alb: 0.45 },
    { at: 0.15, trees: MIXED, near: 0.06, hay: 0.2, heath: 0.12, grove: 0.22, hills: ["hillFields"], alb: 0.3 },
    // Hinter Ulm: flache Felder an der Donau, dann noch einmal Heide und Wald
    { at: 0.225, trees: ["treeBirch", "treeOak"], near: 0.08, hay: 0.26, hills: ["hillFields"], village: 0.12, alb: 0.2 },
    { at: 0.29, trees: ["treeOak", "pine"], near: 0.05, heath: 0.6, sheep: 0.26, hay: 0.05, hedge: 0.03, hills: ["hillFields", "hillForest"], alb: 0.45 },
    { at: 0.345, trees: ["pine", "treeBirch", "treeOak"], near: 0.22, forest: 0.42, grove: 0.4, hills: ["hillForest", "hillFields"] },
    // Hinter Biberach: Oberschwaben mit weiten Feldern, dann Tannenwald im Tal von Durlesbach
    { at: 0.425, trees: ["treeOak", "treeBirch"], near: 0.06, hay: 0.3, sheep: 0.08, hills: ["hillFields"], village: 0.12, alb: 0.2 },
    // Links bleibt der Blick frei auf das Kloster Reute
    { at: 0.49, trees: ["treeOak", "treeBirch"], near: 0.06, hay: 0.3, sheep: 0.12, hills: ["hillFields"], alb: 0.2, open: [-1] },
    { at: 0.54, trees: ["pine", "pine", "treeBirch"], near: 0.35, forest: 0.55, grove: 0.45, hay: 0.1, sheep: 0.12, hills: ["hillForest"], alb: 0.35, open: [-1] },
    // Hinter Durlesbach: aus dem Tal hinaus in die Felder, dann Obst bis zum Horizont rund um Meckebeure
    { at: 0.63, trees: MIXED, near: 0.12, orchard: 0.2, hay: 0.2, hills: ["hillFields", "hillForest"], open: [-1] },
    { at: 0.665, trees: MIXED, near: 0.12, orchard: 0.2, hay: 0.2, hills: ["hillFields", "hillForest"] },
    { at: 0.72, trees: ["treeApple", "treeApple", "treeOak"], near: 0.2, orchard: 0.45, hills: ["hillFields", "hillForest"], alb: 0.2 },
    // Hinter Meckebeure ist alles offen bis zum Bodensee. In der Kurve bleibt die Außenseite frei, innen kommen Obst und Hügel
    { at: 0.785, trees: MIXED, near: 0, hay: 0.3, sheep: 0.16, hills: ["hillFields"], open: [-1, 1] },
    { at: 0.9, trees: ["treeApple", "treeApple", "treeOak"], near: 0.16, orchard: 0.4, hay: 0.2, hills: ["hillVineyard", "hillForest"], alb: 0.4, open: [-1] },
    { at: 0.95, trees: ["treeApple", "treeOak", "treeBirch"], near: 0.24, orchard: 0.25, village: 0.16, hills: ["hillVineyard", "hillVineyard", "hillFields"] }
  ].map((region) => ({ ...BASE, open: [], ...region }));

  // Reine Gelände in der Liste der Bauwerke: Ihre Bauteile stehen als eigene Einträge daneben
  const GROUNDS = ["site", "yard", "spa", "valley", "shore", "town", "river"];

  const CHUNK_M = 24;
  const HILL_CHUNK_M = 90;
  const FAR_M = 430; // Bäume, Hecken, Dörfer
  const HILL_FAR_M = 900; // Hügelkulissen
  const POLE_GAP_M = 30;

  function seeded(seed) {
    let a = (seed * 0x9e3779b1) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const SWITCH_M = 34; // so lang ist eine Weiche mindestens, weiter außen liegende Gleise zweigen länger ab (auch in ground.js)
  const TRACK_SPREAD = 0.75;

  class EisebahneWorld {
    constructor() {
      this.S = 0; // Streckenmeter der Ziege
      this.camX = 0; // Seitliche Kameraposition in Metern
      this.camV = 0;
      this.calm = false;
      this.curveAmount = 1;
      this.followAmount = 1;
      this.speed = 0; // m/s, für Bewegungsunschärfe
      this.view = null;
      this.seed = 1;
      this.chunks = new Map();
      this.hillChunks = new Map();
      this.structures = [];
      this.turn = null;
      this.turned = 0;
      this.progressAt = () => 0;
      this.resize(800, 600);
      this.reset();
    }

    // --- Kamera -------------------------------------------------------------------------------
    resize(w, h) {
      const aspect = clamp((w / h - 0.6) / 0.6, 0, 1);
      const horizonY = h * lerp(0.415, 0.375, aspect);
      const goatY = h * lerp(0.85, 0.872, aspect);

      // Maßstab & Spurbreite: im Querformat 2 m breite Spuren, im Hochformat rücken sie zusammen
      const fit = (w * 0.94) / (3 * UNIT_PX);
      const maxUnit = Math.min(h / 648, 1.75);
      let unit = maxUnit;
      if (fit / 2 < maxUnit) unit = Math.min(maxUnit, fit / 1.03, Math.max(0.8, fit / Math.SQRT2 / 1.03));
      const laneM = clamp(fit / unit, 1.0, 2.0);

      const goatPx = UNIT_PX * unit; // Pixel pro Meter auf Höhe der Ziege
      const focal = goatPx * GOAT_DIST;
      const halfView = (w * 0.5) / goatPx;
      const narrow = (2.0 - laneM) / 1.0;
      this.view = {
        w,
        h,
        cx: w * 0.5,
        horizonY,
        goatY,
        unit,
        laneM,
        focal,
        camH: (goatY - horizonY) / goatPx,
        edgeM: laneM * 1.62,
        gaugeM: lerp(0.68, 0.47, narrow),
        sleeperM: lerp(1.02, 0.7, narrow),
        // Auf schmalen Bildschirmen rückt die Landschaft näher ans Gleis, sonst sähe man sie nie groß
        spread: clamp(halfView / 3.9, 0.42, 1.5),
        entityScale: lerp(1, 0.9, narrow),
        follow: lerp(0.34, 0.12, narrow)
      };
    }

    distOf(z) {
      return GOAT_DIST + (PLAYER_Z - z) * M_PER_Z;
    }

    zOf(dist) {
      return PLAYER_Z - (dist - GOAT_DIST) / M_PER_Z;
    }

    get wagonDist() {
      return this.distOf(WAGON_Z);
    }

    _syncCurve() {
      const cam = this.S - GOAT_DIST;
      this._bends = CURVES.map((c) => {
        const a = cam / c.len + c.phase;
        return { amp: c.amp * this.curveAmount, len: c.len, a, sin: Math.sin(a), cos: Math.cos(a) };
      });
      if (this.turn && cam > this.turn.to) {
        this.turned += TURN_ANGLE * Math.round(this.turn.amount);
        this.turn = null;
      }
      this._bend = this.turn ? bendAt(this.turn, cam) : [0, 0];
      this.heading = this._bends.reduce((sum, b) => sum + b.amp * b.sin, this.turned + this._bend[0]);
    }

    /** Seitlicher Versatz der Gleismitte (m) in dist Metern vor der Kamera, relativ zur Blickrichtung. */
    curveAt(dist) {
      let x = 0;
      for (const b of this._bends) {
        x += b.amp * (b.len * (b.cos - Math.cos(b.a + dist / b.len)) - dist * b.sin);
      }
      const { turn } = this;
      const S = this.S - GOAT_DIST;
      if (turn && S + dist > turn.from) x += bendAt(turn, S + dist)[1] - this._bend[1] - dist * this._bend[0];
      return x;
    }

    /** Lochkamera: Punkt x Meter neben der Gleismitte, dist Meter voraus, y Meter über dem Boden. */
    project(x, dist, y = 0) {
      const v = this.view;
      const d = Math.max(0.6, dist);
      const px = v.focal / d;
      return {
        x: v.cx + (this.curveAt(d) + x - this.camX) * px,
        y: v.horizonY + (v.camH - y) * px,
        px,
        d
      };
    }

    projectLane(lane, z) {
      const p = this.project(lane * this.view.laneM, this.distOf(z));
      p.scale = p.px / UNIT_PX;
      return p;
    }

    /** Bildverschiebung sehr weit entfernter Dinge (Berge, Wolken, Sonne) durch die Blickrichtung. */
    get panX() {
      return -this.heading * this.view.focal;
    }

    setCalm(calm, instant = false) {
      this.calm = calm;
      if (instant) {
        if (this.turn) this.turn.amount = calm ? 0 : 1;
        this.curveAmount = calm ? 0.3 : 1;
        this.followAmount = calm ? 0.35 : 1;
        this._syncCurve();
      }
    }

    // --- Fortbewegung -------------------------------------------------------------------------
    advance(meters, dt, laneX) {
      this.S += meters;
      this.speed = dt > 0 ? lerp(this.speed, meters / dt, Math.min(1, dt * 6)) : this.speed;

      const ease = Math.min(1, dt * 1.2);
      this.curveAmount += ((this.calm ? 0.3 : 1) - this.curveAmount) * ease;
      this.followAmount += ((this.calm ? 0.35 : 1) - this.followAmount) * ease;

      // Die Kurve legt sich fest, sobald der Zug sie erreicht. Ein späterer Wechsel der Einstellung gilt erst danach
      const { turn } = this;
      if (turn) {
        if (this.S < turn.from - 20) turn.goal = this.calm ? 0 : 1;
        turn.amount += (turn.goal - turn.amount) * ease;
      }

      // Kamera folgt der Ziege weich (kritisch gedämpfte Feder, kein Überschwingen)
      const target = laneX * this.view.laneM * this.view.follow * this.followAmount;
      const omega = 5.2;
      const steps = Math.max(1, Math.ceil(dt / 0.017));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        this.camV += (omega * omega * (target - this.camX) - 2 * omega * this.camV) * h;
        this.camX += this.camV * h;
      }

      this._syncCurve();
      this._stream();
    }

    reset(seed = 1) {
      this.seed = seed;
      this.S = 0;
      this.camX = 0;
      this.camV = 0;
      this.chunks.clear();
      this.hillChunks.clear();
      this.structures = [];
      this.nextBridge = 78;
      this.turn = null; // die große Kurve, sobald sie in Sicht kommt
      this.turned = 0; // Richtung aus allen schon gefahrenen Kurven
      this.lake = null; // Blick auf den Bodensee, siehe bodensee.js
      this._syncCurve();
      this._stream();
    }

    // --- Landschaft ---------------------------------------------------------------------------
    _stream() {
      const cam = this.S - GOAT_DIST;
      this._streamInto(this.chunks, CHUNK_M, cam, FAR_M, (i) => this._makeChunk(i));
      this._streamInto(this.hillChunks, HILL_CHUNK_M, cam, HILL_FAR_M, (i) => this._makeHillChunk(i));

      while (this.nextBridge < cam + FAR_M) {
        const clash = this.structures.some((s) =>
          GROUNDS.includes(s.kind) ? this._siteTouches(s, this.nextBridge) : !s.onSite && !s.afield && s.kind !== "bridge" && Math.abs(s.S - this.nextBridge) < 26
        );
        if (clash) {
          this.nextBridge += 30;
          continue;
        }
        this.structures.push({ kind: "bridge", S: this.nextBridge });
        this.nextBridge += 270 + seeded(this.seed * 31 + Math.round(this.nextBridge))() * 150;
      }
      this.structures = this.structures.filter((s) => (s.end || s.to || s.S) > cam - 6);
    }

    _streamInto(map, size, cam, far, make) {
      const first = Math.floor((cam + 1) / size);
      const last = Math.floor((cam + far) / size);
      for (const key of map.keys()) if (key < first || key > last) map.delete(key);
      for (let i = first; i <= last; i++) if (!map.has(i)) map.set(i, make(i));
    }

    _region(S) {
      const p = this.progressAt(S);
      let best = REGIONS[0];
      for (const r of REGIONS) if (p >= r.at) best = r;
      return best;
    }

    /** Freier Sichtraum um Stationen, Wahrzeichen & Brücken. */
    _isReserved(side, S, off, wide) {
      return this.structures.some((s) => {
        if (s.kind === "bridge") return Math.abs(s.S - S) < 3 && off < 24;
        if (GROUNDS.includes(s.kind) || s.onSite) return false; // regelt _isDugUp
        if (s.side !== side || (s.wideOnly && !wide)) return false;
        return S > s.S - s.clear && S < s.S + 7 && off < s.reach;
      });
    }

    /** Auf dem Baufeld wächst nichts mehr außer ein paar zähen Grasbüscheln. Die Telegrafenmasten bleiben. */
    _isDugUp(item) {
      const { kind, S, off, phase } = item;
      if (this._inYard(S, off)) return true;
      // Münsterplatz in Ulm, Bahnhöfe Biberach, Durlesbach und Meckebeure
      if (this.structures.some((s) => s.plots && !(s.keepPoles && kind === "pole") && s.plots.some(([side, from, to, reach]) => item.side === side && S > s.stop + from && S < s.stop + to && off < reach))) return true;
      if (kind === "pole") return this._poleOnTrack(S);
      if (this._onTrack(item.side, S, off)) return true;
      if (kind === "grassTuft" && phase < 2) return false;
      return this.structures.some((s) => (s.kind === "site" || s.kind === "spa") && S > s.from && S < s.to && off < s.reach);
    }

    /** Reicht die Telegrafenleitung bis zu diesem Streckenmeter? In Bahnhöfen ohne Masten ist sie unterbrochen. */
    hasPole(S) {
      return !this._isDugUp({ kind: "pole", S, side: -1, off: 1.55 });
    }

    /** Im Bahnhof Ulm stehen Bahnsteige: kein Bewuchs, keine Masten. */
    _inYard(S, off = 0) {
      return this.structures.some((s) => s.kind === "yard" && S > s.from && S < s.to && off < s.reach);
    }

    _siteTouches(site, S) {
      const { before = 8, after = 8 } = site;
      return S > site.from - before && S < site.to + after;
    }

    /** Gleise neben der Strecke als { x, base, from, to }: Sie zweigen bei from von base ab, liegen bei x (Meter ab Gleismitte) und kehren bei to zurück. */
    get tracks() {
      const v = this.view;
      return this.structures.flatMap((s) => (s.tracks || []).map((t) => {
        const lane = t.side * v.laneM;
        return t.off === undefined ? { x: lane, base: 0, from: t.from, to: t.to } : { x: t.side * this.trackOffset(t), base: lane, from: t.from, to: t.to };
      }));
    }

    /** Abstand eines Nebengleises von der Gleismitte. Auf schmalen Bildschirmen bleibt zwischen den Gleisen genug Platz. */
    trackOffset({ off, x = 0 }) {
      const { edgeM, spread } = this.view;
      return edgeM + off * (x ? spread : Math.max(spread, TRACK_SPREAD)) + x;
    }

    /** Seitlicher Ort eines Nebengleises bei Streckenmeter S. */
    static trackAt({ x, base, from, to }, S) {
      const lead = Math.max(SWITCH_M, Math.abs(x - base) * 3);
      return lerp(base, x, smooth(from, from + lead, S) * (1 - smooth(to - lead, to, S)));
    }

    /** Steht hier ein Telegrafenmast mitten in einer Weiche? */
    _poleOnTrack(S) {
      const pole = this.lateral(-1, 1.55, SPECS.pole, 1);
      return this.tracks.some((t) => S > t.from && S < t.to && Math.abs(EisebahneWorld.trackAt(t, S) - pole) < this.view.sleeperM + 0.5);
    }

    _onTrack(side, S, off) {
      const reach = this.view.edgeM + off * this.view.spread;
      return this.structures.some((s) => (s.tracks || []).some((t) => t.off !== undefined && t.side === side && S > t.from && S < t.to && reach < this.trackOffset(t) + 2.5));
    }

    /** Baufeld der laufenden oder nächsten Baustelle, für den Lehmboden in ground.js. */
    get site() {
      return this.structures.find((s) => s.kind === "site") || null;
    }

    /** Badegarten des Jordanbads, für Rasen und Kieswege in ground.js. */
    get spa() {
      return this.structures.find((s) => s.kind === "spa") || null;
    }

    /** Donau hinter Ulm: from und to sind ihre Ufer, für ground.js und donau.js. */
    get river() {
      return this.structures.find((s) => s.kind === "river") || null;
    }

    /** Gelände des nächsten großen Bahnhofs, davor liegt der Nebel aus mist.js. */
    get yard() {
      return this.structures.find((s) => s.kind === "yard") || null;
    }

    _makeChunk(index) {
      const items = [];
      const S0 = index * CHUNK_M;
      const region = this._region(S0);

      // Telegrafenmasten links am Bahndamm, exakt gleicher Abstand
      for (let k = Math.ceil(S0 / POLE_GAP_M); k * POLE_GAP_M < S0 + CHUNK_M; k++) {
        if (this.hasPole(k * POLE_GAP_M)) items.push({ kind: "pole", S: k * POLE_GAP_M, side: -1, off: 1.55, size: 1, flip: 1, phase: 0, index: k });
      }

      for (const side of [-1, 1]) {
        const rnd = seeded(this.seed * 977 + index * 131 + (side > 0 ? 17 : 5));
        const add = (kind, S, off, size = 1) => {
          const spec = SPECS[kind];
          if (this._isReserved(side, S, off, spec.wide)) return;
          if (region.open.includes(side) && spec.h > 2.4) return;
          const item = { kind, S, side, off, size, flip: rnd() < 0.5 ? -1 : 1, phase: rnd() * Math.PI * 2 };
          if (!this._isDugUp(item)) items.push(item);
        };
        const pick = (list) => list[Math.floor(rnd() * list.length)];
        const at = () => S0 + rnd() * CHUNK_M;
        const chance = (p) => rnd() < p;

        // 1. Böschung: Gräser, Blumenbüsche, Beeren
        for (let i = 0; i < 3; i++) {
          const r = rnd();
          const kind = r < 0.56 ? "grassTuft" : r < 0.78 ? "meadowMound" : r < 0.92 ? "bushFlowers" : "berries";
          add(kind, S0 + ((i + rnd() * 0.8) / 3) * CHUNK_M, 0.45 + rnd() * 1.9 + (kind === "bushFlowers" ? 0.9 : 0), 0.8 + rnd() * 0.4);
        }
        for (let i = 0; i < 3; i++) add(chance(0.6) ? "grassTuft" : "meadowMound", at(), 3 + rnd() * 14, 0.8 + rnd() * 0.5);
        if (chance(region.near)) add(pick(region.trees), at(), 5.5 + rnd() * 7, 0.82 + rnd() * 0.36);

        // 2. Wiesen und Felder
        if (chance(region.heath)) {
          // Wacholderheide: lockere Trupps, dazwischen weiße Kalkfelsen
          const middle = 9 + rnd() * 34;
          for (let i = 2 + Math.floor(rnd() * 5); i > 0; i--) add("juniper", at(), Math.max(4.5, middle + (rnd() - 0.5) * 22), 0.55 + rnd() * 0.65);
          if (chance(0.34)) add(chance(0.6) ? "rockA" : "rockB", at(), 13 + rnd() * 34, 0.7 + rnd() * 0.7);
        } else if (chance(region.orchard)) {
          const off = 14 + rnd() * 10;
          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) add("treeApple", S0 + 3 + row * 7.5 + rnd() * 1.4, off + col * 8 + rnd() * 1.6, 0.8 + rnd() * 0.3);
          }
        } else if (chance(region.hay)) {
          const off = 9 + rnd() * 12;
          for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 3; col++) add("hay", S0 + 2 + row * 5.6 + rnd(), off + col * 5.5 + rnd(), 0.9 + rnd() * 0.3);
          }
        }
        if (chance(region.sheep)) {
          const S = at();
          const off = 8 + rnd() * 16;
          for (let i = 6 + Math.floor(rnd() * 7); i > 0; i--) add("sheep", S + (rnd() - 0.5) * 13, off + (rnd() - 0.5) * 11, 0.85 + rnd() * 0.25);
        }

        // 3. Hecken an den Feldgrenzen, weit genug weg, dass man darüber hinwegsieht
        if (chance(region.hedge)) {
          let off = 24 + rnd() * 30;
          const S = at();
          for (let i = 1 + Math.floor(rnd() * 3); i > 0; i--) {
            const size = 0.7 + rnd() * 0.35;
            add("hedge", S + rnd() * 1.5, off, size);
            off += SPECS.hedge.w * size * 0.9;
          }
        }

        // 4. Ferne: Baumgruppe, Waldrand, Dorf oder Hof
        if (chance(region.grove)) {
          const S = at();
          const off = 36 + rnd() * 70;
          for (let i = 1 + Math.floor(rnd() * 4); i > 0; i--) add(pick(region.trees), S + (rnd() - 0.5) * 14, off + (rnd() - 0.5) * 20, 0.8 + rnd() * 0.5);
        }
        if (chance(region.forest)) add(region.trees.includes("pine") && chance(0.6) ? "forestPine" : "forestMixed", at(), 62 + rnd() * 80, 0.85 + rnd() * 0.4);
        else if (chance(region.village)) {
          const roll = rnd();
          add(roll < 0.42 ? "farm" : roll < 0.72 ? "villageSpire" : "villageOnion", at(), (roll < 0.42 ? 34 : 66) + rnd() * 50, 0.9 + rnd() * 0.2);
        }
      }
      return items;
    }

    _makeHillChunk(index) {
      const items = [];
      const S0 = index * HILL_CHUNK_M;
      const region = this._region(S0);
      const alb = ["albCastle", "albCliff", "albRidge", "albRound"];
      for (const side of [-1, 1]) {
        const rnd = seeded(this.seed * 613 + index * 389 + (side > 0 ? 71 : 29));
        if (region.open.includes(side) || this._blocksLake(side, S0)) continue;
        const add = (kind, off, size) => items.push({ kind, S: S0 + rnd() * HILL_CHUNK_M, side, off, size, flip: rnd() < 0.5 ? -1 : 1, phase: 0 });
        // Vorne flache Bodenwellen mit Feldern, weit dahinter einzelne Albberge
        if (rnd() < 0.75) add(region.hills[Math.floor(rnd() * region.hills.length)], 85 + rnd() * 130, 0.75 + rnd() * 0.5);
        if (rnd() < region.alb) add(alb[Math.floor(rnd() * alb.length)], 210 + rnd() * 190, 1.0 + rnd() * 0.6);
      }
      return items.filter((it) => !this._inRiver(it.S));
    }

    _inRiver(S) {
      const { river } = this;
      return !!river && S > river.from - river.inlet - 3 && S < river.to + 3;
    }

    /** Hügel links hinter der großen Kurve lägen von vorne gesehen mitten im See. */
    _blocksLake(side, S) {
      return !!this.turn && side < 0 && S > this.turn.from - 450 && S < this.turn.to + 420;
    }

    /** Freier Blick auf den Bodensee und danach die große Kurve. stop: Haltepunkt, from und to: Anfang und Ende der Kurve. */
    placeTurn({ stop, from, to }) {
      this.turn = { from, to, amount: this.calm ? 0 : 1, goal: this.calm ? 0 : 1 };
      this.lake = { stop, from, to, turn: this.turn, bearing: this.turned };
      for (const [index, items] of this.hillChunks) {
        this.hillChunks.set(index, items.filter((it) => !this._blocksLake(it.side, index * HILL_CHUNK_M)));
      }
    }

    /** Station, Wahrzeichen oder Ortsschild an fester Stelle der Strecke. Räumt den Platz dafür frei (afield: steht weit draußen). */
    place(structure) {
      if (!structure.afield) this.structures = this.structures.filter((s) => s.kind !== "bridge" || Math.abs(s.S - structure.S) > 22);
      this.structures.push(structure);
      this._clearChunks();
    }

    /** Großer Bahnhof: ein geräumtes Gelände, darauf viele einzelne Bauteile. */
    placeYard({ stop, from, to, reach, plots, tracks, parts }) {
      const yard = { kind: "yard", S: from, plots, tracks, end: stop + 180, stop, from, to, reach, before: 115, after: 110 }; // keine Brücke vor der Halle und dem Münster
      this.structures = this.structures.filter((s) => s.kind !== "bridge" || !this._siteTouches(yard, s.S));
      this.structures.push(yard, ...parts.map((part) => ({ ...part, onSite: true })));
      this._clearChunks();
    }

    /** Großbaustelle (site), Badegarten (spa), Bahnhof Biberach (town), das offene Tal von Durlesbach (valley), das Ufer hinter Meckebeure (shore) oder die Donau (river): ein Gelände ohne wilden Bewuchs und Brücken, darauf viele einzelne Bauteile. */
    placeSite({ kind = "site", from, to, reach, parts, ...extra }) {
      const site = { kind, S: from, from, to, reach, ...extra };
      this.structures = this.structures.filter((s) => s.kind !== "bridge" || !this._siteTouches(site, s.S));
      this.structures.push(site, ...parts.map((part) => ({ ...part, onSite: true })));
      this._clearChunks();
    }

    _clearChunks() {
      for (const [index, items] of this.hillChunks) this.hillChunks.set(index, items.filter((it) => !this._inRiver(it.S)));
      for (const items of this.chunks.values()) {
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          if (it.kind === "pole" && this.hasPole(it.S)) continue;
          if (this._isReserved(it.side, it.S, it.off, SPECS[it.kind].wide) || this._isDugUp(it)) items.splice(i, 1);
        }
      }
    }

    /** Seitlicher Abstand (m) der Bildmitte eines Landschaftsobjekts zur Gleismitte. */
    lateral(side, off, spec, size) {
      const v = this.view;
      // Rückt die Landschaft im Hochformat zusammen, bleiben Baumkronen trotzdem neben dem Gleis
      const own = spec.w * size * 0.5 * (spec.wide ? 1 : Math.max(0, 1 - v.spread));
      return side * (v.edgeM + off * v.spread + own);
    }
  }

  window.EisebahneWorld = EisebahneWorld;
  window.EisebahneWorldSpecs = { SPECS, SWITCH_M, BRIDGE_OPENING, GROUNDS, FAR_M, HILL_FAR_M, POLE_GAP_M, TIE_M, TURN_ANGLE, smooth, clamp, lerp };
})();
