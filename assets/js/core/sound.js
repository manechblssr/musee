/**
 * Point d'entrée audio du musée — délègue au moteur modulaire `src/audio/AudioManager.js`
 * (boucles égal-puissance, transitions Intérieur/Extérieur lowpass, spatialisation 3D
 * Three.js et synthèse procédurale 100 % Web Audio API).
 */
import { AudioManager } from "../../../src/audio/AudioManager.js";

export function createSound(opts = {}) {
  return new AudioManager(opts);
}
