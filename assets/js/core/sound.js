/**
 * Son du musée, entièrement synthétisé avec la Web Audio API (aucun fichier à télécharger).
 *
 * - Réverbération de salle : réponse impulsionnelle générée (bruit à décroissance exponentielle),
 *   plus longue dans le Hall de pierre et la Grande Salle Rouge, sèche dans la boutique, courte dehors.
 * - Fond sonore feutré : bruit brun filtré très bas, souffle d'une grande salle, rares bruits lointains
 *   (pas étouffés, craquement de parquet, toux discrète) placés dans l'espace.
 * - Pas : déclenchés par la distance parcourue, timbre selon le sol (parquet, marbre, carrelage, béton, dalles).
 * - Effets : clic d'interaction, ouverture (papier), collecte d'un mouton (carillon spatialisé),
 *   portes monumentales (grincement et choc), lettres d'or qui tombent (impact grave et tintement).
 * Le contexte audio ne démarre qu'après un geste de l'utilisateur (règle des navigateurs).
 * Volume et coupure mémorisés (localStorage, en lecture protégée).
 */
const FLOORS = { hall: "marble", rouge: "parquet", boutique: "parquet", wc: "tile", expo: "concrete", dehors: "stone" };
const ROOM_VERB = { hall: [2.6, 0.32], rouge: [3.0, 0.3], expo: [1.6, 0.22], boutique: [1.1, 0.16], wc: [1.4, 0.28], dehors: [0.5, 0.06] };

function readPref(key, fallback) {
  try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
}
function writePref(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* stockage indisponible */ }
}

export function createSound() {
  let ctx = null;
  let master, dry, wet, verb, bed, listener;
  let muted = readPref("musee:son-coupe", false);
  let room = "dehors";
  let stepAcc = 0;
  let stepSide = 0;
  let ambientTimer = 4;
  const listeners = new Set();

  function noiseBuffer(seconds, color = "white") {
    const n = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (color === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }

  function impulse(seconds, bright) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const w = Math.random() * 2 - 1;
        lp += (w - lp) * (0.25 + bright);          // pierre : brillant ; bois : plus sourd
        d[i] = lp * Math.pow(1 - t, 3.2) * (i < 40 ? i / 40 : 1);
      }
    }
    return b;
  }

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    listener = ctx.listener;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    dry = ctx.createGain();
    wet = ctx.createGain();
    verb = ctx.createConvolver();
    dry.connect(master);
    wet.connect(verb).connect(master);
    setRoom(room, true);
    // fond feutré : bruit brun, passe-bas, très bas
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(6, "brown");
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 320;
    bed = ctx.createGain();
    bed.gain.value = 0.05;
    src.connect(lp).connect(bed).connect(dry);
    bed.connect(wet);
    src.start();
  }

  const wake = () => {
    init();
    if (ctx?.state === "suspended") ctx.resume();
  };
  addEventListener("pointerdown", wake, { capture: true });
  addEventListener("keydown", wake, { capture: true });

  function setRoom(id, instant = false) {
    room = id ?? "dehors";
    if (!ctx) return;
    const [len, mix] = ROOM_VERB[room] ?? ROOM_VERB.hall;
    verb.buffer = impulse(len, room === "hall" || room === "wc" ? 0.5 : 0.15);
    const now = ctx.currentTime;
    wet.gain.cancelScheduledValues(now);
    wet.gain.setTargetAtTime(mix, now, instant ? 0.01 : 0.4);
    dry.gain.setTargetAtTime(1 - mix * 0.5, now, instant ? 0.01 : 0.4);
  }

  /** Une voix courte : source → filtre → enveloppe → (panoramique) → sec + réverbéré. */
  function voice({ type = "noise", freq = 800, q = 1, filter = "bandpass", gain = 0.3, attack = 0.002, decay = 0.12, at = 0, pos = null, detune = 0, sweep = null }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + at;
    let src;
    if (type === "noise") {
      src = ctx.createBufferSource();
      src.buffer = noiseBuffer(Math.max(0.05, attack + decay + 0.05));
    } else {
      src = ctx.createOscillator();
      src.type = type;
      src.frequency.setValueAtTime(freq, t0);
      src.detune.value = detune;
      if (sweep) src.frequency.exponentialRampToValueAtTime(sweep, t0 + attack + decay);
    }
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    let out = src.connect(f).connect(env);
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = "HRTF";
      p.distanceModel = "inverse";
      p.refDistance = 1.5;
      p.rolloffFactor = 1.2;
      p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
      out = out.connect(p);
    }
    out.connect(dry);
    out.connect(wet);
    src.start(t0);
    src.stop(t0 + attack + decay + 0.1);
  }

  function step(surface) {
    const s = stepSide++ % 2 ? 1 : 0.9;
    const g = 0.18 * s;
    switch (surface) {
      case "parquet":
        voice({ freq: 160, filter: "lowpass", gain: g * 0.9, decay: 0.09 });
        voice({ freq: 1100, q: 2, gain: g * 0.35, decay: 0.05 });
        if (Math.random() < 0.08) voice({ type: "triangle", freq: 420, sweep: 300, filter: "bandpass", q: 6, gain: 0.05, attack: 0.02, decay: 0.25 }); // craquement
        break;
      case "marble":
        voice({ freq: 3200, q: 1.5, gain: g * 0.55, decay: 0.05 });
        voice({ freq: 220, filter: "lowpass", gain: g * 0.5, decay: 0.06 });
        break;
      case "tile":
        voice({ freq: 2600, q: 2, gain: g * 0.5, decay: 0.045 });
        break;
      case "concrete":
        voice({ freq: 600, q: 1, gain: g * 0.6, decay: 0.07 });
        break;
      default:
        voice({ freq: 900, q: 0.8, gain: g * 0.5, decay: 0.08 });
    }
  }

  const api = {
    get muted() { return muted; },
    /** Bascule le son ; renvoie le nouvel état. */
    toggle() {
      wake();
      muted = !muted;
      writePref("musee:son-coupe", muted);
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.08);
      listeners.forEach((fn) => fn(muted));
      return muted;
    },
    onChange(fn) { listeners.add(fn); },
    setRoom(id) { if (id !== room) setRoom(id); },
    /** Chaque image : position de l'écoute (caméra), pas selon la distance parcourue, bruits lointains. */
    update(dt, camera, moved, roomId) {
      if (!ctx) return;
      const p = camera.position;
      const f = camera.getWorldDirection(listener.__f || (listener.__f = camera.position.clone()));
      if (listener.positionX) {
        listener.positionX.value = p.x; listener.positionY.value = p.y; listener.positionZ.value = p.z;
        listener.forwardX.value = f.x; listener.forwardY.value = f.y; listener.forwardZ.value = f.z;
        listener.upX.value = 0; listener.upY.value = 1; listener.upZ.value = 0;
      }
      stepAcc += moved;
      if (stepAcc > 0.72) {
        stepAcc = 0;
        step(FLOORS[roomId] ?? "stone");
      }
      ambientTimer -= dt;
      if (ambientTimer <= 0 && roomId && roomId !== "dehors") {
        ambientTimer = 7 + Math.random() * 12;
        const a = Math.random() * Math.PI * 2;
        const at = { x: p.x + Math.cos(a) * 9, y: 1.2, z: p.z + Math.sin(a) * 9 };
        const r = Math.random();
        if (r < 0.55) {
          for (let i = 0; i < 4; i++) voice({ freq: 700, filter: "lowpass", gain: 0.06, decay: 0.08, at: i * 0.55, pos: at });
        } else if (r < 0.8) {
          voice({ type: "triangle", freq: 380, sweep: 260, filter: "bandpass", q: 5, gain: 0.04, attack: 0.03, decay: 0.35, pos: at });
        } else {
          voice({ freq: 500, q: 1.2, gain: 0.05, attack: 0.01, decay: 0.18, pos: at });
          voice({ freq: 420, q: 1.2, gain: 0.04, attack: 0.01, decay: 0.15, at: 0.2, pos: at });
        }
      }
    },
    /** Clic d'interaction : petit toc feutré. */
    click() { wake(); voice({ freq: 1800, q: 3, gain: 0.08, decay: 0.04 }); },
    /** Ouverture d'une fiche, d'un livre, d'un billet : froissement de papier. */
    open() { wake(); voice({ freq: 2400, q: 0.7, gain: 0.07, attack: 0.03, decay: 0.22 }); voice({ freq: 5200, q: 0.9, gain: 0.04, attack: 0.05, decay: 0.18, at: 0.05 }); },
    /** Mouton doré collecté : carillon ascendant, placé à l'endroit du mouton. */
    collect(pos) {
      wake();
      [1318.5, 1568, 1975.5, 2637].forEach((fq, i) => {
        voice({ type: "sine", freq: fq, filter: "lowpass", q: 0.5, gain: 0.14, attack: 0.004, decay: 0.9, at: i * 0.09, pos });
        voice({ type: "sine", freq: fq * 2.01, filter: "lowpass", q: 0.5, gain: 0.04, attack: 0.004, decay: 0.5, at: i * 0.09, pos });
      });
    },
    /** Dernier mouton : accord tenu. */
    fanfare() { [523.25, 659.25, 783.99, 1046.5].forEach((fq, i) => voice({ type: "triangle", freq: fq, filter: "lowpass", q: 0.4, gain: 0.08, attack: 0.05, decay: 2.2, at: i * 0.12 })); },
    /** Portes monumentales : grincement des gonds puis choc sourd contre l'embrasure. */
    door() {
      voice({ type: "sawtooth", freq: 140, sweep: 90, filter: "bandpass", q: 8, gain: 0.06, attack: 0.3, decay: 1.6 });
      voice({ type: "sawtooth", freq: 230, sweep: 170, filter: "bandpass", q: 10, gain: 0.03, attack: 0.4, decay: 1.4, at: 0.2 });
      voice({ freq: 90, filter: "lowpass", gain: 0.25, decay: 0.5, at: 2.3 });
    },
    /** Lettre d'or qui touche le toit : impact grave et tintement métallique. */
    impact(k = 1) {
      voice({ freq: 70, filter: "lowpass", gain: 0.3 * k, decay: 0.35 });
      voice({ type: "sine", freq: 880 + Math.random() * 300, filter: "lowpass", gain: 0.05 * k, attack: 0.002, decay: 0.6 });
    },
  };
  return api;
}
