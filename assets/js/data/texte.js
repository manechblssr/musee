/**
 * Ce que la version texte (ui/texte.js) dit en plus du musée 3D : la phrase d'ouverture,
 * l'état réel de chaque projet, et les projets qui ne sont pas accrochés dans la Grande Salle Rouge.
 * Tout le reste vient des sources communes (musee.js, profile.js, projects.js, collection.js, galerie.json).
 */
import { L } from "../core/i18n.js";

/** L'encre d'un titre dit où en est le projet, d'après son statut dans projects.js : t trait (commencé), h hachures (marche
 * chez moi), x hachures croisées (en ligne, en chantier), n noir (terminé ou en service). */
export const encreDe = (status) => ({ ok: "n", award: "n", warn: "h", err: "t" })[status] ?? "t";

/** Entre crochets : l'œuvre visée, puis les mots encrés. L'encre et le numéro sont ajoutés par ui/texte.js. \n va à la ligne. */
export const phrase = L(
  "Je m'appelle Manech, j'étudie l'IA à l'ECE Paris. Je développe une app pour [ou-est-mon-livre|trouver un livre] près de chez soi. J'ai travaillé sur [smartline|une route] qui s'adapte au trafic, puis sur [biblio-b1|une bibliothèque] pour ma classe.\nEt [galerie|je peins].",
  "I'm Manech, I study AI at ECE Paris. I'm building an app to [ou-est-mon-livre|find a book] close to home. I've worked on [smartline|a road] that adapts to traffic, then on [biblio-b1|a library] for my class.\nAnd [galerie|I paint].",
);

/** Titre anglais dans les deux langues : c'est ainsi que Manech se présente. */
export const accroche = "Indie developer exploring AI, apps and interactive 3D";
export const propos = [
  L("Des projets personnels, utiles à mes proches. Cette page est la version texte de", "Personal projects, useful to the people close to me. This page is the text version of"),
  L("mon musée en 3D", "my 3D museum"),
  L(" : mêmes projets, mêmes œuvres.", ": same projects, same works."),
];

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
    etat: L("On peut déjà y entrer, et j'y travaille encore.", "You can already walk in, and I'm still working on it."),
    visite: true,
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
  boite: "-24.9 -40.9 49.8 49.4",
  salles: { hall: [-8, -8, 16, 16], rouge: [-6, -40.4, 12, 32], expo: [8.4, -8, 16, 14], boutique: [-24.4, -8, 16, 14] },
  murs: "M-8 -8H-2M2 -8H8M8 -8V-2M8 2V8M-8 8H-1.7M1.7 8H8M-8 -8V-2M-8 2V8M-6 -40.4L6 -40.4M6 -40.4L6 -8.4M-6 -8.4H-2M2 -8.4H6M-6 -40.4L-6 -8.4M8.4 -8L24.4 -8M24.4 -8L24.4 6M8.4 6L24.4 6M8.4 -8V-2M8.4 2V6M-24.4 -8L-8.4 -8M-8.4 -8V-2M-8.4 2V6M-24.4 6H-8.4M-24.4 -8L-24.4 6",
};
