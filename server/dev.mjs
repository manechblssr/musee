/**
 * Banc d'essai local de l'API, sans Cloudflare : le même Worker (src/worker.js) servi par Node,
 * avec node:sqlite à la place de D1 (mêmes appels prepare/bind/all/first/run/batch).
 *   node server/dev.mjs            -> http://127.0.0.1:8788 (base server/.dev.sqlite)
 * L'adresse IP simulée peut être forcée par l'en-tête X-Real-IP (tests de limitation).
 */
import http from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import worker from "./src/worker.js";

const here = new URL(".", import.meta.url);
const db = new DatabaseSync(process.env.DEV_DB || fileURLToPath(new URL(".dev.sqlite", here)));
db.exec(readFileSync(new URL("schema.sql", here), "utf8"));
// bases locales créées avant les réponses du créateur : colonnes ajoutées au besoin
for (const sql of readFileSync(new URL("migrations/0002_reponses.sql", here), "utf8").split(";").map((s) => s.replace(/--.*$/gm, "").trim()).filter(Boolean)) {
  try { db.exec(sql); } catch { /* colonne déjà là */ }
}

const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: db.prepare(sql).all(...args) }),
  first: async () => db.prepare(sql).get(...args) ?? null,
  run: async () => db.prepare(sql).run(...args),
  _exec: () => db.prepare(sql).run(...args),
});
const DB = {
  prepare: (sql) => stmt(sql),
  batch: async (list) => {
    db.exec("BEGIN");
    try { const r = list.map((s) => s._exec()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
  },
};
const toml = readFileSync(new URL("wrangler.toml", here), "utf8");
const v = (k) => toml.match(new RegExp(`^${k}\\s*=\\s*"([^"]*)"`, "m"))?.[1] ?? "";
const env = { DB, ALLOWED_ORIGINS: v("ALLOWED_ORIGINS"), WORKS: v("WORKS"), SALT: "dev-salt", ADMIN_TOKEN: process.env.ADMIN_TOKEN || "",
  OWNER_IPS: process.env.OWNER_IPS || "", OWNER_KEYS: process.env.OWNER_KEYS || "" };

const port = Number(process.env.PORT || 8788);
http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const headers = new Headers();
  for (const [k, val] of Object.entries(req.headers)) headers.set(k, Array.isArray(val) ? val.join(",") : val);
  if (!headers.has("x-real-ip")) headers.set("x-real-ip", req.socket.remoteAddress || "127.0.0.1");
  const body = ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : Buffer.concat(chunks);
  const r = await worker.fetch(new Request(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers, body }), env, { waitUntil: () => {} });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, "127.0.0.1", () => console.log(`musee-api (dev) sur http://127.0.0.1:${port}`));
