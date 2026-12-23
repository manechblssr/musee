/**
 * Qui joue qui. Six rôles, trois interprètes par rôle, et Manech.
 *
 * Le serveur ne connaît que l'ancien format, « personnage 0 à 3 + graine » : l'interprète choisi voyage donc dans la graine.
 *     bits 31-16  signature     bits 15-5  variation (taille, démarche)     bits 4-0  interprète
 * Une graine sans signature vient d'un commentaire d'avant : elle désigne toujours le même interprète, proche de l'ancien personnage.
 */
import { L } from "../core/i18n.js";

/** Même ordre que blender/v2/personnages/registre.py : les commentaires enregistrés en dépendent. */
export const PERSONNES = [
  ["henri", "Henri", 0], ["samuel", "Samuel", 0], ["kenji", "Kenji", 0],
  ["claire", "Claire", 1], ["aicha", "Aïcha", 1], ["mei", "Mei", 1],
  ["gerard", "Gérard", 2], ["moussa", "Moussa", 2], ["haruo", "Haruo", 2],
  ["lea", "Léa", 3], ["ines", "Inès", 3], ["hana", "Hana", 3],
  ["julien", "Julien", 4], ["david", "David", 4], ["minjun", "Min-Jun", 4],
  ["tom", "Tom", 5], ["maya", "Maya", 5], ["ren", "Ren", 5],
  ["manech", "Manech", 6],
].map(([id, nom, role], indice) => ({ id, nom, role, indice }));

export const ROLES = [
  L("Critique d'art", "Art critic"),
  L("Touriste", "Tourist"),
  L("Retraité", "Retiree"),
  L("Étudiante en art", "Art student"),
  L("Jeune papa", "Young dad"),
  L("Enfant", "Child"),
  L("Créateur du musée", "Museum creator"),
];
export const PUBLICS = 18;
export const MANECH = 18;
/** Personnage du créateur pour le serveur : lui seul peut l'obtenir. */
export const OWNER_MODEL = 4;

const SIGNATURE = 0xb1a5;
/** Ancien personnage le plus proche de chaque rôle : ce que voit un visiteur dont la page date d'avant. */
const ANCIEN = [2, 3, 2, 1, 0, 3];

/** Interprète d'un visiteur (0 à 18) d'après ce que le serveur a gardé. */
export function interprete({ model, seed } = {}) {
  if (model === OWNER_MODEL) return MANECH;
  const s = Number(seed) >>> 0;
  if (s >>> 16 === SIGNATURE && (s & 31) < PUBLICS) return s & 31;
  // avant : randonneur, étudiante, monsieur au béret, doudoune ; la graine choisissait la tenue, elle choisit l'interprète
  const m = Number.isInteger(model) && model >= 0 && model < 4 ? model : (s >>> 3) % 4;
  const role = [4, 3, (s >>> 7) & 1 ? 2 : 0, 1][m];
  return role * 3 + ((s >>> 9) % 3);
}

/** Ce qu'on envoie au serveur pour cet interprète ; `variation` : un entier quelconque. */
export function coder(indice, variation = 0) {
  const i = indice >= 0 && indice < PUBLICS ? indice : 0;
  return { model: ANCIEN[PERSONNES[i].role], seed: ((SIGNATURE << 16) | ((variation & 0x7ff) << 5) | i) >>> 0 };
}

/** « critique d'art » */
export const metier = (indice) => {
  const r = ROLES[(PERSONNES[indice] ?? PERSONNES[0]).role];
  return `${r.charAt(0).toLowerCase()}${r.slice(1)}`;
};
/** « Henri, critique d'art » */
export const legende = (indice) => `${(PERSONNES[indice] ?? PERSONNES[0]).nom}, ${metier(indice)}`;
/** Images prises sur le présentoir du billet (blender/v2/outils/portraits.mjs) : le visage, et la silhouette entière. */
export const portrait = (indice) => `assets/img/visiteurs/${PERSONNES[indice].id}.webp`;
export const enPied = (indice) => `assets/img/visiteurs/${PERSONNES[indice].id}-pied.webp`;
