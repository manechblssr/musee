/**
 * Livre d'or partagé : les mots signés par tous les visiteurs (API publique, core/api.js).
 * Copie gardée sur l'appareil pour l'affichage immédiat ; repli sur l'appareil si le serveur est injoignable.
 * list() renvoie des mots prêts à afficher : { id, name, text, date } (date déjà mise en forme).
 */
import { cleanName, cleanText, sanitizeEntry } from "../core/security.js";
import { longDate } from "../core/i18n.js";
import { api, apiEnabled } from "../core/api.js";

const KEY = "musee:livre-or";
const MINE = "musee:mes-mots";
const MAX = 60;
const listeners = new Set();

const readJSON = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? fb; } catch { return fb; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

function clean(e) {
  const s = sanitizeEntry(e, { textMax: 220 });
  if (!s) return null;
  return { id: typeof e.id === "string" ? e.id.slice(0, 40) : `old-${s.name}-${s.date}`, name: s.name, text: s.text, date: s.date, ...(e.local ? { local: true } : {}) };
}
// les anciens mots stockent une date déjà écrite (« 3 mars 2026 ») ; les nouveaux, une date ISO
const shown = (e) => ({ ...e, date: /^\d{4}-\d\d-\d\dT/.test(e.date) ? longDate(e.date) : e.date });

let all = (() => { const v = readJSON(KEY, []); return Array.isArray(v) ? v.map(clean).filter(Boolean).slice(-MAX) : []; })();
let mine = readJSON(MINE, {});
if (!mine || typeof mine !== "object") mine = {};

const save = () => { writeJSON(KEY, all); writeJSON(MINE, mine); };
const emit = () => listeners.forEach((fn) => fn(guestbook.list()));

export const guestbook = {
  list: () => all.map(shown),
  get online() { return apiEnabled; },

  async sync() {
    if (!apiEnabled) return false;
    try {
      const remote = (await api.guestbook()).map(clean).filter(Boolean);
      const before = all.map((e) => e.id).join();
      all = [...remote, ...all.filter((e) => e.local)].slice(-MAX);
      save();
      if (all.map((e) => e.id).join() !== before) emit();
      return true;
    } catch {
      return false;
    }
  },

  /** Signe le livre. Renvoie { entry, shared } ; lève une ApiError si le serveur refuse. */
  async add({ name, text, elapsed, site }) {
    const body = { name: cleanName(name), text: cleanText(text, 220), elapsed, site };
    let entry = null;
    let isShared = false;
    if (apiEnabled) {
      try {
        const r = await api.postGuestbook(body);
        entry = clean(r.entry);
        if (entry) { mine[entry.id] = String(r.token || "").slice(0, 80); isShared = true; }
      } catch (e) {
        if (e.refused) throw e;
      }
    }
    if (!entry) entry = clean({ ...body, id: `l${Date.now().toString(36)}`, date: new Date().toISOString(), local: true });
    all = [...all, entry].slice(-MAX);
    save();
    emit();
    return { entry: shown(entry), shared: isShared };
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
