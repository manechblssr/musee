/**
 * API publique du musée : commentaires des œuvres (avec le visiteur choisi) et livre d'or.
 * Cloudflare Worker + base D1. Tout ce qui entre est revalidé ici, quel que soit le client :
 * - JSON uniquement, corps de 2 Ko au plus, origine autorisée obligatoire pour écrire ;
 * - textes normalisés (Unicode NFC), caractères de contrôle, invisibles et inversions de sens retirés,
 *   chevrons et balises supprimés, longueurs bornées, liens refusés, œuvre et modèle sur liste blanche ;
 * - champ piège et délai minimal de saisie (robots) ;
 * - limitation de fréquence par empreinte d'IP salée (SHA-256 ; l'adresse elle-même n'est jamais stockée),
 *   plus un plafond global contre les vagues ;
 * - suppression réservée à l'auteur (jeton remis à la publication, seule son empreinte est gardée),
 *   au créateur (adresse ou clé d'appareil) ou à l'administrateur (ADMIN_TOKEN, ou une clé d'appareil
 *   du créateur en jeton Bearer : c'est ainsi que le cockpit personnel s'authentifie) ;
 * - réponse du créateur sous un commentaire ou un mot du livre d'or (créateur ou administrateur seulement) ;
 * - les textes sont renvoyés bruts en JSON : le site les échappe à l'affichage (jamais d'innerHTML brut).
 */

import { checkPseudo, safePseudo, PSEUDO_REASONS } from "../../assets/js/core/pseudo.js";

const LIMITS = {
  comment: { max: 5, windowMs: 10 * 60e3, gapMs: 20e3, dayMax: 20 },
  guestbook: { max: 3, windowMs: 10 * 60e3, gapMs: 30e3, dayMax: 10 },
};
const GLOBAL = { max: 120, windowMs: 10 * 60e3 }; // tous visiteurs confondus
const PER_WORK = 12;       // visiteurs gardés par œuvre (les plus récents)
const GUESTBOOK_MAX = 60;  // mots affichés dans le livre d'or
const MODELS = 4;          // personnages ouverts à tous ; l'interprète voyage dans la graine (assets/js/data/distribution.js)
// Créateur du musée : reconnu par son adresse IP, gardée côté serveur seulement (variable OWNER_IPS,
// jamais dans le code ni renvoyée au site). Il entre directement sous le nom « Manech » avec son
// personnage exclusif (indice 4), que le serveur refuse à tout autre visiteur.
const OWNER_NAME = "Manech";
const OWNER_MODEL = 4;
const OWNER_SEED = 1;

/**
 * L'adresse de la requête est-elle celle du créateur ? OWNER_IPS : liste séparée par des virgules ;
 * une entrée IPv6 peut être un préfixe (« 2a01:e0a:12:3456::/64 ») car l'adresse complète change souvent.
 */
function isOwnerIp(env, ip) {
  const list = String(env.OWNER_IPS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!ip || !list.length) return false;
  const addr = ip.toLowerCase();
  const hextets = (v) => {
    const [head, tail = ""] = v.split("::");
    const a = head ? head.split(":") : [];
    const b = tail ? tail.split(":") : [];
    return [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b].map((h) => parseInt(h || "0", 16));
  };
  return list.some((entry) => {
    if (!entry.includes("/")) return entry === addr;
    const [net, bits] = entry.split("/");
    if (!addr.includes(":") || !net.includes(":")) return false;
    const n = Math.min(128, Number(bits) || 128) / 16;
    const x = hextets(addr), y = hextets(net);
    for (let i = 0; i < Math.floor(n); i++) if (x[i] !== y[i]) return false;
    return true;
  });
}
const requestIp = (request) => request.headers.get("CF-Connecting-IP") || request.headers.get("X-Real-IP") || "";

/**
 * Créateur reconnu par son adresse (OWNER_IPS) ou par une clé d'appareil : un secret gardé dans
 * le navigateur du créateur, envoyé en en-tête X-Owner-Key (paramètre « k » pour le WebSocket).
 * Le serveur ne connaît que l'empreinte SHA-256 des clés (OWNER_KEYS, séparées par des virgules) :
 * utile sur un réseau partagé (école, travail) où l'adresse est celle de tout le monde.
 */
async function isOwner(env, request) {
  if (isOwnerIp(env, requestIp(request))) return true;
  const hashes = String(env.OWNER_KEYS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!hashes.length) return false;
  const key = request.headers.get("X-Owner-Key") || new URL(request.url).searchParams.get("k") || "";
  if (key.length < 32 || key.length > 128) return false;
  return hashes.includes(await sha256(key));
}
/**
 * Administrateur : jeton Bearer égal à ADMIN_TOKEN, ou à une clé d'appareil du créateur (OWNER_KEYS).
 * Sert aux outils hors du site (cockpit), qui n'envoient pas d'origine autorisée.
 */
async function isAdmin(env, request) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const t = auth.slice(7).trim();
  if (env.ADMIN_TOKEN && t === env.ADMIN_TOKEN) return true;
  if (t.length < 32 || t.length > 128) return false;
  const hashes = String(env.OWNER_KEYS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return hashes.length > 0 && hashes.includes(await sha256(t));
}
const MIN_FILL_MS = 2500;
const REPLY_MAX = 400;
const MAX_BODY = 2048;

/* Nettoyage ----------------------------------------------------------------- */
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;
const URL_LIKE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ru|cn|info|xyz|top|io|biz|click|link|fr|fun|app|dev|me|co)\b)/i;
const TAGS = /<[^>]*>|[<>]/g;

export function cleanText(value, max, { multiline = true } = {}) {
  let s = String(value ?? "").normalize("NFC").replace(INVISIBLE, "").replace(TAGS, "");
  s = multiline ? s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  return s.trim().slice(0, max);
}
export const cleanName = (v) => cleanText(v, 40, { multiline: false }).replace(/[{}[\]\\`$|^~=]/g, "").trim();

/* Outils ---------------------------------------------------------------------- */
const enc = new TextEncoder();
async function sha256(s) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken(bytes = 24) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const newId = (p) => `${p}${Date.now().toString(36)}${randomToken(6).replace(/[-_]/g, "x")}`;

class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const h = { Vary: "Origin" };
  if (origin && allowed.includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type, X-Delete-Token, X-Owner-Key, Authorization";
    h["Access-Control-Max-Age"] = "86400";
  }
  return { h, ok: Boolean(origin && allowed.includes(origin)) };
}

function json(data, status, extra) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      ...extra,
    },
  });
}

async function readBody(request) {
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) throw new HttpError(415, "type", "JSON attendu.");
  const raw = await request.text();
  if (raw.length > MAX_BODY) throw new HttpError(413, "size", "Message trop long.");
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw 0;
    return v;
  } catch {
    throw new HttpError(400, "json", "Requête illisible.");
  }
}

/** Contrôles anti-robot puis limitation de fréquence ; enregistre l'envoi s'il est accepté. */
async function admit(env, author, kind, body) {
  if (body.site) throw new HttpError(400, "bot", "Envoi refusé.");
  if (!(Number(body.elapsed) >= MIN_FILL_MS)) throw new HttpError(400, "fast", "Un instant : prenez le temps d'écrire.");
  const rule = LIMITS[kind];
  const now = Date.now();
  const day = now - 24 * 3600e3;
  const mine = await env.DB.prepare("SELECT ts FROM hits WHERE author = ? AND kind = ? AND ts > ? ORDER BY ts DESC").bind(author, kind, day).all();
  const times = (mine.results || []).map((r) => Number(r.ts));
  if (times.length && now - times[0] < rule.gapMs) throw new HttpError(429, "gap", "Patientez quelques secondes avant d'envoyer à nouveau.");
  if (times.filter((t) => now - t < rule.windowMs).length >= rule.max) throw new HttpError(429, "window", "Vous avez beaucoup écrit : revenez dans quelques minutes.");
  if (times.length >= rule.dayMax) throw new HttpError(429, "day", "Vous avez beaucoup écrit aujourd'hui : revenez demain.");
  const all = await env.DB.prepare("SELECT COUNT(*) AS n FROM hits WHERE ts > ?").bind(now - GLOBAL.windowMs).first();
  if (Number(all?.n) >= GLOBAL.max) throw new HttpError(503, "busy", "Le musée reçoit beaucoup de messages : réessayez dans quelques minutes.");
  return env.DB.prepare("INSERT INTO hits (author, kind, ts) VALUES (?, ?, ?)").bind(author, kind, now);
}

function validText(body, { textMax, textMin, owner = false }) {
  // pseudo : mêmes règles que le site (assets/js/core/pseudo.js), refus expliqué ;
  // « Manech » est un nom réservé, accordé seulement au créateur reconnu par le serveur
  let name = OWNER_NAME;
  if (!owner) {
    const check = checkPseudo(body.name);
    if (!check.ok) throw new HttpError(422, "name", `Pseudo refusé : ${PSEUDO_REASONS[check.reason][0]}`);
    name = check.name;
  }
  const text = cleanText(body.text, textMax);
  if (text.length < textMin) throw new HttpError(422, "text", "Écrivez au moins quelques mots.");
  if (URL_LIKE.test(text) || URL_LIKE.test(name)) throw new HttpError(422, "link", "Les liens ne sont pas acceptés.");
  return { name, text };
}

/* Routes ---------------------------------------------------------------------- */
async function listComments(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, work, name, text, model, seed, created_at, reply, reply_at FROM (
       SELECT *, ROW_NUMBER() OVER (PARTITION BY work ORDER BY created_at DESC) AS rn FROM comments WHERE hidden = 0
     ) WHERE rn <= ? ORDER BY created_at`).bind(PER_WORK).all();
  return (results || []).map((r) => ({ id: r.id, work: r.work, name: r.name, text: r.text, model: Number(r.model), seed: Number(r.seed) >>> 0, date: r.created_at, ...replyOf(r) }));
}
const replyOf = (r) => (r.reply ? { reply: r.reply, replyDate: r.reply_at } : {});

async function listGuestbook(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, text, created_at, reply, reply_at FROM (SELECT * FROM guestbook WHERE hidden = 0 ORDER BY created_at DESC LIMIT ?) ORDER BY created_at").bind(GUESTBOOK_MAX).all();
  return (results || []).map((r) => ({ id: r.id, name: r.name, text: r.text, date: r.created_at, ...replyOf(r) }));
}

/** Tout ce qui est publié (commentaires et livre d'or), sans plafond par œuvre : pour le cockpit. */
async function adminFeed(env) {
  const [c, g] = await Promise.all([
    env.DB.prepare("SELECT id, work, name, text, created_at, reply, reply_at FROM comments WHERE hidden = 0 ORDER BY created_at DESC LIMIT 300").all(),
    env.DB.prepare("SELECT id, name, text, created_at, reply, reply_at FROM guestbook WHERE hidden = 0 ORDER BY created_at DESC LIMIT 300").all(),
  ]);
  return {
    comments: (c.results || []).map((r) => ({ id: r.id, work: r.work, name: r.name, text: r.text, date: r.created_at, ...replyOf(r) })),
    entries: (g.results || []).map((r) => ({ id: r.id, name: r.name, text: r.text, date: r.created_at, ...replyOf(r) })),
  };
}

async function postComment(env, author, body, owner) {
  const works = (env.WORKS || "").split(",").map((s) => s.trim());
  const work = String(body.work ?? "");
  if (!works.includes(work)) throw new HttpError(422, "work", "Œuvre inconnue.");
  // le créateur signe toujours « Manech » avec son personnage ; ce personnage est refusé à tout autre
  const model = owner ? OWNER_MODEL : Number(body.model);
  if (!owner && (!Number.isInteger(model) || model < 0 || model >= MODELS)) throw new HttpError(422, "model", "Visiteur inconnu.");
  const seed = owner ? OWNER_SEED : Number(body.seed) >>> 0;
  const { name, text } = validText(owner ? { ...body, name: OWNER_NAME } : body, { textMax: 280, textMin: 4, owner });
  const hit = await admit(env, author, "comment", body);
  const token = randomToken();
  const entry = { id: newId("c"), work, name, text, model, seed, date: new Date().toISOString() };
  await env.DB.batch([
    hit,
    env.DB.prepare("INSERT INTO comments (id, work, name, text, model, seed, created_at, token_hash, author) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(entry.id, work, name, text, model, seed, entry.date, await sha256(token), author),
  ]);
  return { entry, token };
}

async function postGuestbook(env, author, body, owner) {
  const { name, text } = validText(owner ? { ...body, name: OWNER_NAME } : body, { textMax: 220, textMin: 3, owner });
  const hit = await admit(env, author, "guestbook", body);
  const token = randomToken();
  const entry = { id: newId("g"), name, text, date: new Date().toISOString() };
  await env.DB.batch([
    hit,
    env.DB.prepare("INSERT INTO guestbook (id, name, text, created_at, token_hash, author) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(entry.id, name, text, entry.date, await sha256(token), author),
  ]);
  return { entry, token };
}

/* Visites : une personne de plus dans la file d'attente par visiteur unique ---------- */
async function visitCount(env) {
  const row = await env.DB.prepare("SELECT value FROM stats WHERE key = 'visits'").first();
  return Number(row?.value) || 0;
}
async function addVisit(env, author) {
  const r = await env.DB.prepare("INSERT OR IGNORE INTO visits (author, first_seen) VALUES (?, ?)").bind(author, new Date().toISOString()).run();
  const changed = Number(r?.meta?.changes ?? r?.changes ?? 0);
  if (changed > 0) await env.DB.prepare("UPDATE stats SET value = value + 1 WHERE key = 'visits'").run();
  return { count: await visitCount(env), counted: changed > 0 };
}

/* Sessions : entrées par jour et temps passé (empreinte salée, jamais l'IP) ----------------
 * Le site ouvre une session à l'arrivée, puis l'entretient toutes les 30 s tant que l'onglet est visible
 * (et une dernière fois en le quittant). Durée = last_seen - started_at, plafonnée.
 * Les visites du créateur ne sont pas comptées. Lecture réservée à l'administrateur (/admin/stats). */
const SESSION_MAX_MS = 4 * 3600e3;
const SESSIONS_PER_DAY = 50;
const STATS_MAX_DAYS = 90;
const parisDay = (ms) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

async function startSession(env, author, owner) {
  if (owner) return { id: null };
  const now = Date.now();
  const day = parisDay(now);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE author = ? AND day = ?").bind(author, day).first();
  if (Number(n?.n) >= SESSIONS_PER_DAY) throw new HttpError(429, "limit", "Trop de sessions aujourd'hui.");
  const id = `s${randomToken(12).replace(/[-_]/g, "x")}`;
  await env.DB.prepare("INSERT INTO sessions (id, author, day, started_at, last_seen) VALUES (?, ?, ?, ?, ?)").bind(id, author, day, now, now).run();
  return { id };
}

async function pingSession(env, author, id) {
  if (!/^s[a-z0-9]{8,40}$/i.test(id)) throw new HttpError(404, "id", "Introuvable.");
  await env.DB.prepare("UPDATE sessions SET last_seen = MIN(?, started_at + ?) WHERE id = ? AND author = ?")
    .bind(Date.now(), SESSION_MAX_MS, id, author).run();
  return { ok: true };
}

async function adminStats(env, daysParam) {
  const n = Math.min(STATS_MAX_DAYS, Math.max(1, Number(daysParam) || 30));
  const now = Date.now();
  const days = Array.from({ length: n }, (_, i) => parisDay(now - (n - 1 - i) * 86400e3));
  const { results } = await env.DB.prepare(
    `SELECT day, COUNT(*) AS sessions, COUNT(DISTINCT author) AS visitors, AVG(last_seen - started_at) AS avg_ms
     FROM sessions WHERE day >= ? GROUP BY day`).bind(days[0]).all();
  const byDay = new Map((results || []).map((r) => [r.day, r]));
  let live = null;
  try {
    const r = await env.LIVE.get(env.LIVE.idFromName("musee")).fetch(new Request("https://live/count"));
    live = Number((await r.json()).n) || 0;
  } catch { /* salle indisponible */ }
  // ménage : au-delà de la fenêtre maximale, les sessions ne servent plus
  await env.DB.prepare("DELETE FROM sessions WHERE day < ?").bind(parisDay(now - (STATS_MAX_DAYS + 1) * 86400e3)).run();
  return {
    days: days.map((day) => {
      const r = byDay.get(day);
      return { day, sessions: Number(r?.sessions) || 0, visitors: Number(r?.visitors) || 0, avgSeconds: Math.round((Number(r?.avg_ms) || 0) / 1000) };
    }),
    live,
  };
}

/** `admin` : créateur ou administrateur, qui peut retirer n'importe quel message. */
async function remove(env, table, id, request, admin) {
  if (!/^[cg][a-z0-9]{6,40}$/i.test(id)) throw new HttpError(404, "id", "Introuvable.");
  const token = request.headers.get("X-Delete-Token") || "";
  if (!admin && token.length < 16) throw new HttpError(403, "token", "Suppression refusée.");
  const row = await env.DB.prepare(`SELECT token_hash FROM ${table} WHERE id = ? AND hidden = 0`).bind(id).first();
  if (!row) throw new HttpError(404, "id", "Introuvable.");
  if (!admin && row.token_hash !== (await sha256(token))) throw new HttpError(403, "token", "Suppression refusée.");
  await env.DB.prepare(`UPDATE ${table} SET hidden = 1 WHERE id = ?`).bind(id).run();
  return { removed: id };
}

/** Réponse du créateur : une par message, remplaçable ; un texte vide retire la réponse. */
async function reply(env, table, id, body) {
  if (!/^[cg][a-z0-9]{6,40}$/i.test(id)) throw new HttpError(404, "id", "Introuvable.");
  const text = cleanText(body.text, REPLY_MAX);
  const date = text ? new Date().toISOString() : null;
  const r = await env.DB.prepare(`UPDATE ${table} SET reply = ?, reply_at = ? WHERE id = ? AND hidden = 0`).bind(text || null, date, id).run();
  if (!Number(r?.meta?.changes ?? r?.changes ?? 0)) throw new HttpError(404, "id", "Introuvable.");
  return text ? { id, reply: text, replyDate: date } : { id };
}

/* Visite en direct : une salle partagée (Durable Object + WebSockets en hibernation) -------------
 * Protocole JSON, messages courts :
 *   client -> { t: "hello", name, model, seed }       une fois, à l'entrée dans le musée
 *   client -> { t: "p", x, z, y, m }                  position, cap (yaw), en marche (0/1)
 *   serveur -> { t: "welcome", id, peers: [...] }     soi-même + visiteurs déjà présents
 *   serveur -> { t: "join", p } / { t: "p", id, x, z, y, m } / { t: "leave", id } / { t: "full" }
 * Le serveur nettoie le pseudo, borne positions et angles, limite le débit de chaque connexion
 * (au-delà, messages ignorés puis connexion fermée) et plafonne le nombre de visiteurs simultanés.
 */
const LIVE_MAX = 40;          // visiteurs connectés en même temps
const LIVE_RATE = 20;         // messages par seconde tolérés (le client en envoie ~10)
const LIVE_KICK = 60;         // au-delà : connexion fermée
const LIVE_MSG_MAX = 256;     // octets par message
const finite = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : 0);
const round2 = (v) => Math.round(v * 100) / 100;

export class LiveRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    // comptage des présents (appelé par le Worker seul, pour /admin/stats)
    if (new URL(request.url).pathname === "/count") return Response.json({ n: this.joined().length });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    // décidé par le Worker (seul chemin vers cette salle), qui écrase toute valeur envoyée par le client
    const owner = request.headers.get("X-Musee-Owner") === "1";
    server.serializeAttachment({ id: randomToken(6).replace(/[-_]/g, "x"), joined: false, owner, n: 0, w: Date.now() });
    return new Response(null, { status: 101, webSocket: client });
  }

  joined(except) {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && ws.deserializeAttachment()?.joined);
  }

  broadcast(data, except) {
    const msg = JSON.stringify(data);
    for (const ws of this.joined(except)) {
      try { ws.send(msg); } catch { /* connexion déjà fermée */ }
    }
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > LIVE_MSG_MAX) return ws.close(1009, "message");
    const a = ws.deserializeAttachment();
    const now = Date.now();
    if (now - a.w >= 1000) { a.w = now; a.n = 0; }
    a.n++;
    if (a.n > LIVE_KICK) return ws.close(1008, "debit");
    if (a.n > LIVE_RATE) return ws.serializeAttachment(a);
    let d;
    try { d = JSON.parse(raw); } catch { return; }
    if (!d || typeof d !== "object") return;

    if (d.t === "hello" && !a.joined) {
      if (this.joined(ws).length >= LIVE_MAX) {
        ws.send(JSON.stringify({ t: "full" }));
        return ws.close(1013, "complet");
      }
      // le créateur (IP reconnue à l'ouverture) : « Manech », personnage exclusif, badge ;
      // pour tous les autres : pseudo validé (« Manech » est réservé) et personnage public seulement
      const name = a.owner ? OWNER_NAME : safePseudo(d.name);
      const model = a.owner ? OWNER_MODEL : Number.isInteger(d.model) && d.model >= 0 && d.model < MODELS ? d.model : 0;
      const seed = a.owner ? OWNER_SEED : Number(d.seed) >>> 0;
      Object.assign(a, { joined: true, name, model, seed, x: 0, z: 0, y: 0, m: 0 });
      ws.serializeAttachment(a);
      const peers = this.joined(ws).map((o) => pub(o.deserializeAttachment()));
      ws.send(JSON.stringify({ t: "welcome", id: a.id, name, peers }));
      this.broadcast({ t: "join", p: pub(a) }, ws);
      return;
    }
    if (d.t === "p" && a.joined) {
      a.x = round2(finite(d.x, -120, 120));
      a.z = round2(finite(d.z, -120, 120));
      a.y = round2(finite(d.y, -100, 100));
      a.m = d.m ? 1 : 0;
      ws.serializeAttachment(a);
      this.broadcast({ t: "p", id: a.id, x: a.x, z: a.z, y: a.y, m: a.m }, ws);
      return;
    }
    ws.serializeAttachment(a);
  }

  leave(ws) {
    const a = ws.deserializeAttachment();
    if (a?.joined) {
      a.joined = false;
      try { ws.serializeAttachment(a); } catch { /* fermée */ }
      this.broadcast({ t: "leave", id: a.id }, ws);
    }
  }
  async webSocketClose(ws) { this.leave(ws); }
  async webSocketError(ws) { this.leave(ws); }
}
const pub = (a) => ({ id: a.id, name: a.name, model: a.model, seed: a.seed, x: a.x, z: a.z, y: a.y, m: a.m, ...(a.owner ? { o: 1 } : {}) });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const cors = corsHeaders(origin, env);
    try {
      if (request.method === "OPTIONS") return new Response(null, { status: cors.ok ? 204 : 403, headers: cors.h });
      const path = url.pathname.replace(/\/+$/, "");
      // visite en direct : WebSocket vers la salle partagée, depuis le site seulement
      if (path === "/live") {
        if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") throw new HttpError(426, "upgrade", "WebSocket attendu.");
        if (!cors.ok) throw new HttpError(403, "origin", "Origine non autorisée.");
        const fwd = new URL(request.url);
        fwd.searchParams.delete("k");
        const headers = new Headers(request.headers);
        headers.set("X-Musee-Owner", (await isOwner(env, request)) ? "1" : "0");
        return env.LIVE.get(env.LIVE.idFromName("musee")).fetch(new Request(fwd, { headers }));
      }
      if (request.method === "GET" && path === "/comments") return json({ comments: await listComments(env) }, 200, { ...cors.h, "Cache-Control": "public, max-age=10" });
      if (request.method === "GET" && path === "/guestbook") return json({ entries: await listGuestbook(env) }, 200, { ...cors.h, "Cache-Control": "public, max-age=10" });
      // « est-ce le créateur ? » : oui ou non, jamais l'adresse elle-même
      if (request.method === "GET" && path === "/whoami") return json({ owner: await isOwner(env, request) }, 200, { ...cors.h, "Cache-Control": "no-store, private" });
      if (request.method === "GET" && path === "/visits") return json({ count: await visitCount(env) }, 200, { ...cors.h, "Cache-Control": "public, max-age=30" });
      if (request.method === "GET" && path === "") return json({ ok: true, service: "musee-api" }, 200, cors.h);
      // statistiques de fréquentation : administrateur uniquement (cockpit personnel)
      if (request.method === "GET" && path === "/admin/stats") {
        if (!(await isAdmin(env, request))) throw new HttpError(401, "auth", "Jeton requis.");
        return json(await adminStats(env, url.searchParams.get("days")), 200, { "Cache-Control": "no-store, private" });
      }
      // tous les messages publiés, réponses comprises : administrateur uniquement (cockpit personnel)
      if (request.method === "GET" && path === "/admin/feed") {
        if (!(await isAdmin(env, request))) throw new HttpError(401, "auth", "Jeton requis.");
        return json(await adminFeed(env), 200, { "Cache-Control": "no-store, private" });
      }

      // écriture : uniquement depuis le site (origine sur liste blanche), ou par l'administrateur
      const admin = await isAdmin(env, request);
      if ((request.method === "POST" || request.method === "DELETE") && !cors.ok && !admin) throw new HttpError(403, "origin", "Origine non autorisée.");
      const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Real-IP") || "0.0.0.0";
      const author = await sha256(`${env.SALT || "dev-salt"}|${ip}`);
      let out;
      const owner = await isOwner(env, request);
      const replyTo = /^\/(comments|guestbook)\/([^/]+)\/reply$/.exec(path);
      if (request.method === "POST" && replyTo) {
        if (!owner && !admin) throw new HttpError(403, "owner", "Réservé au créateur du musée.");
        out = await reply(env, replyTo[1], replyTo[2], await readBody(request));
      } else if (request.method === "POST" && path === "/comments") out = await postComment(env, author, await readBody(request), owner);
      else if (request.method === "POST" && path === "/guestbook") out = await postGuestbook(env, author, await readBody(request), owner);
      else if (request.method === "POST" && path === "/visits") out = await addVisit(env, author);
      else if (request.method === "POST" && path === "/session") out = await startSession(env, author, owner);
      else if (request.method === "POST" && path.startsWith("/session/")) out = await pingSession(env, author, path.slice(9));
      else if (request.method === "DELETE" && path.startsWith("/comments/")) out = await remove(env, "comments", path.slice(10), request, owner || admin);
      else if (request.method === "DELETE" && path.startsWith("/guestbook/")) out = await remove(env, "guestbook", path.slice(11), request, owner || admin);
      else throw new HttpError(404, "route", "Introuvable.");
      // ménage du journal d'envois (au-delà d'un jour) sans retarder la réponse
      ctx?.waitUntil?.(env.DB.prepare("DELETE FROM hits WHERE ts < ?").bind(Date.now() - 2 * 24 * 3600e3).run());
      return json(out, request.method === "POST" ? 201 : 200, { ...cors.h, "Cache-Control": "no-store" });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      const body = e instanceof HttpError ? { error: e.code, message: e.message } : { error: "server", message: "Erreur du serveur, réessayez plus tard." };
      if (status === 500) console.error(e);
      return json(body, status, { ...cors.h, "Cache-Control": "no-store" });
    }
  },
};
