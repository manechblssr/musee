/**
 * Les cinq espaces du musée : noms affichés par le guide de visite et la carte.
 * La géométrie (emprise, point d'arrivée) vient de assets/models/musee-v2.json.
 */
export const rooms = {
  hall: {
    name: "Hall d'entrée",
    subtitle: "Accueil, profil et orientation",
    mapColor: "#EFE6D6",
    key: "1",
  },
  rouge: {
    name: "Grande Salle Rouge",
    subtitle: "Projets principaux",
    mapColor: "#6B1E2E",
    key: "2",
  },
  expo: {
    name: "Salle d'exposition",
    subtitle: "Galerie de dessins et peintures",
    mapColor: "#352721",
    key: "3",
  },
  boutique: {
    name: "Boutique du musée",
    subtitle: "Contact, réseaux, livre d'or",
    mapColor: "#C98A3E",
    key: "4",
  },
  wc: {
    name: "Toilettes",
    subtitle: "Salons de toilette, côté Messieurs et côté Dames",
    mapColor: "#E6DACB",
    key: "5",
  },
};

export const roomOrder = ["hall", "rouge", "expo", "boutique", "wc"];

// version anglaise (data/en.js), appliquée si le visiteur a choisi l'anglais
import { translate } from "../core/i18n.js";
import { EN } from "./en.js";
for (const [id, en] of Object.entries(EN.rooms)) translate(rooms[id], en);
