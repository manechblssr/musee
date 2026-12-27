# Portfolio de Manech — le musée en trois dimensions

Un musée à visiter à la première personne, modélisé et éclairé dans **Blender** (par script Python) et rendu
en **WebGL** avec three.js, à 60 images par seconde. Site statique : HTML, CSS et modules ES natifs,
sans étape de build.

## Les cinq espaces

| Espace | Contenu | Correspondance `schema portfolio` |
| --- | --- | --- |
| 1. Hall d'entrée | On y arrive par le parvis : portique ionique à fronton (« MVSÉE DE MANECH »), mascarons de lion, portes monumentales qui s'ouvrent. Verrière pyramidale et lustre, plafond à caissons, corniche à denticules soulignée d'une frise bordeaux et or, tapis d'axe vers la Salle Rouge, portières de velours, colonnes ioniques cannelées, lambris de marbre à cadres dorés, statues scannées (reine gothique en bronze, cheval cabré, bustes de marbre), palmiers en vases Médicis et oliviers en jarre, appliques, totems (orientation, « Aujourd'hui au musée »), grilles de chauffage en laiton, présentoir de guides, panneaux « Manech », « Ma démarche », « Parcours », « Guide de visite », table d'orientation (carte, téléportation) | page présentation : qui je suis, ce que j'ai fait / fais / compte faire |
| 2. Grande Salle Rouge | Murs bordeaux moulurés, parquet en chevron vernis, verrière, plafonds à caissons, deux lustres, appliques sur pilastres cannelés, reine gothique en bronze au centre et quatre bustes de marbre sur socles variés, grilles en laiton, banquettes capitonnées. Deux vitrines de table prolongent les projets : routes à voies réversibles et boîtier de commande pour SmartLine, livre fermé, cahier ouvert et copies pour Biblio B1, avec leurs notices. Une rampe de laiton éclaire chaque tableau, un cordon garde la distance. Trois projets : SmartLine (cassetta) et Biblio B1 (rocaille) se font face, et Où est mon livre ? occupe tout au bout le grand tableau monumental Régence, derrière le cordon | mettre les projets |
| 3. Salle d'exposition | Entièrement dédiée à [manech-galerie](https://galerie.manech.fun/) : les 55 œuvres (38 dessins, 17 peintures) accrochées en rangées justifiées façon Salon de l'Académie, chaque cadre au ratio exact de son image (baguettes sombres à filet d'or pour les dessins, cadres dorés sculptés pour les peintures). Survoler une œuvre affiche son titre, un clic ouvre sa page sur la galerie. Au centre, une table-vitrine d'atelier (carnet, crayons, godets) ; dans l'angle, un chevalet et son tabouret. Panneau, totem, sculptures, plantes | projets annexes |
| 4. Boutique du musée | Comptoir avec pile de billets d'entrée, stylo-plume et encrier (on écrit sur un billet, puis on le composte → messagerie), cartes postales des réseaux, livre d'or (livre ouvert, feuilleté en glissant), tourniquet de cartes, guéridon de souvenirs, bac à affiches, fenêtres hautes, plantes, appliques | page contact : mail, GitHub, LinkedIn, Smartline, Où est mon livre |
| 5. Toilettes | Porte étroite depuis la boutique, vestibule (affiche de la galerie sous sa rampe, plaque émaillée qui indique les deux côtés, buste de marbre, fougère, banquette) percé de deux baies de 1,10 m décalées, chacune suivie d'un écran en chicane : aucune vue directe sur l'intérieur ; côté Messieurs : urinoirs, cabines en acajou, vasques et miroirs encadrés ; côté Dames : cabines, grand miroir rocaille où l'on lit « Pour ma dame ♥ » dans le coin bas droit, vasques, poufs de velours, bouquet, lustre. Les glaces renvoient la pièce, et le visiteur s'y voit avec le personnage de son billet | — |

Palette : jetons de `palette.html` (application « Où est mon livre ? »), repris dans `assets/css/tokens.css`
et dans les teintes des textures et matériaux.

## Arborescence

```
index.html                 chargement, flash d'arrivée, scène, version texte accessible
404.html, palette.html
blender/v2/                chaîne de fabrication du bâtiment (voir « Modifier le musée »)
  musee_v2_depart.blend    copie de la scène d'origine : point de départ, jamais réécrite
  musee_v2.blend           scène aménagée, prête à ouvrir dans Blender
  plan-depart.json         salles, collisions et emplacements d'œuvres d'origine
  construire.py            aménage, cuit la lumière, exporte
  amenagements.py          mobilier et décors ajoutés salle par salle
  vitrines.py, plantes.py  vitrines des projets, feuillages
  matieres.py              textures raccordables calculées, dans les teintes du nuancier
  geometrie.py, cuisson.py, exporter.py
                           découpage par salle, cuisson dans Cycles, écriture des fichiers du site
  personnages/             les visiteurs et Manech : modelage, cuisson, squelette, postures, scènes Blender
  outils/                  aides de modélisation, compression du GLB, portraits du billet, relevé des animations
assets/
  models/v2/musee.glb      bâtiment, découpé par salle et par matière (1,06 million de triangles, arbres répétés compris, compression meshopt)
  models/v2/*.webp         atlas de lumière cuite : une image « jour » et une image « lampes » par salle
  models/v2/lumiere.bin    grille de sondes (lumière reçue par ce qui bouge) et lumière des statues
  models/musee-v2.json     salles, passages, ouvertures, collisions, emplacements d'œuvres
  models/personnages/      dix-neuf personnages : sept corps et dix-neuf têtes (géométrie, couleur, relief),
                           foule.glb (versions lointaines), personnages.json (squelettes et postures)
  models/statues/*.glb     statues allégées et texturées
  textures/v2/*.webp       20 matières : couleur (_c), relief et rugosité (_nr)
  img/visiteurs/*.webp     portraits des personnages, pour le billet et les commentaires
  galerie/*.webp           les 55 œuvres de manech-galerie (720 px, 3,1 Mo) et galerie.json (titres, techniques, dimensions)
  vendor/three/            three.js 0.187 (module, GLTFLoader)
  vendor/meshoptimizer/    décodeur de géométrie (MIT)
  css/   tokens.css, base.css, hud.css, panels.css, boutique.css, texte.css
  js/
    main.js                démarrage, boucle de rendu, résolution adaptative
    secours.js             message et bouton « Réessayer » si les modules ne démarrent pas
    core/                  device.js (profil d'appareil, seuils de mise en page), reseau.js (téléchargements repris
                           une fois), focus.js (clavier dans les fenêtres), peinture des surfaces, ressort, icônes
    world/                 museum.js (chargement), matieres.js (shaders, lumière cuite, reflets),
                           visibilite.js (salles dessinées), miroir.js (glaces des toilettes),
                           daylight.js (cycle solaire, ciel, ombres, exposition), lighting.js (poussière,
                           faisceaux, allumage du soir), content.js (interface dans le décor),
                           paintings.js (toiles), galerie.js (accrochage), visitors.js (visiteurs vivants),
                           figurants.js (personnages du musée qui se promènent), personnages.js (corps, têtes,
                           squelette sur la carte graphique), trames.js (fil des étoffes, grain de la peau),
                           jeu.js (gestes, marche, regard, paupières)
    player/                controls.js (clavier, souris, tactile, collisions), interact.js (désignation,
                           examen, exploration au curseur, zoom)
    hud/hud.js             billet d'entrée, plaque de service, plan, aide, joystick
    ui/                    inspect.js (étiquettes d'examen), feuille.js (texte d'un panneau en grands
                           caractères, au téléphone), halo.js (œuvre visée), entrance.js (billet à
                           remplir), avatar-picker.js et presentoir.js (choix du personnage),
                           comment-dialog.js, dialogue.js (bulle des visiteurs), boutique.js
                           (billet à composter, livre d'or feuilletable), map.js (plan), repli.js (messages
                           quand la 3D ne peut pas s'afficher)
    data/                  musee.js (panneaux, plaques, notices), profile.js, projects.js, collection.js
                           (accrochage), rooms.js, comments.js (commentaires des visiteurs), distribution.js
                           (qui joue qui : rôles et interprètes), figurants.js (ce que disent les figurants)
docs/                      audit, rapport, fiche des personnages et captures de la version 2
archive/portfolio-v1-2d.zip  ancienne version 2D du site
```

## Arrivée

Pendant le chargement, la façade du musée se trace au rythme de ce qui est réellement reçu (« On allume les
lustres… », « On dépoussière les cadres… ») et l'on remplit son billet. Une fois tout prêt, la caméra part du parvis,
les portes monumentales s'ouvrent, elle avance sous le portique et franchit le seuil dans un flash blanc
qui se dissipe dans le Hall d'entrée. La visite est active dès la sortie du flash, sans fenêtre à fermer ;
le regard souris se verrouille au premier clic dans la scène. Un clic ou une touche pendant l'arrivée
l'abrège (et ce clic verrouille déjà la souris). Avec « réduire les animations » (réglage système), l'arrivée est jouée sans balancement de caméra ni oscillation des lettres.

Statues : *Gothic Statue*, *Horse Statue 01*, *Marble Bust 01* et *Lion Head*, de [Poly Haven](https://polyhaven.com) (CC0). Les textures du bâtiment sont calculées par `blender/v2/matieres.py`.

Chaque commentaire peut être retiré depuis sa fenêtre (bouton « Retirer ») : il est stocké sur l'appareil, et son visiteur quitte la salle.

## Arrivée, son, chasse aux moutons

- **Titre 3D** : en plan large depuis le parvis, « BLOSSIER » puis « MANECH », lettres d'or de 4,5 m
  (Georgia Bold extrudée, `blender/build_extras.py`), tombent derrière la façade sur le toit de la Grande
  Salle Rouge et rebondissent (gravité, restitution, oscillation amortie) ; puis la caméra descend vers
  les portes, qui s'ouvrent, et le flash blanc mène au Hall.
- **Son** (`src/audio/AudioManager.js`) : trois ambiances en boucle (jardin, salles, eau), demandées seulement quand
  elles deviennent audibles, et des bruitages synthétisés ; réverbération propre à chaque salle, bruits lointains spatialisés, pas selon le sol (parquet, marbre, carrelage, béton), clics, papier, portes,
  impacts des lettres, carillon des moutons. Bouton haut-parleur sur la plaque de service (préférence mémorisée) ; son coupé, aucune piste n'est téléchargée.
  Les navigateurs n'autorisent le son qu'après un premier geste : l'arrivée est muette tant que l'on n'a pas cliqué.
- **Moutons dorés** (`world/moutons.js`, modèle `assets/models/mouton.glb`) : dix moutons cachés dans les
  cinq salles ; un clic les fait tourner et disparaître dans une gerbe d'or avec un carillon placé dans
  l'espace. Compteur dans l'accueil du musée (bouton « Accueil ») ; trouvailles mémorisées sur l'appareil.

## Galerie tirée au sort

La salle d'exposition n'est plus figée dans Blender : le script exporte les plages de mur libres, et le site
(`world/galerie.js`) tire à chaque visite entre 70 et 90 % des 55 œuvres de manech-galerie, les mélange,
les accroche en rangées justifiées et fabrique chaque cadre au ratio exact de son image (dorés pour les
peintures, bois sombre à filet d'or pour les dessins). Un clic ouvre la page de l'œuvre elle-même :
`https://galerie.manech.fun/<dessin|peinture>/<slug>/index.html`.

## Français / anglais

Bouton FR / EN dans le HUD (ou `?lang=en`). Interfaces, cartels, panneaux et enseignes peints, carte,
billetterie, livre d'or, écran d'arrivée et version texte sont traduits (`core/i18n.js`, `data/en.js`,
`data/en-static.js`). Changer de langue recharge la page sans rejouer l'arrivée, au même endroit.
Les titres des œuvres de la galerie et les écrits des visiteurs restent dans leur langue.

## Sécurité

Le site est statique : aucun serveur, aucune base de données, aucun compte. Les commentaires et le livre d'or
restent sur l'appareil du visiteur, le billet part par sa messagerie (mailto). Il n'existe donc ni requête SQL,
ni session, ni droits d'administration côté serveur à protéger. Ce qui est en place (`core/security.js`) :
- nettoyage strict des saisies (Unicode normalisé, caractères de contrôle, invisibles et inversions de sens
  retirés, longueurs bornées) et échappement HTML de tout ce qui est réaffiché ;
- liens refusés dans les écrits publics, adresse e-mail stricte, sujet du courriel sans retour à la ligne ;
- anti-spam : champ piège invisible, délai minimal de saisie, limite de fréquence par formulaire ;
- relecture défensive des données stockées avant affichage ;
- politique de sécurité du contenu (CSP) dans chaque page : scripts du site seulement (l'importmap est
  autorisée par son empreinte SHA-256), pas d'objets, pas de `base` étrangère ; `_headers` ajoute HSTS,
  `frame-ancestors`, `X-Content-Type-Options`, `Permissions-Policy` pour les hébergeurs qui l'acceptent
  (Netlify, Cloudflare Pages). GitHub Pages ne permet pas d'en-têtes : activer « Enforce HTTPS ».
- aucune clé ni donnée sensible dans le code client.

## Examen des œuvres

Un clic sur un tableau, son cartel ou une vitrine centre la caméra sur l'œuvre. Autour du cadre pendent
des étiquettes d'inventaire reliées par un fil doré : cartel, genèse, défis résolus, technique, architecture,
liens et commentaires. On les déplie au survol, au clavier (Tab) ou au toucher. La souris fait glisser la
caméra pour explorer, la molette (ou `+` `-`) zoome, `←` `→` passent à l'œuvre suivante, `Échap` revient.
Au survol, une étiquette grandit progressivement (zoom amorti) et se rétracte doucement quand le curseur la quitte ;
elle garde sa place pendant le zoom pour ne pas fuir le curseur, et ce sont ses voisines qui s'écartent : aucune étiquette n'en recouvre une autre ni la barre de navigation (l'étiquette du bas glisse vers une place libre). Sur un écran étroit, les étiquettes se rangent en bandeau sous l'œuvre.

Un panneau se lit de la même façon. Sur un écran étroit, son texte s'ouvre en grands caractères sur une
feuille de salle, posée dessous ou à droite quand l'appareil est couché.

En fermant une fiche, le billet, le livre d'or ou la carte, le regard souris reprend aussitôt : le verrouillage
du pointeur est demandé pendant le clic de fermeture, sans second clic sur la scène.

## Commentaires et visiteurs vivants

- Chaque projet se commente depuis son étiquette « Commentaires ».
- Chaque commentaire fait entrer un visiteur 3D par la porte de la salle : le personnage que son auteur a choisi.
- **Personnages** : six rôles, trois interprètes par rôle. Critique d'art (Henri, Samuel, Kenji), touriste (Claire, Aïcha,
  Mei), retraité (Gérard, Moussa, Haruo), étudiante en art (Léa, Inès, Hana), jeune papa (Julien, David, Min-Jun) et enfant
  (Tom, Maya, Ren). Un rôle partage un corps, une tenue et des gestes ; l'interprète apporte sa tête, sa coiffure et son teint.
  Taille et démarche varient légèrement d'un commentaire à l'autre. Les anciens commentaires gardent toujours le même interprète.
- **Déplacement** : le visiteur se promène devant l'œuvre commentée, sans quitter son périmètre. Il marche vers
  un point de vue, s'arrête et observe à sa façon (la touriste cadre une photo, l'enfant montre du doigt), puis repart. Il contourne le
  mobilier et les autres visiteurs, s'écarte quand on arrive sur lui et ne reste pas devant une œuvre que l'on examine.
- **Dialogue** : un clic sur un visiteur le fait se tourner vers vous et parler avec les mains. Une bulle cite
  son commentaire et l'œuvre dont il parle.
- **Figurants** : pour que les salles ne restent pas vides, six personnages du musée s'y promènent (`world/figurants.js`).
  - Un par rôle, l'interprète est tiré au sort à chaque visite. Ils vont d'une œuvre, d'un panneau ou d'une vitrine à l'autre,
    changent parfois de salle et n'entrent pas dans les toilettes. Le dernier d'une salle n'en part pas.
  - Abordés, ils disent une réplique (`data/figurants.js`, en français et en anglais), sans jamais donner d'avis sur une œuvre. Leur
    bulle précise « Personnage du musée » et propose ce que l'on peut faire sur place : commenter l'œuvre, l'examiner, lire le
    panneau, signer le livre d'or ou suivre la visite guidée.
  - Ils ne laissent aucun commentaire, ne comptent pas parmi les visiteurs en ligne et n'envoient rien au serveur.
  - Quand un commentaire amène un visiteur dans la Grande Salle Rouge, un figurant lui laisse la place, hors de vue. Deux au plus
    partent ainsi : les autres salles gardent les leurs.
  - Leur nombre est `EFFECTIF`, en tête de `world/figurants.js`. À 0, seuls les visiteurs amenés par un commentaire sont là.
- **File d'attente** : pendant l'arrivée, une personne attend sur le parvis pour chaque visiteur unique du site
  (compteur de l'API, `GET/POST /visits`). Les couloirs en serpentin, entre potelets dorés et cordons bordeaux,
  partent des portes vers la droite, puis vers la gauche, à l'écart de l'axe de la caméra. 500 personnes au plus
  à l'écran (180 sur mobile). Les poses sont calculées une fois et bercées par la carte graphique : une vingtaine d'appels de dessin.
- **Mise en ligne** : `cargo run -p musee-tools -- version` avant chaque envoi. Il ajoute l'empreinte de chaque module et
  feuille de style dans la table d'imports, pour que personne ne garde l'ancienne version en cache, et
  recalcule l'empreinte CSP.
- **Version texte** : générée par `ui/texte.js` depuis les mêmes sources que le musée 3D, mise en page par `css/texte.css`.
  - Sources : `data/musee.js` pour les panneaux, plaques et totems, `profile.js`, `collection.js` et
    `projects.js` pour les cartels complets, `rooms.js`, `galerie.json` pour les œuvres, et l'API pour les
    commentaires et le livre d'or. Modifier une source change les deux versions, en français et en anglais.
  - `data/texte.js` ne contient que ce qui n'existe pas dans la visite : la phrase d'ouverture, le plan et les
    projets hors les murs. Quand l'un d'eux est accroché, le retirer de `horsMurs`. Les toilettes n'y figurent pas.
  - Encre : le titre d'un projet est au trait, hachuré, croisé ou noir selon son avancement (`encreDe`).
  - Accès : `#texte` ou une salle (`#t-rouge`…). Échap ou « Visite 3D » referme. Tant qu'elle est ouverte, la 3D ne
    dessine plus et le clavier ne pilote plus le visiteur.
  - Polices (`assets/fonts/`) et trames (`assets/img/encre-*.svg`) ne se chargent qu'à l'ouverture. Playfair Display et
    Instrument Sans sont sous licence SIL OFL 1.1.
- **Pseudos** : règles communes au site et au serveur (`core/pseudo.js`, importé par le Worker).
  - Longueur : 2 à 20 caractères.
  - Caractères : lettres latines, chiffres, espace et `' . _ -` seulement ; aucun caractère de commande ou
    de balise, aucun autre alphabet (pour éviter les lettres sosies).
  - Mots refusés : noms réservés (admin, Manech…), mots-clés de code, injures et termes haineux, y compris
    déguisés (`4dm1n`, `s.a.l.o.p.e`, `fuuuck`).
- **Créateur** : le serveur reconnaît l'adresse IP de Manech, gardée dans la variable `OWNER_IPS` du Worker et
  jamais dans le code ni le dépôt.
  - Changer d'IP : `npx wrangler@4 deploy -c server/wrangler.toml --var "OWNER_IPS:<ip>"` ; `keep_vars` la
    conserve ensuite.
  - Clé d'appareil, pour un PC sur un réseau partagé (école, travail) où l'IP est celle de tout le monde :
    ouvrir une fois le lien `#cle=…` du musée dans le navigateur à reconnaître. La clé reste dans ce
    navigateur (localStorage) et l'adresse est nettoyée aussitôt ; le Worker ne connaît que son empreinte
    SHA-256, dans `OWNER_KEYS` (plusieurs empreintes séparées par des virgules), gardée hors du dépôt avec
    le lien (fichiers locaux ignorés de `server/`). Redéployer en passant `OWNER_IPS` et `OWNER_KEYS`.
  - Le site demande seulement `/whoami` (oui ou non). S'il est reconnu, pas de billet : entrée directe sous le
    nom « Manech », avec son personnage exclusif : costume bleu ardoise un peu grand, manches retroussées, chemise jaune,
    cravate desserrée, boucles brunes en bataille, trousseau de clés à la ceinture et poinçonneuse à billets en main.
  - Le serveur refuse ce personnage et le nom « Manech » à tout autre visiteur (commentaires, livre d'or,
    visite en direct). Le badge « créateur » qui accompagne ses signatures et son étiquette en direct est
    donc fiable.
  - Limite connue : toute personne derrière la même connexion internet est reconnue comme lui.
- **Billet d'entrée** : sur l'écran d'accueil, pendant le chargement, on choisit son pseudo, son rôle et son interprète, et la
  visite en ligne. Le personnage s'anime sur un présentoir ; « Au hasard » en tire un autre. « Entrer dans le musée » lance
  l'arrivée. Le choix est gardé sur l'appareil (`data/moi.js`) et signe automatiquement les commentaires (le visiteur prend ce
  personnage) et le livre d'or.
- **Visite en direct** : WebSocket vers une salle partagée (Durable Object `LiveRoom` de l'API). Chacun envoie
  sa position environ 10 fois par seconde quand il bouge. Les autres apparaissent avec leur personnage, marchent
  tant qu'ils avancent et portent une étiquette discrète (pseudo) masquée par les murs. Ils disparaissent à la
  déconnexion. Le serveur nettoie les pseudos, borne les positions, limite le débit (au-delà de 60 messages par
  seconde, la connexion est fermée) et accepte 40 visiteurs simultanés. Le nombre de visiteurs en ligne se lit dans
  « Accueil », et un point vert sur ce bouton signale qu'il y a quelqu'un d'autre.
- **Choix du visiteur** : le serveur ne connaît que l'ancien format, « personnage 0 à 3 + graine ». L'interprète voyage dans
  la graine (`data/distribution.js`) : aucun changement côté serveur, et une page restée en cache affiche l'ancien personnage
  le plus proche.
- **Stockage partagé** : commentaires (avec modèle et graine du visiteur) et livre d'or sont publiés sur l'API
  du musée (`server/`, Cloudflare Worker + D1), qui refait tous les contrôles : nettoyage anti-XSS, listes
  blanches, limitation de fréquence par IP salée. Tout le monde voit les mêmes commentaires et les mêmes
  visiteurs, rechargés toutes les 45 s. 12 commentaires au plus par œuvre. Seul l'auteur peut retirer le sien
  (jeton gardé sur son appareil). Si l'API est injoignable, le commentaire reste sur l'appareil. Voir
  `server/README.md`.
- **Personnages** : chaque corps et chaque tête n'est envoyé qu'une fois à la carte graphique, qui plie elle-même la peau ; les
  os de tout le monde tiennent dans une seule texture. De près, textures et relief (16 personnes au plus, 4 au téléphone) ;
  au loin, une version légère aux couleurs portées par les sommets. Dix-huit visiteurs ajoutent 21 appels de dessin à la Salle Rouge,
  contre 89 avant.

## Cycle solaire

L'éclairage suit l'heure locale de l'appareil. Le fuseau horaire situe le musée, sans aucune géolocalisation ;
pour `Europe/Paris`, c'est Paris.

- **Soleil** : sa position réelle (hauteur, azimut) donne l'angle et la teinte de la lumière. Il n'entre que par les
  vraies ouvertures (verrières, fenêtres hautes) et projette des ombres douces : on voit au sol et sur les murs les
  taches de soleil découpées par les montants.
- **Rayons** : sous chaque ouverture ensoleillée, une pile de nappes très transparentes aux bords fondus, plus
  visibles quand le soleil est rasant (aube, crépuscule).
- **Ciel** : dégradé, disque solaire et étoiles la nuit, vus à travers les verrières et les fenêtres.
- **Luminaires** : appliques, lustres et suspensions s'allument progressivement au crépuscule, et la part des lampes
  dans la lumière des salles monte à mesure que le jour baisse.
- **Œil** : l'exposition et la balance des blancs s'adaptent en passant d'une salle à l'autre, en une seconde environ.
- **Reflets** : une carte d'environnement est capturée dans chaque salle quand la lumière change, puis rattachée aux
  murs de cette salle. Le parquet, le marbre, les vitres et les dorures reflètent la salle où l'on se trouve. Les glaces
  des toilettes calculent un vrai reflet sur ordinateur ; ailleurs, elles gardent la carte de la salle.
- **Aperçu** : la ligne de l'heure dans « Accueil » (ou le totem « Aujourd'hui au musée ») fait défiler aube, jour,
  crépuscule, nuit, puis revient à l'heure réelle. Dans l'adresse, `?heure=18:30` fixe une heure.

## Commandes de visite

- `Z Q S D` (AZERTY) ou `W A S D` (QWERTY), flèches : marcher · `Maj` : presser le pas
- Souris : regarder (clic dans la scène pour verrouiller le pointeur ; sans verrouillage, glisser)
- Clic : examiner une œuvre, ouvrir une œuvre de la galerie sur manech-galerie, lire un panneau ou une notice, ouvrir une carte postale, le comptoir ou le livre d'or
- Clic sur une enseigne au-dessus d'une porte, ou sur une salle de la table d'orientation : s'y rendre
- Sans souris : `A` et `E` (touches `Q` et `E` d'un clavier QWERTY) tournent la tête, `Page haut` et `Page bas` lèvent et baissent les yeux, `Entrée` ou `F` agit sur ce que l'on a devant soi ou marche jusqu'au point visé
- `M` : plan du musée · `G` : liste des salles et visite guidée · `1` à `5` : aller à une salle · `Échap` : libérer la souris, revenir, fermer
- Examen d'une œuvre : `←` `→` pour passer à la suivante de la salle, `+` `-` pour zoomer
- Tactile : pouce gauche pour marcher (joystick), glisser à droite pour regarder, toucher pour interagir
- Les deux dalles peintes à l'entrée du Hall rappellent ces gestes, au clavier ou au doigt selon l'appareil
- Taille du texte : l'interface suit celle réglée dans le navigateur, jusqu'à 200 %, et se range autrement quand la place manque

## Modifier le musée

- **Contenu** (textes, projets, contacts) : `assets/js/data/`. Les cartels, panneaux et cartes se repeignent seuls.
- **Exposer un projet sur un emplacement réservé** : dans `data/collection.js`, remplacer une entrée `reserved(…)`
  par le projet ; pour un tableau propre, ajouter un peintre dans `world/paintings.js`.
- **Bâtiment** (mobilier, décors, matières, lumière) : les scripts de `blender/v2/`. Ils tournent sans ouvrir
  Blender, avec le module officiel `bpy` (Python 3.13, `pip install bpy==5.3.1 numpy scipy pillow`) :

  ```powershell
  python -I blender/v2/matieres.py             # textures, seulement si l'on change une matière
  python -I blender/v2/construire.py scene     # aménage la scène et enregistre musee_v2.blend
  python -I blender/v2/construire.py cuire     # cuit la lumière : environ une heure sur un PC portable branché
  python -I blender/v2/construire.py exporter  # écrit le GLB, les atlas et le plan du site
  npm i --no-save --ignore-scripts meshoptimizer@1.3.0
  node blender/v2/outils/comprimer.mjs assets/models/v2/musee.brut.glb assets/models/v2/musee.glb
  cargo run -p musee-tools -- validate-plan
  ```

  `cuire --qualite=0.2 --salles=expo` donne un essai rapide sur une salle. La scène de départ
  (`musee_v2_depart.blend`) n'est jamais réécrite : chaque passage repart d'elle.
- **Personnages** : `python -X utf8 blender/v2/personnages/produire.py lea` refait une personne, un nom de rôle refait le rôle,
  sans argument tout est refait. `apercu.py lea` la montre avant de la cuire. Le détail est dans
  [docs/personnages.md](docs/personnages.md).

## Performance

- **Lumière cuite** : les rebonds sont calculés une fois dans Cycles, en deux couches (jour et lampes) que le site
  mélange selon l'heure. Il ne reste qu'une lumière en direct, le soleil, avec ses ombres.
- **Salles** : une salle n'est dessinée que si l'une de ses portes ou fenêtres est à l'écran (`world/visibilite.js`).
- **Matières** : 20 textures répétées et une teinte par sommet remplacent les textures propres à chaque objet.
- **Géométrie** : coordonnées quantifiées et compression meshopt ; le bâtiment pèse 12 Mo.
- **Reflets** : capturés salle par salle quand la lumière change, jamais à chaque image. Les glaces des toilettes sont
  redessinées à chaque image, sur ordinateur seulement et sur leur seule partie visible ; elles reprennent le reflet
  de la salle si la carte graphique peine.
- **Ombres** : recalculées seulement quand le soleil a bougé ; shaders compilés avant l'ouverture des portes.
- **Résolution** : densité de pixels plafonnée à 1,75 (1,5 sur téléphone). Elle baisse si l'image passe sous 52 images
  par seconde et remonte quand elle se tient au-dessus de 58.
- **Téléphone** : pas de textures de relief, atlas de lumière réduits. Le soleil et ses ombres s'arrêtent au seuil :
  dans les salles, la matière ne les calcule plus et la lumière cuite suffit.
- **Mémoire** : les images et les toiles peintes sont libérées dès que la carte graphique les a reçues.
- **Repli** : sans WebGL, si le bâtiment ne se charge pas ou si la carte graphique abandonne, un message l'explique et la
  version texte prend le relais. Si un shader est refusé, la visite continue avec un éclairage simplifié (`?simple`
  permet de le voir).
- **Mesures** (Intel Arc 140V, 1440×810 à densité 1,75) : 114 à 207 images par seconde
  selon le point de vue, fréquence débridée (54 à 81 dans la version précédente), 25 à 169 appels de dessin,
  portes ouvertes en 5,6 s et 37 Mo quand le site est servi en local. Le détail est dans
  [le rapport de la version 2](docs/rapport-musee-v2.md).
- **Textes peints** (panneaux, cartels, enseignes, totems, carte) : chaque ligne trop longue pour l'espace entre son
  ancrage et la marge intérieure est rendue plus petite, et une surface dont le texte déborde en bas est repeinte avec
  des polices réduites jusqu'à ce qu'elle tienne (`fitPaint`, `core/canvas.js`).

## Architecture Rust (Workspace Cargo, édition 2024)

Toute la logique métier, le backend API/WebSocket, les outils CLI et la synthèse audio procédurale Web Audio sont implémentés en **Rust** :

```text
Cargo.toml                 workspace Rust (édition 2024, unsafe interdit)
crates/
  musee-core/              bibliothèque partagée (pseudos, sécurité anti-XSS, astronomie solaire, plan, A*, DTOs)
  musee-web/               module WebAssembly (wasm-bindgen + web-sys) → pkg/musee_web.js + pkg/musee_web_bg.wasm
  musee-server/            serveur natif Axum + SQLite (rusqlite bundled) + WebSocket LiveRoom + fichiers statiques
  musee-tools/             CLI (versionnement SHA-256 / importmap / CSP et validation A* du plan)
pkg/                       artefacts WASM générés pour le navigateur et GitHub Pages
```

### Commandes Rust (build, lint, tests, WASM)

```powershell
# Contrôle complet du workspace
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

# Compilation WebAssembly + bindings JS dans pkg/
cargo build -p musee-web --target wasm32-unknown-unknown --release
wasm-bindgen target/wasm32-unknown-unknown/release/musee_web.wasm --target web --out-dir pkg --no-typescript

# Outils CLI (validation de musee-v2.json et calcul des empreintes/CSP)
cargo run -p musee-tools -- validate-plan
cargo run -p musee-tools -- version
```

## Lancer en local

Lancer le serveur natif Rust (API + WebSocket LiveRoom + site statique sur le port 5175) :

```powershell
cargo run -p musee-server -- --port 5175 --static-dir .
```

puis ouvrir `http://127.0.0.1:5175`. Ajouter `?debug` à l'adresse expose `window.__musee` pour le diagnostic,
`?heure=18:30` fixe l'heure.

## Mettre en ligne

Tout hébergement statique convient (GitHub Pages, Netlify, Cloudflare Pages, Vercel) : publier le dossier
tel quel (les dossiers `blender/`, `docs/` et `archive/` peuvent être exclus).
