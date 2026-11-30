/**
 * Commentaires des visiteurs sur les œuvres.
 * Le site est statique : les commentaires sont gardés sur l'appareil (localStorage).
 * Tout passe par ce module (list / add / subscribe) : brancher un vrai serveur plus tard
 * revient à réécrire load() et save() sans toucher aux PNJ ni à l'interface.
 */
import { cleanName, cleanText, sanitizeEntry } from "../core/security.js";
import { longDate } from "../core/i18n.js";

const KEY = "musee:commentaires";
const MAX_PER_WORK = 12;
const listeners = new Set();

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    // relecture défensive : champs attendus seulement, textes nettoyés et bornés
    return Array.isArray(v)
      ? v.map((c) => (c && typeof c.work === "string" && typeof c.id === "string" ? sanitizeEntry(c) : null))
          .filter(Boolean)
          .map((c) => ({ ...c, work: c.work.slice(0, 60), id: c.id.slice(0, 40), seed: Number(c.seed) >>> 0 }))
          .slice(-400)
      : [];
  } catch {
    return [];
  }
}

let all = load();

// nettoyage ponctuel demandé : le visiteur laissé sur SmartLine quitte le musée (une seule fois par appareil)
try {
  if (!localStorage.getItem("musee:nettoyage-smartline-1")) {
    const before = all.length;
    all = all.filter((c) => c.work !== "smartline");
    if (all.length !== before) localStorage.setItem(KEY, JSON.stringify(all));
    localStorage.setItem("musee:nettoyage-smartline-1", "1");
  }
} catch { /* stockage indisponible */ }

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* stockage plein ou refusé : les commentaires restent pour la visite en cours */
  }
}

/** Graine stable par commentaire : elle fixe l'apparence du visiteur qui le porte. */
function seedOf(str) {
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const comments = {
  list: () => all.slice(),
  forWork: (work) => all.filter((c) => c.work === work),
  /** Ajoute un commentaire ; renvoie l'entrée créée. */
  add({ work, name, text }) {
    const entry = {
      id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      work,
      name: cleanName(name),
      text: cleanText(text, 280),
      date: new Date().toISOString(),
    };
    entry.seed = seedOf(entry.id + entry.name);
    all.push(entry);
    // au-delà du plafond, les plus anciens commentaires d'une œuvre cèdent la place
    const mine = all.filter((c) => c.work === work);
    if (mine.length > MAX_PER_WORK) {
      const drop = new Set(mine.slice(0, mine.length - MAX_PER_WORK).map((c) => c.id));
      all = all.filter((c) => !drop.has(c.id));
    }
    save();
    listeners.forEach((fn) => fn(entry));
    return entry;
  },
  /** Retire un commentaire laissé sur cet appareil (et son visiteur). */
  remove(id) {
    const before = all.length;
    all = all.filter((c) => c.id !== id);
    if (all.length !== before) save();
    return all.length !== before;
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export const formatDate = (iso) => longDate(iso);
