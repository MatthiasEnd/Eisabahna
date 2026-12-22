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
    station_shed: { img: "station_shed", src: [1, 2, 516, 334], h: 5.4, ax: 0.5, shadow: 0.5, sway: 0 },
    hedge: { img: "hedge", src: [14, 11, 886, 159], h: 3.0, ax: 0.5, shadow: 0, sway: 0, wide: true },
    farm: { img: "farm", src: [0, 68, 620, 260], h: 9.2, ax: 0.5, shadow: 0, sway: 0, wide: true },
    forestMixed: { img: "forestMixed", src: [39, 32, 1152, 298], h: 12, ax: 0.5, shadow: 0, sway: 0, wide: true },
    forestPine: { img: "forestPine", src: [31, 32, 1133, 298], h: 12.5, ax: 0.5, shadow: 0, sway: 0, wide: true },
    villageSpire: { img: "villageSpire", src: [0, 13, 1028, 317], h: 17, ax: 0.5, shadow: 0, sway: 0, wide: true },
    villageOnion: { img: "villageOnion", src: [17, 50, 1072, 280], h: 16, ax: 0.5, shadow: 0, sway: 0, wide: true },
    ulmChurch: { img: "ulmChurch", src: [53, 22, 579, 833], h: 27, ax: 0.42, shadow: 0, sway: 0, wide: true },
    hillFields: { img: "hillFields", src: [55, 44, 1200, 192], h: 15.5, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    hillVineyard: { img: "hillVineyard", src: [59, 27, 1185, 209], h: 17, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
    hillForest: { img: "hillForest", src: [48, 31, 1208, 205], h: 16.5, ax: 0.5, shadow: 0, sway: 0, wide: true, hill: true },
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
  for (const s of Object.values(SPECS)) s.w = (s.src[2] / s.src[3]) * s.h;

  // Lichte Weite der Straßenbrücke im Bild (Anteil der Bildbreite)
  const BRIDGE_OPENING = 306 / 1560;

  // Landschaftscharakter je Streckenabschnitt (Fortschritt der Runde: Schtuegert 0, Ulm 0.2, Biberach 0.4,
  // Meckebeure 0.6, Durlesbach 0.8). open: mehr freie Felder (positiv) oder dichterer Bewuchs (negativ)
  const REGIONS = [
    // Schtuegert: Weinberge und Obstwiesen, dann der bewaldete Albaufstieg und die weite Hochfläche
    { at: 0.0, trees: ["treeApple", "treeOak", "treeBirch"], orchard: 0.25, forest: 0.2, hay: 0.1, village: 0.3, hills: ["hillVineyard", "hillVineyard", "albRound"], alb: 0.35 },
    { at: 0.06, trees: ["treeOak", "treeApple", "treeBirch"], orchard: 0.1, forest: 0.16, hay: 0.45, village: 0.2, open: 0.3, hills: ["hillFields", "hillVineyard", "hillFields"], alb: 0.5 },
    { at: 0.13, trees: ["pine", "treeOak", "treeBirch"], orchard: 0.05, forest: 0.65, hay: 0.1, village: 0.08, open: -0.2, hills: ["hillForest", "hillForest", "albRound"], alb: 0.8 },
    { at: 0.18, trees: ["treeOak", "treeBirch", "treeApple"], orchard: 0.12, forest: 0.25, hay: 0.42, village: 0.16, hills: ["hillFields", "hillFields", "hillForest"], alb: 0.6 },
    // Hinter Ulm: flache Felder an der Donau, dann Hügel und Wälder
    { at: 0.24, trees: ["treeBirch", "treeOak", "treeBirch"], orchard: 0.06, forest: 0.18, hay: 0.5, village: 0.24, open: 0.25, hills: ["hillFields", "hillFields", "hillForest"], alb: 0.3 },
    { at: 0.32, trees: ["pine", "treeBirch", "treeOak"], orchard: 0.1, forest: 0.55, hay: 0.15, village: 0.12, open: -0.15, hills: ["hillForest", "hillFields", "hillForest"], alb: 0.4 },
    { at: 0.38, trees: ["treeBirch", "treeOak", "pine"], orchard: 0.15, forest: 0.4, hay: 0.25, village: 0.22, hills: ["hillForest", "hillFields", "hillForest"], alb: 0.4 },
    // Hinter Biberach: Oberschwaben mit weiten Feldern, dahinter die ersten Obstgärten
    { at: 0.46, trees: ["treeOak", "treeBirch", "treeOak"], orchard: 0.08, forest: 0.2, hay: 0.42, village: 0.26, open: 0.3, hills: ["hillFields", "hillForest", "hillFields"], alb: 0.25 },
    { at: 0.54, trees: ["treeApple", "treeApple", "treeOak"], orchard: 0.62, forest: 0.18, hay: 0.22, village: 0.18, hills: ["hillFields", "hillForest", "hillFields"], alb: 0.25 },
    // Hinter Meckebeure: Obst bis zum Horizont, dann Tannenwald bis Durlesbach
    { at: 0.68, trees: ["treeOak", "treeApple", "treeBirch"], orchard: 0.3, forest: 0.35, hay: 0.3, village: 0.2, hills: ["hillForest", "hillFields", "hillForest"], alb: 0.3 },
    { at: 0.74, trees: ["pine", "pine", "treeBirch"], orchard: 0.08, forest: 0.7, hay: 0.1, village: 0.1, hills: ["hillForest", "hillForest", "albRound"], alb: 0.4 },
    // Zurück nach Schtuegert: offene Felder, zum Schluss wieder Weinberge
    { at: 0.86, trees: ["treeOak", "treeBirch", "treeApple"], orchard: 0.12, forest: 0.2, hay: 0.4, village: 0.22, open: 0.25, hills: ["hillFields", "hillForest", "hillFields"], alb: 0.5 },
    { at: 0.94, trees: ["treeApple", "treeOak", "treeBirch"], orchard: 0.3, forest: 0.2, hay: 0.15, village: 0.3, hills: ["hillVineyard", "hillVineyard", "albRound"], alb: 0.35 }
  ];

  const CHUNK_M = 24;
  const HILL_CHUNK_M = 62;
  const FAR_M = 300; // Bäume, Hecken, Dörfer
  const HILL_FAR_M = 640; // Hügelkulissen
  const POLE_GAP_M = 17;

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
      this.heading = this._bends.reduce((sum, b) => sum + b.amp * b.sin, 0);
      this.curvature = this._bends.reduce((sum, b) => sum + (b.amp / b.len) * b.cos, 0);
    }

    /** Seitlicher Versatz der Gleismitte (m) in dist Metern vor der Kamera, relativ zur Blickrichtung. */
    curveAt(dist) {
      let x = 0;
      for (const b of this._bends) {
        x += b.amp * (b.len * (b.cos - Math.cos(b.a + dist / b.len)) - dist * b.sin);
      }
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
          s.kind === "site" ? this._siteTouches(s, this.nextBridge) : !s.onSite && !s.afield && s.kind !== "bridge" && Math.abs(s.S - this.nextBridge) < 26
        );
        if (clash) {
          this.nextBridge += 30;
          continue;
        }
        this.structures.push({ kind: "bridge", S: this.nextBridge });
        this.nextBridge += 118 + seeded(this.seed * 31 + Math.round(this.nextBridge))() * 46;
      }
      this.structures = this.structures.filter((s) => (s.kind === "site" ? s.to : s.S) > cam - 6);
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
        if (s.kind === "site" || s.onSite) return false; // regelt _isDugUp
        if (s.side !== side || (s.wideOnly && !wide)) return false;
        return S > s.S - s.clear && S < s.S + 7 && off < s.reach;
      });
    }

    /** Auf dem Baufeld wächst nichts mehr außer ein paar zähen Grasbüscheln. Die Telegrafenmasten bleiben. */
    _isDugUp({ kind, S, off, phase }) {
      if (kind === "pole" || (kind === "grassTuft" && phase < 2)) return false;
      return this.structures.some((s) => s.kind === "site" && S > s.from && S < s.to && off < s.reach);
    }

    _siteTouches(site, S) {
      return S > site.from - 8 && S < site.to + 8;
    }

    /** Baufeld der laufenden oder nächsten Baustelle, für den Lehmboden in ground.js. */
    get site() {
      return this.structures.find((s) => s.kind === "site") || null;
    }

    _makeChunk(index) {
      const items = [];
      const S0 = index * CHUNK_M;
      const region = this._region(S0);

      // Telegrafenmasten links am Bahndamm, exakt gleicher Abstand
      for (let k = Math.ceil(S0 / POLE_GAP_M); k * POLE_GAP_M < S0 + CHUNK_M; k++) {
        items.push({ kind: "pole", S: k * POLE_GAP_M, side: -1, off: 1.55, size: 1, flip: 1, phase: 0, index: k });
      }

      for (const side of [-1, 1]) {
        const rnd = seeded(this.seed * 977 + index * 131 + (side > 0 ? 17 : 5));
        const add = (kind, S, off, size = 1) => {
          const spec = SPECS[kind];
          if (this._isReserved(side, S, off, spec.wide)) return;
          const item = { kind, S, side, off, size, flip: rnd() < 0.5 ? -1 : 1, phase: rnd() * Math.PI * 2 };
          if (!this._isDugUp(item)) items.push(item);
        };
        const pick = (list) => list[Math.floor(rnd() * list.length)];
        const at = () => S0 + rnd() * CHUNK_M;
        // Offene Wiesen und dichtere Abschnitte wechseln sich ab, damit der Blick in die Weite frei wird
        const open = clamp(0.5 + 0.5 * Math.sin(S0 / 27 + side * 1.3 + this.seed) + (region.open || 0), 0, 1);

        // 1. Böschung: Gräser, Blumenbüsche, Beeren
        for (let i = 0; i < 4; i++) {
          const r = rnd();
          const kind = r < 0.44 ? "grassTuft" : r < 0.64 ? "meadowMound" : r < 0.84 ? "bushFlowers" : "berries";
          add(kind, S0 + ((i + rnd() * 0.8) / 4) * CHUNK_M, 0.45 + rnd() * 1.9 + (kind === "bushFlowers" ? 0.9 : 0), 0.8 + rnd() * 0.4);
        }
        for (let i = 0; i < 3; i++) add(rnd() < 0.6 ? "grassTuft" : "meadowMound", at(), 3 + rnd() * 9, 0.8 + rnd() * 0.5);

        // 2. Einzelne Bäume in Gleisnähe
        const nearTrees = open > 0.75 ? 0 : rnd() < 0.75 ? 1 : 2;
        for (let i = 0; i < nearTrees; i++) add(pick(region.trees), at(), 4.8 + rnd() * 6, 0.82 + rnd() * 0.36);

        // 3. Felder: Streuobstwiese, Garben oder lockere Baumgruppe
        const r = rnd();
        if (r < region.orchard) {
          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
              add("treeApple", S0 + 3 + row * 7.5 + rnd() * 1.4, 12 + col * 7.5 + rnd() * 1.6, 0.8 + rnd() * 0.3);
            }
          }
        } else if (r < region.orchard + region.hay) {
          for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 3; col++) add("hay", S0 + 2 + row * 5.6 + rnd(), 8.5 + col * 5 + rnd(), 0.9 + rnd() * 0.3);
          }
          add(pick(region.trees), at(), 26 + rnd() * 8);
        } else {
          const count = Math.round(3 * (1 - open));
          for (let i = 0; i < count; i++) add(pick(region.trees), at(), 13 + rnd() * 20, 0.8 + rnd() * 0.5);
        }

        // 4. Hecken quer zur Strecke entlang der Feldgrenzen
        if (rnd() < 0.42) {
          const S = S0 + 4 + rnd() * 14;
          let off = 9 + rnd() * 4;
          const count = 2 + Math.floor(rnd() * 3);
          for (let i = 0; i < count; i++) {
            const size = 0.8 + rnd() * 0.4;
            add("hedge", S + rnd() * 1.5, off, size);
            off += SPECS.hedge.w * size * 0.9;
          }
        }

        // 5. Ferne: Waldrand, Dorf oder Hof
        const f = rnd();
        if (f < region.forest * (1.25 - open)) {
          add(region.trees.includes("pine") && rnd() < 0.6 ? "forestPine" : "forestMixed", at(), 32 + rnd() * 30, 0.85 + rnd() * 0.4);
        } else if (f < region.forest * (1.25 - open) + region.village) {
          const roll = rnd();
          add(roll < 0.42 ? "farm" : roll < 0.72 ? "villageSpire" : "villageOnion", at(), (roll < 0.42 ? 20 : 44) + rnd() * 26, 0.9 + rnd() * 0.2);
        } else if (f < 0.8 && open < 0.6) {
          for (let i = 0; i < 3; i++) add(pick(region.trees), at(), 36 + rnd() * 34, 0.85 + rnd() * 0.45);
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
        // Vordere, bewirtschaftete Hügel und dahinter die Albberge
        if (rnd() < 0.8) {
          const kind = region.hills[Math.floor(rnd() * region.hills.length)];
          items.push({ kind, S: S0 + rnd() * HILL_CHUNK_M, side, off: 52 + rnd() * 70, size: 0.7 + rnd() * 0.5, flip: rnd() < 0.5 ? -1 : 1, phase: 0 });
        }
        if (rnd() < region.alb) {
          const kind = alb[Math.floor(rnd() * alb.length)];
          items.push({ kind, S: S0 + rnd() * HILL_CHUNK_M, side, off: 120 + rnd() * 120, size: 0.95 + rnd() * 0.55, flip: rnd() < 0.5 ? -1 : 1, phase: 0 });
        }
      }
      return items;
    }

    /** Station, Wahrzeichen oder Ortsschild an fester Stelle der Strecke. Räumt den Platz dafür frei (afield: steht weit draußen). */
    place(structure) {
      if (!structure.afield) this.structures = this.structures.filter((s) => s.kind !== "bridge" || Math.abs(s.S - structure.S) > 22);
      this.structures.push(structure);
      this._clearChunks();
    }

    /** Großbaustelle: ein Baufeld ohne Bewuchs und Brücken, darauf viele einzelne Bauteile. */
    placeSite({ from, to, reach, parts }) {
      const site = { kind: "site", S: from, from, to, reach };
      this.structures = this.structures.filter((s) => s.kind !== "bridge" || !this._siteTouches(site, s.S));
      this.structures.push(site, ...parts.map((part) => ({ ...part, onSite: true })));
      this._clearChunks();
    }

    _clearChunks() {
      for (const items of this.chunks.values()) {
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          if (it.kind === "pole") continue;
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
  window.EisebahneWorldSpecs = { SPECS, BRIDGE_OPENING, FAR_M, HILL_FAR_M, POLE_GAP_M, TIE_M, smooth, clamp, lerp };
})();
