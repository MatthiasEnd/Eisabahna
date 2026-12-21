/**
 * Kupferstich-Canvas-Renderer für „Auf de schwäbsche Eisebahne“
 */
(function () {
  class WebGLGroundPlane {
    constructor() {
      this.canvas = document.createElement("canvas");
      this.gl =
        this.canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: false }) ||
        this.canvas.getContext("experimental-webgl", { alpha: true, antialias: false });
      this.ready = false;
      this.textures = { grass: null, stones: null };
      if (!this.gl) return;
      this._initProgram();
    }

    _initProgram() {
      const gl = this.gl;
      const vsSrc = `
        attribute vec2 aPos;
        varying vec2 vUv;
        void main() {
          vUv = aPos * 0.5 + 0.5;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;
      const fsSrc = `
        precision mediump float;
        varying vec2 vUv;
        uniform sampler2D uGrass;
        uniform sampler2D uStones;
        uniform float uScroll;
        uniform float uWidth;
        uniform float uBaseSpread;
        uniform float uGroundH;
        uniform float uBottomSpan;

        void main() {
          // yFromHorizon: 0 exakt bei horizonY (oberhalb davon sanft in Horizont-Nebel geklemmt)
          float yPx = (1.0 - vUv.y) * uGroundH - 14.0;
          float yNorm = max(yPx / uBottomSpan, 0.002);

          // Exakt inverse Projektion zu game._project(lane, z): p = z^2 -> z = sqrt(yNorm)
          float z = sqrt(yNorm);
          float scale = 0.16 + yNorm * 1.02;
          float xPx = vUv.x * uWidth;
          float lane = (xPx - uWidth * 0.5) / (uBaseSpread * 1.12 * scale);

          // 1:1 synchron zu den Holzschwellen (17 Schwellen über zSpan = 1.12)
          float worldV = z * 15.1786 - uScroll;

          // Sanfte UV-Skalierung für realistische Stein- & Grasgröße in 3D-Perspektive
          vec2 grassUv = vec2(lane * 0.42, worldV * 0.34);
          vec2 stoneUv = vec2(lane * 0.68, worldV * 0.42);

          vec3 grassCol = texture2D(uGrass, grassUv).rgb;
          vec3 stoneCol = texture2D(uStones, stoneUv).rgb;

          // Kontrast leicht beruhigen & in warmen Aquarell-Kupferstich-Ton einbetten (augenfreundlich!)
          grassCol = mix(grassCol, vec3(0.49, 0.55, 0.39), 0.32);
          stoneCol = mix(stoneCol, vec3(0.64, 0.59, 0.48), 0.26);

          // Zweistufiger Bahndamm: äußere Kieswege (-1.62..1.62) & dunkleres Schotterbett (-0.58..0.58)
          float absLane = abs(lane);
          float pathMask = 1.0 - smoothstep(1.36, 1.78, absLane);
          float ballastMask = 1.0 - smoothstep(0.46, 0.68, absLane);

          // Äußere Wege etwas heller/sandiger, Mittel-Schotter etwas dunkler & plastischer
          vec3 outerPathCol = mix(stoneCol, vec3(0.75, 0.69, 0.55), 0.38);
          vec3 centerBallastCol = stoneCol * vec3(0.84, 0.80, 0.74);

          vec3 col = mix(grassCol, outerPathCol, pathMask);
          col = mix(col, centerBallastCol, ballastMask);

          // Leichte Böschungs-Schattierung an den Schotterbett-Kanten
          float edgeShadow = smoothstep(0.42, 0.56, absLane) * (1.0 - smoothstep(0.56, 0.72, absLane));
          col *= (1.0 - edgeShadow * 0.14);

          // Atmosphärischer Tiefen-Dunst zum Horizont hin (verhindert jegliches Fern-Flimmern)
          float fog = 1.0 - smoothstep(0.0, 0.26, yNorm);
          vec3 fogCol = vec3(0.61, 0.64, 0.48);
          col = mix(col, fogCol, fog * 0.72);

          gl_FragColor = vec4(col, 1.0);
        }
      `;

      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          gl.deleteShader(sh);
          return null;
        }
        return sh;
      };

      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

      this.program = prog;
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      this.u = {
        grass: gl.getUniformLocation(prog, "uGrass"),
        stones: gl.getUniformLocation(prog, "uStones"),
        scroll: gl.getUniformLocation(prog, "uScroll"),
        width: gl.getUniformLocation(prog, "uWidth"),
        baseSpread: gl.getUniformLocation(prog, "uBaseSpread"),
        groundH: gl.getUniformLocation(prog, "uGroundH"),
        bottomSpan: gl.getUniformLocation(prog, "uBottomSpan")
      };

      this.anisoExt =
        gl.getExtension("EXT_texture_filter_anisotropic") ||
        gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
      this.ready = true;
    }

    _uploadTexture(key, img) {
      if (!this.ready || !img) return;
      const gl = this.gl;
      try {
        // Auf 512x512 (Zweierpotenz) skalieren für Hardware-Mipmapping + Repeat in WebGL1 & WebGL2
        const pot = document.createElement("canvas");
        pot.width = 512;
        pot.height = 512;
        pot.getContext("2d").drawImage(img, 0, 0, 512, 512);

        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pot);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);

        if (this.anisoExt) {
          const maxA = gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
          gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA || 4));
        }
        this.textures[key] = tex;
      } catch {
        // Über file:// blockieren Browser gl.texImage2D (SecurityError) → sauber auf 2D-Fallback wechseln
        this.ready = false;
      }
    }

    render(g, horizonY) {
      if (!this.ready) return false;
      if (!this.textures.grass && g.images.grass) this._uploadTexture("grass", g.images.grass);
      if (!this.textures.stones && g.images.stones) this._uploadTexture("stones", g.images.stones);
      if (!this.ready || !this.textures.grass || !this.textures.stones) return false;

      try {
        const gl = this.gl;
        const groundH = Math.max(100, Math.ceil(g.h - horizonY + 18));
        const targetW = Math.round(g.w * Math.min(g.dpr, 1.5));
        const targetH = Math.round(groundH * Math.min(g.dpr, 1.5));
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
          this.canvas.width = targetW;
          this.canvas.height = targetH;
        }

        gl.viewport(0, 0, targetW, targetH);
        gl.useProgram(this.program);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.textures.grass);
        gl.uniform1i(this.u.grass, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.textures.stones);
        gl.uniform1i(this.u.stones, 1);

        const baseSpread = g.w < 520 ? g.w * 0.24 : Math.min(g.w * 0.31, 250);
        const bottomSpan = Math.max(80, g.h * 0.96 - horizonY);

        gl.uniform1f(this.u.scroll, g.trackScroll);
        gl.uniform1f(this.u.width, g.w);
        gl.uniform1f(this.u.baseSpread, baseSpread);
        gl.uniform1f(this.u.groundH, groundH);
        gl.uniform1f(this.u.bottomSpan, bottomSpan);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return true;
      } catch {
        this.ready = false;
        return false;
      }
    }
  }

  class EisebahneRenderer {
    constructor(game) {
      this.game = game;
      this.paperPattern = this._createPaperGrainPattern();
      this.glGround = new WebGLGroundPlane();
    }

    _createPaperGrainPattern() {
      try {
        const c = document.createElement("canvas");
        c.width = 96;
        c.height = 96;
        const pctx = c.getContext("2d");
        for (let i = 0; i < 420; i++) {
          const x = Math.random() * 96;
          const y = Math.random() * 96;
          const dark = Math.random() < 0.55;
          pctx.fillStyle = dark ? "rgba(36, 28, 21, 0.035)" : "rgba(248, 240, 216, 0.04)";
          pctx.fillRect(x, y, 1.5, 1.5);
        }
        return this.game.ctx.createPattern(c, "repeat");
      } catch {
        return null;
      }
    }

    _hash(n) {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    }

    render(ctx) {
      const g = this.game;
      const { PLAYER_Z, WAGON_Z } = window.EisebahneConfig;

      ctx.save();
      if (g.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
      }

      this._drawBackgroundLayers(ctx);
      this._drawGroundAndTracks(ctx);

      const renderables = [
        ...g.props.map((p) => ({ kind: "prop", z: p.z, data: p })),
        ...g.entities.map((e) => ({ kind: "entity", z: e.z, data: e }))
      ].sort((a, b) => a.z - b.z);

      // Alles hinter dem Waggon (z < WAGON_Z) vor Tunnel/Waggon rendern (außer Sturzflug-Raben, die ÜBER den Tunnel fliegen!)
      for (const r of renderables) {
        if (r.z < WAGON_Z && !(r.kind === "entity" && r.data.kind === "raven")) {
          if (r.kind === "prop") this._drawProp(ctx, r.data);
          else this._drawEntity(ctx, r.data);
        }
      }

      // Steinbogen / Tunnelportal & Waggon
      this._drawTunnelArch(ctx);
      this._drawWagon(ctx);

      // Durchhängende Kupferstich-Telegrafenleitungen zwischen den Masten links am Bahndamm
      this._drawTelegraphWires(ctx);

      // Props & Entities zwischen Waggon und Ziege (inkl. heranfliegende Raben im Sturzflug)
      for (const r of renderables) {
        const isDivingRaven = r.kind === "entity" && r.data.kind === "raven" && r.z < PLAYER_Z;
        if ((r.z >= WAGON_Z && r.z < PLAYER_Z) || isDivingRaven) {
          if (r.kind === "prop") this._drawProp(ctx, r.data);
          else this._drawEntity(ctx, r.data);
        }
      }

      this._drawRope(ctx);
      this._drawGoat(ctx);

      // Props & Entities vor der Ziege
      for (const r of renderables) {
        if (r.z >= PLAYER_Z) {
          if (r.kind === "prop") this._drawProp(ctx, r.data);
          else this._drawEntity(ctx, r.data);
        }
      }

      this._drawParticles(ctx);
      if (g.mode === "finale" || g.mode === "ended") {
        this._drawFinaleHead(ctx);
      }
      this._drawPopups(ctx);
      ctx.restore();
    }

    _drawBackgroundLayers(ctx) {
      const g = this.game;
      const horizonY = g._horizonY();
      const parallax = -g.goat.laneX;

      if (g.images.sky) {
        const img = g.images.sky;
        const scale = Math.max(g.w / img.width, (horizonY + 26) / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = (g.w - dw) * 0.5 + parallax * 8;
        const dy = horizonY + 8 - dh;
        ctx.drawImage(img, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = "#b7b9a7";
        ctx.fillRect(0, 0, g.w, horizonY + 6);
      }

      if (g.images.hillsFar) {
        const img = g.images.hillsFar;
        const dw = Math.max(g.w * 1.12, 820);
        const dh = (img.height / img.width) * dw;
        const dx = (g.w - dw) * 0.5 + parallax * 16;
        const dy = horizonY + dh * 0.08 - dh;
        ctx.drawImage(img, dx, dy, dw, dh);
      }

      if (g.images.hillsMid) {
        const img = g.images.hillsMid;
        const dw = Math.max(g.w * 1.18, 900);
        const dh = (img.height / img.width) * dw;
        const dx = (g.w - dw) * 0.5 + parallax * 28;
        const dy = horizonY + dh * 0.16 - dh;
        ctx.drawImage(img, dx, dy, dw, dh);
      }

      // Ulmer Münster VOR den fernen/mittleren Hügeln, aber HINTER dem Horizont-Gras-Saum zeichnen →
      // so ist die gesamte Kathedrale inkl. Kirchenschiff & Turm klar sichtbar!
      this._drawUlmLandmark(ctx, horizonY, parallax);

      // Ruhige Raben gleiten & flattern regelmäßig am Himmel über der Alb
      this._drawSkyRavens(ctx, horizonY, parallax);
    }

    _drawSkyRavens(ctx, horizonY, parallax) {
      const g = this.game;
      if (!g.skyRavens || !g.skyRavens.length) return;

      // Von fern nach nah sortieren für saubere Tiefenstaffelung
      const sorted = [...g.skyRavens].sort((a, b) => a.depth - b.depth);
      for (const r of sorted) {
        const frameIdx = r.state === "glide" ? r.glideFrame : Math.floor(r.flapPhase) % 4;
        const img = g.images[`ravenSide${frameIdx}`] || g.images.ravenSide0 || g.images.raven0;
        if (!img) continue;

        const baseW = Math.min(g.w * 0.062, 54);
        const scale = 0.34 + r.depth * 0.66;
        const dw = baseW * scale;
        const dh = (img.height / img.width) * dw;
        const x = r.xNorm * g.w + parallax * (6 + r.depth * 18);
        const y = horizonY * r.yNorm + r.yOffset * scale;

        ctx.save();
        // Atmosphärische Tiefe: ferne Raben weicher & blasser im Himmelsdunst, nahe Raben knackig dunkel
        ctx.globalAlpha = 0.52 + r.depth * 0.46;
        ctx.translate(x, y);
        if (r.dir < 0) ctx.scale(-1, 1);
        ctx.rotate(r.pitch);
        ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
      }
    }

    _drawUlmLandmark(ctx, horizonY, parallax) {
      const g = this.game;
      const img = g.images.ulmChurch;
      if (!img || g.mode === "title") return;

      const { RUN_DISTANCE } = window.EisebahneConfig;
      const progress = g.lapDistance / RUN_DISTANCE;
      // Blendet kurz vor/bei Ulm (0.24) sanft ein und verschwindet bei Biberach (0.49) wieder
      const fadeIn = Math.max(0, Math.min(1, (progress - 0.21) / 0.04));
      const fadeOut = Math.max(0, Math.min(1, (0.50 - progress) / 0.04));
      const fade = Math.min(fadeIn, fadeOut);
      if (fade <= 0.005) return;

      const isCompact = g.w < 760;
      const ease = 1 - Math.pow(1 - fade, 3);
      const dh = isCompact
        ? Math.max(155, Math.min(horizonY * 0.88, 225))
        : Math.max(195, Math.min(horizonY * 0.96, 290));
      const dw = (img.width / img.height) * dh;
      // Auf kleinen Bildschirmen/Hochkant spiegeln & mittiger setzen, damit Turm & Schiff voll im Bild bleiben
      const anchorX = isCompact ? g.w * 0.7 : g.w * 0.78;
      const cx = anchorX + parallax * (isCompact ? 12 : 28);
      const riseOffset = (1 - ease) * 26;
      const dy = horizonY - dh * (isCompact ? 0.95 : 0.96) + riseOffset;

      ctx.save();
      ctx.globalAlpha = ease * 0.96;
      ctx.translate(cx, dy);
      if (isCompact) ctx.scale(-1, 1);
      ctx.drawImage(img, -dw * 0.5, 0, dw, dh);
      ctx.restore();
    }

    _drawGroundAndTracks(ctx) {
      const g = this.game;
      const { NUM_TIES, TIE_Z_START, TIE_Z_SPAN } = window.EisebahneConfig;
      const horizonY = g._horizonY();
      const baseTie = Math.floor(g.trackScroll);
      const frac = g.trackScroll - baseTie;
      const numTies = NUM_TIES;
      const parallax = -g.goat.laneX;
      const ridgeY = (x) =>
        horizonY - 6 +
        Math.sin((x - parallax * 28) * 0.011) * 5.5 +
        Math.cos((x - parallax * 28) * 0.029) * 2.8;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-10, g.h + 10);
      for (let x = -10; x <= g.w + 20; x += 18) {
        ctx.lineTo(x, ridgeY(x));
      }
      ctx.lineTo(g.w + 20, g.h + 10);
      ctx.closePath();
      ctx.clip();

      // 1. Echte 3D-Perspektiv-Bodenebene (WebGL über http://, bzw. 2D-Perspektiv-Streifen über file://)
      if (this.glGround && this.glGround.render(g, horizonY)) {
        const groundH = Math.max(100, Math.ceil(g.h - horizonY + 18));
        ctx.drawImage(this.glGround.canvas, 0, horizonY - 14, g.w, groundH);
      } else {
        this._draw2DPerspectiveGroundFallback(ctx, horizonY);
      }

      // 2. Große, plastische Aquarell-Steine & Gras-/Wiesenpolster 1:1 synchron zu den Schwellen
      this._drawPerspectiveGroundDetails(ctx, baseTie, frac, numTies);

      // 5. Holzschwellen (sleeper.webp) in exakter Perspektive
      const sleeperImg = g.images.sleeper;
      for (let i = 0; i < numTies; i++) {
        const z = TIE_Z_START + ((i + frac) / numTies) * TIE_Z_SPAN;
        const pL = g._project(-0.5, z);
        const pR = g._project(0.5, z);
        const tw = pR.x - pL.x;
        const th = sleeperImg
          ? Math.max(4, (sleeperImg.height / sleeperImg.width) * tw * 0.68)
          : Math.max(2, pL.scale * 9.5);
        if (sleeperImg) {
          ctx.drawImage(sleeperImg, pL.x, pL.y - th * 0.5, tw, th);
        } else {
          ctx.fillStyle = "#5f452b";
          ctx.strokeStyle = "#241c15";
          ctx.lineWidth = Math.max(1, pL.scale * 1.5);
          ctx.fillRect(pL.x, pL.y - th * 0.5, tw, th);
          ctx.strokeRect(pL.x, pL.y - th * 0.5, tw, th);
        }
      }

      // 6. Geschmiedete Metall-Schienen im Kupferstich-Stil
      const drawRail = (offset) => {
        const f = g._project(offset, 0.04);
        const n = g._project(offset, 1.18);

        ctx.strokeStyle = "rgba(24, 18, 12, 0.45)";
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(f.x + 1, f.y + 1);
        ctx.lineTo(n.x + 2, n.y + 2);
        ctx.stroke();

        ctx.strokeStyle = "#241c15";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();

        ctx.strokeStyle = "#8a8f89";
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();

        ctx.strokeStyle = "#d9d8c9";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(f.x - 0.6, f.y);
        ctx.lineTo(n.x - 1, n.y);
        ctx.stroke();
      };
      drawRail(-0.34);
      drawRail(0.34);

      // 7. Hauchzarte statische Pergament-Körnung (kein Flimmern, echter Druck-Look)
      if (this.paperPattern) {
        ctx.fillStyle = this.paperPattern;
        ctx.fillRect(0, horizonY - 10, g.w, g.h - horizonY + 20);
      }

      // 8. Weiche Horizont-Verblendung
      const blendH = g.h * 0.13;
      const horizonBlend = ctx.createLinearGradient(0, horizonY - 18, 0, horizonY + blendH);
      horizonBlend.addColorStop(0, "rgba(154, 162, 122, 0.84)");
      horizonBlend.addColorStop(0.36, "rgba(164, 168, 130, 0.36)");
      horizonBlend.addColorStop(1, "rgba(164, 168, 130, 0)");
      ctx.fillStyle = horizonBlend;
      ctx.fillRect(0, horizonY - 18, g.w, blendH + 18);

      ctx.restore();

      this._drawHorizonGrass(ctx, ridgeY, parallax);
    }

    _draw2DPerspectiveGroundFallback(ctx, horizonY) {
      const g = this.game;
      const { NUM_TIES, TIE_Z_SPAN } = window.EisebahneConfig;
      const grassImg = g.images.grass;
      const stonesImg = g.images.stones;
      const bottomSpan = Math.max(80, g.h * 0.96 - horizonY);

      // Basis-Hintergrund
      const meadowGrad = ctx.createLinearGradient(0, horizonY - 8, 0, g.h);
      meadowGrad.addColorStop(0, "#9ba680");
      meadowGrad.addColorStop(1, "#6c7c54");
      ctx.fillStyle = meadowGrad;
      ctx.fillRect(0, horizonY - 14, g.w, g.h - horizonY + 24);

      if (!grassImg || !stonesImg) return;

      // 2D-Perspektiv-Streifen (100% file://-kompatibel, 1:1 synchron zu trackScroll!)
      const strips = 36;
      const totalH = g.h - horizonY + 8;
      for (let i = 0; i < strips; i++) {
        const y0 = horizonY + (i / strips) * totalH;
        const y1 = horizonY + ((i + 1) / strips) * totalH + 0.8;
        const yMid = (y0 + y1) * 0.5;
        const yNorm = Math.max(0.004, (yMid - horizonY) / bottomSpan);
        const z = Math.sqrt(yNorm);
        const worldV = z * (NUM_TIES / TIE_Z_SPAN) - g.trackScroll;

        const gSrcY = (((worldV * 0.34) % 1) + 1) % 1 * (grassImg.height - 4);
        const sSrcY = (((worldV * 0.42) % 1) + 1) % 1 * (stonesImg.height - 4);
        const stripH = y1 - y0;
        const tileW = Math.max(120, 420 * (0.16 + yNorm * 1.02));

        // Wiesen-Streifen perspektivisch skaliert
        ctx.save();
        ctx.globalAlpha = Math.min(0.68, 0.2 + yNorm * 0.52);
        const startX = (g.w * 0.5) % tileW - tileW;
        for (let x = startX; x < g.w + tileW; x += tileW) {
          ctx.drawImage(grassImg, 0, gSrcY, grassImg.width, 4, x, y0, tileW + 1, stripH);
        }
        ctx.restore();

        // Bahndamm-Streifen (äußere Kieswege & mittleres Schotterbett)
        const pOuterL = g._project(-1.62, z).x;
        const pOuterR = g._project(1.62, z).x;
        const pInnerL = g._project(-0.58, z).x;
        const pInnerR = g._project(0.58, z).x;

        ctx.save();
        ctx.globalAlpha = Math.min(0.84, 0.3 + yNorm * 0.58);
        ctx.drawImage(stonesImg, 0, sSrcY, stonesImg.width, 4, pOuterL, y0, pOuterR - pOuterL, stripH);
        ctx.fillStyle = "rgba(190, 176, 140, 0.34)";
        ctx.fillRect(pOuterL, y0, pOuterR - pOuterL, stripH);
        ctx.fillStyle = "rgba(86, 76, 60, 0.28)";
        ctx.fillRect(pInnerL, y0, pInnerR - pInnerL, stripH);
        ctx.restore();
      }
    }

    _drawPerspectiveGroundDetails(ctx, baseTie, frac, numTies) {
      const g = this.game;
      const { TIE_Z_START, TIE_Z_SPAN } = window.EisebahneConfig;
      const gravelImg = g.images.gravelPatch;
      const meadowImg = g.images.meadowPatch;
      const tuftImg = g.images.grassTuft;
      const moundImg = g.images.meadowMound;

      for (let i = 0; i < numTies; i++) {
        const rowId = baseTie - i;
        const z = TIE_Z_START + ((i + frac) / numTies) * TIE_Z_SPAN;
        const fade = Math.max(0, Math.min(1, (z - 0.12) / 0.24));
        if (fade <= 0.02) continue;

        // A) Dezente, organische Schotter-Akzente (nur vereinzelt über dem 3D-Schotterbett)
        if (gravelImg && (rowId % 3 === 0)) {
          const seed = rowId * 29 + 7;
          const side = this._hash(seed) < 0.5 ? -1 : 1;
          const lane = side * (0.72 + this._hash(seed + 1) * 0.72);
          const pos = g._project(lane, z + (this._hash(seed + 2) - 0.5) * 0.04);
          const dw = (105 + this._hash(seed + 3) * 45) * pos.scale;
          const dh = (gravelImg.height / gravelImg.width) * dw * 0.55;

          ctx.save();
          ctx.globalAlpha = fade * 0.48;
          ctx.translate(pos.x, pos.y);
          if (this._hash(seed + 4) > 0.5) ctx.scale(-1, 1);
          ctx.drawImage(gravelImg, -dw * 0.5, -dh * 0.52, dw, dh);
          ctx.restore();
        }

        // B) Einzelne natürliche Grasbüschel & Wiesenpolster entlang der Wegränder & Wiese
        for (const side of [-1, 1]) {
          const sSeed = rowId * 31 + (side > 0 ? 11 : 3);
          const roll = this._hash(sSeed);

          // Wegesrand-Grasbüschel
          if (roll < 0.45 && tuftImg) {
            const edgeLane = side * (1.62 + this._hash(sSeed + 1) * 0.45);
            const edgePos = g._project(edgeLane, z + (this._hash(sSeed + 2) - 0.5) * 0.035);
            const dw = (92 + this._hash(sSeed + 3) * 42) * edgePos.scale;
            const dh = (tuftImg.height / tuftImg.width) * dw;
            ctx.save();
            ctx.globalAlpha = fade * 0.78;
            ctx.translate(edgePos.x, edgePos.y);
            if (this._hash(sSeed + 4) > 0.5) ctx.scale(-1, 1);
            ctx.drawImage(tuftImg, -dw * 0.5, -dh * 0.75, dw, dh);
            ctx.restore();
          }

          // Vereinzelt ein üppiges Wiesenpolster weiter draußen
          if (this._hash(sSeed + 5) < 0.32) {
            const meadowLane = side * (2.35 + this._hash(sSeed + 6) * 2.1);
            const mPos = g._project(meadowLane, z + (this._hash(sSeed + 7) - 0.5) * 0.045);
            const pick = this._hash(sSeed + 8);
            const img = pick < 0.55 && meadowImg ? meadowImg : moundImg || tuftImg;
            if (img) {
              const baseW = img === meadowImg ? 185 : 145;
              const dw = baseW * (0.85 + this._hash(sSeed + 9) * 0.35) * mPos.scale;
              const dh = (img.height / img.width) * dw;
              ctx.save();
              ctx.globalAlpha = fade * 0.72;
              ctx.translate(mPos.x, mPos.y);
              if (this._hash(sSeed + 10) > 0.5) ctx.scale(-1, 1);
              ctx.drawImage(img, -dw * 0.5, -dh * 0.72, dw, dh);
              ctx.restore();
            }
          }
        }
      }
    }

    _drawHorizonGrass(ctx, ridgeY, parallax) {
      const g = this.game;
      const horizonY = g._horizonY();
      const phaseShift = parallax * 28;
      const trackHalfGap = Math.max(46, Math.min(92, g.w * 0.075));
      const cx = g.w * 0.5;
      ctx.save();

      const hGrass = g.images.horizonGrass;
      if (hGrass) {
        const dh = 40;
        const tileW = (hGrass.width / hGrass.height) * dh;
        const startX = -tileW + ((phaseShift % tileW) + tileW) % tileW;
        const dy = horizonY - dh * 0.56;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, Math.max(0, cx - trackHalfGap * 0.85), g.h);
        ctx.rect(cx + trackHalfGap * 0.85, 0, g.w, g.h);
        ctx.clip();

        let idx = 0;
        for (let x = startX - tileW; x < g.w + tileW; x += tileW - 4) {
          ctx.save();
          if (idx % 2 === 1) {
            ctx.translate(x + tileW, dy);
            ctx.scale(-1, 1);
            ctx.drawImage(hGrass, 0, 0, tileW, dh);
          } else {
            ctx.drawImage(hGrass, x, dy, tileW, dh);
          }
          ctx.restore();
          idx++;
        }
        ctx.restore();
      }

      const mound = g.images.meadowMound;
      if (mound) {
        const spots = [
          { x: 0.08, s: 1.0, flip: false },
          { x: 0.25, s: 0.85, flip: true },
          { x: 0.75, s: 0.85, flip: false },
          { x: 0.92, s: 1.05, flip: true }
        ];
        for (const sp of spots) {
          const sx = sp.x * g.w + phaseShift * 1.05;
          const sy = ridgeY(sx);
          const dh = 22 * sp.s;
          const dw = (mound.width / mound.height) * dh;
          ctx.save();
          ctx.translate(sx, sy + 6);
          if (sp.flip) ctx.scale(-1, 1);
          ctx.drawImage(mound, -dw * 0.5, -dh * 0.65, dw, dh);
          ctx.restore();
        }
      }

      const tuft = g.images.grassTuft;
      if (tuft) {
        const tSpots = [
          { x: 0.05, s: 0.95, flip: false },
          { x: 0.19, s: 0.75, flip: true },
          { x: 0.34, s: 0.62, flip: false },
          { x: 0.66, s: 0.62, flip: true },
          { x: 0.81, s: 0.78, flip: false },
          { x: 0.95, s: 0.95, flip: true }
        ];
        for (const ts of tSpots) {
          const sx = ts.x * g.w + phaseShift * 1.08;
          const sy = ridgeY(sx);
          const dh = 28 * ts.s;
          const dw = (tuft.width / tuft.height) * dh;
          ctx.save();
          ctx.translate(sx, sy + 6);
          if (ts.flip) ctx.scale(-1, 1);
          ctx.drawImage(tuft, -dw * 0.5, -dh * 0.78, dw, dh);
          ctx.restore();
        }
      }

      ctx.restore();
    }

    _drawTelegraphWires(ctx) {
      const g = this.game;
      const poles = g.props
        .filter((pr) => pr.kind === "pole" && pr.z >= 0.26 && pr.z <= 1.24)
        .sort((a, b) => a.z - b.z);
      if (poles.length < 2) return;

      const poleTopPts = poles.map((pr) => {
        const laneOff = pr.laneOff !== undefined ? pr.laneOff : pr.side * 2.62;
        const p = g._project(laneOff, pr.z);
        const dh = 405 * (pr.scaleMult || 1) * p.scale;
        const fade = Math.max(0, Math.min(1, (pr.z - 0.25) / 0.11));
        return {
          x: p.x,
          y: p.y - dh * 0.855,
          halfBar: dh * 0.088,
          scale: p.scale,
          fade
        };
      });

      ctx.save();
      for (let i = 0; i < poleTopPts.length - 1; i++) {
        const a = poleTopPts[i];
        const b = poleTopPts[i + 1];
        const alpha = Math.min(a.fade, b.fade) * 0.44;
        if (alpha <= 0.02) continue;

        ctx.strokeStyle = `rgba(38, 30, 22, ${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(0.85, ((a.scale + b.scale) * 0.5) * 1.45);
        const sag = 15 * ((a.scale + b.scale) * 0.5);

        for (const side of [-1, 1]) {
          const x1 = a.x + side * a.halfBar;
          const x2 = b.x + side * b.halfBar;
          const mx = (x1 + x2) * 0.5;
          const my = (a.y + b.y) * 0.5 + sag;
          ctx.beginPath();
          ctx.moveTo(x1, a.y);
          ctx.quadraticCurveTo(mx, my, x2, b.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawProp(ctx, prop) {
      const g = this.game;
      if (prop.kind === "station_shed" && g.w < 760) return;
      const img = g.images[prop.kind];
      if (!img) return;
      const laneOff =
        prop.laneOff !== undefined
          ? prop.laneOff
          : prop.kind === "station_shed" ? prop.side * 3.55 :
            prop.kind === "berries" || prop.kind === "bushFlowers" || prop.kind === "meadowMound" ? prop.side * 2.85 :
            prop.kind === "grassTuft" ? prop.side * 2.55 :
            prop.side * 3.5;
      const p = g._project(laneOff, prop.z);
      const baseH =
        prop.kind === "pole" ? 405 :
        prop.kind === "treeOak" ? 455 :
        prop.kind === "pine" ? 450 :
        prop.kind === "treeBirch" ? 425 :
        prop.kind === "treeApple" ? 385 :
        prop.kind === "station_shed" ? 460 :
        prop.kind === "bushFlowers" ? 168 :
        prop.kind === "meadowMound" ? 96 :
        prop.kind === "grassTuft" ? 128 :
        155;
      const dh = baseH * (prop.scaleMult || 1) * p.scale;
      const dw = (img.width / img.height) * dh;
      const fadeIn = Math.max(0, Math.min(1, (prop.z - 0.25) / 0.11));
      if (fadeIn <= 0.01) return;

      const isTree =
        prop.kind === "pine" ||
        prop.kind === "treeOak" ||
        prop.kind === "treeApple" ||
        prop.kind === "treeBirch";
      const isBush = prop.kind === "berries" || prop.kind === "bushFlowers";

      ctx.save();
      ctx.globalAlpha = fadeIn;

      // Sanfter Bodenschatten verankert Bäume, Sträucher und Masten fest in der Wiese
      if (isTree || isBush || prop.kind === "pole") {
        const rx = isTree ? dw * 0.24 : isBush ? dw * 0.34 : dw * 0.22;
        const ry = Math.max(3, (isTree ? 13 : isBush ? 9 : 7) * p.scale);
        ctx.fillStyle = "rgba(26, 20, 13, 0.23)";
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 4 * p.scale, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.translate(p.x, p.y + 10 * p.scale);

      // Dezentes Windwiegen für Bäume und Sträucher (um die Basis am Boden gedreht)
      if (isTree || isBush) {
        const swayAmp = isTree ? 0.014 : 0.022;
        const sway = Math.sin(g.worldTime * 1.55 + (prop.swayPhase || 0)) * swayAmp;
        ctx.rotate(sway);
      }

      const flipX =
        prop.kind === "station_shed"
          ? (prop.side > 0 ? -1 : 1)
          : (prop.flip || 1);
      if (flipX < 0) ctx.scale(-1, 1);

      ctx.drawImage(img, -dw * 0.5, -dh, dw, dh);
      ctx.restore();
    }

    _drawTunnelArch(ctx) {
      const g = this.game;
      const p = g._project(0, 0.20);
      const wh = g._wagonDrawHeight();
      const archW = wh * 1.88;
      const archH = wh * 1.12;
      const img = g.images.tunnelArch;

      ctx.save();
      ctx.translate(p.x, p.y + 8);

      if (img) {
        const dw = (img.width / img.height) * archH;
        // Dunkles Tunnel-Innere exakt bündig mit der Unterkante der Öffnung in tunnel_arch.webp (0.903 * height)
        const openingBottomY = -archH * 0.097 + 10;
        ctx.fillStyle = "rgba(24, 18, 12, 0.94)";
        ctx.beginPath();
        ctx.ellipse(0, -archH * 0.22, dw * 0.23, archH * 0.35, 0, Math.PI, 0);
        ctx.lineTo(dw * 0.23, openingBottomY);
        ctx.lineTo(-dw * 0.23, openingBottomY);
        ctx.closePath();
        ctx.fill();

        ctx.drawImage(img, -dw * 0.5, -archH + 10, dw, archH);
        ctx.restore();
        return;
      }

      const wallW = archW * 0.58;
      ctx.fillStyle = "#b7aa8e";
      ctx.strokeStyle = "#241c15";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-wallW, 6);
      ctx.lineTo(-wallW, -archH * 0.68);
      ctx.quadraticCurveTo(0, -archH * 1.02, wallW, -archH * 0.68);
      ctx.lineTo(wallW, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    _drawWagon(ctx) {
      const g = this.game;
      const { WAGON_Z } = window.EisebahneConfig;
      const p = g._project(0, WAGON_Z);
      const bob = Math.sin(g.worldTime * 16) * 1.8;
      const dh = g._wagonDrawHeight();

      ctx.save();
      ctx.translate(p.x, p.y + bob);

      ctx.fillStyle = "rgba(36,28,21,0.28)";
      ctx.beginPath();
      ctx.ellipse(0, 2, dh * 0.42, dh * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();

      const img = g.images.wagon;
      if (img) {
        const dw = (img.width / img.height) * dh;
        ctx.drawImage(img, -dw * 0.5, -dh + 6, dw, dh);

        const gm = g.grandma;
        const gmImg = gm && gm.thrown && g.images.grandma2 ? g.images.grandma2 : g.images.grandma;
        if (gm && gm.active && gmImg && g.mode !== "finale" && g.mode !== "ended") {
          const winY = -dh * 0.728 + 6;
          const winH = dh * 0.196;
          const sillY = winY + winH;

          // Nur an der unteren Fensterkante clippen, damit Kopf & erhobenes Nudelholz frei herausragen!
          ctx.save();
          ctx.beginPath();
          ctx.rect(-dw * 0.65, -dh * 1.8, dw * 1.3, sillY + dh * 1.8);
          ctx.clip();

          const t = gm.timer;
          const inU = Math.min(1, t / 0.28);
          // Federndes easeOutBack beim Hochschnellen
          const c1 = 1.70158;
          const c3 = c1 + 1;
          const popIn = 1 + c3 * Math.pow(inU - 1, 3) + c1 * Math.pow(inU - 1, 2);
          const outU = Math.min(1, Math.max(0, (gm.dur - t) / 0.34));
          const pop = t < 0.35 ? popIn : 1 - Math.pow(1 - outU, 3);

          // 3-Phasen-Animation: Schimpfen (Zittern) -> Ausholen & Wurf-Schwung -> Hinterherschimpfen
          let rot = Math.sin(t * 26) * 0.085;
          let lungeScale = 1.0;
          if (t >= 0.62 && t < 0.85) {
            // Ausholen nach hinten/rechts
            const w = (t - 0.62) / 0.23;
            rot = w * 0.24;
            lungeScale = 1.0 + w * 0.06;
          } else if (t >= 0.85 && t < 1.1) {
            // Ruckartiger Abwurf-Schwung nach vorne
            const w = (t - 0.85) / 0.25;
            rot = 0.24 - Math.sin(w * Math.PI) * 0.46;
            lungeScale = 1.06 + Math.sin(w * Math.PI) * 0.1;
          }

          const gmh = winH * 2.25;
          const gmw = (gmImg.width / gmImg.height) * gmh;
          const hop = Math.abs(Math.sin(t * 15)) * 2.8;
          const baseY = sillY + (1 - pop) * (gmh * 0.92) - hop;

          ctx.translate(0, baseY - gmh * 0.42);
          ctx.rotate(rot);
          ctx.scale(lungeScale, lungeScale);
          ctx.drawImage(gmImg, -gmw * 0.5, -gmh * 0.5, gmw, gmh);
          ctx.restore();
        } else {
          const f = g.farmer;
          const fImg = g.images.farmer;
          if (f && f.active && fImg && g.mode !== "finale" && g.mode !== "ended") {
            const slideIn = Math.min(1, f.timer / 0.32);
            const slideOut = Math.min(1, Math.max(0, (f.dur - f.timer) / 0.32));
            const pop = Math.min(slideIn, slideOut);
            const eased = 1 - Math.pow(1 - pop, 3);

            const winX = -dw * 0.088;
            const winY = -dh * 0.728 + 6;
            const winW = dw * 0.176;
            const winH = dh * 0.196;

            ctx.save();
            ctx.beginPath();
            ctx.rect(winX, winY, winW, winH);
            ctx.clip();

            const fh = winH * 1.18;
            const fw = (fImg.width / fImg.height) * fh;
            const sway = Math.sin(f.timer * 7.5) * 0.12;
            const hop = Math.abs(Math.sin(f.timer * 7.5)) * 2.2;
            const baseY = winY + winH + (1 - eased) * (fh * 0.85) - hop;

            ctx.translate(0, baseY - fh * 0.34);
            ctx.rotate(sway);
            ctx.drawImage(fImg, -fw * 0.5, -fh * 0.5, fw, fh);
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    _getFinaleHeadPose() {
      const g = this.game;
      const { PLAYER_Z, WAGON_Z } = window.EisebahneConfig;
      const f = g.finale;
      const gp = g._project(g.goat.laneX, PLAYER_Z);
      const wp = g._project(0, WAGON_Z);
      const gh = g._goatDrawHeight();
      const wh = g._wagonDrawHeight();

      const u = Math.max(0, Math.min(1, (f.t - 0.12) / 0.7));
      const startY = gp.y - gh * 0.84;
      const endY = wp.y - wh * 0.58;
      const hx = gp.x + (wp.x - gp.x) * u;
      const hy = startY + (endY - startY) * u - Math.sin(u * Math.PI) * (g.h * 0.24);
      const hs = 1.0 - u * 0.42;
      return { hx, hy, hs, u, wp, gh, wh, endY };
    }

    _drawRope(ctx) {
      const g = this.game;
      const { PLAYER_Z, WAGON_Z } = window.EisebahneConfig;
      const wp = g._project(0, WAGON_Z);
      const wh = g._wagonDrawHeight();
      const wagonHookX = wp.x;
      const wagonHookY = wp.y - wh * 0.14;

      let goatCollarX;
      let goatCollarY;
      let midX;
      let midY;

      if (g.mode === "finale" || g.mode === "ended") {
        // Das Seil reißt NICHT ab – es bleibt am abgerissenen Ziegenkopf befestigt!
        const hp = this._getFinaleHeadPose();
        goatCollarX = hp.hx;
        goatCollarY = hp.hy + 12 * hp.hs;
        midX = (wagonHookX + goatCollarX) * 0.5 + Math.sin(g.worldTime * 7) * 6;
        midY = Math.max(wagonHookY, goatCollarY) + 18 + Math.sin(g.worldTime * 5) * 3;
      } else {
        const gp = g._project(g.goat.laneX, PLAYER_Z);
        const gh = g._goatDrawHeight();
        const m = g._goatMotion();

        // Verankerung sauber am roten Halsband unterhalb der Hörner (folgt auch Sprung & tiefem Slide!)
        const localCollarY = -gh * (m.collarFactor || 0.675) * m.scaleY;
        goatCollarX = gp.x + Math.sin(m.rot) * (-localCollarY);
        goatCollarY = gp.y - m.totalY + localCollarY * Math.cos(m.rot);

        midX = (wagonHookX + goatCollarX) * 0.5 + m.alt * 7;
        midY = (wagonHookY + goatCollarY) * 0.5 + (18 - m.air * 10) + Math.sin(g.worldTime * 14) * 2.5;
      }

      // Perspektivisch verjüngtes Hanfseil im feinen Kupferstich-Stil
      const segments = 16;
      const evalQuad = (t) => {
        const mt = 1 - t;
        return {
          x: mt * mt * wagonHookX + 2 * mt * t * midX + t * t * goatCollarX,
          y: mt * mt * wagonHookY + 2 * mt * t * midY + t * t * goatCollarY
        };
      };

      ctx.save();
      ctx.lineCap = "round";
      let prev = evalQuad(0);
      for (let i = 1; i <= segments; i++) {
        const t = i / segments;
        const cur = evalQuad(t);
        const wOuter = 2.4 + t * 2.0;
        const wInner = 1.2 + t * 1.1;

        // Feine Sepia-Tusche-Kontur
        ctx.strokeStyle = "rgba(36, 28, 21, 0.88)";
        ctx.lineWidth = wOuter;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(cur.x, cur.y);
        ctx.stroke();

        // Gedämpfter Hanfseil-Kern
        ctx.strokeStyle = i % 2 === 0 ? "#bfa26a" : "#9c7e47";
        ctx.lineWidth = wInner;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(cur.x, cur.y);
        ctx.stroke();

        prev = cur;
      }
      ctx.restore();
    }

    _drawGoat(ctx) {
      const g = this.game;
      const { PLAYER_Z } = window.EisebahneConfig;
      const p = g._project(g.goat.laneX, PLAYER_Z);
      const gh = g._goatDrawHeight();
      const m = g._goatMotion();

      const shadowScale = Math.max(0.38, 1.08 - m.totalY / 155);
      ctx.fillStyle = "rgba(36,28,21,0.32)";
      ctx.beginPath();
      ctx.ellipse(
        p.x,
        p.y + 4,
        gh * (0.28 + m.duckT * 0.14) * shadowScale * m.scaleX,
        gh * (0.068 + m.duckT * 0.022) * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      if (g.mode === "playing" && m.air > 0.55) {
        ctx.save();
        ctx.strokeStyle = "rgba(36,28,21,0.35)";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        const lx = p.x + m.dir * (gh * 0.24);
        ctx.beginPath();
        ctx.moveTo(lx - 10, p.y - 6);
        ctx.lineTo(lx + 10, p.y + 12);
        ctx.moveTo(p.x - m.dir * (gh * 0.24) - 8, p.y - 4);
        ctx.lineTo(p.x - m.dir * (gh * 0.24) + 6, p.y + 10);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(p.x, p.y - m.totalY);
      ctx.rotate(m.rot);
      ctx.scale(m.scaleX, m.scaleY);

      if (g.goat.invuln > 0 && Math.floor(g.worldTime * 14) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }

      const isFinale = g.mode === "finale" || g.mode === "ended";
      const img = isFinale ? g.images.goat : (g.images[m.frameKey] || g.images.goat);
      if (img) {
        const dw = (img.width / img.height) * gh;
        if (!isFinale) {
          ctx.drawImage(img, -dw * 0.5, -gh + 6, dw, gh);
        } else {
          const sy = img.height * 0.31;
          const sh = img.height - sy;
          const bodyH = gh * 0.69;
          ctx.drawImage(img, 0, sy, img.width, sh, -dw * 0.5, -bodyH + 6, dw, bodyH);
        }
      }

      if (g.goat.flash > 0) {
        ctx.fillStyle = "rgba(180, 60, 45, 0.32)";
        ctx.beginPath();
        ctx.arc(0, -gh * 0.45, gh * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _drawEntity(ctx, e) {
      const g = this.game;
      const { WAGON_Z } = window.EisebahneConfig;
      const p = g._project(e.lane, e.z);

      // Auf der Mittelspur sanft unter dem Waggon hervorrollen lassen (außer fliegendes Nudelholz & Sturzflug-Rabe)
      let fade;
      if (e.kind === "raven") {
        fade = Math.max(0, Math.min(1, (e.z - 0.04) / 0.08));
      } else if (e.type === "high_obstacle") {
        fade = Math.max(0, Math.min(1, (e.z - WAGON_Z) / 0.06));
      } else if (e.lane === 0) {
        fade = Math.max(0, Math.min(1, (e.z - (WAGON_Z - 0.02)) / 0.09));
      } else {
        fade = Math.max(0, Math.min(1, (e.z - 0.1) / 0.12));
      }
      if (fade <= 0.01) return;

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);

      if (e.type === "high_obstacle" && e.kind === "raven") {
        const { PLAYER_Z } = window.EisebahneConfig;
        const horizonY = g._horizonY();
        const flightU = Math.max(0, Math.min(1.32, (e.z - 0.05) / (PLAYER_Z - 0.05)));
        const clampedU = Math.min(1, flightU);
        const laneBlend = 1 - Math.pow(1 - clampedU, 2.15);

        // Startet exakt an der Position des abgedrehten Himmels-Raben und stürzt auf die Zielspur!
        const parallax = -g.goat.laneX;
        const startDepth = e.startDepth !== undefined ? e.startDepth : 0.65;
        const startX = (e.startXNorm !== undefined ? e.startXNorm : 0.74) * g.w + parallax * (6 + startDepth * 18);
        const startY = horizonY * (e.startYNorm !== undefined ? e.startYNorm : 0.28);
        const targetX = p.x;
        const targetY = p.y - 102 * p.scale;

        const curX = startX + (targetX - startX) * laneBlend;
        const diveCurve = Math.pow(clampedU, 1.32);
        const wingBob = Math.sin((e.flapPhase / 4) * Math.PI * 2) * (6 + clampedU * 5);
        const curY = startY + (targetY - startY) * diveCurve + wingBob - Math.max(0, flightU - 1) * 105;

        ctx.translate(-p.x, -p.y);

        // Deutlicher Bodenschatten direkt auf der Zielspur (zeigt dem Spieler klar, wo der Rabe einschlägt!)
        const shadowAlpha = 0.08 + clampedU * 0.32;
        ctx.fillStyle = `rgba(20, 14, 10, ${shadowAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          curX,
          p.y + 6 * p.scale,
          (38 + clampedU * 42) * Math.max(0.45, p.scale),
          (8 + clampedU * 8) * Math.max(0.45, p.scale),
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Kino-Übergang:
        // 1) flightU < 0.10: Seitenansicht dreht ein (ravenSide)
        // 2) flightU < 0.20: ruhige Frontalansicht fixiert die Ziege (raven0..3)
        // 3) flightU >= 0.20: frecher Sturzflug mit Zwinker-/Schreigesicht (ravenAttack0..3)
        ctx.save();
        ctx.translate(curX, curY);

        // Feine Kupferstich-Tempo-Striche beim schnellen Sturzflug
        if (clampedU > 0.22) {
          ctx.strokeStyle = `rgba(36, 28, 21, ${(0.28 * clampedU).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.2, 2.2 * p.scale);
          ctx.lineCap = "round";
          for (const ox of [-46, 0, 46]) {
            ctx.beginPath();
            ctx.moveTo(ox * p.scale, -24 * p.scale);
            ctx.lineTo(ox * p.scale * 0.72, -58 * p.scale);
            ctx.stroke();
          }
        }

        const frameIdx = Math.floor(e.flapPhase) % 4;
        const startBaseW = Math.min(g.w * 0.062, 54) * (0.34 + startDepth * 0.66);
        let img;
        let flipX = 1;
        if (clampedU < 0.10) {
          img = g.images[`ravenSide${frameIdx}`] || g.images.raven0;
          flipX = (e.startDir || 1) < 0 ? -1 : 1;
        } else if (clampedU < 0.20) {
          img = g.images[`raven${frameIdx}`] || g.images.raven0;
        } else {
          img = g.images[`ravenAttack${frameIdx}`] || g.images.ravenAttack0 || g.images.raven0;
        }

        if (img) {
          // Flügelspannweite am Ende = ca. 80% EINER Spurbreite, damit der Rabe nur eine der drei Bahnen abdeckt
          const laneW = Math.abs(g._project(1, e.z).x - g._project(0, e.z).x);
          const endW = Math.min(265 * Math.max(0.58, p.scale), laneW * 0.8);
          const dw = startBaseW + (endW - startBaseW) * Math.pow(clampedU, 1.32);
          const dh = (img.height / img.width) * dw;
          const bank = (targetX - startX) * (1 - laneBlend) * 0.00055 + Math.sin(e.flapPhase * 1.6) * 0.04;
          ctx.rotate(Math.max(-0.24, Math.min(0.24, bank)));
          if (flipX < 0) ctx.scale(-1, 1);
          ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        }
        ctx.restore();
        ctx.restore();
        return;
      }

      if (e.type === "high_obstacle") {
        // Echter Wurf direkt aus der erhobenen Hand der Oma am Waggonfenster auf die Zielspur!
        const { PLAYER_Z } = window.EisebahneConfig;
        const wp = g._project(0, WAGON_Z);
        const wh = g._wagonDrawHeight();
        const flightU = Math.max(0, Math.min(1.35, (e.z - WAGON_Z) / (PLAYER_Z - WAGON_Z)));
        const clampedU = Math.min(1, flightU);
        const laneBlend = 1 - Math.pow(1 - clampedU, 2.2);

        // Abwurfpunkt exakt an der erhobenen Hand der Oma (links oben über dem Waggonfenster)
        const handX = wp.x - wh * 0.14;
        const handY = wp.y - wh * 0.94;
        const targetX = p.x;
        const targetY = p.y - 110 * p.scale;

        const curX = handX + (targetX - handX) * laneBlend;
        const arcLift = Math.sin(clampedU * Math.PI) * 62 * (0.45 + clampedU * 0.55);
        const curY = handY + (targetY - handY) * clampedU - arcLift + Math.max(0, flightU - 1) * 90;

        // Zurück in Weltkoordinaten (statt p.x, p.y)
        ctx.translate(-p.x, -p.y);

        // Deutlicher Bodenschatten wandert unterhalb des fliegenden Nudelholzes mit
        ctx.fillStyle = "rgba(22, 16, 10, 0.34)";
        ctx.beginPath();
        ctx.ellipse(curX, p.y + 6 * p.scale, 64 * p.scale, 13 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wirbelndes Nudelholz mit voller 360°-Drehung & Kupferstich-Tempo-Strichen
        ctx.save();
        ctx.translate(curX, curY);
        ctx.strokeStyle = "rgba(36, 28, 21, 0.36)";
        ctx.lineWidth = Math.max(1.2, 2.2 * p.scale);
        ctx.lineCap = "round";
        for (const ox of [-32, 0, 32]) {
          ctx.beginPath();
          ctx.moveTo(ox * p.scale, -16 * p.scale);
          ctx.lineTo(ox * p.scale * 0.72, -38 * p.scale);
          ctx.stroke();
        }

        const img = g.images.rollingPin;
        if (img) {
          const dw = (92 + clampedU * 104) * Math.max(0.55, p.scale);
          const dh = (img.height / img.width) * dw;
          ctx.rotate(e.rot);
          ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        }
        ctx.restore();
        ctx.restore();
        return;
      }

      if (e.type === "collect") {
        const isHay = e.kind === "hay";
        const airH = e.airHeight || 0;

        // Dezenter Bodenschatten unter schwebenden Sprungbogen-Brezeln (zeigt klar die 3D-Höhe!)
        if (!isHay && airH > 10) {
          ctx.fillStyle = "rgba(24,18,12,0.22)";
          ctx.beginPath();
          ctx.ellipse(0, 4 * p.scale, 24 * p.scale, 6 * p.scale, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        const floatY = isHay
          ? -44 * p.scale + Math.sin(e.bob) * 4 * p.scale
          : Math.sin(e.bob) * 5 * p.scale - (34 + airH) * p.scale;
        ctx.translate(0, floatY);

        // Warmer Gold-Schimmer für Brezeln; grüngoldener Heil-Schimmer für Strohballen bei Kraft < 3
        const pulse = 0.86 + Math.sin(g.worldTime * 6 + e.bob) * 0.14;
        const r = (isHay ? 70 : 52) * p.scale * pulse;
        const glow = ctx.createRadialGradient(0, 0, 5 * p.scale, 0, 0, r);
        if (isHay && g.lives < 3) {
          glow.addColorStop(0, "rgba(218, 255, 182, 0.86)");
          glow.addColorStop(0.5, "rgba(130, 196, 98, 0.44)");
          glow.addColorStop(1, "rgba(130, 196, 98, 0)");
        } else if (isHay) {
          glow.addColorStop(0, "rgba(255, 242, 182, 0.72)");
          glow.addColorStop(0.52, "rgba(218, 188, 92, 0.34)");
          glow.addColorStop(1, "rgba(218, 188, 92, 0)");
        } else {
          glow.addColorStop(0, "rgba(255, 240, 178, 0.88)");
          glow.addColorStop(0.45, "rgba(232, 194, 96, 0.42)");
          glow.addColorStop(1, "rgba(232, 194, 96, 0)");
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        if (isHay) {
          ctx.fillStyle = "rgba(24,18,12,0.28)";
          ctx.beginPath();
          ctx.ellipse(0, 44 * p.scale, 56 * p.scale, 13 * p.scale, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        const img = g.images[e.kind];
        if (img) {
          if (isHay) {
            const dh = 128 * p.scale;
            const dw = (img.width / img.height) * dh;
            ctx.save();
            ctx.rotate(Math.PI * 0.5 + Math.sin(g.worldTime * 7 + e.z * 8) * 0.08);
            ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          } else {
            const dh = 76 * p.scale;
            const dw = (img.width / img.height) * dh;
            ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
          }
        }
      } else if (e.kind === "bicyclist") {
        this._drawBicyclist(ctx, e, p);
      } else {
        const isCask = e.kind === "cask";
        const shadowRx = (isCask ? 68 : e.kind === "buffer_stop" ? 78 : 58) * p.scale;
        ctx.fillStyle = "rgba(22,16,10,0.48)";
        ctx.beginPath();
        ctx.ellipse(0, 4 * p.scale, shadowRx, (isCask ? 14 : e.kind === "buffer_stop" ? 16 : 15) * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();

        const img = g.images[e.kind];
        if (img) {
          if (isCask) {
            const dh = 162 * p.scale;
            const dw = (img.width / img.height) * dh;
            // cask.webp hat 19.8% transparenten Rand links/rechts (nach 90°-Drehung oben/unten) →
            // bündig auf den Bodenschatten setzen statt -dw * 0.42!
            ctx.save();
            ctx.translate(0, -dw * 0.265 + Math.sin(g.worldTime * 12 + e.z * 14) * 1.2 * p.scale);
            ctx.rotate(Math.PI * 0.5 + Math.sin(g.worldTime * 9 + e.z * 10) * 0.05);
            ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          } else {
            const dh = (e.kind === "buffer_stop" ? 200 : 152) * p.scale;
            const dw = (img.width / img.height) * dh;
            // Transparente Unterkante ausgleichen (suitcase: 17.4%, buffer_stop: 14.3%) → fest am Boden!
            const groundSink = e.kind === "buffer_stop" ? dh * 0.165 : dh * 0.21;
            ctx.drawImage(img, -dw * 0.5, -dh + groundSink, dw, dh);
          }
        }
      }

      ctx.restore();
    }

    _drawBicyclist(ctx, e, p) {
      const g = this.game;
      const bodyImg = g.images.bicyclistBody;
      const legL = g.images.bicyclistLegL;
      const legR = g.images.bicyclistLegR;
      if (!bodyImg) return;

      const phase = e.pedalPhase || 0;
      const s = Math.sin(phase); // -1..+1 (180° gegenläufig für beide Beine)
      const dh = 262 * p.scale;
      const dw = (bodyImg.width / bodyImg.height) * dh;

      // Bodenschatten unter Vorderrad & Pedalen
      ctx.fillStyle = "rgba(22, 16, 10, 0.44)";
      ctx.beginPath();
      ctx.ellipse(0, 6 * p.scale, 56 * p.scale, 15 * p.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wiegetritt (leichtes seitliches Wiegen + sanfte Gabelfederung synchron zum Tritt)
      const rock = s * 0.052;
      const bounce = Math.abs(s) * 3.2 * p.scale;

      ctx.save();
      ctx.translate(0, -bounce);
      ctx.rotate(rock);

      const topY = -dh + 6 * p.scale;
      const hipY = topY + dh * 0.584;

      // 1. Linkes Bein (Ausgangspose = unten; hebt & winkelt sich bei s -> +1 an)
      if (legL) {
        const liftL = (s + 1) * 0.5;
        const dyL = -liftL * dh * 0.085;
        const scaleYL = 1.03 - liftL * 0.22;
        const rotL = -liftL * 0.075;
        const hipXL = -dw * 0.16;

        ctx.save();
        ctx.translate(hipXL, hipY + dyL);
        ctx.rotate(rotL);
        ctx.scale(1, scaleYL);
        ctx.drawImage(legL, -dw * 0.5 - hipXL, topY - hipY, dw, dh);
        ctx.restore();
      }

      // 2. Rechtes Bein (Ausgangspose = oben; drückt & streckt sich bei s -> +1 nach unten)
      if (legR) {
        const pushR = (s + 1) * 0.5;
        const dyR = pushR * dh * 0.088;
        const scaleYR = 0.98 + pushR * 0.22;
        const rotR = (1 - pushR) * 0.065;
        const hipXR = dw * 0.16;

        ctx.save();
        ctx.translate(hipXR, hipY + dyR);
        ctx.rotate(rotR);
        ctx.scale(1, scaleYR);
        ctx.drawImage(legR, -dw * 0.5 - hipXR, topY - hipY, dw, dh);
        ctx.restore();
      }

      // 3. Oberkörper, Helm, Lenker, Gabel & Vorderrad sauber ÜBER den Bein-Ansätzen
      ctx.drawImage(bodyImg, -dw * 0.5, topY, dw, dh);

      // 4. Dezente ablaufende Stollen-Bewegung auf dem Vorderradreifen
      const tireTop = topY + dh * 0.72;
      const tireH = dh * 0.25;
      const tireW = dw * 0.075;
      const treadFrac = ((phase * 0.75) % 1 + 1) % 1;
      ctx.strokeStyle = "rgba(224, 214, 186, 0.36)";
      ctx.lineWidth = Math.max(1, 1.8 * p.scale);
      for (let i = 0; i < 4; i++) {
        const ty = tireTop + ((i + treadFrac) / 4) * tireH;
        ctx.beginPath();
        ctx.moveTo(-tireW, ty);
        ctx.lineTo(tireW, ty);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawFinaleHead(ctx) {
      const g = this.game;
      const f = g.finale;
      const { hx, hy, hs, wp, gh, endY } = this._getFinaleHeadPose();

      const frames = ["goat", "goatLeft", "goat", "goatRight"];
      const frameKey =
        g.goat.jumpTimer > 0.04
          ? "goatLeft"
          : frames[Math.floor(g.goat.runPhase) % frames.length];
      const img = g.images[frameKey] || g.images.goat;
      if (img) {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.scale(hs, hs);
        ctx.rotate(f.impactDone ? 0.28 : f.t * 10);
        const sh = img.height * 0.32;
        const dh = gh * 0.34;
        const dw = (img.width / sh) * dh;
        ctx.drawImage(img, 0, 0, img.width, sh, -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
      }

      if (f.impactDone) {
        for (let i = 0; i < 4; i++) {
          const a = g.worldTime * 5 + (i * Math.PI) / 2;
          ctx.fillStyle = "#241c15";
          ctx.font = "bold 16px Georgia, serif";
          ctx.textAlign = "center";
          ctx.fillText("✦", wp.x + Math.cos(a) * 28, endY - 22 + Math.sin(a) * 9);
        }
      }
    }

    _drawParticles(ctx) {
      const g = this.game;
      for (const p of g.particles) {
        const t = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = t * (p.alphaScale || 1);
        const img = p.sprite && g.images[p.sprite];
        if (img) {
          const expand = 1 + (1 - t) * 0.85;
          const dh = p.r * 2.4 * expand;
          const dw = (img.width / img.height) * dh;
          ctx.translate(p.x, p.y);
          if (p.rot) ctx.rotate(p.rot);
          ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        } else {
          ctx.fillStyle = p.color;
          ctx.strokeStyle = "rgba(36,28,21,0.28)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawPopups(ctx) {
      const g = this.game;
      for (const p of g.popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.font = "bold 20px Georgia, serif";
        ctx.textAlign = "center";
        ctx.lineJoin = "round";

        // Horizontales Clamping, damit lange Ausrufe auf schmalen Screens nie abgeschnitten werden
        const halfW = ctx.measureText(p.text).width * 0.5 + 14;
        const px = Math.max(halfW, Math.min(g.w - halfW, p.x));

        // Dunkler Schlagschatten + Pergament-Kontur für hohen Kontrast auf hellem Fell & dunklem Schotter
        ctx.lineWidth = 6;
        ctx.strokeStyle = "rgba(36, 28, 21, 0.55)";
        ctx.strokeText(p.text, px, p.y + 1.5);

        ctx.lineWidth = 4.5;
        ctx.strokeStyle = "#f4edd9";
        ctx.strokeText(p.text, px, p.y);

        ctx.fillStyle = p.color;
        ctx.fillText(p.text, px, p.y);
        ctx.restore();
      }
    }
  }

  window.EisebahneRenderer = EisebahneRenderer;
})();
