# Audit du musée avant refonte

Visite complète faite sur le site réel (Chrome, Direct3D 11, Intel Arc 140V, heure forcée à 12 h 30 avec `?heure=12:30`), lecture du code, des scènes Blender et de l'historique. Rien n'a été modifié avant ce relevé.

Les captures sont dans [`docs/captures/avant/`](captures/avant/). Les mêmes points de vue sont repris dans [`docs/captures/apres/`](captures/apres/) pour la comparaison du rapport final.

Gravité : **A** empêche de voir ou d'utiliser le musée, **B** abîme nettement l'expérience, **C** finition.

## Mesures de départ

Fenêtre 1440 × 810, densité 1,75, fréquence d'images débridée.

| Point de vue | Images/s | Appels de dessin | Triangles |
| --- | ---: | ---: | ---: |
| Hall, entrée | 65 | 338 | 710 k |
| Hall, demi-tour | 68 | 549 | 695 k |
| Salle Rouge, entrée | 77 | 184 | 578 k |
| Salle Rouge, demi-tour | 57 | 804 | 887 k |
| Exposition, angle | 55 | 464 | 875 k |
| Boutique, angle | 56 | 649 | 745 k |
| Toilettes dames | 58 | 572 | 888 k |

- Démarrage : 10,3 à 11,2 s en local, 78 Mo transférés, 409 à 417 requêtes, 113 Mo de tas JavaScript.
- Mobile émulé (390 × 844, densité 1,5) : 106 à 174 images/s sur ce même GPU, 62,5 Mo, 230 requêtes, 6 s.
- Pires images : 27 à 108 ms (à-coups visibles au changement de salle).
- Poids : modèles 38,8 Mo (dont `musee.glb` 37,2 Mo sans compression), audio 12,5 Mo, textures cuites 10,6 Mo en 205 fichiers, occlusion 5,9 Mo.
- Le README annonce 45 à 90 appels, 182 000 triangles et 22 Mo : ces chiffres ne correspondent plus au site.

## 1. Bugs d'affichage

| N° | Gravité | Constat | Où |
| --- | --- | --- | --- |
| 1.1 | A | La Grande Salle Rouge et la Salle d'exposition sont presque noires. En entrant, 43 % des pixels de la première et 59 % de ceux de la seconde sont sous 20/255. Cause mesurée : l'occlusion cuite n'y est pour presque rien (36 → 38 sur 255 sans elle) et les cartes de relief non plus. Il n'y a tout simplement pas de lumière rebondie : une ambiance uniforme à 0,44 et dix projecteurs étroits éclairent des murs foncés. | `world/lighting.js:17-24`, [06](captures/avant/06-rouge-entree.webp), [11](captures/avant/11-expo-entree.webp), [13](captures/avant/13-expo-angle.webp) |
| 1.2 | A | « Biblio B1 » est à moitié dans l'ombre et SmartLine sort à peine du mur : les projecteurs ne couvrent pas l'œuvre. | `plan.spots`, [07](captures/avant/07-rouge-smartline.webp), [08](captures/avant/08-rouge-biblio.webp) |
| 1.3 | B | Les rayons de soleil sont des prismes aux arêtes franches. Ils dessinent des polygones clairs sur les plafonds et traversent les murs. | `world/daylight.js:207-265`, [12](captures/avant/12-expo-nord.webp), [18](captures/avant/18-wc-hommes.webp) |
| 1.4 | B | La poussière apparaît en gros ronds orange flous, jusqu'à 28 px. | `world/lighting.js:122-180`, [07](captures/avant/07-rouge-smartline.webp) |
| 1.5 | B | Étiquettes d'examen posées sur l'œuvre : « Où est mon livre ? » est recouvert sur toute sa gauche. SmartLine n'est pas centré. | `ui/inspect.js`, [ui-06](captures/avant/ui-06-examen-livre.webp), [ui-05](captures/avant/ui-05-examen-smartline.webp) |
| 1.6 | B | Le livre d'or déborde en haut de l'écran et masque la barre d'outils. | [ui-12](captures/avant/ui-12-livre-or.webp) |
| 1.7 | B | Aucune reprise si le navigateur perd le contexte WebGL : la scène se fige sans message. | aucun écouteur `webglcontextlost` dans `assets/js` |
| 1.8 | C | L'inscription « MUSÉE DE MANECH » du fronton est illisible, ton sur ton. | [ui-04](captures/avant/ui-04-portes.webp) |

## 2. Design 3D et architecture

| N° | Gravité | Constat | Où |
| --- | --- | --- | --- |
| 2.1 | B | Le Hall est uniformément beige : murs, sol, plafond et colonnes ont la même valeur, rien ne guide l'œil. | [01](captures/avant/01-hall-entree.webp), [04](captures/avant/04-hall-angle.webp) |
| 2.2 | B | Salle d'exposition sans scénographie : un grand vide au centre, pas d'œuvre d'appel en entrant, un seul banc contre le mur. | [11](captures/avant/11-expo-entree.webp), [13](captures/avant/13-expo-angle.webp) |
| 2.3 | B | Les œuvres principales de la Salle Rouge n'ont pas d'éclairage propre (réglette, rampe) et rien ne les met à distance, à part l'œuvre du fond. | [07](captures/avant/07-rouge-smartline.webp), [08](captures/avant/08-rouge-biblio.webp) |
| 2.4 | B | Toilettes : carrelage au format et à l'aspect de parpaings, cabines en bloc noir sans détail. | [17](captures/avant/17-wc-vestibule.webp), [19](captures/avant/19-wc-dames.webp) |
| 2.5 | B | Parvis : arbres et buissons en polyèdres bruts, ciel gris uni, collines à facettes. Le contraste avec la façade travaillée est brutal. | [ui-03](captures/avant/ui-03-parvis.webp) |
| 2.6 | C | Boutique : une seule table et un comptoir dans 224 m², les murs restent nus. | [14](captures/avant/14-boutique-entree.webp), [16](captures/avant/16-boutique-angle.webp) |
| 2.7 | C | Les mots gravés au sol du Hall passent sous le pupitre et se lisent à l'envers selon l'arrivée. | [02](captures/avant/02-hall-retour.webp), [05](captures/avant/05-hall-ouest.webp) |

## 3. Matériaux et lumière

| N° | Gravité | Constat | Où |
| --- | --- | --- | --- |
| 3.1 | A | Pas d'éclairage indirect. Chaque salle devrait être éclairée par sa verrière, elle ne l'est que par des sources ponctuelles. | `world/lighting.js`, `world/daylight.js:369-374` |
| 3.2 | B | Le béton du sol d'exposition se lit comme du cuir noir : relief trop fort, trop sombre. | `core/textures.js:518`, [11](captures/avant/11-expo-entree.webp) |
| 3.3 | B | Reflets du sol faux : la carte d'environnement est capturée en un point et projetée à l'infini. Les verrières ne se reflètent pas à leur place. | `world/daylight.js:267-288` |
| 3.4 | C | 205 textures cuites pour une centaine de matériaux, dont beaucoup sont de simples aplats de couleur. | `assets/textures/baked/` |

## 4. HUD et interface

| N° | Gravité | Constat | Où |
| --- | --- | --- | --- |
| 4.1 | B | L'interface est un jeu de cartes blanches arrondies et de pilules : un tableau de bord posé sur un musée. Aucun lien avec les cartels, la signalétique bordeaux ou le billet d'entrée. | `assets/css/hud.css`, toutes les captures |
| 4.2 | B | La carte de bienvenue occupe un quart de l'écran en bas à droite et reste affichée pendant toute la promenade tant qu'on ne la ferme pas. | `ui/tour.js`, [01](captures/avant/01-hall-entree.webp), [mo-02](captures/avant/mo-02-hall.webp) |
| 4.3 | B | Plan et menu des salles : deux salles semblent actives en même temps, le focus et la salle courante ont le même style. | `hud.css` `.is-current`, [ui-07](captures/avant/ui-07-plan.webp), [ui-08](captures/avant/ui-08-salles.webp) |
| 4.4 | B | Sur téléphone, le nom de la salle passe sous la barre d'outils (« Grande Salle Ro… »). | [mo-03](captures/avant/mo-03-rouge.webp) |
| 4.5 | B | L'étiquette de survol se pose au milieu de l'œuvre visée. | `ui/halo.js:92-100`, [07](captures/avant/07-rouge-smartline.webp) |
| 4.6 | B | Cibles tactiles trop petites : boutons du plan 22 px, barre 40 px. Le focus clavier est souvent supprimé (`outline: none`) et remplacé par un simple fond rosé. | `hud.css:67, 79, 106, 160, 281` |
| 4.7 | C | Caractères typographiques employés comme icônes (✦, ✓, ×). | `hud.js:272`, `ui/badge.js:14`, `ui/tour.js:29`, `ui/inspect.js:72`, `world/visitors.js:333`, `world/content.js:61`, `main.js:729` |
| 4.8 | C | Le logo du bouton « Portfolio » est illisible à 28 px. | [01](captures/avant/01-hall-entree.webp) |
| 4.9 | C | Texte des grands panneaux peu lisible à distance normale : corps trop petit dans un cadre presque vide. | `world/content.js`, [01](captures/avant/01-hall-entree.webp), [05](captures/avant/05-hall-ouest.webp) |

## 5. Animations

| N° | Gravité | Constat | Où |
| --- | --- | --- | --- |
| 5.1 | B | Le passage par le plan ou le menu est un fondu crème plein écran puis une apparition : on perd le fil du bâtiment. | `main.js` (`teleportTo`), `hud.css` `.hud-fade` |
| 5.2 | C | Aucun retour visuel sur l'œuvre visée, seulement l'étiquette. | `ui/halo.js` |
| 5.3 | C | La lumière ne change pas quand on franchit un seuil, seules les sources sautent d'une salle à l'autre. | `world/lighting.js:236-272` |

## 6. Visiteurs

| N° | Gravité | Constat | Où |
| --- | --- | --- | --- |
| 6.1 | A | Les personnages sont des assemblages de blocs à facettes, tête énorme, sans raccord aux articulations. De près, ils ne tiennent pas face aux statues du musée. | `world/visitors.js:93`, `assets/models/visiteur-*.glb`, [ui-13](captures/avant/ui-13-visiteur.webp), [ui-14](captures/avant/ui-14-dialogue.webp) |
| 6.2 | B | Chaque membre est un objet animé à part : 14 à 20 appels de dessin par modèle. | `world/visitors.js:88-103` |
| 6.3 | C | Le visage n'a pas de regard : deux points noirs, pas de sourcils, pas de paupières. | [ui-14](captures/avant/ui-14-dialogue.webp) |

## 7. Performance

| N° | Gravité | Constat | Où |
| --- | --- | --- | --- |
| 7.1 | A | 78 Mo à télécharger avant d'entrer. | `assets/models/musee.glb`, `assets/audio/` |
| 7.2 | B | Jusqu'à 804 appels de dessin : le bâtiment entier et tout le jardin sont soumis au GPU quelle que soit la salle. | `world/museum.js` |
| 7.3 | B | Quinze lumières dynamiques calculées pour chaque pixel, alors que rien ne bouge à part le soleil. | `world/lighting.js` |
| 7.4 | B | 317 à 323 textures en mémoire graphique. | `core/textures.js` |
| 7.5 | C | 12,5 Mo de sons chargés dès l'ouverture. | `core/sound.js` |

## Ce qui marche et doit rester

- Le cycle solaire réel, les ombres du soleil par les vraies ouvertures, l'heure forcée dans l'adresse.
- La visite guidée en 7 arrêts, le plan, le menu des salles, les raccourcis, le tactile.
- L'examen des œuvres, la galerie de dessins, le livre d'or relié, le billet composté, les commentaires portés par des visiteurs, la visite en direct, les moutons dorés, l'anglais, la version texte.
- Le nuancier : crème, bordeaux `#6B1E2E`, or `#C9A24B`, bois, encre `#2B1B17`. Playfair Display pour les titres.
- Le billet et le livre d'or sont les deux éléments d'interface les plus réussis. La refonte du HUD part de là.
