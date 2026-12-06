/**
 * Règles des pseudos, communes au site et au serveur (server/src/worker.js l'importe tel quel).
 * Un pseudo est affiché à tous (étiquettes de la visite en direct, commentaires, livre d'or) :
 * - 2 à 20 caractères, au moins deux lettres ;
 * - lettres latines (accents compris), chiffres, espace et ' . _ - seulement : aucun caractère utile
 *   à une commande, une balise ou une requête (< > { } $ ; / \ | & = % " ` …) ;
 * - pas d'autre alphabet (évite les lettres sosies : un « М » cyrillique qui imite « M ») ;
 * - pas plus de 3 fois le même caractère d'affilée, pas d'espaces doublés ;
 * - mots réservés (administration, le nom du musée), mots-clés de commande ou de code, injures
 *   et termes haineux (FR/EN) refusés, y compris déguisés : accents, majuscules, chiffres à la place
 *   des lettres (« 4dm1n »), séparateurs (« a.d.m.i.n »).
 * Module pur, sans DOM : utilisable dans le navigateur comme dans le Worker.
 */

import { getWasm } from "./wasm.js";

export const PSEUDO_MIN = 2;
export const PSEUDO_MAX = 20;

const ALLOWED = /^[\p{Script=Latin}0-9][\p{Script=Latin}0-9 '._-]*$/u;
const LETTERS = /\p{Script=Latin}/gu;

// réservés : on ne se fait pas passer pour le musée ou son équipe
const RESERVED = ["admin", "administrateur", "administrator", "moderateur", "moderator", "modo", "root", "system",
  "systeme", "staff", "support", "officiel", "official", "manech", "blossier", "musee", "museum", "conservateur",
  "curator", "webmaster", "owner", "proprietaire", "null", "undefined", "nan", "anonymous", "anonyme", "bot", "serveur", "server"];
// commandes et code : inoffensifs grâce à la liste blanche de caractères, refusés malgré tout
const CODE = ["script", "javascript", "vbscript", "alert", "eval", "prompt", "onerror", "onload", "iframe", "select",
  "insert", "update", "delete", "drop", "union", "truncate", "exec", "execute", "sudo", "chmod", "rm", "cmd",
  "powershell", "bash", "shell", "curl", "wget", "http", "https", "www", "localhost", "document", "window", "cookie", "fetch"];
// injures et termes haineux : comparés après normalisation (mots courts : mot entier ; longs : n'importe où)
// mot entier : termes courts qu'on retrouve dans des prénoms ou des mots ordinaires (Dickens, Killian, Nazir…)
const BAD_TOKENS = ["con", "cons", "conne", "pd", "fdp", "ntm", "tg", "nique", "pute", "putes", "bite", "kkk", "sex",
  "porn", "viol", "cul", "fag", "shit", "dick", "cock", "cunt", "kill", "killer", "nazi", "nazis", "pedo", "pede"];
// n'importe où : termes assez longs et sans homonyme courant
const BAD_ANYWHERE = ["connard", "connasse", "salope", "putain", "encule", "enfoire", "merde", "couille", "niquer",
  "niktamer", "nikta", "batard", "salaud", "tapette", "gouine", "negre", "negro", "bougnoul", "youpin",
  "bamboula", "chinetoque", "bicot", "hitler", "siegheil", "heilhitler", "violeur", "pedophile", "pedophil",
  "terroris", "fuck", "bitch", "pussy", "whore", "slut", "nigger", "nigga", "faggot", "rapist", "porno",
  "hentai", "xxx", "suicide", "daesh", "bullshit", "dickhead", "motherf"];

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", "@": "a", $: "s", "!": "i" };

/** Forme comparable : minuscules, sans accents, chiffres-lettres convertis. */
function fold(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[01345789@$!]/g, (c) => LEET[c] ?? c);
}

/** Espaces resserrés, caractères invisibles retirés ; le reste est jugé tel quel. */
export function tidyPseudo(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤⁦-⁩﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Vérifie un pseudo. Renvoie { ok: true, name } ou { ok: false, reason } avec
 * reason ∈ "short" | "long" | "chars" | "letters" | "repeat" | "reserved" | "code" | "rude".
 */
export function checkPseudo(value) {
  const wasm = getWasm();
  if (wasm?.check_pseudo_js) {
    return wasm.check_pseudo_js(String(value ?? ""));
  }
  const name = tidyPseudo(value);
  if (name.length < PSEUDO_MIN) return { ok: false, reason: "short" };
  if (name.length > PSEUDO_MAX) return { ok: false, reason: "long" };
  if (!ALLOWED.test(name)) return { ok: false, reason: "chars" };
  if ((name.match(LETTERS) || []).length < 2) return { ok: false, reason: "letters" };
  if (/(.)\1{3,}/u.test(name) || /[ '._-]{2,}/.test(name)) return { ok: false, reason: "repeat" };

  const folded = fold(name);
  // mots avec et sans conversion des chiffres (« Nazi88 » : « nazi » ; « 4dm1n » : « admin »)
  const plain = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const tokens = [...folded.split(/[^a-z]+/), ...plain.split(/[^a-z]+/)].filter(Boolean);
  const squashed = folded.replace(/[^a-z]/g, ""); // « a.d.m.i.n », « f u c k »
  const hasToken = (list) => tokens.some((t) => list.includes(t)) || list.includes(squashed);
  if (hasToken(RESERVED) || RESERVED.some((w) => w.length >= 5 && squashed.includes(w))) return { ok: false, reason: "reserved" };
  if (hasToken(CODE)) return { ok: false, reason: "code" };
  const collapsed = squashed.replace(/([a-z])\1+/g, "$1"); // « fuuuck », « saloooppe »
  const rude = (w) => squashed.includes(w) || collapsed.includes(w) || collapsed.includes(w.replace(/([a-z])\1+/g, "$1"));
  if (hasToken(BAD_TOKENS) || BAD_ANYWHERE.some(rude)) return { ok: false, reason: "rude" };
  return { ok: true, name };
}

/** Pseudo sûr à afficher : celui donné s'il est valide, sinon « Visiteur ». */
export const safePseudo = (value) => {
  const wasm = getWasm();
  if (wasm?.safe_pseudo_js) {
    return wasm.safe_pseudo_js(String(value ?? ""));
  }
  const r = checkPseudo(value);
  return r.ok ? r.name : "Visiteur";
};

/** Messages d'explication (FR, EN). */
export const PSEUDO_REASONS = {
  short: ["Deux caractères au moins.", "At least two characters."],
  long: [`${PSEUDO_MAX} caractères au plus.`, `${PSEUDO_MAX} characters at most.`],
  chars: ["Lettres, chiffres, espace et ' . _ - seulement.", "Letters, digits, space and ' . _ - only."],
  letters: ["Il faut au moins deux lettres.", "At least two letters are needed."],
  repeat: ["Pas de caractère répété plus de trois fois, ni de séparateurs collés.", "No character repeated more than three times, no doubled separators."],
  reserved: ["Ce pseudo est réservé.", "This nickname is reserved."],
  code: ["Ce pseudo n'est pas accepté.", "This nickname is not accepted."],
  rude: ["Ce pseudo n'est pas accepté : restons courtois.", "This nickname is not accepted: let's keep it civil."],
};
