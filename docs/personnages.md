# Les personnages du musée

Dix-huit visiteurs et Manech, modelés d'après la direction artistique « Les Lapins Crétins : Invasion » et ses quatre planches de référence. Ce sont des personnages originaux : la direction artistique en donne les proportions, la matière et l'humour, aucun Lapin n'apparaît dans le musée.

Six rôles, trois interprètes par rôle. Un rôle partage un corps, une tenue, des accessoires et des gestes. L'interprète apporte sa tête, sa coiffure, ses mains et son teint.

| Rôle | Taille | Interprètes | Devant une œuvre | En marchant |
| --- | ---: | --- | --- | --- |
| Critique d'art | 1,84 m | Henri, Samuel, Kenji | Menton levé, deux doigts pincés en l'air, catalogue sous le bras | Lent, buste raide |
| Touriste | 1,62 m | Claire, Aïcha, Mei | Se penche et cadre une photo | Rebondit, le sac suit |
| Retraité | 1,66 m | Gérard, Moussa, Haruo | Se penche, parapluie tenu dans le dos | Deux fois plus lent que les autres |
| Étudiante en art | 1,70 m | Léa, Inès, Hana | Déhanchée, main au menton, carnet contre la hanche | Nonchalante |
| Jeune papa | 1,76 m | Julien, David, Min-Jun | Boit une gorgée de café fumant, une main dans la poche ; pique du nez ou consulte sa montre en soupirant | Traîne les pieds |
| Enfant | 1,16 m | Tom, Maya, Ren | Montre du doigt, sac au dos | Grandes enjambées |

![Critique d'art](captures/personnages/critique.jpg)
![Touriste](captures/personnages/touriste.jpg)
![Retraité](captures/personnages/retraite.jpg)
![Étudiante en art](captures/personnages/etudiante.jpg)
![Jeune papa](captures/personnages/parent.jpg)
![Enfant](captures/personnages/enfant.jpg)

## Manech

Il garde ce qui le rendait reconnaissable : costume bleu ardoise, chemise jaune, cravate fine, cheveux bruns ébouriffés. Il suit maintenant les mêmes règles que les visiteurs : grandes mains, chaussures massives, boucles sculptées en volumes pleins, sourcils épais. Son costume est un peu trop grand et ses manches sont retroussées, comme quelqu'un qui vient d'accrocher ses propres tableaux.

Deux accessoires disent qu'il est chez lui : le trousseau de clés des cinq salles à la ceinture, et la poinçonneuse de laiton qui perce le billet des visiteurs. Il n'a pas de variante : sa planche montre trois attitudes.

![Manech](captures/personnages/createur.jpg)

## Les visages

Les yeux ont connu trois versions. La première était une bille dans un trou rond, la même pour tout le monde. La deuxième, inspirée des yeux incrustés du [Scribe accroupi](https://collections.louvre.fr/en/ark:/53355/cl010006582) du Louvre, dessinait des coins, un pli, une caroncule humide et le vitrage du musée dans la cornée. Posée sur des têtes de dessin animé, cette précision dérangeait : un œil d'anatomie dans un visage simplifié a l'air de fixer. La troisième garde le même mécanisme et retire ce qui faisait peur.

- **Un ovale par personne.** L'ouverture tient en quelques nombres : largeur, hauteur, pente, place du sommet (`ovale`, dans `regard.py`). Ni caroncule, ni bord rouge, ni pli gravé sous l'œil : une poche est un volume rond.
- **Un grand iris que la paupière coupe toujours.** On ne voit jamais de blanc tout autour : c'est ce cercle complet qui donnait l'air affolé.
- **Les deux yeux sont pareils.** L'expression vient des sourcils, des paupières et de la bouche. Henri garde sa paupière basse de qui a déjà jugé, Gérard sa peau qui retombe sur la tempe, Tom ses grands ovales.
- **Un éclat rond, et un petit rappel en face.** Rien n'est peint : le site le calcule, de côté, jamais au milieu de la pupille. Il reste en place quand la personne tourne les yeux et baisse avec la lumière de la salle.
- **Des bouches et des sourcils en courbes.** Les commissures sont arrondies, les sourcils s'affinent vers la tempe et portent des poils.

![Six visages, en haut la version précédente, en bas la nouvelle](captures/personnages/visages-ovales.jpg)

Un [court film](captures/personnages/regards.mp4), tourné avec la deuxième version des yeux, montre les dix-huit visiteurs suivre du regard la même personne : ce mouvement n'a pas changé.

Les proportions partent de mesures publiées : la hauteur du sommet de la paupière, l'inclinaison des coins, la bande visible sous le pli. Deux idées reçues sont tombées en les lisant. L'ouverture des yeux est-asiatiques [mesure la même hauteur et la même largeur](https://pmc.ncbi.nlm.nih.gov/articles/PMC10371930) que celle des yeux européens : seul le pli varie, et il varie entre Kenji, Mei, Hana, Min-Jun, Ren et Haruo. L'âge alourdit la peau autour de l'œil et ne ferme pas les yeux de Moussa ni de Haruo.

## Les matières

La première version sortait lisse : à un ou deux millimètres par pixel, une texture ne peut pas montrer un fil. Le détail vient donc de deux endroits.

- **À la cuisson** (`etoffe.py`) : des fibres qui suivent le sens des mèches, des étoffes éclaircies aux arêtes et foncées dans les creux, un jean blanchi aux genoux, des surpiqûres le long des coutures et des ourlets, une peau légèrement marbrée.
- **Dans le site** (`assets/js/world/trames.js`) : huit carreaux fabriqués au chargement (pores, sergé, toile, feutre, maille, velours côtelé, molleton, cuir), répétés sur chaque pièce selon le numéro de trame écrit dans le modèle. Rien à télécharger. Ils tiennent à la pose de repos : la trame ne glisse pas quand le personnage bouge. Les lainages et les velours accrochent la lumière à leur contour, la peau rosit là où l'ombre commence.

![Six tenues, en haut la version précédente, en bas la nouvelle](captures/personnages/matieres.jpg)

L'étoffe de chaque pièce se choisit dans `registre.py` (`trames`). L'analyse de départ et ses quinze axes sont dans [personnages-15-axes.md](personnages-15-axes.md).

## Quand le texte et les images ne disaient pas la même chose

| Sujet | Texte | Image | Choix |
| --- | --- | --- | --- |
| Bob d'Aïcha | Sur les trois touristes | Aïcha est tête nue | Tête nue : le bob cacherait la demi-queue de tresses, qui la rend unique |
| Lunettes demi-lune | Sur les trois retraités | Sur Gérard seulement | Les trois les portent : c'est l'accessoire du rôle |
| Vert du gilet | `#2F6348` | Plus vif | La valeur du texte |
| Couleur des yeux | Non précisée | Peu lisible | Une par personne, du bleu délavé au brun roux, toujours lisible à trois mètres |

## Dans le site

- **Une seule fois en mémoire.** Un corps, une tête et leurs textures ne sont envoyés qu'une fois à la carte graphique, quel que soit le nombre de gens qui les portent. C'est elle qui plie la peau, et les os de tout le monde tiennent dans une seule texture. Les textures d'un nouveau venu partent une par image : l'entrée d'un groupe n'arrête pas l'animation.
- **Deux finesses.** La version légère des dix-neuf personnages tient dans un fichier de 497 Ko (4 400 à 6 300 triangles par personne, couleurs portées par les sommets). Elle sert à la file du parvis, aux silhouettes lointaines et le temps que le reste arrive. À moins de 10 m, la version détaillée prend sa place pour 16 personnes au plus : 37 000 à 54 000 triangles, textures et relief, 540 à 800 Ko par personne. Au téléphone, elle s'arrête à 4 personnes et 5 m, avec des textures réduites (350 à 520 Ko).
- **Un squelette commun** de 25 os, dont deux pour ce qui pend (écharpe, appareil photo, sac, tresses, boucles) et un pour la poche du Jeune papa, qui se plaque sur la cuisse quand la main en sort. Tant que la main y est, elle suit la jambe et le coude absorbe le balancement du buste. Les pieds restent où la pose les demande : ils ne glissent pas et ne traversent pas le sol.
- **Regard et paupières.** Chacun regarde l'œuvre, puis la personne qui l'aborde. Il cligne des yeux, lève les sourcils et ouvre la bouche quand il parle.
- **Manies.** À l'arrêt, chaque rôle a la sienne : le critique désapprouve d'un long mouvement de tête, la touriste se hisse sur la pointe des pieds, le retraité approuve, l'étudiante bat la mesure de son casque, l'enfant trépigne, Manech fait claquer sa poinçonneuse.
- **Lumière.** Les personnages reçoivent la lumière cuite de l'endroit où ils se tiennent, plus un léger appoint pris au côté opposé. La verrière et les spots laissent sur le front, le nez et les pommettes un reflet satiné, teinté par la peau : sans lui, les peaux foncées restaient plates le soir dans la Salle Rouge.
- **Si les fichiers n'arrivent pas**, le musée s'ouvre quand même, un message le dit et les commentaires se lisent sur chaque œuvre.
- **Si la carte graphique refuse la lumière cuite**, les personnages gardent leurs couleurs et leurs gestes dans l'éclairage simplifié du musée.

Dans la Salle Rouge, face à dix-huit visiteurs, le musée tient environ 165 images par seconde (fréquence débridée, sur un Intel Arc 140V), contre 215 avant les étoffes. Le détail est dans le [rapport](rapport-musee-v2.md#yeux-et-matières).

## Les figurants

Un visiteur entre dans une salle quand quelqu'un laisse un commentaire. Tant que personne n'en a laissé, les salles seraient vides. Six figurants s'y promènent donc, joués par les mêmes personnages.

![Un figurant dans chaque salle : Hall, Salle Rouge, Exposition, Boutique](captures/apres/figurants-salles.webp)

- **Qui.** Un par rôle, avec un interprète tiré au sort à chaque visite. Le tirage évite, quand il le peut, un visage que l'on croise déjà.
- **Où.** Une ou deux personnes dans le Hall et la Boutique, une à trois dans la Grande Salle Rouge et l'Exposition, aucune dans les toilettes. Le dernier d'une salle n'en part pas.
- **Ce qu'ils font.** Ils vont d'une œuvre, d'un panneau ou d'une vitrine à l'autre et s'y arrêtent de 12 à 30 secondes, avec les postures de leur rôle. Après trois arrêts sur dix, ils cherchent la suite dans une autre salle. Ils laissent libres les seuils et les arrêts de la visite guidée.
- **Ils ne gênent pas.** Ils s'écartent quand on arrive sur eux. Quand on examine une œuvre, celui qui la cachait s'efface au moment du clic et reparaît un peu plus loin ; les autres attendent pour passer devant.
- **Ce qu'ils disent.** Une réplique par rôle et par salle, une autre si on leur reparle. Ils parlent du lieu et d'eux-mêmes, jamais de ce que vaut une œuvre : un avis appartient à qui le laisse. La bulle précise « Personnage du musée » et propose ce que l'on peut faire sur place, du commentaire au livre d'or.
- **Ce qu'ils ne font pas.** Ils ne laissent aucun commentaire, ne comptent pas parmi les visiteurs en ligne et n'envoient rien au serveur.
- **Quand un commentaire arrive**, son visiteur entre dans la Grande Salle Rouge et un figurant lui laisse la place, hors de vue. Deux au plus partent ainsi. Les autres salles gardent les leurs, puisqu'un commentateur ne quitte pas l'œuvre qu'il a commentée.
- **Avec « réduire les animations »**, ils restent à leur place et leur réplique s'affiche d'un coup.
- **Réglages.** Leur nombre est `EFFECTIF`, en tête de `assets/js/world/figurants.js` ; à 0, il ne reste que les visiteurs amenés par un commentaire. Leurs répliques sont dans `assets/js/data/figurants.js`.

![Une réplique dans la Grande Salle Rouge](captures/apres/figurant-replique.webp)

Les six ensemble devant soi ajoutent 14 appels de dessin ; dispersés, de 2 à 6 selon la vue. Le détail est dans le [rapport](rapport-musee-v2.md#figurants).

## Le choix du visiteur et le serveur

Le serveur n'accepte que « personnage 0 à 3 + graine ». Le personnage choisi voyage dans la graine : 16 bits de signature, 11 bits de variation (taille, démarche), 5 bits pour l'interprète. Le serveur n'a donc pas changé. Une graine sans signature vient d'un ancien commentaire et désigne toujours le même interprète. Une page restée en cache affiche l'ancien personnage le plus proche.

« Autre tenue » est devenu « Au hasard » : chaque rôle a une tenue fixe, le bouton tire donc un autre personnage.

## Fabrication

Les personnages sont écrits en Python, dans `blender/v2/personnages/`. Rien n'est repris d'un modèle existant.

1. **Modelage.** Chaque pièce est un volume mathématique (sphères, tubes, coques mêlés en douceur), ce qui donne les raccords fondus et les cheveux en coques pleines. Une couture se trace à main levée : elle se plaque d'elle-même sur le vêtement.
2. **Allègement.** La pièce dense est réduite en protégeant les yeux, la bouche et les plis. Ce qu'une pose ne découvre jamais est retiré, ce qui reste anguleux (une mèche, un coude plié) est arrondi, un triangle replié sur lui-même est rouvert.
3. **Cuisson.** Couleur, ombres de contact et relief de la pièce dense passent dans des textures : 1536 pixels pour la couleur d'un corps, 1280 pour celle d'une tête, 768 à 1024 pour le relief. L'ombre est mesurée dans plusieurs poses, bras et sourcils levés compris : un geste ne découvre pas de tache sombre. Le relief est ensuite relu comme le site le lira ; un triangle où il s'éloigne de la sculpture reste lisse.
4. **Écriture.** Géométrie compressée (meshopt), textures WebP. Le registre porte une version que le site joint à l'adresse de chaque fichier : un navigateur ne mélange pas deux productions.
5. **Scènes.** Un fichier Blender par rôle : corps, trois têtes, squelette, animations de marche, d'attente, de posture, de parole et de manie.

```powershell
python -X utf8 blender/v2/personnages/produire.py            # tout refaire : environ 2 h sur un PC portable
python -X utf8 blender/v2/personnages/produire.py lea        # une seule personne, ou un seul rôle
python -X utf8 blender/v2/personnages/apercu.py lea          # la voir en moins d'une minute, sans rien cuire
node blender/v2/outils/portraits.mjs http://127.0.0.1:5173   # portraits du billet, pris dans le site
node blender/v2/outils/animations.mjs http://127.0.0.1:5173  # relève les gestes du site pour Blender
python -X utf8 blender/v2/personnages/scenes.py              # écrit les scènes Blender
python -X utf8 blender/v2/personnages/scenes.py --planches   # écrit les planches ci-dessus
```

Avec la variable `PERSO_GPU=1`, la carte graphique calcule l'ombre propre et la cuisson dure deux fois moins longtemps.

| Fichier | Contenu |
| --- | --- |
| `registre.py` | Qui est qui : rôle, teint, sang sous la peau |
| `critique.py`, `touriste.py`, `retraite.py`, `etudiante.py`, `parent.py`, `enfant.py`, `createur.py` | Corps, tenue, accessoires et têtes de chaque rôle |
| `tetes.py`, `regard.py` | Visages ; yeux, paupières et ce qui les entoure |
| `anatomie.py`, `coiffure.py` | Mains, lèvres, oreilles, mèches, tresses, lunettes |
| `corps.py`, `pose.py`, `postures.py`, `gestes.py`, `gestes.json` | Squelette, pantalons, manches, chaussures, postures et démarches |
| `etoffe.py` | Fibres, usure, surpiqûres, peau ; numéros des trames tissées par le site |
| `formes.py`, `atelier.py`, `leger.py`, `fabrique.py`, `ecrire.py` | Volumes, maillage, allègement, cuisson, écriture |
| `produire.py`, `apercu.py`, `scenes.py` | Tout fabriquer, voir une personne avant de la cuire, écrire les scènes Blender et les planches |
