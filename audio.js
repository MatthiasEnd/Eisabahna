/**
 * Web Audio Engine für „Auf de schwäbsche Eisebahne“
 * Gemeinfreie Volkslied-Melodie im fröhlichen Blasmusik-/Ziehharmonika-Stil
 * plus Dampflok-Rhythmus und witzige Comic-Soundeffekte.
 */
(function () {
  const NOTE_FREQ = {
    G2: 98.0, A2: 110.0, B2: 123.47,
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, Fs3: 185.0, G3: 196.0, A3: 220.0, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99, A5: 880.0
  };

  const CHORDS = {
    G: ["G3", "B3", "D4"],
    C: ["G3", "C4", "E4"],
    Am: ["A3", "C4", "E4"],
    D7: ["A3", "C4", "Fs4"]
  };

  // Original-Volkslied „Auf de schwäbsche Eisebahne“ (G-Dur, 2/4-Takt, gemeinfrei)
  // Format: [Melodie, 2. Stimme (Refrain) | null, Bass | null, Nachschlag-Akkord | null, Dauer in Sechzehnteln]
  // Jeder 2/4-Takt = 8 Sechzehntel (8. = 3, 16 = 1, 8 = 2, 4 = 4)
  const SONG_SEQUENCE = [
    // === STROPHE (8 Takte) ===
    // Takt 1: Auf de schwäb-sche
    ["D4", null, "G2", "G", 3], ["D4", null, null, null, 1], ["D4", null, "D3", null, 2], ["D4", null, null, "G", 2],
    // Takt 2: Ei-se-bah-ne
    ["D4", null, "G2", null, 2], ["D4", null, null, "G", 2], ["G4", null, "D3", null, 2], ["G4", null, null, "G", 2],
    // Takt 3: gibt's gar vie-le
    ["E4", null, "C3", "C", 3], ["E4", null, null, null, 1], ["E4", null, "G2", null, 2], ["E4", null, null, "C", 2],
    // Takt 4: Halt-sta-tio-ne,
    ["E4", null, "A2", null, 2], ["E4", null, null, "Am", 2], ["A4", null, "D3", null, 2], ["A4", null, null, "D7", 2],
    // Takt 5: Schtue-gert, Ulm und
    ["B4", null, "G2", "G", 3], ["A4", null, null, null, 1], ["B4", null, "D3", null, 2], ["A4", null, null, "D7", 2],
    // Takt 6: Bi-ber-ach,
    ["A4", null, "D3", null, 2], ["G4", null, null, "G", 2], ["D4", null, "G2", "G", 4],
    // Takt 7: Mek-ke-beu-re,
    ["D4", null, "D3", null, 2], ["D4", null, null, "D7", 2], ["E4", null, "A2", null, 2], ["Fs4", null, null, "D7", 2],
    // Takt 8: Dur-les-bach.
    ["G4", null, "G2", null, 2], ["G4", null, null, "G", 2], ["G4", null, "D3", "G", 4],

    // === REFRAIN (8 Takte – mit 2. Stimme & voller Blasmusik-Begleitung!) ===
    // Takt 9: Trul-la, trul-la,
    ["D4", "B4", "G2", null, 2], ["D4", "B4", null, "G", 2], ["D4", "B4", "D3", null, 2], ["D4", "B4", null, "G", 2],
    // Takt 10: trul-la-la,
    ["D4", "G4", "G2", null, 2], ["D4", "G4", null, "G", 2], ["G4", "B4", "D3", "G", 4],
    // Takt 11: trul-la, trul-la,
    ["E4", "C5", "C3", null, 2], ["E4", "C5", null, "C", 2], ["E4", "C5", "G2", null, 2], ["E4", "C5", null, "C", 2],
    // Takt 12: tru-la-la,
    ["E4", "C5", "A2", null, 2], ["E4", "C5", null, "Am", 2], ["A4", "C5", "D3", "D7", 4],
    // Takt 13: Schtue-gert, Ulm und
    ["B4", "D5", "G2", "G", 3], ["A4", "C5", null, null, 1], ["B4", "D5", "D3", null, 2], ["A4", "C5", null, "D7", 2],
    // Takt 14: Bi-ber-ach,
    ["A4", "C5", "D3", null, 2], ["G4", "B4", null, "G", 2], ["D4", "B4", "G2", "G", 4],
    // Takt 15: Mek-ke-beu-re,
    ["D4", "Fs4", "D3", null, 2], ["D4", "Fs4", null, "D7", 2], ["E4", "G4", "A2", null, 2], ["Fs4", "A4", null, "D7", 2],
    // Takt 16: Dur-les-bach!
    ["G4", "B4", "G2", null, 2], ["G4", "B4", null, "G", 2], ["G4", "B4", "D3", "G", 4]
  ];

  // Gemeinfreies schwäbisches Volkslied „Muss i denn, muss i denn zum Städtele hinaus“ (C-Dur, 4/4-Takt)
  // Format: [Melodie | null, Bass | null, Dauer in Achteln]
  const MENU_SONG_SEQUENCE = [
    // A-Teil (1): Muss i denn, muss i denn zum Städtele hinaus, Städtele hinaus, und du mein Schatz bleibst hier.
    ["C4", null, 1], ["D4", null, 1],
    ["E4", "C3", 2], ["E4", null, 1], ["G4", null, 1], ["F4", "F3", 2], ["F4", null, 1], ["A4", null, 1],
    ["G4", "C3", 2], ["G4", null, 1], ["F4", null, 1], ["E4", "C3", 4],
    ["G4", "G2", 2], ["G4", null, 1], ["F4", null, 1], ["E4", "C3", 2], ["E4", null, 1], ["G4", null, 1],
    ["F4", "F3", 2], ["F4", null, 2], ["D4", "G2", 2], ["G4", null, 2],
    ["E4", "C3", 4], [null, null, 2],

    // A-Teil (2): Wenn i komm, wenn i komm, wenn i wiederum komm…
    ["C4", null, 1], ["D4", null, 1],
    ["E4", "C3", 2], ["E4", null, 1], ["G4", null, 1], ["F4", "F3", 2], ["F4", null, 1], ["A4", null, 1],
    ["G4", "C3", 2], ["G4", null, 1], ["F4", null, 1], ["E4", "C3", 4],
    ["G4", "G2", 2], ["G4", null, 1], ["F4", null, 1], ["E4", "C3", 2], ["E4", null, 1], ["G4", null, 1],
    ["F4", "F3", 2], ["F4", null, 2], ["D4", "G2", 2], ["G4", null, 2],
    ["E4", "C3", 4], [null, null, 2],

    // B-Teil: Kann i glei net allweil bei dir sein, han i doch mei Freud an dir!
    ["C4", null, 1], ["E4", null, 1],
    ["D4", "G2", 3], ["E4", null, 1], ["F4", "G2", 2], ["D4", null, 2],
    ["E4", "C3", 3], ["F4", null, 1], ["G4", "C3", 2], ["G4", null, 1], ["G4", null, 1],
    ["A4", "F3", 2], ["A4", null, 2], ["C5", "F3", 2], ["B4", null, 1], ["A4", null, 1],
    ["G4", "G2", 4], [null, null, 2],

    // Schluss: Wenn i komm, wenn i komm, wenn i wiederum komm, kehr i ein, mein Schatz, bei dir.
    ["C4", null, 1], ["E4", null, 1],
    ["G4", "C3", 2], ["G4", null, 1], ["A4", null, 1], ["G4", "C3", 2], ["G4", null, 1], ["C5", null, 1],
    ["G4", "C3", 2], ["G4", null, 1], ["F4", null, 1], ["E4", "C3", 4],
    ["G4", "G2", 2], ["G4", null, 1], ["F4", null, 1], ["E4", "C3", 2], ["E4", null, 1], ["G4", null, 1],
    ["F4", "F3", 2], ["F4", null, 2], ["D4", "G2", 2], ["G4", null, 2],
    ["E4", "C3", 4], [null, null, 2]
  ];

  const MUTE_STORAGE_KEY = "eisebahne_runner_muted_v2";
  const MUSIC_VOL_KEY = "eisebahne_runner_music_vol_v1";
  const SFX_VOL_KEY = "eisebahne_runner_sfx_vol_v1";

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.noiseBuffer = null;

      this.muted = this._loadMuted();
      this.unlocked = false;
      this.onStateChange = null;
      this.musicVolume = this._loadVolume(MUSIC_VOL_KEY, 0.75);
      this.sfxVolume = this._loadVolume(SFX_VOL_KEY, 0.85);
      this.playing = false;
      this.paused = false;
      this.track = "game"; // "game" | "menu"
      this.menuGainScale = 0.68;
      this.tempoFactor = 1.0;

      this.stepIndex = 0;
      this.nextTime = 0;
      this.timerId = null;
      this.hopCount = 0;
    }

    _loadMuted() {
      try {
        return localStorage.getItem(MUTE_STORAGE_KEY) === "1";
      } catch {
        return false;
      }
    }

    _loadVolume(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        const v = parseFloat(raw);
        return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
      } catch {
        return fallback;
      }
    }

    init() {
      if (this.ctx && this.ctx.state !== "closed") return;
      this._buildContext();
    }

    _buildContext() {
      // iOS Safari / Homescreen-PWA: Web Audio auch bei aktiviertem seitlichen iPhone-Stummschalter erlauben
      try {
        if (navigator.audioSession) {
          navigator.audioSession.type = "playback";
        }
      } catch {}
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.unlocked = this.ctx.state === "running";
      this.ctx.onstatechange = () => {
        if (!this.ctx) return;
        this.unlocked = this.ctx.state === "running";
        if (this.unlocked && this.playing && !this.paused) {
          this.nextTime = this.ctx.currentTime + 0.05;
        }
        if (this.onStateChange) this.onStateChange();
      };
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;

      // Sanfter Limiter verhindert Übersteuern, wenn Refrain + SFX gleichzeitig spielen
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.12;
      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);

      // Ein gemeinsamer Lowpass-Filter für die gesamte Musik statt eines neuen Filters pro Note
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = "lowpass";
      this.musicFilter.frequency.value = 1650;
      this.musicFilter.connect(this.master);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.56 * this.musicVolume;
      this.musicGain.connect(this.musicFilter);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.88 * this.sfxVolume;
      this.sfxGain.connect(this.master);

      this._lastShiftAt = 0;
      this._lastHopAt = 0;

      // Kurzer Noise-Buffer für Dampflok-Tsch & Comic-Effekte
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    _rebuildContext() {
      const old = this.ctx;
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.musicFilter = null;
      this.unlocked = false;
      if (old) {
        try {
          old.onstatechange = null;
          old.close().catch(() => {});
        } catch {}
      }
      this._buildContext();
    }

    isAudible() {
      return !this.muted && this.unlocked && this.ctx && this.ctx.state === "running";
    }

    handleVisibilityChange(hidden) {
      if (hidden) {
        this.paused = true;
        // Vor dem iOS-Background-Interrupt sauber suspendieren, damit CoreAudio nicht hängen bleibt
        if (this.ctx && this.ctx.state === "running") {
          try {
            this.ctx.suspend().catch(() => {});
          } catch {}
        }
        return;
      }

      this.paused = false;
      try {
        if (navigator.audioSession) {
          navigator.audioSession.type = "playback";
        }
      } catch {}
      if (this.ctx) {
        this.nextTime = this.ctx.currentTime + 0.06;
        if (this.ctx.state !== "running") {
          this.unlock();
        }
      }
    }

    unlock(onUnlocked = null, fromGesture = false) {
      try {
        if (navigator.audioSession) {
          navigator.audioSession.type = "playback";
        }
      } catch {}
      this.init();
      if (!this.ctx) return;

      // Falls iOS den AudioContext im Hintergrund dauerhaft in "interrupted" oder "closed" festhält,
      // bei einer echten Nutzer-Geste sauber neu aufbauen
      if (fromGesture && (this.ctx.state === "closed" || this.ctx.state === "interrupted")) {
        this._rebuildContext();
        if (!this.ctx) return;
      }

      if (this.ctx.state === "running") {
        this.unlocked = true;
        if (this.playing && !this.paused) {
          this.nextTime = Math.max(this.nextTime, this.ctx.currentTime + 0.04);
        }
        if (onUnlocked) onUnlocked();
        if (this.onStateChange) this.onStateChange();
        return;
      }

      // 1-Sample-Silent-Buffer weckt Safari/iOS AudioContext zuverlässig auf
      const wakeSilent = () => {
        try {
          const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
          const src = this.ctx.createBufferSource();
          src.buffer = silent;
          src.connect(this.ctx.destination);
          src.start(0);
        } catch {}
      };
      wakeSilent();

      const ctxRef = this.ctx;
      ctxRef.resume().then(() => {
        if (this.ctx !== ctxRef) return;
        if (this.ctx.state === "running") {
          this.unlocked = true;
          if (this.playing && !this.paused) {
            this.nextTime = this.ctx.currentTime + 0.05;
          }
          if (onUnlocked) onUnlocked();
          if (this.onStateChange) this.onStateChange();
        } else if (fromGesture) {
          // Letzter Ausweg für iOS-PWA: Context komplett neu anlegen & starten
          this._rebuildContext();
          if (this.ctx) {
            wakeSilent();
            this.ctx.resume().then(() => {
              if (this.ctx && this.ctx.state === "running") {
                this.unlocked = true;
                if (this.playing && !this.paused) {
                  this.nextTime = this.ctx.currentTime + 0.05;
                }
                if (onUnlocked) onUnlocked();
                if (this.onStateChange) this.onStateChange();
              }
            }).catch(() => {});
          }
        }
      }).catch(() => {
        if (fromGesture) {
          this._rebuildContext();
          if (this.ctx) {
            wakeSilent();
            this.ctx.resume().catch(() => {});
          }
        }
      });
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
      try {
        localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? "1" : "0");
      } catch {}
      if (!this.muted) {
        this.unlock();
      }
      if (this.master && this.ctx) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(this.muted ? 0 : 0.72, now);
      }
      if (this.onStateChange) this.onStateChange();
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    setMusicVolume(val) {
      this.musicVolume = Math.max(0, Math.min(1, Number(val) || 0));
      try {
        localStorage.setItem(MUSIC_VOL_KEY, String(this.musicVolume));
      } catch {}
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(0.56 * this.musicVolume, this.ctx.currentTime, 0.025);
      }
      return this.musicVolume;
    }

    setSfxVolume(val) {
      this.sfxVolume = Math.max(0, Math.min(1, Number(val) || 0));
      try {
        localStorage.setItem(SFX_VOL_KEY, String(this.sfxVolume));
      } catch {}
      if (this.sfxGain && this.ctx) {
        this.sfxGain.gain.setTargetAtTime(0.88 * this.sfxVolume, this.ctx.currentTime, 0.025);
      }
      return this.sfxVolume;
    }

    setTempoFactor(factor) {
      this.tempoFactor = Math.max(0.85, Math.min(1.45, factor));
    }

    startMusic(delay = 0.06) {
      this.unlock();
      if (!this.ctx) return;
      this.track = "game";
      this.playing = true;
      this.paused = false;
      this.stepIndex = 0;
      this.nextTime = this.ctx.currentTime + delay;
      if (this.timerId) clearInterval(this.timerId);
      this.timerId = setInterval(() => this._scheduler(), 60);
    }

    startMenuMusic(volumeScale = 0.68) {
      this.unlock();
      if (!this.ctx) return;
      this.menuGainScale = Math.max(0.2, Math.min(1, volumeScale));
      if (this.playing && this.track === "menu" && !this.paused) return;
      this.track = "menu";
      this.playing = true;
      this.paused = false;
      this.stepIndex = 0;
      this.nextTime = this.ctx.currentTime + 0.08;
      if (this.timerId) clearInterval(this.timerId);
      this.timerId = setInterval(() => this._scheduler(), 60);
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
      if (!this.ctx || !this.playing || this.paused || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      // Schutz gegen Aufhol-Stau, falls der Main-Thread kurz blockiert war
      if (this.nextTime < now - 0.06) {
        this.nextTime = now + 0.03;
      }

      if (this.track === "menu") {
        const eighth = 0.255;
        while (this.nextTime < now + 0.34) {
          const [mel, bass, eighths] = MENU_SONG_SEQUENCE[this.stepIndex];
          const dur = eighths * eighth;
          const v = this.menuGainScale;
          if (mel && NOTE_FREQ[mel]) {
            this._playMenuNote(NOTE_FREQ[mel], this.nextTime, dur * 0.92, 0.28 * v);
          }
          if (bass && NOTE_FREQ[bass]) {
            this._playMenuBass(NOTE_FREQ[bass], this.nextTime, dur * 0.85, 0.22 * v);
          }
          this.nextTime += dur;
          this.stepIndex = (this.stepIndex + 1) % MENU_SONG_SEQUENCE.length;
        }
        return;
      }

      const sixteenth = 0.118 / this.tempoFactor;
      while (this.nextTime < now + 0.34) {
        const [mel, harm, bass, chord, sixteenths] = SONG_SEQUENCE[this.stepIndex];
        const dur = sixteenths * sixteenth;
        const isRefrain = Boolean(harm);

        if (mel && NOTE_FREQ[mel]) {
          this._playMelodyNote(NOTE_FREQ[mel], this.nextTime, dur * 0.86, isRefrain ? 0.31 : 0.28);
        }
        if (harm && NOTE_FREQ[harm]) {
          this._playMelodyNote(NOTE_FREQ[harm], this.nextTime, dur * 0.84, 0.19);
        }
        if (bass && NOTE_FREQ[bass]) {
          this._playBassNote(NOTE_FREQ[bass], this.nextTime, sixteenth * 1.9);
          this._playChug(this.nextTime, 0.075);
        }
        if (chord && CHORDS[chord]) {
          // Bei punktierten Achteln (3) & Vierteln (4) den Nachschlag exakt aufs Achtel-Raster legen
          const chordTime = bass && sixteenths >= 3 ? this.nextTime + sixteenth * 2 : this.nextTime;
          this._playChordStab(CHORDS[chord], chordTime, sixteenth * 1.45, isRefrain ? 0.088 : 0.055);
          this._playChug(chordTime, 0.042);
        }

        this.nextTime += dur;
        this.stepIndex = (this.stepIndex + 1) % SONG_SEQUENCE.length;
      }
    }

    _playMelodyNote(freq, time, dur, peakVol = 0.3) {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const g2 = this.ctx.createGain();

      // Warmer Akkordeon-/Bläser-Klang (nutzt gemeinsamen musicFilter)
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, time);
      osc2.type = "sawtooth";
      osc2.frequency.setValueAtTime(freq * 1.003, time);
      g2.gain.value = 0.18;

      const safeDur = Math.max(0.05, dur);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peakVol, time + 0.014);
      gain.gain.exponentialRampToValueAtTime(peakVol * 0.56, time + safeDur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, time + safeDur);

      osc.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(this.musicGain);

      osc.start(time);
      osc2.start(time);
      osc.stop(time + safeDur + 0.02);
      osc2.stop(time + safeDur + 0.02);
    }

    _playChordStab(notes, time, dur, vol) {
      notes.forEach((n) => {
        const freq = NOTE_FREQ[n];
        if (!freq) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, time);

        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(vol, time + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(time);
        osc.stop(time + dur + 0.02);
      });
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

    _playMenuNote(freq, time, dur, peakVol) {
      // Sanfte, warme Spieluhr-/Harmonika-Klangfarbe fürs Menü (ruhiger Kontrast zur Zug-Polka)
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const g2 = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, time);
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(freq * 2, time);
      g2.gain.value = 0.12;

      const safeDur = Math.max(0.08, dur);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peakVol, time + 0.025);
      gain.gain.exponentialRampToValueAtTime(peakVol * 0.5, time + safeDur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, time + safeDur);

      osc.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(this.musicGain);

      osc.start(time);
      osc2.start(time);
      osc.stop(time + safeDur + 0.03);
      osc2.stop(time + safeDur + 0.03);
    }

    _playMenuBass(freq, time, dur, peakVol) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, time);
      const safeDur = Math.max(0.08, dur);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peakVol, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, time + safeDur);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + safeDur + 0.03);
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
    playWhistle(long = false, startOffset = 0) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime + startOffset;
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

    playDepartureWhistle() {
      // Zweimal lang pfeifen als Übergang von Start/Pause ins Spiel
      this.playWhistle(true, 0);
      this.playWhistle(true, 0.72);
    }

    playShift() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this._lastShiftAt < 0.045) return;
      this._lastShiftAt = now;

      // Kurzer, luftiger Spurwechsel-Wusch
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(900, now);
        filter.frequency.exponentialRampToValueAtTime(1850, now + 0.065);
        filter.Q.value = 2.0;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.085);
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.055);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playHop() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this._lastHopAt < 0.05) return;
      this._lastHopAt = now;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.11);

      gain.gain.setValueAtTime(0.19, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.14);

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

    playBrezel(streak = 0) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Ansteigende G-Dur-Pentatonik-Tonleiter wie bei Subway-Surfers-Coins!
      const scale = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51, 1567.98];
      const freq = scale[Math.min(scale.length - 1, Math.max(0, streak))];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.085);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playHeal() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Warmer 3-Ton-Heil-Akkord fürs Strohballen-Fuader (+1 Kraft)
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const t = now + i * 0.05;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }

    playCollect(kind = "hay") {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = kind === "pretzel" ? [659.25, 987.77] : [523.25, 659.25];

      notes.forEach((f, i) => {
        const t = now + i * 0.055;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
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

    playGrandmaScold() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Lustiges, aufgeregtes Stakkato-Schimpfen (3 schnelle hohe Silben)
      const syllables = [
        { t: 0.0, f0: 680, f1: 540, d: 0.09 },
        { t: 0.11, f0: 760, f1: 600, d: 0.09 },
        { t: 0.22, f0: 840, f1: 500, d: 0.14 }
      ];
      for (const s of syllables) {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(s.f0, now + s.t);
        osc.frequency.linearRampToValueAtTime(s.f1, now + s.t + s.d);

        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1400, now + s.t);
        filter.Q.value = 3.0;

        gain.gain.setValueAtTime(0.001, now + s.t);
        gain.gain.linearRampToValueAtTime(0.24, now + s.t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.d);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + s.t);
        osc.stop(now + s.t + s.d + 0.02);
      }
    }

    playRollingPinThrow() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Zischender Wurf-Whoosh
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1800, now);
        filter.frequency.exponentialRampToValueAtTime(420, now + 0.22);
        filter.Q.value = 2.2;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.24, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.25);
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.2);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    /** Holzfass schlägt auf den Schwellen auf (strength 0..1). */
    playCaskThud(strength = 1) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      for (const [type, from, to, vol, len] of [["sine", 150, 62, 0.34, 0.2], ["triangle", 330, 170, 0.12, 0.09]]) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(from, now);
        osc.frequency.exponentialRampToValueAtTime(to, now + len);
        gain.gain.setValueAtTime(vol * strength, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + len);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + len + 0.02);
      }
    }

    playDuck() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (this._lastDuckAt && now - this._lastDuckAt < 0.05) return;
      this._lastDuckAt = now;

      // Trockener Rutsch-/Schlitter-Sound
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(720, now);
        filter.frequency.exponentialRampToValueAtTime(340, now + 0.14);
        filter.Q.value = 1.8;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.17);
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(145, now + 0.11);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    playBonk() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Hölzerner Comic-BONK
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.22);

      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.28);

      this.playBleat(0.28);
    }

    playRavenCaw(doubleCaw = true) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const offsets = doubleCaw ? [0, 0.23] : [0];

      for (let i = 0; i < offsets.length; i++) {
        const t = now + offsets[i];
        const dur = i === 0 ? 0.19 : 0.24;
        const pitchScale = i === 0 ? 1.0 : 0.91;

        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1180 * pitchScale, t);
        bp.frequency.exponentialRampToValueAtTime(760 * pitchScale, t + dur);
        bp.Q.value = 2.8;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.28, t + 0.025);
        gain.gain.setValueAtTime(0.24, t + dur * 0.65);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        bp.connect(gain);
        gain.connect(this.sfxGain);

        // Krächzende Grundwelle + rasche FM-Modulation für authentisches Raben-„KRAAH!“
        const osc = this.ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(590 * pitchScale, t);
        osc.frequency.exponentialRampToValueAtTime(380 * pitchScale, t + dur);

        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.type = "sine";
        lfo.frequency.setValueAtTime(54, t);
        lfoGain.gain.setValueAtTime(48, t);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        osc.connect(bp);
        osc.start(t);
        lfo.start(t);
        osc.stop(t + dur + 0.02);
        lfo.stop(t + dur + 0.02);

        if (this.noiseBuffer) {
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = this.noiseBuffer;
          const nGain = this.ctx.createGain();
          nGain.gain.setValueAtTime(0.09, t);
          nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
          nSrc.connect(nGain);
          nGain.connect(bp);
          nSrc.start(t);
          nSrc.stop(t + dur + 0.02);
        }
      }
    }

    /** Gurren mit dem Klatschen der Flügel. */
    playPigeonCoo(twice = true) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // „Gu-GURR-gu“: tiefe, weiche Töne, das Rollen macht ein Zittern der Lautstärke
      const notes = twice ? [[0, 0.1, 390, 0.14], [0.13, 0.3, 470, 0.21], [0.46, 0.14, 400, 0.13]] : [[0, 0.26, 480, 0.19]];
      for (const [at, dur, pitch, loud] of notes) {
        const t = now + at;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(loud, t + 0.03);
        gain.gain.setValueAtTime(loud, t + dur * 0.6);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        gain.connect(this.sfxGain);

        const roll = this.ctx.createGain();
        roll.gain.setValueAtTime(0.62, t);
        const lfo = this.ctx.createOscillator();
        const depth = this.ctx.createGain();
        lfo.frequency.setValueAtTime(27, t);
        depth.gain.setValueAtTime(0.38, t);
        lfo.connect(depth);
        depth.connect(roll.gain);
        roll.connect(gain);

        for (const [type, times, share] of [["sine", 1, 0.8], ["triangle", 2, 0.16]]) {
          const osc = this.ctx.createOscillator();
          const level = this.ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(pitch * times * 0.9, t);
          osc.frequency.linearRampToValueAtTime(pitch * times, t + dur * 0.35);
          osc.frequency.linearRampToValueAtTime(pitch * times * 0.84, t + dur);
          level.gain.setValueAtTime(share, t);
          osc.connect(level);
          level.connect(roll);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        }
        lfo.start(t);
        lfo.stop(t + dur + 0.02);
      }

      if (!this.noiseBuffer) return;
      for (let i = 0; i < (twice ? 6 : 4); i++) {
        const t = now + 0.04 + i * 0.075;
        const clap = this.ctx.createBufferSource();
        const bp = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        clap.buffer = this.noiseBuffer;
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1300 - i * 90, t);
        bp.Q.value = 1.1;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.14 - i * 0.015, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        clap.connect(bp);
        bp.connect(gain);
        gain.connect(this.sfxGain);
        clap.start(t);
        clap.stop(t + 0.06);
      }
    }

    playBikeBell() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Authentische metallische Fahrradklingel: „Ring-ring!“ (2 schnelle Anschläge mit klaren Obertönen)
      const strikes = [0, 0.13];
      for (const offset of strikes) {
        const t = now + offset;
        const partials = [
          { f: 1760, v: 0.22, d: 0.26 },
          { f: 3520, v: 0.12, d: 0.2 },
          { f: 4698, v: 0.07, d: 0.15 }
        ];
        for (const p of partials) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(p.f, t);

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(p.v, t + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.001, t + p.d);

          osc.connect(gain);
          gain.connect(this.sfxGain);
          osc.start(t);
          osc.stop(t + p.d + 0.02);
        }
      }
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
