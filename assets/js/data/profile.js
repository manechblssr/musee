/**
 * Identité et coordonnées — source unique pour le Hall et la Billetterie.
 * Modifier ici suffit : les pages lisent ces valeurs au chargement.
 * Un lien dont `href` vaut null est affiché comme « à venir » (non cliquable).
 */
export const profile = {
  name: "Manech",
  role: "Etudiant en IA",
  location: "Paris, France",
  intro:
    "Enchanté cher visiteur de mon musée, je me nomme Manech Blossier, j'ai actuellement 18 ans et je suis en bachelor IA à l'école d'électronique ECE à Paris XV. Je vous partage dans ce majestueux musée les projets que je conçois et que j'ai conçus à côté de mes études pour moi-même et pour mes proches, la plupart du temps pour répondre à un problème.",
  approach: [
    {
      title: "Au lycée",
      text: "J'ai fait un bac technologique en STI2D à Lasalle Passy Buzenval à Rueil-Malmaison, Lauréat du bacaloréat avec mention et Lauréat des Olympiades des Sciences de l'Ingénieur, 2ᵉ de l'Académie de Versailles deux fois consécutif grâçe au projet SmartLine qui est exposé dans la grande salle rouge.",
    },
    {
      title: "A l'avenir",
      text: "Je compte poursuivre mes études après le bachelor avec un Master ou bien déboucher dans le cursus ingénieur de mon école pour deux années.",
    },
  ],

  /** Parcours : ce que j'ai fait, ce que je fais, ce que je compte faire. */
  timeline: [
    {
      tense: "Ce que j'ai fait",
      items: [
        { project: "SmartLine", text: "SmartLine est une solution de route intelligente capable d’analyser le trafic en temps réel afin d’optimiser la circulation, réduire les embouteillages et améliorer la sécurité des usagers." },
        { project: "Biblio B1", text: "Biblio B1 est une plateforme web pour notre classe qui centralise les ressources de nos professeurs en offrant un accès simple, moderne et organisé aux contenus et projets de ces derniers. Nous y ajoutons nous-mêmes les ressources (cours, devoirs, contrôles, ...)." },
      ],
    },
    {
      tense: "Ce que je fais",
      items: [
        { project: "ou-est-mon-livre", text: "Où est mon livre ?, une application mobile qui dit dans quelle librairie indépendante proche un livre est en rayon, à commander ou indisponible." },
      ],
    },
    {
      tense: "Ce que je compte faire",
      items: [
        { project: "ou-est-mon-livre", text: "Publier Où est mon livre ? sur les stores et brancher les stocks réels des libraires." },
        { project: "un outil de création de site web", text: "Le but serait de pouvoir développer un site web sans coder en déplaçant, écrivant, ajoutant toutes sortes de choses sur une page vierge pour en faire notre site personalisé sans écrire une seule ligne de code(code ajouté en fonction de nos modifications de la page)." },
        { project: null, text: "Ouvrir de nouvelles salles à ce musée : chaque projet terminé y entre avec son cartel." },
      ],
    },
  ],

  availability: {
    status: "ok", // ok | warn | err — reprend les statuts En rayon / À commander / Indisponible
    label: "Ouvert aux échanges et aux collaborations",
    detail: "Réponse sous quelques jours ouvrés.",
  },

  contacts: [
    { id: "mail", label: "Courriel", value: "manechb29@gmail.com", href: "mailto:manechb29@gmail.com" },
    { id: "github", label: "GitHub", value: "manechblssr", href: "https://github.com/manechblssr" },
    { id: "linkedin", label: "LinkedIn", value: "Profil professionnel", href: null },
    { id: "instagram", label: "Instagram · Smartline", value: "Compte Smartline", href:"https://www.instagram.com/smartline.fr"  },
    { id: "livre", label: "Où est mon livre ?", value: "L'application, bientôt sur les stores", href: null, future: true },
  ],
};

// version anglaise (data/en.js), appliquée si le visiteur a choisi l'anglais
import { translate } from "../core/i18n.js";
import { EN } from "./en.js";
translate(profile, EN.profile);
