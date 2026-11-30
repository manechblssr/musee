/**
 * API publique du musée : commentaires des œuvres (avec le visiteur choisi) et livre d'or.
 * Cloudflare Worker + base D1. Tout ce qui entre est revalidé ici, quel que soit le client :
 * - JSON uniquement, corps de 2 Ko au plus, origine autorisée obligatoire pour écrire ;
 * - textes normalisés (Unicode NFC), caractères de contrôle, invisibles et inversions de sens retirés,
 *   chevrons et balises supprimés, longueurs bornées, liens refusés, œuvre et modèle sur liste blanche ;
 * - champ piège et délai minimal de saisie (robots) ;
 * - limitation de fréquence par empreinte d'IP salée (SHA-256 ; l'adresse elle-même n'est jamais stockée),
 *   plus un plafond global contre les vagues ;
 * - suppression réservée à l'auteur (jeton remis à la publication, seule son empreinte est gardée)
 *   ou à l'administrateur (secret ADMIN_TOKEN) ;
 * - les textes sont renvoyés bruts en JSON : le site les échappe à l'affichage (jamais d'innerHTML brut).
 */

const LIMITS = {
  comment: { max: 5, windowMs: 10 * 60e3, gapMs: 20e3, dayMax: 20 },
  guestbook: { max: 3, windowMs: 10 * 60e3, gapMs: 30e3, dayMax: 10 },
};
const GLOBAL = { max: 120, windowMs: 10 * 60e3 }; // tous visiteurs confondus
const PER_WORK = 12;       // visiteurs gardés par œuvre (les plus récents)
const GUESTBOOK_MAX = 60;  // mots affichés dans le livre d'or
const MODELS = 4;          // visiteur-1..4.glb
const MIN_FILL_MS = 2500;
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
    h["Access-Control-Allow-Headers"] = "Content-Type, X-Delete-Token";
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

function validText(body, { textMax, textMin }) {
  const name = cleanName(body.name);
  const text = cleanText(body.text, textMax);
  if (name.length < 2) throw new HttpError(422, "name", "Indiquez un prénom ou un pseudonyme (2 caractères minimum).");
  if (text.length < textMin) throw new HttpError(422, "text", "Écrivez au moins quelques mots.");
  if (URL_LIKE.test(text) || URL_LIKE.test(name)) throw new HttpError(422, "link", "Les liens ne sont pas acceptés.");
  return { name, text };
}

/* Routes ---------------------------------------------------------------------- */
async function listComments(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, work, name, text, model, seed, created_at FROM (
       SELECT *, ROW_NUMBER() OVER (PARTITION BY work ORDER BY created_at DESC) AS rn FROM comments WHERE hidden = 0
     ) WHERE rn <= ? ORDER BY created_at`).bind(PER_WORK).all();
  return (results || []).map((r) => ({ id: r.id, work: r.work, name: r.name, text: r.text, model: Number(r.model), seed: Number(r.seed) >>> 0, date: r.created_at }));
}

async function listGuestbook(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, text, created_at FROM (SELECT * FROM guestbook WHERE hidden = 0 ORDER BY created_at DESC LIMIT ?) ORDER BY created_at").bind(GUESTBOOK_MAX).all();
  return (results || []).map((r) => ({ id: r.id, name: r.name, text: r.text, date: r.created_at }));
}

async function postComment(env, author, body) {
  const works = (env.WORKS || "").split(",").map((s) => s.trim());
  const work = String(body.work ?? "");
  if (!works.includes(work)) throw new HttpError(422, "work", "Œuvre inconnue.");
  const model = Number(body.model);
  if (!Number.isInteger(model) || model < 0 || model >= MODELS) throw new HttpError(422, "model", "Visiteur inconnu.");
  const seed = Number(body.seed) >>> 0;
  const { name, text } = validText(body, { textMax: 280, textMin: 4 });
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

async function postGuestbook(env, author, body) {
  const { name, text } = validText(body, { textMax: 220, textMin: 3 });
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

async function remove(env, table, id, request) {
  if (!/^[cg][a-z0-9]{6,40}$/i.test(id)) throw new HttpError(404, "id", "Introuvable.");
  const auth = request.headers.get("Authorization") || "";
  const admin = env.ADMIN_TOKEN && auth === `Bearer ${env.ADMIN_TOKEN}`;
  const token = request.headers.get("X-Delete-Token") || "";
  if (!admin && token.length < 16) throw new HttpError(403, "token", "Suppression refusée.");
  const row = await env.DB.prepare(`SELECT token_hash FROM ${table} WHERE id = ? AND hidden = 0`).bind(id).first();
  if (!row) throw new HttpError(404, "id", "Introuvable.");
  if (!admin && row.token_hash !== (await sha256(token))) throw new HttpError(403, "token", "Suppression refusée.");
  await env.DB.prepare(`UPDATE ${table} SET hidden = 1 WHERE id = ?`).bind(id).run();
  return { removed: id };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const cors = corsHeaders(origin, env);
    try {
      if (request.method === "OPTIONS") return new Response(null, { status: cors.ok ? 204 : 403, headers: cors.h });
      const path = url.pathname.replace(/\/+$/, "");
      if (request.method === "GET" && path === "/comments") return json({ comments: await listComments(env) }, 200, { ...cors.h, "Cache-Control": "public, max-age=10" });
      if (request.method === "GET" && path === "/guestbook") return json({ entries: await listGuestbook(env) }, 200, { ...cors.h, "Cache-Control": "public, max-age=10" });
      if (request.method === "GET" && path === "/visits") return json({ count: await visitCount(env) }, 200, { ...cors.h, "Cache-Control": "public, max-age=30" });
      if (request.method === "GET" && path === "") return json({ ok: true, service: "musee-api" }, 200, cors.h);

      // écriture : uniquement depuis le site (origine sur liste blanche)
      if (request.method === "POST" || request.method === "DELETE") {
        const admin = env.ADMIN_TOKEN && request.headers.get("Authorization") === `Bearer ${env.ADMIN_TOKEN}`;
        if (!cors.ok && !admin) throw new HttpError(403, "origin", "Origine non autorisée.");
      }
      const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Real-IP") || "0.0.0.0";
      const author = await sha256(`${env.SALT || "dev-salt"}|${ip}`);
      let out;
      if (request.method === "POST" && path === "/comments") out = await postComment(env, author, await readBody(request));
      else if (request.method === "POST" && path === "/guestbook") out = await postGuestbook(env, author, await readBody(request));
      else if (request.method === "POST" && path === "/visits") out = await addVisit(env, author);
      else if (request.method === "DELETE" && path.startsWith("/comments/")) out = await remove(env, "comments", path.slice(10), request);
      else if (request.method === "DELETE" && path.startsWith("/guestbook/")) out = await remove(env, "guestbook", path.slice(11), request);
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
