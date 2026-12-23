/**
 * Lädt die Bilder in Etappen: zuerst alles für die Abfahrt, den Rest während der Fahrt in Reihenfolge der Strecke.
 *
 * Schwache Geräte und langsame Verbindungen bekommen die kleinen Fassungen aus assets/web-small/ (scripts/build_small.py).
 * Bricht das Netz weg, wird jedes fehlende Bild so lange neu angefordert, bis es da ist.
 */
(function () {
  const { ASSET_MANIFEST, START_ASSETS, ROUTE_ORDER } = window.EisebahneConfig;
  const SIZES = window.EisebahneAssetSizes || {};
  const UNKNOWN = [0, 0, 40000, 0]; // Bild fehlt in asset-sizes.js: geschätzte Größe, keine kleine Fassung

  const PARALLEL_START = 16;
  const PARALLEL_LATER = 6; // während der Fahrt schonend, damit das Entpacken nicht ruckelt
  const STUCK_MS = 45000; // kommt ein Bild so lange nicht an, wird es neu angefordert
  const PAUSES_MS = [500, 1500, 3000, 6000, 10000]; // Wartezeit vor dem nächsten Versuch
  const PATIENCE_S = 8; // dauert es bis zur Abfahrt voraussichtlich länger, kommen ab da die kleinen Bilder
  const JUDGE_BYTES = 400e3; // so viel muss für diese Schätzung schon da sein

  class AssetLoader {
    /**
     * @param images     Ziel: Name → fertiges Bild
     * @param small      gleich mit den kleinen Fassungen beginnen
     * @param onProgress (Anteil 0..1, stockt) während der ersten Etappe
     * @param onReady    alles für die Abfahrt ist da
     */
    constructor({ images, small, onProgress, onReady }) {
      Object.assign(this, { images, onProgress, onReady });
      this.small = small || this._netIsSlow();
      this.embedded = {};
      this.missing = new Set(START_ASSETS);
      this.shown = 0;
      this.loaded = 0;
      this.stalled = false;
    }

    async run() {
      if (window.location.protocol === "file:") await this._loadEmbedded();
      const left = await this._loadStart();
      this.onReady();
      const rank = (key) => {
        const i = ROUTE_ORDER.findIndex((prefix) => key.startsWith(prefix));
        return i < 0 ? ROUTE_ORDER.length : i;
      };
      const first = new Set(START_ASSETS);
      let rest = Object.keys(ASSET_MANIFEST).filter((key) => !first.has(key)).sort((a, b) => rank(a) - rank(b));
      rest = [...rest, ...left];
      for (let round = 0; rest.length && round < 40; round++) {
        if (round) await this._pause(round - 1);
        rest = await this._loadAll(rest, PARALLEL_LATER);
      }
    }

    /** Ab jetzt die kleinen Fassungen, zum Beispiel wenn das Gerät während der Fahrt zu langsam ist. */
    useSmall() {
      this.small = true;
    }

    async _loadStart() {
      this.begun = performance.now();
      let todo = START_ASSETS;
      for (let round = 0; ; round++) {
        todo = await this._loadAll(todo, PARALLEL_START);
        // Fehlen nach mehreren Versuchen nur einzelne Bilder, liegt es nicht am Netz: lieber ohne sie losfahren
        if (!todo.length || (round >= 3 && todo.length <= 3)) return todo;
        this.stalled = true;
        this._report();
        await this._pause(round);
      }
    }

    /** Fordert jedes Bild einmal an und liefert die Namen derer, die nicht angekommen sind. */
    async _loadAll(keys, parallel) {
      const queue = [...keys];
      const failed = [];
      const work = async () => {
        while (queue.length) {
          const key = queue.shift();
          if (!(await this._loadOne(key))) failed.push(key);
        }
      };
      await Promise.all(Array.from({ length: parallel }, work));
      return failed;
    }

    async _loadOne(key) {
      const path = ASSET_MANIFEST[key];
      const [width, height, , smallBytes] = SIZES[path] || UNKNOWN;
      const embedded = this.embedded[path];
      const small = !embedded && this.small && smallBytes > 0;
      // Fehlt die kleine Fassung auf dem Server, tut es auch das Original
      const img = (await this._request(embedded || (small ? path.replace("assets/web/", "assets/web-small/") : path))) || (small && navigator.onLine !== false && (await this._request(path)));
      if (!img) return false;
      if (img.width !== width && width) img.full = [width, height]; // Maße des Originals, siehe cut() in sprites.js
      this.images[key] = img;
      if (this.missing.delete(key)) {
        this.loaded += this._bytes(key, small);
        this.stalled = false;
        this._judgeSpeed();
        this._report();
      }
      return true;
    }

    /** Holt ein Bild samt seinen Daten (img.blob), aus denen es unpack.js im Hintergrund entpackt. Liefert null, wenn es nicht ankommt. */
    async _request(src) {
      if (window.location.protocol === "file:") return this._open(src); // direkt geöffnet gibt der Browser die Daten nicht heraus
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), STUCK_MS);
      try {
        const answer = await fetch(src, { signal: stop.signal });
        if (!answer.ok) return null;
        const blob = await answer.blob();
        const url = URL.createObjectURL(blob);
        const img = await this._open(url);
        URL.revokeObjectURL(url);
        if (img) img.blob = blob;
        return img;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    _open(src) {
      return new Promise((resolve) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });
    }

    /** Wartet vor dem nächsten Versuch. Ist das Netz wieder da, geht es sofort weiter. */
    _pause(round) {
      return new Promise((resolve) => {
        const go = () => {
          clearTimeout(timer);
          window.removeEventListener("online", go);
          resolve();
        };
        const timer = setTimeout(go, PAUSES_MS[Math.min(round, PAUSES_MS.length - 1)]);
        window.addEventListener("online", go);
      });
    }

    _bytes(key, small) {
      const [, , full, smallBytes] = SIZES[ASSET_MANIFEST[key]] || UNKNOWN;
      return (small && smallBytes) || full;
    }

    _bytesLeft() {
      let sum = 0;
      for (const key of this.missing) sum += this._bytes(key, this.small);
      return sum;
    }

    _report() {
      // Der Balken läuft nie rückwärts, auch wenn sich die Restmenge ändert
      this.shown = Math.max(this.shown, this.loaded / (this.loaded + this._bytesLeft()));
      this.onProgress(this.shown, this.stalled);
    }

    /** Der Browser kennt die Verbindung oft schon (nur Chrome & Co.). Seine Schätzung in Mbit/s (downlink) ist zu ungenau. */
    _netIsSlow() {
      const net = navigator.connection;
      return !!net && (net.saveData || /2g|3g/.test(net.effectiveType || ""));
    }

    /** Alle anderen messen an den ersten Bildern, wie lange der Rest noch bräuchte. */
    _judgeSpeed() {
      if (this.small || this.loaded < JUDGE_BYTES) return;
      const perSecond = this.loaded / ((performance.now() - this.begun) / 1000);
      if (this._bytesLeft() / perSecond > PATIENCE_S) this.small = true;
    }

    /** Direkt geöffnet darf WebGL keine Bilddateien lesen, die Bodenbilder kommen deshalb als Data-URLs. */
    _loadEmbedded() {
      return new Promise((resolve) => {
        const script = document.createElement("script");
        script.onload = () => {
          this.embedded = window.EisebahneGroundAssets || {};
          resolve();
        };
        script.onerror = () => resolve();
        script.src = "ground-assets.js";
        document.head.appendChild(script);
      });
    }
  }

  window.EisebahneLoader = AssetLoader;
})();
