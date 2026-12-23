/**
 * Le visiteur lui-même : pseudo, personnage (modèle et graine, voir data/distribution.js), visite en ligne ou non.
 * Choisi à l'entrée du musée, gardé sur l'appareil ; il signe les commentaires (et son PNJ),
 * le livre d'or, et le représente auprès des autres visiteurs connectés.
 */
import { checkPseudo, safePseudo } from "../core/pseudo.js";
import { coder, OWNER_MODEL, PUBLICS } from "./distribution.js";

// pseudo mémorisé relu avec les règles du moment : s'il n'est plus valide, on le vide
const validName = (v) => { const r = checkPseudo(v); return r.ok ? r.name : ""; };

const KEY = "musee:moi";
const MODELS = 4;
/** N'importe lequel des dix-huit visiteurs. */
const auHasard = () => { const [r] = crypto.getRandomValues(new Uint32Array(1)); return coder(r % PUBLICS, r >>> 16); };

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v === "object") {
      const connu = Number.isInteger(v.model) && v.model >= 0 && v.model < MODELS && Number(v.seed) >>> 0;
      return {
        name: validName(v.name ?? ""),
        ...(connu ? { model: v.model, seed: Number(v.seed) >>> 0 } : auHasard()),
        online: v.online !== false,
        known: true,
      };
    }
  } catch { /* rien de mémorisé */ }
  // ancien réglage du formulaire de commentaire, s'il existe
  let old = null;
  try { old = JSON.parse(localStorage.getItem("musee:mon-visiteur") ?? "null"); } catch { /* aucun */ }
  return {
    name: "",
    ...(Number.isInteger(old?.model) && Number(old.seed) >>> 0 ? { model: old.model % MODELS, seed: Number(old.seed) >>> 0 } : auHasard()),
    online: true,
    known: false,
  };
}

let me = load();
// créateur reconnu par le serveur : profil fixe, jamais enregistré sur l'appareil
// (le serveur ignore ce que le site prétend : il refait la vérification à chaque envoi)
let owner = null;

export const moi = {
  get: () => ({ ...(owner ?? me) }),
  get owner() { return Boolean(owner); },
  /** Le serveur a reconnu le créateur : « Manech », son personnage exclusif, visite en ligne. */
  setOwner() { owner = { name: "Manech", model: OWNER_MODEL, seed: 1, online: true, known: true, owner: true }; },
  /** Pseudo affiché : celui choisi, sinon « Visiteur ». */
  get name() { return owner ? owner.name : safePseudo(me.name); },
  set(patch) {
    me = { ...me, ...patch, name: validName(patch.name ?? me.name), known: true };
    try { localStorage.setItem(KEY, JSON.stringify({ name: me.name, model: me.model, seed: me.seed, online: me.online })); } catch { /* stockage indisponible */ }
    return moi.get();
  },
};
