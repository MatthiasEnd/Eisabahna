/**
 * Zeichenweg über die Grafikkarte, für Safari und schwache Geräte.
 *
 * Painter versteht so viel von der Canvas-2D-Schnittstelle, wie renderer.js und die Orte brauchen. Er sammelt alles eines Bildes
 * in einer Liste und schickt sie in wenigen Zügen an die Grafikkarte. GLPropPainter zeichnet eine Wand als eine perspektivische
 * Fläche statt aus Dutzenden Streifen: An Bahnhöfen ist das der größte Unterschied. Ohne WebGL 2 bleibt es beim 2D-Weg.
 */
(function () {
  const { TextureStore, GLBank, HAZE } = window.EisebahneGLStore;
  const { clamp } = window.EisebahneWorldSpecs;
  const FLOATS = 7; // x, y, w, u, v, Dunst, Farbe
  const MAX_QUADS = 16000;

  const VERTEX = `#version 300 es
    layout(location = 0) in vec3 aPos; // Bildpunkte und Entfernung
    layout(location = 1) in vec2 aUv;
    layout(location = 2) in float aFog;
    layout(location = 3) in vec4 aColor;
    uniform vec2 uSize;
    out highp vec2 vUv;
    out mediump float vFog;
    out mediump vec4 vColor;
    void main() {
      vUv = aUv;
      vFog = aFog;
      vColor = aColor;
      gl_Position = vec4((aPos.x / uSize.x * 2.0 - 1.0) * aPos.z, (1.0 - aPos.y / uSize.y * 2.0) * aPos.z, 0.0, aPos.z);
    }
  `;
  const FRAGMENT = `#version 300 es
    precision mediump float;
    in highp vec2 vUv;
    in float vFog;
    in vec4 vColor;
    uniform sampler2D uTex;
    uniform vec3 uHaze;
    uniform highp vec4 uMask; // Bereich, in dem alles durchsichtig wird (Ausblick auf den Bodensee)
    uniform float uMasked;
    out vec4 color;
    void main() {
      vec4 c = texture(uTex, vUv, -0.4);
      c.rgb = mix(c.rgb, uHaze * c.a, vFog);
      c *= vColor;
      if (uMasked > 0.0) {
        highp float x = gl_FragCoord.x;
        c *= 1.0 - uMasked * clamp(min((x - uMask.x) / (uMask.y - uMask.x), (uMask.w - x) / (uMask.w - uMask.z)), 0.0, 1.0);
      }
      color = c;
    }
  `;

  const colors = new Map();
  /** Farbe als [r, g, b, a] mit Werten 0..1. */
  function parse(css) {
    let c = colors.get(css);
    if (c) return c;
    if (css[0] === "#") {
      const hex = css.length === 4 ? css.replace(/[^#]/g, "$&$&") : css;
      c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).concat(1);
    } else {
      const [r, g, b, a = 1] = css.match(/[\d.]+/g).map(Number);
      c = [r / 255, g / 255, b / 255, a];
    }
    if (colors.size > 600) colors.clear();
    colors.set(css, c);
    return c;
  }
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

  class Gradient {
    constructor(radial, p) {
      Object.assign(this, { radial, p, stops: [] });
    }

    addColorStop(at, css) {
      this.stops.push([at, parse(css)]);
    }
  }

  class Painter {
    constructor(canvas, trusted) {
      this.canvas = canvas;
      const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !trusted });
      if (!gl) throw new Error("kein WebGL 2");
      this.gl = gl;
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      if (!trusted && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) throw new Error("keine Grafikkarte");
      this._program();
      this.data = new ArrayBuffer(MAX_QUADS * 4 * FLOATS * 4);
      this.f = new Float32Array(this.data);
      this.c = new Uint32Array(this.data);
      this.quads = 0;
      this.batches = [];
      this.batchCount = 0;
      this.store = new TextureStore(gl);
      this.texts = new Map();
      this.stack = [];
      this.pen = document.createElement("canvas").getContext("2d");
      this.isGL = true;
      this.dry = false; // nur feststellen, welche Bilder gebraucht werden
      this._reset(1);
    }

    _program() {
      const { gl } = this;
      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "Shader");
        return s;
      };
      const p = (this.program = gl.createProgram());
      gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAGMENT));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Shader");
      this.u = Object.fromEntries(["uSize", "uHaze", "uMask", "uMasked"].map((n) => [n, gl.getUniformLocation(p, n)]));
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      this.vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      const stride = FLOATS * 4;
      [[3, 0], [2, 12], [1, 20]].forEach(([n, at], i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, at);
      });
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, stride, 24);
      const index = new Uint16Array(MAX_QUADS * 6);
      for (let i = 0; i < MAX_QUADS; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    }

    _reset(dpr) {
      this.dpr = dpr;
      this.m = [dpr, 0, 0, dpr, 0, 0];
      this.globalAlpha = 1;
      this.fillStyle = this.strokeStyle = "#000000";
      this.lineWidth = 1;
      this.lineCap = "butt";
      this.lineJoin = "miter";
      this.font = "10px serif";
      this.textAlign = "start";
      this.globalCompositeOperation = "source-over";
      this.clipBox = null;
      this.mask = null;
      this.stack.length = 0;
      this.path = [];
    }

    // --- Rahmen eines Bildes ------------------------------------------------------------------
    begin(dpr) {
      this._reset(dpr);
      this.quads = 0;
      this.batchCount = 0;
    }

    end() {
      if (!this.dry) this._flush();
      this.quads = 0;
      this.batchCount = 0;
      if (this.store.frame % 120 === 0) {
        for (const [id, t] of this.texts) {
          if (this.store.frame - t.used < 300) continue;
          this.gl.deleteTexture(t.entry.tex);
          this.texts.delete(id);
        }
      }
    }

    _flush() {
      const { gl, u } = this;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.f.subarray(0, this.quads * 4 * FLOATS), gl.STREAM_DRAW);
      gl.enable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(u.uSize, this.canvas.width, this.canvas.height);
      gl.uniform3f(u.uHaze, HAZE[0] / 255, HAZE[1] / 255, HAZE[2] / 255);
      gl.uniform1f(u.uMasked, 0);
      let mask = null;
      let clip = null;
      let mode = "";
      for (let i = 0; i < this.batchCount; i++) {
        const b = this.batches[i];
        const end = i + 1 < this.batchCount ? this.batches[i + 1].first : this.quads;
        if (end === b.first) continue;
        if (b.mode !== mode) {
          mode = b.mode;
          if (mode === "multiply") gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA);
          else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        }
        if (b.clip !== clip) {
          clip = b.clip;
          if (clip) {
            gl.enable(gl.SCISSOR_TEST);
            gl.scissor(clip[0], this.canvas.height - clip[3], Math.max(0, clip[2] - clip[0]), Math.max(0, clip[3] - clip[1]));
          } else gl.disable(gl.SCISSOR_TEST);
        }
        if (b.mask !== mask) {
          mask = b.mask;
          if (mask) gl.uniform4f(u.uMask, ...mask.x);
          gl.uniform1f(u.uMasked, mask ? mask.level : 0);
        }
        gl.bindTexture(gl.TEXTURE_2D, b.tex);
        gl.drawElements(gl.TRIANGLES, (end - b.first) * 6, gl.UNSIGNED_SHORT, b.first * 12);
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      this.drawn = this.batchCount;
      this.quads = 0;
      this.batchCount = 0;
    }

    _batch(tex) {
      if (this.quads >= MAX_QUADS) this._flush();
      const mode = this.globalCompositeOperation;
      const last = this.batchCount && this.batches[this.batchCount - 1];
      if (last && last.tex === tex && last.clip === this.clipBox && last.mask === this.mask && last.mode === mode) return;
      const b = this.batches[this.batchCount] || (this.batches[this.batchCount] = {});
      this.batchCount++;
      b.tex = tex;
      b.first = this.quads;
      b.clip = this.clipBox;
      b.mask = this.mask;
      b.mode = mode;
    }

    _vertex(i, x, y, w, u, v, fog, color) {
      const { f } = this;
      f[i] = x;
      f[i + 1] = y;
      f[i + 2] = w;
      f[i + 3] = u;
      f[i + 4] = v;
      f[i + 5] = fog;
      this.c[i + 6] = color;
    }

    _pack(r, g, b, a) {
      return ((a * 255 + 0.5) << 24 | (b * a * 255 + 0.5) << 16 | (g * a * 255 + 0.5) << 8 | (r * a * 255 + 0.5)) >>> 0;
    }

    /** Bereit zum Zeichnen? Merkt sich nebenbei, dass das Bild gebraucht wird. */
    _use(handle) {
      const { entry } = handle;
      if (entry.state === "new") this.store.entry(entry.image, entry.src, "");
      this.store.touch(entry);
      return entry.state === "ready" && !this.dry;
    }

    /**
     * Viereck in echter Perspektive: Ecken a (links oben), b (rechts oben), c (rechts unten), d (links unten) als [x, y, Entfernung]
     * in CSS-Bildpunkten, dazu der Bildausschnitt von u0, v0 bis u1, v1 (Anteile 0..1).
     */
    quad(handle, a, b, c, d, u0, v0, u1, v1) {
      if (!this._use(handle)) return;
      const e = handle.entry;
      this._batch(e.tex);
      const k = this.dpr;
      const l = e.u + u0 * e.width * e.du;
      const r = e.u + u1 * e.width * e.du;
      const t = e.v + v0 * e.height * e.dv;
      const s = e.v + v1 * e.height * e.dv;
      const color = this._pack(1, 1, 1, this.globalAlpha);
      let i = this.quads++ * 4 * FLOATS;
      this._vertex(i, a[0] * k, a[1] * k, a[2], l, t, handle.fog, color);
      this._vertex((i += FLOATS), b[0] * k, b[1] * k, b[2], r, t, handle.fog, color);
      this._vertex((i += FLOATS), c[0] * k, c[1] * k, c[2], r, s, handle.fog, color);
      this._vertex(i + FLOATS, d[0] * k, d[1] * k, d[2], l, s, handle.fog, color);
    }

    drawImage(img, ...p) {
      if (!img) return;
      const handle = img.entry ? img : this.store.handle(img, null, "", 0);
      if (!this._use(handle)) return;
      const e = handle.entry;
      let sx = 0;
      let sy = 0;
      let sw = e.width;
      let sh = e.height;
      if (p.length === 8) [sx, sy, sw, sh] = p.splice(0, 4);
      const [x, y, w = sw, h = sh] = p;
      this._rect(e.tex, x, y, w, h, e.u + sx * e.du, e.v + sy * e.dv, e.u + (sx + sw) * e.du, e.v + (sy + sh) * e.dv, handle.fog);
    }

    _rect(tex, x, y, w, h, l, t, r, s, fog) {
      this._batch(tex);
      const [a, b, c, d, tx, ty] = this.m;
      const color = this._pack(1, 1, 1, this.globalAlpha);
      const x0 = a * x + c * y + tx;
      const y0 = b * x + d * y + ty;
      let i = this.quads++ * 4 * FLOATS;
      this._vertex(i, x0, y0, 1, l, t, fog, color);
      this._vertex((i += FLOATS), x0 + a * w, y0 + b * w, 1, r, t, fog, color);
      this._vertex((i += FLOATS), x0 + a * w + c * h, y0 + b * w + d * h, 1, r, s, fog, color);
      this._vertex(i + FLOATS, x0 + c * h, y0 + d * h, 1, l, s, fog, color);
    }

    /** Fertige Textur, die auf dem Kopf steht (Boden aus ground.js). */
    drawTexture(tex, x, y, w, h) {
      if (!this.dry) this._rect(tex, x, y, w, h, 0, 1, 1, 0, 0);
    }

    // --- Zustand ------------------------------------------------------------------------------
    save() {
      const { m, globalAlpha, fillStyle, strokeStyle, lineWidth, lineCap, lineJoin, font, textAlign, globalCompositeOperation, clipBox } = this;
      this.stack.push({ m: m.slice(), globalAlpha, fillStyle, strokeStyle, lineWidth, lineCap, lineJoin, font, textAlign, globalCompositeOperation, clipBox });
    }

    restore() {
      const s = this.stack.pop();
      if (s) Object.assign(this, s);
    }

    transform(a, b, c, d, e, f) {
      const m = this.m;
      this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
    }

    setTransform(a, b, c, d, e, f) {
      this.m = [a, b, c, d, e, f];
    }

    translate(x, y) {
      this.transform(1, 0, 0, 1, x, y);
    }

    scale(x, y) {
      this.transform(x, 0, 0, y, 0, 0);
    }

    rotate(r) {
      const c = Math.cos(r);
      const s = Math.sin(r);
      this.transform(c, s, -s, c, 0, 0);
    }

    // --- Flächen und Linien -------------------------------------------------------------------
    createLinearGradient(x0, y0, x1, y1) {
      return new Gradient(false, [x0, y0, x1, y1]);
    }

    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      return new Gradient(true, [x1, y1, r0, r1]);
    }

    beginPath() {
      this.path = [];
    }

    moveTo(x, y) {
      this.path.push({ points: [[x, y]], closed: false });
    }

    lineTo(x, y) {
      if (!this.path.length) this.moveTo(x, y);
      else this.path[this.path.length - 1].points.push([x, y]);
    }

    quadraticCurveTo(cx, cy, x, y) {
      const { points } = this.path[this.path.length - 1];
      const [x0, y0] = points[points.length - 1];
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        const n = 1 - t;
        points.push([n * n * x0 + 2 * n * t * cx + t * t * x, n * n * y0 + 2 * n * t * cy + t * t * y]);
      }
    }

    arc(x, y, r) {
      const points = Array.from({ length: 16 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 8), y + r * Math.sin((i * Math.PI) / 8)]);
      this.path.push({ points, closed: true });
    }

    rect(x, y, w, h) {
      this.path.push({ points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true });
    }

    closePath() {
      if (this.path.length) this.path[this.path.length - 1].closed = true;
    }

    /** Nur achsenparallele Rechtecke, mehr kommt im Spiel nicht vor. */
    clip() {
      const xs = [];
      const ys = [];
      for (const [x, y] of this.path[0].points) {
        xs.push(this.m[0] * x + this.m[2] * y + this.m[4]);
        ys.push(this.m[1] * x + this.m[3] * y + this.m[5]);
      }
      const old = this.clipBox || [0, 0, this.canvas.width, this.canvas.height];
      this.clipBox = [Math.max(old[0], Math.round(Math.min(...xs))), Math.max(old[1], Math.round(Math.min(...ys))), Math.min(old[2], Math.round(Math.max(...xs))), Math.min(old[3], Math.round(Math.max(...ys)))];
    }

    /** Konvexe Fläche. colorAt: Farbe je Ecke [r, g, b, a]. */
    _fan(points, colorAt) {
      if (this.dry) return;
      const { m } = this;
      const e = this.store.white.entry;
      const u = e.u + 8 * e.du;
      const v = e.v + 8 * e.dv;
      const put = (i, p) => {
        const [r, g, b, a] = colorAt(p);
        this._vertex(i, m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5], 1, u, v, 0, this._pack(r, g, b, a * this.globalAlpha));
      };
      for (let k = 1; k < points.length - 1; k += 2) {
        this._batch(e.tex);
        const i = this.quads++ * 4 * FLOATS;
        put(i, points[0]);
        put(i + FLOATS, points[k]);
        put(i + FLOATS * 2, points[k + 1]);
        put(i + FLOATS * 3, points[Math.min(k + 2, points.length - 1)]);
      }
    }

    _fillShape(points) {
      const style = this.fillStyle;
      if (typeof style === "string") {
        const color = parse(style);
        this._fan(points, () => color);
      } else if (style.radial) this._fillRadial(style);
      else this._fillLinear(points, style);
    }

    /** Linearer Verlauf: Die Fläche wird an den Farbstufen zerschnitten, dazwischen mischt die Grafikkarte. */
    _fillLinear(points, { p: [x0, y0, x1, y1], stops }) {
      const len = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1;
      const at = (q) => ((q[0] - x0) * (x1 - x0) + (q[1] - y0) * (y1 - y0)) / len;
      const cut = (shape, edge, sign) => {
        const out = [];
        shape.forEach((q, i) => {
          const next = shape[(i + 1) % shape.length];
          const a = (at(q) - edge) * sign;
          const b = (at(next) - edge) * sign;
          if (a >= 0) out.push(q);
          if (a * b < 0) out.push([q[0] + ((next[0] - q[0]) * a) / (a - b), q[1] + ((next[1] - q[1]) * a) / (a - b)]);
        });
        return out;
      };
      const last = stops.length - 1;
      for (let i = -1; i <= last; i++) {
        const [from, first] = stops[Math.max(0, i)];
        const [to, second] = stops[Math.min(last, i + 1)];
        let shape = points;
        if (i >= 0) shape = cut(shape, from, 1);
        if (i < last && shape.length > 2) shape = cut(shape, to, -1);
        if (shape.length > 2 && (first[3] || second[3])) this._fan(shape, (q) => mix(first, second, to > from ? clamp((at(q) - from) / (to - from), 0, 1) : 0));
      }
    }

    /** Runder Verlauf als Ringe. Er läuft immer nach außen auf durchsichtig aus und füllt deshalb nur den Kreis. */
    _fillRadial({ p: [x, y, r0, r1], stops }) {
      const n = 28;
      for (let i = 0; i < stops.length - 1; i++) {
        const [a, inner] = stops[i];
        const [b, outer] = stops[i + 1];
        const ra = r0 + (r1 - r0) * a;
        const rb = r0 + (r1 - r0) * b;
        for (let k = 0; k < n; k++) {
          const [s, e] = [k, k + 1].map((q) => (q / n) * Math.PI * 2);
          const near = [[x + ra * Math.cos(s), y + ra * Math.sin(s)], [x + ra * Math.cos(e), y + ra * Math.sin(e)]];
          this._fan([near[0], [x + rb * Math.cos(s), y + rb * Math.sin(s)], [x + rb * Math.cos(e), y + rb * Math.sin(e)], near[1]], (q) => (near.includes(q) ? inner : outer));
        }
      }
    }

    fill() {
      for (const { points } of this.path) if (points.length > 2) this._fillShape(points);
    }

    fillRect(x, y, w, h) {
      this._fillShape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
    }

    stroke() {
      const color = parse(this.strokeStyle);
      const flat = () => color;
      const half = this.lineWidth * 0.5;
      const round = (this.lineCap === "round" || this.lineJoin === "round") && this.lineWidth * this.m[0] > 2.2;
      const dot = ([x, y]) => this._fan(Array.from({ length: 10 }, (_, i) => [x + half * Math.cos((i * Math.PI) / 5), y + half * Math.sin((i * Math.PI) / 5)]), flat);
      for (const { points, closed } of this.path) {
        const line = closed ? [...points, points[0]] : points;
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1], line[i]];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const nx = (-(b[1] - a[1]) / len) * half;
          const ny = ((b[0] - a[0]) / len) * half;
          this._fan([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], flat);
        }
        if (round) line.forEach(dot);
      }
    }

    // --- Schrift ------------------------------------------------------------------------------
    measureText(text) {
      this.pen.font = this.font;
      return this.pen.measureText(text);
    }

    fillText(text, x, y) {
      this._text(text, x, y, this.fillStyle, 0);
    }

    strokeText(text, x, y) {
      this._text(text, x, y, this.strokeStyle, this.lineWidth);
    }

    /** Jeder Ausruf wird einmal geschrieben und dann wie ein Bild gezeichnet. */
    _text(text, x, y, style, line) {
      if (this.dry) return;
      const id = [text, this.font, style, line, this.dpr].join("|");
      let t = this.texts.get(id);
      if (!t) {
        const size = parseFloat(this.font.match(/([\d.]+)px/)[1]);
        const pad = 4 + line;
        const w = Math.ceil(this.measureText(text).width) + pad * 2;
        const h = Math.ceil(size * 1.5) + pad * 2;
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(w * this.dpr);
        canvas.height = Math.ceil(h * this.dpr);
        const c = canvas.getContext("2d");
        c.scale(this.dpr, this.dpr);
        c.font = this.font;
        c.lineJoin = "round";
        c.lineWidth = line;
        c.fillStyle = c.strokeStyle = style;
        const base = pad + size * 1.1;
        if (line) c.strokeText(text, pad, base);
        else c.fillText(text, pad, base);
        t = { w, h, pad, base, entry: { tex: null } };
        this.store._ownTexture(t.entry, canvas, canvas.width, canvas.height);
        this.store.big.delete(t.entry); // räumt end() selbst auf
        this.texts.set(id, t);
      }
      t.used = this.store.frame;
      const left = this.textAlign === "center" ? x - t.w * 0.5 : x - t.pad;
      this._rect(t.entry.tex, left, y - t.base, t.w, t.h, 0, 0, 1, 1, 0);
    }
  }

  /** Räumliche Körper wie in props.js, aber jede Wand und jedes Dach ist eine einzige Fläche in echter Perspektive. */
  class GLPropPainter extends window.EisebahneProps.PropPainter {
    constructor(renderer) {
      super(renderer);
      this.near = window.EisebahneProps.NEAR;
    }

    _point(x, y, d) {
      const p = this._at(x, y, d);
      p[2] = d;
      return p;
    }

    /** So fein muss eine lange Fläche unterteilt sein, damit sie der Kurve der Strecke folgt. */
    _steps(d0, d1) {
      return clamp(Math.ceil((d1 - d0) / 9), 1, 10);
    }

    _sheet(key, low, high, d0, d1) {
      const near = Math.max(this.near, d0);
      const img = this._tex(key, 1);
      if (!img || d1 <= near) return;
      const n = this._steps(near, d1);
      let a = this._point(high[0], high[1], near);
      let b = this._point(low[0], low[1], near);
      const farA = this._point(high[0], high[1], d1);
      const farB = this._point(low[0], low[1], d1);
      const xs = [a[0], b[0], farA[0], farB[0]];
      if (Math.max(...xs) < 0 || Math.min(...xs) > this.v.w || Math.max(a[1], b[1], farA[1], farB[1]) < 0) return;
      if (Math.max(Math.hypot(a[0] - farA[0], a[1] - farA[1]), Math.hypot(b[0] - farB[0], b[1] - farB[1])) < 0.4) return;
      const share = (d) => (this.side > 0 ? 1 - (d - d0) / (d1 - d0) : (d - d0) / (d1 - d0)); // rechts vom Gleis liegt das ferne Ende links im Bild
      let u = share(near);
      for (let i = 1; i <= n; i++) {
        const d = i === n ? d1 : 1 / (1 / near + ((1 / d1 - 1 / near) * i) / n);
        const c = i === n ? farA : this._point(high[0], high[1], d);
        const e = i === n ? farB : this._point(low[0], low[1], d);
        const next = share(d);
        this.ctx.quad(img, a, c, e, b, u, 0, next, 1);
        a = c;
        b = e;
        u = next;
      }
    }

    _flat(key, x0, x1, y, d0, d1) {
      const near = Math.max(this.near, d0);
      const img = this._tex(key, 1);
      if (!img || d1 <= near) return;
      let a = this._point(x0, y, d1);
      let b = this._point(x1, y, d1);
      if (Math.abs(this._point(x0, y, near)[1] - a[1]) < 0.3) return;
      const n = this._steps(near, d1);
      let v = 0;
      for (let i = 1; i <= n; i++) {
        const d = i === n ? near : 1 / (1 / d1 + ((1 / near - 1 / d1) * i) / n);
        const c = this._point(x0, y, d);
        const e = this._point(x1, y, d);
        const next = 1 - (d - d0) / (d1 - d0);
        this.ctx.quad(img, a, b, e, c, 0, v, 1, next);
        a = c;
        b = e;
        v = next;
      }
    }

    _ramp({ img: key, x, w, low, high }, dist) {
      const d0 = dist + low[0];
      const d1 = dist + high[0];
      if (d0 < this.near) return;
      const a = this._point(x, high[1], d1);
      const d = this._point(x, low[1], d0);
      if (d[1] - a[1] < 0.4) return;
      const img = this._tex(key, 1);
      if (img) this.ctx.quad(img, a, this._point(x + w, high[1], d1), this._point(x + w, low[1], d0), d, 0, 0, 1, 1);
    }
  }

  window.EisebahneGL = { Painter, GLBank, GLPropPainter };
})();
