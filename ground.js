/**
 * Bodenebene für „Auf de schwäbsche Eisebahne“: Wiesen, Felder, Bahndamm, Schwellen & Schienen, dazu die Donau.
 *
 * Der Shader rechnet jeden Bildpunkt über dieselbe Lochkamera wie world.js in Meter um. Fernes wird über
 * Mipmaps weich, und bei Fahrt mischt sich eine in Fahrtrichtung verwischte Fassung dazu. Beides verhindert
 * Flimmern und Stroboskop-Effekte.
 */
(function () {
  const { TIE_M, HAZE, CLEAR_M, GOAT_DIST } = window.EisebahneConfig;
  const { smooth, lerp } = window.EisebahneWorldSpecs;
  const Donau = window.EisebahneDonau;

  // Alle Muster wiederholen sich spätestens nach WRAP_M Metern, damit der Shader mit kleinen Zahlen rechnet
  const WRAP_M = 1152;
  const FIELD_LEN_M = 72;
  const FIELD_ROWS = WRAP_M / FIELD_LEN_M;
  const FIELD_COLS = 8; // 4 Feldstreifen je Seite
  const ROWS = 80;
  const GRASS_M = 3.6; // Kantenlänge einer Kachel
  const STONES_M = 2.4;
  const WATER_M = 4.8;
  const PLANKS_M = 1.92; // acht Bohlen
  const RIVER_SIGHT_M = 330; // ab hier rechnet der Shader den Fluss mit
  const MAX_TRACKS = 6; // Gleise neben der Strecke
  const BLUR_M = 0.17; // Weg während der „Belichtung“ bei voller Fahrt

  const FIELD_TYPES = [
    { rgb: [138, 150, 98], furrow: 0.0, w: 5 }, // Wiese
    { rgb: [164, 168, 112], furrow: 0.12, w: 3 }, // gemähte Wiese
    { rgb: [206, 178, 118], furrow: 0.55, w: 3 }, // Weizen
    { rgb: [186, 160, 112], furrow: 0.75, w: 2 }, // Stoppelfeld
    { rgb: [118, 138, 90], furrow: 0.2, w: 2 }, // Klee
    { rgb: [152, 124, 92], furrow: 0.9, w: 1 } // Acker
  ];

  // Reihenfolge der Textureinheiten, Namen wie im Shader (grass → uGrass)
  const UNITS = ["grass", "stones", "ties", "grassSoft", "stonesSoft", "tiesSoft", "fields", "flow"];

  const VERTEX = `
    attribute vec3 aRow; // x: -1..1, y: Pixel unter dem Horizont, z: Gleismitte in Pixeln
    attribute vec3 aNearTracks, aFarTracks; // Lage der Nebengleise in dieser Zeile, Meter neben der Gleismitte
    varying vec3 vNearTracks, vFarTracks;
    uniform vec2 uSize;
    varying vec2 vPx;
    varying float vCenter;
    void main() {
      vPx = vec2(aRow.x * uSize.x * 0.5, aRow.y);
      vCenter = aRow.z;
      vNearTracks = aNearTracks;
      vFarTracks = aFarTracks;
      gl_Position = vec4(aRow.x, 1.0 - 2.0 * aRow.y / uSize.y, 0.0, 1.0);
    }
  `;

  const FRAGMENT = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 vPx;
    varying float vCenter;
    varying vec3 vNearTracks, vFarTracks;
    uniform vec2 uSize;
    uniform float uDpr, uFocal, uCamH, uS, uEdge, uGauge, uSleeper, uSpread, uBlur, uTime;
    uniform vec3 uHaze, uSpa, uSite; // uSite: Baufeld von/bis in m vor der Kamera, seitliche Ausdehnung
    uniform vec4 uRiver;                          // Donau: Ufer von/bis in m vor der Kamera, Tiefe unter den Gleisen, halbe Breite der Brücke (0: kein Fluss)
    uniform float uPier;                          // halbe Breite des Damms davor
    uniform float uYard;                          // 1: Es gibt gerade Nebengleise
    uniform sampler2D uGrass, uStones, uTies, uGrassSoft, uStonesSoft, uTiesSoft, uFields;
    uniform sampler2D uFlow;                      // rot: Wasser, grün: Bohlen, blau und Deckkraft: dieselben verwischt

    const float PI2 = 6.2831853;

    /** Abstand zum nächsten Gleis (x) und zur nächsten Schiene (y), wenn auch bei t ein Gleis liegt. */
    vec2 nearer(vec2 best, float q) {
      float qr = q - sign(q) * uGauge;
      return vec2(abs(q) < abs(best.x) ? q : best.x, abs(qr) < abs(best.y) ? qr : best.y);
    }

    void main() {
      float y = max(vPx.y, 0.7);
      float d = uFocal * uCamH / y;                 // Entfernung in m
      float X = (vPx.x - vCenter) * d / uFocal;     // Meter neben der Gleismitte
      float S = uS + d;                             // Streckenmeter
      float ax = abs(X);
      float fx = d / (uFocal * uDpr);               // m pro Bildpunkt, quer
      float fs = d * d / (uFocal * uCamH * uDpr);   // m pro Bildpunkt, längs

      // Bildrand unten: Muster weicher, damit im Augenwinkel weniger zappelt
      float rim = smoothstep(0.55, 1.0, abs(vPx.x) / (uSize.x * 0.5)) * smoothstep(0.35, 0.9, y / uSize.y);
      float bias = rim * 0.9 - 0.35;

      // Bewegungsunschärfe: je schneller, desto mehr von der in Fahrtrichtung verwischten Fassung
      vec2 g = vec2(X, S) / ${GRASS_M.toFixed(1)};
      vec3 grass = mix(texture2D(uGrass, g, bias).rgb, texture2D(uGrassSoft, g, bias).rgb, uBlur);
      vec2 k = vec2(X, S) / ${STONES_M.toFixed(1)};
      vec3 stone = mix(texture2D(uStones, k, bias).rgb, texture2D(uStonesSoft, k, bias).rgb, uBlur);
      // Zweite, große und gedrehte Lage bricht die Kachelwiederholung
      vec3 wide = texture2D(uGrass, vec2(X * 0.0679 + S * 31.0 / 1152.0, S * 78.0 / 1152.0 - X * 0.027), 1.0).rgb;

      grass = mix(grass, vec3(0.49, 0.55, 0.39), 0.34);
      grass *= 0.80 + 0.58 * wide.g;
      stone = mix(stone, vec3(0.64, 0.59, 0.48), 0.32);
      float lum = dot(grass, vec3(0.33, 0.5, 0.17));

      // Felder: vier Streifen je Seite, Grenzen leicht schräg
      float side = step(0.0, X);
      float o = (ax - uEdge) / uSpread;
      float c = step(36.0, o) + step(84.0, o) + step(170.0, o);
      float lane = c + side * 4.0;
      float skew = S + X * (0.12 - 0.07 * c) + lane * 9.0;
      float cell = skew / ${FIELD_LEN_M.toFixed(1)};
      vec4 field = texture2D(uFields, vec2((lane + 0.5) / ${FIELD_COLS.toFixed(1)}, (floor(mod(cell, ${FIELD_ROWS.toFixed(1)})) + 0.5) / ${FIELD_ROWS.toFixed(1)}));
      // Furchen laufen in Fahrtrichtung: Sie zeigen zum Fluchtpunkt und stehen beim Fahren still
      float furrow = cos(ax * PI2 / 1.25) * (1.0 - smoothstep(0.18, 0.6, fx));
      vec3 crop = field.rgb * (0.5 + 1.05 * lum) * (1.0 + furrow * field.a * 0.13);
      float inField = smoothstep(7.6, 9.4, o);
      vec3 col = mix(grass, crop, inField * 0.86);

      // Grasrain zwischen den Feldern
      float across = min(min(abs(o - 8.4), abs(o - 36.0)), min(abs(o - 84.0), abs(o - 170.0))) * uSpread;
      float fr = fract(cell);
      float along = min(fr, 1.0 - fr) * ${FIELD_LEN_M.toFixed(1)};
      float rainX = (1.0 - smoothstep(0.35, 0.55 + fx * 1.5, across)) * min(1.0, 0.7 / fx);
      float rainS = (1.0 - smoothstep(0.35, 0.55 + fs * 1.2, along)) * min(1.0, 0.8 / fs) * inField;
      col = mix(col, vec3(0.36, 0.40, 0.25), max(rainX, rainS) * 0.42);

      // Baufeld: aufgewühlter Lehm mit Fahrspuren und Pfützen, der Rand franst in die Wiese aus
      float rough = wide.g - 0.42 + (grass.g - 0.45) * 0.5;
      float dug = smoothstep(uSite.x - 2.5, uSite.x + 2.5, d + rough * 16.0) * (1.0 - smoothstep(uSite.y - 2.5, uSite.y + 2.5, d + rough * 16.0));
      dug *= 1.0 - smoothstep(uSite.z - 5.0, uSite.z + 5.0, o + rough * 34.0);
      float grit = dot(stone, vec3(0.33, 0.5, 0.17));
      vec3 clay = mix(vec3(0.60, 0.485, 0.35), vec3(0.70, 0.60, 0.455), smoothstep(-0.16, 0.2, rough)) * (0.52 + 0.80 * grit);
      // Zwei Karrenspuren schlängeln sich am Damm entlang, mal tief, mal fast verwischt
      float track = o - 3.1 - 0.5 * sin(S * PI2 / 57.6) - side * 0.9;
      float rut = min(abs(abs(track) - 0.62), abs(abs(track - 6.4) - 0.7)) * uSpread;
      float worn = smoothstep(-0.2, 0.12, rough) * (1.0 - smoothstep(0.25, 0.9, fx));
      clay *= 1.0 - 0.24 * (1.0 - smoothstep(0.05, 0.24 + fx, rut)) * worn;
      clay *= 1.0 + 0.10 * (1.0 - smoothstep(0.0, 0.12 + fx, abs(rut - 0.32))) * worn;
      // In den Senken steht Wasser und spiegelt den Himmel
      float puddle = smoothstep(0.085, 0.115, -rough) * smoothstep(0.8, 2.0, o);
      clay *= 1.0 - 0.18 * smoothstep(0.05, 0.085, -rough) * smoothstep(0.8, 2.0, o);
      clay = mix(clay, vec3(0.66, 0.66, 0.58), puddle * 0.75);
      col = mix(col, clay, dug * 0.94);

      // Badegarten: kurzer Rasen in Mähstreifen, am Damm entlang ein heller Kiesweg
      float garden = smoothstep(uSpa.x - 1.0, uSpa.x + 1.0, d + rough * 5.0) * (1.0 - smoothstep(uSpa.y - 1.0, uSpa.y + 1.0, d + rough * 5.0));
      garden *= 1.0 - smoothstep(uSpa.z - 2.0, uSpa.z + 2.0, o + rough * 12.0);
      float mown = cos(ax * PI2 / 3.2) * (1.0 - smoothstep(0.4, 1.4, fx));
      vec3 lawn = mix(grass, vec3(0.44, 0.545, 0.30), 0.62) * (1.0 + 0.05 * mown);
      float walk = abs(o - 2.7 + 0.45 * sin(S * PI2 / 38.4 + side * 2.0)) + rough * 0.5;
      float gravel = 1.0 - smoothstep(0.85, 1.05 + fx, walk);
      lawn *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.16 + fx, abs(walk - 1.08)));
      lawn = mix(lawn, mix(stone * 1.15, vec3(0.90, 0.85, 0.73), 0.45), gravel);
      col = mix(col, lawn, garden * 0.96);

      // Bahndamm: sandige Seitenwege und dunkleres Schotterbett mit unregelmäßigem Rand
      float wob = (wide.g - 0.5) * 0.9 + (grass.g - 0.5) * 0.7;
      float path = 1.0 - smoothstep(uEdge - 0.28, uEdge + 0.26 + fx, ax + wob * 0.5);

      // Abstand zum nächsten Gleis und zur nächsten Schiene. In Bahnhöfen zweigen über Weichen weitere Gleise ab
      vec2 rail = vec2(X, X - sign(X) * uGauge);
      if (uYard > 0.5) {
        rail = nearer(rail, X - vNearTracks.x);
        rail = nearer(rail, X - vNearTracks.y);
        rail = nearer(rail, X - vNearTracks.z);
        rail = nearer(rail, X - vFarTracks.x);
        rail = nearer(rail, X - vFarTracks.y);
        rail = nearer(rail, X - vFarTracks.z);
      }
      float rx = rail.x;
      float r = rail.y;
      float arx = abs(rx);
      float bed = 1.0 - smoothstep(uSleeper + 0.02, uSleeper + 0.42 + fx, arx + wob * 0.16);
      vec3 sand = mix(stone, vec3(0.77, 0.71, 0.57), 0.40);
      vec3 ballast = stone * vec3(0.84, 0.80, 0.74);
      col = mix(col, sand, path);
      col *= 1.0 - 0.16 * smoothstep(uSleeper, uSleeper + 0.24, arx) * (1.0 - smoothstep(uSleeper + 0.24, uSleeper + 0.62, arx));
      col = mix(col, ballast, bed);

      // Donau: Der Blick geht am Ufer vorbei weiter schräg nach unten, bis er das Wasser oder die Böschung drüben trifft
      if (uRiver.w > 0.0) {
        float fall = 1.0 + uRiver.z / uCamH;
        float bank = smoothstep(1.0, 12.0, ax - uRiver.w);
        // Die Ufer schwingen leicht, an der Brücke sind sie gerade
        float swing = bank * (1.1 * sin(X * 0.13 + 1.0) + 0.9 * sin(X * 0.047)) + rough * 2.2 * smoothstep(0.3, 2.0, ax - uRiver.w);
        // Neben den Türmen liegt eine Bucht, so ist das Wasser schon von weitem zu sehen. Ihr Winkel am Damm ist rund
        float near = uRiver.x - ${Donau.INLET.toFixed(1)} + swing;
        float far = uRiver.y + swing * 0.7;
        float turn = clamp(1.0 - (d - near) / 6.0, 0.0, 1.0);
        float beside = ax - uPier - 3.5 * turn * turn + rough * 1.6;
        float inlet = smoothstep(-fx, fx, beside) * smoothstep(near - fs * 0.7, near + fs * 0.7, d);
        float open = max(inlet, smoothstep(uRiver.x - fs * 0.7, uRiver.x + fs * 0.7, d)) * (1.0 - smoothstep(far - fs * 0.7, far + fs * 0.7, d));

        float dw = d * fall;
        vec2 w = vec2(X * fall, uS + dw);
        float fw = fs * fall;
        vec4 fine = texture2D(uFlow, (w + vec2(uTime * 0.96, 0.0)) / ${WATER_M.toFixed(1)}, bias);
        vec4 broad = texture2D(uFlow, (w + vec2(uTime * 0.576, 0.0)) / 11.52, bias);
        float ripple = mix(fine.r, fine.a, uBlur) * 0.55 + mix(broad.r, broad.a, uBlur * 0.5) * 0.45;
        vec3 water = mix(vec3(0.25, 0.35, 0.35), vec3(0.46, 0.60, 0.59), smoothstep(0.12, 0.52, ripple));
        water = mix(water, vec3(0.84, 0.87, 0.79), smoothstep(0.5, 0.92, ripple) * 0.85);
        water = mix(water, vec3(0.72, 0.77, 0.71), 0.42 * smoothstep(12.0, 95.0, dw)); // flach gesehen spiegelt sich der Himmel
        water = mix(water, vec3(0.33, 0.41, 0.30), 0.5 * smoothstep(far - 13.0, far, dw + (ripple - 0.5) * 9.0)); // und davor das Ufer

        // Böschung drüben: oben Gras, unten Steine, dicht am Wasser nass und dunkel
        float down = clamp(uCamH * (far / d - 1.0) / uRiver.z, 0.0, 1.0);
        vec3 riprap = texture2D(uStones, vec2(X * far / d, down * uRiver.z) / 4.2, bias).rgb * vec3(0.80, 0.77, 0.69);
        vec3 slope = mix(grass * (0.92 - 0.25 * down), riprap, smoothstep(0.38, 0.62, down + rough * 0.7));
        slope *= 1.0 - 0.45 * smoothstep(0.78, 1.0, down);
        vec3 river = mix(water, slope, smoothstep(far - fw * 0.6, far + fw * 0.6, dw));
        // Uferkante diesseits: Erde und Schatten unter dem letzten Gras
        float brink = max(smoothstep(1.3, 0.0, near - d) * step(0.0, beside + 0.8), smoothstep(-0.8, 0.0, beside) * step(near, d)) * (1.0 - open);
        col = mix(col, vec3(0.36, 0.35, 0.21), brink * 0.55 * step(d, far) * (1.0 - path));
        float deck = 1.0 - smoothstep(uRiver.w - fx, uRiver.w + fx, ax);
        col = mix(col, river, open * (1.0 - deck));

        // Auf der Brücke liegen Bohlen in Fahrtrichtung, zwischen den Schienen sind sie von Öl und Ruß dunkel
        vec4 plank = texture2D(uFlow, vec2(X, S) / ${PLANKS_M.toFixed(2)}, bias);
        float wood = mix(plank.g, plank.b, uBlur);
        float board = floor(X * ${(8 / PLANKS_M).toFixed(4)});
        vec3 planks = vec3(1.12, 1.0, 0.82) * wood * (0.88 + 0.2 * fract(sin(board * 12.9898) * 437.5));
        planks *= 1.0 - 0.26 * bed;
        float on = smoothstep(uRiver.x - 1.2 - fs, uRiver.x - 1.2, d) * (1.0 - smoothstep(uRiver.y + 1.2, uRiver.y + 1.2 + fs, d));
        col = mix(col, planks, on * deck);
        // Eisenschwelle, wo Damm und Brücke aneinanderstoßen
        float joint = min(abs(d - uRiver.x + 1.2), abs(d - uRiver.y - 1.2));
        col = mix(col, vec3(0.20, 0.20, 0.18), deck * (1.0 - smoothstep(0.10, 0.12 + fs, joint)) * min(1.0, 0.22 / fs));
      }

      // Schwellen liegen als Textur in der Bodenebene
      vec2 tieUv = vec2(rx / (uSleeper * 2.0) + 0.5, -S / ${TIE_M.toFixed(3)});
      vec4 tie = mix(texture2D(uTies, tieUv), texture2D(uTiesSoft, tieUv), uBlur);
      float onTie = 1.0 - smoothstep(uSleeper - fx, uSleeper, arx);
      col = mix(col, tie.rgb / max(tie.a, 0.004), tie.a * onTie);

      // Schienen: Schatten, dunkle Kontur, Stahl und Glanzkante
      float ra = abs(r);
      col *= 1.0 - 0.34 * (1.0 - smoothstep(0.03, 0.13 + fx, ra));
      float wDark = max(0.040, fx * 0.9);
      float wSteel = max(0.027, fx * 0.5);
      float thin = min(1.0, 0.075 / fx);
      col = mix(col, vec3(0.145, 0.11, 0.08), clamp((wDark - ra) / fx + 0.5, 0.0, 1.0) * thin);
      col = mix(col, vec3(0.545, 0.56, 0.535), clamp((wSteel - ra) / fx + 0.5, 0.0, 1.0) * thin);
      col = mix(col, vec3(0.87, 0.865, 0.80), clamp((0.009 - abs(r + 0.008)) / fx + 0.5, 0.0, 1.0) * min(1.0, 0.018 / fx) * 0.9);

      // Wolkenschatten ziehen in Weltkoordinaten mit
      float cloud = sin(S * PI2 * 9.0 / 1152.0 + X * 0.021 + uTime * 0.05) * sin(X * 0.034 - S * PI2 * 5.0 / 1152.0 + 1.7);
      col *= 1.0 - 0.13 * smoothstep(0.08, 0.62, cloud);

      // Dunst zur Ferne hin, am Horizont vollständig
      float haze = 1.0 - exp(-d / ${CLEAR_M.toFixed(1)});
      haze = max(haze, 1.0 - smoothstep(1.0, 7.0, y));
      gl_FragColor = vec4(mix(col, uHaze, haze), 1.0);
    }
  `;

  function fieldTable() {
    let a = 20471;
    const rnd = () => {
      a = (a * 1103515245 + 12345) & 0x7fffffff;
      return a / 0x7fffffff;
    };
    const pool = FIELD_TYPES.flatMap((t) => Array(t.w).fill(t));
    const cells = [];
    for (let i = 0; i < FIELD_ROWS * FIELD_COLS; i++) {
      let type;
      // Nachbarfelder in Fahrtrichtung nie gleich, sonst verschwindet die Grenze
      do type = pool[Math.floor(rnd() * pool.length)];
      while (i >= FIELD_COLS && cells[i - FIELD_COLS].type === type);
      const f = 0.95 + rnd() * 0.1;
      cells.push({ type, rgb: type.rgb.map((v) => Math.min(255, Math.round(v * f))), furrow: type.furrow });
    }
    return cells;
  }

  class GroundPlane {
    /** shared: Grafikkontext aus glpaint.js. Dann landet der Boden in der Textur `target` statt in this.canvas. */
    constructor(shared = null) {
      this.shared = shared;
      this.fields = fieldTable();
      this.failed = false;
      this.maxScale = 1.6; // höchste Auflösung des Bodens in Bildpunkten je CSS-Pixel, siehe QUALITY in game.js
      this.sharpness = 8; // höchstens so viele Abtastungen gegen Unschärfe bei flachem Blick, der größte Posten im Shader
      this._open();
    }

    /** Legt die eigene Zeichenfläche an, nach einem Verlust eine neue: Die alte bliebe in Chrome auch wiederhergestellt leer. */
    _open() {
      this.canvas = document.createElement("canvas");
      this.canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.gl = null;
        this.textures = {};
      });
      this.canvas.addEventListener("webglcontextrestored", () => this._open());
      this._init();
    }

    _init() {
      // Ohne Grafikkarte rechnet der Browser WebGL auf dem Prozessor und ruckelt: dann lieber der 2D-Boden
      const opts = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, failIfMajorPerformanceCaveat: true };
      this.textures = {};
      this.gl = this.shared || this.canvas.getContext("webgl", opts) || this.canvas.getContext("experimental-webgl", opts);
      if (!this.gl) {
        this.failed = true;
        return;
      }
      const gl = this.gl;
      // Manche Browser melden trotzdem kein Hindernis, wenn der Prozessor die Grafikkarte nur nachahmt
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      this.card = card; // daran erkennt game.js schwache Geräte
      if (!this.shared && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) {
        this.failed = true;
        return;
      }
      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          if (!gl.isContextLost()) console.warn("Boden-Shader:", gl.getShaderInfoLog(sh));
          return null;
        }
        return sh;
      };
      const vs = compile(gl.VERTEX_SHADER, VERTEX);
      const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
      const prog = vs && fs ? gl.createProgram() : null;
      if (prog) {
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
      }
      if (!prog || !gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        this.failed = true;
        return;
      }
      this.prog = prog;
      if (this.shared) {
        this.vao = gl.createVertexArray();
        gl.bindVertexArray(this.vao);
        this.frameBuffer = gl.createFramebuffer();
      }
      gl.useProgram(prog);
      this.u = {};
      for (const name of ["uSize", "uDpr", "uFocal", "uCamH", "uS", "uEdge", "uGauge", "uSleeper", "uSpread", "uBlur", "uTime", "uHaze", "uSite", "uSpa", "uRiver", "uPier", "uYard"]) {
        this.u[name] = gl.getUniformLocation(prog, name);
      }
      UNITS.forEach((key, i) => gl.uniform1i(gl.getUniformLocation(prog, `u${key[0].toUpperCase()}${key.slice(1)}`), i));
      this.rows = new Float32Array((ROWS + 1) * 2 * 9);
      this.rowBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.rowBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.rows.byteLength, gl.DYNAMIC_DRAW);
      ["aRow", "aNearTracks", "aFarTracks"].forEach((name, i) => {
        const loc = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, i * 12);
      });
      this.aniso = gl.getExtension("EXT_texture_filter_anisotropic") || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
      this._uploadFields();
    }

    _uploadFields() {
      const gl = this.gl;
      const data = new Uint8Array(FIELD_ROWS * FIELD_COLS * 4);
      this.fields.forEach((f, i) => data.set([...f.rgb, Math.round(f.furrow * 255)], i * 4));
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FIELD_COLS, FIELD_ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      for (const [k, v] of [["MIN_FILTER", "NEAREST"], ["MAG_FILTER", "NEAREST"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) {
        gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
      }
      this.textures.fields = tex;
    }

    /** source: Zeichenfläche oder, wenn alle vier Kanäle reine Zahlen sind, ein Feld aus size × size Bildpunkten. */
    _uploadImage(key, source, clampX, size = 0) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !size);
      if (size) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, clampX ? gl.CLAMP_TO_EDGE : gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.textures[key] = tex;
      this.sharpened = 0; // _sharpen stellt auch die neue Textur ein
    }

    _sharpen() {
      if (this.sharpened === this.sharpness) return;
      this.sharpened = this.sharpness;
      const { gl, aniso } = this;
      if (!aniso) return;
      const max = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
      for (const [key, tex] of Object.entries(this.textures)) {
        if (key === "fields") continue;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        // Die verwischten Fassungen (…Soft) brauchen keine hohe Schärfe
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this.sharpness, max, key.endsWith("Soft") ? 2 : key === "flow" ? 4 : 16));
      }
    }

    /** Kachel aus einer Schwelle mit Schlagschatten, deckt genau einen Schwellenabstand ab. */
    _tieTile(img) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext("2d");
      const shade = ctx.createLinearGradient(0, 150, 0, 226);
      shade.addColorStop(0, "rgba(30, 22, 14, 0.55)");
      shade.addColorStop(1, "rgba(30, 22, 14, 0)");
      ctx.fillStyle = shade;
      ctx.fillRect(12, 150, 488, 76);
      ctx.drawImage(img, 4, 28, 504, 146);
      return c;
    }

    /** Verwischt eine Kachel in Fahrtrichtung (senkrecht) über den angegebenen Anteil ihrer Höhe. */
    _smear(canvas, share) {
      const { width: w, height: h } = canvas;
      const src = canvas.getContext("2d").getImageData(0, 0, w, h);
      const out = document.createElement("canvas");
      out.width = w;
      out.height = h;
      const octx = out.getContext("2d");
      const dst = octx.createImageData(w, h);
      const half = Math.max(1, Math.round(h * share * 0.5));
      const n = half * 2 + 1;
      const at = (x, y) => (((y + h) % h) * w + x) * 4;
      for (let x = 0; x < w; x++) {
        // Laufende Summe über die Spalte, Farben mit Deckkraft gewichtet
        const sum = [0, 0, 0, 0];
        const step = (y, sign) => {
          const i = at(x, y);
          const a = src.data[i + 3];
          for (let c = 0; c < 3; c++) sum[c] += sign * src.data[i + c] * a;
          sum[3] += sign * a;
        };
        for (let y = -half; y <= half; y++) step(y, 1);
        for (let y = 0; y < h; y++) {
          const i = at(x, y);
          for (let c = 0; c < 3; c++) dst.data[i + c] = sum[3] ? sum[c] / sum[3] : 0;
          dst.data[i + 3] = sum[3] / n;
          step(y - half, -1);
          step(y + half + 1, 1);
        }
      }
      octx.putImageData(dst, 0, 0);
      return out;
    }

    /** Wasser (oben) und Bohlen samt ihren verwischten Fassungen (rechts) in den vier Kanälen einer Textur. Alles ist grau, die Farbe mischt der Shader. */
    _flowTile(img) {
      const size = 512;
      const wide = size * 2;
      const c = document.createElement("canvas");
      c.width = c.height = wide;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, wide, wide);
      const sheet = ctx.getImageData(0, 0, wide, wide).data;
      const data = new Uint8Array(size * size * 4);
      const [right, below] = [size * 4, size * wide * 4];
      for (let y = 0, o = 0; y < size; y++) {
        for (let i = y * wide * 4, end = i + right; i < end; i += 4, o += 4) {
          data[o] = sheet[i];
          data[o + 1] = sheet[i + below];
          data[o + 2] = sheet[i + below + right];
          data[o + 3] = sheet[i + right];
        }
      }
      return [data, size];
    }

    _ensureTextures(images) {
      try {
        for (const [key, meters] of [["grass", GRASS_M], ["stones", STONES_M]]) {
          if (this.textures[key] || !images[key]) continue;
          const pot = document.createElement("canvas");
          pot.width = pot.height = 512;
          pot.getContext("2d").drawImage(images[key], 0, 0, 512, 512);
          this._uploadImage(key, pot, false);
          this._uploadImage(`${key}Soft`, this._smear(pot, BLUR_M / meters), false);
        }
        if (!this.textures.ties && images.sleeper) {
          const tile = this._tieTile(images.sleeper);
          this._uploadImage("ties", tile, true);
          this._uploadImage("tiesSoft", this._smear(tile, BLUR_M / TIE_M), true);
        }
        if (!this.textures.flow && images.donauFluss) {
          const [data, size] = this._flowTile(images.donauFluss);
          this._uploadImage("flow", data, false, size);
        }
      } catch {
        // Nur möglich, wenn der Browser die Bilder sperrt → vereinfachter 2D-Boden
        this.failed = true;
      }
      return !this.failed && this.textures.grass && this.textures.stones && this.textures.ties;
    }

    /** Textur, in die der Boden im gemeinsamen Grafikkontext gezeichnet wird. */
    _aim(w, h) {
      const { gl } = this;
      if (!this.target || this.targetW !== w || this.targetH !== h) {
        if (this.target) gl.deleteTexture(this.target);
        this.target = gl.createTexture();
        this.targetW = w;
        this.targetH = h;
        gl.bindTexture(gl.TEXTURE_2D, this.target);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [k, v] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) {
          gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.target, 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
      gl.useProgram(this.prog);
      gl.bindVertexArray(this.vao);
    }

    /** Zeichnet den Boden in this.canvas. Liefert false, wenn der 2D-Ersatz gebraucht wird. */
    render(world, images, dpr, time) {
      if (this.failed || !this.gl || !this._ensureTextures(images)) return false;
      this._sharpen();
      const gl = this.gl;
      const v = world.view;
      const height = v.h - v.horizonY;
      const scale = Math.min(dpr, this.maxScale, Math.sqrt(2.4e6 / (v.w * height)));
      const cw = Math.max(1, Math.round(v.w * scale));
      const ch = Math.max(1, Math.round(height * scale));
      if (this.shared) this._aim(cw, ch);
      else if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }
      gl.viewport(0, 0, cw, ch);

      const cam = world.S - GOAT_DIST;
      const tracks = world.tracks.filter((t) => t.to > cam && t.from < cam + 420).slice(0, MAX_TRACKS);
      const NONE = 999; // so weit neben der Strecke, dass es nie zu sehen ist

      // Zeilen liegen zum Horizont hin dichter, dort biegt sich die Strecke am stärksten
      let o = 0;
      for (let i = 0; i <= ROWS; i++) {
        const t = i / ROWS;
        const y = height * t * t;
        const d = Math.min((v.focal * v.camH) / Math.max(y, 0.7), 2000);
        const center = (world.curveAt(Math.min(d, 700)) - world.camX) * (v.focal / d);
        for (const edge of [-1, 1]) {
          this.rows[o++] = edge;
          this.rows[o++] = y;
          this.rows[o++] = center;
          for (let k = 0; k < MAX_TRACKS; k++) {
            const track = tracks[k];
            const S = cam + d;
            this.rows[o++] = track && S > track.from && S < track.to ? world.constructor.trackAt(track, S) : NONE;
          }
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.rowBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rows);

      const u = this.u;
      gl.uniform2f(u.uSize, v.w, height);
      gl.uniform1f(u.uDpr, scale);
      gl.uniform1f(u.uFocal, v.focal);
      gl.uniform1f(u.uCamH, v.camH);
      gl.uniform1f(u.uS, ((cam % WRAP_M) + WRAP_M) % WRAP_M);
      gl.uniform1f(u.uEdge, v.edgeM);
      gl.uniform1f(u.uGauge, v.gaugeM);
      gl.uniform1f(u.uSleeper, v.sleeperM);
      gl.uniform1f(u.uSpread, v.spread);
      gl.uniform1f(u.uBlur, Math.min(0.78, world.speed / 15));
      gl.uniform1f(u.uTime, time % 1000);
      gl.uniform3f(u.uHaze, HAZE[0] / 255, HAZE[1] / 255, HAZE[2] / 255);
      for (const [uniform, area] of [[u.uSite, world.site], [u.uSpa, world.spa]]) {
        gl.uniform3f(uniform, area ? area.from - cam : -999, area ? area.to - cam : -900, area ? area.reach : 1);
      }
      const { river } = world;
      const flows = river && this.textures.flow && river.from - cam < RIVER_SIGHT_M && river.to > cam;
      gl.uniform4f(u.uRiver, flows ? river.from - cam : -999, flows ? river.to - cam : -900, Donau.DROP, flows ? Donau.deck(v) : 0);
      gl.uniform1f(u.uPier, Donau.pier(v));
      gl.uniform1f(u.uYard, tracks.length ? 1 : 0);
      UNITS.forEach((key, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, this.textures[key] || null);
      });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (ROWS + 1) * 2);
      return true;
    }

    /** Lehmboden der Baustelle oder Rasen des Badegartens für den 2D-Ersatz: mehrere Lagen ergeben weiche Ränder. */
    _area2D(ctx, world, edges, site, color, reach) {
      const v = world.view;
      if (!site) return;
      const cam = world.S - GOAT_DIST;
      const near = Math.max(1.6, site.from - cam);
      const far = Math.min(150, site.to - cam);
      if (far <= near) return;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.3;
      for (const shrink of [0, 3, 6, 9]) {
        const right = [];
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          // Gleiche Schritte im Bild, nicht in Metern
          const d = 1 / lerp(1 / Math.max(near + 1, far - shrink), 1 / near, i / 24);
          const y = (v.focal * v.camH) / d;
          const [l, r] = edges(v.edgeM + Math.max(1, reach - shrink) * v.spread, y, d);
          if (i === 0) ctx.moveTo(l, v.horizonY + y);
          else ctx.lineTo(l, v.horizonY + y);
          right.push([r, v.horizonY + y]);
        }
        for (const [x, y] of right.reverse()) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /** Donau für den 2D-Ersatz: Böschung und Wasser über die ganze Bildbreite, davor die Bucht neben dem Damm. */
    _river2D(ctx, world, edges) {
      const v = world.view;
      const { river } = world;
      const cam = world.S - GOAT_DIST;
      if (!river || river.from - cam > RIVER_SIGHT_M || river.to - cam < 1.4) return;
      const yAt = (d, drop = 0) => v.horizonY + ((v.camH + drop) * v.focal) / d;
      const far = river.to - cam;
      const top = yAt(far);
      const shore = yAt(far, Donau.DROP);
      const pier = Donau.pier(v);
      const near = Math.max(1.2, river.from - Donau.INLET - cam);
      const end = Math.max(1.2, river.from - cam);
      const [l0, r0] = edges(pier, (v.focal * v.camH) / near, near);
      const [l1, r1] = edges(pier, (v.focal * v.camH) / end, end);
      const bottom = Math.min(v.h, yAt(near));
      ctx.save();
      ctx.beginPath();
      [[0, top], [v.w, top], [v.w, yAt(near)], [Math.max(r0, r1), yAt(near)], [r1, yAt(end)], [l1, yAt(end)], [Math.min(l0, l1), yAt(near)], [0, yAt(near)]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = "#7d8259";
      ctx.fillRect(0, top, v.w, shore - top);
      const water = ctx.createLinearGradient(0, shore, 0, Math.max(shore + 1, v.h));
      water.addColorStop(0, "#5f7568");
      water.addColorStop(0.06, "#a3b5a8");
      water.addColorStop(1, "#6f9190");
      ctx.fillStyle = water;
      ctx.fillRect(0, shore, v.w, Math.max(0, bottom - shore));
      // Wellenkämme liegen fest auf dem Fluss und kommen mit ihm näher
      ctx.fillStyle = "rgba(222, 228, 206, 0.4)";
      for (let i = 0; i < 36; i++) {
        const d = far - 1.5 - i * 2.3;
        if (d < 3 || yAt(d, Donau.DROP) > bottom) break;
        for (let k = 0; k < 7; k++) {
          const x = ((Math.sin(i * 12.99 + k * 78.23) * 43758.5) % 1) * 46 - world.camX;
          ctx.fillRect(v.cx + (x * v.focal) / d, yAt(d, Donau.DROP), ((1.4 + ((i + k) % 3)) * v.focal) / d, Math.max(0.8, (0.05 * v.focal) / d));
        }
      }
      ctx.restore();
    }

    /** Bohlenbelag der Brücke für den 2D-Ersatz. */
    _deck2D(ctx, world, edges) {
      const v = world.view;
      const { river } = world;
      const cam = world.S - GOAT_DIST;
      if (!river || river.from - cam > RIVER_SIGHT_M) return;
      const near = Math.max(1.2, river.from - 1.2 - cam);
      const far = river.to + 1.2 - cam;
      if (far <= near) return;
      const strip = (a, b, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        const back = [];
        for (let i = 0; i <= 20; i++) {
          const d = 1 / lerp(1 / far, 1 / near, i / 20);
          const y = (v.focal * v.camH) / d;
          const mid = edges(0, y, d)[0];
          const px = v.focal / d;
          if (i === 0) ctx.moveTo(mid + a * px, v.horizonY + y);
          else ctx.lineTo(mid + a * px, v.horizonY + y);
          back.push([mid + b * px, v.horizonY + y]);
        }
        for (const [x, y] of back.reverse()) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fill();
      };
      const half = Donau.deck(v);
      strip(-half, half, "#978670");
      strip(-v.sleeperM - 0.2, v.sleeperM + 0.2, "#75675a");
      const wide = PLANKS_M / 4;
      for (let x = Math.ceil(-half / wide) * wide; x < half; x += wide) strip(x - 0.012, x + 0.012, "rgba(52, 40, 28, 0.7)");
    }

    /** Ersatz ohne WebGL: dieselbe Perspektive aus Farbflächen, Schwellenbildern und Schienenlinien. */
    draw2D(ctx, world, images, bank, quality) {
      const v = world.view;
      const [hr, hg, hb] = HAZE;
      const height = v.h - v.horizonY;
      const cam = world.S - GOAT_DIST;
      const meadow = ctx.createLinearGradient(0, v.horizonY, 0, v.h);
      meadow.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
      meadow.addColorStop(0.3, "#a3ab7f");
      meadow.addColorStop(1, "#7f8c60");
      ctx.fillStyle = meadow;
      ctx.fillRect(0, v.horizonY, v.w, height + 1);

      const strips = 56;
      const edges = (halfM, y, d) => {
        const px = v.focal / d;
        const c = v.cx + (world.curveAt(Math.min(d, 400)) - world.camX) * px;
        return [c - halfM * px, c + halfM * px];
      };
      this._area2D(ctx, world, edges, world.site, "#a58a66", world.site?.reach);
      this._area2D(ctx, world, edges, world.spa, "#84985a", world.spa?.reach);
      this._river2D(ctx, world, edges);
      // Weg und Schotterbett: mehrere Lagen übereinander ergeben weiche Ränder
      const bands = [];
      for (const [half, color] of [[v.edgeM, "#b9a985"], [v.sleeperM + 0.25, "#94866a"]]) {
        for (const grow of quality.detail < 1 ? [0.16, -0.08] : [0.24, 0.16, 0.08, 0, -0.08, -0.16]) bands.push([half + grow, color]);
      }
      ctx.globalAlpha = quality.detail < 1 ? 0.7 : 0.34;
      for (const [half, color] of bands) {
        ctx.fillStyle = color;
        ctx.beginPath();
        const right = [];
        for (let i = 0; i <= strips; i++) {
          const y = 3 + (height - 3) * (i / strips) ** 2;
          const [l, r] = edges(half, y, (v.focal * v.camH) / y);
          if (i === 0) ctx.moveTo(l, v.horizonY + y);
          else ctx.lineTo(l, v.horizonY + y);
          right.push([r, v.horizonY + y]);
        }
        for (const [x, y] of right.reverse()) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      this._deck2D(ctx, world, edges);

      // Nebengleise zuerst, das eigene Gleis liegt obenauf
      const lines = [...world.tracks.filter((t) => t.to > cam && t.from < cam + 150), null];
      for (const line of lines) this._rails2D(ctx, world, bank, quality.dpr, line, strips, height);
      const fog = ctx.createLinearGradient(0, v.horizonY, 0, v.horizonY + height * 0.14);
      fog.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, 1)`);
      fog.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
      ctx.fillStyle = fog;
      ctx.fillRect(0, v.horizonY, v.w, height * 0.14);
    }

    /** Schwellen und Schienen eines Gleises für den 2D-Ersatz. line: Nebengleis aus world.tracks, null: das eigene Gleis. */
    _rails2D(ctx, world, bank, dpr, line, strips, height) {
      const v = world.view;
      const cam = world.S - GOAT_DIST;
      const at = (d) => (line ? world.constructor.trackAt(line, cam + d) : 0);
      const on = (d) => !line || (cam + d > line.from && cam + d < line.to);
      const first = Math.ceil((cam + 60) / TIE_M);
      for (let i = first; i * TIE_M > cam + 2.4; i--) {
        const d = i * TIE_M - cam;
        if (!on(d)) continue;
        const p = world.project(at(d), d);
        const w = v.sleeperM * 2 * p.px;
        const h = Math.max(1.4, ((v.camH * v.focal) / d) * (0.56 / d));
        ctx.globalAlpha = smooth(60, 34, d);
        const sleeper = bank.get("sleeper", null, w * 0.2 * dpr, 0); // Schwellen sind rund fünfmal so breit wie hoch
        if (sleeper) ctx.drawImage(sleeper, p.x - w * 0.5, p.y - h * 0.5, w, h);
        else ctx.fillRect(p.x - w * 0.5, p.y - h * 0.5, w, h);
      }
      ctx.globalAlpha = 1;
      for (const side of [-1, 1]) {
        for (const [half, color] of [[0.04, "#241c15"], [0.026, "#8a8f89"], [0.008, "#d9d8c9"]]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          const back = [];
          for (let i = 0; i <= strips; i++) {
            const y = 8 + (height - 8) * (i / strips) ** 2;
            const d = (v.focal * v.camH) / y;
            if (!on(d)) continue;
            const p = world.project(at(d) + side * v.gaugeM, d);
            const w = Math.max(0.35, half * p.px);
            if (!back.length) ctx.moveTo(p.x - w, p.y);
            else ctx.lineTo(p.x - w, p.y);
            back.push([p.x + w, p.y]);
          }
          for (const [x, y] of back.reverse()) ctx.lineTo(x, y);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  window.EisebahneGround = GroundPlane;
})();
