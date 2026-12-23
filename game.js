/**
 * Auf de schwäbsche Eisebahne – Third-Person 2D Station-Runner
 * Spielzustand, Eingabe, Physik, faires Spawning & HUD.
 * Rendering liegt in renderer.js, Konstanten in config.js, Audio in audio.js.
 */
(function () {
  const CFG = window.EisebahneConfig;
  const {
    STATIONS,
    OBSTACLE_SPECS,
    HIGHSCORE_KEY,
    CALM_KEY,
    MODES,
    RETIREE_KEY,
    RETIREE_HIGHSCORE_KEY,
    LANDMARKS,
    LAP_DISTANCE,
    RAMP_DISTANCE,
    PLAYER_Z,
    WAGON_Z,
    SPAWN_Z,
    BIKE_SPAWN_Z,
    HAY_SPAWN_Z,
    M_PER_Z,
    GOAT_DIST,
    JUMP_DURATION,
    JUMP_HEIGHT,
    LANE_HOP_DURATION,
    JUMP_BUFFER_WINDOW,
    DUCK_DURATION,
    DUCK_BUFFER_WINDOW,
    TOSS_WINDUP,
    TOSS_FOLLOW,
    TOSS_QUOTES,
    BARREL_QUOTES,
    COMBO_STEPS,
    HIT_QUOTES,
    GRANDMA_QUOTES,
    ROLLING_PIN_HIT_QUOTES,
    BIRDS,
    PIGEON_TOWNS,
    BICYCLIST_HIT_QUOTES,
    COLLECT_QUOTES
  } = CFG;

  const { lerp, smooth } = window.EisebahneWorldSpecs;
  const Site = window.EisebahneSite;
  const Spa = window.EisebahneSpa;
  const Durlesbach = window.EisebahneDurlesbach;
  const Meckenbeuren = window.EisebahneMeckenbeuren;
  const Biberach = window.EisebahneBiberach;
  const Ulm = window.EisebahneUlm;
  const Donau = window.EisebahneDonau;
  // Alles, was fest zur Strecke gehört, in der Reihenfolge einer Runde
  const ROUTE = [...STATIONS.map((s, station) => ({ progress: s.progress, station })), ...LANDMARKS].sort((a, b) => a.progress - b.progress);
  /** Fallende oder steigende Kurve von `from` (Anfang) gegen `to`, ohne es je zu erreichen: So wird es immer schwerer. */
  const ease = (from, to, difficulty, rate) => to + (from - to) * Math.exp(-difficulty * rate);
  const RAVEN_Z = 0.05; // hier löst sich der Rabe aus dem Himmel
  /**
   * Sturzflug im Verhältnis zum Fahrtempo: kleiner heißt mehr Zeit zum Reagieren. Auf dem Handy im Hochformat (schmale Spuren)
   * ist der Rabe nur halb so groß wie auf dem Tablet, man erkennt ihn später. Dort fliegt er deshalb deutlich langsamer an.
   */
  const ravenPace = ({ laneM }) => lerp(0.42, 0.6, smooth(1.2, 1.45, laneM));
  /** Fässer auf dem mittleren Gleis kommen immer aus dem Waggonfenster. */
  const isTossed = (e) => e.lane === 0 && (e.kind === "cask" || e.kind === "barrel");
  const REHEARSAL = 8; // so viele Bilder hat die Generalprobe, siehe _rehearse
  const MAX_PIXELS = 8e6; // Obergrenze der Bildfläche, nur für sehr große, hochauflösende Bildschirme
  /**
   * Qualitätsstufen, von schön bis sparsam. Schwache Geräte beginnen weiter unten (guessQuality), _watchFrameRate steigt bei Bedarf ab.
   * dpr: Bildpunkte je CSS-Pixel (mehr als 2 sieht man bei dem Tempo nicht), ground: dasselbe für den Boden, sharp: seine Schärfe in der Ferne,
   * detail: Feinheit der räumlichen Bauten, simple: einfaches Licht, keine winzigen Pflanzen in der Ferne
   */
  const QUALITY = [
    { dpr: 2, ground: 1.6, sharp: 8, detail: 1, simple: false },
    { dpr: 1.5, ground: 1.2, sharp: 8, detail: 1, simple: false },
    { dpr: 1.5, ground: 0.9, sharp: 2, detail: 0.5, simple: false },
    { dpr: 1.2, ground: 0.75, sharp: 2, detail: 0.5, simple: true },
    { dpr: 1, ground: 0.6, sharp: 1, detail: 0.35, simple: true },
    { dpr: 0.75, ground: 0.5, sharp: 1, detail: 0.35, simple: true }
  ];
  const QUALITY_KEY = "eisebahne-quality-3";
  const QUALITY_DAYS = 7; // danach wird das Gerät neu eingeschätzt
  const SMALL_IMAGES_FROM = 2; // ab dieser Stufe reichen die kleinen Bilder
  const GL_FROM = 2; // ab dieser Stufe zeichnet die Grafikkarte alles (glpaint.js)
  // Safari und alle Browser auf iPhone und iPad gehen immer diesen Weg: Bahnhofswände in 2D kosten dort das Zehnfache der übrigen Landschaft
  const GL_ALWAYS = /Apple/.test(window.navigator.vendor || "");
  // Zum Ausprobieren: ?fps zeigt die Bilder pro Sekunde, ?gl=an oder ?gl=aus erzwingt den Zeichenweg
  const OPTIONS = new URLSearchParams(window.location.search);
  const WEAK_CARDS = /Mali-(4\d\d|T\d|G31|G51|G52)|Adreno \(TM\) ([2-4]\d\d|50\d|51\d|610)\b|PowerVR|VideoCore|Vivante/i;
  /** Stufe, mit der ein unbekanntes Gerät beginnt: ältere Android-Geräte gleich sparsam, statt sie erst ruckeln zu lassen. */
  function guessQuality(card) {
    const nav = window.navigator;
    // Tablets geben sich oft als Linux-Rechner aus, haben aber einen Touchscreen
    const android = /Android/i.test(nav.userAgent) || (/Linux/i.test(nav.platform || "") && nav.maxTouchPoints > 1 && !/CrOS/.test(nav.userAgent));
    if (!android) return 0;
    const memory = nav.deviceMemory || 8; // in GB, der Browser rundet
    const cores = nav.hardwareConcurrency || 8;
    if (WEAK_CARDS.test(card || "") || memory <= 2) return 3;
    if (cores <= 4) return 2;
    return memory <= 4 ? 1 : 0;
  }

  class EisebahneRunner {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.ctx = this.canvas.getContext("2d", { alpha: false });
      this.sound = new window.SoundEngine();
      this.sound.onStateChange = () => this._syncMuteButtons();
      this.world = new window.EisebahneWorld();
      this.world.progressAt = (S) => this._progressAt(S);

      // UI
      this.hud = document.getElementById("hud");
      this.hudLives = document.getElementById("hud-lives");
      this.hudScore = document.getElementById("hud-score");
      this.hudMult = document.getElementById("hud-mult");
      this.hudBrezels = document.getElementById("hud-brezels");
      this.hudStationName = document.getElementById("hud-station-name");
      this.routeFill = document.getElementById("route-fill");
      this.routeStops = document.getElementById("route-stops");
      this.routeGoat = document.getElementById("route-goat");

      this.stationBanner = document.getElementById("station-banner");
      this.bannerTitle = document.getElementById("banner-title");
      this.bannerVerse = document.getElementById("banner-verse");

      this.overlayStart = document.getElementById("overlay-start");
      this.overlayControls = document.getElementById("overlay-controls");
      this.overlaySettings = document.getElementById("overlay-settings");
      this.overlayPause = document.getElementById("overlay-pause");
      this.overlayEnd = document.getElementById("overlay-end");
      this.startHighscore = document.getElementById("start-highscore");
      this.settingsReturnTo = "start";

      this.endBadge = document.getElementById("end-badge");
      this.endTitle = document.getElementById("end-title");
      this.endQuote = document.getElementById("end-quote");
      this.endScore = document.getElementById("end-score");
      this.endStation = document.getElementById("end-station");
      this.endItems = document.getElementById("end-items");
      this.endBest = document.getElementById("end-best");
      this.endBestLabel = document.getElementById("end-best-label");

      this.btnStart = document.getElementById("btn-start");
      this.loadBox = document.getElementById("load-box");
      this.loadBar = document.getElementById("load-bar");
      this.loadFill = document.getElementById("load-fill");
      this.loadText = document.getElementById("load-text");
      this.btnMute = document.getElementById("btn-mute");
      this.btnMuteImg = document.getElementById("btn-mute-img");
      this.btnPause = document.getElementById("btn-pause");
      this.btnResume = document.getElementById("btn-resume");
      this.btnRestartPause = document.getElementById("btn-restart-pause");
      this.btnRestart = document.getElementById("btn-restart");
      this.btnShare = document.getElementById("btn-share");
      this.shareFeedback = document.getElementById("share-feedback");

      this.btnOpenControls = document.getElementById("btn-open-controls");
      this.btnControlsBack = document.getElementById("btn-controls-back");
      this.btnControlsOk = document.getElementById("btn-controls-ok");

      this.btnOpenSettings = document.getElementById("btn-open-settings");
      this.btnPauseSettings = document.getElementById("btn-pause-settings");
      this.btnSettingsBack = document.getElementById("btn-settings-back");
      this.btnSettingsMute = document.getElementById("btn-settings-mute");
      this.sliderMusic = document.getElementById("slider-music");
      this.valMusic = document.getElementById("val-music");
      this.sliderSfx = document.getElementById("slider-sfx");
      this.valSfx = document.getElementById("val-sfx");
      this.btnCalm = document.getElementById("btn-settings-calm");
      this.btnRetiree = document.getElementById("btn-settings-retiree");

      // Viewport
      this.w = 800;
      this.h = 600;
      this.dpr = 1;

      // Assets & Preloading
      this.images = {};
      this.renderer = new window.EisebahneRenderer(this);
      this.assetsReady = false; // alles geladen und vorbereitet, die Fahrt kann losgehen
      this.loadedAt = 0;
      this.rehearsed = 0; // Bilder der Generalprobe, die schon gezeigt sind

      // Spielzustand
      this.mode = "title"; // title | playing | paused | finale | ended
      this.lastTime = 0;
      this.gaps = []; // die letzten Bildabstände
      this.framePace = 1 / 60; // ihr üblicher Takt, siehe _steadyStep
      this.slowFrames = 0;
      this.qualityLevel = this._loadQuality();
      this.quality = QUALITY[this.qualityLevel];
      this.watchFrames = true;
      this.trial = null; // Probelauf mit voller Qualität, siehe _watchFrameRate
      this._loadAssets();
      this.worldTime = 0;
      this.zSpeed = 0.28;

      this.distance = 0;
      this.lapDistance = 0;
      this.lap = 1;
      this.speed = 260;
      this.score = 0;
      this.scoreFloat = 0;
      this.retiree = false; // Rentner-Modus, siehe _setRetiree
      this.retireeRide = false; // Punkte dieser Fahrt zählen für den Rentner-Rekord
      this.retireeMix = 0; // 0 = normales Tempo, 1 = Rentner-Tempo, dazwischen wird gebremst oder beschleunigt
      this.lives = this.rules.lives;
      this.brezels = 0;
      this.comboStreak = 0;
      this.multiplier = 1;
      this.brezelSoundStreak = 0;
      this.brezelStreakTimer = 0;
      this.stationIndex = 0;
      this.isNewRecord = false;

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
        shiftBuffer: 0,
        slideDustTimer: 0,
        invuln: 0,
        sinceJump: 9, // Sekunden seit dem letzten Sprung und Ducken, siehe rules.grace
        sinceDuck: 9,
        flash: 0,
        runPhase: 0,
        lastStepIdx: 0
      };

      this.bump = 0; // Treffer-Wackler des Böckles (nie der Kamera)
      this.bumpX = 0;
      this.entities = [];
      this.steam = [];
      this.clouds = this._initClouds();
      this.skyRavens = this._initSkyRavens();
      this.particles = [];
      this.popups = [];
      this.spawnTimer = 0.9;
      this.collectTimer = 0.65;
      this.hayTimer = 9.0;
      this.bikeTimer = 8.5;
      this.ravenTimer = 16.0;
      this.barrelTimer = 9.0;
      this.tossTimer = 4.0; // so lange wirft das Bäurle kein kleines Fass
      this.lastOpenLanes = [-1, 0, 1];

      // Finale
      this.finale = { t: 0, won: false, impactDone: false, overlayShown: false };

      // Bauer schaut ab und zu wippend aus dem Waggon-Fenster und raucht Pfeife
      this.farmer = { active: false, timer: 0, dur: 3.6, nextIn: 2.6, smokeTimer: 0 };
      // Fasswurf aus dem Waggonfenster: { cask, t (Sekunden ab Abwurf), fromPeek } oder null
      this.toss = null;

      // Wütende Oma mit Nudelholz (seltener Überraschungsgag ~45-60s)
      this.grandma = { active: false, timer: 0, dur: 2.25, thrown: false, nextIn: 36 };

      // Touch
      this.touchStartX = null;
      this.touchStartY = null;
      this.touchMoved = false;

      this._buildRouteDots();
      this._setRetiree(this._loadRetiree());
      this._setCalm(this._loadCalm(), true);
      this._bindEvents();
      this._applyQuality();
      this._buildStartScene();
      this._syncMuteButtons();

      requestAnimationFrame((ts) => this._loop(ts));
    }

    _loadAssets() {
      this.loader = new window.EisebahneLoader({
        images: this.images,
        small: this.qualityLevel >= SMALL_IMAGES_FROM,
        onProgress: (share, stalled) => this._showProgress(share, stalled),
        onReady: () => {
          this.loadedAt = performance.now();
        }
      });
      this.loader.run();
      // Kommt die Schrift erst nach den Ortsschildern an, werden sie neu beschriftet
      if (document.fonts) document.fonts.addEventListener("loadingdone", () => this.renderer.repaintSigns());
    }

    /** Solange geladen wird, steht das Standbild vor der Szene. Es verschwindet erst, wenn dahinter alles fertig ist. */
    _prepareScene() {
      if (!this.loadedAt) {
        this.renderer.prepare();
        return;
      }
      this._update(1 / 60);
      const settled = this.renderer.render(this.ctx, true);
      if (performance.now() - this.loadedAt < 6000) {
        if (!settled) return;
        if (this.rehearsed < REHEARSAL && !this.renderer.gl) {
          this._rehearse(this.rehearsed++);
          return;
        }
      }
      this._prepareExtras();
      window.EisebahneUnpack.pause = 100;
      this.assetsReady = true;
      this.loadBox.classList.add("hidden");
      this.btnStart.disabled = false;
      this.btnStart.classList.remove("hidden");
      const still = document.getElementById("still");
      still.classList.add("gone");
      setTimeout(() => still.remove(), 900);
    }

    /** Malt die Ortsschilder und den weißen Dampf und setzt die Anzeigen einmal unsichtbar. Sonst holte der Browser ihre Schriften erst bei der Abfahrt. */
    _prepareExtras() {
      for (const { name } of STATIONS) this.renderer._stationSign(name);
      Spa.whiteSteam(this.images.smoke);
      for (const box of [this.hud, this.stationBanner]) {
        box.classList.remove("hidden");
        box.getBoundingClientRect();
        box.classList.add("hidden");
      }
    }

    /**
     * Generalprobe hinter dem Standbild: Alles, was unterwegs plötzlich da ist, wird hier schon einmal gezeichnet. Danach sind
     * die Bilder entpackt und die Programme der Grafikkarte übersetzt. Sonst stockte die Fahrt bei jeder Premiere.
     */
    _rehearse(step) {
      const stage = this._stage(step);
      const before = Object.fromEntries(Object.keys(stage).map((name) => [name, this[name]]));
      Object.assign(this, stage);
      try {
        this.renderer.render(this.ctx, true);
      } finally {
        Object.assign(this, before);
      }
    }

    /** Ein Bild der Generalprobe: jedes Hindernis in mehreren Größen, dazu nacheinander alle Haltungen von Ziege, Rabe, Bäurle und Oma. */
    _stage(step) {
      const second = step % 2;
      const late = step >= REHEARSAL / 2;
      const thing = (type, kind, lane, z, extra) => ({ type, kind, lane, z, bob: 0, ...extra });
      const entities = [0.05, 0.12, 0.2, 0.35, 0.5, 0.65, 0.8, 0.97].map((z, i) => thing("high_obstacle", "raven", (i % 3) - 1, z + 0.02, { bird: second ? "raven" : "pigeon", flapPhase: (step >> 1) % 4, startDir: 1 }));
      for (const z of [-3, -1.6, -0.7, 0, 0.4, 0.8]) {
        entities.push(thing("collect", "brezel", -1, z, { airHeight: 100 * second }), thing("collect", "hay", 0, z), thing("obstacle", "suitcase", 1, z), thing("obstacle", "cask", -1, z));
        entities.push(thing("obstacle", "buffer_stop", 1, z), thing("obstacle", "bicyclist", -1, z, { pedalPhase: step }), thing("high_obstacle", "rollingPin", 1, z, { rot: step }));
      }
      entities.push(thing("obstacle", "barrel", 0, 0.5, { flight: { landZ: 0.3, bounces: 0 } }));
      const popup = { x: this.w / 2, y: this.h / 2, life: 0.8, maxLife: 0.95 };
      const speck = { x: this.w / 2, y: this.h / 2, vx: 0, vy: 0, r: 5, life: 0.4, maxLife: 0.5 };
      return {
        mode: step === REHEARSAL - 1 ? "finale" : "playing",
        lapDistance: late ? LAP_DISTANCE * 0.8 : 0, // Abendlicht
        entities,
        particles: [{ ...speck, color: "#c69a49" }, { ...speck, dust: true }, { ...speck, sprite: "smoke", rot: 0.4 }, { ...speck, sprite: "smoke2", rot: 0.4 }],
        popups: [{ ...popup, text: "Hopp! +15", color: "#2f5734" }, { ...popup, text: "Kombo ×2!", color: "#b57e1a" }, { ...popup, text: "Määh!", color: "#9b4333" }],
        toss: step === 2 || step === 3 ? { cask: { kind: second ? "barrel" : "cask" }, t: -0.3, fromPeek: false } : null,
        grandma: { active: step === 4 || step === 5, timer: 0.5, dur: 2.25, thrown: !!second },
        farmer: { active: true, timer: 1, dur: 3.6 },
        finale: { t: 1, impactDone: true },
        goat: {
          ...this.goat,
          runPhase: step * 0.5 + 0.1,
          jumpTimer: step === 4 || step === 5 ? JUMP_DURATION * (second ? 0.3 : 0.7) : 0,
          duckTimer: step >= 6 ? DUCK_DURATION * (second ? 0.7 : 0.5) : 0,
          flash: late ? 0.2 : 0,
          invuln: second
        }
      };
    }

    _showProgress(share, stalled) {
      const pct = Math.floor(share * 100);
      this.loadFill.style.transform = `scaleX(${share.toFixed(3)})`;
      this.loadBar.setAttribute("aria-valuenow", String(pct));
      this.loadText.textContent = stalled ? "’s Netz hakt, i probier’s nomol…" : `Lade Kupferstich… ${pct} %`;
    }

    _recordKey() {
      return this.retireeRide ? RETIREE_HIGHSCORE_KEY : HIGHSCORE_KEY;
    }

    _loadBestScore() {
      try {
        return parseInt(localStorage.getItem(this._recordKey()) || "0", 10) || 0;
      } catch {
        return 0;
      }
    }

    _saveBestScore(val) {
      if (val > this.bestScore) {
        this.bestScore = val;
        try {
          localStorage.setItem(this._recordKey(), String(val));
        } catch {}
      }
    }

    _updateHighscoreNote() {
      if (this.bestScore > 0) {
        this.startHighscore.textContent = this.retireeRide ? `Rentner-Rekord: ${this.bestScore}` : `Dein Rekord: ${this.bestScore} Punkte`;
        this.startHighscore.classList.remove("hidden");
      } else {
        this.startHighscore.classList.add("hidden");
      }
    }

    _buildRouteDots() {
      this.routeStops.innerHTML = "";
      // Der letzte Punkt ist wieder Schtuegert: Dort beginnt die nächste Runde
      this.routeDots = [...STATIONS, null].map(() => {
        const dot = document.createElement("span");
        dot.className = "route-dot";
        this.routeStops.appendChild(dot);
        return dot;
      });
    }

    /** Bildposition einer Spur in Spiel-Tiefe z. Die Kamera dahinter steckt in world.js. */
    _project(laneOffset, z) {
      return this.world.projectLane(laneOffset, z);
    }

    _resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.w = Math.max(300, rect.width || window.innerWidth);
      this.h = Math.max(300, rect.height || window.innerHeight);
      this.dpr = Math.min(window.devicePixelRatio || 1, this.quality.dpr, Math.sqrt(MAX_PIXELS / (this.w * this.h)));
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.world.resize(this.w, this.h);
    }

    // --- Strecke & Landschaft -----------------------------------------------------------------
    /** Rundenfortschritt (0..1), der an Streckenmeter S voraussichtlich erreicht wird. */
    _progressAt(S) {
      const units = this.lapDistance + (S - this.world.S) * this._unitsPerMeter(this.distance);
      return (((units % LAP_DISTANCE) + LAP_DISTANCE) % LAP_DISTANCE) / LAP_DISTANCE;
    }

    /** Streckeneinheiten (Punkte & Fortschritt) pro gefahrenem Meter, abhängig vom Tempo an dieser Stelle. */
    _unitsPerMeter(distance) {
      const d = this._getDifficulty(distance);
      return this._speedAt(d) / (this._zSpeedAt(d) * M_PER_Z);
    }

    /** Wie viele Meter fährt der Zug noch, bis die Gesamtstrecke `target` erreicht ist? */
    _metersUntil(target) {
      const steps = 24;
      const step = (target - this.distance) / steps;
      let meters = 0;
      for (let i = 0; i < steps; i++) meters += step / this._unitsPerMeter(this.distance + (i + 0.5) * step);
      return meters;
    }

    /** Neue Fahrt: frische Landschaft, Abfahrt am Bahnhof Schtuegert. */
    _buildStartScene() {
      this.zSpeed = this._zSpeedAt(0);
      this.world.reset(1 + Math.floor(Math.random() * 1e6));
      this.lastPan = this.world.panX;
      this._placeStation(0, this.world.S + 17);
      this.nextStop = { lap: 0, index: 1 }; // Stelle in ROUTE
      this._planRoute();
    }

    _placeStation(index, S, lap = 0) {
      const world = this.world;
      if (index === 1) {
        // Ulm hat einen großen Bahnhof. Das Münster steht dahinter und wächst während der ganzen Anfahrt.
        world.placeYard({ stop: S, from: S + Ulm.FROM, to: S + Ulm.TO, reach: Ulm.REACH, plots: Ulm.PLOTS, tracks: Ulm.TRACKS.map((t) => ({ ...t, from: S + t.from, to: S + t.to })), parts: Ulm.layout(S) });
        world.placeSite({ kind: "river", reach: 0, before: 70, after: 130, ...Donau.layout(S) });
        return;
      }
      if (index === 2) this._placeBiberach(S);
      else if (index === 3) this._placeDurlesbach(S);
      else if (index === 4) this._placeMeckenbeuren(S, lap);
      // Ortsschild immer rechts, links stehen die Telegrafenmasten davor
      // In Schtuegert steht es weiter hinten vor dem Baufeld, sonst verdeckte es das Tor der Baustelle, in Biberach vor dem Bahnsteig
      const signAt = [-3, 0, -19, -9, -9][index];
      world.place({ kind: "sign", side: index === 0 ? -1 : 1, S: S + signAt, off: index === 0 ? 0.5 : 0.25, far: 200, reach: 5, clear: 14, name: STATIONS[index].name });
      // In Schtuegert steht der Hauptbahnhof, davor die Großbaustelle „Stuttgart 21“
      if (index === 0) {
        const S0 = S - 17;
        const narrow = world.view.spread < 0.7;
        const tracks = Site.tracks(S0, narrow);
        world.placeSite({ from: S0 + Site.FROM, to: S0 + Site.TO, reach: Site.REACH, tracks, before: 105, after: 60, end: S0 + 195, parts: Site.layout(S0, narrow) });
      }
    }

    /** Biberach: Der Bahnhof steht rechts am Gleis. Die Stadtpfarrkirche St. Martin ragt über die Dächer und wächst während der ganzen Anfahrt. */
    _placeBiberach(S) {
      const { world } = this;
      world.placeSite({ kind: "town", stop: S, plots: Biberach.PLOTS, from: S - 30, to: S + 60, reach: 0, parts: Biberach.layout(S) });
      world.place({ kind: "biberachChurch", side: -1, S: S + 72, off: 15, size: 1, far: 420, reach: 60, clear: 120, wideOnly: true });
      world.place({ kind: "villageOnion", side: -1, S: S + 104, off: 34, size: 1.05, far: 400, reach: 60, clear: 20, wideOnly: true });
      world.place({ kind: "villageSpire", side: 1, S: S + 60, off: 30, size: 0.95, far: 330, reach: 50, clear: 40, wideOnly: true });
    }

    /** Durlesbach: der kleine Bahnhof links, dahinter in der Ferne das Kloster Reute auf seinem Hügel. */
    _placeDurlesbach(S) {
      const { world } = this;
      world.placeSite({ kind: "valley", stop: S, plots: Durlesbach.PLOTS, keepPoles: true, from: S + Durlesbach.FROM, to: S + Durlesbach.TO, reach: 0, parts: Durlesbach.layout(S, world.view) });
    }

    /** Meckebeure: Bahnhof links, Bahnsteigdach rechts. Dahinter liegt der Bodensee, dann führt die große Kurve zurück nach Schtuegert. */
    _placeMeckenbeuren(S, lap) {
      const { world } = this;
      const rest = this._metersUntil((lap + 1) * LAP_DISTANCE) - this._metersUntil((lap + STATIONS[4].progress) * LAP_DISTANCE);
      const from = S + rest * 0.21;
      const to = S + rest * 0.73;
      world.placeTurn({ stop: S, from, to });
      world.placeSite({ kind: "shore", stop: S, plots: Meckenbeuren.PLOTS, from: S - 60, to: S + rest, reach: 0, parts: Meckenbeuren.layout(S) });
    }

    /** Jordanbad: Saunahäuser, Becken und Badegäste auf beiden Seiten des Gleises. */
    _placeSpa(S) {
      this.world.placeSite({ kind: "spa", from: S + Spa.FROM, to: S + Spa.TO, reach: Spa.REACH, parts: Spa.layout(S) });
    }

    /** Windräder stehen frei in den Feldern, nur direkt an ihrem Fuß wächst nichts. */
    _placeTurbines(turbines, S) {
      turbines.forEach(([at, side, off, size], i) => {
        this.world.place({ kind: "windTurbine", side, S: S + at, off, size, far: 420, reach: off + 6, clear: 5, wideOnly: true, afield: true, flip: side, phase: i * 2.1 });
      });
    }

    /** Stationen und Wahrzeichen so weit vorne in die Landschaft stellen, dass sie noch im Dunst verborgen sind. */
    _planRoute() {
      for (;;) {
        const { lap, index } = this.nextStop;
        const { progress, station, turbines, spa } = ROUTE[index];
        const ahead = this._metersUntil((lap + progress) * LAP_DISTANCE) + 16;
        if (ahead > 520) return;
        if (turbines) this._placeTurbines(turbines, this.world.S + ahead);
        else if (spa) this._placeSpa(this.world.S + ahead);
        else this._placeStation(station, this.world.S + ahead, lap);
        this.nextStop = index + 1 < ROUTE.length ? { lap, index: index + 1 } : { lap: lap + 1, index: 0 };
      }
    }

    /** Strecke beim Start schon füllen, damit das erste Hindernis nach wenigen Sekunden da ist. */
    _prefillTrack() {
      const dt = 1 / 30;
      const lead = (0.1 - SPAWN_Z) / this.zSpeed;
      for (let t = 0; t < lead; t += dt) {
        this._runTrackSpawns(dt, 0);
        for (const e of this.entities) e.z += this.zSpeed * dt;
      }
    }

    // --- Ruhige Kamera ------------------------------------------------------------------------
    _loadCalm() {
      try {
        const saved = localStorage.getItem(CALM_KEY);
        if (saved !== null) return saved === "1";
      } catch {}
      // Ohne eigene Wahl gilt die Systemeinstellung „Bewegung reduzieren“
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }

    _setCalm(calm, instant = false) {
      this.world.setCalm(calm, instant);
      if (this.btnCalm) {
        this.btnCalm.textContent = calm ? "An" : "Aus";
        this.btnCalm.setAttribute("aria-pressed", String(calm));
      }
    }

    // --- Rentner-Modus ------------------------------------------------------------------------
    /** Spielregeln, die gerade gelten (MODES in config.js). */
    get rules() {
      return this.retiree ? MODES.retiree : MODES.normal;
    }

    _loadRetiree() {
      try {
        return localStorage.getItem(RETIREE_KEY) === "1";
      } catch {
        return false;
      }
    }

    /**
     * Wirkt auch mitten in der Fahrt: Der Zug bremst dann sanft ab, und es gibt gleich zwei Kraft dazu.
     * War der Modus auch nur kurz an, zählt die ganze Fahrt für den Rentner-Rekord.
     */
    _setRetiree(on) {
      const before = this.rules.lives;
      this.retiree = on;
      const riding = this.mode === "playing" || this.mode === "paused";
      this.retireeRide = on || (riding && this.retireeRide);
      this.lives = Math.min(this.rules.lives, this.lives + Math.max(0, this.rules.lives - before));
      this.bestScore = this._loadBestScore();
      this._updateHighscoreNote();
      this._updateHUD();
      if (this.btnRetiree) {
        this.btnRetiree.textContent = on ? "An" : "Aus";
        this.btnRetiree.setAttribute("aria-pressed", String(on));
      }
    }

    _bindEvents() {
      const ensureMusicForMode = () => {
        if (this.sound.muted) return;
        if (this.mode === "playing" && (!this.sound.playing || this.sound.track !== "game")) {
          this.sound.startMusic(0.06);
        } else if (this.mode === "title") {
          this.sound.startMenuMusic(0.68);
        } else if (this.mode === "paused") {
          this.sound.startMenuMusic(0.42);
        } else if (this.mode === "ended") {
          this.sound.startMenuMusic(0.62);
        }
      };

      // Menü-/Spiel-Musik wecken, sobald der Browser Audio freigibt oder nach iOS-App-Wechsel reaktiviert.
      // Klicks direkt auf #btn-mute überlassen wir dem Button-Handler (verhindert pointerdown→click Doppel-Toggle!).
      const unlockAudioOnGesture = (e) => {
        if (e && e.target && e.target.closest && e.target.closest("#btn-mute")) return;
        const needsWake = !this.sound.unlocked || (this.sound.ctx && this.sound.ctx.state !== "running");
        if (!needsWake) return;
        this.sound.unlock(() => {
          this._syncMuteButtons();
          ensureMusicForMode();
        }, true);
      };
      window.addEventListener("pointerdown", unlockAudioOnGesture);
      window.addEventListener("touchend", unlockAudioOnGesture, { passive: true });
      window.addEventListener("click", unlockAudioOnGesture);
      window.addEventListener("keydown", unlockAudioOnGesture);

      window.addEventListener("resize", () => this._resize());
      window.addEventListener("orientationchange", () => {
        setTimeout(() => this._resize(), 120);
      });
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", () => this._resize());
      }
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          if (this.mode === "playing") this.togglePause();
          this.sound.handleVisibilityChange(true);
        } else {
          this.sound.handleVisibilityChange(false);
          this._syncMuteButtons();
        }
      });
      window.addEventListener("pageshow", () => {
        this._resize();
        if (!document.hidden) {
          this.sound.handleVisibilityChange(false);
          this._syncMuteButtons();
        }
      });
      window.addEventListener("focus", () => {
        if (!document.hidden) {
          this.sound.handleVisibilityChange(false);
          this._syncMuteButtons();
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
      if (this.btnShare) this.btnShare.addEventListener("click", () => this._handleShare());

      const toggleMute = (e) => {
        if (e && e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();

        // Solange der Browser noch per Autoplay sperrt oder iOS den Context pausiert hat, entsperren (statt zu muten!)
        if (!this.sound.unlocked || (this.sound.ctx && this.sound.ctx.state !== "running")) {
          this.sound.setMuted(false);
          this.sound.unlock(() => {
            ensureMusicForMode();
            this._syncMuteButtons();
          }, true);
          this._syncMuteButtons();
          return;
        }
        this.sound.toggleMute();
        if (!this.sound.muted) {
          ensureMusicForMode();
        }
        this._syncMuteButtons();
      };
      this.btnMute.addEventListener("click", toggleMute);
      if (this.btnSettingsMute) this.btnSettingsMute.addEventListener("click", toggleMute);

      // Steuerung-Untermenü
      const openControls = () => {
        this.overlayStart.classList.add("hidden");
        this.overlayControls.classList.remove("hidden");
      };
      const closeControls = () => {
        this.overlayControls.classList.add("hidden");
        this.overlayStart.classList.remove("hidden");
      };
      if (this.btnOpenControls) this.btnOpenControls.addEventListener("click", openControls);
      if (this.btnControlsBack) this.btnControlsBack.addEventListener("click", closeControls);
      if (this.btnControlsOk) this.btnControlsOk.addEventListener("click", closeControls);

      // Einstellungen-Untermenü (erreichbar vom Start- und Pause-Menü)
      const openSettings = (from) => {
        this.settingsReturnTo = from;
        this.overlayStart.classList.add("hidden");
        this.overlayPause.classList.add("hidden");
        this.overlaySettings.classList.remove("hidden");
        this._syncVolumeUI();
      };
      const closeSettings = () => {
        this.overlaySettings.classList.add("hidden");
        if (this.settingsReturnTo === "pause" && this.mode === "paused") {
          this.overlayPause.classList.remove("hidden");
        } else {
          this.overlayStart.classList.remove("hidden");
        }
      };
      if (this.btnOpenSettings) this.btnOpenSettings.addEventListener("click", () => openSettings("start"));
      if (this.btnPauseSettings) this.btnPauseSettings.addEventListener("click", () => openSettings("pause"));
      if (this.btnSettingsBack) this.btnSettingsBack.addEventListener("click", closeSettings);

      if (this.sliderMusic) {
        this.sliderMusic.addEventListener("input", () => {
          const pct = parseInt(this.sliderMusic.value, 10) || 0;
          this.sound.setMusicVolume(pct / 100);
          if (this.valMusic) this.valMusic.textContent = `${pct}%`;
        });
      }
      if (this.sliderSfx) {
        this.sliderSfx.addEventListener("input", () => {
          const pct = parseInt(this.sliderSfx.value, 10) || 0;
          this.sound.setSfxVolume(pct / 100);
          if (this.valSfx) this.valSfx.textContent = `${pct}%`;
        });
      }
      this._syncVolumeUI();

      if (this.btnCalm) {
        this.btnCalm.addEventListener("click", () => {
          this._setCalm(!this.world.calm);
          try {
            localStorage.setItem(CALM_KEY, this.world.calm ? "1" : "0");
          } catch {}
        });
      }

      if (this.btnRetiree) {
        this.btnRetiree.addEventListener("click", () => {
          this._setRetiree(!this.retiree);
          try {
            localStorage.setItem(RETIREE_KEY, this.retiree ? "1" : "0");
          } catch {}
        });
      }

      this.btnPause.addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        this.togglePause();
      });
      this.btnResume.addEventListener("click", () => this.togglePause());

      window.addEventListener("keydown", (e) => {
        if (e.repeat) return;
        const controlsOpen = this.overlayControls && !this.overlayControls.classList.contains("hidden");
        const settingsOpen = this.overlaySettings && !this.overlaySettings.classList.contains("hidden");
        if (e.code === "Escape") {
          if (controlsOpen) {
            closeControls();
            return;
          }
          if (settingsOpen) {
            closeSettings();
            return;
          }
        }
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
          if (controlsOpen || settingsOpen) return;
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
          // Nie direkt von Bahn 1 auf Bahn 3 (oder umgekehrt) springen – immer nur eine Spur pro Tipp
          if (targetLane !== this.goat.lane) this.shiftLane(targetLane > this.goat.lane ? 1 : -1);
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
      const audible = this.sound.isAudible();
      const needsUnlock = !this.sound.muted && !this.sound.unlocked;
      const iconSrc = audible ? "assets/web/ui/btn_sound_on.webp" : "assets/web/ui/btn_sound_off.webp";
      if (this.btnMuteImg) this.btnMuteImg.src = iconSrc;
      if (this.btnMute) {
        this.btnMute.classList.toggle("sound-needs-unlock", needsUnlock);
        const label = needsUnlock
          ? "Klicken für Ton"
          : this.sound.muted
            ? "Ton einschalten"
            : "Ton ausschalten";
        this.btnMute.setAttribute("aria-label", label);
        this.btnMute.setAttribute("title", label);
      }
      if (this.btnSettingsMute) this.btnSettingsMute.textContent = this.sound.muted ? "Ton: Aus" : "Ton: An";
    }

    _syncVolumeUI() {
      const musicPct = Math.round(this.sound.musicVolume * 100);
      const sfxPct = Math.round(this.sound.sfxVolume * 100);
      if (this.sliderMusic) this.sliderMusic.value = String(musicPct);
      if (this.valMusic) this.valMusic.textContent = `${musicPct}%`;
      if (this.sliderSfx) this.sliderSfx.value = String(sfxPct);
      if (this.valSfx) this.valSfx.textContent = `${sfxPct}%`;
    }

    startGame() {
      this.sound.unlock(() => this._syncMuteButtons());
      this.mode = "playing";
      this.distance = 0;
      this.lapDistance = 0;
      this.lap = 1;
      this.speed = 260;
      this.score = 0;
      this.scoreFloat = 0;
      this.retireeRide = this.retiree;
      this.retireeMix = this.retiree ? 1 : 0;
      this.bestScore = this._loadBestScore();
      this.lives = this.rules.lives;
      this.brezels = 0;
      this.comboStreak = 0;
      this.multiplier = 1;
      this.brezelSoundStreak = 0;
      this.brezelStreakTimer = 0;
      this.stationIndex = 0;
      this.isNewRecord = false;
      if (this.shareFeedback) {
        this.shareFeedback.textContent = "";
        this.shareFeedback.classList.add("hidden");
      }

      this.goat.lane = 0;
      this.goat.laneX = 0;
      this.goat.lean = 0;
      this.goat.jumpTimer = 0;
      this.goat.laneHopTimer = 0;
      this.goat.jumpBuffer = 0;
      this.goat.duckTimer = 0;
      this.goat.duckBuffer = 0;
      this.goat.shiftBuffer = 0;
      this.goat.slideDustTimer = 0;
      this.goat.invuln = 0;
      this.goat.sinceJump = 9;
      this.goat.sinceDuck = 9;
      this.goat.flash = 0;

      // Oma-Überraschungsgag: erstes Mal nach ~34-46s, danach ca. alle 50-64s
      this.grandma.active = false;
      this.grandma.timer = 0;
      this.grandma.thrown = false;
      this.grandma.nextIn = 34 + Math.random() * 12;
      this.toss = null;

      this.entities = [];
      this.particles = [];
      this.popups = [];
      this.steam = [];
      this.spawnTimer = 0.85;
      this.collectTimer = 0.55;
      this.hayTimer = 6.5;
      this.bikeTimer = 11.0;
      this.ravenTimer = 20.0 + Math.random() * 6.0;
      if (this.skyRavens.some((r) => r.bird !== this._birdHere())) this.skyRavens = this._initSkyRavens(); // Neustart weit draußen
      this.barrelTimer = 7.0 + Math.random() * 4.0;
      this.tossTimer = 4.0;
      this.lastOpenLanes = [-1, 0, 1];
      this.bump = 0;
      this._buildStartScene();
      this._prefillTrack();

      this.overlayStart.classList.add("hidden");
      if (this.overlayControls) this.overlayControls.classList.add("hidden");
      if (this.overlaySettings) this.overlaySettings.classList.add("hidden");
      this.overlayPause.classList.add("hidden");
      this.overlayEnd.classList.add("hidden");
      this.hud.classList.remove("hidden");

      this._updateHUD();
      this._showStationBanner(STATIONS[0]);
      this.sound.playDepartureWhistle();
      this._triggerFarmerPeek(3.4);
      this.sound.startMusic(0.45);
      this.sound.setTempoFactor(1.0);
    }

    togglePause() {
      if (this.mode === "playing") {
        this.mode = "paused";
        this.overlayPause.classList.remove("hidden");
        // Im Pause-Menü dezentes, ruhiges „Muss i denn“ spielen
        this.sound.startMenuMusic(0.42);
      } else if (this.mode === "paused") {
        this.mode = "playing";
        this.overlayPause.classList.add("hidden");
        if (this.overlaySettings) this.overlaySettings.classList.add("hidden");
        this.sound.playDepartureWhistle();
        this.sound.startMusic(0.45);
        this.lastTime = performance.now();
      }
    }

    shiftLane(delta) {
      // Im Sprung oder Slide kein Spurwechsel – die letzte Richtung wird vorgemerkt und direkt danach ausgeführt
      if (this._isAirborneOrSliding()) {
        this.goat.shiftBuffer = delta;
        return;
      }
      const next = Math.max(-1, Math.min(1, this.goat.lane + delta));
      if (next !== this.goat.lane) this.setLane(next);
    }

    _isAirborneOrSliding() {
      return this.goat.jumpTimer > 0.02 || this.goat.duckTimer > 0.04;
    }

    _executeBufferedShift() {
      const delta = this.goat.shiftBuffer;
      this.goat.shiftBuffer = 0;
      this.shiftLane(delta);
      // Ein ebenfalls vorgemerkter Sprung/Slide darf während des Spurwechsel-Hüpfers nicht verfallen
      const hopTime = this.goat.laneHopTimer;
      if (this.goat.jumpBuffer > 0) this.goat.jumpBuffer = hopTime + JUMP_BUFFER_WINDOW;
      if (this.goat.duckBuffer > 0) this.goat.duckBuffer = hopTime + DUCK_BUFFER_WINDOW;
    }

    setLane(lane) {
      const dir = lane > this.goat.lane ? 1 : -1;
      this.goat.lane = lane;
      this.goat.lean = dir * 0.22;
      // Spurwechsel-Hüpfer getrennt vom echten Sprung: bricht Sprünge nicht ab und gibt keine Sprung-Immunität
      if (this.goat.jumpTimer <= 0.02) {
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
          dust: true,
          color: "#d4c6a4"
        });
      }
    }

    hop() {
      // Direkt im Spurwechsel kein Sprung – wird kurz vorgemerkt und direkt danach ausgeführt
      if (this.goat.laneHopTimer > 0) {
        this.goat.jumpBuffer = this.goat.laneHopTimer + JUMP_BUFFER_WINDOW;
        return;
      }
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
      // Direkt im Spurwechsel kein Slide – wird kurz vorgemerkt und direkt danach ausgeführt
      if (this.goat.laneHopTimer > 0) {
        this.goat.duckBuffer = this.goat.laneHopTimer + DUCK_BUFFER_WINDOW;
        return;
      }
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
      this.bump = 1;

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
      this.isNewRecord = this.score > this.bestScore && this.score > 0;
      this._saveBestScore(this.score);
      this._updateHUD();
    }

    async _handleShare() {
      if (!window.EisebahneShare || !this.btnShare) return;
      if (this.btnShare.disabled) return;
      const origLabel = this.btnShare.textContent;
      this.btnShare.disabled = true;
      this.btnShare.textContent = "Erstell Bild…";
      if (this.shareFeedback) {
        this.shareFeedback.textContent = "";
        this.shareFeedback.classList.add("hidden");
      }

      try {
        const stationName = STATIONS[this.stationIndex].name;
        const result = await window.EisebahneShare.shareResult({
          score: this.score,
          brezels: this.brezels,
          station: stationName,
          lap: this.lap,
          bestScore: this.bestScore,
          retiree: this.retireeRide,
          isNewRecord: this.isNewRecord
        });

        let msg = "";
        if (result && result.status === "shared") {
          msg = "Ergebnis geteilt!";
        } else if (result && result.status === "downloaded_copied") {
          msg = "Bild gespeichert & Text kopiert!";
        } else if (result && result.status === "downloaded") {
          msg = "Bild gespeichert!";
        } else if (result && result.status === "error") {
          msg = "Teila hat grad net klappt.";
        }
        if (msg && this.shareFeedback) {
          this.shareFeedback.textContent = msg;
          this.shareFeedback.classList.remove("hidden");
          clearTimeout(this._shareFeedbackTimer);
          this._shareFeedbackTimer = setTimeout(() => {
            if (this.shareFeedback) this.shareFeedback.classList.add("hidden");
          }, 3600);
        }
      } catch (err) {
        if (this.shareFeedback) {
          this.shareFeedback.textContent = "Teila hat grad net klappt.";
          this.shareFeedback.classList.remove("hidden");
        }
      } finally {
        this.btnShare.disabled = false;
        this.btnShare.textContent = origLabel;
      }
    }

    _showEndOverlay() {
      this.mode = "ended";
      const stationName = STATIONS[this.stationIndex].name;
      const lapSuffix = this.lap > 1 ? ` (Runde ${this.lap})` : "";
      this.endBadge.textContent =
        this.lap > 1
          ? `Runde ${this.lap} · hinter ${stationName}`
          : this.stationIndex === STATIONS.length - 1
            ? `Liegen geblieben hinter ${stationName}`
            : `Liegen geblieben vor ${STATIONS[this.stationIndex + 1].name}`;
      this.endTitle.textContent = "Nor no Kopf ond Soil!";
      this.endQuote.textContent = "„Findt er nor no Kopf ond Soil an dem hendre Wagetoil!“";
      this.endScore.textContent = String(this.score);
      this.endStation.textContent = `${stationName}${lapSuffix}`;
      this.endItems.textContent = String(this.brezels);
      this.endBest.textContent = String(this.bestScore);
      this.endBestLabel.textContent = this.retireeRide ? "Rentner-Rekord" : "Rekord";

      this.hud.classList.add("hidden");
      this.stationBanner.classList.add("hidden");
      this.overlayEnd.classList.remove("hidden");
      this._updateHighscoreNote();
      this.sound.startMenuMusic(0.62);
      if (window.EisebahneShare && window.EisebahneShare.prepare) {
        window.EisebahneShare.prepare({
          score: this.score,
          brezels: this.brezels,
          station: stationName,
          lap: this.lap,
          bestScore: this.bestScore,
          retiree: this.retireeRide,
          isNewRecord: this.isNewRecord
        });
      }
    }

    _updateHUD() {
      // Nur anfassen, was sich sichtbar ändert: Jede Zuweisung lässt den Browser die Anzeige neu zeichnen
      const pct = Math.max(0, Math.min(1, this.lapDistance / LAP_DISTANCE));
      const state = [this.score, this.brezels, this.multiplier, this.lives, this.rules.lives, this.stationIndex, this.lap, pct.toFixed(3)].join();
      if (state === this.hudState) return;
      this.hudState = state;
      const write = (el, text) => {
        if (el.textContent !== text) el.textContent = text;
      };
      write(this.hudScore, String(this.score));
      write(this.hudBrezels, String(this.brezels));
      if (this.multiplier > 1) {
        write(this.hudMult, `×${this.multiplier}`);
        this.hudMult.classList.remove("hidden");
      } else {
        this.hudMult.classList.add("hidden");
      }
      write(this.hudLives, "♦".repeat(this.lives) + "◇".repeat(Math.max(0, this.rules.lives - this.lives)));
      const at = `${(pct * 100).toFixed(1)}%`;
      if (at !== this.hudAt) {
        this.hudAt = at;
        this.routeFill.style.width = at;
        this.routeGoat.style.left = at;
      }
      const baseName = STATIONS[this.stationIndex].name;
      write(this.hudStationName, this.lap > 1 ? `Runde ${this.lap} · ${baseName}` : baseName);
      this.routeDots.forEach((dot, idx) => {
        dot.classList.toggle("reached", idx < STATIONS.length && pct >= STATIONS[idx].progress - 0.004);
      });
    }

    _addComboStep(amount = 1) {
      this.comboStreak += amount;
      const nextMult = 1 + COMBO_STEPS.filter((at) => this.comboStreak >= at).length;
      if (nextMult > this.multiplier) {
        this.multiplier = nextMult;
        const gp = this._project(this.goat.laneX, PLAYER_Z);
        this._addPopup(gp.x, gp.y - 134 * this.world.view.unit, `Kombo ×${this.multiplier}!`, "#b57e1a");
      }
    }

    _resetCombo() {
      this.comboStreak = 0;
      this.multiplier = 1;
      this.brezelSoundStreak = 0;
    }

    /** Fünf Brezeln genau auf der Flugbahn des Bocks: Wer mitten über dem Hindernis am höchsten ist, fliegt durch alle hindurch. */
    _spawnBrezelArcOver(lane) {
      const first = 0.4 * JUMP_DURATION;
      if (this._isLaneBusy(lane, first * this.zSpeed + 0.1)) return;
      for (let i = 0; i < 5; i++) {
        const lead = first * (1 - i / 2); // so viele Sekunden vor dem Hindernis kommt diese Brezel beim Bock an
        this.entities.push({
          type: "collect",
          kind: "brezel",
          lane,
          z: SPAWN_Z + lead * this.zSpeed,
          lead,
          airHeight: Math.cos((lead / JUMP_DURATION) * Math.PI) * JUMP_HEIGHT,
          collected: false,
          bob: i * 0.55
        });
      }
      this.collectTimer = Math.max(this.collectTimer, 1.0);
    }

    _getDifficulty(distance = this.distance) {
      // Rein monoton auf der Gesamtstrecke: wird nach der letzten Station / pro Runde NIE langsamer!
      const totalProgress = distance / RAMP_DISTANCE;
      return totalProgress <= 1
        ? totalProgress
        : 1 + (totalProgress - 1) * 0.35;
    }

    /** Punkte-Tempo (Streckeneinheiten pro Sekunde). */
    _speedAt(difficulty) {
      return this._zSpeedAt(difficulty) * 630;
    }

    /** Fahrtempo in Spiel-Tiefe pro Sekunde: kinderfreundlicher Start, stete Steigerung über alle Runden. */
    _zSpeedAt(difficulty) {
      const at = ([from, to, rate]) => ease(from, to, difficulty, rate);
      return lerp(at(MODES.normal.speed), at(MODES.retiree.speed), this.retireeMix);
    }

    /** Wie schlimm die Hindernisse sind. Im Rentner-Modus bleibt es immer beim gemütlichen Anfang. */
    _getHazard() {
      return this.rules.steady ? 0 : this._getDifficulty();
    }

    _spawnObstacle() {
      const difficulty = this._getHazard();
      if (this.barrelTimer <= 0 && this._spawnBarrel(difficulty)) return;
      if (difficulty > 1.5 && Math.random() < ease(0, 0.18, difficulty - 1.5, 0.3) && this._spawnWall(difficulty)) return;
      const count = !this.rules.steady && Math.random() < ease(0.04, 0.66, difficulty, 0.35) ? 2 : 1;

      const reachableOpen = [-1, 0, 1].filter((lane) =>
        this.lastOpenLanes.some((prevOpen) => Math.abs(lane - prevOpen) <= 1)
      );
      const guaranteedOpen = reachableOpen[Math.floor(Math.random() * reachableOpen.length)];

      const collectBusy = new Set(
        this.entities.filter((e) => e.type === "collect" && e.z < SPAWN_Z + 0.24).map((e) => e.lane)
      );
      // Solange das Bäurle verschnauft, bleibt das mittlere Gleis öfter frei
      const spareMiddle = this.tossTimer > 0 && Math.random() < 0.5;
      const candidates = [-1, 0, 1].filter((l) => l !== guaranteedOpen && !collectBusy.has(l) && !(l === 0 && spareMiddle));
      if (candidates.length === 0) return;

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
          // Hinter dem Zug steht nie ein Prellbock, Fässer wirft dort das Bäurle (_updateToss)
          kind = this._middleKind(difficulty, 0.56);
        } else {
          kind = r < 0.38 ? "cask" : r < 0.74 ? "suitcase" : "buffer_stop";
        }
        // Bei einzelnem überspringbarem Hindernis oft einen einladenden Brezel-Sprungbogen darüber setzen!
        if (chosen.length === 1 && (kind === "cask" || kind === "suitcase") && Math.random() < (lane === 0 ? 0.15 : 0.6)) {
          this._spawnBrezelArcOver(lane);
        }
        this.entities.push({ type: "obstacle", kind, lane, z: SPAWN_Z, hit: false });
      }
    }

    /** Kleines Hindernis fürs mittlere Gleis: Fässer nur mit Verschnaufpause, denn jedes davon muss das Bäurle werfen. */
    _middleKind(difficulty, caskChance) {
      if (this.tossTimer > 0 || Math.random() >= caskChance) return "suitcase";
      this._restFarmer(difficulty);
      return "cask";
    }

    _restFarmer(difficulty) {
      this.tossTimer = ease(9, 6, difficulty, 0.3) + Math.random() * 3;
    }

    /** Ist weit vorne auf dieser Spur gerade noch etwas anderes unterwegs? */
    _isLaneBusy(lane, reach) {
      return this.entities.some((e) => e.lane === lane && e.z < SPAWN_Z + reach);
    }

    /** Das große Fass steht hochkant mitten im Gleis und ist zu hoch zum Springen: Wer in der Mitte läuft, muss zur Seite. */
    _spawnBarrel(difficulty) {
      if (this._isLaneBusy(0, 0.24)) return false;
      const lanes = [0];
      // Später steht manchmal auch noch eine Seite voll
      const side = Math.random() < 0.5 ? -1 : 1;
      const reachable = this.lastOpenLanes.includes(-side) || this.lastOpenLanes.includes(0);
      if (reachable && !this._isLaneBusy(side, 0.24) && Math.random() < ease(0, 0.5, difficulty, 0.3)) {
        lanes.push(side);
        this.entities.push({ type: "obstacle", kind: Math.random() < 0.5 ? "cask" : "suitcase", lane: side, z: SPAWN_Z, hit: false });
      }
      this.entities.push({ type: "obstacle", kind: "barrel", lane: 0, z: SPAWN_Z, hit: false });
      this.lastOpenLanes = [-1, 0, 1].filter((l) => !lanes.includes(l));
      this.barrelTimer = ease(15, 10, difficulty, 0.3) + Math.random() * 4;
      this._restFarmer(difficulty);
      return true;
    }

    /** Quer über alle Spuren liegt etwas: Ausweichen hilft nicht, aber jedes Stück lässt sich überspringen. */
    _spawnWall(difficulty) {
      const lanes = [-1, 0, 1];
      if (lanes.some((lane) => this._isLaneBusy(lane, 0.3))) return false;
      for (const lane of lanes) {
        const kind = lane === 0 ? this._middleKind(difficulty, 0.5) : Math.random() < 0.5 ? "cask" : "suitcase";
        this.entities.push({ type: "obstacle", kind, lane, z: SPAWN_Z, hit: false });
      }
      this.lastOpenLanes = lanes;
      this.collectTimer = Math.max(this.collectTimer, 0.6);
      return true;
    }

    /** z-Wert, den ein normal schnelles Objekt hätte, das gleichzeitig mit e bei der Ziege ankommt. */
    _arrivalZ(e) {
      return PLAYER_Z - (PLAYER_Z - e.z) / this._speedFactor(e);
    }

    _speedFactor(e) {
      if (e.kind === "bicyclist") return 1.26;
      if (e.kind === "raven") return ravenPace(this.world.view);
      return e.type === "high_obstacle" ? 1.02 : 1;
    }

    /** Kommt um diesen Ankunftszeitpunkt herum kein anderes Hindernis an? */
    _isGapAt(z, margin) {
      return !this.entities.some((e) => e.type !== "collect" && Math.abs(this._arrivalZ(e) - z) < margin);
    }

    spawnBicyclist(forcedLane = null) {
      // Opa auf dem E-Bike fährt AUSSCHLIESSLICH links (-1) oder rechts (+1), niemals in der Mitte (0)!
      // Er ist schneller als alles andere und braucht deshalb bis zur Ziege eine freie Spur.
      const bike = { type: "obstacle", kind: "bicyclist", z: BIKE_SPAWN_Z };
      const arrival = this._arrivalZ(bike);
      const blocked = new Set(
        this.entities
          .filter((e) => e.type === "obstacle" && e.z > BIKE_SPAWN_Z - 0.1 && e.z < arrival + 0.22)
          .map((e) => e.lane)
      );
      const forced = forcedLane === -1 || forcedLane === 1;
      const free = [-1, 1].filter((l) => !blocked.has(l));
      if (!forced && (!free.length || !this._isGapAt(arrival, 0.2))) return false;

      this.entities.push({
        ...bike,
        lane: forced ? forcedLane : free[Math.floor(Math.random() * free.length)],
        bornDist: this.world.distOf(BIKE_SPAWN_Z),
        pedalPhase: Math.random() * Math.PI * 2,
        dustTimer: 0.08,
        rang: false,
        hit: false
      });
      return true;
    }

    /** Welche Vögel hier fliegen: in Stuttgart, Ulm und Biberach Tauben, sonst Raben. */
    _birdHere() {
      const u = this.lapDistance / LAP_DISTANCE;
      return PIGEON_TOWNS.some(([from, to]) => (u >= from && u <= to) || u + 1 <= to) ? "pigeon" : "raven";
    }

    _initSkyRavens() {
      const ravens = [];
      // Ein lockeres 2er-Grüppchen + 2 einzelne Raben in unterschiedlichen Tiefenebenen
      const groupDir = Math.random() < 0.5 ? 1 : -1;
      const groupY = 0.24 + Math.random() * 0.22;
      const groupDepth = 0.55 + Math.random() * 0.22;
      ravens.push(this._makeSkyRaven({ initial: true, xNorm: 0.22, yNorm: groupY, dir: groupDir, depth: groupDepth }));
      ravens.push(this._makeSkyRaven({
        initial: true,
        xNorm: 0.22 - groupDir * 0.085,
        yNorm: groupY + 0.065,
        dir: groupDir,
        depth: Math.max(0.32, groupDepth - 0.14)
      }));
      ravens.push(this._makeSkyRaven({ initial: true, xNorm: 0.68, yNorm: 0.18 + Math.random() * 0.18, depth: 0.34 + Math.random() * 0.16 }));
      ravens.push(this._makeSkyRaven({ initial: true, xNorm: 0.84, yNorm: 0.36 + Math.random() * 0.18, depth: 0.72 + Math.random() * 0.22 }));
      return ravens;
    }

    _makeSkyRaven(opts = {}) {
      const dir = opts.dir !== undefined ? opts.dir : (Math.random() < 0.5 ? 1 : -1);
      const depth = opts.depth !== undefined ? opts.depth : (0.28 + Math.random() * 0.68); // 0.28=fern, 0.96=nah
      const xNorm = opts.xNorm !== undefined
        ? opts.xNorm
        : (dir > 0 ? -0.14 - Math.random() * 0.18 : 1.14 + Math.random() * 0.18);
      const yNorm = opts.yNorm !== undefined ? opts.yNorm : (0.14 + Math.random() * 0.44);
      const speed = (0.115 + Math.random() * 0.065) * (0.62 + depth * 0.78);
      const ySlope = (Math.random() - 0.5) * 0.038; // sanfter Diagonalflug (leicht steigend/sinkend)
      const depthVel = (Math.random() - 0.5) * 0.028; // leichte 3D-Tiefenbewegung Richtung Horizont oder näher ran
      const bird = this._birdHere();
      return {
        bird,
        xNorm,
        yNorm,
        baseYNorm: yNorm,
        yOffset: 0,
        vy: 0,
        dir,
        depth,
        depthVel,
        speed,
        ySlope,
        curvePhase: Math.random() * Math.PI * 2,
        curveAmp: 0.012 + Math.random() * 0.018,
        // Flap-Flap-Glide-Zustandsmaschine (2-4 kräftige Schläge, dann natürliches Gleiten)
        state: Math.random() < 0.28 ? "glide" : "flap",
        flapPhase: Math.random() * 4,
        flapSpeed: (6.6 + Math.random() * 1.6) * BIRDS[bird].flap,
        flapsLeft: 2 + Math.floor(Math.random() * 3),
        glideTimer: 0.55 + Math.random() * 0.65,
        glideFrame: Math.random() < 0.72 ? 3 : 1,
        pitch: 0
      };
    }

    _spawnSkyFlock(idx) {
      // Raben kommen einzeln oder zu zweit, Tauben meist im kleinen Schwarm
      const dir = Math.random() < 0.5 ? 1 : -1;
      const depth = 0.3 + Math.random() * 0.64;
      const yNorm = 0.16 + Math.random() * 0.38;
      this.skyRavens[idx] = this._makeSkyRaven({ dir, depth, yNorm });

      const { pair, wingmen, most } = BIRDS[this._birdHere()];
      if (Math.random() >= pair) return;
      for (let n = 1; n <= wingmen && this.skyRavens.length < most; n++) {
        const wingman = this._makeSkyRaven({
          dir,
          depth: Math.max(0.26, Math.min(0.95, depth + (Math.random() - 0.5) * 0.16)),
          yNorm: Math.max(0.12, Math.min(0.58, yNorm + (Math.random() - 0.5) * 0.11)),
          xNorm: this.skyRavens[idx].xNorm - dir * n * (0.075 + Math.random() * 0.055) * (wingmen > 1 ? 0.6 : 1)
        });
        // Gleiche Flugrichtung & leicht versetzter Flügelschlag-Takt
        wingman.speed = this.skyRavens[idx].speed * (0.94 + Math.random() * 0.12);
        wingman.ySlope = this.skyRavens[idx].ySlope;
        this.skyRavens.push(wingman);
      }
    }

    _updateSkyRavens(dt) {
      if (!this.skyRavens) return;
      // In Kurven schwenkt der Himmel mitsamt den Raben
      const pan = (this.world.panX - this.lastPan) / this.world.view.w;
      this.lastPan = this.world.panX;
      for (let i = this.skyRavens.length - 1; i >= 0; i--) {
        const r = this.skyRavens[i];
        r.xNorm += r.dir * r.speed * dt + pan;
        r.baseYNorm += r.ySlope * dt;
        r.curvePhase += dt * (0.85 + r.depth * 0.35);
        r.depth = Math.max(0.24, Math.min(1.0, r.depth + r.depthVel * dt));

        // Physikalischer Flap-Flap-Glide-Auftrieb
        if (r.state === "glide") {
          r.glideTimer -= dt;
          // Sanftes Abwärtsgleiten (Nase minimal nach unten)
          r.vy += 12 * dt;
          r.vy = Math.max(-18, Math.min(16, r.vy));
          r.yOffset += r.vy * dt;
          if (r.glideTimer <= 0 || r.yOffset > 14) {
            r.state = "flap";
            r.flapPhase = 0;
            r.flapsLeft = 2 + Math.floor(Math.random() * 3);
          }
        } else {
          // Asymmetrischer Flügelschlag: kräftiger schneller Abschlag (0→2), etwas ruhigerer Aufschlag (2→4)
          const prevPhase = r.flapPhase;
          const phaseRate = r.flapPhase < 2.0 ? r.flapSpeed * 1.18 : r.flapSpeed * 0.86;
          r.flapPhase += dt * phaseRate;

          // Auftrieb während des kräftigen Abschlags (Phase 0.6..2.1), leichtes Absacken beim Aufschlag
          if (r.flapPhase >= 0.6 && r.flapPhase <= 2.15) {
            r.vy -= 42 * dt;
          } else {
            r.vy += 16 * dt;
          }
          // Sanfte Rückstellkraft zur Flughöhe
          r.vy += (-r.yOffset * 1.4 - r.vy * 1.8) * dt;
          r.vy = Math.max(-26, Math.min(22, r.vy));
          r.yOffset += r.vy * dt;

          if (r.flapPhase >= 4) {
            r.flapPhase -= 4;
            r.flapsLeft--;
            if (r.flapsLeft <= 0) {
              r.state = "glide";
              r.glideTimer = 0.55 + Math.random() * 0.95;
              r.glideFrame = Math.random() < 0.72 ? 3 : 1;
            }
          } else if (prevPhase < 3 && r.flapPhase >= 3 && r.flapsLeft <= 1 && Math.random() < 0.25) {
            r.state = "glide";
            r.glideTimer = 0.55 + Math.random() * 0.85;
            r.glideFrame = 3;
          }
        }

        // Neigung folgt der echten vertikalen Bewegungsrichtung
        const targetPitch = Math.max(-0.18, Math.min(0.18, (r.vy * 0.0055 + r.ySlope * 2.2)));
        r.pitch += (targetPitch - r.pitch) * Math.min(1, dt * 6);

        const curveY = Math.sin(r.curvePhase) * r.curveAmp;
        r.yNorm = Math.max(0.08, Math.min(0.68, r.baseYNorm + curveY));

        if ((r.dir > 0 && r.xNorm > 1.24) || (r.dir < 0 && r.xNorm < -0.24)) {
          if (this.skyRavens.length > 4) {
            this.skyRavens.splice(i, 1);
          } else {
            this._spawnSkyFlock(i);
          }
        }
      }
    }

    spawnAttackRaven(forcedLane = null) {
      const lanes = [-1, 0, 1];
      const arrival = this._arrivalZ({ kind: "raven", z: RAVEN_Z });
      const busy = new Set(
        this.entities
          .filter((e) => e.type === "obstacle" && Math.abs(this._arrivalZ(e) - arrival) < 0.3)
          .map((e) => e.lane)
      );
      const free = lanes.filter((l) => !busy.has(l));
      let lane;
      if (forcedLane === -1 || forcedLane === 0 || forcedLane === 1) {
        lane = forcedLane;
      } else if (free.includes(this.goat.lane) && Math.random() < 0.52) {
        lane = this.goat.lane;
      } else if (free.length) {
        lane = free[Math.floor(Math.random() * free.length)];
      } else {
        lane = this.goat.lane;
      }

      const bird = this._birdHere();
      // Kino-Übergang: wenn gerade ein Himmels-Rabe gut sichtbar im Bild fliegt, löst ER sich aus dem Schwarm!
      let startXNorm = 0.5 + (Math.random() < 0.5 ? -0.24 : 0.24);
      let startYNorm = 0.28;
      let startDir = startXNorm < 0.5 ? 1 : -1;
      let startDepth = 0.65;

      if (this.skyRavens && this.skyRavens.length) {
        let bestIdx = -1;
        let bestScore = -Infinity;
        for (let i = 0; i < this.skyRavens.length; i++) {
          const r = this.skyRavens[i];
          if (r.bird === bird && r.xNorm >= 0.14 && r.xNorm <= 0.86) {
            // Bevorzuge mittelnahe, gut sichtbare Raben
            const centerBonus = 1 - Math.abs(r.xNorm - 0.5) * 1.2;
            const sc = r.depth * 1.1 + centerBonus;
            if (sc > bestScore) {
              bestScore = sc;
              bestIdx = i;
            }
          }
        }
        if (bestIdx >= 0) {
          const picked = this.skyRavens[bestIdx];
          startXNorm = picked.xNorm;
          startYNorm = picked.yNorm;
          startDir = picked.dir;
          startDepth = picked.depth;
          // Durch neuen fernen Raben am Bildschirmrand ersetzen
          this._spawnSkyFlock(bestIdx);
        }
      }

      this.entities.push({
        type: "high_obstacle",
        kind: "raven", // so heißt der Angreifer aus der Luft, auch wenn er eine Taube ist
        bird,
        lane,
        z: RAVEN_Z,
        startXNorm,
        startYNorm,
        startDir,
        startDepth,
        flapPhase: 0,
        hit: false
      });

      this._birdCall(bird, true);
    }

    _birdCall(bird, twice) {
      if (bird === "pigeon") this.sound.playPigeonCoo(twice);
      else this.sound.playRavenCaw(twice);
    }

    _spawnCollectible() {
      // Subway-Surfers-Brezelmuster: gerade Reihen (4-6) oder Spurwechsel-Diagonalen (4-5)
      const busy = new Set(this.entities.filter((e) => e.type === "obstacle" && e.z < SPAWN_Z + 0.36).map((e) => e.lane));
      const free = [-1, 0, 1].filter((l) => !busy.has(l));
      // Das meiste liegt außen, wer nur in der Mitte läuft, geht fast leer aus
      const outer = free.filter((l) => l !== 0);
      if (free.length === 0 || (outer.length === 0 && Math.random() > 0.3)) return;

      const pool = outer.length && Math.random() < 0.88 ? outer : free;
      const startLane = pool[Math.floor(Math.random() * pool.length)];
      const spacing = 0.085;

      // 25% Spurwechsel-Diagonale, sonst gerade Coin-Reihe
      if (Math.random() < 0.25 && free.length >= 2) {
        const adj = free.filter((l) => Math.abs(l - startLane) === 1);
        const endLane = adj.length ? adj[Math.floor(Math.random() * adj.length)] : startLane;
        const count = 4 + (Math.random() < 0.5 ? 1 : 0);
        for (let i = 0; i < count; i++) {
          const lane = i < Math.ceil(count / 2) ? startLane : endLane;
          this.entities.push({
            type: "collect",
            kind: "brezel",
            lane,
            z: SPAWN_Z - i * spacing,
            airHeight: 0,
            collected: false,
            bob: i * 0.45
          });
        }
      } else {
        const count = 4 + Math.floor(Math.random() * 3); // 4-6 Brezeln
        for (let i = 0; i < count; i++) {
          this.entities.push({
            type: "collect",
            kind: "brezel",
            lane: startLane,
            z: SPAWN_Z - i * spacing,
            airHeight: 0,
            collected: false,
            bob: i * 0.45
          });
        }
      }
    }

    _spawnHayBale() {
      const near = (type, reach) =>
        new Set(this.entities.filter((e) => e.type === type && Math.abs(e.z - HAY_SPAWN_Z) < reach).map((e) => e.lane));
      const blocked = near("obstacle", 0.24);
      const brezels = near("collect", 0.1);
      const free = [-1, 0, 1].filter((l) => !blocked.has(l) && !brezels.has(l));
      if (free.length === 0) return false;
      this.entities.push({
        type: "collect",
        kind: "hay",
        lane: free[Math.floor(Math.random() * free.length)],
        z: HAY_SPAWN_Z,
        bornDist: this.world.distOf(HAY_SPAWN_Z),
        airHeight: 0,
        collected: false,
        bob: Math.random() * Math.PI * 2
      });
      return true;
    }

    /** Hindernisse und Brezelreihen, die weit vorne auf die Strecke kommen. */
    _runTrackSpawns(dt, difficulty) {
      const danger = dt * this.rules.danger;
      this.barrelTimer -= danger;
      this.tossTimer -= danger;
      this.spawnTimer -= danger;
      if (this.spawnTimer <= 0) {
        this._spawnObstacle();
        this.spawnTimer = ease(1.7, 0.8, difficulty, 0.55) + Math.random() * 0.34;
      }

      this.collectTimer -= dt;
      if (this.collectTimer <= 0) {
        this._spawnCollectible();
        this.collectTimer = 1.45 + Math.random() * 0.65;
      }
    }

    _addPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
    }

    _update(dt) {
      this.worldTime += dt;
      if (this.mode === "paused" || this.mode === "ended") return;

      if (this.mode === "title") {
        this.zSpeed = 0.28;
        this.goat.runPhase += dt * 3.8;
        this.world.advance(this.zSpeed * M_PER_Z * dt, dt, 0);
        this._updateClouds(dt);
        this._updateSkyRavens(dt);
        this._updateSteam(dt);
        this._updateFarmer(dt);
        this._updateParticles(dt);
        return;
      }

      if (this.mode === "finale") {
        this.finale.t += dt;
        this._updateBump(dt);
        this._updateClouds(dt);
        this._updateSteam(dt);
        if (this.finale.t >= 0.82 && !this.finale.impactDone) {
          this.finale.impactDone = true;
          this.bump = 1;
          const wp = this._project(0, WAGON_Z);
          this._addPopup(wp.x, wp.y - this._wagonDrawHeight() * 0.5, "KLATSCH!", "#9b4333");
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
        this.goat.flash = Math.max(0, this.goat.flash - dt);
        if (this.finale.t > 1.7 && !this.finale.overlayShown) {
          this.finale.overlayShown = true;
          this._showEndOverlay();
        }
        this._updateParticles(dt);
        this._updatePopups(dt);
        return;
      }

      // === Playing (Endlos-Runden, Geschwindigkeit steigt sanft & durchgehend ohne Reset!) ===
      const lapProgress = this.lapDistance / LAP_DISTANCE;
      const mix = this.retiree ? 1 : 0;
      this.retireeMix += Math.max(-dt * 0.5, Math.min(dt * 0.5, mix - this.retireeMix));
      const pace = this._getDifficulty();
      const difficulty = this._getHazard();
      const danger = dt * this.rules.danger;
      this.speed = this._speedAt(pace);
      this.sound.setTempoFactor(0.96 + Math.min(0.42, difficulty * 0.16));

      const zSpeed = this._zSpeedAt(pace);
      const gained = zSpeed - this.zSpeed;
      this.zSpeed = zSpeed;
      const stepDist = this.speed * dt;
      this.distance += stepDist;
      this.lapDistance += stepDist;

      // Laufender Subway-Surfers-Distanz-Score (skaliert mit Kombo-Multiplikator!)
      this.scoreFloat += stepDist * 0.045 * this.multiplier;
      if (this.scoreFloat >= 1) {
        const whole = Math.floor(this.scoreFloat);
        this.score += whole;
        this.scoreFloat -= whole;
      }

      if (this.brezelStreakTimer > 0) {
        this.brezelStreakTimer -= dt;
        if (this.brezelStreakTimer <= 0) this.brezelSoundStreak = 0;
      }

      this.world.advance(zSpeed * M_PER_Z * dt, dt, this.goat.laneX);
      this._planRoute();
      this._updateClouds(dt);
      this._updateSkyRavens(dt);
      this._updateSteam(dt);
      this._updateGrandma(dt);
      this._updateFarmer(dt);

      // Endlos-Stationen (Schtuegert → Ulm → Biberach → Durlesbach → Meckebeure → Runde 2…)
      for (let i = STATIONS.length - 1; i >= 1; i--) {
        if (lapProgress >= STATIONS[i].progress && i > this.stationIndex) {
          this.stationIndex = i;
          const isLast = i === STATIONS.length - 1;
          const bonus = (isLast ? 200 : 100) * this.multiplier;
          this.score += bonus;
          this._showStationBanner(STATIONS[i]);
          this.sound.playStation();
          this._triggerFarmerPeek(3.8);
          break;
        }
      }
      if (this.lapDistance >= LAP_DISTANCE) {
        this.lap++;
        this.lapDistance -= LAP_DISTANCE;
        this.stationIndex = 0;
        this._showStationBanner({
          name: `Runde ${this.lap} · ${STATIONS[0].name}`,
          verse: "„Oifach weiterfahre – ’s Böckle hält durch!“"
        });
      }

      // Ziege flüssig interpolieren & Galopp-Animation takten
      this.goat.laneX += (this.goat.lane - this.goat.laneX) * Math.min(1, dt * 14);
      this.goat.lean += (0 - this.goat.lean) * Math.min(1, dt * 9);
      this.goat.runPhase += dt * (4.0 + Math.min(1.8, difficulty) * 1.8);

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
              dust: true,
          color: "rgba(218, 205, 172, 0.8)"
            });
          }
        }
      }
      if (this.goat.shiftBuffer !== 0 && !this._isAirborneOrSliding()) {
        this._executeBufferedShift();
      }
      if (this.goat.jumpBuffer > 0) {
        this.goat.jumpBuffer = Math.max(0, this.goat.jumpBuffer - dt);
        if (this.goat.jumpTimer <= 0.02 && this.goat.laneHopTimer <= 0) {
          this._executeJump();
        }
      }
      if (this.goat.duckBuffer > 0) {
        this.goat.duckBuffer = Math.max(0, this.goat.duckBuffer - dt);
        if (this.goat.duckTimer <= 0.04 && this.goat.laneHopTimer <= 0) {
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
            dust: true,
          color: "rgba(212, 198, 164, 0.78)"
          });
        }
      }

      if (this.goat.invuln > 0) this.goat.invuln = Math.max(0, this.goat.invuln - dt);
      if (this.goat.flash > 0) this.goat.flash = Math.max(0, this.goat.flash - dt);
      this.goat.sinceJump = this.goat.jumpTimer > 0.08 ? 0 : this.goat.sinceJump + dt;
      this.goat.sinceDuck = this.goat.duckTimer > 0.05 ? 0 : this.goat.sinceDuck + dt;
      this._updateBump(dt);

      // Spawns
      this._runTrackSpawns(dt, difficulty);

      // Strohballen (Kraft-Heilung): anfangs häufig bei fehlender Kraft und mit der Zeit rarer, selten als +50 Bonus bei voller Kraft
      this.hayTimer -= dt;
      if (this.hayTimer <= 0) {
        const wanted = this.lives < this.rules.lives || Math.random() < 0.28;
        if (wanted && !this._spawnHayBale()) this.hayTimer = 0.2;
        else this.hayTimer = this.lives < this.rules.lives ? ease(8, 34, difficulty, 0.25) + Math.random() * 4.0 : 14 + Math.random() * 6;
      }

      // E-Bike-Opa auf den Seitenwegen (nur -1 / +1, nie in der Mitte)
      this.bikeTimer -= danger;
      if (this.bikeTimer <= 0) {
        this.bikeTimer = this.spawnBicyclist()
          ? ease(16.5, 7, difficulty, 0.3) + Math.random() * 4.0
          : 0.1;
      }

      // Sturzflug-Rabe auf eine einzelne Spur (Ziege muss sich ducken oder Spur wechseln)
      this.ravenTimer -= danger;
      if (this.ravenTimer <= 0) {
        const hasHigh = this.entities.some((e) => e.type === "high_obstacle");
        if (!this.grandma.active && !hasHigh && !this._isGapAt(this._arrivalZ({ kind: "raven", z: RAVEN_Z }), 0.24)) {
          // Auf eine Lücke warten, damit unter dem Raben kein Hindernis steht
          this.ravenTimer = 0.08;
        } else if (!this.grandma.active && !hasHigh) {
          this.spawnAttackRaven();
          this.ravenTimer = ease(21, 9, difficulty, 0.25) + Math.random() * 5.0;
        } else {
          this.ravenTimer = 1.6;
        }
      }

      this._updateToss(dt);

      // Entities bewegen & Kollision
      const gp = this._project(this.goat.laneX, PLAYER_Z);
      const { grace } = this.rules;
      for (const e of this.entities) {
        e.z += zSpeed * this._speedFactor(e) * dt;
        if (e.lead) e.z += e.lead * gained; // schneller heißt weiter springen: Der Brezelbogen wächst mit
        if (e.flight) this._landCask(e);
        if (e.rang === false && e.z > 0.02) {
          // Faire Vorwarnung per Fahrradklingel, sobald der Opa näher kommt
          e.rang = true;
          this.sound.playBikeBell();
        }
        if (e.bob !== undefined) e.bob += dt * 5;
        if (e.rot !== undefined) e.rot += dt * 16;
        if (e.flapPhase !== undefined) e.flapPhase = (e.flapPhase + dt * 11.5) % 4;
        if (e.pedalPhase !== undefined) {
          e.pedalPhase += dt * (12.5 + Math.min(1.4, difficulty) * 3.2);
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
              dust: true,
          color: "rgba(206, 194, 162, 0.72)"
            });
          }
        }

        const dz = Math.abs(e.z - PLAYER_Z);
        const sameLane = Math.abs(this.goat.laneX - e.lane) < 0.44;

        // Im Rentner-Modus zählt ein Treffer erst, wenn das Hindernis wirklich beim Bock ist. Bis dahin rettet ihn auch ein später Hupfer
        const waits = grace > 0 && e.z < PLAYER_Z;
        const ducked = this.goat.sinceDuck <= grace;
        if (e.type === "high_obstacle" && !e.hit && sameLane && dz < 0.072 && (ducked || !waits)) {
          e.hit = true;
          const isRaven = e.kind === "raven";
          if (ducked) {
            const pts = (isRaven ? 25 : 20) * this.multiplier;
            this.score += pts;
            this._addComboStep(e.lane === 0 ? 1 : 2);
            this.sound.playCollect("pretzel");
            this._addPopup(gp.x, gp.y - 96 * this.world.view.unit, `Duck! +${pts}`, "#2f5734");
            for (let i = 0; i < (isRaven ? 9 : 6); i++) {
              this.particles.push({
                x: gp.x + (Math.random() - 0.5) * 38,
                y: gp.y - (isRaven ? 68 : 46),
                vx: (Math.random() - 0.5) * 140,
                vy: -35 - Math.random() * 55,
                r: (isRaven ? 4 : 3) + Math.random() * 3,
                life: 0.48,
                maxLife: 0.48,
                color: isRaven ? BIRDS[e.bird].feathers[i % 2] : "#e8dec5"
              });
            }
            continue;
          }
          if (this.goat.invuln <= 0) {
            this.lives--;
            this._resetCombo();
            this.goat.invuln = this.rules.rest;
            this.goat.flash = 0.35;
            this.bump = 1;
            if (isRaven) this._birdCall(e.bird, false);
            this.sound.playBonk();
            const quotes = isRaven ? BIRDS[e.bird].quotes : ROLLING_PIN_HIT_QUOTES;
            const q = quotes[Math.floor(Math.random() * quotes.length)];
            this._addPopup(gp.x, gp.y - 118 * this.world.view.unit, q, "#9b4333");
            if (this.lives <= 0) {
              this._triggerFinale(false);
              return;
            }
          }
        }

        if (e.type === "collect" && !e.collected && sameLane && dz < 0.085 && this._reaches(e)) {
          e.collected = true;
          if (e.kind === "brezel") {
            this.brezels++;
            const pts = 10 * this.multiplier;
            this.score += pts;
            this.sound.playBrezel(this.brezelSoundStreak);
            this.brezelSoundStreak = Math.min(7, this.brezelSoundStreak + 1);
            this.brezelStreakTimer = 1.1;
            this._addComboStep(1);
            if (this.brezels % 2 === 1 || this.brezelSoundStreak >= 4) {
              this._addPopup(gp.x, gp.y - 104 * this.world.view.unit, `+${pts}`, "#2f5734");
            }
          } else if (e.kind === "hay") {
            if (this.lives < this.rules.lives) {
              this.lives++;
              this.sound.playHeal();
              const q = COLLECT_QUOTES.hayHeal[Math.floor(Math.random() * COLLECT_QUOTES.hayHeal.length)];
              this._addPopup(gp.x, gp.y - 112 * this.world.view.unit, q, "#2f5734");
            } else {
              const pts = 50 * this.multiplier;
              this.score += pts;
              this._addComboStep(2);
              this.sound.playCollect("hay");
              this._addPopup(gp.x, gp.y - 112 * this.world.view.unit, `Fuader! +${pts}`, "#b57e1a");
            }
          }
          for (let i = 0; i < 6; i++) {
            this.particles.push({
              x: gp.x,
              y: gp.y - 54 - (e.airHeight ? 30 : 0),
              vx: (Math.random() - 0.5) * 140,
              vy: (Math.random() - 0.5) * 120 - 30,
              r: 3 + Math.random() * 3,
              life: 0.45,
              maxLife: 0.45,
              color: e.kind === "hay" ? "#7ea85a" : "#c69a49"
            });
          }
        }

        const spec = e.type === "obstacle" ? OBSTACLE_SPECS[e.kind] || { jumpable: true, dzHit: 0.068 } : null;
        const isJumping = this.goat.sinceJump <= grace;
        if (e.type === "obstacle" && !e.hit && sameLane && dz < spec.dzHit && ((isJumping && spec.jumpable) || !waits)) {
          e.hit = true;

          // Nur überspringbare Hindernisse (Fass, Koffer) lassen sich per Sprung überwinden
          if (isJumping && spec.jumpable) {
            const pts = 15 * this.multiplier;
            this.score += pts;
            this._addComboStep(e.lane === 0 ? 1 : 2);
            this.sound.playCollect("pretzel");
            this._addPopup(gp.x, gp.y - 122 * this.world.view.unit, `Hopp! +${pts}`, "#2f5734");
            continue;
          }

          if (this.goat.invuln <= 0) {
            this.lives--;
            this._resetCombo();
            this.goat.invuln = this.rules.rest;
            this.goat.flash = 0.35;
            this.bump = 1;
            if (e.kind === "bicyclist") this.sound.playBikeBell();
            this.sound.playHit();
            const q =
              e.kind === "bicyclist"
                ? BICYCLIST_HIT_QUOTES[Math.floor(Math.random() * BICYCLIST_HIT_QUOTES.length)]
                : isJumping && !spec.jumpable
                  ? "Zu hoch!"
                  : HIT_QUOTES[Math.floor(Math.random() * HIT_QUOTES.length)];
            this._addPopup(gp.x, gp.y - 114 * this.world.view.unit, q, "#9b4333");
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

    /**
     * Ist der Bock auf der richtigen Höhe zum Einsammeln? Was am Boden liegt, nimmt er auch beim Ducken mit, aber nicht hoch aus der Luft.
     * Schwebende Brezeln gibt es nur im Sprung. Nach oben reicht er dabei immer, denn er ist größer, als er springt.
     */
    _reaches({ airHeight = 0 }) {
      return this._goatMotion().totalY <= airHeight + 85 && (airHeight < 50 || this.goat.jumpTimer > 0);
    }

    _updateBump(dt) {
      this.bump = Math.max(0, this.bump - dt * 2.6);
      const strength = this.bump * this.bump * (this.world.calm ? 2.5 : 7);
      this.bumpX = Math.sin(this.worldTime * 34) * strength;
    }

    _initClouds() {
      const clouds = [];
      for (let i = 0; i < 6; i++) {
        const el = 0.17 + ((i * 0.37) % 1) * 0.2; // Höhe über dem Horizont (Radiant)
        clouds.push({
          key: i % 2 ? "cloudB" : "cloudA",
          az: -0.95 + i * 0.38 + Math.random() * 0.16,
          el,
          width: 0.2 + (el - 0.17) * 1.1 + Math.random() * 0.06,
          alpha: 0.5 + Math.random() * 0.25,
          drift: 0.0024 + el * 0.011
        });
      }
      return clouds;
    }

    _updateClouds(dt) {
      for (const c of this.clouds) {
        c.az += c.drift * dt;
        if (c.az > 1.35) c.az -= 2.7;
      }
    }

    /** Dampf der Lok & Ofenrauch des Waggons: bleibt an Ort und Stelle in der Landschaft stehen. */
    _updateSteam(dt) {
      const train = this.world.S + this.world.wagonDist - GOAT_DIST;
      const puff = (S, x, y, r, life, alpha, rise, near) =>
        this.steam.push({
          key: Math.random() < 0.8 ? "smoke" : "smoke2",
          S,
          x: x + (Math.random() - 0.5) * 0.3,
          y,
          r: r * (0.8 + Math.random() * 0.4),
          rise,
          wind: 0.25 + Math.random() * 0.3,
          rot: (Math.random() - 0.5) * 0.7,
          vr: (Math.random() - 0.5) * 0.35,
          life,
          maxLife: life,
          alpha,
          near
        });
      if (this.mode !== "finale") {
        this.locoPuff = (this.locoPuff || 0) - dt;
        if (this.locoPuff <= 0) {
          this.locoPuff = 0.26 + Math.random() * 0.08;
          puff(train + window.EisebahneTrain.CHIMNEY, 0, 4.4, 0.95, 4.2, 0.7, 2.1, 17);
        }
        if (Math.random() < dt * 1.7) puff(train - 0.2, 0.42, 3.75, 0.17, 1.1, 0.7, 0.9, 7);
      }
      for (const s of this.steam) {
        s.life -= dt;
        s.y += s.rise * dt;
        s.rise *= 1 - dt * 0.35;
        s.x += s.wind * dt;
        s.rot += s.vr * dt;
      }
      this.steam = this.steam.filter((s) => s.life > 0);
    }

    /** Lage des letzten Waggons samt Fenster. Alle Maße in Bildpunkten, y relativ zur Schienenoberkante. */
    _wagonMetrics() {
      const p = this._project(0, WAGON_Z);
      const dh = this._wagonDrawHeight();
      const wagonImg = this.images.wagon;
      const dw = wagonImg ? (wagonImg.width / wagonImg.height) * dh : dh;
      const jolt = this.mode === "finale" ? this.bumpX * 0.5 : 0;
      const top = -dh * 0.925;
      return {
        x: p.x + jolt,
        y: p.y + Math.sin(this.worldTime * 9) * 0.006 * dh,
        top,
        winX: -dw * 0.088,
        winY: top + dh * 0.272,
        winW: dw * 0.176,
        winH: dh * 0.196,
        dh,
        dw
      };
    }

    _triggerFarmerPeek(dur = 3.4) {
      if (this.grandma.active || this.toss) return;
      this.farmer.active = true;
      this.farmer.timer = 0;
      this.farmer.dur = dur;
      this.farmer.smokeTimer = 0.25;
      this.farmer.nextIn = 7.5 + Math.random() * 4.5;
    }

    /** Kommt innerhalb der nächsten Sekunden ein Fass, das das Bäurle werfen muss? */
    _tossWithin(seconds) {
      if (this.toss) return true;
      const from = WAGON_Z - this.zSpeed * (seconds + TOSS_WINDUP);
      return this.entities.some((e) => isTossed(e) && e.z > from && e.z < WAGON_Z);
    }

    /**
     * Fässer auf dem mittleren Gleis fliegen aus dem Waggonfenster. Sie laufen von Anfang an unsichtbar mit und
     * kommen dadurch zur selben Zeit an wie jedes andere Hindernis, Abstände und Tempo bleiben also fair.
     */
    _updateToss(dt) {
      if (!this.toss) {
        const start = WAGON_Z - this.zSpeed * TOSS_WINDUP;
        const cask = this.entities.find((e) => isTossed(e) && e.z >= start && e.z < WAGON_Z);
        if (!cask) return;
        if (this.grandma.active) {
          // Das Fenster ist besetzt: dann liegt eben ein Koffer auf dem Gleis
          cask.kind = "suitcase";
          return;
        }
        this.toss = { cask, t: -TOSS_WINDUP, fromPeek: this.farmer.active };
        this.farmer.active = false;
        this.farmer.nextIn = Math.max(this.farmer.nextIn, 2.5);
        if (cask.kind === "barrel") {
          // Vor dem großen Fass wird schon beim Ausholen gewarnt
          this.sound.playWhistle(true);
          this._tossShout(BARREL_QUOTES, "#9b4333");
        }
        return;
      }

      const { cask } = this.toss;
      this.toss.t += dt;
      if (!cask.flight && cask.z >= WAGON_Z) {
        this.toss.t = 0;
        // Fliegt rund eine halbe Sekunde und hüpft danach noch zweimal
        cask.flight = { landZ: WAGON_Z + Math.min(0.42, this.zSpeed * 0.55), bounces: 0 };
        this.sound.playRollingPinThrow();
        if (cask.kind === "cask" && Math.random() < 0.5) this._tossShout(TOSS_QUOTES, "#7a5426");
      }
      if (this.toss.t >= TOSS_FOLLOW) this.toss = null;
    }

    _tossShout(quotes, color) {
      const wp = this._project(0, WAGON_Z);
      this._addPopup(wp.x, wp.y - this._wagonDrawHeight() * 1.12, quotes[Math.floor(Math.random() * quotes.length)], color);
    }

    /** Höhe eines geworfenen Fasses über den Schwellen: 1 = Hand des Bäurles, dazu Fortschritt der Flugphase. */
    _caskFlight(e) {
      const { landZ } = e.flight;
      const spans = [[WAGON_Z, landZ], [landZ, landZ + 0.2], [landZ + 0.2, landZ + 0.31]];
      const phase = spans.findIndex(([, end]) => e.z < end);
      if (phase < 0) return { phase: 3, u: 1 };
      const [a, b] = spans[phase];
      return { phase, u: Math.max(0, (e.z - a) / (b - a)) };
    }

    /** Aufschlag eines geworfenen Fasses: Poltern und Staub. */
    _landCask(e) {
      const { phase } = this._caskFlight(e);
      if (phase <= e.flight.bounces) return;
      e.flight.bounces = phase;
      this.sound.playCaskThud([1, 0.5, 0.25][phase - 1]);
      if (phase > 2) return;
      const p = this._project(e.lane, e.z);
      for (let i = 0; i < 7; i++) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 120 * p.scale,
          y: p.y,
          vx: (Math.random() - 0.5) * 60,
          vy: -12 - Math.random() * 20,
          r: (7 + Math.random() * 7) * p.scale,
          life: 0.4,
          maxLife: 0.4,
          dust: true,
          color: "rgba(206, 194, 162, 0.72)"
        });
      }
    }

    triggerGrandma() {
      this.farmer.active = false;
      this.grandma.active = true;
      this.grandma.timer = 0;
      this.grandma.dur = 2.25;
      this.grandma.thrown = false;
      this.grandma.nextIn = 50 + Math.random() * 14;
      this.sound.playGrandmaScold();
      const wp = this._project(0, WAGON_Z);
      const wh = this._wagonDrawHeight();
      const q = GRANDMA_QUOTES[Math.floor(Math.random() * GRANDMA_QUOTES.length)];
      this._addPopup(wp.x, wp.y - wh * 1.02, q, "#9b4333");
    }

    _updateGrandma(dt) {
      const gm = this.grandma;
      if (!gm.active) {
        gm.nextIn -= dt * this.rules.danger;
        if (gm.nextIn <= 0) {
          // Der Wurf folgt 0,85 s später: nur loslegen, wenn dann kein Hindernis gleichzeitig ankommt
          if (!this._tossWithin(gm.dur) && this._isGapAt(WAGON_Z + 0.02 - this.zSpeed * 0.85, 0.22)) this.triggerGrandma();
          else gm.nextIn = 0.08;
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
      }

      if (gm.timer >= gm.dur) {
        gm.active = false;
      }
    }

    _updateFarmer(dt) {
      if (this.grandma.active || this.toss) return;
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
          const m = this._wagonMetrics();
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

    /** Tempo des Bodens unter der Ziege in Bildpunkten pro Sekunde. */
    _groundFlow() {
      const v = this.world.view;
      return this.mode === "playing" ? ((v.goatY - v.horizonY) * this.zSpeed * M_PER_Z) / GOAT_DIST : 0;
    }

    _updateParticles(dt) {
      for (const p of this.particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt + (p.dust ? this._groundFlow() * 0.35 * dt : 0);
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
      // Bildhöhe inkl. Rand: der Waggon selbst ist rund 3,4 m hoch, im Hochformat etwas größer
      const v = this.world.view;
      return (3.65 + (2 - v.laneM) * 0.9) * (v.focal / this.world.wagonDist);
    }

    _goatDrawHeight() {
      return 162 * this.world.view.unit;
    }

    _goatMotion() {
      const p = this.goat.runPhase * Math.PI;
      const air = Math.abs(Math.sin(p));
      const alt = Math.sin(p * 0.5);
      const dir = alt >= 0 ? 1 : -1;

      const jumpProgress = this.goat.jumpTimer > 0
        ? Math.max(0, Math.min(1, 1 - this.goat.jumpTimer / JUMP_DURATION))
        : 0;
      const jumpT = this.goat.jumpTimer > 0
        ? Math.sin(jumpProgress * Math.PI)
        : 0;
      const laneHopT = this.goat.laneHopTimer > 0
        ? Math.sin(Math.min(1, this.goat.laneHopTimer / LANE_HOP_DURATION) * Math.PI)
        : 0;

      // Sanfte Trapez-Kurve fürs Ducken/Sliden: schnell abducken, flach bleiben, weich aufstehen
      let duckT = 0;
      let duckProgress = 0;
      if (this.goat.duckTimer > 0) {
        duckProgress = 1 - this.goat.duckTimer / DUCK_DURATION;
        if (duckProgress < 0.14) duckT = duckProgress / 0.14;
        else if (duckProgress > 0.84) duckT = Math.max(0, (1 - duckProgress) / 0.16);
        else duckT = 1;
      }

      const hopOffset = jumpT * JUMP_HEIGHT + laneHopT * 24;
      const boundY = air * 11 * (1 - duckT);
      const totalY = boundY + hopOffset;

      // Echte handgezeichnete Lauf-, Sprung- und Slide-Frames – nur noch dezentes organisches Squash & Stretch!
      const hitSquash = this.goat.flash > 0 ? 0.1 : 0;
      const scaleY =
        (0.95 + air * 0.07 * (1 - duckT) + jumpT * 0.07 + laneHopT * 0.04 - hitSquash) *
        (1 - duckT * 0.04);
      const scaleX =
        (1.04 - air * 0.06 * (1 - duckT) - jumpT * 0.05 - laneHopT * 0.03 + hitSquash) *
        (1 + duckT * 0.03);

      const rock = alt * 0.075 * (1 - duckT * 0.82);
      const rot = this.goat.lean + rock;

      let frameKey;
      let collarFactor = 0.675;
      if (duckT > 0.12) {
        const slideIdx = Math.floor(duckProgress * 4.5) % 2;
        frameKey = slideIdx === 0 ? "goatSlide0" : "goatSlide1";
        collarFactor = 0.675 - duckT * (0.675 - 0.452);
      } else if (jumpT > 0.06) {
        if (jumpProgress < 0.56) {
          frameKey = "goatJump0";
          collarFactor = 0.72;
        } else {
          frameKey = "goatJump1";
          collarFactor = 0.655;
        }
      } else if (laneHopT > 0.25) {
        frameKey = "goatJump0";
        collarFactor = 0.71;
      } else {
        const runIdx = Math.floor(this.goat.runPhase * 2) % 4;
        frameKey = `goatRun${runIdx}`;
        collarFactor = runIdx === 1 || runIdx === 3 ? 0.685 : 0.668;
      }

      return { air, alt, dir, hopT: jumpT, duckT, totalY, scaleX, scaleY, rot, frameKey, collarFactor };
    }

    _loop(ts) {
      requestAnimationFrame((next) => this._loop(next));
      if (!this.assetsReady) {
        this._prepareScene();
        return;
      }
      if (!this.lastTime) this.lastTime = ts;
      const gap = (ts - this.lastTime) / 1000;
      this.lastTime = ts;
      this._update(this._steadyStep(gap));
      this.renderer.render(this.ctx);
      this._watchFrameRate(gap);
      if (OPTIONS.has("fps")) this._showPace(gap);
    }

    /** Messanzeige für Tests auf echten Geräten. */
    _showPace(gap) {
      const m = (this.meter = this.meter || { box: this.canvas.parentNode.appendChild(document.createElement("div")), n: 0, sum: 0, worst: 0 });
      m.box.className = "meter";
      m.n++;
      m.sum += gap;
      m.worst = Math.max(m.worst, gap);
      if (m.sum < 1) return;
      const { gl } = this.renderer;
      const way = gl ? (gl.live ? `Grafikkarte, ${gl.painter.drawn} Züge, ${gl.painter.store.pending} offen` : "2D, Grafikkarte wärmt auf") : "2D";
      m.box.textContent = `${Math.round(m.n / m.sum)} Bilder/s · längstes ${Math.round(m.worst * 1000)} ms · Stufe ${this.qualityLevel} · ${this.canvas.width}×${this.canvas.height} · ${way}`;
      m.n = m.sum = m.worst = 0;
    }

    /**
     * Gleichmäßiger Zeitschritt: Browser melden Bildabstände mit kleinen Schwankungen, die man bei gleitender
     * Landschaft als Ruckeln sieht. Darum zählt der übliche Takt der letzten Bilder (ihr Median, an dem einzelne Ausreißer
     * nichts ändern). Fällt nur ein Bild aus, zählt seine volle Zeit, damit das Tempo stimmt. Nach einem längeren Hänger geht
     * es dagegen einfach im gewohnten Tempo weiter: Verlorene Zeit wird nie aufgeholt.
     */
    _steadyStep(gap) {
      const { gaps } = this;
      gaps.push(gap);
      if (gaps.length > 9) gaps.shift();
      const usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
      const drift = usual - this.framePace;
      if (Math.abs(drift) < this.framePace * 0.15) this.framePace += drift * 0.1;
      else this.framePace = Math.max(0.001, Math.min(usual, this.framePace * 1.15));

      const pace = this.framePace;
      const usualGap = Math.abs(gap - pace) < pace * 0.2;
      const hung = gap > Math.max(0.036, pace * 1.6);
      return Math.max(0.001, Math.min(0.05, usualGap || hung ? pace : gap));
    }

    // --- Qualitätsstufen ----------------------------------------------------------------------
    /** Gemerkte Stufe dieses Geräts, sonst eine erste Einschätzung. */
    _loadQuality() {
      const { ground } = this.renderer;
      try {
        const { level, at, flat } = JSON.parse(localStorage.getItem(QUALITY_KEY)) || {};
        if (Number.isInteger(level) && QUALITY[level] && Date.now() - at < QUALITY_DAYS * 864e5) {
          if (flat) this.renderer.glBlocked = ground.failed = ground.tooSlow = true;
          return level;
        }
      } catch {}
      return guessQuality(ground.card);
    }

    _saveQuality() {
      try {
        const flat = !!this.renderer.ground.tooSlow; // gezeichneter Boden, weil der Shader zu langsam war
        localStorage.setItem(QUALITY_KEY, JSON.stringify({ level: this.qualityLevel, at: Date.now(), flat }));
      } catch {}
    }

    _applyQuality() {
      this.quality = QUALITY[this.qualityLevel];
      this.renderer.setGround(this.quality.ground, this.quality.sharp);
      const way = OPTIONS.get("gl");
      this.renderer.useGL(way ? way === "an" : GL_ALWAYS || this.qualityLevel >= GL_FROM, way === "an");
      document.body.classList.toggle("plain", this.quality.simple);
      if (this.qualityLevel >= SMALL_IMAGES_FROM) this.loader.useSmall();
      this._resize();
      this._restartWatch();
    }

    /** Die Umstellung selbst kostet ein paar Bilder, die nicht zählen. */
    _restartWatch() {
      this.settling = 30;
      this.slowFrames = 0;
    }

    /** Nächste Stufe nach `from`, die auf diesem Bildschirm wirklich etwas ändert, oder -1. */
    _nextQuality(from) {
      const screen = window.devicePixelRatio || 1;
      const look = ({ dpr, ground, sharp, detail, simple }) => [Math.min(screen, dpr), Math.min(screen, dpr, ground), sharp, detail, simple].join();
      const now = look(QUALITY[from]);
      for (let i = from + 1; i < QUALITY.length; i++) if (look(QUALITY[i]) !== now) return i;
      return -1;
    }

    /** Schafft das Gerät keine flüssigen Bilder, lieber etwas weniger Feinheit als Ruckeln. gap: Sekunden seit dem letzten Bild. */
    _watchFrameRate(gap) {
      if (!this.watchFrames || this.mode !== "playing" || document.hidden || gap > 1) return;
      if (this.settling > 0) {
        this.settling -= Math.max(1, gap * 30); // höchstens eine Sekunde
        this.slowSum = this.slowSquares = this.slowCount = 0;
        return;
      }
      this.slowSum += gap;
      this.slowSquares += gap * gap;
      this.slowCount++;
      const pace = this.slowSum / this.slowCount; // mittlerer Bildabstand auf dieser Stufe
      if (this.trial) {
        this._judgeTrial(pace);
        return;
      }
      if (gap > 1 / 45) this.slowFrames += gap > 1 / 9 ? 12 : gap > 1 / 24 ? 3 : 1;
      else this.slowFrames = Math.max(0, this.slowFrames - 0.5);
      if (this.slowFrames < 60) return;
      this.firstPace = this.firstPace || pace;

      const { ground } = this.renderer;
      const viaCard = !!this.renderer.gl;
      const slowest = this._nextQuality(this.qualityLevel) < 0;
      if (viaCard ? slowest && pace > 1 / 12 : pace > 1 / 9 && !ground.failed) {
        // So langsam ist nur ein Gerät, das ohne brauchbare Grafikkarte rechnet: Dort ist der einfache 2D-Weg schneller
        this.renderer.glBlocked = ground.failed = ground.tooSlow = true;
        this.renderer.useGL(false);
        this._restartWatch();
        this._saveQuality();
        return;
      }
      // Je zäher das Bild, desto mehr Stufen auf einmal
      let level = this.qualityLevel;
      for (let hops = pace > 1 / 14 ? 3 : pace > 1 / 22 ? 2 : 1; hops > 0; hops--) {
        const next = this._nextQuality(level);
        if (next < 0) break;
        level = next;
      }
      if (level !== this.qualityLevel) {
        this.qualityLevel = level;
        this._applyQuality();
        this._saveQuality();
      } else if (level > 0 && pace > this.firstPace * 0.9 && this._isCapped(pace)) {
        // Keine Stufe hat geholfen, und die Bilder kommen im festen Takt: Dann drosselt wohl das Gerät selbst (Stromsparmodus).
        // Ein Probelauf zeigt, ob es mit voller Schärfe genauso flüssig läuft
        this.trial = { level, pace };
        this.qualityLevel = 0;
        this._applyQuality();
      } else {
        this.watchFrames = false;
      }
    }

    /** Ein gedrosseltes Gerät zeigt sehr gleichmäßig 30 Bilder pro Sekunde. Ein überfordertes schwankt mit dem, was zu sehen ist. */
    _isCapped(pace) {
      const spread = Math.sqrt(Math.max(0, this.slowSquares / this.slowCount - pace * pace));
      return Math.abs(pace * 30 - 1) < 0.06 && spread < pace * 0.12;
    }

    _judgeTrial(pace) {
      if (this.slowCount < 120) return;
      if (!this._isCapped(pace) || pace > this.trial.pace * 1.05) {
        this.qualityLevel = this.trial.level;
        this._applyQuality();
      }
      this.trial = null;
      this.watchFrames = false;
      this._saveQuality();
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    window.game = new EisebahneRunner();
  });
})();
