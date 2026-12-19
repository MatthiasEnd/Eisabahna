/**
 * Auf de schwäbsche Eisebahne – Third-Person 2D Station-Runner
 * Im Stil eines handkolorierten Kupferstichs (Minion-Rush-Perspektive).
 * Nutzt die optimierten WebP-Layer & Sprites aus assets/web/.
 */
(function () {
  const STATIONS = [
    { name: "Stuegert", progress: 0.0, verse: "„Auf de schwäbsche Eisebahne geit es viele Statione!“" },
    { name: "Ulm", progress: 0.24, verse: "„Oi Billetle, send so guet!“ – ’s Bäurle bindet d’ Geiß na." },
    { name: "Biberach", progress: 0.49, verse: "„Böckle, tue nor woidle springe, ’s Fueder will i der scho bringe!“" },
    { name: "Meckebeure", progress: 0.74, verse: "„Setzt si zu seim Weible na ond brennt ’s stinket Pfeifle a!“" },
    { name: "Durlesbach", progress: 1.0, verse: "„Findt er nor no Kopf ond Soil an dem hendre Wagetoil!“" }
  ];

  const ASSET_MANIFEST = {
    sky: "assets/web/layer_1.webp",
    hillsFar: "assets/web/layer_2.webp",
    hillsMid: "assets/web/layer_3.webp",
    grass: "assets/web/grass.webp",
    stones: "assets/web/stones.webp",
    goat: "assets/web/goat.webp",
    goatLeft: "assets/web/goat_left.webp",
    goatRight: "assets/web/goat_right.webp",
    wagon: "assets/web/railway.webp",
    brezel: "assets/web/brezel.webp",
    hay: "assets/web/hay.webp",
    buffer_stop: "assets/web/buffer_stop.webp",
    cask: "assets/web/cask.webp",
    suitcase: "assets/web/suitcase.webp",
    pine: "assets/web/pine.webp",
    pole: "assets/web/pole.webp",
    berries: "assets/web/berries.webp",
    station_shed: "assets/web/station_shed.webp",
    horizonGrass: "assets/web/horizon_grass.webp",
    grassTuft: "assets/web/grass_tuft.webp",
    meadowMound: "assets/web/meadow_mound.webp",
    tunnelArch: "assets/web/tunnel_arch.webp",
    smoke: "assets/web/smoke.webp",
    smoke2: "assets/web/smoke_2.webp",
    farmer: "assets/web/farmer.webp",
    sleeper: "assets/web/sleeper.webp"
  };

  const HIGHSCORE_KEY = "eisebahne_runner_highscore_v3";
  const RUN_DISTANCE = 18500;
  const PLAYER_Z = 0.91;
  const WAGON_Z = 0.36;

  const HIT_QUOTES = ["Määh!", "Autsch!", "Uff!", "Heilandzack!", "Hoppala!"];
  const COLLECT_QUOTES = {
    hay: ["+10", "Fueder!"],
    brezel: ["+25", "Brezel!"],
    bell: ["+1 Kraft!", "Schelle!"]
  };

  class EisebahneRunner {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.sound = new window.SoundEngine();

      // UI
      this.hud = document.getElementById("hud");
      this.hudLives = document.getElementById("hud-lives");
      this.hudScore = document.getElementById("hud-score");
      this.hudStationName = document.getElementById("hud-station-name");
      this.routeFill = document.getElementById("route-fill");
      this.routeStops = document.getElementById("route-stops");
      this.routeGoat = document.getElementById("route-goat");

      this.stationBanner = document.getElementById("station-banner");
      this.bannerTitle = document.getElementById("banner-title");
      this.bannerVerse = document.getElementById("banner-verse");

      this.overlayStart = document.getElementById("overlay-start");
      this.overlayPause = document.getElementById("overlay-pause");
      this.overlayEnd = document.getElementById("overlay-end");
      this.startHighscore = document.getElementById("start-highscore");

      this.endBadge = document.getElementById("end-badge");
      this.endTitle = document.getElementById("end-title");
      this.endQuote = document.getElementById("end-quote");
      this.endScore = document.getElementById("end-score");
      this.endStation = document.getElementById("end-station");
      this.endItems = document.getElementById("end-items");
      this.endBest = document.getElementById("end-best");

      this.btnStart = document.getElementById("btn-start");
      this.btnStartMute = document.getElementById("btn-start-mute");
      this.btnMute = document.getElementById("btn-mute");
      this.btnPause = document.getElementById("btn-pause");
      this.btnResume = document.getElementById("btn-resume");
      this.btnRestartPause = document.getElementById("btn-restart-pause");
      this.btnRestart = document.getElementById("btn-restart");

      // Viewport
      this.w = 800;
      this.h = 600;
      this.dpr = 1;

      // Assets
      this.images = {};
      this.patterns = { grass: null, stones: null };
      this._loadAssets();

      // Spielzustand
      this.mode = "title"; // title | playing | paused | finale | ended
      this.lastTime = 0;
      this.worldTime = 0;
      this.trackScroll = 0;

      this.distance = 0;
      this.speed = 270;
      this.score = 0;
      this.lives = 3;
      this.itemsCollected = 0;
      this.stationIndex = 0;
      this.bestScore = this._loadBestScore();

      // Spieler (lane: -1 links, 0 Mitte, +1 rechts)
      this.goat = {
        lane: 0,
        laneX: 0,
        lean: 0,
        hopTimer: 0,
        invuln: 0,
        flash: 0,
        runPhase: 0,
        lastStepIdx: 0
      };

      this.shake = 0;
      this.entities = [];
      this.props = this._initProps();
      this.particles = [];
      this.popups = [];
      this.spawnTimer = 0.9;
      this.collectTimer = 0.65;

      // Finale
      this.finale = { t: 0, won: false, impactDone: false, overlayShown: false };

      // Bauer schaut ab und zu wippend aus dem Waggon-Fenster und raucht Pfeife
      this.farmer = { active: false, timer: 0, dur: 3.6, nextIn: 2.6, smokeTimer: 0 };

      // Touch
      this.touchStartX = null;
      this.touchStartY = null;
      this.touchMoved = false;

      this._buildRouteDots();
      this._updateHighscoreNote();
      this._bindEvents();
      this._resize();
      this._syncMuteButtons();

      requestAnimationFrame((ts) => this._loop(ts));
    }

    _loadAssets() {
      for (const [key, src] of Object.entries(ASSET_MANIFEST)) {
        const img = new Image();
        img.decoding = "async";
        img.src = src;
        img.onload = () => {
          this.images[key] = img;
          if (key === "grass" || key === "stones") {
            this.patterns[key] = this.ctx.createPattern(img, "repeat");
          }
        };
      }
    }

    _initProps() {
      const list = [];
      for (let i = 0; i < 6; i++) {
        const z = 0.28 + (i / 6) * 0.86;
        list.push({ kind: i % 3 === 0 ? "pole" : i % 2 === 0 ? "pine" : "berries", side: -1, z });
        list.push({ kind: i % 3 === 1 ? "pole" : i % 2 === 1 ? "pine" : "berries", side: 1, z: z + 0.06 });
      }
      return list;
    }

    _loadBestScore() {
      try {
        return parseInt(localStorage.getItem(HIGHSCORE_KEY) || "0", 10) || 0;
      } catch {
        return 0;
      }
    }

    _saveBestScore(val) {
      if (val > this.bestScore) {
        this.bestScore = val;
        try {
          localStorage.setItem(HIGHSCORE_KEY, String(val));
        } catch {}
      }
    }

    _updateHighscoreNote() {
      if (this.bestScore > 0) {
        this.startHighscore.textContent = `Dein Rekord: ${this.bestScore} Punkte`;
        this.startHighscore.classList.remove("hidden");
      } else {
        this.startHighscore.classList.add("hidden");
      }
    }

    _buildRouteDots() {
      this.routeStops.innerHTML = "";
      this.routeDots = STATIONS.map(() => {
        const dot = document.createElement("span");
        dot.className = "route-dot";
        this.routeStops.appendChild(dot);
        return dot;
      });
    }

    _horizonY() {
      return this.h * 0.4;
    }

    _project(laneOffset, z) {
      const horizonY = this._horizonY();
      const bottomY = this.h * 0.93;
      const clampedZ = Math.max(0.01, z);
      const p = Math.pow(clampedZ, 1.72);
      const scale = 0.2 + p * 0.98;
      const y = horizonY + (bottomY - horizonY) * p;
      const baseSpread = Math.min(this.w * 0.31, 250);
      const x = this.w * 0.5 + laneOffset * baseSpread * scale * 1.12;
      return { x, y, scale, p, horizonY, bottomY };
    }

    _resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.w = Math.max(300, rect.width || window.innerWidth);
      this.h = Math.max(300, rect.height || window.innerHeight);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    _bindEvents() {
      window.addEventListener("resize", () => this._resize());
      this.btnStart.addEventListener("click", () => this.startGame());
      this.btnRestart.addEventListener("click", () => this.startGame());
      this.btnRestartPause.addEventListener("click", () => this.startGame());

      const toggleMute = () => {
        this.sound.toggleMute();
        this._syncMuteButtons();
      };
      this.btnMute.addEventListener("click", toggleMute);
      this.btnStartMute.addEventListener("click", toggleMute);
      this.btnPause.addEventListener("click", () => this.togglePause());
      this.btnResume.addEventListener("click", () => this.togglePause());

      window.addEventListener("keydown", (e) => {
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          if (this.mode === "playing") this.shiftLane(-1);
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          if (this.mode === "playing") this.shiftLane(1);
        } else if (e.code === "ArrowUp" || e.code === "KeyW") {
          e.preventDefault();
          if (this.mode === "playing") this.hop();
        } else if (e.code === "Space" || e.code === "Enter") {
          if (this.mode === "title" || this.mode === "ended") {
            e.preventDefault();
            this.startGame();
          } else if (this.mode === "paused") {
            e.preventDefault();
            this.togglePause();
          } else if (this.mode === "playing") {
            this.hop();
          }
        } else if (e.code === "KeyM") {
          toggleMute();
        } else if (e.code === "KeyP" || e.code === "Escape") {
          if (this.mode === "playing" || this.mode === "paused") this.togglePause();
        }
      });

      this.canvas.addEventListener("pointerdown", (e) => {
        if (this.mode !== "playing") return;
        this.touchStartX = e.clientX;
        this.touchStartY = e.clientY;
        this.touchMoved = false;
      });

      this.canvas.addEventListener("pointermove", (e) => {
        if (this.mode !== "playing" || this.touchStartX === null) return;
        const dx = e.clientX - this.touchStartX;
        const dy = e.clientY - this.touchStartY;
        if (!this.touchMoved && Math.abs(dx) >= 24 && Math.abs(dx) >= Math.abs(dy)) {
          this.shiftLane(dx > 0 ? 1 : -1);
          this.touchMoved = true;
          this.touchStartX = e.clientX;
        } else if (!this.touchMoved && dy < -32) {
          this.hop();
          this.touchMoved = true;
        }
      });

      const endPointer = (e) => {
        if (this.mode !== "playing") {
          this.touchStartX = null;
          return;
        }
        if (this.touchStartX !== null && !this.touchMoved) {
          const rect = this.canvas.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / rect.width;
          const targetLane = relX < 0.34 ? -1 : relX > 0.66 ? 1 : 0;
          if (targetLane !== this.goat.lane) this.setLane(targetLane);
          else this.hop();
        }
        this.touchStartX = null;
        this.touchStartY = null;
        this.touchMoved = false;
      };
      this.canvas.addEventListener("pointerup", endPointer);
      this.canvas.addEventListener("pointercancel", () => {
        this.touchStartX = null;
        this.touchStartY = null;
        this.touchMoved = false;
      });
    }

    _syncMuteButtons() {
      const m = this.sound.muted;
      this.btnMute.textContent = m ? "🔇" : "🔊";
      this.btnStartMute.textContent = m ? "🔇 Ton: Aus" : "🔊 Ton: An";
    }

    startGame() {
      this.sound.unlock();
      this.mode = "playing";
      this.distance = 0;
      this.speed = 270;
      this.score = 0;
      this.lives = 3;
      this.itemsCollected = 0;
      this.stationIndex = 0;

      this.goat.lane = 0;
      this.goat.laneX = 0;
      this.goat.lean = 0;
      this.goat.hopTimer = 0;
      this.goat.invuln = 0;
      this.goat.flash = 0;

      this.entities = [];
      this.particles = [];
      this.popups = [];
      this.props = this._initProps();
      this.spawnTimer = 0.85;
      this.collectTimer = 0.55;
      this.shake = 0;

      this.overlayStart.classList.add("hidden");
      this.overlayPause.classList.add("hidden");
      this.overlayEnd.classList.add("hidden");
      this.hud.classList.remove("hidden");

      this._updateHUD();
      this._showStationBanner(STATIONS[0]);
      this.sound.playWhistle(false);
      this._triggerFarmerPeek(3.4);
      this.sound.startMusic();
      this.sound.setTempoFactor(1.0);
    }

    togglePause() {
      if (this.mode === "playing") {
        this.mode = "paused";
        this.overlayPause.classList.remove("hidden");
        this.sound.setPaused(true);
      } else if (this.mode === "paused") {
        this.mode = "playing";
        this.overlayPause.classList.add("hidden");
        this.sound.setPaused(false);
        this.lastTime = performance.now();
      }
    }

    shiftLane(delta) {
      const next = Math.max(-1, Math.min(1, this.goat.lane + delta));
      if (next !== this.goat.lane) this.setLane(next);
    }

    setLane(lane) {
      const dir = lane > this.goat.lane ? 1 : -1;
      this.goat.lane = lane;
      this.goat.lean = dir * 0.22;
      this.goat.hopTimer = 0.16;
      this.sound.playHop();

      const gp = this._project(this.goat.laneX, PLAYER_Z);
      for (let i = 0; i < 4; i++) {
        this.particles.push({
          x: gp.x + (Math.random() - 0.5) * 26,
          y: gp.y + 4,
          vx: -dir * (30 + Math.random() * 45),
          vy: -14 - Math.random() * 24,
          r: 4 + Math.random() * 4,
          life: 0.36,
          maxLife: 0.36,
          color: "#d4c6a4"
        });
      }
    }

    hop() {
      if (this.goat.hopTimer <= 0.06) {
        this.goat.hopTimer = 0.58;
        this.sound.playHop();
      }
    }

    _showStationBanner(station) {
      this.bannerTitle.textContent = station.name;
      this.bannerVerse.textContent = station.verse;
      this.stationBanner.classList.remove("hidden");
      this.stationBanner.style.animation = "none";
      void this.stationBanner.offsetWidth;
      this.stationBanner.style.animation = "";
      clearTimeout(this._bannerTimeout);
      this._bannerTimeout = setTimeout(() => {
        this.stationBanner.classList.add("hidden");
      }, 2800);
    }

    _triggerFinale(won) {
      this.mode = "finale";
      this.sound.stopMusic();
      this.sound.playFinale();
      this.finale = { t: 0, won, impactDone: false, overlayShown: false };
      this.shake = 10;

      const gp = this._project(this.goat.laneX, PLAYER_Z);
      for (let i = 0; i < 16; i++) {
        this.particles.push({
          x: gp.x,
          y: gp.y - 54,
          vx: (Math.random() - 0.5) * 160,
          vy: -40 - Math.random() * 110,
          r: 8 + Math.random() * 10,
          life: 0.9,
          maxLife: 0.9,
          color: i % 2 === 0 ? "#ebe1c8" : "#c7b897"
        });
      }
      if (won) this.score += 150;
      this._saveBestScore(this.score);
      this._updateHUD();
    }

    _showEndOverlay() {
      const won = this.finale.won;
      this.mode = "ended";
      this.endBadge.textContent = won
        ? "Durlesbach erreicht!"
        : `Liegen geblieben vor ${STATIONS[Math.min(this.stationIndex + 1, STATIONS.length - 1)].name}`;
      this.endTitle.textContent = won ? "Nor no Kopf ond Soil!" : "’s Seil isch grisse!";
      this.endQuote.textContent = won
        ? "„So, du kaascht de Schade zahle – worum bischt so schnell gfahre?“"
        : "„Findt er nor no Kopf ond Soil an dem hendre Wagetoil!“";
      this.endScore.textContent = String(this.score);
      this.endStation.textContent = STATIONS[this.stationIndex].name;
      this.endItems.textContent = String(this.itemsCollected);
      this.endBest.textContent = String(this.bestScore);

      this.hud.classList.add("hidden");
      this.stationBanner.classList.add("hidden");
      this.overlayEnd.classList.remove("hidden");
      this._updateHighscoreNote();
    }

    _updateHUD() {
      this.hudScore.textContent = String(this.score);
      this.hudLives.textContent = "♦".repeat(this.lives) + "◇".repeat(Math.max(0, 3 - this.lives));
      const pct = Math.max(0, Math.min(1, this.distance / RUN_DISTANCE));
      this.routeFill.style.width = `${pct * 100}%`;
      this.routeGoat.style.left = `${pct * 100}%`;
      this.hudStationName.textContent = STATIONS[this.stationIndex].name;
      this.routeDots.forEach((dot, idx) => {
        dot.classList.toggle("reached", pct >= STATIONS[idx].progress - 0.01);
      });
    }

    _spawnObstacle() {
      const progress = this.distance / RUN_DISTANCE;
      const doubleChance = progress > 0.18 ? Math.min(0.46, 0.16 + progress * 0.3) : 0.12;
      const pool = [-1, 0, 1];
      const pick = () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const count = Math.random() < doubleChance ? 2 : 1;

      for (let i = 0; i < count; i++) {
        const lane = pick();
        const r = Math.random();
        let kind;
        if (lane === 0) {
          kind = r < 0.52 ? "buffer_stop" : r < 0.8 ? "cask" : "suitcase";
        } else {
          kind = r < 0.4 ? "cask" : r < 0.78 ? "suitcase" : "buffer_stop";
        }
        this.entities.push({ type: "obstacle", kind, lane, z: 0.14, hit: false });
      }
    }

    _spawnCollectible() {
      const busy = new Set(this.entities.filter((e) => e.type === "obstacle" && e.z < 0.34).map((e) => e.lane));
      const free = [-1, 0, 1].filter((l) => !busy.has(l));
      const lane = free.length ? free[Math.floor(Math.random() * free.length)] : Math.floor(Math.random() * 3) - 1;

      const r = Math.random();
      let kind = "hay";
      if (this.lives < 3 && r < 0.12) kind = "bell";
      else if (r < 0.46) kind = "brezel";

      this.entities.push({ type: "collect", kind, lane, z: 0.14, collected: false, bob: Math.random() * Math.PI * 2 });
    }

    _addPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
    }

    _update(dt) {
      this.worldTime += dt;
      if (this.mode === "paused" || this.mode === "ended") return;

      if (this.mode === "title") {
        const titleZSpeed = 0.32;
        this.trackScroll += titleZSpeed * (13 / 1.08) * dt;
        this.goat.runPhase += dt * 3.8;
        this._updateProps(titleZSpeed * dt);
        this._spawnWagonSmoke(dt, 4.2);
        this._updateFarmer(dt);
        this._updateParticles(dt);
        return;
      }

      if (this.mode === "finale") {
        this.finale.t += dt;
        if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 20);
        if (this.finale.t >= 0.82 && !this.finale.impactDone) {
          this.finale.impactDone = true;
          this.shake = 14;
          const wp = this._project(0, WAGON_Z);
          this._addPopup(wp.x, wp.y - 76, "KLATSCH!", "#9b4333");
          for (let i = 0; i < 12; i++) {
            this.particles.push({
              x: wp.x,
              y: wp.y - 52,
              vx: (Math.random() - 0.5) * 150,
              vy: (Math.random() - 0.5) * 140 - 20,
              r: 4 + Math.random() * 4,
              life: 0.7,
              maxLife: 0.7,
              color: i % 2 === 0 ? "#c69a49" : "#241c15"
            });
          }
        }
        if (this.finale.t > 1.7 && !this.finale.overlayShown) {
          this.finale.overlayShown = true;
          this._showEndOverlay();
        }
        this._updateParticles(dt);
        this._updatePopups(dt);
        return;
      }

      // === Playing ===
      const progress = Math.min(1, this.distance / RUN_DISTANCE);
      this.speed = 270 + progress * 175;
      this.sound.setTempoFactor(1.0 + progress * 0.25);

      const zSpeed = 0.54 + progress * 0.34;
      // Exakt gleiche Welt-Geschwindigkeit wie Hindernisse, Sammelobjekte & Props (13 Schwellen über zSpan = 1.08)
      this.trackScroll += zSpeed * (13 / 1.08) * dt;
      this.distance += this.speed * dt;
      this._updateProps(zSpeed * dt);
      this._spawnWagonSmoke(dt, 5.2);
      this._updateFarmer(dt);

      // Stationen
      for (let i = STATIONS.length - 1; i >= 0; i--) {
        if (progress >= STATIONS[i].progress && i > this.stationIndex) {
          this.stationIndex = i;
          if (i < STATIONS.length - 1) {
            this._showStationBanner(STATIONS[i]);
            this.sound.playStation();
            this._triggerFarmerPeek(3.8);
            // Ein Stations-Häuschen fährt rechts vorbei!
            this.props.push({ kind: "station_shed", side: i % 2 === 0 ? 1 : -1, z: 0.27 });
          } else {
            this._triggerFinale(true);
            return;
          }
          break;
        }
      }

      // Ziege flüssig interpolieren & Galopp-Animation takten
      this.goat.laneX += (this.goat.lane - this.goat.laneX) * Math.min(1, dt * 14);
      this.goat.lean += (0 - this.goat.lean) * Math.min(1, dt * 9);
      this.goat.runPhase += dt * (4.6 + progress * 2.4);
      const stepIdx = Math.floor(this.goat.runPhase) % 4;
      if (stepIdx !== this.goat.lastStepIdx) {
        this.goat.lastStepIdx = stepIdx;
        if ((stepIdx === 1 || stepIdx === 3) && this.goat.hopTimer <= 0.02) {
          const gpStep = this._project(this.goat.laneX, PLAYER_Z);
          this.particles.push({
            x: gpStep.x + (stepIdx === 1 ? -14 : 14),
            y: gpStep.y + 4,
            vx: (stepIdx === 1 ? -18 : 18) + (Math.random() - 0.5) * 16,
            vy: -10 - Math.random() * 14,
            r: 3 + Math.random() * 3,
            life: 0.34,
            maxLife: 0.34,
            color: "rgba(212, 198, 164, 0.78)"
          });
        }
      }
      if (this.goat.hopTimer > 0) this.goat.hopTimer = Math.max(0, this.goat.hopTimer - dt);
      if (this.goat.invuln > 0) this.goat.invuln = Math.max(0, this.goat.invuln - dt);
      if (this.goat.flash > 0) this.goat.flash = Math.max(0, this.goat.flash - dt);
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);

      // Spawns
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnObstacle();
        const minGap = Math.max(0.76, 1.44 - progress * 0.55);
        this.spawnTimer = minGap + Math.random() * 0.34;
      }

      this.collectTimer -= dt;
      if (this.collectTimer <= 0) {
        this._spawnCollectible();
        this.collectTimer = 0.85 + Math.random() * 0.5;
      }

      // Entities bewegen & Kollision
      const gp = this._project(this.goat.laneX, PLAYER_Z);
      for (const e of this.entities) {
        e.z += zSpeed * dt;
        if (e.bob !== undefined) e.bob += dt * 5;

        const dz = Math.abs(e.z - PLAYER_Z);
        const sameLane = Math.abs(this.goat.laneX - e.lane) < 0.44;

        if (e.type === "collect" && !e.collected && sameLane && dz < 0.085) {
          e.collected = true;
          this.itemsCollected++;
          const pts = e.kind === "bell" ? 30 : e.kind === "brezel" ? 25 : 10;
          this.score += pts;
          if (e.kind === "bell" && this.lives < 3) this.lives++;
          this.sound.playCollect(e.kind === "brezel" ? "pretzel" : e.kind);
          const q = COLLECT_QUOTES[e.kind];
          this._addPopup(gp.x, gp.y - 108, q[Math.random() < 0.6 ? 0 : 1], e.kind === "bell" ? "#9b4333" : "#4c634b");
          for (let i = 0; i < 6; i++) {
            this.particles.push({
              x: gp.x,
              y: gp.y - 54,
              vx: (Math.random() - 0.5) * 140,
              vy: (Math.random() - 0.5) * 120 - 30,
              r: 3 + Math.random() * 3,
              life: 0.45,
              maxLife: 0.45,
              color: "#c69a49"
            });
          }
        }

        if (e.type === "obstacle" && !e.hit && sameLane && dz < 0.068) {
          e.hit = true;
          // Über das Hindernis drübergesprungen!
          if (this.goat.hopTimer > 0.08) {
            this.score += 15;
            this.sound.playCollect("pretzel");
            this._addPopup(gp.x, gp.y - 122, "Hopp! +15", "#4c634b");
            continue;
          }
          if (this.goat.invuln <= 0) {
            this.lives--;
            this.goat.invuln = 1.25;
            this.goat.flash = 0.35;
            this.shake = 12;
            this.sound.playHit();
            const q = HIT_QUOTES[Math.floor(Math.random() * HIT_QUOTES.length)];
            this._addPopup(gp.x, gp.y - 114, q, "#9b4333");
            if (this.lives <= 0) {
              this._triggerFinale(false);
              return;
            }
          }
        }
      }

      this.entities = this.entities.filter((e) => e.z < 1.18 && !(e.type === "collect" && e.collected));
      this._updateParticles(dt);
      this._updatePopups(dt);
      this._updateHUD();
    }

    _updateProps(dz) {
      for (const prop of this.props) {
        prop.z += dz;
        if (prop.z > 1.22) {
          if (prop.kind === "station_shed") {
            prop.remove = true;
          } else {
            prop.z = 0.27 + Math.random() * 0.06;
            const r = Math.random();
            prop.kind =
              r < 0.34 ? "pine" :
              r < 0.56 ? "berries" :
              r < 0.72 ? "pole" :
              r < 0.86 ? "grassTuft" :
              "meadowMound";
          }
        }
      }
      this.props = this.props.filter((p) => !p.remove);
    }

    _spawnWagonSmoke(dt, rate) {
      const wp = this._project(0, WAGON_Z);
      const wh = this._wagonDrawHeight();
      if (Math.random() < dt * rate) {
        this.particles.push({
          sprite: Math.random() < 0.65 ? "smoke" : "smoke2",
          x: wp.x + 14 + (Math.random() - 0.5) * 10,
          y: wp.y - wh * 0.96,
          vx: (Math.random() - 0.5) * 32,
          vy: -36 - Math.random() * 24,
          r: 13 + Math.random() * 9,
          rot: (Math.random() - 0.5) * 0.8,
          vr: (Math.random() - 0.5) * 0.7,
          life: 1.25,
          maxLife: 1.25,
          color: "rgba(238,229,207,0.75)"
        });
      }
      // Dezentes Kupferstich-Dampf-/Staub-Kissen direkt unter den Achsen & Rädern
      if (Math.random() < dt * (rate * 2.1)) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.particles.push({
          sprite: "smoke",
          x: wp.x + side * (wh * 0.24 + Math.random() * 14),
          y: wp.y - 2 + Math.random() * 6,
          vx: side * (16 + Math.random() * 24),
          vy: 4 + Math.random() * 12,
          r: 10 + Math.random() * 8,
          rot: Math.random() * Math.PI * 2,
          vr: side * (0.4 + Math.random() * 0.5),
          life: 0.78 + Math.random() * 0.25,
          maxLife: 1.03,
          color: "rgba(214,202,174,0.48)",
          alphaScale: 0.58
        });
      }
    }

    _updateParticles(dt) {
      for (const p of this.particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.rot !== undefined && p.vr) p.rot += p.vr * dt;
        p.life -= dt;
      }
      this.particles = this.particles.filter((p) => p.life > 0);
    }

    _updatePopups(dt) {
      for (const p of this.popups) {
        p.y -= 48 * dt;
        p.life -= dt;
      }
      this.popups = this.popups.filter((p) => p.life > 0);
    }

    _wagonDrawHeight() {
      return Math.min(this.h * 0.3, 196);
    }

    _goatDrawHeight() {
      return Math.min(this.h * 0.25, 162);
    }

    // ================= RENDERING =================
    _render() {
      const ctx = this.ctx;
      ctx.save();

      if (this.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      }

      this._drawBackgroundLayers(ctx);
      this._drawGroundAndTracks(ctx);

      // Props hinter dem Zug (noch weit weg)
      const sortedProps = [...this.props].sort((a, b) => a.z - b.z);
      for (const prop of sortedProps) {
        if (prop.z < WAGON_Z) this._drawProp(ctx, prop);
      }

      // Steinbogen / Tunnelportal direkt hinter dem Waggon
      this._drawTunnelArch(ctx);
      this._drawWagon(ctx);

      // Props & Entities von hinten nach vorne
      const renderables = [
        ...sortedProps.filter((p) => p.z >= WAGON_Z).map((p) => ({ kind: "prop", z: p.z, data: p })),
        ...this.entities.map((e) => ({ kind: "entity", z: e.z, data: e }))
      ].sort((a, b) => a.z - b.z);

      for (const r of renderables) {
        if (r.z < PLAYER_Z) {
          if (r.kind === "prop") this._drawProp(ctx, r.data);
          else this._drawEntity(ctx, r.data);
        }
      }

      this._drawRope(ctx);
      this._drawGoat(ctx);

      for (const r of renderables) {
        if (r.z >= PLAYER_Z) {
          if (r.kind === "prop") this._drawProp(ctx, r.data);
          else this._drawEntity(ctx, r.data);
        }
      }

      this._drawParticles(ctx);
      if (this.mode === "finale" || this.mode === "ended") {
        this._drawFinaleHead(ctx);
      }
      this._drawPopups(ctx);
      ctx.restore();
    }

    _drawBackgroundLayers(ctx) {
      const horizonY = this._horizonY();
      const parallax = -this.goat.laneX;

      // Layer 1: Himmel (layer_1.webp)
      if (this.images.sky) {
        const img = this.images.sky;
        const scale = Math.max(this.w / img.width, (horizonY + 26) / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = (this.w - dw) * 0.5 + parallax * 8;
        const dy = horizonY + 8 - dh;
        ctx.drawImage(img, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = "#b7b9a7";
        ctx.fillRect(0, 0, this.w, horizonY + 6);
      }

      // Layer 2: Ferne Berge / Alb (layer_2.webp)
      if (this.images.hillsFar) {
        const img = this.images.hillsFar;
        const targetW = Math.max(this.w * 1.12, 820);
        const dw = targetW;
        const dh = (img.height / img.width) * dw;
        const dx = (this.w - dw) * 0.5 + parallax * 16;
        const dy = horizonY + dh * 0.08 - dh;
        ctx.drawImage(img, dx, dy, dw, dh);
      }

      // Layer 3: Nähere Hügel & Dorf (layer_3.webp) — ragt weich über den Horizont hinaus
      if (this.images.hillsMid) {
        const img = this.images.hillsMid;
        const targetW = Math.max(this.w * 1.18, 900);
        const dw = targetW;
        const dh = (img.height / img.width) * dw;
        const dx = (this.w - dw) * 0.5 + parallax * 28;
        const dy = horizonY + dh * 0.16 - dh;
        ctx.drawImage(img, dx, dy, dw, dh);
      }
    }

    _drawGroundAndTracks(ctx) {
      const horizonY = this._horizonY();
      const frac = this.trackScroll % 1;
      const baseTie = Math.floor(this.trackScroll);
      const numTies = 13;
      const zStart = 0.08;
      const zSpan = 1.08;
      const parallax = -this.goat.laneX;
      const ridgeY = (x) =>
        horizonY - 6 +
        Math.sin((x - parallax * 28) * 0.011) * 5.5 +
        Math.cos((x - parallax * 28) * 0.029) * 2.8;

      // Perspektivisch gekoppelte Bodenbänder: jede Texturzeile klebt 1:1 an ihrer Schwelle!
      const drawPerspectiveTiled = (img, lLeft, lRight, tileScaleX = 1.0, alpha = 1.0) => {
        if (!img) return;
        const iw = img.width;
        const ih = img.height;
        const bandCount = 6; // Anzahl Textur-Streifen pro Bildhöhe
        const bandSrcH = ih / bandCount;
        ctx.save();
        ctx.globalAlpha = alpha;
        for (let i = -1; i < numTies + 1; i++) {
          const z0 = Math.max(0.02, zStart + ((i + frac) / numTies) * zSpan);
          const z1 = zStart + ((i + 1 + frac) / numTies) * zSpan;
          if (z1 <= 0.02) continue;
          const pL0 = this._project(lLeft, z0);
          const pR0 = this._project(lRight, z0);
          const pL1 = this._project(lLeft, z1);
          const pR1 = this._project(lRight, z1);
          const y0 = pL0.y;
          const y1 = pL1.y;
          const h = y1 - y0 + 1.2;
          if (h <= 0.4) continue;

          // Stabiler Index, damit exakt dieselben Steine/Gräser mitwandern!
          const bandIdx = (((i - baseTie) % bandCount) + bandCount) % bandCount;
          const sy = bandIdx * bandSrcH;
          const w0 = pR0.x - pL0.x;
          const w1 = pR1.x - pL1.x;
          const drawX = Math.min(pL0.x, pL1.x);
          const drawW = Math.max(w0, w1);

          // Leichtes Trapeze-Clipping damit die Ränder sauber perspektivisch bleiben
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(pL0.x, y0);
          ctx.lineTo(pR0.x, y0);
          ctx.lineTo(pR1.x, y1 + 1.2);
          ctx.lineTo(pL1.x, y1 + 1.2);
          ctx.closePath();
          ctx.clip();

          // Horizontal ggf. mehrfach kacheln bei breiten Flächen (Wiese)
          const tileW = drawW / Math.max(1, tileScaleX);
          for (let tx = drawX; tx < drawX + drawW; tx += tileW) {
            ctx.drawImage(img, 0, sy, iw, bandSrcH, tx, y0, tileW + 1, h);
          }
          ctx.restore();
        }
        ctx.restore();
      };

      // Wiesen-Hintergrund mit welliger organischer Hügelkante statt geradem Schnitt!
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-10, this.h + 10);
      for (let x = -10; x <= this.w + 20; x += 18) {
        ctx.lineTo(x, ridgeY(x));
      }
      ctx.lineTo(this.w + 20, this.h + 10);
      ctx.closePath();
      ctx.clip();

      ctx.fillStyle = "#7a8d68";
      ctx.fillRect(0, horizonY - 12, this.w, this.h - horizonY + 24);
      // Wiese exakt synchron zu den Schwellen
      drawPerspectiveTiled(this.images.grass, -4.5, 4.5, 4, 1.0);

      // Seitliche Wege & mittleres Schotterbett (exakt gleich schnell wie die Schwellen!)
      const drawSoftTrapezoid = (lLeft, lRight, tint) => {
        const pads = [0.16, 0.08, 0.0];
        pads.forEach((pad, idx) => {
          const alpha = idx === 2 ? 1.0 : idx === 1 ? 0.45 : 0.2;
          drawPerspectiveTiled(this.images.stones, lLeft - pad, lRight + pad, lRight - lLeft > 2 ? 2 : 1, alpha);

          const fl = this._project(lLeft - pad, 0.04);
          const fr = this._project(lRight + pad, 0.04);
          const nl = this._project(lLeft - pad, 1.18);
          const nr = this._project(lRight + pad, 1.18);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo(fl.x, fl.y);
          ctx.lineTo(fr.x, fr.y);
          ctx.lineTo(nr.x, nr.y);
          ctx.lineTo(nl.x, nl.y);
          ctx.closePath();
          ctx.fillStyle = tint;
          ctx.fill();
          ctx.restore();
        });
      };

      // Breite, natürlich auslaufende Schotter- & Erdwege
      drawSoftTrapezoid(-1.6, 1.6, "rgba(182, 168, 134, 0.32)");
      drawSoftTrapezoid(-0.56, 0.56, "rgba(116, 102, 82, 0.3)");

      // Einzelne gestochen scharfe Kupferstich-Holzschwellen (sleeper.webp) in exakter Perspektive
      const sleeperImg = this.images.sleeper;
      for (let i = 0; i < numTies; i++) {
        const z = 0.08 + ((i + frac) / numTies) * 1.08;
        const pL = this._project(-0.5, z);
        const pR = this._project(0.5, z);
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

      // Geschmiedete Metall-Schienen im Kupferstich-Stil sauber über den Holzschwellen
      const drawRail = (offset) => {
        const f = this._project(offset, 0.04);
        const n = this._project(offset, 1.18);

        // Dezenter dunkler Schienen-Schatten
        ctx.strokeStyle = "rgba(24, 18, 12, 0.45)";
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(f.x + 1, f.y + 1);
        ctx.lineTo(n.x + 2, n.y + 2);
        ctx.stroke();

        // Kräftige Sepia-Tusche-Kontur
        ctx.strokeStyle = "#241c15";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();

        // Gealterter Stahlkörper
        ctx.strokeStyle = "#8a8f89";
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();

        // Heller Glanzstrich oben auf der Schiene
        ctx.strokeStyle = "#d9d8c9";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(f.x - 0.6, f.y);
        ctx.lineTo(n.x - 1, n.y);
        ctx.stroke();
      };
      drawRail(-0.34);
      drawRail(0.34);

      // Organische Grasbüschel entlang der Wegränder, damit nichts abgeschnitten wirkt
      const tuftRows = 14;
      ctx.fillStyle = "rgba(92, 114, 72, 0.55)";
      for (let i = 0; i < tuftRows; i++) {
        const z = 0.14 + ((i + frac) / tuftRows) * 1.02;
        for (const side of [-1, 1]) {
          const tPos = this._project(side * (1.55 + Math.sin(i * 3.7) * 0.16), z);
          const rw = 16 * tPos.scale;
          const rh = 7 * tPos.scale;
          ctx.beginPath();
          ctx.ellipse(tPos.x, tPos.y, rw, rh, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Weiche Horizont-Verblendung
      const blendH = this.h * 0.12;
      const horizonBlend = ctx.createLinearGradient(0, horizonY - 18, 0, horizonY + blendH);
      horizonBlend.addColorStop(0, "rgba(138, 148, 98, 0.82)");
      horizonBlend.addColorStop(0.32, "rgba(154, 160, 114, 0.42)");
      horizonBlend.addColorStop(1, "rgba(154, 160, 114, 0)");
      ctx.fillStyle = horizonBlend;
      ctx.fillRect(0, horizonY - 18, this.w, blendH + 18);

      ctx.restore();

      // Echte Kupferstich-Grasnaht & Wiesenpolster nur links/rechts (Mitte fürs Gleis frei!)
      this._drawHorizonGrass(ctx, ridgeY, parallax);
    }

    _drawHorizonGrass(ctx, ridgeY, parallax) {
      const horizonY = this._horizonY();
      const phaseShift = parallax * 28;
      // Aussparung rund ums Gleis in der Mitte, damit die Bahn sauber auf den Schienen fährt
      const trackHalfGap = Math.max(46, Math.min(92, this.w * 0.075));
      const cx = this.w * 0.5;
      ctx.save();

      // Feine Grasblende links & rechts vom Gleis (weich zur Gleismitte hin ausgeblendet)
      const hGrass = this.images.horizonGrass;
      if (hGrass) {
        const dh = 40;
        const tileW = (hGrass.width / hGrass.height) * dh;
        const startX = -tileW + ((phaseShift % tileW) + tileW) % tileW;
        const dy = horizonY - dh * 0.56;

        // Clip: nur linke und rechte Wiesenhälfte, Mitte fürs Gleis frei lassen
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, Math.max(0, cx - trackHalfGap * 0.85), this.h);
        ctx.rect(cx + trackHalfGap * 0.85, 0, this.w, this.h);
        ctx.clip();

        let idx = 0;
        for (let x = startX - tileW; x < this.w + tileW; x += tileW - 4) {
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

      // Kleine Wiesenpolster (meadow_mound) dezent entlang der Naht
      const mound = this.images.meadowMound;
      if (mound) {
        const spots = [
          { x: 0.08, s: 1.0, flip: false },
          { x: 0.25, s: 0.85, flip: true },
          { x: 0.75, s: 0.85, flip: false },
          { x: 0.92, s: 1.05, flip: true }
        ];
        for (const sp of spots) {
          const sx = sp.x * this.w + phaseShift * 1.05;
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

      // Dezente kleine Grasbüschel (grass_tuft) links & rechts neben dem Horizont
      const tuft = this.images.grassTuft;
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
          const sx = ts.x * this.w + phaseShift * 1.08;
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

    _drawProp(ctx, prop) {
      const img = this.images[prop.kind];
      if (!img) return;
      // Weit genug seitlich platzieren, damit kein Baum/Mast aus dem breiten Tunnelportal ragt
      const laneOff =
        prop.kind === "station_shed" ? prop.side * 3.55 :
        prop.kind === "berries" || prop.kind === "meadowMound" ? prop.side * 2.95 :
        prop.kind === "grassTuft" ? prop.side * 2.75 :
        prop.side * 3.3;
      const p = this._project(laneOff, prop.z);
      const baseH =
        prop.kind === "pole" ? 430 :
        prop.kind === "pine" ? 440 :
        prop.kind === "station_shed" ? 460 :
        prop.kind === "meadowMound" ? 96 :
        prop.kind === "grassTuft" ? 132 :
        155;
      const dh = baseH * p.scale;
      const dw = (img.width / img.height) * dh;
      const fadeIn = Math.max(0, Math.min(1, (prop.z - 0.26) / 0.1));

      ctx.save();
      ctx.globalAlpha = fadeIn;
      if (prop.side > 0 && prop.kind === "station_shed") {
        ctx.translate(p.x, p.y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, -dw * 0.5, -dh + 10 * p.scale, dw, dh);
      } else {
        ctx.drawImage(img, p.x - dw * 0.5, p.y - dh + 10 * p.scale, dw, dh);
      }
      ctx.restore();
    }

    _drawTunnelArch(ctx) {
      const p = this._project(0, 0.14);
      const wh = this._wagonDrawHeight();
      const archW = wh * 1.88;
      const archH = wh * 1.12;
      const img = this.images.tunnelArch;

      ctx.save();
      ctx.translate(p.x, p.y + 8);

      if (img) {
        const dw = (img.width / img.height) * archH;
        // Dunkler Kern bleibt sauber innerhalb der Steinbogen-Unterkante
        ctx.fillStyle = "rgba(30, 23, 16, 0.85)";
        ctx.beginPath();
        ctx.ellipse(0, -archH * 0.22, dw * 0.23, archH * 0.34, 0, Math.PI, 0);
        ctx.lineTo(dw * 0.23, -archH * 0.02);
        ctx.lineTo(-dw * 0.23, -archH * 0.02);
        ctx.closePath();
        ctx.fill();

        ctx.drawImage(img, -dw * 0.5, -archH + 10, dw, archH);
        ctx.restore();
        return;
      }

      // Sandstein-Mauerwerk mit Kupferstich-Umriss (fügt sich direkt in layer_3 ein)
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

      // Moos-/Graskrone oben auf dem Portal
      ctx.fillStyle = "#6e825a";
      ctx.beginPath();
      ctx.moveTo(-wallW - 4, -archH * 0.66);
      ctx.quadraticCurveTo(-wallW * 0.45, -archH * 0.94, 0, -archH * 0.9);
      ctx.quadraticCurveTo(wallW * 0.45, -archH * 0.94, wallW + 4, -archH * 0.66);
      ctx.quadraticCurveTo(0, -archH * 0.78, -wallW - 4, -archH * 0.66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gewölbter Steinbogen (Keilsteine)
      const outerR = archW * 0.38;
      const innerR = archW * 0.29;
      const springY = -archH * 0.3;

      ctx.fillStyle = "#c9bca0";
      ctx.beginPath();
      ctx.arc(0, springY, outerR, Math.PI, 0);
      ctx.lineTo(outerR, 6);
      ctx.lineTo(innerR, 6);
      ctx.lineTo(innerR, springY);
      ctx.arc(0, springY, innerR, 0, Math.PI, true);
      ctx.lineTo(-innerR, 6);
      ctx.lineTo(-outerR, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Einzelne Fugen im Bogen
      ctx.strokeStyle = "rgba(36, 28, 21, 0.55)";
      ctx.lineWidth = 1.4;
      for (let i = 1; i < 8; i++) {
        const a = Math.PI + (i / 8) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * innerR, springY + Math.sin(a) * innerR);
        ctx.lineTo(Math.cos(a) * outerR, springY + Math.sin(a) * outerR);
        ctx.stroke();
      }

      // Tief dunkle Tunnelöffnung hinter dem Zug
      ctx.fillStyle = "#221a14";
      ctx.beginPath();
      ctx.moveTo(-innerR, 6);
      ctx.lineTo(-innerR, springY);
      ctx.arc(0, springY, innerR, Math.PI, 0);
      ctx.lineTo(innerR, 6);
      ctx.closePath();
      ctx.fill();

      // Dezente Tiefe/Schraffur am Tunnelrand
      ctx.strokeStyle = "rgba(232, 222, 197, 0.16)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, springY, innerR - 3, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      ctx.restore();
    }

    _farmerWindowMetrics() {
      const p = this._project(0, WAGON_Z);
      const bob = Math.sin(this.worldTime * 16) * 1.8;
      const dh = this._wagonDrawHeight();
      const wagonImg = this.images.wagon;
      const dw = wagonImg ? (wagonImg.width / wagonImg.height) * dh : dh;
      // Fensteröffnung in railway.webp (exakt ausgemessen)
      return {
        x: p.x,
        y: p.y + bob,
        winX: -dw * 0.088,
        winY: -dh * 0.728 + 6,
        winW: dw * 0.176,
        winH: dh * 0.196,
        dh,
        dw
      };
    }

    _triggerFarmerPeek(dur = 3.4) {
      this.farmer.active = true;
      this.farmer.timer = 0;
      this.farmer.dur = dur;
      this.farmer.smokeTimer = 0.25;
      this.farmer.nextIn = 7.5 + Math.random() * 4.5;
    }

    _updateFarmer(dt) {
      const f = this.farmer;
      if (!f.active) {
        f.nextIn -= dt;
        if (f.nextIn <= 0) {
          this._triggerFarmerPeek(3.2 + Math.random() * 1.1);
          if (this.mode === "playing") {
            this.sound.playWhistle(false);
          }
        }
        return;
      }

      f.timer += dt;
      // Rauch aus der Pfeife (nur solange der Bauer sichtbar oben im Fenster steht)
      if (f.timer > 0.32 && f.timer < f.dur - 0.35) {
        f.smokeTimer -= dt;
        if (f.smokeTimer <= 0) {
          f.smokeTimer = 0.2 + Math.random() * 0.14;
          const m = this._farmerWindowMetrics();
          const farmerImg = this.images.farmer;
          if (farmerImg) {
            const fh = m.winH * 1.18;
            const fw = (farmerImg.width / farmerImg.height) * fh;
            const sway = Math.sin(f.timer * 7.5) * 0.12;
            const hop = Math.abs(Math.sin(f.timer * 7.5)) * 2.2;
            // Exakte Position des Pfeifenkopfs in farmer.webp: x ≈ 0.25, y ≈ 0.50
            const pipeLocalX = (0.25 - 0.5) * fw;
            const pipeLocalY = (0.50 - 0.5) * fh;
            const drawCenterY = m.y + m.winY + m.winH - fh * 0.34 - hop;
            const px = m.x + pipeLocalX * Math.cos(sway) - pipeLocalY * Math.sin(sway);
            const py = drawCenterY + pipeLocalX * Math.sin(sway) + pipeLocalY * Math.cos(sway);

            this.particles.push({
              sprite: Math.random() < 0.55 ? "smoke2" : "smoke",
              x: px - 4,
              y: py - 2,
              vx: -26 + (Math.random() - 0.5) * 14,
              vy: -32 - Math.random() * 18,
              r: 5 + Math.random() * 3.8,
              rot: (Math.random() - 0.5) * 0.7,
              vr: (Math.random() - 0.5) * 0.9,
              life: 0.9 + Math.random() * 0.28,
              maxLife: 1.18,
              alphaScale: 0.82
            });
          }
        }
      }

      if (f.timer >= f.dur) {
        f.active = false;
        f.nextIn = 5.5 + Math.random() * 4.5;
      }
    }

    _drawWagon(ctx) {
      const p = this._project(0, WAGON_Z);
      const bob = Math.sin(this.worldTime * 16) * 1.8;
      const dh = this._wagonDrawHeight();

      ctx.save();
      ctx.translate(p.x, p.y + bob);

      // Schatten
      ctx.fillStyle = "rgba(36,28,21,0.28)";
      ctx.beginPath();
      ctx.ellipse(0, 2, dh * 0.42, dh * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();

      const img = this.images.wagon;
      if (img) {
        const dw = (img.width / img.height) * dh;
        ctx.drawImage(img, -dw * 0.5, -dh + 6, dw, dh);

        // Bauer schaut ab und zu wippend aus dem Fenster
        const f = this.farmer;
        const fImg = this.images.farmer;
        if (f && f.active && fImg && this.mode !== "finale" && this.mode !== "ended") {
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
      ctx.restore();
    }

    _goatMotion() {
      // Karikaturhafte Galopp-Kurve (Squash & Stretch + Hüpfer + Hüft-Schwung)
      const p = this.goat.runPhase * Math.PI;
      const air = Math.abs(Math.sin(p));
      const alt = Math.sin(p * 0.5);
      const dir = alt >= 0 ? 1 : -1;

      const hopT = this.goat.hopTimer > 0 ? Math.sin(Math.min(1, this.goat.hopTimer / 0.58) * Math.PI) : 0;
      const hopOffset = hopT * 155;
      const boundY = air * 22;
      const totalY = boundY + hopOffset;

      // Volumen-erhaltendes Cartoon-Squash & Stretch
      const hitSquash = this.goat.flash > 0 ? 0.12 : 0;
      const scaleY = 0.87 + air * 0.2 + hopT * 0.18 - hitSquash;
      const scaleX = 1.13 - air * 0.19 - hopT * 0.12 + hitSquash;

      // Schwungvolles Seitwärts-Wiegen beim Galoppieren + Spurwechsel-Neigung
      const rock = alt * 0.125;
      const rot = this.goat.lean + rock;

      // Frame synchron zur Sprung-Phase
      let frameKey = "goat";
      if (hopT > 0.15) frameKey = dir < 0 ? "goatLeft" : "goatRight";
      else if (air > 0.38) frameKey = dir < 0 ? "goatLeft" : "goatRight";

      return { air, alt, dir, hopT, totalY, scaleX, scaleY, rot, frameKey };
    }

    _drawRope(ctx) {
      const wp = this._project(0, WAGON_Z);
      const wh = this._wagonDrawHeight();
      const wagonHookX = wp.x;
      const wagonHookY = wp.y - wh * 0.14;

      if (this.mode === "finale" || this.mode === "ended") {
        ctx.strokeStyle = "#5c4226";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(wagonHookX, wagonHookY);
        ctx.quadraticCurveTo(
          wagonHookX + Math.sin(this.worldTime * 8) * 14,
          wagonHookY + 42,
          wagonHookX + Math.sin(this.worldTime * 6) * 26,
          wagonHookY + 80
        );
        ctx.stroke();
        return;
      }

      const gp = this._project(this.goat.laneX, PLAYER_Z);
      const gh = this._goatDrawHeight();
      const m = this._goatMotion();
      // Seil exakt am roten Halsband verankern (folgt Squash/Stretch & Schwung!)
      const localCollarY = -gh * 0.67 * m.scaleY;
      const goatCollarX = gp.x + Math.sin(m.rot) * (-localCollarY);
      const goatCollarY = gp.y - m.totalY + localCollarY * Math.cos(m.rot);

      const midX = (wagonHookX + goatCollarX) * 0.5 + m.alt * 8;
      const midY = (wagonHookY + goatCollarY) * 0.5 + (20 - m.air * 12) + Math.sin(this.worldTime * 14) * 3;

      ctx.strokeStyle = "#241c15";
      ctx.lineWidth = 6.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(wagonHookX, wagonHookY);
      ctx.quadraticCurveTo(midX, midY, goatCollarX, goatCollarY);
      ctx.stroke();

      ctx.strokeStyle = "#c69a49";
      ctx.lineWidth = 2.8;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(wagonHookX, wagonHookY);
      ctx.quadraticCurveTo(midX, midY, goatCollarX, goatCollarY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    _drawGoat(ctx) {
      const p = this._project(this.goat.laneX, PLAYER_Z);
      const gh = this._goatDrawHeight();
      const m = this._goatMotion();

      // Schatten reagiert dynamisch auf Sprunghöhe & Squash
      const shadowScale = Math.max(0.38, 1.08 - m.totalY / 155);
      ctx.fillStyle = "rgba(36,28,21,0.32)";
      ctx.beginPath();
      ctx.ellipse(
        p.x,
        p.y + 4,
        gh * 0.28 * shadowScale * m.scaleX,
        gh * 0.068 * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Dezente Karikatur-Tempo-Striche beim Abheben
      if (this.mode === "playing" && m.air > 0.55) {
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

      if (this.goat.invuln > 0 && Math.floor(this.worldTime * 14) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }

      const img = this.images[m.frameKey] || this.images.goat;
      if (img) {
        const dw = (img.width / img.height) * gh;
        if (this.mode !== "finale" && this.mode !== "ended") {
          ctx.drawImage(img, -dw * 0.5, -gh + 6, dw, gh);
        } else {
          // Nur der Körper bleibt stehen, der Kopf fliegt im Finale voraus!
          const sy = img.height * 0.31;
          const sh = img.height - sy;
          const bodyH = gh * 0.69;
          ctx.drawImage(img, 0, sy, img.width, sh, -dw * 0.5, -bodyH + 6, dw, bodyH);
        }
      }

      if (this.goat.flash > 0) {
        ctx.fillStyle = "rgba(180, 60, 45, 0.32)";
        ctx.beginPath();
        ctx.arc(0, -gh * 0.45, gh * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _drawEntity(ctx, e) {
      const p = this._project(e.lane, e.z);
      // Sanft aus dem dunklen Tunnelbogen herausfaden (alle 3 Spuren)
      const tunnelFade = Math.max(0, Math.min(1, (e.z - 0.14) / 0.14));
      ctx.save();
      ctx.globalAlpha = tunnelFade;
      ctx.translate(p.x, p.y);

      if (e.type === "collect") {
        const isHay = e.kind === "hay";
        const floatY = isHay ? -42 * p.scale : Math.sin(e.bob) * 6 * p.scale - 34 * p.scale;
        ctx.translate(0, floatY);

        if (isHay) {
          // Kräftiger Schatten fürs rollende Heu
          ctx.fillStyle = "rgba(24,18,12,0.42)";
          ctx.beginPath();
          ctx.ellipse(0, 44 * p.scale, 64 * p.scale, 16 * p.scale, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Weicher, sanft pulsierender Gold-Schimmer statt harter runder Scheibe
          const pulse = 0.85 + Math.sin(this.worldTime * 6 + e.bob) * 0.15;
          const r = 56 * p.scale * pulse;
          const glow = ctx.createRadialGradient(0, 0, 4 * p.scale, 0, 0, r);
          glow.addColorStop(0, "rgba(255, 240, 178, 0.88)");
          glow.addColorStop(0.45, "rgba(232, 194, 96, 0.42)");
          glow.addColorStop(1, "rgba(232, 194, 96, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
        }

        const img = this.images[e.kind];
        if (img) {
          ctx.shadowColor = "rgba(248, 238, 208, 0.85)";
          ctx.shadowBlur = 10 * p.scale;
          if (isHay) {
            // Heuballen kräftiger, um 90° gedreht & rollend
            const dh = 136 * p.scale;
            const dw = (img.width / img.height) * dh;
            ctx.save();
            ctx.rotate(Math.PI * 0.5 + Math.sin(this.worldTime * 8 + e.z * 9) * 0.08);
            ctx.translate(0, Math.sin(this.worldTime * 11 + e.z * 12) * 3 * p.scale);
            ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          } else {
            // Brezel gut sichtbar mit klarem Kontrast
            const dh = 82 * p.scale;
            const dw = (img.width / img.height) * dh;
            ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
          }
          ctx.shadowBlur = 0;
        } else {
          ctx.font = `${Math.round(38 * p.scale)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("🔔", 0, 2);
        }
      } else {
        const isCask = e.kind === "cask";
        const shadowRx = (isCask ? 72 : e.kind === "buffer_stop" ? 72 : 60) * p.scale;
        ctx.fillStyle = "rgba(22,16,10,0.48)";
        ctx.beginPath();
        ctx.ellipse(0, 6 * p.scale, shadowRx, 18 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();

        const img = this.images[e.kind];
        if (img) {
          // Kräftiger Tiefenschatten hebt Hindernisse sauber vom Schotter ab
          ctx.shadowColor = "rgba(20, 14, 8, 0.55)";
          ctx.shadowBlur = 12 * p.scale;
          ctx.shadowOffsetY = 5 * p.scale;
          if (isCask) {
            // Fass deutlich größer, um 90° auf die Seite gedreht & rollend!
            const dh = 162 * p.scale;
            const dw = (img.width / img.height) * dh;
            ctx.save();
            ctx.translate(0, -dw * 0.42 + Math.sin(this.worldTime * 12 + e.z * 14) * 2 * p.scale);
            ctx.rotate(Math.PI * 0.5 + Math.sin(this.worldTime * 9 + e.z * 10) * 0.06);
            ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          } else {
            const dh = (e.kind === "buffer_stop" ? 190 : 152) * p.scale;
            const dw = (img.width / img.height) * dh;
            // Prellbock fest auf den Schienen verankern (kein Schweben!)
            const groundSink = e.kind === "buffer_stop" ? 26 * p.scale : 12 * p.scale;
            ctx.drawImage(img, -dw * 0.5, -dh + groundSink, dw, dh);
          }
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
        }
      }

      ctx.restore();
    }

    _drawFinaleHead(ctx) {
      const f = this.finale;
      const gp = this._project(this.goat.laneX, PLAYER_Z);
      const wp = this._project(0, WAGON_Z);
      const gh = this._goatDrawHeight();
      const wh = this._wagonDrawHeight();

      const u = Math.max(0, Math.min(1, (f.t - 0.12) / 0.7));
      const startY = gp.y - gh * 0.84;
      const endY = wp.y - wh * 0.58;
      const hx = gp.x + (wp.x - gp.x) * u;
      const hy = startY + (endY - startY) * u - Math.sin(u * Math.PI) * (this.h * 0.24);
      const hs = 1.0 - u * 0.42;

      const frames = ["goat", "goatLeft", "goat", "goatRight"];
      const frameKey =
        this.goat.hopTimer > 0.04
          ? "goatLeft"
          : frames[Math.floor(this.goat.runPhase) % frames.length];
      const img = this.images[frameKey] || this.images.goat;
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
          const a = this.worldTime * 5 + (i * Math.PI) / 2;
          ctx.fillStyle = "#241c15";
          ctx.font = "bold 16px Georgia, serif";
          ctx.textAlign = "center";
          ctx.fillText("✦", wp.x + Math.cos(a) * 28, endY - 22 + Math.sin(a) * 9);
        }
      }
    }

    _drawParticles(ctx) {
      for (const p of this.particles) {
        const t = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = t * (p.alphaScale || 1);
        const img = p.sprite && this.images[p.sprite];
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
      for (const p of this.popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.font = "bold 19px Georgia, serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#f2ebd6";
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }
    }

    _loop(ts) {
      if (!this.lastTime) this.lastTime = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTime) / 1000));
      this.lastTime = ts;
      this._update(dt);
      this._render();
      requestAnimationFrame((next) => this._loop(next));
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    window.game = new EisebahneRunner();
  });
})();
