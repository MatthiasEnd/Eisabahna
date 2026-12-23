/**
 * Entpackt Bilder neben der Bildschleife.
 *
 * Browser entpacken ein Bild erst, wenn es zum ersten Mal gezeichnet wird, und zwar am Stück auf dem Haupt-Thread. Auf dem
 * Handy stand die Fahrt dadurch bei jedem neuen Ding kurz still. Hier übernehmen das zwei Worker und liefern fertige Bitmaps.
 */
(function () {
  const CREW = 2;
  const PATIENCE_MS = 4000; // antwortet ein Worker so lange nicht, geht es ohne ihn weiter

  /** Dieser Teil läuft im Worker: entpacken, bei scale < 1 auch gleich verkleinern. */
  function inWorker() {
    self.onmessage = async ({ data: { blob, part, scale } }) => {
      let bitmap = null;
      try {
        bitmap = await createImageBitmap(blob, ...part);
        if (scale < 1) {
          const canvas = new OffscreenCanvas(Math.max(1, Math.round(part[2] * scale)), Math.max(1, Math.round(part[3] * scale)));
          const ctx = canvas.getContext("2d");
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close();
          bitmap = canvas.transferToImageBitmap();
        }
      } catch {} // dann bekommt der Haupt-Thread das große Bitmap oder null und hilft sich selbst
      self.postMessage(bitmap, bitmap ? [bitmap] : []);
    };
  }

  class Unpacker {
    constructor() {
      this.pause = 0; // Verschnaufpause in ms zwischen zwei Bildern, wenn der Haupt-Thread selbst entpacken muss
      this.queue = [];
      this.busy = false;
      this.crew = [];
      try {
        if (!window.OffscreenCanvas || !window.createImageBitmap) return;
        const url = URL.createObjectURL(new Blob([`(${inWorker})()`], { type: "text/javascript" }));
        for (let i = 0; i < CREW; i++) this.crew.push(this._hire(url));
      } catch {
        this.crew = []; // ältere Browser oder gesperrte Worker
      }
    }

    /**
     * Liefert den Ausschnitt part [x, y, w, h] eines Bildes (null: alles) im Maßstab scale als Bitmap oder Zeichenfläche.
     * Ganze Größen gehen vor, sie gehören zu Dingen, die schon nah sind.
     */
    open(img, part, scale) {
      return new Promise((done) => {
        const job = { img, part: (part || [0, 0, img.width, img.height]).map(Math.round), scale, done };
        const at = scale < 1 ? -1 : this.queue.findIndex((other) => other.scale < 1);
        this.queue.splice(at < 0 ? this.queue.length : at, 0, job);
        this._next();
      });
    }

    _next() {
      if (!this.queue.length) return;
      // Direkt geöffnete Seiten (file:) haben keine Bilddaten, die man einem Worker geben könnte
      if (!this.crew.length || !this.queue[0].img.blob) {
        if (!this.busy) this._unpackHere(this.queue.shift());
        return;
      }
      const free = this.crew.find((worker) => !worker.job);
      if (!free) return;
      free.job = this.queue.shift();
      const { img, part, scale } = free.job;
      free.postMessage({ blob: img.blob, part, scale });
      this._watch(free, free.job);
      this._next();
    }

    _hire(url) {
      const worker = new Worker(url);
      worker.job = null;
      worker.onmessage = ({ data }) => {
        const { job } = worker;
        worker.job = null;
        if (data) job.done(data);
        else this._unpackHere(job);
        this._next();
      };
      worker.onerror = () => this._dismiss();
      return worker;
    }

    /** Ein Worker, der hängt, darf die Landschaft nicht unsichtbar machen. */
    _watch(worker, job) {
      const from = performance.now();
      setTimeout(() => {
        if (worker.job !== job) return;
        // Kam schon der Wecker viel zu spät, war nur die Seite im Hintergrund
        if (performance.now() - from > PATIENCE_MS * 1.5) this._watch(worker, job);
        else this._dismiss();
      }, PATIENCE_MS);
    }

    _dismiss() {
      const open = this.crew.map((worker) => worker.job).filter(Boolean);
      for (const worker of this.crew) worker.terminate();
      this.crew = [];
      this.queue.unshift(...open);
      this._next();
    }

    /** Ersatz ohne Worker: ein Bild nach dem anderen auf dem Haupt-Thread, in Safari wenigstens zum Teil im Hintergrund. */
    async _unpackHere({ img, part: [x, y, w, h], scale, done }) {
      this.busy = true;
      try {
        await img.decode();
      } catch {}
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      try {
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
      } catch {} // beschädigtes Bild: bleibt durchsichtig
      done(canvas);
      if (this.pause) await new Promise((go) => setTimeout(go, this.pause));
      this.busy = false;
      this._next();
    }
  }

  window.EisebahneUnpack = new Unpacker();
})();
