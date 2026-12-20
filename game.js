/**
 * Auf de schwäbsche Eisebahne – Third-Person 2D Station-Runner
 * Spielzustand, Eingabe, Physik, faires Spawning & HUD.
 * Rendering liegt in renderer.js, Konstanten in config.js, Audio in audio.js.
 */
(function () {
  const CFG = window.EisebahneConfig;
  const {
    STATIONS,
    ASSET_MANIFEST,
    CORE_ASSETS,
    OBSTACLE_SPECS,
    HIGHSCORE_KEY,
    RUN_DISTANCE,
    PLAYER_Z,
    WAGON_Z,
    JUMP_DURATION,
    LANE_HOP_DURATION,
    JUMP_BUFFER_WINDOW,
    DUCK_DURATION,
    DUCK_BUFFER_WINDOW,
    HIT_QUOTES,
    GRANDMA_QUOTES,
    ROLLING_PIN_HIT_QUOTES,
    BICYCLIST_HIT_QUOTES,
    COLLECT_QUOTES
  } = CFG;

  class EisebahneRunner {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.sound = new window.SoundEngine();
      this.renderer = new window.EisebahneRenderer(this);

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

      // Assets & Preloading
      this.images = {};
      this.patterns = { grass: null, stones: null };
      this.assetsReady = false;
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
        jumpTimer: 0,
        laneHopTimer: 0,
        jumpBuffer: 0,
        duckTimer: 0,
        duckBuffer: 0,
        slideDustTimer: 0,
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
      this.bikeTimer = 8.5;
      this.lastOpenLanes = [-1, 0, 1];

      // Finale
      this.finale = { t: 0, won: false, impactDone: false, overlayShown: false };

      // Bauer schaut ab und zu wippend aus dem Waggon-Fenster und raucht Pfeife
      this.farmer = { active: false, timer: 0, dur: 3.6, nextIn: 2.6, smokeTimer: 0 };

      // Wütende Oma mit Nudelholz (zum Testen alle 15s)
      this.grandma = { active: false, timer: 0, dur: 2.25, thrown: false, nextIn: 6 };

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
      const coreSet = new Set(CORE_ASSETS);
      let coreRemaining = CORE_ASSETS.length;

      const markReady = () => {
        if (this.assetsReady) return;
        this.assetsReady = true;
        this.btnStart.disabled = false;
        this.btnStart.textContent = "Abfahrt!";
      };

      this.btnStart.disabled = true;
      this.btnStart.textContent = "Lade Kupferstich…";
      setTimeout(markReady, 2500);

      for (const [key, src] of Object.entries(ASSET_MANIFEST)) {
        const img = new Image();
        img.decoding = "async";
        const onDone = () => {
          if (coreSet.has(key)) {
            coreRemaining--;
            if (coreRemaining <= 0) markReady();
          }
        };
        img.onload = () => {
          this.images[key] = img;
          if (key === "grass" || key === "stones") {
            this.patterns[key] = this.ctx.createPattern(img, "repeat");
          }
          onDone();
        };
        img.onerror = onDone;
        img.src = src;
      }
    }

    _initProps() {
      const list = [];
      for (let i = 0; i < 6; i++) {
        const z = 0.28 + (i / 6) * 0.86;
        list.push({ kind: i % 3 === 0 ? "pole" : i % 2 === 0 ? "pine" : "berries", side: -1, z });
        list.push({ kind: i % 3 === 1 ? "pole" : i % 2 === 0 ? "pine" : "berries", side: 1, z: z + 0.06 });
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
      // Auf schmalen Smartphones etwas enger spreizen, damit Außenspuren nicht abgeschnitten werden
      const baseSpread = this.w < 520 ? this.w * 0.24 : Math.min(this.w * 0.31, 250);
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
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && this.mode === "playing") {
          this.togglePause();
        }
      });
      window.addEventListener("blur", () => {
        if (this.mode === "playing") {
          this.togglePause();
        }
      });

      this.btnStart.addEventListener("click", () => this.startGame());
      this.btnRestart.addEventListener("click", () => this.startGame());
      this.btnRestartPause.addEventListener("click", () => this.startGame());

      const toggleMute = (e) => {
        if (e && e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        this.sound.toggleMute();
        this._syncMuteButtons();
      };
      this.btnMute.addEventListener("click", toggleMute);
      this.btnStartMute.addEventListener("click", toggleMute);
      this.btnPause.addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        this.togglePause();
      });
      this.btnResume.addEventListener("click", () => this.togglePause());

      window.addEventListener("keydown", (e) => {
        if (e.repeat) return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          if (this.mode === "playing") this.shiftLane(-1);
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          if (this.mode === "playing") this.shiftLane(1);
        } else if (e.code === "ArrowUp" || e.code === "KeyW") {
          e.preventDefault();
          if (this.mode === "playing") this.hop();
        } else if (e.code === "ArrowDown" || e.code === "KeyS") {
          e.preventDefault();
          if (this.mode === "playing") this.duck();
        } else if (e.code === "Space" || e.code === "Enter") {
          if (this.mode === "title" || this.mode === "ended") {
            if (!this.btnStart.disabled || this.mode === "ended") {
              e.preventDefault();
              this.startGame();
            }
          } else if (this.mode === "paused") {
            e.preventDefault();
            this.togglePause();
          } else if (this.mode === "playing") {
            e.preventDefault();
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
        } else if (!this.touchMoved && dy > 32) {
          this.duck();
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
      this.goat.jumpTimer = 0;
      this.goat.laneHopTimer = 0;
      this.goat.jumpBuffer = 0;
      this.goat.duckTimer = 0;
      this.goat.duckBuffer = 0;
      this.goat.slideDustTimer = 0;
      this.goat.invuln = 0;
      this.goat.flash = 0;

      // Oma zum Testen: erstes Mal nach ~6s, danach alle 15s
      this.grandma.active = false;
      this.grandma.timer = 0;
      this.grandma.thrown = false;
      this.grandma.nextIn = 6;

      this.entities = [];
      this.particles = [];
      this.popups = [];
      this.props = this._initProps();
      this.spawnTimer = 0.85;
      this.collectTimer = 0.55;
      this.bikeTimer = 8.5;
      this.lastOpenLanes = [-1, 0, 1];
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
      // Spurwechsel-Hüpfer getrennt vom echten Sprung: bricht Sprünge nicht ab und gibt keine Sprung-Immunität
      if (this.goat.jumpTimer <= 0) {
        this.goat.laneHopTimer = LANE_HOP_DURATION;
      }
      this.sound.playShift();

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
      if (this.goat.jumpTimer <= 0.02) {
        this._executeJump();
      } else {
        // Jump-Buffering für reaktionsschnelles Landen-und-sofort-Springen
        this.goat.jumpBuffer = JUMP_BUFFER_WINDOW;
      }
    }

    _executeJump() {
      this.goat.jumpTimer = JUMP_DURATION;
      this.goat.laneHopTimer = 0;
      this.goat.duckTimer = 0;
      this.goat.jumpBuffer = 0;
      this.sound.playHop();
    }

    duck() {
      // Fast-Fall: wenn man in der Luft runterdrückt, sofort abducken!
      if (this.goat.duckTimer <= 0.08 || this.goat.jumpTimer > 0) {
        this._executeDuck();
      } else {
        this.goat.duckBuffer = DUCK_BUFFER_WINDOW;
      }
    }

    _executeDuck() {
      this.goat.jumpTimer = 0;
      this.goat.laneHopTimer = 0;
      this.goat.duckTimer = DUCK_DURATION;
      this.goat.duckBuffer = 0;
      this.goat.slideDustTimer = 0;
      this.sound.playDuck();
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
      const count = Math.random() < doubleChance ? 2 : 1;

      // Garantiere mindestens eine erreichbare freie Spur (max. 1 Spurwechsel entfernt von vorheriger freier Spur)
      const reachableOpen = [-1, 0, 1].filter((lane) =>
        this.lastOpenLanes.some((prevOpen) => Math.abs(lane - prevOpen) <= 1)
      );
      const guaranteedOpen = reachableOpen[Math.floor(Math.random() * reachableOpen.length)];

      // Vermeide Überschneidung mit frisch gespawnten Sammelobjekten
      const collectBusy = new Set(
        this.entities.filter((e) => e.type === "collect" && e.z < 0.32).map((e) => e.lane)
      );
      const candidates = [-1, 0, 1].filter((l) => l !== guaranteedOpen && !collectBusy.has(l));
      if (candidates.length === 0) return;

      // Mischen
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }

      const chosen = candidates.slice(0, Math.min(count, candidates.length));
      const blocked = new Set(chosen);
      this.lastOpenLanes = [-1, 0, 1].filter((l) => !blocked.has(l));

      for (const lane of chosen) {
        const r = Math.random();
        let kind;
        if (lane === 0) {
          kind = r < 0.45 ? "buffer_stop" : r < 0.76 ? "cask" : "suitcase";
        } else {
          kind = r < 0.44 ? "cask" : r < 0.84 ? "suitcase" : "buffer_stop";
        }
        this.entities.push({ type: "obstacle", kind, lane, z: 0.14, hit: false });
      }
    }

    spawnBicyclist(forcedLane = null) {
      // Opa auf dem E-Bike fährt AUSSCHLIESSLICH links (-1) oder rechts (+1), niemals in der Mitte (0)!
      const outerLanes = [-1, 1];
      const busyOuter = new Set(
        this.entities.filter((e) => e.z < 0.42 && e.lane !== 0).map((e) => e.lane)
      );
      const freeOuter = outerLanes.filter((l) => !busyOuter.has(l));
      const lane =
        forcedLane === -1 || forcedLane === 1
          ? forcedLane
          : freeOuter.length
            ? freeOuter[Math.floor(Math.random() * freeOuter.length)]
            : outerLanes[Math.floor(Math.random() * 2)];

      this.entities.push({
        type: "obstacle",
        kind: "bicyclist",
        lane,
        z: 0.14,
        pedalPhase: Math.random() * Math.PI * 2,
        dustTimer: 0.08,
        hit: false
      });

      // Faire Vorwarnung per Fahrradklingel + kurz Luft auf der Mittelspur lassen
      this.sound.playBikeBell();
      this.lastOpenLanes = [0, -lane];
      this.spawnTimer = Math.max(this.spawnTimer, 0.72);
    }

    _spawnCollectible() {
      // Niemals direkt auf ein Hindernis spawnen
      const busy = new Set(this.entities.filter((e) => e.type === "obstacle" && e.z < 0.44).map((e) => e.lane));
      const free = [-1, 0, 1].filter((l) => !busy.has(l));
      if (free.length === 0) return;

      const lane = free[Math.floor(Math.random() * free.length)];
      const r = Math.random();
      let kind = "hay";
      if (this.lives < 3 && r < 0.14) kind = "bell";
      else if (r < 0.46) kind = "brezel";

      this.entities.push({ type: "collect", kind, lane, z: 0.14, collected: false, bob: Math.random() * Math.PI * 2 });
    }

    _addPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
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
      this.trackScroll += zSpeed * (13 / 1.08) * dt;
      this.distance += this.speed * dt;
      this._updateProps(zSpeed * dt);
      this._spawnWagonSmoke(dt, 5.2);
      this._updateGrandma(dt);
      this._updateFarmer(dt);

      // Stationen
      for (let i = STATIONS.length - 1; i >= 0; i--) {
        if (progress >= STATIONS[i].progress && i > this.stationIndex) {
          this.stationIndex = i;
          if (i < STATIONS.length - 1) {
            this._showStationBanner(STATIONS[i]);
            this.sound.playStation();
            this._triggerFarmerPeek(3.8);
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

      if (this.goat.jumpTimer > 0) {
        this.goat.jumpTimer = Math.max(0, this.goat.jumpTimer - dt);
      }
      if (this.goat.laneHopTimer > 0) {
        this.goat.laneHopTimer = Math.max(0, this.goat.laneHopTimer - dt);
      }
      if (this.goat.duckTimer > 0) {
        this.goat.duckTimer = Math.max(0, this.goat.duckTimer - dt);
        this.goat.slideDustTimer -= dt;
        if (this.goat.slideDustTimer <= 0) {
          this.goat.slideDustTimer = 0.065;
          const gpSlide = this._project(this.goat.laneX, PLAYER_Z);
          for (const s of [-1, 1]) {
            this.particles.push({
              x: gpSlide.x + s * (16 + Math.random() * 8),
              y: gpSlide.y + 4,
              vx: s * (28 + Math.random() * 24),
              vy: -8 - Math.random() * 14,
              r: 4 + Math.random() * 3.5,
              life: 0.3,
              maxLife: 0.3,
              color: "rgba(218, 205, 172, 0.8)"
            });
          }
        }
      }
      if (this.goat.jumpBuffer > 0) {
        this.goat.jumpBuffer = Math.max(0, this.goat.jumpBuffer - dt);
        if (this.goat.jumpTimer <= 0.02) {
          this._executeJump();
        }
      }
      if (this.goat.duckBuffer > 0) {
        this.goat.duckBuffer = Math.max(0, this.goat.duckBuffer - dt);
        if (this.goat.duckTimer <= 0.04) {
          this._executeDuck();
        }
      }

      const stepIdx = Math.floor(this.goat.runPhase) % 4;
      if (stepIdx !== this.goat.lastStepIdx) {
        this.goat.lastStepIdx = stepIdx;
        if ((stepIdx === 1 || stepIdx === 3) && this.goat.jumpTimer <= 0.02) {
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

      // E-Bike-Opa auf den Seitenwegen (nur -1 / +1, nie in der Mitte)
      this.bikeTimer -= dt;
      if (this.bikeTimer <= 0) {
        this.spawnBicyclist();
        this.bikeTimer = Math.max(8.5, 13.5 - progress * 4.5) + Math.random() * 3.5;
      }

      // Entities bewegen & Kollision
      const gp = this._project(this.goat.laneX, PLAYER_Z);
      for (const e of this.entities) {
        const speedMult =
          e.kind === "bicyclist" ? 1.38 :
          e.type === "high_obstacle" ? 1.06 :
          1.0;
        e.z += zSpeed * speedMult * dt;
        if (e.bob !== undefined) e.bob += dt * 5;
        if (e.rot !== undefined) e.rot += dt * 16;
        if (e.pedalPhase !== undefined) {
          e.pedalPhase += dt * (12.5 + progress * 3.5);
          e.dustTimer -= dt;
          if (e.dustTimer <= 0 && e.z > 0.25 && e.z < 1.08) {
            e.dustTimer = 0.08;
            const bp = this._project(e.lane, e.z);
            this.particles.push({
              x: bp.x + (Math.random() - 0.5) * 14 * bp.scale,
              y: bp.y + 4 * bp.scale,
              vx: (Math.random() - 0.5) * 28,
              vy: -10 - Math.random() * 14,
              r: (3 + Math.random() * 3) * bp.scale,
              life: 0.28,
              maxLife: 0.28,
              color: "rgba(206, 194, 162, 0.72)"
            });
          }
        }

        const dz = Math.abs(e.z - PLAYER_Z);
        const sameLane = Math.abs(this.goat.laneX - e.lane) < 0.44;

        if (e.type === "high_obstacle" && !e.hit && sameLane && dz < 0.072) {
          e.hit = true;
          if (this.goat.duckTimer > 0.05) {
            this.score += 20;
            this.sound.playCollect("pretzel");
            this._addPopup(gp.x, gp.y - 96, "Duck! +20", "#2f5734");
            for (let i = 0; i < 6; i++) {
              this.particles.push({
                x: gp.x + (Math.random() - 0.5) * 32,
                y: gp.y - 46,
                vx: (Math.random() - 0.5) * 120,
                vy: -30 - Math.random() * 50,
                r: 3 + Math.random() * 3,
                life: 0.4,
                maxLife: 0.4,
                color: "#e8dec5"
              });
            }
            continue;
          }
          if (this.goat.invuln <= 0) {
            this.lives--;
            this.goat.invuln = 1.25;
            this.goat.flash = 0.35;
            this.shake = 13;
            this.sound.playBonk();
            const q = ROLLING_PIN_HIT_QUOTES[Math.floor(Math.random() * ROLLING_PIN_HIT_QUOTES.length)];
            this._addPopup(gp.x, gp.y - 118, q, "#9b4333");
            if (this.lives <= 0) {
              this._triggerFinale(false);
              return;
            }
          }
        }

        if (e.type === "collect" && !e.collected && sameLane && dz < 0.085) {
          e.collected = true;
          this.itemsCollected++;
          const pts = e.kind === "bell" ? 30 : e.kind === "brezel" ? 25 : 10;
          this.score += pts;
          if (e.kind === "bell" && this.lives < 3) this.lives++;
          this.sound.playCollect(e.kind === "brezel" ? "pretzel" : e.kind);
          const q = COLLECT_QUOTES[e.kind];
          this._addPopup(gp.x, gp.y - 108, q[Math.random() < 0.6 ? 0 : 1], e.kind === "bell" ? "#9b4333" : "#2f5734");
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

        const spec = e.type === "obstacle" ? OBSTACLE_SPECS[e.kind] || { jumpable: true, dzHit: 0.068 } : null;
        if (e.type === "obstacle" && !e.hit && sameLane && dz < spec.dzHit) {
          e.hit = true;
          const isJumping = this.goat.jumpTimer > 0.08;

          // Nur überspringbare Hindernisse (Fass, Koffer) lassen sich per Sprung überwinden
          if (isJumping && spec.jumpable) {
            this.score += 15;
            this.sound.playCollect("pretzel");
            this._addPopup(gp.x, gp.y - 122, "Hopp! +15", "#2f5734");
            continue;
          }

          if (this.goat.invuln <= 0) {
            this.lives--;
            this.goat.invuln = 1.25;
            this.goat.flash = 0.35;
            this.shake = 12;
            if (e.kind === "bicyclist") this.sound.playBikeBell();
            this.sound.playHit();
            const q =
              e.kind === "bicyclist"
                ? BICYCLIST_HIT_QUOTES[Math.floor(Math.random() * BICYCLIST_HIT_QUOTES.length)]
                : isJumping && !spec.jumpable
                  ? "Zu hoch!"
                  : HIT_QUOTES[Math.floor(Math.random() * HIT_QUOTES.length)];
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

    _farmerWindowMetrics() {
      const p = this._project(0, WAGON_Z);
      const bob = Math.sin(this.worldTime * 16) * 1.8;
      const dh = this._wagonDrawHeight();
      const wagonImg = this.images.wagon;
      const dw = wagonImg ? (wagonImg.width / wagonImg.height) * dh : dh;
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
      if (this.grandma.active) return;
      this.farmer.active = true;
      this.farmer.timer = 0;
      this.farmer.dur = dur;
      this.farmer.smokeTimer = 0.25;
      this.farmer.nextIn = 7.5 + Math.random() * 4.5;
    }

    triggerGrandma() {
      this.farmer.active = false;
      this.grandma.active = true;
      this.grandma.timer = 0;
      this.grandma.dur = 2.25;
      this.grandma.thrown = false;
      this.grandma.nextIn = 15;
      this.sound.playGrandmaScold();
      const wp = this._project(0, WAGON_Z);
      const wh = this._wagonDrawHeight();
      const q = GRANDMA_QUOTES[Math.floor(Math.random() * GRANDMA_QUOTES.length)];
      this._addPopup(wp.x, wp.y - wh * 1.02, q, "#9b4333");
    }

    _updateGrandma(dt) {
      const gm = this.grandma;
      if (!gm.active) {
        gm.nextIn -= dt;
        if (gm.nextIn <= 0) {
          this.triggerGrandma();
        }
        return;
      }

      gm.timer += dt;
      // Phase 2: Bei t = 0.85s löst sich das Nudelholz direkt aus der Hand der Oma!
      if (!gm.thrown && gm.timer >= 0.85) {
        gm.thrown = true;
        this.sound.playRollingPinThrow();
        const targetLane = this.goat.lane;
        this.entities.push({
          type: "high_obstacle",
          kind: "rollingPin",
          lane: targetLane,
          z: WAGON_Z + 0.01,
          rot: -0.6,
          hit: false
        });
        // Kurz Luft lassen, damit kein Boden-Hindernis direkt darunter spawnt
        this.spawnTimer = Math.max(this.spawnTimer, 0.72);
      }

      if (gm.timer >= gm.dur) {
        gm.active = false;
      }
    }

    _updateFarmer(dt) {
      if (this.grandma.active) return;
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

    _goatMotion() {
      const p = this.goat.runPhase * Math.PI;
      const air = Math.abs(Math.sin(p));
      const alt = Math.sin(p * 0.5);
      const dir = alt >= 0 ? 1 : -1;

      const jumpT = this.goat.jumpTimer > 0
        ? Math.sin(Math.min(1, this.goat.jumpTimer / JUMP_DURATION) * Math.PI)
        : 0;
      const laneHopT = this.goat.laneHopTimer > 0
        ? Math.sin(Math.min(1, this.goat.laneHopTimer / LANE_HOP_DURATION) * Math.PI)
        : 0;

      // Sanfte Trapez-Kurve fürs Ducken/Sliden: schnell abducken, flach bleiben, weich aufstehen
      let duckT = 0;
      if (this.goat.duckTimer > 0) {
        const u = 1 - this.goat.duckTimer / DUCK_DURATION;
        if (u < 0.16) duckT = u / 0.16;
        else if (u > 0.8) duckT = Math.max(0, (1 - u) / 0.2);
        else duckT = 1;
      }

      const hopOffset = jumpT * 155 + laneHopT * 24;
      const boundY = air * 22 * (1 - duckT * 0.85);
      const totalY = boundY + hopOffset;

      const hitSquash = this.goat.flash > 0 ? 0.12 : 0;
      const scaleY = (0.87 + air * 0.2 * (1 - duckT) + jumpT * 0.18 + laneHopT * 0.06 - hitSquash) * (1 - duckT * 0.46);
      const scaleX = (1.13 - air * 0.19 * (1 - duckT) - jumpT * 0.12 - laneHopT * 0.04 + hitSquash) * (1 + duckT * 0.18);

      const rock = alt * 0.125 * (1 - duckT * 0.7);
      const rot = this.goat.lean + rock;

      let frameKey = "goat";
      if (duckT > 0.2) frameKey = "goat";
      else if (jumpT > 0.15 || laneHopT > 0.2) frameKey = dir < 0 ? "goatLeft" : "goatRight";
      else if (air > 0.38) frameKey = dir < 0 ? "goatLeft" : "goatRight";

      return { air, alt, dir, hopT: jumpT, duckT, totalY, scaleX, scaleY, rot, frameKey };
    }

    _loop(ts) {
      requestAnimationFrame((next) => this._loop(next));
      if (!this.lastTime) this.lastTime = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTime) / 1000));
      this.lastTime = ts;
      this._update(dt);
      this.renderer.render(this.ctx);
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    window.game = new EisebahneRunner();
  });
})();
