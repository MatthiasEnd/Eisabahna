/**
 * Bodenebene für „Auf de schwäbsche Eisebahne“: Wiesen, Felder, Bahndamm, Schwellen & Schienen.
 *
 * Der Shader rechnet jeden Bildpunkt über dieselbe Lochkamera wie world.js in Meter um. Fernes wird über
 * Mipmaps weich, und eine kurze Belichtungszeit verwischt den Boden in Fahrtrichtung. Beides verhindert
 * Flimmern und Stroboskop-Effekte.
 */
(function () {
  const { TIE_M, HAZE } = window.EisebahneConfig;
  const { smooth } = window.EisebahneWorldSpecs;

  // Alle Muster wiederholen sich spätestens nach WRAP_M Metern, damit der Shader mit kleinen Zahlen rechnet
  const WRAP_M = 1152;
  const FIELD_LEN_M = 36;
  const FIELD_ROWS = WRAP_M / FIELD_LEN_M;
  const FIELD_COLS = 8; // 4 Feldstreifen je Seite
  const ROWS = 80;

  const FIELD_TYPES = [
    { rgb: [138, 150, 98], furrow: 0.0, w: 5 }, // Wiese
    { rgb: [164, 168, 112], furrow: 0.12, w: 3 }, // gemähte Wiese
    { rgb: [206, 178, 118], furrow: 0.55, w: 3 }, // Weizen
    { rgb: [186, 160, 112], furrow: 0.75, w: 2 }, // Stoppelfeld
    { rgb: [118, 138, 90], furrow: 0.2, w: 2 }, // Klee
    { rgb: [152, 124, 92], furrow: 0.9, w: 1 } // Acker
  ];

  const VERTEX = `
    attribute vec3 aRow; // x: -1..1, y: Pixel unter dem Horizont, z: Gleismitte in Pixeln
    uniform vec2 uSize;
    varying vec2 vPx;
    varying float vCenter;
    void main() {
      vPx = vec2(aRow.x * uSize.x * 0.5, aRow.y);
      vCenter = aRow.z;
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
    uniform vec2 uSize;
    uniform float uDpr, uFocal, uCamH, uS, uEdge, uGauge, uSleeper, uSpread, uBlur, uTime;
    uniform vec3 uHaze;
    uniform sampler2D uGrass, uStones, uTies, uFields;

    const float PI2 = 6.2831853;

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

      // Drei Belichtungsschritte in Fahrtrichtung
      vec2 b = vec2(0.0, uBlur);
      vec2 g = vec2(X, S) / 3.6;
      vec3 grass = (texture2D(uGrass, g - b / 3.6, bias).rgb + texture2D(uGrass, g, bias).rgb + texture2D(uGrass, g + b / 3.6, bias).rgb) / 3.0;
      vec2 k = vec2(X, S) / 2.4;
      vec3 stone = (texture2D(uStones, k - b / 2.4, bias).rgb + texture2D(uStones, k, bias).rgb + texture2D(uStones, k + b / 2.4, bias).rgb) / 3.0;
      // Zweite, große und gedrehte Lage bricht die Kachelwiederholung
      vec3 wide = texture2D(uGrass, vec2(X * 0.0679 + S * 31.0 / 1152.0, S * 78.0 / 1152.0 - X * 0.027), 1.0).rgb;

      grass = mix(grass, vec3(0.49, 0.55, 0.39), 0.34);
      grass *= 0.80 + 0.58 * wide.g;
      stone = mix(stone, vec3(0.64, 0.59, 0.48), 0.32);
      float lum = dot(grass, vec3(0.33, 0.5, 0.17));

      // Felder: vier Streifen je Seite, Grenzen leicht schräg
      float side = step(0.0, X);
      float o = (ax - uEdge) / uSpread;
      float c = step(21.0, o) + step(46.0, o) + step(92.0, o);
      float lane = c + side * 4.0;
      float skew = S + X * (0.12 - 0.07 * c) + lane * 9.0;
      float cell = skew / ${FIELD_LEN_M.toFixed(1)};
      vec4 field = texture2D(uFields, vec2((lane + 0.5) / ${FIELD_COLS.toFixed(1)}, (floor(mod(cell, ${FIELD_ROWS.toFixed(1)})) + 0.5) / ${FIELD_ROWS.toFixed(1)}));
      // Furchen laufen in Fahrtrichtung: Sie zeigen zum Fluchtpunkt und stehen beim Fahren still
      float furrow = cos(ax * PI2 / 1.25) * (1.0 - smoothstep(0.18, 0.6, fx));
      vec3 crop = field.rgb * (0.5 + 1.05 * lum) * (1.0 + furrow * field.a * 0.13);
      float inField = smoothstep(4.6, 6.4, o);
      vec3 col = mix(grass, crop, inField * 0.86);

      // Grasrain zwischen den Feldern
      float across = min(min(abs(o - 5.4), abs(o - 21.0)), min(abs(o - 46.0), abs(o - 92.0))) * uSpread;
      float fr = fract(cell);
      float along = min(fr, 1.0 - fr) * ${FIELD_LEN_M.toFixed(1)};
      float rainX = (1.0 - smoothstep(0.35, 0.55 + fx * 1.5, across)) * min(1.0, 0.7 / fx);
      float rainS = (1.0 - smoothstep(0.35, 0.55 + fs * 1.2, along)) * min(1.0, 0.8 / fs) * inField;
      col = mix(col, vec3(0.36, 0.40, 0.25), max(rainX, rainS) * 0.42);

      // Bahndamm: sandige Seitenwege und dunkleres Schotterbett mit unregelmäßigem Rand
      float wob = (wide.g - 0.5) * 0.9 + (grass.g - 0.5) * 0.7;
      float path = 1.0 - smoothstep(uEdge - 0.28, uEdge + 0.26 + fx, ax + wob * 0.5);
      float bed = 1.0 - smoothstep(uSleeper + 0.02, uSleeper + 0.42 + fx, ax + wob * 0.16);
      vec3 sand = mix(stone, vec3(0.77, 0.71, 0.57), 0.40);
      vec3 ballast = stone * vec3(0.84, 0.80, 0.74);
      col = mix(col, sand, path);
      col *= 1.0 - 0.16 * smoothstep(uSleeper, uSleeper + 0.24, ax) * (1.0 - smoothstep(uSleeper + 0.24, uSleeper + 0.62, ax));
      col = mix(col, ballast, bed);

      // Schwellen liegen als Textur in der Bodenebene
      vec2 tieUv = vec2(X / (uSleeper * 2.0) + 0.5, -S / ${TIE_M.toFixed(3)});
      vec2 tb = vec2(0.0, uBlur / ${TIE_M.toFixed(3)});
      vec4 tie = (texture2D(uTies, tieUv - tb) + texture2D(uTies, tieUv) + texture2D(uTies, tieUv + tb)) / 3.0;
      float onTie = 1.0 - smoothstep(uSleeper - fx, uSleeper, ax);
      col = mix(col, tie.rgb / max(tie.a, 0.004), tie.a * onTie);

      // Schienen: Schatten, dunkle Kontur, Stahl und Glanzkante
      float r = X - sign(X) * uGauge;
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
      float haze = 1.0 - exp(-d / 250.0);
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
    constructor() {
      this.fields = fieldTable();
      this.canvas = document.createElement("canvas");
      this.failed = false;
      this.images = {};
      this.canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.gl = null;
        this.textures = {};
      });
      this.canvas.addEventListener("webglcontextrestored", () => this._init());
      this._init();
    }

    _init() {
      const opts = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false };
      this.textures = {};
      this.gl = this.canvas.getContext("webgl", opts) || this.canvas.getContext("experimental-webgl", opts);
      if (!this.gl) {
        this.failed = true;
        return;
      }
      const gl = this.gl;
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
      gl.useProgram(prog);
      this.u = {};
      for (const name of ["uSize", "uDpr", "uFocal", "uCamH", "uS", "uEdge", "uGauge", "uSleeper", "uSpread", "uBlur", "uTime", "uHaze", "uGrass", "uStones", "uTies", "uFields"]) {
        this.u[name] = gl.getUniformLocation(prog, name);
      }
      this.rows = new Float32Array((ROWS + 1) * 2 * 3);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, this.rows.byteLength, gl.DYNAMIC_DRAW);
      const loc = gl.getAttribLocation(prog, "aRow");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      this.aniso = gl.getExtension("EXT_texture_filter_anisotropic") || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
      this._uploadFields();
    }

    _uploadFields() {
      const gl = this.gl;
      const data = new Uint8Array(FIELD_ROWS * FIELD_COLS * 4);
      this.fields.forEach((f, i) => data.set([...f.rgb, Math.round(f.furrow * 255)], i * 4));
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FIELD_COLS, FIELD_ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      for (const [k, v] of [["MIN_FILTER", "NEAREST"], ["MAG_FILTER", "NEAREST"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) {
        gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
      }
      this.textures.fields = tex;
    }

    _uploadImage(key, source, clampX) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, clampX ? gl.CLAMP_TO_EDGE : gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (this.aniso) {
        const max = gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
        gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, max));
      }
      this.textures[key] = tex;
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

    _ensureTextures(images) {
      try {
        for (const key of ["grass", "stones"]) {
          if (this.textures[key] || !images[key]) continue;
          const pot = document.createElement("canvas");
          pot.width = pot.height = 512;
          pot.getContext("2d").drawImage(images[key], 0, 0, 512, 512);
          this._uploadImage(key, pot, false);
        }
        if (!this.textures.ties && images.sleeper) this._uploadImage("ties", this._tieTile(images.sleeper), true);
      } catch {
        // Nur möglich, wenn der Browser die Bilder sperrt → vereinfachter 2D-Boden
        this.failed = true;
      }
      return !this.failed && this.textures.grass && this.textures.stones && this.textures.ties;
    }

    /** Zeichnet den Boden in this.canvas. Liefert false, wenn der 2D-Ersatz gebraucht wird. */
    render(world, images, dpr, time) {
      if (this.failed || !this.gl || !this._ensureTextures(images)) return false;
      const gl = this.gl;
      const v = world.view;
      const height = v.h - v.horizonY;
      const scale = Math.min(dpr, 1.6, Math.sqrt(2.4e6 / (v.w * height)));
      const cw = Math.max(1, Math.round(v.w * scale));
      const ch = Math.max(1, Math.round(height * scale));
      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }
      gl.viewport(0, 0, cw, ch);

      // Zeilen liegen zum Horizont hin dichter, dort biegt sich die Strecke am stärksten
      let o = 0;
      for (let i = 0; i <= ROWS; i++) {
        const t = i / ROWS;
        const y = height * t * t;
        const d = Math.min((v.focal * v.camH) / Math.max(y, 0.7), 2000);
        const center = (world.curveAt(Math.min(d, 700)) - world.camX) * (v.focal / d);
        this.rows[o++] = -1;
        this.rows[o++] = y;
        this.rows[o++] = center;
        this.rows[o++] = 1;
        this.rows[o++] = y;
        this.rows[o++] = center;
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rows);

      const u = this.u;
      const cam = world.S - 5.2;
      gl.uniform2f(u.uSize, v.w, height);
      gl.uniform1f(u.uDpr, scale);
      gl.uniform1f(u.uFocal, v.focal);
      gl.uniform1f(u.uCamH, v.camH);
      gl.uniform1f(u.uS, ((cam % WRAP_M) + WRAP_M) % WRAP_M);
      gl.uniform1f(u.uEdge, v.edgeM);
      gl.uniform1f(u.uGauge, v.gaugeM);
      gl.uniform1f(u.uSleeper, v.sleeperM);
      gl.uniform1f(u.uSpread, v.spread);
      gl.uniform1f(u.uBlur, Math.min(0.09, world.speed / 60 * 0.3));
      gl.uniform1f(u.uTime, time % 1000);
      gl.uniform3f(u.uHaze, HAZE[0] / 255, HAZE[1] / 255, HAZE[2] / 255);
      ["grass", "stones", "ties", "fields"].forEach((key, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, this.textures[key]);
      });
      gl.uniform1i(u.uGrass, 0);
      gl.uniform1i(u.uStones, 1);
      gl.uniform1i(u.uTies, 2);
      gl.uniform1i(u.uFields, 3);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (ROWS + 1) * 2);
      return true;
    }

    /** Ersatz ohne WebGL: dieselbe Perspektive aus Farbflächen, Schwellenbildern und Schienenlinien. */
    draw2D(ctx, world, images) {
      const v = world.view;
      const [hr, hg, hb] = HAZE;
      const height = v.h - v.horizonY;
      const cam = world.S - 5.2;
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
      for (const [half, near, far] of [[v.edgeM, "#b9a985", 0.9], [v.sleeperM + 0.25, "#94866a", 0.9]]) {
        ctx.fillStyle = near;
        ctx.globalAlpha = far;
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

      const sleeper = images.sleeper;
      const first = Math.ceil((cam + 60) / TIE_M);
      for (let i = first; i * TIE_M > cam + 2.4; i--) {
        const d = i * TIE_M - cam;
        const p = world.project(0, d);
        const w = v.sleeperM * 2 * p.px;
        const h = Math.max(1.4, ((v.camH * v.focal) / d) * (0.56 / d));
        ctx.globalAlpha = smooth(60, 34, d);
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
            const p = world.project(side * v.gaugeM, d);
            const w = Math.max(0.35, half * p.px);
            if (i === 0) ctx.moveTo(p.x - w, p.y);
            else ctx.lineTo(p.x - w, p.y);
            back.push([p.x + w, p.y]);
          }
          for (const [x, y] of back.reverse()) ctx.lineTo(x, y);
          ctx.closePath();
          ctx.fill();
        }
      }
      const fog = ctx.createLinearGradient(0, v.horizonY, 0, v.horizonY + height * 0.14);
      fog.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, 1)`);
      fog.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
      ctx.fillStyle = fog;
      ctx.fillRect(0, v.horizonY, v.w, height * 0.14);
    }
  }

  window.EisebahneGround = GroundPlane;
})();
