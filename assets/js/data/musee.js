/**
 * Textes éditoriaux du musée, en un seul endroit (FR/EN) : panneaux du Hall, plaque de la Grande Salle Rouge,
 * panneau et totem de la Salle d'exposition, boutique, toilettes, totem d'orientation.
 * Le musée 3D (world/content.js) peint ces textes ; la version texte (ui/texte.js) les affiche tels quels.
 * Les autres contenus ont déjà leur source unique :
 *   data/profile.js   identité, présentation, démarche, parcours, disponibilité, coordonnées
 *   data/projects.js  cartels des projets (résumé, note curatoriale, défis, technique, architecture, liens)
 *   data/collection.js accrochage (numéro, salle, cadre) ; data/rooms.js noms des salles
 *   assets/galerie/galerie.json  œuvres de la galerie ; API : commentaires et livre d'or
 * La version anglaise est à côté de chaque texte (L) : rien à synchroniser ailleurs.
 */
import { L } from "../core/i18n.js";

export const GALERIE_URL = "https://galerie.manech.fun/";
export const PORTAIL_URL = "https://manech.fun/";

export const museum = {
  name: L("Musée de Manech", "Manech's Museum"),
  tagline: L("Portfolio, musée en trois dimensions", "Portfolio, a museum in three dimensions"),

  hall: {
    kicker: L("Salle 1 · Hall d'entrée", "Room 1 · Entrance hall"),
    curator: L("Le conservateur", "The curator"),
    approach: L("Ma démarche", "My approach"),
    journey: L("Parcours", "Journey"),
    guide: L("Guide de visite", "Visitor guide"),
    /** Commandes de la visite 3D (panneau « Guide de visite »). */
    controls: [
      ["Z Q S D · W A S D", L("Marcher (Maj pour presser le pas)", "Walk (Shift to speed up)")],
      [L("Souris", "Mouse"), L("Regarder autour de soi", "Look around")],
      [L("Clic", "Click"), L("Examiner une œuvre, lire un panneau, ouvrir une carte", "Examine a work, read a panel, open a card")],
      ["M", L("Carte du musée et téléportation", "Museum map and teleport")],
      [L("1 à 5", "1 to 5"), L("Aller directement à une salle", "Go straight to a room")],
      [L("Échap", "Esc"), L("Libérer la souris, revenir de l'examen", "Release the mouse, leave the close-up")],
    ],
    /** Totem d'orientation : depuis le Hall, où trouver chaque salle. */
    orientation: [
      ["↑", "rouge", L("Tout droit", "Straight ahead")],
      ["→", "expo", L("Porte de droite", "Door on the right")],
      ["←", "boutique", L("Porte de gauche", "Door on the left")],
      ["↙", "wc", L("Par la boutique", "Through the shop")],
    ],
    orientationTitle: L("Hall d'entrée · vous êtes ici", "Entrance hall · you are here"),
  },

  rouge: {
    kicker: L("Salle 2 · Grande Salle Rouge", "Room 2 · Great Red Gallery"),
    plaque: L("Salle 2", "Room 2"),
    title: L("Grande Salle Rouge", "Great Red Gallery"),
    lead: L("Projets principaux, accrochés sous verrière.", "Main projects, hung under the glass roof."),
    comments: L("Chaque projet peut être commenté : le commentaire fait entrer dans la salle un visiteur, qui le répète à qui l'aborde.", "Each project can be commented on: the comment brings a visitor into the room, who repeats it to anyone who approaches."),
  },

  expo: {
    kicker: L("Salle 3 · Salle d'exposition", "Room 3 · Exhibition room"),
    title: L("Dessin et peinture", "Drawing and painting"),
    text: L("Toute la salle accueille la galerie de Manech : dessins au crayon et au fusain, peintures à l'huile et à l'acrylique, accrochés serrés comme au Salon de l'Académie, chacun dans un cadre taillé à ses proportions. L'accrochage change à chaque visite.", "The whole room hosts Manech's gallery: drawings in pencil and charcoal, oil and acrylic paintings, hung close together as at the Paris Salon, each in a frame cut to its proportions. The selection changes with every visit."),
    hint: L("Cliquez une œuvre pour l'ouvrir sur galerie.manech.fun", "Click a work to open it on galerie.manech.fun"),
    totemTitle: L("La galerie", "The gallery"),
    /** Lignes du totem ; les nombres viennent de galerie.json (voir galleryStats). */
    totem: (s) => [
      [String(s.dessin), L("dessins", "drawings"), L("crayon de bois, fusain", "graphite pencil, charcoal")],
      [String(s.peinture), L("peintures", "paintings"), L("huile, acrylique", "oil, acrylic")],
      ["↻", L("accrochage", "hang"), L("tiré au sort à chaque visite, cadres au ratio de chaque œuvre", "drawn at random every visit, frames cut to each work's ratio")],
    ],
    totemHint: L("Cliquez une œuvre pour l'ouvrir sur la galerie en ligne", "Click a work to open it in the online gallery"),
    kinds: { dessin: L("Dessins", "Drawings"), peinture: L("Peintures", "Paintings") },
  },

  boutique: {
    kicker: L("Salle 4 · Boutique du musée", "Room 4 · Museum shop"),
    title: "Contact",
    rows: [
      [L("Le comptoir", "The counter"), L("Écrire au conservateur : un billet à remplir, envoyé depuis votre messagerie.", "Write to the curator: a ticket to fill in, sent from your email app.")],
      [L("Le livre d'or", "The guestbook"), L("Laisser un mot de passage, à droite de l'entrée.", "Leave a note in passing, to the right of the entrance.")],
      [L("Les cartes", "The cards"), L("Courriel, GitHub et réseaux, au mur derrière le comptoir.", "Email, GitHub and social networks, on the wall behind the counter.")],
    ],
    cards: L("Cartes postales · Coordonnées & réseaux", "Postcards · Contact & networks"),
    ticket: L("Billet d'entrée", "Admission ticket"),
    ticketValid: L("Valable pour un message au conservateur", "Valid for one message to the curator"),
    guestbook: L("Livre d'or", "Guestbook"),
    guestbookLead: L("Un mot, une impression, un conseil de lecture : la plume est à vous.", "A note, an impression, a book tip: the pen is yours."),
  },

  wc: {
    kicker: L("Salle 5 · Toilettes", "Room 5 · Restrooms"),
    men: [L("Messieurs", "Gentlemen"), L("Cabinets, lavabos à l'anglaise", "Cubicles, English-style basins")],
    women: [L("Dames", "Ladies"), L("Cabinets et salon de toilette", "Cubicles and powder room")],
  },
};

/** Nombre d'œuvres par technique, depuis le catalogue de la galerie (galerie.json). */
export function galleryStats(catalog) {
  const s = { dessin: 0, peinture: 0, total: 0 };
  for (const w of catalog ?? []) {
    if (w.kind === "dessin" || w.kind === "peinture") s[w.kind]++;
    s.total++;
  }
  return s;
}

/** Page d'une œuvre sur la galerie en ligne. */
export const galleryWorkUrl = (w) => `${GALERIE_URL}${w.kind}/${w.slug}/index.html`;
