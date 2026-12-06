/**
 * Pont d'initialisation du module Rust compilé en WebAssembly (`pkg/musee_web.js`).
 * Fournit la logique métier (`musee-core`) et la synthèse audio (`WasmProceduralAudio`).
 */
import init, * as bindings from "../../../pkg/musee_web.js";

let readyPromise = null;
let loaded = null;

export function initWasm() {
  if (!readyPromise) {
    readyPromise = init()
      .then(() => {
        loaded = bindings;
        return bindings;
      })
      .catch((err) => {
        console.warn("[WASM] Échec d'initialisation :", err);
        return null;
      });
  }
  return readyPromise;
}

export function getWasm() {
  return loaded;
}
