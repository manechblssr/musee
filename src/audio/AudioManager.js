/**
 * AudioManager.js — Chef d'orchestre audio du musée 3D (Three.js + Web Audio API).
 *
 * - Boucles musicales sans coupure à fondu enchaîné égal-puissance (2,5 s) pour
 *   `public/audio/exterior_garden.mp3` et `public/audio/gallery_interior.mp3`.
 * - Transition fluide Intérieur / Extérieur (2,0 s) avec filtre passe-bas (`BiquadFilterNode`)
 *   sur la piste extérieure pour simuler l'isolation acoustique des murs.
 * - Spatialisation 3D (`THREE.AudioListener` + `THREE.PositionalAudio`) pour
 *   `public/audio/water_ambience.mp3` sur la fontaine du parvis et les lavabos des toilettes.
 * - Bruitages 100 % procéduraux délégués à `ProceduralAudio.js`.
 * - Déblocage navigateur avec fondu d'entrée global de 1,5 s, bouton muet sans claquement
 *   (`exponentialRampToValueAtTime`) et persistance `localStorage`.
 */
import * as THREE from "three";
import { LITE } from "../../assets/js/core/device.js";
import { getWasm } from "../../assets/js/core/wasm.js";

const PREF_KEY = "musee:son-coupe";
const MASTER_LEVEL = 0.85;
const CROSSFADE_SEC = 2.5;
const ZONE_FADE_SEC = 2.0;
const UNLOCK_FADE_SEC = 1.5;

const TRACK_URLS = {
  exterior: "public/audio/exterior_garden.mp3",
  interior: "public/audio/gallery_interior.mp3",
  water: "public/audio/water_ambience.mp3",
};

const FLOORS = {
  hall: "marble",
  rouge: "parquet",
  boutique: "parquet",
  wc: "tile",
  expo: "concrete",
  dehors: "stone",
};

const ROOM_VERB = {
  hall: [2.4, 0.30],
  rouge: [2.8, 0.28],
  expo: [1.5, 0.20],
  boutique: [1.0, 0.15],
  wc: [1.45, 0.34],
  dehors: [0.45, 0.05],
};

// Emplacements 3D (coordonnées Three.js : X, Y, Z) des sources d'eau spatialisées
const WATER_SOURCES = [
  {
    id: "fountain",
    pos: [17.6, 1.1, 13.0],
    refDistance: 2.5,
    maxDistance: 18.0,
    rolloffFactor: 1.5,
    baseVolume: 0.42,
    onlyInsideRoom: null, // audible sur le parvis / jardin extérieur
  },
  {
    id: "wc-basins",
    pos: [-21.1, 1.05, 12.6],
    refDistance: 1.6,
    maxDistance: 8.5,
    rolloffFactor: 1.8,
    baseVolume: 0.34,
    onlyInsideRoom: "wc", // strictement confiné à l'espace toilettes
  },
];

// Courbes égal-puissance précalculées (sin / cos sur [0, π/2])
const CURVE_STEPS = 128;
const FADE_IN_CURVE = new Float32Array(CURVE_STEPS);
const FADE_OUT_CURVE = new Float32Array(CURVE_STEPS);
for (let i = 0; i < CURVE_STEPS; i++) {
  const t = i / (CURVE_STEPS - 1);
  FADE_IN_CURVE[i] = Math.max(0.0001, Math.sin(t * Math.PI * 0.5));
  FADE_OUT_CURVE[i] = Math.max(0.0001, Math.cos(t * Math.PI * 0.5));
}

function readMutedPref() {
  try {
    const v = localStorage.getItem(PREF_KEY);
    return v === null ? false : JSON.parse(v) === true;
  } catch {
    return false;
  }
}

function writeMutedPref(val) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(Boolean(val)));
  } catch { /* stockage indisponible */ }
}

/** Trois minutes décodées pèsent 64 Mo : sur téléphone, 32 kHz suffisent à une ambiance et rendent un tiers de la place. */
async function decoder(ctx, octets) {
  if (LITE) {
    try {
      return await new OfflineAudioContext(2, 1, 32000).decodeAudioData(octets.slice(0));
    } catch { /* fréquence refusée par ce navigateur : décodage habituel */ }
  }
  return ctx.decodeAudioData(octets);
}

/**
 * Lecteur de boucle infinie à fondu enchaîné égal-puissance (2,5 s)
 * avec nettoyage complet de chaque `AudioBufferSourceNode` et `GainNode` terminé.
 */
class EqualPowerLooper {
  constructor(ctx, buffer, outputNode, fadeSec = CROSSFADE_SEC) {
    this.ctx = ctx;
    this.buffer = buffer;
    this.outputNode = outputNode;
    this.fadeSec = Math.min(fadeSec, Math.max(0.25, buffer.duration * 0.25));
    this._running = false;
    this._timer = 0;
    this._active = new Set();
  }

  start() {
    if (this._running || !this.buffer) return;
    this._running = true;
    this._scheduleSegment(this.ctx.currentTime + 0.04, true);
  }

  _scheduleSegment(startTime, isFirst) {
    if (!this._running) return;
    const ctx = this.ctx;
    const dur = this.buffer.duration;
    const fade = this.fadeSec;
    const fadeOutAt = startTime + Math.max(fade + 0.1, dur - fade);

    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    const gain = ctx.createGain();

    if (isFirst) {
      gain.gain.setValueAtTime(1.0, startTime);
    } else {
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.setValueCurveAtTime(FADE_IN_CURVE, startTime, fade);
    }
    gain.gain.setValueCurveAtTime(FADE_OUT_CURVE, fadeOutAt, fade);

    src.connect(gain).connect(this.outputNode);
    const entry = { src, gain };
    this._active.add(entry);

    src.onended = () => {
      this._active.delete(entry);
      try { src.disconnect(); } catch { /* noop */ }
      try { gain.disconnect(); } catch { /* noop */ }
    };

    src.start(startTime);
    src.stop(startTime + dur + 0.05);

    // Planifie le recouvrement suivant ~500 ms avant `fadeOutAt` (précision échantillon Web Audio)
    const leadMs = Math.max(50, (fadeOutAt - ctx.currentTime - 0.5) * 1000);
    this._timer = setTimeout(() => this._scheduleSegment(fadeOutAt, false), leadMs);
  }

  stop() {
    this._running = false;
    clearTimeout(this._timer);
    this._timer = 0;
    for (const { src, gain } of this._active) {
      try { src.onended = null; src.stop(); src.disconnect(); } catch { /* noop */ }
      try { gain.disconnect(); } catch { /* noop */ }
    }
    this._active.clear();
  }
}

export class AudioManager {
  /**
   * @param {{ camera?: THREE.Camera, scene?: THREE.Scene }} opts
   */
  constructor({ camera = null, scene = null } = {}) {
    this.camera = camera;
    this.scene = scene;

    this.ctx = null;
    this.listener = null;
    this.masterGain = null;
    this.musicBus = null;
    this.sfxDry = null;
    this.sfxWet = null;
    this.convolver = null;
    this.sfx = null;

    // Bus ambiances Extérieur / Intérieur
    this._extFilter = null;
    this._extGain = null;
    this._intGain = null;
    this._extLooper = null;
    this._intLooper = null;

    // Sources spatialisées Three.js (fontaine + lavabos WC)
    this._waterNodes = [];
    this._buffers = { exterior: null, interior: null, water: null };
    this._pistes = {};   // chargements en cours ou faits, par piste
    this._reprise = {};  // après un échec : pas de nouvel essai avant cette heure
    this._ecoute = 0;    // secondes de visite avec le son

    this._muted = readMutedPref();
    this._unlocked = false;
    this._room = "dehors";
    this._isOutside = true;
    this._stepAcc = 0;
    this._ambientTimer = 6;
    this._lastDoorAt = 0;
    this._wasInWcInner = false;
    this._listeners = new Set();
    this._disposed = false;
    this._tmpVec = new THREE.Vector3();
    this._verbCache = new Map();
  }

  get muted() {
    return this._muted;
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  /** Attache la caméra et la scène si créées après l'instanciation. */
  attach(camera, scene) {
    this.camera = camera;
    this.scene = scene;
    if (this.listener && this.camera && !this.listener.parent) {
      this.camera.add(this.listener);
    }
    this._attachWaterAnchors();
  }

  /** Initialise le graphe Web Audio + `THREE.AudioListener` unique. */
  _initGraph() {
    if (this.ctx || this._disposed) return;

    this.listener = new THREE.AudioListener();
    if (this.camera) this.camera.add(this.listener);
    const ctx = this.listener.context;
    this.ctx = ctx;

    // Gain maître unique : musique + spatialisation 3D + SFX procéduraux passent tous ici
    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.masterGain.connect(ctx.destination);

    // Reroute la sortie du THREE.AudioListener dans notre masterGain pour un mute/fade unifié sans clic
    try {
      this.listener.gain.disconnect();
      this.listener.gain.connect(this.masterGain);
    } catch { /* fallback : listener déjà routé */ }

    // Bus musique d'ambiance
    this.musicBus = ctx.createGain();
    this.musicBus.gain.setValueAtTime(1.0, ctx.currentTime);
    this.musicBus.connect(this.masterGain);

    // Chaîne extérieure : Looper → Lowpass (isolation murs) → Gain → musicBus
    this._extFilter = ctx.createBiquadFilter();
    this._extFilter.type = "lowpass";
    this._extFilter.frequency.setValueAtTime(this._isOutside ? 18000 : 380, ctx.currentTime);
    this._extFilter.Q.setValueAtTime(0.7, ctx.currentTime);

    this._extGain = ctx.createGain();
    this._extGain.gain.setValueAtTime(this._isOutside ? 0.32 : 0.04, ctx.currentTime);
    this._extFilter.connect(this._extGain).connect(this.musicBus);

    // Chaîne intérieure : Looper → Gain → musicBus
    this._intGain = ctx.createGain();
    this._intGain.gain.setValueAtTime(this._isOutside ? 0.0001 : 0.26, ctx.currentTime);
    this._intGain.connect(this.musicBus);

    // Bus SFX procéduraux : sec + réverbération de salle adaptative
    this.sfxDry = ctx.createGain();
    this.sfxWet = ctx.createGain();
    this.convolver = ctx.createConvolver();
    this.sfxDry.connect(this.masterGain);
    this.sfxWet.connect(this.convolver).connect(this.masterGain);

    const wasm = getWasm();
    this.sfx = wasm?.WasmProceduralAudio ? new wasm.WasmProceduralAudio(ctx, this.sfxDry, this.sfxWet) : null;
    this._applyRoomReverb(this._room, true);
    this._attachWaterAnchors();
  }

  /** Télécharge et décode une piste, une seule fois ; un échec est réessayé plus tard, sans insister. */
  _charger(key) {
    if (this._pistes[key] || !this.ctx || this._disposed) return this._pistes[key];
    if ((this._reprise[key] ?? 0) > performance.now()) return null;
    this._pistes[key] = (async () => {
      try {
        const res = await fetch(TRACK_URLS[key]);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arr = await res.arrayBuffer();
        if (this._disposed || !this.ctx) return;
        this._buffers[key] = await decoder(this.ctx, arr);
        if (this._disposed) return;
        this._startMusicLoops();
        this._startWaterSources();
      } catch (err) {
        console.warn(`[AudioManager] Impossible de charger ${TRACK_URLS[key]}:`, err);
        this._pistes[key] = null;
        this._reprise[key] = performance.now() + 30000;
      }
    })();
    return this._pistes[key];
  }

  /**
   * Chaque piste (4 Mo) n'est demandée que lorsqu'elle devient audible : l'ambiance du lieu où l'on est,
   * l'autre une fois la visite lancée, l'eau à l'approche de la fontaine ou des lavabos. Rien tant que le son est coupé.
   */
  _suivrePistes(dt, p) {
    if (this._muted) return;
    this._ecoute += dt;
    this._charger(this._isOutside ? "exterior" : "interior");
    if (this._ecoute > 25) this._charger(this._isOutside ? "interior" : "exterior");
    if (!this._pistes.water && WATER_SOURCES.some(({ pos, maxDistance, onlyInsideRoom }) =>
      (!onlyInsideRoom || this._room === onlyInsideRoom || this._room === "boutique") && Math.hypot(p.x - pos[0], p.z - pos[2]) < maxDistance * 0.85)) this._charger("water");
  }

  _startMusicLoops() {
    if (!this.ctx || !this._unlocked) return;
    if (this._buffers.exterior && !this._extLooper) {
      this._extLooper = new EqualPowerLooper(this.ctx, this._buffers.exterior, this._extFilter, CROSSFADE_SEC);
      this._extLooper.start();
    }
    if (this._buffers.interior && !this._intLooper) {
      this._intLooper = new EqualPowerLooper(this.ctx, this._buffers.interior, this._intGain, CROSSFADE_SEC);
      this._intLooper.start();
    }
  }

  _attachWaterAnchors() {
    if (!this.listener || !this.scene || this._waterNodes.length) return;
    for (const cfg of WATER_SOURCES) {
      const anchor = new THREE.Object3D();
      anchor.name = `Audio_${cfg.id}`;
      anchor.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      const posAudio = new THREE.PositionalAudio(this.listener);
      posAudio.setDistanceModel("inverse");
      posAudio.setRefDistance(cfg.refDistance);
      posAudio.setMaxDistance(cfg.maxDistance);
      posAudio.setRolloffFactor(cfg.rolloffFactor);
      posAudio.setLoop(true);
      posAudio.setVolume(0);
      anchor.add(posAudio);
      this.scene.add(anchor);
      this._waterNodes.push({ cfg, anchor, audio: posAudio, started: false });
    }
  }

  _startWaterSources() {
    if (!this._buffers.water || !this._unlocked) return;
    this._attachWaterAnchors();
    for (const item of this._waterNodes) {
      if (item.started) continue;
      item.audio.setBuffer(this._buffers.water);
      item.audio.play();
      item.started = true;
    }
  }

  /**
   * Débloque l'AudioContext au clic sur le bouton d'entrée (ou premier geste)
   * avec un fondu d'entrée global de 1,5 seconde.
   */
  unlock({ fadeIn = UNLOCK_FADE_SEC } = {}) {
    this._initGraph();
    if (!this.ctx) return Promise.resolve();

    const firstUnlock = !this._unlocked;
    this._unlocked = true;

    const resumeP = this.ctx.state === "suspended" ? this.ctx.resume().catch(() => {}) : Promise.resolve();
    if (!this._muted) this._charger(this._isOutside ? "exterior" : "interior");

    return resumeP.then(() => {
      if (this._disposed || !this.ctx) return;
      if (firstUnlock) {
        const now = this.ctx.currentTime;
        const g = this.masterGain.gain;
        g.cancelScheduledValues(now);
        if (this._muted) {
          g.setValueAtTime(0.0001, now);
        } else {
          g.setValueAtTime(0.0001, now);
          g.exponentialRampToValueAtTime(MASTER_LEVEL, now + Math.max(0.08, fadeIn));
        }
      }
      this._startMusicLoops();
      this._startWaterSources();
    });
  }

  /** Bascule muet / actif avec rampe exponentielle sans claquement et sauvegarde `localStorage`. */
  toggleMute() {
    this._muted = !this._muted;
    writeMutedPref(this._muted);
    if (!this._unlocked) {
      this.unlock({ fadeIn: 0.25 });
    } else if (this.ctx && this.masterGain) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime;
      const g = this.masterGain.gain;
      const cur = Math.max(0.0001, g.value);
      g.cancelScheduledValues(now);
      g.setValueAtTime(cur, now);
      g.exponentialRampToValueAtTime(this._muted ? 0.0001 : MASTER_LEVEL, now + 0.18);
    }
    this._listeners.forEach((fn) => fn(this._muted));
    return this._muted;
  }

  /** Alias rétrocompatible avec l'ancien `sound.toggle()`. */
  toggle() {
    return this.toggleMute();
  }

  /** Réponse impulsionnelle procédurale mise en cache par salle. */
  _getImpulse(roomId) {
    if (this._verbCache.has(roomId)) return this._verbCache.get(roomId);
    const [seconds] = ROOM_VERB[roomId] ?? ROOM_VERB.hall;
    const bright = roomId === "hall" || roomId === "wc" ? 0.48 : 0.16;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const data = buf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const w = Math.random() * 2 - 1;
        lp += (w - lp) * (0.24 + bright);
        data[i] = lp * Math.pow(1 - t, 3.2) * (i < 48 ? i / 48 : 1);
      }
    }
    this._verbCache.set(roomId, buf);
    return buf;
  }

  _applyRoomReverb(roomId, instant = false) {
    if (!this.ctx || !this.convolver) return;
    const [, mix] = ROOM_VERB[roomId] ?? ROOM_VERB.hall;
    this.convolver.buffer = this._getImpulse(roomId);
    const now = this.ctx.currentTime;
    const tau = instant ? 0.01 : 0.35;
    this.sfxWet.gain.cancelScheduledValues(now);
    this.sfxWet.gain.setTargetAtTime(mix, now, tau);
    this.sfxDry.gain.cancelScheduledValues(now);
    this.sfxDry.gain.setTargetAtTime(1 - mix * 0.45, now, tau);
  }

  /** Transition fluide (2 s) entre ambiance extérieure (filtrée lowpass dedans) et intérieure. */
  _applyZone(outside, instant = false) {
    this._isOutside = outside;
    if (!this.ctx || !this._extGain || !this._intGain || !this._extFilter) return;
    const now = this.ctx.currentTime;
    const dur = instant ? 0.02 : ZONE_FADE_SEC;

    const extTarget = outside ? 0.32 : 0.042; // léger jardin assourdi à travers les murs/fenêtres
    const intTarget = outside ? 0.0001 : 0.26;
    const cutoffTarget = outside ? 18000 : 380; // lowpass simulant l'épaisseur des murs du musée

    for (const [param, target] of [
      [this._extGain.gain, extTarget],
      [this._intGain.gain, intTarget],
      [this._extFilter.frequency, cutoffTarget],
    ]) {
      const cur = Math.max(0.0001, param.value);
      param.cancelScheduledValues(now);
      param.setValueAtTime(cur, now);
      param.exponentialRampToValueAtTime(Math.max(0.0001, target), now + dur);
    }
  }

  /** Met à jour la salle courante, la réverbération et déclenche un loquet doux aux passages de porte WC. */
  setRoom(roomId) {
    const next = roomId ?? "dehors";
    if (next === this._room) return;
    const prev = this._room;
    this._room = next;

    // Passage par la porte des toilettes (Boutique ↔ Toilettes) : doux loquet mécanique
    if ((prev === "boutique" && next === "wc") || (prev === "wc" && next === "boutique")) {
      const now = performance.now();
      if (now - this._lastDoorAt > 1400) {
        this._lastDoorAt = now;
        this.playDoor("cabin");
      }
    }

    this._applyRoomReverb(next, false);
  }

  /**
   * Boucle temps réel (60 FPS) :
   * - Détection Intérieur / Extérieur + filtre passe-bas des murs
   * - Bruits de pas adaptatifs selon vitesse et nature du sol
   * - Modulation douce des sources spatialisées d'eau (clamping propre au-delà de `maxDistance`)
   * - Détection des portes de cabines dans les toilettes
   */
  update(dt, camera, moved, roomId) {
    if (!this.ctx || !this._unlocked || this._disposed) return;

    const p = camera.position;
    // Détection précise Intérieur vs Extérieur (les toilettes ont Z > 8 mais sont à l'intérieur en X < -12.9)
    const outside = roomId === "dehors" || (roomId == null && p.z > 8.1 && p.x > -12.9);
    if (outside !== this._isOutside) {
      this._applyZone(outside, false);
    }

    this._suivrePistes(dt, p);

    // Passage des portes intérieures des cabines/espaces Toilettes (seuil Z ≈ 9.4 dans wc)
    if (roomId === "wc") {
      const inInner = p.z > 9.45;
      if (inInner !== this._wasInWcInner) {
        this._wasInWcInner = inInner;
        const now = performance.now();
        if (now - this._lastDoorAt > 1500) {
          this._lastDoorAt = now;
          this.playDoor("cabin");
        }
      }
    } else {
      this._wasInWcInner = false;
    }

    // Atténuation réaliste + confinement par zone des sources THREE.PositionalAudio d'eau
    for (const item of this._waterNodes) {
      if (!item.started) continue;
      const { cfg, anchor, audio } = item;
      const dist = p.distanceTo(anchor.position);
      let targetVol = cfg.baseVolume;
      if (cfg.onlyInsideRoom && roomId !== cfg.onlyInsideRoom) {
        targetVol = 0;
      } else if (!cfg.onlyInsideRoom && !outside) {
        // Fontaine extérieure très étouffée si l'on est dedans près de l'aile Est
        targetVol = dist < cfg.maxDistance ? cfg.baseVolume * 0.14 : 0;
      } else if (dist >= cfg.maxDistance) {
        targetVol = 0;
      } else if (dist > cfg.maxDistance * 0.72) {
        // Fermeture douce entre 72 % et 100 % de maxDistance (évite toute coupure sèche)
        const k = 1 - (dist - cfg.maxDistance * 0.72) / (cfg.maxDistance * 0.28);
        targetVol = cfg.baseVolume * k * k;
      }
      const cur = audio.getVolume();
      const next = cur + (targetVol - cur) * Math.min(1, dt * 6);
      if (Math.abs(next - cur) > 0.001) audio.setVolume(next);
    }

    // Bruits de pas synchronisés sur la vitesse réelle du joueur (distance + cadence adaptée)
    if (moved > 0 && dt > 0) {
      const speed = moved / dt; // m/s (~3.2 marche, ~5.5 course)
      const speedNorm = Math.max(0.7, Math.min(1.32, speed / 3.4));
      const stride = 0.66 + Math.min(0.24, speed * 0.032);
      this._stepAcc += moved;
      if (this._stepAcc >= stride) {
        this._stepAcc = 0;
        const surface = outside ? (p.z < -8 ? "gravel" : "stone") : (FLOORS[roomId] ?? "stone");
        this.sfx?.play_footstep(surface, speedNorm);
      }
    }

    // Discrets échos de vie de musée au loin dans les grandes salles
    if (!outside && (roomId === "hall" || roomId === "rouge" || roomId === "expo")) {
      this._ambientTimer -= dt;
      if (this._ambientTimer <= 0) {
        this._ambientTimer = 11 + Math.random() * 16;
        this.sfx?.play_distant_life(p.x, p.z);
      }
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Façades SFX procéduraux (zéro son tant que muet ou non débloqué)         */
  /* ------------------------------------------------------------------------ */

  playClick() { if (!this._muted && this.sfx) this.sfx.play_click(); }
  playHover() { if (!this._muted && this.sfx) this.sfx.play_hover(); }
  playCartelOpen() { if (!this._muted && this.sfx) this.sfx.play_cartel_open(); }
  playCartelClose() { if (!this._muted && this.sfx) this.sfx.play_cartel_close(); }
  playTeleport() { if (!this._muted && this.sfx) this.sfx.play_teleport(); }
  playDoor(kind = "cabin") { if (!this._muted && this.sfx) this.sfx.play_door(kind); }
  playCollect(pos) { if (!this._muted && this.sfx) this.sfx.play_collect(pos?.x ?? 0, pos?.y ?? 1.2, pos?.z ?? 0); }
  playFanfare() { if (!this._muted && this.sfx) this.sfx.play_fanfare(); }
  playImpact(k = 1) { if (!this._muted && this.sfx) this.sfx.play_impact(k); }

  // Alias rétrocompatibles avec l'API historique de sound.js
  click() { this.playClick(); }
  open() { this.playCartelOpen(); }
  close() { this.playCartelClose(); }
  hover() { this.playHover(); }
  teleport() { this.playTeleport(); }
  door(kind = "monumental") { this.playDoor(kind); }
  collect(pos) { this.playCollect(pos); }
  fanfare() { this.playFanfare(); }
  impact(k = 1) { this.playImpact(k); }

  /** Libère proprement toutes les ressources audio (boucles, sources 3D, contexte). */
  dispose() {
    this._disposed = true;
    this._extLooper?.stop();
    this._intLooper?.stop();
    for (const item of this._waterNodes) {
      try { if (item.audio.isPlaying) item.audio.stop(); item.audio.disconnect(); } catch { /* noop */ }
      item.anchor.parent?.remove(item.anchor);
    }
    this._waterNodes.length = 0;
    if (this.listener?.parent) this.listener.parent.remove(this.listener);
    this._verbCache.clear();
    this._listeners.clear();
    if (this.ctx && this.ctx.state !== "closed") {
      this.ctx.close().catch(() => {});
    }
  }
}
