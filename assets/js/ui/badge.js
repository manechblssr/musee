/**
 * Badge discret « créateur » à côté de ce que signe Manech.
 * Fiable parce que décidé par le serveur : son personnage (indice 4) et le nom « Manech » sont refusés à
 * tout autre visiteur. Un commentaire porte le personnage ; un mot du livre d'or porte le nom.
 */
import { L } from "../core/i18n.js";
import { OWNER_MODEL } from "../data/distribution.js";

export const OWNER_NAME = "Manech";

export const byCreator = (entry) => entry?.model === OWNER_MODEL || entry?.name === OWNER_NAME;

export const creatorBadge = (entry) =>
  byCreator(entry) ? ` <span class="badge-createur" title="${L("Créateur du musée", "Creator of the museum")}">${L("créateur", "creator")}</span>` : "";
