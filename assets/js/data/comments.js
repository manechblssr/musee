/**
 * Commentaires des visiteurs sur les œuvres, partagés entre tous les visiteurs du musée.
 * Chaque commentaire porte son visiteur 3D : un modèle et une graine, que data/distribution.js traduit en personnage.
 * Source : l'API publique (core/api.js) ; une copie est gardée sur l'appareil pour un affichage
 * immédiat au chargement. Si le serveur est injoignable, le commentaire est gardé sur l'appareil
 * (marqué « local ») et le musée continue de fonctionner.
 * Tout ce qui est lu (serveur ou stockage) est relu défensivement avant affichage.
 */
import { cleanName, cleanText, sanitizeEntry } from "../core/security.js";
import { longDate } from "../core/i18n.js";
import { api, apiEnabled } from "../core/api.js";

const KEY = "musee:commentaires";
const MINE = "musee:mes-commentaires"; // id -> jeton de suppression (ou "local")
const MAX_PER_WORK = 12;
const MODELS = 5; // 0-3 : ouverts à tous ; 4 : le créateur (attribué par le serveur seulement)
const listeners = new Set();

const readJSON = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? fb; } catch { return fb; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

/** Graine stable pour les anciens commentaires sans graine. */
function seedOf(str) {
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Relecture défensive : champs attendus seulement, textes nettoyés et bornés. */
function clean(c) {
  if (!c || typeof c.work !== "string" || typeof c.id !== "string") return null;
  const e = sanitizeEntry(c);
  if (!e) return null;
  const model = Number.isInteger(c.model) && c.model >= 0 && c.model < MODELS ? c.model : null;
  return {
    id: c.id.slice(0, 40), work: c.work.slice(0, 60), name: e.name, text: e.text, date: e.date,
    model, seed: Number.isFinite(Number(c.seed)) ? Number(c.seed) >>> 0 : seedOf(c.id + e.name),
    ...replyOf(c),
    ...(c.local ? { local: true } : {}),
  };
}

/** Réponse du créateur, relue comme le reste. */
export function replyOf(c) {
  const text = typeof c?.reply === "string" ? cleanText(c.reply, 400) : "";
  return text ? { reply: text, replyDate: typeof c.replyDate === "string" ? c.replyDate.slice(0, 40) : "" } : {};
}

const capPerWork = (list) => {
  const count = new Map();
  return list.slice().reverse().filter((c) => {
    const n = (count.get(c.work) ?? 0) + 1;
    count.set(c.work, n);
    return n <= MAX_PER_WORK;
  }).reverse();
};

let all = (() => { const v = readJSON(KEY, []); return Array.isArray(v) ? v.map(clean).filter(Boolean).slice(-400) : []; })();
let mine = readJSON(MINE, {});
if (!mine || typeof mine !== "object") mine = {};
let shared = false; // dernière synchronisation réussie

// nettoyage ponctuel demandé : le visiteur laissé sur SmartLine quitte le musée (une seule fois par appareil)
try {
  if (!localStorage.getItem("musee:nettoyage-smartline-1")) {
    all = all.filter((c) => c.work !== "smartline");
    localStorage.setItem("musee:nettoyage-smartline-1", "1");
  }
} catch { /* stockage indisponible */ }

const save = () => { writeJSON(KEY, all); writeJSON(MINE, mine); };
const emit = (ev) => listeners.forEach((fn) => fn(ev));

export const comments = {
  list: () => all.slice(),
  forWork: (work) => all.filter((c) => c.work === work),
  isMine: (id) => Object.hasOwn(mine, id),
  get shared() { return shared; },
  get online() { return apiEnabled; },

  /** Récupère les commentaires publiés par tous ; garde ceux restés sur l'appareil faute de réseau. */
  async sync() {
    if (!apiEnabled) return false;
    try {
      const remote = (await api.comments()).map(clean).filter(Boolean);
      const localOnly = all.filter((c) => c.local);
      const before = all.map((c) => c.id).join();
      all = capPerWork([...remote, ...localOnly]);
      shared = true;
      // jetons des commentaires qui ne sont plus publiés : inutiles
      const ids = new Set(all.map((c) => c.id));
      for (const id of Object.keys(mine)) if (!ids.has(id)) delete mine[id];
      save();
      if (all.map((c) => c.id).join() !== before) emit({ type: "sync" });
      return true;
    } catch {
      shared = false;
      return false;
    }
  },

  /**
   * Publie un commentaire. Renvoie { entry, shared } ; lève une ApiError si le serveur refuse
   * (validation, fréquence). Si le serveur est injoignable, le commentaire reste sur l'appareil.
   */
  async add({ work, name, text, model, seed, elapsed, site }) {
    const body = { work, name: cleanName(name), text: cleanText(text, 280), model, seed: seed >>> 0, elapsed, site };
    let entry = null;
    let isShared = false;
    if (apiEnabled) {
      try {
        const r = await api.postComment(body);
        entry = clean(r.entry);
        if (entry) { mine[entry.id] = String(r.token || "").slice(0, 80); isShared = true; }
      } catch (e) {
        if (e.refused) throw e;
      }
    }
    if (!entry) {
      entry = clean({ ...body, id: `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: new Date().toISOString(), local: true });
      mine[entry.id] = "local";
    }
    all = capPerWork([...all.filter((c) => c.id !== entry.id), entry]);
    save();
    emit({ type: "add", entry });
    return { entry, shared: isShared };
  },

  /**
   * Retire un commentaire (et son visiteur) : un des siens, ou n'importe lequel pour le créateur
   * (`asOwner` : le serveur le reconnaît par son adresse ou sa clé d'appareil).
   */
  async remove(id, { asOwner = false } = {}) {
    if (!Object.hasOwn(mine, id) && !asOwner) return false;
    const c = all.find((x) => x.id === id);
    if (c && !c.local && apiEnabled) {
      try { await api.deleteComment(id, mine[id] ?? ""); } catch (e) { if (e.status !== 404) throw e; }
    }
    all = all.filter((x) => x.id !== id);
    delete mine[id];
    save();
    emit({ type: "remove", id });
    return true;
  },

  /** Réponse du créateur sous un commentaire (texte vide : réponse retirée). */
  async reply(id, text) {
    const r = await api.reply("comments", id, cleanText(text, 400));
    all = all.map((c) => (c.id === id ? { ...c, reply: undefined, replyDate: undefined, ...replyOf(r) } : c));
    save();
    emit({ type: "reply", id });
    return r;
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export const formatDate = (iso) => longDate(iso);
