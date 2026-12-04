/**
 * ProceduralAudio.js — Moteur de synthèse 100 % procédural (Web Audio API pure, 0 Ko de fichiers SFX).
 *
 * - Tampons de bruit blanc, rose (filtre de Paul Kellet) et brun pré-calculés une seule fois
 *   (zéro allocation mémoire par déclenchement, 60 FPS garantis).
 * - Micro-variations aléatoires de pitch (±5 %) et de gain sur chaque son pour éliminer tout
 *   effet robotique ou répétitif.
 * - Nettoyage strict de chaque nœud dans `onended` (zéro fuite mémoire).
 */

export class ProceduralAudio {
  /**
   * @param {AudioContext} ctx
   * @param {{ dryOut: AudioNode, wetOut?: AudioNode }} routing
   */
  constructor(ctx, { dryOut, wetOut = null }) {
    this.ctx = ctx;
    this.dryOut = dryOut;
    this.wetOut = wetOut;
    this._stepSide = 0;
    this._lastHoverAt = 0;

    // Tampons de bruit partagés (2 s chacun, point de départ aléatoire à chaque voix)
    this._whiteBuf = this._createNoiseBuffer(2.0, "white");
    this._pinkBuf = this._createNoiseBuffer(2.0, "pink");
    this._brownBuf = this._createNoiseBuffer(2.0, "brown");
  }

  /** Variation de pitch organique par défaut ±5 %. */
  _jitterPitch(freq, pct = 0.05) {
    return Math.max(20, freq * (1 + (Math.random() * 2 - 1) * pct));
  }

  /** Micro-variation d'amplitude organique par défaut ±8 %. */
  _jitterGain(gain, pct = 0.08) {
    return Math.max(0.0001, gain * (1 + (Math.random() * 2 - 1) * pct));
  }

  /** Crée un tampon de bruit réutilisable (blanc, rose ou brun). */
  _createNoiseBuffer(seconds, color) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    if (color === "white") {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } else if (color === "pink") {
      // Filtre rose de Paul Kellet (-3 dB/octave, grain naturel organique)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    } else {
      // Bruit brun (-6 dB/octave, chaleur sourde pour bois, pierre, portes)
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        data[i] = Math.max(-1, Math.min(1, last * 3.4));
      }
    }
    return buf;
  }

  /**
   * Déclenche une voix synthétisée (oscillateur ou bruit filtré) avec enveloppe ADSR,
   * balayage de fréquence optionnel, spatialisation HRTF optionnelle et nettoyage garanti.
   */
  _voice({
    source = "pink", // "white" | "pink" | "brown" | "sine" | "triangle" | "sawtooth"
    freq = 800,
    sweep = null,
    filterType = "bandpass",
    filterFreq = null,
    filterSweep = null,
    q = 1.0,
    gain = 0.12,
    attack = 0.004,
    decay = 0.08,
    sustain = 0.0001,
    release = 0.06,
    delay = 0,
    wetSend = 0.65,
    pos = null,
    pitchJitter = 0.05,
  }) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;

    const t0 = ctx.currentTime + Math.max(0, delay);
    const totalDur = Math.max(0.02, attack + decay + release);
    const peakGain = this._jitterGain(gain, 0.07);
    const f0 = this._jitterPitch(freq, pitchJitter);

    const nodesToClean = [];
    let src;
    const isNoise = source === "white" || source === "pink" || source === "brown";
    if (isNoise) {
      src = ctx.createBufferSource();
      const buf = source === "white" ? this._whiteBuf : source === "brown" ? this._brownBuf : this._pinkBuf;
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.setValueAtTime(1 + (Math.random() * 2 - 1) * pitchJitter, t0);
    } else {
      src = ctx.createOscillator();
      src.type = source;
      src.frequency.setValueAtTime(f0, t0);
      if (sweep !== null) {
        src.frequency.exponentialRampToValueAtTime(
          Math.max(20, this._jitterPitch(sweep, pitchJitter)),
          t0 + totalDur,
        );
      }
    }
    nodesToClean.push(src);

    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    const ff0 = filterFreq !== null ? this._jitterPitch(filterFreq, pitchJitter) : f0;
    flt.frequency.setValueAtTime(ff0, t0);
    if (filterSweep !== null) {
      flt.frequency.exponentialRampToValueAtTime(
        Math.max(30, this._jitterPitch(filterSweep, pitchJitter)),
        t0 + totalDur,
      );
    }
    flt.Q.setValueAtTime(q, t0);
    nodesToClean.push(flt);

    // Enveloppe ADSR exponentielle sans claquement
    const env = ctx.createGain();
    const susLevel = Math.max(0.0001, peakGain * sustain);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peakGain, t0 + Math.max(0.002, attack));
    if (sustain > 0.01 && decay > 0.002) {
      env.gain.exponentialRampToValueAtTime(susLevel, t0 + attack + decay);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + totalDur);
    } else {
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + totalDur);
    }
    nodesToClean.push(env);

    let out = src.connect(flt).connect(env);

    if (pos) {
      const panner = ctx.createPanner();
      panner.panningModel = "HRTF";
      panner.distanceModel = "inverse";
      panner.refDistance = 1.6;
      panner.maxDistance = 24;
      panner.rolloffFactor = 1.2;
      panner.positionX.setValueAtTime(pos.x, t0);
      panner.positionY.setValueAtTime(pos.y, t0);
      panner.positionZ.setValueAtTime(pos.z, t0);
      out = out.connect(panner);
      nodesToClean.push(panner);
    }

    out.connect(this.dryOut);
    if (this.wetOut && wetSend > 0) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(wetSend, t0);
      out.connect(send).connect(this.wetOut);
      nodesToClean.push(send);
    }

    src.onended = () => {
      for (const n of nodesToClean) {
        try { n.disconnect(); } catch { /* déjà déconnecté */ }
      }
    };

    const offset = isNoise ? Math.random() * 1.4 : 0;
    if (isNoise) src.start(t0, offset);
    else src.start(t0);
    src.stop(t0 + totalDur + 0.03);
  }

  /* ------------------------------------------------------------------------ */
  /* 1. Bruits de pas adaptatifs (sol + vitesse de déplacement)               */
  /* ------------------------------------------------------------------------ */

  /**
   * @param {"stone"|"gravel"|"parquet"|"marble"|"concrete"|"tile"} surface
   * @param {number} speedNorm Intensité liée à la vitesse réelle (0.7 marche lente → 1.35 course)
   */
  playFootstep(surface = "stone", speedNorm = 1.0) {
    const sideGain = this._stepSide++ % 2 === 0 ? 1.0 : 0.88;
    const g = 0.14 * sideGain * Math.max(0.65, Math.min(1.35, speedNorm));

    switch (surface) {
      case "gravel":
      case "stone":
        // Dehors : léger crissement granulaire de gravier/dalles pierre + appui doux
        this._voice({ source: "brown", filterType: "lowpass", filterFreq: 165, gain: g * 0.72, attack: 0.003, decay: 0.05, release: 0.035, wetSend: 0.12 });
        this._voice({ source: "pink", filterType: "bandpass", filterFreq: 1950, q: 1.4, gain: g * 0.42, attack: 0.004, decay: 0.038, release: 0.032, wetSend: 0.15 });
        this._voice({ source: "white", filterType: "bandpass", filterFreq: 3600, q: 2.2, gain: g * 0.18, attack: 0.002, decay: 0.025, release: 0.022, delay: 0.018, wetSend: 0.12 });
        break;

      case "parquet":
        // Galerie / Boutique : parquet bois chaleureux et creux + rare craquement subtil
        this._voice({ source: "brown", filterType: "lowpass", filterFreq: 145, gain: g * 0.92, attack: 0.003, decay: 0.055, release: 0.045, wetSend: 0.55 });
        this._voice({ source: "pink", filterType: "bandpass", filterFreq: 860, q: 2.0, gain: g * 0.34, attack: 0.002, decay: 0.032, release: 0.028, wetSend: 0.45 });
        if (Math.random() < 0.09) {
          this._voice({ source: "triangle", freq: 380, sweep: 295, filterType: "bandpass", filterFreq: 520, q: 5.5, gain: g * 0.22, attack: 0.018, decay: 0.12, release: 0.10, delay: 0.02, wetSend: 0.6 });
        }
        break;

      case "marble":
        // Hall d'entrée : talon doux sur marbre poli, légère brillance minérale
        this._voice({ source: "brown", filterType: "lowpass", filterFreq: 210, gain: g * 0.58, attack: 0.002, decay: 0.04, release: 0.035, wetSend: 0.72 });
        this._voice({ source: "pink", filterType: "bandpass", filterFreq: 2450, q: 1.8, gain: g * 0.40, attack: 0.002, decay: 0.028, release: 0.028, wetSend: 0.82 });
        break;

      case "tile":
        // Toilettes : carrelage net et plus réverbérant
        this._voice({ source: "brown", filterType: "lowpass", filterFreq: 260, gain: g * 0.46, attack: 0.002, decay: 0.032, release: 0.028, wetSend: 0.9 });
        this._voice({ source: "white", filterType: "bandpass", filterFreq: 2950, q: 2.3, gain: g * 0.36, attack: 0.002, decay: 0.024, release: 0.026, wetSend: 1.0 });
        break;

      case "concrete":
      default:
        // Salle d'exposition : béton ciré mat et feutré
        this._voice({ source: "pink", filterType: "lowpass", filterFreq: 560, gain: g * 0.62, attack: 0.003, decay: 0.045, release: 0.035, wetSend: 0.42 });
        break;
    }
  }

  /* ------------------------------------------------------------------------ */
  /* 2. Interactions HUD, Cartels & Téléportation                             */
  /* ------------------------------------------------------------------------ */

  /** Ouverture d'un cartel / livre / billet : léger son de papier épais + clic mat. */
  playCartelOpen() {
    this._voice({ source: "pink", filterType: "bandpass", filterFreq: 1650, filterSweep: 3100, q: 0.9, gain: 0.055, attack: 0.014, decay: 0.085, release: 0.09, wetSend: 0.25 });
    this._voice({ source: "triangle", freq: 1180, sweep: 920, filterType: "lowpass", filterFreq: 2200, gain: 0.032, attack: 0.002, decay: 0.022, release: 0.018, wetSend: 0.15 });
  }

  /** Fermeture d'un cartel : léger repli papier descendant + toc feutré. */
  playCartelClose() {
    this._voice({ source: "pink", filterType: "bandpass", filterFreq: 2200, filterSweep: 1050, q: 1.0, gain: 0.042, attack: 0.008, decay: 0.06, release: 0.065, wetSend: 0.2 });
    this._voice({ source: "triangle", freq: 760, sweep: 540, filterType: "lowpass", filterFreq: 1500, gain: 0.024, attack: 0.002, decay: 0.018, release: 0.016, wetSend: 0.1 });
  }

  /** Survol d'un élément interactif : tintement très feutré (anti-spam 110 ms). */
  playHover() {
    const now = performance.now();
    if (now - this._lastHoverAt < 110) return;
    this._lastHoverAt = now;
    this._voice({ source: "sine", freq: 1480, filterType: "lowpass", filterFreq: 3200, gain: 0.018, attack: 0.005, decay: 0.045, release: 0.075, wetSend: 0.35, pitchJitter: 0.04 });
    this._voice({ source: "sine", freq: 2220, filterType: "lowpass", filterFreq: 3800, gain: 0.008, attack: 0.006, decay: 0.035, release: 0.055, delay: 0.012, wetSend: 0.35, pitchJitter: 0.04 });
  }

  /** Souffle d'air discret lors d'une téléportation depuis la carte ou le sélecteur. */
  playTeleport() {
    this._voice({ source: "pink", filterType: "bandpass", filterFreq: 340, filterSweep: 1350, q: 1.4, gain: 0.065, attack: 0.09, decay: 0.12, release: 0.18, wetSend: 0.55 });
    this._voice({ source: "pink", filterType: "bandpass", filterFreq: 1100, filterSweep: 420, q: 1.2, gain: 0.045, attack: 0.06, decay: 0.10, release: 0.16, delay: 0.14, wetSend: 0.55 });
  }

  /** Clic mat d'interface. */
  playClick() {
    this._voice({ source: "pink", filterType: "bandpass", filterFreq: 1750, q: 2.6, gain: 0.055, attack: 0.002, decay: 0.022, release: 0.018, wetSend: 0.15 });
  }

  /* ------------------------------------------------------------------------ */
  /* 3. Portes (battants monumentaux + loquet doux de portes / cabines WC)    */
  /* ------------------------------------------------------------------------ */

  /**
   * @param {"cabin"|"monumental"} kind
   */
  playDoor(kind = "cabin") {
    if (kind === "monumental") {
      // Portes monumentales à l'entrée : mouvement grave des gonds et appui amorti
      this._voice({ source: "sawtooth", freq: 138, sweep: 92, filterType: "bandpass", filterFreq: 210, q: 7.5, gain: 0.048, attack: 0.28, decay: 0.85, release: 0.75, wetSend: 0.65 });
      this._voice({ source: "sawtooth", freq: 228, sweep: 174, filterType: "bandpass", filterFreq: 340, q: 9.0, gain: 0.024, attack: 0.35, decay: 0.75, release: 0.65, delay: 0.18, wetSend: 0.65 });
      this._voice({ source: "brown", filterType: "lowpass", filterFreq: 95, gain: 0.19, attack: 0.01, decay: 0.18, release: 0.28, delay: 2.25, wetSend: 0.75 });
      return;
    }
    // Passage porte / cabine WC : loquet laiton mécanique doux + léger battant bois
    this._voice({ source: "triangle", freq: 2150, sweep: 1380, filterType: "bandpass", filterFreq: 2200, q: 3.2, gain: 0.036, attack: 0.002, decay: 0.024, release: 0.02, wetSend: 0.45 });
    this._voice({ source: "pink", filterType: "bandpass", filterFreq: 680, q: 1.8, gain: 0.032, attack: 0.003, decay: 0.028, release: 0.025, delay: 0.024, wetSend: 0.45 });
    this._voice({ source: "brown", filterType: "lowpass", filterFreq: 195, filterSweep: 115, gain: 0.055, attack: 0.025, decay: 0.11, release: 0.12, delay: 0.05, wetSend: 0.6 });
  }

  /* ------------------------------------------------------------------------ */
  /* 4. Événements du musée (moutons dorés, lettres d'intro, vie lointaine)   */
  /* ------------------------------------------------------------------------ */

  playCollect(pos) {
    [1318.5, 1568, 1975.5, 2637].forEach((fq, i) => {
      this._voice({ source: "sine", freq: fq, filterType: "lowpass", filterFreq: 5500, gain: 0.11, attack: 0.004, decay: 0.4, release: 0.55, delay: i * 0.085, pos, wetSend: 0.85, pitchJitter: 0.01 });
      this._voice({ source: "sine", freq: fq * 2.005, filterType: "lowpass", filterFreq: 7000, gain: 0.03, attack: 0.004, decay: 0.22, release: 0.32, delay: i * 0.085, pos, wetSend: 0.85, pitchJitter: 0.01 });
    });
  }

  playFanfare() {
    [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((fq, i) => {
      this._voice({ source: "triangle", freq: fq, filterType: "lowpass", filterFreq: 2600, gain: 0.065, attack: 0.045, decay: 0.9, release: 1.3, delay: i * 0.11, wetSend: 0.85, pitchJitter: 0.008 });
    });
  }

  playImpact(intensity = 1) {
    const k = Math.max(0.2, Math.min(1.2, intensity));
    this._voice({ source: "brown", filterType: "lowpass", filterFreq: 85, gain: 0.22 * k, attack: 0.004, decay: 0.16, release: 0.22, wetSend: 0.35 });
    this._voice({ source: "sine", freq: 920 + Math.random() * 240, filterType: "lowpass", filterFreq: 2600, gain: 0.038 * k, attack: 0.002, decay: 0.25, release: 0.35, wetSend: 0.5 });
  }

  /** Subtil détail de vie de musée au loin (pas étouffés ou craquement lointain). */
  playDistantLife(origin) {
    const a = Math.random() * Math.PI * 2;
    const at = { x: origin.x + Math.cos(a) * 10, y: 1.2, z: origin.z + Math.sin(a) * 10 };
    if (Math.random() < 0.65) {
      for (let i = 0; i < 3; i++) {
        this._voice({ source: "brown", filterType: "lowpass", filterFreq: 420, gain: 0.035, attack: 0.005, decay: 0.05, release: 0.04, delay: i * 0.56, pos: at, wetSend: 0.85 });
      }
    } else {
      this._voice({ source: "triangle", freq: 360, sweep: 250, filterType: "bandpass", filterFreq: 480, q: 5, gain: 0.024, attack: 0.03, decay: 0.16, release: 0.18, pos: at, wetSend: 0.85 });
    }
  }
}
