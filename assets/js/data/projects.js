/**
 * Projets principaux, accrochés dans la Grande Salle Rouge (voir collection.js).
 * Contenu tiré des dépôts eux-mêmes (cartographiés avec Graphify) :
 * `graph` reprend les mesures du graphe de code au commit indiqué par `inventory`.
 */

export const projects = [
  {
    id: "ou-est-mon-livre",
    title: "Où est mon livre ?",
    year: "2026",
    status: "warn",
    statusLabel: "En cours d'accrochage",
    medium: "Expo, React Native, TypeScript, Supabase",
    support: "sur iOS et Android",
    summary:
      "Chercher un livre, voir quelles librairies l'ont près de chez soi, en rayon ou à commander, et le réserver. Déjà 964 librairies d'Île-de-France sur la carte.",
    curatorial:
      "Né d'une frustration simple : savoir si un livre attend dans une librairie du quartier avant de faire le trajet. L'application interroge les librairies autour de soi pour un ISBN et classe chaque adresse selon trois états, avec leur couleur propre : en rayon, à commander, indisponible. La palette de ce musée vient d'elle.",
    challenges: [
      "Séparer l'interface des sources de stock grâce à un contrat de fournisseur : un jeu de données de démonstration aujourd'hui, les stocks réels des libraires demain, sans toucher aux écrans.",
      "Valider chaque réponse réseau avec des schémas Zod pour qu'une donnée incomplète n'atteigne jamais l'écran.",
      "Filtrer et trier par distance, prix, disponibilité et horaires d'ouverture, avec le délai de commande affiché quand le livre n'est pas en rayon.",
      "Ajouter la seconde main et le don, l'import d'une bibliothèque Babelio, les librairies favorites synchronisées et une interface bilingue.",
    ],
    stack: [
      { name: "Expo Router", role: "Navigation par fichiers, onglets Accueil et Carte" },
      { name: "React Native", role: "Interface iOS et Android" },
      { name: "TypeScript + Zod", role: "Types stricts et schémas de validation" },
      { name: "TanStack Query", role: "Cache et rafraîchissement des requêtes" },
      { name: "Supabase", role: "Authentification, favoris, panier" },
    ],
    architecture: [
      { layer: "Écrans", items: ["Accueil", "Carte", "Fiche librairie", "Panier", "Seconde main"] },
      { layer: "Composants", items: ["BookstoreCard", "StatusBadge", "Filtres de recherche"] },
      { layer: "Services", items: ["Contrat BookstoreProvider", "Fournisseur démo", "Fournisseur distant"] },
      { layer: "Données", items: ["Supabase Auth", "Table favorite_bookstores", "Schémas Zod"] },
    ],
    graph: { nodes: 1240, edges: 3423, communities: 102 },
    inventory: "c935dd5",
    links: {
      demo: "https://manechblssr.github.io/ou-est-mon-livre-site/",
      demoLabel: "Voir le site",
      source: "https://github.com/manechblssr/ou-est-mon-livre",
    },
  },
  {
    id: "smartline",
    title: "SmartLine",
    year: "2024-2026",
    status: "award",
    statusLabel: "Finaliste OSI 2025",
    medium: "Arduino Mega, capteurs ultrasons, caméra IA, énergie solaire",
    support: "sur prototype motorisé",
    summary:
      "Des terre-pleins centraux motorisés et connectés qui se déplacent selon le trafic pour ouvrir une voie de plus là où l'heure de pointe l'exige.",
    curatorial:
      "Projet de Première et Terminale (projet de 72 h) au lycée La Salle Passy Buzenval, mené à quatre et finaliste des Olympiades de sciences de l'ingénieur 2026. Plutôt que d'élargir la route, SmartLine déplace le terre-plein : des blocs motorisés, alimentés par leurs panneaux solaires, glissent vers le sens le moins chargé et créent une voie supplémentaire, en temps réel. J'y tenais principalement l'électronique et la modélisation 3D.",
    challenges: [
      "Mesurer la densité de véhicules dans chaque sens avec quatre capteurs ultrasons, en continu, sans fausse alerte.",
      "Décider de la reconfiguration avec l'Arduino Mega et une caméra à vision par IA qui repère les perturbations.",
      "Déplacer un module sans abîmer la chaussée : le moteur pas-à-pas abaisse le plateau par une vis sans fin, les moteurs à courant continu propulsent le bloc, puis le plateau remonte pour le verrouiller.",
      "Sécuriser chaque manœuvre par une signalisation à LED et une supervision caméra, avec une autonomie entièrement solaire.",
    ],
    stack: [
      { name: "Arduino Mega", role: "Pilotage des moteurs et des capteurs" },
      { name: "Capteurs ultrasons", role: "Densité de trafic dans chaque sens" },
      { name: "Caméra IA", role: "Détection des perturbations" },
      { name: "Moteurs pas-à-pas et CC", role: "Levage du plateau, propulsion du module" },
      { name: "Panneaux solaires", role: "Autonomie complète de chaque module" },
    ],
    architecture: [
      { layer: "Détection", items: ["4 capteurs ultrasons", "Caméra IA"] },
      { layer: "Décision", items: ["Arduino Mega", "Seuils de densité", "Reconfiguration"] },
      { layer: "Mouvement", items: ["Vis sans fin", "Moteur pas-à-pas", "Moteurs CC"] },
      { layer: "Sécurité", items: ["Signalisation LED", "Verrouillage du plateau", "Supervision"] },
    ],
    links: {
      demo: "https://manechblssr.github.io/SmartLine/",
      demoLabel: "Voir le site",
      source: null,
      extra: [{ label: "Instagram @smartline.fr", href: "https://www.instagram.com/smartline.fr", icon: "instagram" }],
    },
  },
  {
    id: "biblio-b1",
    title: "Biblio B1",
    year: "2026",
    status: "ok",
    statusLabel: "En service",
    medium: "Next.js, TypeScript, Supabase, WebAssembly",
    support: "dans le navigateur web",
    summary:
      "La bibliothèque d'étude de la promo B1 : cours, exercices exécutables corrigés automatiquement, questions et réponses, devoirs et emploi du temps.",
    curatorial:
      "Un outil né en classe, pour la classe. Les cours du professeur et les dossiers de la promo sont rassemblés au même endroit, et chaque exercice s'exécute directement dans le navigateur, en C, en Python ou en JavaScript, avec une vérification automatique. Aucun serveur à héberger : le site est statique, Supabase garde les comptes et les fichiers.",
    challenges: [
      "Exécuter du C, du Python et du JavaScript dans le navigateur grâce à WebAssembly, sans serveur de calcul.",
      "Protéger chaque donnée par les règles de sécurité de Supabase (RLS) : compte en attente, compte validé, invité en lecture seule, administrateur ; testées automatiquement.",
      "Valider les inscriptions depuis Telegram, avec des boutons Accepter et Refuser dans le message du bot ; un canal Telegram diffuse les notifications et alertes en direct.",
      "Importer le dépôt du professeur dans une base de travail, la synchroniser avec Supabase, et pré-calculer les vérifications des exercices avec un modèle local (Qwen).",
    ],
    stack: [
      { name: "Next.js", role: "Export statique publié par GitHub Actions" },
      { name: "TypeScript", role: "Interface et scripts d'import" },
      { name: "Supabase", role: "Comptes, Postgres avec RLS, fichiers privés, fonctions" },
      { name: "WebAssembly", role: "Moteurs C, Python et JavaScript dans le navigateur" },
      { name: "Telegram", role: "Notifications et validation des comptes" },
    ],
    architecture: [
      { layer: "Site", items: ["Bibliothèque", "Exercices", "Questions", "Devoirs", "Emploi du temps"] },
      { layer: "Exécution", items: ["C", "Python", "JavaScript", "Vérification automatique"] },
      { layer: "Données", items: ["Supabase Auth", "Postgres + RLS", "Liens signés d'une heure"] },
      { layer: "Outils", items: ["Import SQLite", "Synchronisation", "Solveur Qwen local"] },
    ],
    links: {
      demo: "https://biblio-b1.github.io/biblio-b1/",
      demoLabel: "Voir le site",
      source: "https://github.com/Biblio-B1/biblio-b1",
    },
  },
];

export const projectById = (id) => projects.find((p) => p.id === id);

// version anglaise (data/en.js), appliquée si le visiteur a choisi l'anglais
import { translate } from "../core/i18n.js";
import { EN } from "./en.js";
for (const p of projects) translate(p, EN.projects[p.id]);
