/**
 * Visite en direct : WebSocket vers la salle partagée de l'API (server/src/worker.js, LiveRoom).
 * Envoie sa position environ 10 fois par seconde, et seulement quand elle change (sinon un signe
 * de vie toutes les 3 s). Reconnexion automatique avec délai croissant ; déconnexion si l'onglet
 * reste caché plus d'une minute (pour ne pas occuper la salle), reconnexion au retour.
 */
import { API_BASE, apiEnabled, ownerKey } from "./api.js";

const SEND_MS = 100;
const IDLE_MS = 3000;

export function createLive({ profile, onWelcome, onJoin, onMove, onLeave, onStatus }) {
  if (!apiEnabled) return null;
  const key = ownerKey();
  const url = `${API_BASE.replace(/^http/, "ws")}/live${key ? `?k=${encodeURIComponent(key)}` : ""}`;
  let ws = null;
  let retry = 0;
  let timer = 0;
  let hiddenTimer = 0;
  let stopped = false;
  let lastSent = 0;
  let sent = { x: NaN, z: NaN, y: NaN, m: -1 };

  function connect() {
    if (stopped || ws) return;
    try { ws = new WebSocket(url); } catch { return schedule(); }
    ws.onopen = () => {
      retry = 0;
      ws.send(JSON.stringify({ t: "hello", name: profile.name, model: profile.model, seed: profile.seed }));
    };
    ws.onmessage = (e) => {
      let d;
      try { d = JSON.parse(e.data); } catch { return; }
      if (d.t === "welcome") { sent = { x: NaN, z: NaN, y: NaN, m: -1 }; onWelcome?.(d); onStatus?.("online"); }
      else if (d.t === "join" && d.p) onJoin?.(d.p);
      else if (d.t === "p") onMove?.(d);
      else if (d.t === "leave") onLeave?.(d.id);
      else if (d.t === "full") onStatus?.("full");
    };
    ws.onclose = () => {
      ws = null;
      onStatus?.("offline");
      if (!stopped) schedule();
    };
    ws.onerror = () => { /* onclose suit */ };
  }
  function schedule() {
    clearTimeout(timer);
    const wait = Math.min(30000, 1000 * 2 ** retry++) * (0.75 + Math.random() * 0.5);
    timer = setTimeout(connect, wait);
  }

  document.addEventListener("visibilitychange", () => {
    clearTimeout(hiddenTimer);
    if (document.visibilityState === "hidden") {
      hiddenTimer = setTimeout(() => { stopped = true; ws?.close(1000); }, 60000);
    } else if (stopped) {
      stopped = false;
      retry = 0;
      connect();
    }
  });
  addEventListener("pagehide", () => { stopped = true; ws?.close(1000); });

  connect();

  return {
    /** À appeler à chaque image : envoie la position si elle a changé (au plus ~10 fois par seconde). */
    update(now, x, z, yaw, moving) {
      if (!ws || ws.readyState !== 1 || now - lastSent < SEND_MS) return;
      const m = moving ? 1 : 0;
      const changed = Math.abs(x - sent.x) > 0.02 || Math.abs(z - sent.z) > 0.02 || Math.abs(yaw - sent.y) > 0.03 || m !== sent.m;
      if (!changed && now - lastSent < IDLE_MS) return;
      lastSent = now;
      sent = { x, z, y: yaw, m };
      ws.send(`{"t":"p","x":${x.toFixed(2)},"z":${z.toFixed(2)},"y":${yaw.toFixed(2)},"m":${m}}`);
    },
    close() { stopped = true; clearTimeout(timer); ws?.close(1000); },
  };
}
