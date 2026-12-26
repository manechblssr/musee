# Rapport : musée, version 2

Ce document répond à l'[audit de départ](audit-musee-avant.md), point par point. Les captures « avant » et « après » sont prises aux mêmes endroits, sous le même angle et à la même heure (`?heure=12:30`).

En résumé :

- La lumière qui rebondit d'un mur à l'autre est maintenant calculée dans Blender puis livrée avec le site. Les deux salles presque noires se lisent d'un bout à l'autre.
- Chaque salle a reçu un aménagement : rampes de tableau et cordons, vitrines consacrées aux deux projets, table d'atelier et chevalet, mobilier de boutique, vraie faïence et vrais miroirs, plantes et jardin redessinés.
- L'interface part du billet d'entrée que l'on remplit à l'accueil : talon poinçonné à chaque salle visitée, plaque de service émaillée, cartels crème.
- Le musée pèse deux fois moins lourd à l'arrivée, la carte graphique reçoit quatre fois moins d'appels de dessin et l'image va plus de deux fois plus vite.
- Dix-huit visiteurs et Manech remplacent les cinq personnages d'origine. Ils suivent la direction artistique fournie ensuite, décrite dans [personnages.md](personnages.md).
- Six d'entre eux se promènent dans les salles même quand personne n'a laissé de commentaire.
- Le nuancier, les cinq salles, les œuvres et toutes les fonctions d'origine sont conservés.

## Avant et après

| Avant | Après |
| --- | --- |
| **Hall, entrée** ![Hall avant](captures/avant/01-hall-entree.webp) | ![Hall après](captures/apres/01-hall-entree.webp) |
| **Hall, angle** ![Angle du Hall avant](captures/avant/04-hall-angle.webp) | ![Angle du Hall après](captures/apres/04-hall-angle.webp) |
| **Grande Salle Rouge** ![Salle Rouge avant](captures/avant/06-rouge-entree.webp) | ![Salle Rouge après](captures/apres/06-rouge-entree.webp) |
| **SmartLine** ![SmartLine avant](captures/avant/07-rouge-smartline.webp) | ![SmartLine après](captures/apres/07-rouge-smartline.webp) |
| **Biblio B1** ![Biblio B1 avant](captures/avant/08-rouge-biblio.webp) | ![Biblio B1 après](captures/apres/08-rouge-biblio.webp) |
| **Salle d'exposition** ![Exposition avant](captures/avant/11-expo-entree.webp) | ![Exposition après](captures/apres/11-expo-entree.webp) |
| **Boutique** ![Boutique avant](captures/avant/16-boutique-angle.webp) | ![Boutique après](captures/apres/16-boutique-angle.webp) |
| **Toilettes** ![Toilettes avant](captures/avant/17-wc-vestibule.webp) | ![Toilettes après](captures/apres/17-wc-vestibule.webp) |
| **Parvis, à l'arrivée** ![Parvis avant](captures/avant/ui-03-parvis.webp) | ![Parvis après](captures/apres/ui-03-parvis.webp) |
| **Examen d'une œuvre** ![Examen avant](captures/avant/ui-06-examen-livre.webp) | ![Examen après](captures/apres/ui-06-examen-livre.webp) |
| **Visiteurs** ![Visiteurs avant](captures/avant/ui-13-visiteur.webp) | ![Visiteurs après](captures/apres/ui-13-visiteur.webp) |
| **Dialogue** ![Dialogue avant](captures/avant/ui-14-dialogue.webp) | ![Dialogue après](captures/apres/ui-14-dialogue.webp) |
| **Plan** ![Plan avant](captures/avant/ui-07-plan.webp) | ![Plan après](captures/apres/ui-07-plan.webp) |

Les 19 points de vue, l'interface et le téléphone sont dans [`captures/avant/`](captures/avant/) et [`captures/apres/`](captures/apres/).

## Direction artistique

Le musée reste un palais néoclassique crème, bordeaux et or. Voici les règles que suivent toutes les salles ; les références consultées sont dans [skills-et-outils.md](skills-et-outils.md).

| Sujet | Règle |
| --- | --- |
| Lumière | Le jour tombe des verrières et prend la teinte de l'heure réelle. Toutes les lampes ont le même blanc chaud, environ 3 000 K. Les projecteurs visent les œuvres à 30° environ. |
| Contraste | Hall, Boutique et Toilettes clairs, Salle Rouge dense, Exposition sombre pour que les dessins ressortent. L'image s'adapte au passage d'un seuil, comme l'œil. |
| Matières | Vingt, calculées dans les teintes du nuancier : marbre et enduit dans le Hall, damas et point de Hongrie dans la Salle Rouge, bois brun et béton dans l'Exposition, faïence dans les Toilettes. Le doré va aux cadres, aux filets, aux luminaires et aux potelets. |
| Échelle | Le regard est à 1,65 m. Cartels entre 1,26 et 1,58 m, cordons à 1 m, bancs vers 50 cm, vitrines de 0,88 à 1,20 m, plafonds de 3,60 m (Toilettes) à 8 m (Salle Rouge). |
| Typographie | Playfair Display pour les titres et les numéros de salle, Inter pour les textes. |
| Interface | Trois objets : le billet que l'on garde en main, la plaque émaillée vissée au mur, le cartel crème que l'on lit. |
| Point focal en entrant | Hall : la baie de la Salle Rouge entre ses rideaux. Salle Rouge : la statue devant « Où est mon livre ? ». Exposition : la table d'atelier. Boutique : le comptoir. Toilettes : l'affiche du *Narcisse*. |

## Point par point

### 1. Bugs d'affichage

| N° | État | Ce qui a été fait |
| --- | --- | --- |
| 1.1 Salles presque noires | Corrigé | Lumière indirecte cuite dans Cycles, en deux couches (jour et lampes) que le site mélange selon l'heure. Part de l'image presque noire à 12 h 30, interface masquée : 39 % puis 1 % à l'entrée de la Salle Rouge, 58 % puis 20 % à celle de l'Exposition, dont les murs restent sombres pour les dessins. |
| 1.2 Œuvres dans l'ombre | Corrigé | Rampe de laiton au-dessus de chacune des trois œuvres de la Salle Rouge, éclairage compris dans la cuisson. |
| 1.3 Rayons aux arêtes franches | Corrigé | Les prismes ont disparu. Chaque ouverture ensoleillée laisse descendre des nappes très transparentes aux bords fondus, à peine visibles à midi, plus présentes au soleil rasant. |
| 1.4 Poussière en gros ronds | Corrigé | Grains fins, allumés seulement quand ils se trouvent dans un rayon tombé d'une verrière. |
| 1.5 Étiquettes sur l'œuvre | Corrigé | La caméra réserve deux colonnes de part et d'autre de l'œuvre, ou un bandeau dessous sur téléphone. L'œuvre se recadre si l'on tourne l'appareil. |
| 1.6 Livre d'or trop haut | Corrigé | Il tient dans l'écran et ne masque plus la barre d'outils. |
| 1.7 Contexte WebGL perdu | Corrigé | Un feuillet explique l'interruption et reprend la visite au même endroit. |
| 1.8 Fronton illisible | Corrigé | Capitales gravées dans la frise et rehaussées de bordeaux, sans fond rapporté. |

### 2. Design 3D et architecture

| N° | État | Ce qui a été fait |
| --- | --- | --- |
| 2.1 Hall uniforme | Corrigé | Frise bordeaux et or sous la corniche, tapis d'axe vers la Salle Rouge, portières de velours, occlusion et rebonds qui détachent colonnes, caissons et sol. |
| 2.2 Exposition vide | Corrigé | Table-vitrine d'atelier au centre (carnet, crayons, godets, pinceaux), chevalet et tabouret dans l'angle. Les feuilles posées sont de vrais dessins de la galerie. |
| 2.3 Œuvres sans éclairage ni distance | Corrigé | Rampes de tableau (1.2) et cordons devant SmartLine et Biblio B1. Les deux vitrines de table, jusque-là fermées par un couvercle opaque, montrent maintenant de quoi parle chaque projet : deux tronçons de route à voie réversible et le boîtier de commande pour SmartLine, un livre fermé, un cahier ouvert et des copies pour Biblio B1. Chacune a sa notice, que l'on peut lire. |
| 2.4 Toilettes en parpaings | Corrigé | Panneaux lisses et matière de faïence à l'échelle d'un vrai carreau, 25 000 triangles de moins. Les glaces renvoient la pièce, et le visiteur s'y voit avec le personnage de son billet. Face à la porte, une affiche de la galerie sous sa rampe de laiton, l'étude du *Narcisse* du Caravage ; dessous, une plaque émaillée indique le côté des dames et celui des messieurs. |
| 2.5 Parvis brut | Amélioré | Arbres, haies et massifs redessinés en volumes pleins et lisses, essences vertes et dorées, ciel à nuages, collines raccordées à la pelouse. Les silhouettes restent simples de près. |
| 2.6 Boutique nue | Corrigé | Guéridon de souvenirs, bac à affiches garni de vraies œuvres de la galerie, meuble bas et tapis. |
| 2.7 Mots gravés au sol | Corrigé | Remplacés par deux plaques de marbre bordées de laiton, lisibles depuis l'entrée. Elles restent orientées pour qui arrive du parvis. |

### 3. Matériaux et lumière

| N° | État | Ce qui a été fait |
| --- | --- | --- |
| 3.1 Pas d'éclairage indirect | Corrigé | Voir 1.1. Seul le soleil est encore calculé en direct, avec ses ombres. |
| 3.2 Béton façon cuir | Corrigé | Matière refaite : relief faible, teinte plus claire. |
| 3.3 Reflets projetés à l'infini | Corrigé | Une carte de reflets par salle, rattachée aux murs de cette salle : la verrière se reflète sous la verrière. |
| 3.4 205 textures cuites | Corrigé | 20 matières répétées, plus une teinte par sommet. 205 images et 10,6 Mo sont devenues 40 images et 1,7 Mo. |

### 4. HUD et interface

| N° | État | Ce qui a été fait |
| --- | --- | --- |
| 4.1 Tableau de bord sans rapport | Corrigé | Billet, plaque émaillée, cartels et équerres de laiton. Les teintes sont celles de `tokens.css` et quelques nuances intermédiaires. |
| 4.2 Carte de bienvenue envahissante | Corrigé | Elle se range d'elle-même après trois secondes de marche et reste accessible par la visite guidée. |
| 4.3 Deux salles actives | Corrigé | La salle courante porte un numéro plein et la mention « vous êtes ici ». Le survol change le fond, le focus trace un contour. |
| 4.4 Nom de salle coupé | Corrigé | Le billet se resserre jusqu'à 320 px de large. |
| 4.5 Étiquette sur l'œuvre visée | Corrigé | Quatre équerres de laiton encadrent l'œuvre et le cartel se pose dessous. |
| 4.6 Cibles et focus | Corrigé | Toutes les cibles tactiles font au moins 44 px, mesurées sur un téléphone émulé de 390 × 844 dans le HUD, le plan, l'examen, le billet et le livre d'or. Focus visible partout, en double trait sur la scène et en trait bordeaux sur le papier. La touche Tab reste dans la fenêtre ouverte. Textes à 4,5 pour 1 de contraste au moins sur leur fond, et tailles qui suivent celle réglée dans le navigateur. |
| 4.7 Caractères employés comme icônes | Corrigé | Icônes SVG, ou mot écrit quand il suffit (« créateur »). |
| 4.8 Logo illisible | Corrigé | Remplacé par une flèche de retour sur la souche du billet. |
| 4.9 Grands panneaux peu lisibles | Corrigé | Corps agrandi et marges resserrées. Au téléphone, une feuille de salle reprend leur texte en grands caractères. |

### 5. Animations

| N° | État | Ce qui a été fait |
| --- | --- | --- |
| 5.1 Fondu plein écran | Corrigé | Deux vantaux bordeaux se referment puis s'ouvrent sur le seuil, et l'on fait les derniers pas dans la salle. |
| 5.2 Aucun retour sur l'œuvre visée | Corrigé | L'œuvre s'éclaire doucement, reçoit ses équerres, et l'étiquette nomme ce que l'on vise. |
| 5.3 Lumière sans transition | Corrigé | L'exposition et la balance des blancs s'adaptent en passant un seuil, comme l'œil. La Salle Rouge garde sa dominante. |

S'y ajoutent les rideaux du passage, qui bougent quand on les frôle, et des mouvements de caméra dont la durée suit la distance. Avec « réduire les animations », ces effets sont coupés.

### 6. Visiteurs

| N° | État | Raison |
| --- | --- | --- |
| 6.1 Personnages en blocs | Corrigé | Dix-huit visiteurs et Manech, modelés d'après la direction artistique fournie : formes rondes, vêtements à plis, cheveux sculptés, accessoires de chaque rôle. |
| 6.2 Un appel de dessin par membre | Corrigé | Un squelette commun, plié par la carte graphique. Six visiteurs ajoutent 12 appels, contre 89. |
| 6.3 Visage sans regard | Corrigé | Yeux, paupières, sourcils et mâchoire articulés : chacun regarde l'œuvre, puis la personne qui l'aborde, cligne des yeux et bouge la bouche en parlant. Les dix-neuf visages ont ensuite été repris pour que chacun ait [ses propres yeux](#visages). |

Le détail (rôles, choix, fabrication) est dans [personnages.md](personnages.md).

Un visiteur n'entrait qu'avec un commentaire : sans commentaire, les cinq salles étaient vides. Six [figurants](personnages.md#les-figurants) s'y promènent maintenant. Ils vont d'une œuvre à l'autre, s'écartent quand on passe et disent une réplique quand on les aborde. Leur bulle précise qu'ils sont des personnages du musée et propose de commenter l'œuvre, de lire le panneau ou de suivre la visite guidée. Ils laissent la place aux visiteurs qu'amène un commentaire.

### 7. Performance

| N° | État | Ce qui a été fait |
| --- | --- | --- |
| 7.1 Poids au chargement | Corrigé | 36,9 Mo reçus au moment où les portes s'ouvrent, contre 78,4, et 220 requêtes contre 409. |
| 7.2 Appels de dessin | Corrigé | Bâtiment découpé par salle ; une salle n'est dessinée que si l'une de ses ouvertures est à l'écran. Sur onze points de vue, de 25 à 169 appels contre 102 à 804. |
| 7.3 Quinze lumières par pixel | Corrigé | Une seule, le soleil. |
| 7.4 Textures en mémoire | Corrigé | 565 Mo de textures sur la carte graphique au lieu de 804, 226 Mo au téléphone. Les toiles peintes rendent leur mémoire une fois envoyées : 15 Mo au lieu de 179. |
| 7.5 Sons chargés d'avance | Corrigé | Chaque piste n'est demandée que lorsqu'elle devient audible. Rien n'est téléchargé tant que le son est coupé. |

### Trouvé en cours de route, hors audit

Ces défauts sont apparus en refaisant la visite, une fois les salles éclairées, ou au balayage systématique des endroits où l'on peut se tenir. Ils sont corrigés.

**Dans le décor**

- Les pilastres de l'aile est traversaient ses trois fenêtres. Chacun est rangé sous l'appui de sa baie, dans son axe.
- Les flancs extérieurs du pavillon n'avaient pas de face, et la pancarte du comptoir n'avait pas de dos.
- Les plantes n'étaient visibles que d'un côté, leurs feuilles étant de simples surfaces. Monsteras, pothos, fougères et oliviers ont maintenant deux faces, des nervures et des pousses claires.
- Treize triangles manquaient au parquet en chevron de la Salle Rouge, aux deux bouts.
- Des abat-jour et des suspensions disparaissaient vus de l'intérieur.
- Les livres du Hall étaient des blocs sans dos ni tranche.
- Trois écriteaux vides flanquaient les passages du Hall, dont un à cheval sur le cadre du panneau de présentation. Ils sont retirés, les enseignes nomment déjà les salles.
- La table d'orientation, au milieu du Hall, était peinte en 503 × 333 pixels (302 × 200 au téléphone), blanchie par sa lumière, et le bas du plan passait derrière la tringle. Elle est maintenant peinte en 1273 × 843, à la bonne exposition, et la salle survolée s'allume sur le plan comme dans la liste.
- Marcher dans le Hall renvoyait cette toile à la carte graphique jusqu'à cinq fois par seconde. Le visiteur est devenu une vignette qui glisse sur le plan, plus rien n'est repeint.
- L'ombre de contact des visiteurs éclaircissait le sol au lieu de l'assombrir.
- Deux fenêtres hautes de la Boutique manquaient au plan du musée : le soleil n'y entrait pas.
- Les flèches de laiton au sol se perdaient sur le parquet clair. Un joint sombre les cerne.

**Au téléphone**

- Sans ombres, le soleil traversait le toit et les murs. Il s'arrête maintenant au seuil, et la façade reçoit de vraies ombres pendant l'arrivée.
- Le nom « MANECH BLOSSIER » sortait du cadre pendant l'arrivée sur un écran étroit.
- Le bouton d'entrée pouvait se trouver hors de l'écran. Il reste sous le pouce, et le billet se range en deux colonnes quand l'appareil est couché.
- Les dalles du Hall montraient des touches de clavier, et plusieurs consignes parlaient de souris. Au doigt, elles décrivent les gestes.
- Une colonne coupait les quatre panneaux du Hall pendant leur lecture, et leur texte était minuscule. La caméra reste devant la colonne, et la [feuille de salle](captures/apres/mo-06-lecture.webp) se pose sous le panneau, ou à sa droite quand l'appareil est couché.

**Dans les commandes**

- Choisir une salle pendant que la caméra revenait d'une œuvre bloquait les commandes jusqu'au rechargement de la page. C'était déjà le cas avant la refonte.
- Un visiteur arrêté en travers du chemin bloquait la marche assistée. Il s'écarte ; s'il n'a pas la place, on passe quand même.
- Fermer une fenêtre au clavier ramenait en haut de la page. Le focus revient au bouton qui l'a ouverte.
- Les touches 1 à 5 étaient ignorées pendant que le plan finissait de se fermer, et une fenêtre rouverte aussitôt disparaissait.
- Le cartel de l'objet visé passait sous la carte de la visite guidée. Il se pose au-dessus.
- Une notice, une affiche ou le carnet d'atelier se lisent de face, sans rien par-dessus. « Coordonnées et réseaux » se lit avec ses cinq cartes.
- Les flèches du clavier ne faisaient pas défiler un texte long : elles restaient réservées à la marche.
- L'interface agrandie à 200 % se chevauchait, et un lien caché dépassait en haut de l'écran. Ses seuils suivent la taille de texte du navigateur, et la caméra recadre l'œuvre en conséquence.
- Plus aucun texte sous 12 px, et l'encre des panneaux peints est assez foncée pour se lire.

**En cas de panne**

- Si les scripts ne démarrent pas, la page le dit et propose de réessayer. Un téléchargement interrompu est repris une fois.
- Une erreur imprévue figeait l'image sans un mot. Une image ratée ne compte plus ; si la panne dure, un feuillet propose de reprendre la visite.
- Si la version détaillée d'un personnage ne se charge pas, sa version lointaine la remplace. Si aucun personnage n'arrive, le musée s'ouvre sans visiteurs et les commentaires se lisent sur chaque œuvre.

## Mesures

Tout a été mesuré sur le même ordinateur portable (Intel Arc 140V, Windows 11, Chrome), en alternant l'ancienne et la nouvelle version : trois passages de chaque, valeurs médianes. Site servi en local.

### Ordinateur

Fenêtre de 1440 × 810 à la densité 1,75, fréquence d'images débridée pour voir la marge.

| Point de vue | Images/s avant | après | Appels de dessin avant | après | Triangles avant | après |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hall, entrée | 59 | **143** | 338 | **119** | 711 k | 886 k |
| Hall, demi-tour | 55 | **147** | 549 | **141** | 695 k | 852 k |
| Salle Rouge, entrée | 66 | **175** | 184 | **37** | 578 k | 390 k |
| Salle Rouge, fond | 81 | **207** | 102 | **25** | 503 k | 373 k |
| Salle Rouge, demi-tour | 61 | **144** | 804 | **158** | 888 k | 981 k |
| Exposition, entrée | 75 | **203** | 182 | **31** | 478 k | 145 k |
| Exposition, angle | 65 | **144** | 464 | **138** | 876 k | 596 k |
| Boutique, entrée | 63 | **114** | 205 | **88** | 552 k | 621 k |
| Boutique, angle | 54 | **118** | 649 | **169** | 746 k | 934 k |
| Toilettes, côté Dames | 56 | **182** | 572 | **55** | 888 k | 209 k |
| Toilettes, face à la glace | 60 | **114** | 154 | **96** | 526 k | 231 k |

Les portes s'ouvrent en 5,6 s contre 10,2, après 36,9 Mo reçus contre 78,4 et 220 requêtes contre 409.

La même mesure, refaite le soir sur une machine plus occupée, donne de 92 à 166 images par seconde contre 33 à 62. L'écart entre les deux versions ne change pas.

Plusieurs vues comptent plus de triangles qu'avant, à cause des plantes, du jardin et du mobilier ajouté. Le gain vient des salles cachées, que l'on ne dessine plus, et des quinze lumières calculées en chaque point, remplacées par la lumière cuite.

En usage normal, avec la synchronisation de l'écran à 120 Hz et une promenade dans les cinq salles : de 92 à 120 images par seconde selon la salle, contre 52 à 77. Aucune image n'a duré plus de 33 ms ; l'ancienne version en comptait une soixantaine sur 2 400. En passant d'une salle à l'autre avec les touches 1 à 5, l'image la plus longue dure 25 ms, contre 100.

### Téléphone émulé

390 × 844 à la densité 1,5, sur le même GPU. Ces chiffres comparent les deux versions entre elles ; ils ne disent pas ce que ferait un vrai téléphone.

| Point de vue | Images/s avant | après | Appels de dessin avant | après | Triangles avant | après |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hall, entrée | 150 | **442** | 173 | **68** | 649 k | 660 k |
| Hall, demi-tour | 147 | **488** | 278 | **85** | 512 k | 546 k |
| Salle Rouge, entrée | 161 | **609** | 120 | **33** | 566 k | 390 k |
| Salle Rouge, fond | 172 | **640** | 64 | **21** | 426 k | 302 k |
| Salle Rouge, demi-tour | 118 | **396** | 493 | **151** | 805 k | 978 k |
| Exposition, entrée | 169 | **648** | 98 | **31** | 462 k | 144 k |
| Exposition, angle | 159 | **602** | 220 | **50** | 634 k | 349 k |
| Boutique, entrée | 165 | **528** | 99 | **63** | 493 k | 468 k |
| Boutique, angle | 145 | **416** | 329 | **102** | 619 k | 750 k |
| Toilettes, côté Dames | 140 | **616** | 257 | **47** | 687 k | 201 k |
| Toilettes, face à la glace | 153 | **661** | 86 | **23** | 480 k | 198 k |

Les portes s'ouvrent en 4,2 s contre 6,9. Au bout de la tournée, le téléphone a reçu 39,3 Mo contre 62,6.

### Coût de chaque effet

Même point de vue, effet allumé puis éteint, trois fois de suite. La cible de 60 images par seconde laisse 16,7 ms par image.

| Effet | Coût par image | Quand la carte graphique peine, ou au téléphone |
| --- | ---: | --- |
| Rayons du soleil | 0,04 ms | Gardés |
| Poussière et faisceaux des projecteurs | 0,10 ms | Trois fois moins de grains au téléphone |
| Ombres du soleil | 1,5 ms | Au téléphone, seulement sur le parvis |
| Glaces des toilettes | 1,7 ms, dans cette salle seulement | Reflet capturé de la salle |
| Lumière cuite, reflets par salle | Compris dans le rendu de base | Éclairage standard de three.js si le shader est refusé |
| Résolution | | Descend par paliers jusqu'à 0,7 quand l'image passe sous 52 par seconde |

### Mémoire

Mémoire privée de Chrome, tous processus confondus, relevée une fois par version. Une page WebGL vide en prend déjà 0,3 Go.

| | Ordinateur avant | après | Téléphone émulé avant | après |
| --- | ---: | ---: | ---: | ---: |
| Pic au chargement | 2,30 Go | 2,39 Go | 1,46 Go | 1,62 Go |
| À l'ouverture des portes | 2,28 Go | 2,07 Go | 1,45 Go | 1,48 Go |
| Pic pendant la visite | 2,96 Go | 2,39 Go | 2,08 Go | 1,82 Go |

Le chargement demande un peu plus qu'avant, la visite nettement moins.

### Personnages

Salle Rouge à 1440 × 810, densité 2, fréquence débridée. « Avant » : la même refonte avec les anciens personnages. Moyenne de deux passages par version, en alternance.

| Visiteurs | Point de vue | Images/s avant | après | Appels de dessin avant | après | Triangles avant | après |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | Entrée | 174 | 184 | 37 | 37 | 390 003 | 390 003 |
| 0 | Fond de la salle | 144 | 142 | 158 | 158 | 979 984 | 979 984 |
| 0 | Près des œuvres | 244 | 244 | 21 | 21 | 226 049 | 226 049 |
| 6 | Entrée | 149 | 152 | 126 | 49 | 399 919 | 551 987 |
| 6 | Fond de la salle | 130 | 135 | 247 | 165 | 989 900 | 1 008 575 |
| 6 | Près des œuvres | 201 | 219 | 110 | 27 | 235 965 | 285 215 |
| 18 | Entrée | 141 | 128 | 126 | 58 | 419 815 | 841 648 |
| 18 | Fond de la salle | 130 | 138 | 247 | 172 | 1 009 796 | 1 067 326 |
| 18 | Près des œuvres | 183 | 186 | 110 | 34 | 255 861 | 477 514 |
| 36 | Entrée | 135 | 123 | 126 | 69 | 449 691 | 918 658 |
| 36 | Fond de la salle | 128 | 138 | 247 | 174 | 1 039 672 | 1 154 590 |
| 36 | Près des œuvres | 142 | 146 | 110 | 38 | 285 737 | 630 880 |

À dix-huit, les personnages comptent quinze fois plus de triangles qu'avant et quatre fois moins d'appels de dessin, pour une fluidité équivalente. Trente-six visiteurs groupés à l'entrée sont le cas le plus lourd : 123 images par seconde, le double de la cible.

À l'arrivée, avec la file au complet (84 personnes) et à la cadence de l'écran : 107 images par seconde contre 106, avec une ou deux images longues au premier instant.

Au format téléphone, six visiteurs ajoutent 7 appels de dessin à la Salle Rouge, contre 89, et la cadence débridée reste au-dessus de celle d'avant dans les trois vues (374 à 817 images par seconde contre 277 à 540).

Le musée télécharge 0,4 Mo de plus avant l'ouverture des portes, puis 350 à 550 Ko par personnage approché, 240 à 380 au téléphone.

### Visages

La première version donnait le même œil à tout le monde : une bille dans un trou rond, un couvercle rose, un point blanc peint. Les dix-neuf têtes ont été remodelées. Les corps, les tenues et les coiffures n'ont pas bougé. Les choix sont expliqués dans [personnages.md](personnages.md#les-visages).

![Six visages, en haut la première version, en bas la nouvelle](captures/personnages/visages-avant-apres.jpg)

Salle Rouge avec dix-huit visiteurs, version en ligne contre version retravaillée, en alternance : moyenne de quatre mesures, même fenêtre et mêmes réglages que ci-dessus.

| Point de vue | Images/s en ligne | visages repris | Appels de dessin |
| --- | ---: | ---: | --- |
| Entrée | 124 | 120 | 58 et 58 |
| Fond de la salle | 134 | 130 | 175 et 175 |
| Près des œuvres | 213 | 199 | 33 et 32 |

L'écart va de 3 à 7 %. Au fond de la salle, il se répète à chaque mesure ; aux deux autres endroits, une même version varie davantage d'un passage à l'autre. Au format téléphone avec six visiteurs, aucune des deux ne descend sous 330 images par seconde.

| | Première version | Visages repris |
| --- | ---: | ---: |
| Triangles d'une tête, en moyenne | 9 400 | 11 400 |
| Triangles d'une personne, de près | 20 000 à 33 000 | 22 000 à 35 000 |
| Poids d'une personne, ordinateur | 339 à 537 Ko | 352 à 550 Ko |
| Poids d'une personne, téléphone | 224 à 366 Ko | 238 à 381 Ko |
| Fichier commun des silhouettes lointaines | 467 Ko | 470 Ko |

Chaque visage a été regardé dans la Salle Rouge à midi, les yeux ouverts puis fermés. Quatre l'ont été aussi le soir et au format téléphone, dix en version lointaine. Ces passages ont fait corriger une paupière que la pupille de Tom traversait en clignant, et des facettes au front de Gérard et de Moussa, dues à une carte de relief mal lue.

### Yeux et matières

Manech trouvait que les yeux faisaient peur et que les textures faisaient lisse. Les quinze défauts relevés sont dans [personnages-15-axes.md](personnages-15-axes.md), les choix dans [personnages.md](personnages.md#les-visages).

![Six visages, en haut la version précédente, en bas la nouvelle](captures/personnages/visages-ovales.jpg)
![Six tenues, en haut la version précédente, en bas la nouvelle](captures/personnages/matieres.jpg)

Version précédente contre nouvelle version, en alternance, à 14 h, fréquence débridée, Intel Arc 140V. Fenêtre de 1440 × 900, densité 1 ; au format téléphone, 412 × 860, densité 2. Trois passages de trois mesures pour dix-huit visiteurs, deux au téléphone, un seul pour six visiteurs : ce dernier chiffre est donc indicatif.

| Salle Rouge, face aux visiteurs | Images/s avant | après | Triangles avant | après |
| --- | ---: | ---: | ---: | ---: |
| 18 visiteurs, ordinateur | 185 à 224 | 154 à 170 | 865 000 | 1 145 000 à 1 150 000 |
| 6 visiteurs, ordinateur | 273 à 283 | 216 à 235 | 622 000 | 677 000 |
| 6 visiteurs, téléphone simulé | 465 à 581 | 494 à 561 | 514 000 | 580 000 |

Le coût est réel sur ordinateur, autour de 23 % au milieu de dix-huit visiteurs. Il reste plus du double de la cadence visée. Lire les étoffes de moins loin n'a rien rendu de mesurable : ce sont les personnes toutes proches qui coûtent, là où l'étoffe se voit. Aucun vrai téléphone n'a été essayé.

| | Visages repris | Yeux et matières |
| --- | ---: | ---: |
| Triangles d'une tête, en moyenne | 11 400 | 18 600 |
| Triangles d'un corps, en moyenne | 17 200 | 27 000 |
| Poids d'une personne, ordinateur | 343 à 537 Ko | 542 à 804 Ko |
| Poids d'une personne, téléphone | 233 à 372 Ko | 349 à 516 Ko |
| Fichier commun des silhouettes lointaines | 462 Ko | 497 Ko |

Les étoffes elles-mêmes ne se téléchargent pas : le site les tisse au chargement, en 0,2 s sur ordinateur et 0,1 s au format téléphone.

Les dix-neuf visages ont été regardés de face, ouverts, fermés et en version lointaine. Ces passages ont fait corriger une pupille qui devenait floue de loin, les boucles de Manech qui s'effondraient en facettes et une tache près de la bouche de Mei. Ils ont aussi révélé un défaut plus ancien : quand la carte graphique refuse l'éclairage du musée, les visiteurs de la Salle Rouge et de l'Exposition restaient invisibles. C'est corrigé dans `main.js`.

### Figurants

Musée sans commentaire, version en ligne contre version avec figurants, en alternance : trois passages, médianes. Fenêtre de 1440 × 810, densité 2, fréquence débridée, ordinateur sur batterie.

| Point de vue | Images/s sans | avec | Appels de dessin sans | avec | Triangles sans | avec |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hall, entrée | 127 | 112 | 119 | 123 | 884 k | 900 k |
| Hall, face à la Salle Rouge | 124 | 140 | 58 | 64 | 653 k | 687 k |
| Salle Rouge, entrée | 133 | 134 | 37 | 41 | 390 k | 422 k |
| Salle Rouge, fond | 112 | 104 | 158 | 161 | 980 k | 989 k |
| Exposition, entrée | 207 | 190 | 31 | 36 | 144 k | 189 k |
| Boutique, entrée | 116 | 132 | 90 | 92 | 622 k | 626 k |
| Salle Rouge, les six devant soi | 172 | 144 | 37 | 51 | 390 k | 541 k |

D'un passage à l'autre, une même vue varie davantage que d'une version à l'autre : sur batterie, l'ordinateur change de vitesse. Aucun passage n'est descendu sous 94 images par seconde. Au format téléphone, les six ensemble ajoutent 12 appels de dessin et la cadence débridée reste au-dessus de 280 images par seconde.

Décider où ils vont et les faire marcher prend 0,2 à 0,4 ms par image. Leurs versions détaillées se téléchargent une fois les portes prêtes : 1,4 Mo pendant que l'on remplit le billet, 2,5 Mo en tout après un tour des salles, 0,9 Mo au téléphone. À 10 Mbit/s, les portes s'ouvrent en 28,4 s contre 27,9.

La promenade a aussi été simulée en accéléré, sans personne dans les salles. En quatre heures, aucune salle ne s'est vidée, personne n'est entré dans un mur ni dans les toilettes, et deux figurants ne se sont jamais trouvés à moins de 50 cm l'un de l'autre. Avec un commentaire publié, une simulation sur trois a montré l'Exposition vide à un moment ; la cause n'est pas établie.

## Cas limites essayés

| Situation | Ce qui se passe |
| --- | --- |
| WebGL désactivé | La version texte s'affiche avec une explication et un bouton « Réessayer la visite en 3D ». |
| Carte graphique qui abandonne en cours de visite | Un feuillet l'explique, un bouton reprend la visite au même endroit. |
| Erreur imprévue pendant la visite | Cinq images ratées passent inaperçues. Si la panne dure environ une seconde, le même feuillet s'affiche. |
| Bâtiment introuvable | Version texte et message. Jamais d'écran noir. |
| Statue, texture ou atlas de lumière introuvable | Le musée s'ouvre quand même, une teinte unie remplace l'image manquante. |
| Personnages introuvables | Le musée s'ouvre sans visiteurs et le dit. Les commentaires se lisent sur chaque œuvre. |
| Un seul personnage introuvable | Sa version lointaine le remplace. |
| Aucun commentaire publié | Six figurants occupent les salles. Un premier commentaire fait entrer son auteur et l'un d'eux s'en va ; s'il est retiré, un figurant revient. |
| Shader refusé (visible avec `?simple`) | La visite continue avec un éclairage simplifié et un message. Les salles gardent leurs couleurs, les visiteurs leurs gestes. |
| Connexion lente (10 Mbit/s, 150 ms) | La façade se trace au rythme réel du téléchargement. Le musée s'ouvre en 28 s environ. |
| Clavier seul | Billet, marche, regard, examen, plan et livre d'or se font sans souris. |
| Doigt seul | Marche au pouce gauche, regard au pouce droit, toucher pour examiner. |
| Fenêtre redimensionnée (1920 × 1080, 1024 × 768, 700 × 900, 2560 × 1080) | L'image et l'interface se recalent, rien ne se chevauche. |
| Téléphone tourné pendant un examen | L'œuvre se recadre pour sa nouvelle place. |
| « Réduire les animations » | Arrivée sans balancement, pas de vantaux animés, rideaux immobiles, figurants à leur place. |

## Ce qui a été gardé

- Les cinq salles, leur plan, leurs dimensions, leurs passages et leurs œuvres.
- Le nuancier : crème, bordeaux `#6B1E2E`, or `#C9A24B`, bois, encre `#2B1B17`, et Playfair Display pour les titres.
- Le cycle solaire réel, l'heure forcée dans l'adresse, l'aperçu des quatre moments du jour.
- La visite guidée, le plan, la table d'orientation, le menu des salles, les raccourcis clavier, le tactile.
- L'examen des œuvres, la galerie tirée au sort, le billet composté, le livre d'or, les commentaires portés par des visiteurs, la visite en direct, les moutons dorés, le son, l'anglais, la version texte.
- Le rôle des visiteurs : un commentaire, une personne qui flâne devant l'œuvre, s'arrête, répond quand on l'aborde. Manech garde son costume bleu ardoise, sa chemise jaune, sa cravate fine et ses cheveux en bataille.

## Limites connues

- **Personnages.** Ils ne projettent qu'une ombre de contact ronde, et leurs vêtements suivent le squelette sans simulation de tissu. Au-delà de dix mètres, une version allégée les remplace.
- **Téléphones.** Les mesures mobiles viennent d'un téléphone émulé sur ce PC. Aucun appareil réel n'a été essayé.
- **Navigateurs.** Tout a été vérifié dans Chrome, et six points de vue dans Edge, sous Windows. Firefox et Safari n'ont pas été essayés.
- **Lumière cuite.** Les rebonds et les ombres des lampes sont fixes.
- **Reflets.** Seules les glaces des toilettes calculent un vrai reflet, et seulement sur ordinateur. Les sols et les marbres utilisent une image de la salle prise en un point : juste de loin, approximative tout près d'un mur.
- **Serveur local en Rust.** `musee-server` refuse les commentaires envoyés depuis un autre port que le sien. Pour essayer les commentaires en local, `node server/dev.mjs` exécute le même code que le serveur en ligne.
- **Jardin.** Il a été repris pour être vu depuis le parvis et par les fenêtres. De près, haies et arbres gardent des formes simples.
- **Retouches du bâtiment.** Déplacer un meuble oblige à recuire la lumière de sa salle, puisque son ombre est dans l'image.

## Propositions laissées de côté

Elles changent l'identité du musée ou retirent quelque chose. Rien n'a été fait dans ce sens.

- **Des Lapins Crétins dans le musée.** La direction artistique prévoit leurs gags avec chaque rôle. Ils appartiennent à Ubisoft : les personnages sont originaux et aucun Lapin n'a été modelé.
- **Des boucles sonores plus légères.** Les trois ambiances pèsent 12,5 Mo. Réencodées, elles tiendraient dans 4 Mo, avec une petite perte de qualité.
- **Un buste allégé.** Le buste de Manech pèse 2,7 Mo à lui seul, plus que les vingt matières du bâtiment réunies.
