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
import { consigne } from "../core/device.js";

export const GALERIE_URL = "https://galerie.manech.fun/";
export const PORTAIL_URL = "https://manech.fun/";

export const museum = {
  name: L("Musée de Manech", "Manech's Museum"),
  tagline: L("Portfolio, musée en trois dimensions", "Portfolio, a museum in three dimensions"),

  hall: {
    kicker: L("Salle 1, Hall d'entrée", "Room 1, Entrance hall"),
    curator: L("Le conservateur", "The curator"),
    approach: L("Ma démarche", "My approach"),
    journey: L("Parcours", "Journey"),
    guide: L("Guide de visite", "Visitor guide"),
    /** Commandes de la visite 3D (panneau « Guide de visite »). */
    controls: consigne([
      [L("Z Q S D ou W A S D", "W A S D or Z Q S D"), L("Marcher, Maj pour aller plus vite", "Walk, Shift to go faster")],
      [L("Souris", "Mouse"), L("Regarder autour de soi, après un clic dans la scène", "Look around, after one click in the scene")],
      [L("Clic", "Click"), L("Voir une œuvre de près, lire un panneau ; sur le sol, y aller", "Look closely at a work, read a panel; on the floor, walk there")],
      [L("A E", "Q E"), L("Tourner la tête au clavier ; Entrée pour examiner", "Turn your head with the keyboard; Enter to examine")],
      ["G", L("Changer de salle ou suivre la visite guidée", "Change room or follow the guided tour")],
      ["M", L("Plan du musée", "Museum plan")],
      [L("Échap", "Esc"), L("Libérer la souris, quitter une œuvre", "Release the mouse, leave a work")],
    ], [
      [L("Pouce gauche", "Left thumb"), L("Posé puis glissé vers où aller", "Press, then slide where you want to go")],
      [L("Glisser à droite", "Swipe on the right"), L("Regarder autour de soi", "Look around")],
      [L("Toucher", "Tap"), L("Voir une œuvre de près, lire un panneau ; sur le sol, y aller", "Look closely at a work, read a panel; on the floor, walk there")],
      [L("Billet", "Ticket"), L("Changer de salle ou suivre la visite guidée", "Change room or follow the guided tour")],
      [L("Plan", "Map"), L("Voir où l'on est, choisir une salle", "See where you are, pick a room")],
    ]),
    /** Totem d'orientation : depuis le Hall, où trouver chaque salle (angle de la flèche en degrés, 0 vers la gauche). */
    orientation: [
      [90, "rouge", L("Tout droit", "Straight ahead")],
      [180, "expo", L("Porte de droite", "Door on the right")],
      [0, "boutique", L("Porte de gauche", "Door on the left")],
      [-45, "wc", L("Par la boutique", "Through the shop")],
    ],
    orientationTitle: L("Vous êtes dans le Hall", "You are in the Hall"),
  },

  rouge: {
    kicker: L("Salle 2, Grande Salle Rouge", "Room 2, Great Red Gallery"),
    plaque: L("Salle 2", "Room 2"),
    title: L("Grande Salle Rouge", "Great Red Gallery"),
    lead: L("Les projets principaux, sous la verrière.", "The main projects, under the glass roof."),
    comments: L("Un commentaire laissé sur un projet fait entrer un visiteur dans la salle. Abordez-le, il vous le répète.", "A comment left on a project brings a visitor into the room. Walk up to them and they repeat it."),
    /** Notices posées dans les deux vitrines, sous les objets. */
    notices: {
      smartline: {
        title: L("SmartLine, de la maquette au prototype", "SmartLine, from model to prototype"),
        text: L("À gauche, le terre-plein est au milieu et le bouchon d'un seul côté. Au centre, il a glissé : trois voies pour le sens chargé. À droite, le bloc motorisé et son panneau solaire.", "Left: the central reservation sits in the middle and one side is jammed. Centre: it has slid across, giving three lanes to the busy direction. Right: the motorised block and its solar panel."),
      },
      biblio: {
        title: L("Ce que range Biblio B1", "What Biblio B1 puts in order"),
        text: L("Cahier, manuels, copies : la plateforme les réunit en un seul endroit, avec les devoirs, les exercices corrigés automatiquement et l'emploi du temps de la promo.", "Notebook, textbooks, papers: the platform brings them together in one place, with the class's homework, self-marking exercises and timetable."),
      },
    },
  },

  expo: {
    kicker: L("Salle 3, Salle d'exposition", "Room 3, Exhibition room"),
    title: L("Dessin et peinture", "Drawing and painting"),
    text: L("La salle entière est consacrée aux dessins et peintures de Manech. Crayon, fusain, huile et acrylique sont accrochés serrés, comme au Salon de l'Académie, chaque œuvre dans un cadre à ses proportions. L'accrochage change à chaque visite.", "The whole room is given over to Manech's drawings and paintings. Pencil, charcoal, oil and acrylic hang close together, as at the Paris Salon, each work in a frame cut to its proportions. The hang changes with every visit."),
    hint: consigne(
      L("Cliquez sur une œuvre pour la voir de près et lire son cartel.", "Click a work to see it up close and read its label."),
      L("Touchez une œuvre pour la voir de près et lire son cartel.", "Tap a work to see it up close and read its label.")),
    totemTitle: L("La galerie", "The gallery"),
    /** Lignes du totem ; les nombres viennent de galerie.json (voir galleryStats), sans nombre : le tirage au sort. */
    totem: (s) => [
      [String(s.dessin), L("dessins", "drawings"), L("crayon de bois, fusain", "graphite pencil, charcoal")],
      [String(s.peinture), L("peintures", "paintings"), L("huile, acrylique", "oil, acrylic")],
      [null, L("accrochage", "hang"), L("tiré au sort à chaque visite", "drawn at random on every visit")],
    ],
    totemHint: L("Chaque œuvre a sa page sur galerie.manech.fun, accessible depuis son cartel.", "Every work has its own page on galerie.manech.fun, linked from its label."),
    kinds: { dessin: L("Dessins", "Drawings"), peinture: L("Peintures", "Paintings") },
  },

  boutique: {
    kicker: L("Salle 4, Boutique du musée", "Room 4, Museum shop"),
    title: "Contact",
    rows: [
      [L("Le comptoir", "The counter"), L("Un billet pour écrire au conservateur. Il part depuis votre messagerie.", "A ticket for writing to the curator. It goes out from your email app.")],
      [L("Le livre d'or", "The guestbook"), L("À droite de l'entrée, pour un mot en passant.", "To the right of the entrance, for a note in passing.")],
      [L("Les cartes", "The cards"), L("Courriel, GitHub et réseaux, au mur derrière le comptoir. La carte du courriel ouvre votre messagerie.", "Email, GitHub and social networks, on the wall behind the counter. The email card opens your mail app.")],
    ],
    cards: L("Coordonnées et réseaux", "Contact and networks"),
    ticket: L("Billet d'entrée", "Admission ticket"),
    ticketValid: L("Valable pour un message au conservateur", "Valid for one message to the curator"),
    guestbook: L("Livre d'or", "Guestbook"),
    guestbookLead: L("Un mot, une impression, un livre à conseiller.", "A note, an impression, a book worth reading."),
  },

  wc: {
    kicker: L("Salle 5, Toilettes", "Room 5, Restrooms"),
    men: [L("Messieurs", "Gentlemen"), L("Cabinets, lavabos à l'anglaise", "Cubicles, English-style basins")],
    women: [L("Dames", "Ladies"), L("Cabinets et salon de toilette", "Cubicles and powder room")],
    /** Affiche du vestibule : celui qui se regarde dans l'eau, entre les deux portes qui mènent aux glaces. */
    affiche: { oeuvre: "etude-du-caravage-narcisse", titre: L("Narcisse", "Narcissus"), note: L("Étude du Caravage", "Study after Caravaggio") },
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

/** Page d'une œuvre sur la galerie en ligne ; `lien` (galerie.json) pour celles qui n'ont pas de page à elles. */
export const galleryWorkUrl = (w) => GALERIE_URL + (w.lien ?? `${w.kind}/${w.slug}/index.html`);
