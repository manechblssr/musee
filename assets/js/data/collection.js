/**
 * Accrochage du musée : quelles œuvres occupent quels emplacements du modèle 3D.
 * Les identifiants correspondent aux objets du GLB (CANVAS_<id>, CARTEL_<id>, VITRINE_<id>),
 * eux-mêmes posés par blender/build_museum.py.
 *
 * Pour exposer un nouveau projet sur un emplacement réservé : remplacer l'entrée
 * `reserved(...)` par un objet complet (mêmes champs que dans projects.js).
 */
import { projects } from "./projects.js";
import { L, translate } from "../core/i18n.js";
import { EN } from "./en.js";

const FRAMES = {
  regence: "Grand cadre monumental Régence, bois sculpté et doré",
  neoclassique: "Cadre néoclassique, tilleul doré",
  medaillon: "Cadre ovale en médaillon",
  cassetta: "Cadre cassetta, Vénétie",
  rocaille: "Cadre rocaille Louis XV",
  vitrine: "Vitrine sur socle",
};

translate(FRAMES, EN.frames);

const reserved = (id, numeral, room) => ({
  id,
  numeral,
  room,
  reserved: true,
  title: L("Emplacement réservé", "Reserved space"),
  year: L("Prochainement", "Coming soon"),
  status: "warn",
  statusLabel: L("À l'accrochage", "Being hung"),
  medium: L("En cours de sélection", "Being selected"),
  summary: L("Un emplacement gardé libre pour la prochaine réalisation.", "A space kept free for the next piece of work."),
  curatorial:
    "Ce mur attend sa prochaine œuvre. Le cartel sera rédigé à l'accrochage : genèse du projet, défis résolus, technique employée, liens vers la démo et le code.",
  challenges: [],
  stack: [],
  architecture: [],
  links: { demo: null, demoLabel: L("Démo à l'accrochage", "Demo when hung"), source: null },
});

const byId = Object.fromEntries(projects.map((p) => [p.id, p]));

/** Grande Salle Rouge : projets principaux. */
const rouge = [
  { ...byId["ou-est-mon-livre"], numeral: "I", room: "rouge", frame: "regence" },
  { ...byId["smartline"], numeral: "II", room: "rouge", frame: "cassetta" },
  { ...byId["biblio-b1"], numeral: "III", room: "rouge", frame: "rocaille" },
];

/** Salle d'exposition : entièrement dédiée à la galerie de dessins et peintures (accrochage du Salon). */
const expo = [];

export const exhibits = [...rouge, ...expo].map((w) => ({ ...w, frameName: FRAMES[w.frame] }));
export const exhibitById = (id) => exhibits.find((w) => w.id === id);

/** Ligne de cartel, comme pour un tableau (« huile sur toile ») : technique mixte et support. */
export function mediumLine(ex) {
  if (ex.reserved || !ex.medium) return ex.medium ?? "";
  const s = ex.support ? ` ${ex.support}` : "";
  return L(`Technique mixte : ${ex.medium}${s}`, `Mixed media: ${ex.medium}${s}`);
}
export const exhibitsInRoom = (room) => exhibits.filter((w) => w.room === room);
