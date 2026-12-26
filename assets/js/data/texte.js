/**
 * Ce que la version texte (ui/texte.js) dit en plus du musée 3D : la phrase d'ouverture, la légende des encres,
 * l'état réel de chaque projet, et les projets qui ne sont pas accrochés dans la Grande Salle Rouge.
 * Tout le reste vient des sources communes (musee.js, profile.js, projects.js, collection.js, galerie.json).
 */
import { L } from "../core/i18n.js";

/** L'encre d'un titre dit où en est le projet : t trait, h hachures, x hachures croisées, n noir. */
export const ENCRES = {
  t: [L("Trait", "Outline"), L("Commencé, rien à essayer encore.", "Started, nothing to try yet.")],
  h: [L("Hachures", "Hatched"), L("Ça marche chez moi, pas encore chez vous.", "It works for me, not for you yet.")],
  x: [L("Croisées", "Crossed"), L("En ligne, encore en chantier.", "Online, still being built.")],
  n: [L("Noir", "Black"), L("Terminé, ou déjà en service.", "Finished, or already in use.")],
};
/** Encre d'une œuvre accrochée, d'après son statut dans projects.js. */
export const encreDe = (status) => ({ ok: "n", award: "n", warn: "h", err: "t" })[status] ?? "t";

/** Entre crochets : l'œuvre visée, puis les mots encrés. L'encre et le numéro sont ajoutés par ui/texte.js. */
export const phrase = L(
  "Je m'appelle Manech, j'étudie l'IA à l'ECE Paris. Je développe une app pour [ou-est-mon-livre|trouver un livre] près de chez soi. J'ai travaillé sur [smartline|une route] qui s'adapte au trafic, [biblio-b1|une bibliothèque] pour ma classe et [crame|un jeu] où le prof ne doit pas vous voir. Et [galerie|je peins].",
  "I'm Manech, I study AI at ECE Paris. I'm building an app to [ou-est-mon-livre|find a book] close to home. I've worked on [smartline|a road] that adapts to traffic, [biblio-b1|a library] for my class and [crame|a game] where the teacher mustn't see you. And [galerie|I paint].",
);

/** Titre anglais dans les deux langues : c'est ainsi que Manech se présente. */
export const accroche = "Indie developer exploring AI, apps and interactive 3D";
export const propos = [
  L("Des projets personnels, utiles à mes proches. Cette page est la version texte de", "Personal projects, useful to the people close to me. This page is the text version of"),
  L("mon musée en 3D", "my 3D museum"),
  L(" : mêmes salles, mêmes œuvres.", ": same rooms, same works."),
];
export const legende = L(
  "L'encre dit où en est chaque projet. Comme dans un dessin, on commence au trait, on hachure, puis on pose le noir.",
  "The ink tells you how far along each project is. As in a drawing, you start with an outline, hatch it, then lay down the black.",
);

/** Où en est chaque œuvre accrochée, dit simplement. */
export const etats = {
  "ou-est-mon-livre": [
    L("Le prototype marche. Les librairies sont réelles, les stocks sont encore simulés. Pas de bêta publique pour le moment.", "The prototype works. The bookshops are real, the stock is still simulated. No public beta for now."),
    L("Pour ceux qui, sinon, iraient à la Fnac, chez Cultura ou sur Amazon.", "For people who would otherwise go to a big chain or to Amazon."),
  ],
  smartline: [L("Un prototype motorisé, construit à quatre au lycée.", "A motorised prototype, built by four of us in high school.")],
  "biblio-b1": [L("En ligne pour ma promo. Chaque compte est validé à la main.", "Online for my class. Every account is approved by hand.")],
};

/** Projets hors de la Grande Salle Rouge ; leur numéro suit celui des œuvres accrochées. */
export const horsMurs = [
  {
    id: "musee",
    title: L("Le musée", "The museum"),
    encre: "x",
    medium: L("Technique mixte : Blender, three.js", "Mixed media: Blender, three.js"),
    summary: L("Un musée qui se visite à la première personne, dans le navigateur. Pour ceux qui aiment mieux se promener que lire une liste.", "A museum you visit in the first person, in your browser. For people who would rather wander than read a list."),
    etat: L("On peut déjà y entrer, et j'y travaille encore. Dix-neuf personnages l'habitent, montés sur sept corps.", "You can already walk in, and I'm still working on it. Nineteen characters live there, built on seven bodies."),
    accrochage: L("Il ne s'accroche pas : c'est le bâtiment.", "It can't be hung: it is the building."),
    visite: true,
  },
  {
    id: "crame",
    title: "CRAMÉ !",
    encre: "h",
    medium: L("Technique mixte : Blender, three.js", "Mixed media: Blender, three.js"),
    summary: L("Vous scrollez sous la table. Rangez le téléphone avant que le prof se retourne, ou que le CPE passe à la porte. Tenez jusqu'à la sonnerie.", "You're scrolling under the desk. Put the phone away before the teacher turns round, or the supervisor walks past the door. Hold on until the bell."),
    etat: L("Un jeu d'arcade, 90 secondes par partie. Il tourne sur mon ordinateur, il n'est pas encore en ligne.", "An arcade game, 90 seconds a round. It runs on my computer, it isn't online yet."),
    accrochage: L("Au musée : pas encore accroché.", "In the museum: not hung yet."),
  },
  {
    id: "recre-party",
    title: "Récré Party",
    encre: "t",
    medium: L("Technique : HTML, CSS, JavaScript", "Media: HTML, CSS, JavaScript"),
    summary: L("Un portail de jeux gratuits pour les collégiens et les lycéens, sans compte à créer. Je le construis avec des collègues.", "A portal of free games for secondary school pupils, with no account to create. I'm building it with colleagues."),
    etat: L("Les pages existent, le catalogue est encore vide. Rien en ligne pour le moment.", "The pages exist, the catalogue is still empty. Nothing online for now."),
    accrochage: L("Au musée : pas encore accroché.", "In the museum: not hung yet."),
  },
];

/** Salle d'exposition : ce que je peins, avec les nombres du catalogue. */
export const peindre = (s) => L(
  `Je peins en loisir. ${s.dessin}\u00a0dessins et ${s.peinture}\u00a0peintures : des études d'après le Caravage et les maîtres anciens, des portraits, des natures mortes.`,
  `I paint for pleasure. ${s.dessin}\u00a0drawings and ${s.peinture}\u00a0paintings: studies after Caravaggio and the old masters, portraits, still lifes.`,
);

/** Réseau sans adresse connue : affiché sans lien. */
export const enPlus = [{ label: "AI Lounge", value: "@manechblssr" }];

/** Plan à l'échelle (mètres) : emprises et passages relevés dans assets/models/musee-v2.json. */
export const PLAN = {
  boite: "-29.6 -40.9 54.5 57.8",
  salles: { hall: [-8, -8, 16, 16], rouge: [-6, -40.4, 12, 32], expo: [8.4, -8, 16, 14], boutique: [-24.4, -8, 16, 14], wc: [-29.1, 6.4, 16, 10] },
  murs: "M-8 -8H-2M2 -8H8M8 -8V-2M8 2V8M-8 8H-1.7M1.7 8H8M-8 -8V-2M-8 2V8M-6 -40.4L6 -40.4M6 -40.4L6 -8.4M-6 -8.4H-2M2 -8.4H6M-6 -40.4L-6 -8.4M8.4 -8L24.4 -8M24.4 -8L24.4 6M8.4 6L24.4 6M8.4 -8V-2M8.4 2V6M-24.4 -8L-8.4 -8M-8.4 -8V-2M-8.4 2V6M-24.4 6H-21.65M-20.55 6H-8.4M-24.4 -8L-24.4 6M-29.1 6.4H-21.65M-20.55 6.4H-13.1M-13.1 6.4L-13.1 16.4M-29.1 16.4L-13.1 16.4M-29.1 6.4L-29.1 16.4",
};
