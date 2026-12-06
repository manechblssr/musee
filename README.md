# Portfolio de Manech — le musée en trois dimensions

Un musée à visiter à la première personne, modélisé dans **Blender** (par script Python) et rendu
en **WebGL** avec three.js, à 60 images par seconde. Site statique : HTML, CSS et modules ES natifs,
sans étape de build.

## Les cinq espaces

| Espace | Contenu | Correspondance `schema portfolio` |
| --- | --- | --- |
| 1. Hall d'entrée | On y arrive par le parvis : portique ionique à fronton (« MVSÉE DE MANECH »), mascarons de lion, portes monumentales qui s'ouvrent. Verrière pyramidale et lustre, plafond à caissons, corniche à denticules, colonnes ioniques cannelées, lambris de marbre à cadres dorés, statues scannées (reine gothique en bronze, cheval cabré, bustes de marbre), palmiers en vases Médicis et oliviers en jarre, appliques, totems (orientation, « Aujourd'hui au musée »), grilles de chauffage en laiton, présentoir de guides, panneaux « Manech », « Ma démarche », « Parcours », « Guide de visite », table d'orientation (carte, téléportation) | page présentation : qui je suis, ce que j'ai fait / fais / compte faire |
| 2. Grande Salle Rouge | Murs bordeaux moulurés, parquet en chevron vernis, verrière, plafonds à caissons, deux lustres, appliques sur pilastres cannelés, reine gothique en bronze au centre et quatre bustes de marbre sur socles variés, grilles en laiton, vitrines de table, banquettes capitonnées. Trois projets : SmartLine (cassetta) et Biblio B1 (rocaille) se font face, et Où est mon livre ? occupe tout au bout le grand tableau monumental Régence, derrière le cordon | mettre les projets |
| 3. Salle d'exposition | Entièrement dédiée à [manech-galerie](https://galerie.manech.fun/) : les 47 œuvres (34 dessins, 13 peintures) accrochées en rangées justifiées façon Salon de l'Académie, chaque cadre au ratio exact de son image (baguettes sombres à filet d'or pour les dessins, cadres dorés sculptés pour les peintures). Survoler une œuvre affiche son titre, un clic ouvre sa page sur la galerie. Panneau, totem, sculptures, plantes | projets annexes |
| 4. Boutique du musée | Comptoir avec pile de billets d'entrée, stylo-plume et encrier (on écrit sur un billet, puis on le composte → messagerie), cartes postales des réseaux, livre d'or (livre ouvert, feuilleté en glissant), tourniquet de cartes, fenêtres hautes, plantes, appliques | page contact : mail, GitHub, LinkedIn, Smartline, Où est mon livre |
| 5. Toilettes | Porte étroite depuis la boutique, vestibule (buste de marbre, fougère, banquette) percé de deux baies de 1,10 m décalées, chacune suivie d'un écran en chicane : aucune vue directe sur l'intérieur ; côté Messieurs : urinoirs, cabines en acajou, vasques et miroirs encadrés ; côté Dames : cabines, grand miroir rocaille où l'on lit « Pour ma dame ♥ » dans le coin bas droit, vasques, poufs de velours, bouquet, lustre | — |

Palette : jetons de `palette.html` (application « Où est mon livre ? »), repris dans `assets/css/tokens.css`
et dans les teintes des textures et matériaux.

## Arborescence

```
index.html                 chargement, flash d'arrivée, scène, version texte accessible
404.html, palette.html
blender/
  build_museum.py          construit tout le bâtiment et exporte le modèle
  bake_ao.py               cuit l'occlusion ambiante (second jeu d'UV + cartes) et réexporte le GLB
  pbr_web.py               convertit les textures Poly Haven en WebP, teintes ramenées au nuancier
  build_visitor.py         modélise quatre visiteurs low poly articulés, exporte visiteur-1.glb … visiteur-4.glb
  musee.blend              fichier Blender produit par le script
  addon.py                 addon « MCP for Blender » (pilotage de Blender par Claude)
assets/
  models/musee.glb         géométrie fusionnée par matériau (~182 000 triangles, 12 Mo avec le second jeu d'UV)
  models/statues/*.glb     statues scannées Poly Haven (CC0), allégées et texturées en 512 px (1,7 Mo au total)
  galerie/*.webp           les 47 œuvres de manech-galerie (720 px, 2,5 Mo) et galerie.json (titres, techniques, dimensions)
  models/ao/*.jpg          occlusion ambiante cuite dans Cycles, une carte par matériau (3,2 Mo)
  textures/pbr/*.webp      jeux PBR Poly Haven : albédo recoloré dans le nuancier, normales, ARM (2,3 Mo)
  models/musee.json        salles, collisions, projecteurs, emplacements d'œuvres
  vendor/three/            three.js 0.187 (module, GLTFLoader)
  css/   tokens.css, base.css, hud.css, panels.css
  js/
    main.js                démarrage, boucle de rendu, résolution adaptative
    core/                  textures procédurales, peinture des surfaces, ressort, icônes
    world/                 museum.js (chargement, matériaux PBR), lighting.js (projecteurs mutualisés,
                           faisceaux, poussière, luminaires jour/nuit), daylight.js (cycle solaire, ciel,
                           soleil et ombres, rayons, reflets par salle), content.js (interface dans le décor),
                           paintings.js (toiles), visitors.js (visiteurs vivants)
    player/                controls.js (ZQSD/WASD, souris, tactile, collisions), interact.js (désignation,
                           examen, exploration au curseur, zoom)
    hud/hud.js             guide de visite : salle courante, viseur, carte, aide, joystick
    ui/                    inspect.js (étiquettes d'examen), comment-dialog.js, dialogue.js (bulle des
                           visiteurs), boutique.js (billet à composter, livre d'or feuilletable), map.js (plan)
    data/                  profile.js, projects.js, side-projects.js, collection.js (accrochage), rooms.js,
                           comments.js (commentaires des visiteurs)
archive/portfolio-v1-2d.zip  ancienne version 2D du site
```

## Arrivée

Pas de bouton d'entrée : pendant le préchargement, un portique doré se trace au fil du chargement
(« On allume les lustres… », « On dépoussière les cadres… »). Une fois tout prêt, la caméra part du parvis,
les portes monumentales s'ouvrent, elle avance sous le portique et franchit le seuil dans un flash blanc
qui se dissipe dans le Hall d'entrée. La visite est active dès la sortie du flash, sans fenêtre à fermer ;
le regard souris se verrouille au premier clic dans la scène. Un clic ou une touche pendant l'arrivée
l'abrège (et ce clic verrouille déjà la souris). Avec « réduire les animations » (réglage système), l'arrivée est jouée sans balancement de caméra ni oscillation des lettres.

Statues : *Gothic Statue*, *Horse Statue 01*, *Marble Bust 01* et *Lion Head* ; textures : *Large Sandstone Blocks 01*, *Plaster Grey 04*, *Painted Plaster Wall*, *Herringbone Parquet*, *Dark Wood*, *Oak Veneer 01*, *Plank Flooring 02*, *Concrete Floor 02* ; tout de [Poly Haven](https://polyhaven.com) (CC0).

Chaque commentaire peut être retiré depuis sa fenêtre (bouton « Retirer ») : il est stocké sur l'appareil, et son visiteur quitte la salle.

## Arrivée, son, chasse aux moutons

- **Titre 3D** : en plan large depuis le parvis, « BLOSSIER » puis « MANECH », lettres d'or de 4,5 m
  (Georgia Bold extrudée, `blender/build_extras.py`), tombent derrière la façade sur le toit de la Grande
  Salle Rouge et rebondissent (gravité, restitution, oscillation amortie) ; puis la caméra descend vers
  les portes, qui s'ouvrent, et le flash blanc mène au Hall.
- **Son** (`core/sound.js`, Web Audio, tout synthétisé) : réverbération propre à chaque salle, fond feutré,
  bruits lointains spatialisés, pas selon le sol (parquet, marbre, carrelage, béton), clics, papier, portes,
  impacts des lettres, carillon des moutons. Bouton haut-parleur dans le HUD (préférence mémorisée).
  Les navigateurs n'autorisent le son qu'après un premier geste : l'arrivée est muette tant que l'on n'a pas cliqué.
- **Moutons dorés** (`world/moutons.js`, modèle `assets/models/mouton.glb`) : dix moutons cachés dans les
  cinq salles ; un clic les fait tourner et disparaître dans une gerbe d'or avec un carillon placé dans
  l'espace. Compteur discret sous l'horloge ; trouvailles mémorisées sur l'appareil.

## Galerie tirée au sort

La salle d'exposition n'est plus figée dans Blender : le script exporte les plages de mur libres, et le site
(`world/galerie.js`) tire à chaque visite entre 70 et 90 % des 47 œuvres de manech-galerie, les mélange,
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

En fermant une fiche, le billet, le livre d'or ou la carte, le regard souris reprend aussitôt : le verrouillage
du pointeur est demandé pendant le clic de fermeture, sans second clic sur la scène.

## Commentaires et visiteurs vivants

- Chaque projet se commente depuis son étiquette « Commentaires ».
- Chaque commentaire fait entrer un visiteur 3D par la porte de la salle (modèle : `blender/build_visitor.py`,
  un des quatre personnages low poly de `blender/build_visitor.py`, dans le style du modèle « Trail Scout » de Meshy sans son sac à dos : randonneur à casquette et sweat à capuche, étudiante en pull et jupe, monsieur au béret, lunettes et manteau, promeneuse en bonnet et doudoune ; 1 500 à 1 800 triangles chacun, couleurs de tenue, taille (±6 %) et carrure (±4 %) tirées du commentaire). Sa tenue est tirée du commentaire, dans les teintes du nuancier.
- **Déplacement** : le visiteur se promène devant l'œuvre commentée, sans quitter son périmètre. Il marche vers
  un point de vue, s'arrête et observe (regard levé, parfois la main au menton), puis repart. Il contourne le
  mobilier et les autres visiteurs, et laisse passer le joueur.
- **Dialogue** : un clic sur un visiteur le fait se tourner vers vous et parler avec les mains. Une bulle cite
  son commentaire et l'œuvre dont il parle.
- **File d'attente** : pendant l'arrivée, une personne attend sur le parvis pour chaque visiteur unique du site
  (compteur de l'API, `GET/POST /visits`). Les couloirs en serpentin, entre potelets dorés et cordons bordeaux,
  partent des portes vers la droite, puis vers la gauche, à l'écart de l'axe de la caméra. 500 personnes au plus
  à l'écran (180 sur mobile). Tout est instancié et figé, pour un coût de quelques appels de dessin.
- **Mise en ligne** : `node tools/version.mjs` avant chaque envoi. Il ajoute l'empreinte de chaque module et
  feuille de style dans la table d'imports, pour que personne ne garde l'ancienne version en cache, et
  recalcule l'empreinte CSP.
- **Version texte** : générée par `ui/texte.js` depuis les mêmes sources que le musée 3D.
  - Sources : `data/musee.js` pour les panneaux, plaques et totems, `profile.js`, `collection.js` et
    `projects.js` pour les cartels complets, `rooms.js`, `galerie.json` pour les 47 œuvres, et l'API pour les
    commentaires et le livre d'or.
  - Aucun texte n'est écrit en double : modifier une source change les deux versions, en français et en anglais.
  - Navigation : sommaire des salles à gauche sur grand écran, en bandeau sur téléphone ; on y accède par
    `#texte` ou par une salle (`#t-rouge`…).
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
    nom « Manech », avec son personnage exclusif `visiteur-5.glb` (costume bleu ardoise à revers, chemise
    jaune, cravate fine, cheveux bruns ébouriffés), modélisé par `blender/build_visitor.py` sur le même rig.
  - Le serveur refuse ce personnage et le nom « Manech » à tout autre visiteur (commentaires, livre d'or,
    visite en direct). Le badge « ✦ créateur » qui accompagne ses signatures et son étiquette en direct est
    donc fiable.
  - Limite connue : toute personne derrière la même connexion internet est reconnue comme lui.
- **Billet d'entrée** : sur l'écran d'accueil, pendant le chargement, on choisit son pseudo, son personnage et
  sa tenue (aperçu 3D), et la visite en ligne. « Entrer dans le musée » lance l'arrivée. Le choix est gardé sur
  l'appareil (`data/moi.js`) et signe automatiquement les commentaires (le PNJ prend ce personnage) et le livre
  d'or.
- **Visite en direct** : WebSocket vers une salle partagée (Durable Object `LiveRoom` de l'API). Chacun envoie
  sa position environ 10 fois par seconde quand il bouge. Les autres apparaissent avec leur personnage, marchent
  tant qu'ils avancent et portent une étiquette discrète (pseudo) masquée par les murs. Ils disparaissent à la
  déconnexion. Le serveur nettoie les pseudos, borne les positions, limite le débit (au-delà de 60 messages par
  seconde, la connexion est fermée) et accepte 40 visiteurs simultanés. La pastille « n en ligne » s'affiche dans
  le HUD.
- **Choix du visiteur** : le formulaire de commentaire propose les quatre personnages (vignettes rendues dans la
  tenue courante) et un aperçu 3D qui tourne. « Autre tenue » tire une autre graine. Le visiteur qui entre dans
  la salle est exactement celui de l'aperçu (même modèle, même tenue, même carrure).
- **Stockage partagé** : commentaires (avec modèle et graine du visiteur) et livre d'or sont publiés sur l'API
  du musée (`server/`, Cloudflare Worker + D1), qui refait tous les contrôles : nettoyage anti-XSS, listes
  blanches, limitation de fréquence par IP salée. Tout le monde voit les mêmes commentaires et les mêmes
  visiteurs, rechargés toutes les 45 s. 12 commentaires au plus par œuvre. Seul l'auteur peut retirer le sien
  (jeton gardé sur son appareil). Si l'API est injoignable, le commentaire reste sur l'appareil. Voir
  `server/README.md`.
- **Rendu instancié** : chaque pièce du mannequin est un seul maillage pour tous les visiteurs. Il reste une
  quinzaine d'appels de rendu, quel que soit leur nombre (mesuré : 96 fps avec 18 visiteurs).

## Cycle solaire

L'éclairage suit l'heure locale de l'appareil. Le fuseau horaire situe le musée, sans aucune géolocalisation ;
pour `Europe/Paris`, c'est Paris.

- **Soleil** : sa position réelle (hauteur, azimut) donne l'angle et la teinte de la lumière. Il n'entre que par les
  vraies ouvertures (verrières, fenêtres hautes) et projette des ombres douces : on voit au sol et sur les murs les
  taches de soleil découpées par les montants.
- **Rayons volumétriques** : prismes lumineux extrudés depuis chaque ouverture le long des rayons du soleil, plus
  forts quand le soleil est rasant (aube, crépuscule).
- **Ciel** : dégradé, disque solaire et étoiles la nuit, vus à travers les verrières et les fenêtres.
- **Luminaires** : appliques, lustres et suspensions s'allument progressivement au crépuscule, chacun à son rythme,
  et les projecteurs se renforcent la nuit.
- **Reflets** : une carte d'environnement est capturée dans chaque salle, à chaque phase. Le parquet, le marbre,
  les vitres et les dorures reflètent la salle où l'on se trouve.
- **Aperçu** : la puce horaire en haut à droite (ou le totem « Aujourd'hui au musée ») fait défiler aube, jour,
  crépuscule, nuit, puis revient à l'heure réelle. Dans l'adresse, `?heure=18:30` fixe une heure.

## Commandes de visite

- `Z Q S D` (AZERTY) ou `W A S D` (QWERTY), flèches : marcher · `Maj` : presser le pas
- Souris : regarder (clic dans la scène pour verrouiller le pointeur ; sans verrouillage, glisser)
- Clic : examiner une œuvre, ouvrir une œuvre de la galerie sur manech-galerie, lire un panneau, ouvrir une carte postale, le comptoir ou le livre d'or
- Clic sur une enseigne au-dessus d'une porte, ou sur une salle de la table d'orientation : s'y rendre
- `M` : carte du musée · `1` à `5` : aller à une salle · `Échap` : libérer la souris, revenir, fermer
- Examen d'une œuvre : `←` `→` pour passer à la suivante de la salle
- Tactile : pouce gauche pour marcher (joystick), glisser à droite pour regarder, toucher pour interagir

## Modifier le musée

- **Contenu** (textes, projets, contacts) : `assets/js/data/`. Les cartels, panneaux et cartes se repeignent seuls.
- **Exposer un projet sur un emplacement réservé** : dans `data/collection.js`, remplacer une entrée `reserved(…)`
  par le projet ; pour un tableau propre, ajouter un peintre dans `world/paintings.js`.
- **Bâtiment** (salles, portes, mobilier, emplacements) : `blender/build_museum.py`, puis dans Blender
  (addon MCP connecté ou *Text Editor → Run Script*) :

  ```python
  exec(open(r"C:/DEV_IA/mon portfolio/blender/build_museum.py", encoding="utf-8").read())
  ```

  Le script vide la scène, reconstruit le musée et réécrit `musee.glb` et `musee.json`.
  Pour l'occlusion ambiante, lancer ensuite `blender/bake_ao.py` en trois temps (voir son en-tête :
  `prepare()`, `bake(n)` jusqu'à « reste 0 », `finish()`), environ 15 minutes sur GPU Intel Arc.

## Performance

- Géométrie fusionnée par matériau : 45 à 90 appels de rendu selon la salle, environ 182 000 triangles plus 65 000 pour les statues scannées (dont 120 toiles du Salon dans un seul atlas de texture, donc un seul appel de rendu).
- Nombre fixe de projecteurs (10 spots, 5 ponctuelles) réattribués à la salle visitée : le coût
  d'éclairage ne dépend pas de la taille du musée et aucun shader n'est recompilé en cours de visite.
- Ombres recalculées seulement quand la salle change ou que le soleil a bougé ; shaders compilés avant l'ouverture des portes.
- Reflets capturés une fois par salle et par phase du jour, pas à chaque image.
- Matériaux PBR : grès appareillé, enduits, parquet en chevron, bois sombre et clair, plancher et béton viennent de jeux photographiques Poly Haven (albédo recoloré dans le nuancier, normales, rugosité) ; le marbre, le damas et les carreaux gardent leurs motifs peints, avec un relief calculé au chargement. L'or, le bronze et le métal portent une patine et des micro-rayures, le verre de fines rayures.
- Éclairage : occlusion ambiante précalculée dans Cycles (coins, pieds de murs, caissons, cannelures, ombres de contact derrière les cadres) sur un second jeu d'UV ; elle n'atténue que l'ambiance et les reflets, le soleil et les projecteurs restent dynamiques pour le cycle du jour. Ombres douces (PCF), rayons de soleil volumétriques, tone mapping ACES Filmic.
- Poids total au premier chargement : environ 22 Mo (bâtiment 11,5 Mo, occlusion 3 Mo, textures 3 Mo, galerie 2,5 Mo, statues 1,7 Mo, titre 1 Mo).
- Textes peints (panneaux, cartels, enseignes, totems, carte) : chaque ligne trop longue pour l'espace entre son ancrage et la marge intérieure est rendue plus petite, et une surface dont le texte déborde en bas est repeinte avec des polices réduites jusqu'à ce qu'elle tienne (`fitPaint`, `core/canvas.js`).
- Poussière : environ 1 300 grains dans le Hall et la Grande Salle Rouge ; un grain s'allume quand il est dans un rayon de soleil tombé d'une verrière.
- Mesuré : 120 images par seconde dans chaque salle et pendant l'arrivée, en 1280×760 sur un GPU intégré (Intel Arc 140V).
- Résolution adaptative : la densité de pixels baisse si l'image passe sous ~52 fps et remonte au-dessus de ~75 fps.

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

# Outils CLI (validation de musee.json et calcul des empreintes/CSP)
cargo run -p musee-tools -- validate-plan
cargo run -p musee-tools -- version
```

## Lancer en local

Lancer le serveur natif Rust (API + WebSocket LiveRoom + site statique sur le port 5175) :

```powershell
cargo run -p musee-server -- --port 5175 --static-dir .
```

puis ouvrir `http://127.0.0.1:5175`. Ajouter `?debug` à l'adresse expose `window.__musee` pour le diagnostic.

## Mettre en ligne

Tout hébergement statique convient (GitHub Pages, Netlify, Cloudflare Pages, Vercel) : publier le dossier
tel quel (le dossier `blender/` et `archive/` peuvent être exclus).
