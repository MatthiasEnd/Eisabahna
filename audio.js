/**
 * Web Audio Engine für „Auf de schwäbsche Eisebahne“
 * Gemeinfreie Volkslied-Melodie im fröhlichen Blasmusik-/Ziehharmonika-Stil
 * plus Dampflok-Rhythmus und witzige Comic-Soundeffekte.
 */
(function () {
  const NOTE_FREQ = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0
  };

  // [Melodienote | null, Bassnote | null, Dauer in Achteln]
  // Fröhlicher 2/4-Polka-Groove in C-Dur (angelehnt an das gemeinfreie Volkslied)
  const SONG_SEQUENCE = [
    // Auf de schwäbsche Eisebahne
    ["G4", "C3", 1], ["E4", null, 1], ["G4", "G3", 1], ["G4", null, 1],
    ["C5", "C3", 2], ["G4", "G3", 1], ["E4", null, 1],
    // geit es viele Statione
    ["F4", "F3", 1], ["F4", null, 1], ["D4", "G3", 1], ["D4", null, 1],
    ["G4", "G3", 2], ["E4", "C3", 2],
    // Stuegert, Ulm ond Biberach
    ["E4", "C3", 1], ["G4", null, 1], ["C5", "F3", 1], ["A4", null, 1],
    ["G4", "C3", 2], ["E4", "G3", 2],
    // Meckebeure, Durlesbach
    ["D4", "G3", 1], ["F4", null, 1], ["A4", "F3", 1], ["G4", null, 1],
    ["F4", "G3", 1], ["D4", null, 1], ["C4", "C3", 2],
    // Trula, trula, trula-la
    ["G4", "C3", 1], ["G4", null, 1], ["F4", "G3", 1], ["F4", null, 1],
    ["E4", "C3", 1], ["E4", null, 1], ["D4", "G3", 2],
    // Trula, trula, trula-la
    ["G4", "C3", 1], ["G4", null, 1], ["F4", "G3", 1], ["F4", null, 1],
    ["E4", "C3", 1], ["D4", "G3", 1], ["C4", "C3", 2],
    // Stuegert, Ulm ond Biberach (Refrain)
    ["E4", "C3", 1], ["G4", null, 1], ["C5", "F3", 1], ["A4", null, 1],
    ["G4", "C3", 1], ["F4", null, 1], ["E4", "G3", 2],
    // Meckebeure, Durlesbach!
    ["D4", "G3", 1], ["F4", null, 1], ["A4", "F3", 1], ["G4", null, 1],
    ["F4", "G3", 1], ["D4", null, 1], ["C4", "C3", 2]
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.noiseBuffer = null;

      this.muted = false;
      this.playing = false;
      this.paused = false;
      this.tempoFactor = 1.0;

      this.stepIndex = 0;
      this.nextTime = 0;
      this.timerId = null;
      this.hopCount = 0;
    }

    init() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.42;
      this.musicGain.connect(this.master);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.75;
      this.sfxGain.connect(this.master);

      // Kurzer Noise-Buffer für Dampflok-Tsch & Comic-Effekte
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
      }
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    setTempoFactor(factor) {
      this.tempoFactor = Math.max(0.85, Math.min(1.45, factor));
    }

    startMusic() {
      this.unlock();
      if (!this.ctx) return;
      this.playing = true;
      this.paused = false;
      this.stepIndex = 0;
      this.nextTime = this.ctx.currentTime + 0.06;
      if (this.timerId) clearInterval(this.timerId);
      this.timerId = setInterval(() => this._scheduler(), 45);
    }

    setPaused(paused) {
      this.paused = Boolean(paused);
      if (!this.paused && this.ctx) {
        this.nextTime = this.ctx.currentTime + 0.05;
      }
    }

    stopMusic() {
      this.playing = false;
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
    }

    _scheduler() {
      if (!this.ctx || !this.playing || this.paused) return;
      const eighth = 0.215 / this.tempoFactor;
      while (this.nextTime < this.ctx.currentTime + 0.16) {
        const [mel, bass, beats] = SONG_SEQUENCE[this.stepIndex];
        const dur = beats * eighth;
        if (mel && NOTE_FREQ[mel]) {
          this._playMelodyNote(NOTE_FREQ[mel], this.nextTime, dur * 0.88);
        }
        if (bass && NOTE_FREQ[bass]) {
          this._playBassNote(NOTE_FREQ[bass], this.nextTime, dur * 0.75);
        }
        // Sanftes Dampflok-Tsch auf jedem Achtel
        this._playChug(this.nextTime, this.stepIndex % 2 === 0 ? 0.08 : 0.045);

        this.nextTime += dur;
        this.stepIndex = (this.stepIndex + 1) % SONG_SEQUENCE.length;
      }
    }

    _playMelodyNote(freq, time, dur) {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      // Warmer Akkordeon-/Bläser-Klang
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, time);
      osc2.type = "sawtooth";
      osc2.frequency.setValueAtTime(freq * 1.003, time);

      const g2 = this.ctx.createGain();
      g2.gain.value = 0.18;

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1450, time);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.32, time + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.18, time + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

      osc.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc.start(time);
      osc2.start(time);
      osc.stop(time + dur + 0.02);
      osc2.stop(time + dur + 0.02);
    }

    _playBassNote(freq, time, dur) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, time);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.34, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    _playChug(time, vol) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1600, time);
      filter.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.075);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.09);
    }

    // --- Soundeffekte ---
    playWhistle(long = false) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dur = long ? 0.58 : 0.34;
      const freqs = [587.33, 739.99, 880.0]; // Warmer Dampflok-Dreiklang

      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f * 0.96, now);
        osc.frequency.linearRampToValueAtTime(f, now + 0.06);
        osc.frequency.setValueAtTime(f, now + dur - 0.08);
        osc.frequency.linearRampToValueAtTime(f * 0.94, now + dur);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
        gain.gain.setValueAtTime(0.095, now + dur - 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      });
    }

    playHop() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.075);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.1);

      this.hopCount++;
      if (this.hopCount % 5 === 0) {
        this.playBleat(0.14);
      }
    }

    playBleat(volume = 0.22) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.linearRampToValueAtTime(300, now + 0.26);

      lfo.type = "sine";
      lfo.frequency.value = 26;
      lfoGain.gain.value = 28;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      filter.type = "bandpass";
      filter.frequency.value = 950;
      filter.Q.value = 2.4;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      lfo.start(now);
      osc.start(now);
      lfo.stop(now + 0.28);
      osc.stop(now + 0.28);
    }

    playCollect(kind = "hay") {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes =
        kind === "bell" ? [784, 1046, 1318] :
        kind === "jug" ? [587, 880, 1174] :
        kind === "pretzel" ? [659, 987] :
        [523, 659];

      notes.forEach((f, i) => {
        const t = now + i * 0.055;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = kind === "bell" ? "sine" : "triangle";
        osc.frequency.setValueAtTime(f, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.18);
      });
    }

    playHit() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Dumpfer Comic-Rums
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);

      gain.gain.setValueAtTime(0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.25);

      this.playBleat(0.26);
    }

    playStation() {
      this.unlock();
      if (!this.ctx) return;
      this.playWhistle(true);
    }

    playFinale() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Seil reißt: kurzes hohes ZING
      const zing = this.ctx.createOscillator();
      const zGain = this.ctx.createGain();
      zing.type = "sawtooth";
      zing.frequency.setValueAtTime(920, now);
      zing.frequency.exponentialRampToValueAtTime(220, now + 0.22);
      zGain.gain.setValueAtTime(0.2, now);
      zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      zing.connect(zGain);
      zGain.connect(this.sfxGain);
      zing.start(now);
      zing.stop(now + 0.26);

      // Flug-Pfeife (Slide Whistle)
      const slide = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      slide.type = "sine";
      slide.frequency.setValueAtTime(480, now + 0.12);
      slide.frequency.exponentialRampToValueAtTime(1020, now + 0.42);
      slide.frequency.exponentialRampToValueAtTime(380, now + 0.78);
      sGain.gain.setValueAtTime(0.001, now + 0.12);
      sGain.gain.linearRampToValueAtTime(0.18, now + 0.18);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      slide.connect(sGain);
      sGain.connect(this.sfxGain);
      slide.start(now + 0.12);
      slide.stop(now + 0.82);

      // KLATSCH / BOING beim Konduktör
      const tHit = now + 0.8;
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.35, tHit);
        nGain.gain.exponentialRampToValueAtTime(0.001, tHit + 0.16);
        src.connect(nGain);
        nGain.connect(this.sfxGain);
        src.start(tHit);
        src.stop(tHit + 0.18);
      }

      const boing = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const bGain = this.ctx.createGain();
      boing.type = "triangle";
      boing.frequency.setValueAtTime(210, tHit);
      boing.frequency.exponentialRampToValueAtTime(160, tHit + 0.45);
      lfo.frequency.value = 18;
      lfoGain.gain.value = 45;
      lfo.connect(lfoGain);
      lfoGain.connect(boing.frequency);
      bGain.gain.setValueAtTime(0.32, tHit);
      bGain.gain.exponentialRampToValueAtTime(0.001, tHit + 0.48);
      boing.connect(bGain);
      bGain.connect(this.sfxGain);
      boing.start(tHit);
      lfo.start(tHit);
      boing.stop(tHit + 0.5);
      lfo.stop(tHit + 0.5);
    }
  }

  window.SoundEngine = SoundEngine;
})();
