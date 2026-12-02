/**
 * Mesure de fréquentation (entrées par jour, temps moyen) pour le tableau de bord du créateur.
 * Une session est ouverte à l'arrivée puis entretenue toutes les 30 s tant que l'onglet est visible ;
 * un dernier signal part quand on quitte l'onglet. Après 10 min en arrière-plan, le retour compte
 * comme une nouvelle entrée. Aucune donnée personnelle : le serveur ne garde qu'une empreinte salée.
 */
import { API_BASE, apiEnabled, ownerKey } from "../core/api.js";

const BEAT_MS = 30e3;
const NEW_VISIT_AFTER_MS = 10 * 60e3;

export function trackSession() {
  if (!apiEnabled || typeof fetch !== "function") return;
  let id = null;
  let timer = null;
  let hiddenAt = 0;
  let starting = false;

  const post = (path) => {
    const key = ownerKey();
    return fetch(`${API_BASE}${path}`, {
      method: "POST", mode: "cors", credentials: "omit", cache: "no-store", keepalive: true, referrerPolicy: "no-referrer",
      headers: key ? { "X-Owner-Key": key } : undefined,
    });
  };
  const beat = () => { if (id) post(`/session/${id}`).catch(() => {}); };
  const last = () => {
    if (!id) return;
    const url = `${API_BASE}/session/${id}`;
    if (!(navigator.sendBeacon && navigator.sendBeacon(url))) beat();
  };
  const run = () => { if (!timer) timer = setInterval(beat, BEAT_MS); };
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => {
    if (starting) return;
    starting = true;
    post("/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        id = d?.id || null;
        if (id && document.visibilityState === "visible") run();
      })
      .catch(() => {})
      .finally(() => { starting = false; });
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      last();
      stop();
    } else if (hiddenAt && Date.now() - hiddenAt > NEW_VISIT_AFTER_MS) {
      id = null;
      start();
    } else {
      beat();
      run();
    }
  });
  addEventListener("pagehide", last);
  start();
}
