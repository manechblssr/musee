/**
 * Client de l'API publique du musée (server/ : Cloudflare Worker + D1).
 * Commentaires (avec le visiteur choisi) et livre d'or sont partagés entre tous les visiteurs.
 * En local, l'API de développement (node server/dev.mjs) répond sur le port 8788.
 * Sans API joignable, le musée retombe sur le stockage de l'appareil (data/comments.js, data/guestbook.js).
 */
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
/** Adresse de l'API en ligne : renseignée après `wrangler deploy` (voir server/README.md). */
const PROD = "https://musee-api.popote-maison.workers.dev";
export const API_BASE = LOCAL ? "http://127.0.0.1:8788" : PROD;
export const apiEnabled = Boolean(API_BASE);

/**
 * Clé d'appareil du créateur : enregistrée une fois en ouvrant le musée avec « #cle=<secret> »,
 * puis gardée dans ce navigateur seulement. L'adresse est aussitôt nettoyée (le secret ne reste
 * ni dans la barre d'adresse ni dans l'historique) ; le serveur n'en garde que l'empreinte.
 */
const KEY = "musee:cle";
try {
  const m = /^#cle=([A-Za-z0-9_-]{32,128})$/.exec(location.hash);
  if (m) {
    localStorage.setItem(KEY, m[1]);
    history.replaceState(null, "", location.pathname + location.search);
  }
} catch { /* stockage indisponible : reconnaissance par l'adresse seulement */ }
export function ownerKey() {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
  /** Refus du serveur (validation, limite) : à montrer tel quel ; sinon panne réseau. */
  get refused() { return this.status >= 400 && this.status < 500; }
}

async function call(path, { method = "GET", body, token, timeout = 7000 } = {}) {
  if (!apiEnabled) throw new ApiError(0, "off", "API désactivée.");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers["X-Delete-Token"] = token;
    const key = method !== "GET" || path === "/whoami" ? ownerKey() : "";
    if (key) headers["X-Owner-Key"] = key;
    const r = await fetch(`${API_BASE}${path}`, {
      method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal,
      mode: "cors", credentials: "omit", cache: method === "GET" ? "no-cache" : "no-store", referrerPolicy: "no-referrer",
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(r.status, data.error || "http", data.message || "Erreur du serveur.");
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, "network", "Serveur injoignable.");
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  comments: () => call("/comments").then((d) => (Array.isArray(d.comments) ? d.comments : [])),
  postComment: (body) => call("/comments", { method: "POST", body }),
  deleteComment: (id, token) => call(`/comments/${encodeURIComponent(id)}`, { method: "DELETE", token }),
  /** Le serveur reconnaît-il le créateur (par son adresse, gardée côté serveur) ? Oui ou non seulement. */
  whoami: (timeout = 2500) => call("/whoami", { timeout }).then((d) => d.owner === true).catch(() => false),
  visits: () => call("/visits").then((d) => Number(d.count) || 0),
  addVisit: () => call("/visits", { method: "POST" }).then((d) => Number(d.count) || 0),
  guestbook: () => call("/guestbook").then((d) => (Array.isArray(d.entries) ? d.entries : [])),
  postGuestbook: (body) => call("/guestbook", { method: "POST", body }),
  deleteGuestbook: (id, token) => call(`/guestbook/${encodeURIComponent(id)}`, { method: "DELETE", token }),
  /** Réponse du créateur sous un message (texte vide : réponse retirée). Refusée à tout autre visiteur. */
  reply: (kind, id, text) => call(`/${kind === "guestbook" ? "guestbook" : "comments"}/${encodeURIComponent(id)}/reply`, { method: "POST", body: { text } }),
};
