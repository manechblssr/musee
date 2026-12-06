/**
 * Sécurité des saisies (commentaires, livre d'or, billet de contact).
 *
 * Commentaires et livre d'or sont publiés sur l'API du musée (server/src/worker.js), qui refait
 * tous les contrôles côté serveur (nettoyage, liste blanche, limitation de fréquence par IP salée) ;
 * le billet part par la messagerie du visiteur (mailto). Ce module est la première ligne, côté client :
 * - nettoyage strict du texte : normalisation Unicode, suppression des caractères de contrôle,
 *   des caractères invisibles et des inversions de sens (trompe-l'œil), longueurs bornées ;
 * - échappement HTML de tout ce qui est réaffiché (le texte n'est jamais injecté tel quel) ;
 * - refus des liens et adresses web dans les écrits publics (spam), adresse e-mail stricte ;
 * - anti-spam côté client : champ piège invisible, délai minimal de saisie, limite de fréquence
 *   mémorisée par type de formulaire ;
 * - relecture défensive des données stockées (types, longueurs) avant tout affichage.
 * Les en-têtes HTTP (CSP, HSTS…) sont dans index.html (meta) et dans le fichier _headers.
 */

import { getWasm } from "./wasm.js";

const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;
const URL_LIKE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ru|cn|info|xyz|top|io|biz|click|link)\b)/i;
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

/** Échappe & < > " ' pour un affichage dans du HTML ou un attribut (délégué à Rust WASM). */
export const escapeHTML = (s) => {
  const w = getWasm();
  if (w?.escape_html_js) return w.escape_html_js(String(s ?? ""));
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
};

/** Texte libre nettoyé : Unicode normalisé, invisibles retirés, espaces resserrés, longueur bornée. */
export function cleanText(value, max = 280, { multiline = true } = {}) {
  const w = getWasm();
  if (w?.clean_text_js) return w.clean_text_js(String(value ?? ""), max, Boolean(multiline));
  let s = String(value ?? "").normalize("NFC").replace(INVISIBLE, "");
  s = multiline ? s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  return s.trim().slice(0, max);
}

/** Nom ou pseudonyme : une ligne, lettres, chiffres, espaces et ponctuation courante. */
export function cleanName(value, max = 40) {
  const w = getWasm();
  if (w?.clean_name_js) return w.clean_name_js(String(value ?? ""), max);
  return cleanText(value, max, { multiline: false }).replace(/[<>{}[\]\\`$|^~=]/g, "").trim();
}

export const looksLikeLink = (s) => {
  const w = getWasm();
  return w?.looks_like_link_js ? w.looks_like_link_js(String(s ?? "")) : URL_LIKE.test(String(s ?? ""));
};
export const isEmail = (s) => {
  const w = getWasm();
  return w?.is_email_js ? w.is_email_js(String(s ?? "")) : EMAIL.test(String(s ?? "").trim());
};

function readJSON(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) ?? "null"); return v ?? fallback; } catch { return fallback; }
}
function writeJSON(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* stockage indisponible */ }
}

const LIMITS = {
  commentaire: { max: 5, windowMs: 10 * 60 * 1000, minGapMs: 20 * 1000 },
  "livre-or": { max: 3, windowMs: 10 * 60 * 1000, minGapMs: 30 * 1000 },
  billet: { max: 3, windowMs: 60 * 60 * 1000, minGapMs: 60 * 1000 },
};

/**
 * Garde anti-spam d'un formulaire : à appeler à l'ouverture (arm) puis à l'envoi (check).
 * check() renvoie un message d'erreur, ou "" si l'envoi est accepté (et l'enregistre).
 */
export function spamGuard(kind) {
  const rule = LIMITS[kind];
  let openedAt = Date.now();
  return {
    arm() { openedAt = Date.now(); },
    /** Temps passé sur le formulaire (le serveur refuse aussi les envois trop rapides). */
    elapsed() { return Date.now() - openedAt; },
    check(form) {
      // champ piège : invisible pour un humain, rempli par les robots
      if (form?.elements?.site?.value) return "Envoi refusé.";
      if (Date.now() - openedAt < 2500) return "Un instant : prenez le temps d'écrire.";
      const key = `musee:envois:${kind}`;
      const now = Date.now();
      const times = readJSON(key, []).filter((t) => Number.isFinite(t) && now - t < rule.windowMs);
      if (times.length && now - times[times.length - 1] < rule.minGapMs) return "Patientez quelques secondes avant d'envoyer à nouveau.";
      if (times.length >= rule.max) return "Vous avez beaucoup écrit : revenez dans quelques minutes.";
      times.push(now);
      writeJSON(key, times);
      return "";
    },
  };
}

/** Champ piège à insérer dans chaque formulaire (hors écran, hors tabulation, ignoré par les lecteurs d'écran). */
export const honeypotHTML = `<label class="hp" aria-hidden="true">Site web<input name="site" tabindex="-1" autocomplete="off"></label>`;

/** Relecture défensive d'une entrée stockée : seuls les champs attendus, nettoyés et bornés. */
export function sanitizeEntry(e, { textMax = 280 } = {}) {
  if (!e || typeof e !== "object") return null;
  const name = cleanName(e.name);
  const text = cleanText(e.text, textMax);
  if (name.length < 2 || text.length < 2) return null;
  return { ...e, name, text, date: typeof e.date === "string" ? e.date.slice(0, 40) : "" };
}
