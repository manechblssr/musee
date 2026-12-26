# Personnages : 15 axes d'amélioration et prompt de travail

Analyse du 26 décembre 2026, faite sur les dix-neuf personnages tels que le site les dessine (visage de face et de trois quarts, buste, silhouette, chaussures), puis sur les scripts qui les fabriquent.

## Suis-je d'accord avec Manech ?

**Les yeux font peur, trop réalistes : oui.** Le visage est un dessin animé (gros nez, tête en poire, mains de pâte), l'œil est une planche d'anatomie : amande à deux coins, caroncule rose, bord humide, pli creusé, petit iris cerné de blanc, reflet de fenêtre. C'est ce mélange qui dérange, pas le réalisme seul. S'y ajoutent des yeux de taille différente chez une même personne (Claire, Léa, Julien, Ren).

**Les textures font lisse : oui, et cela se mesure.** Un pixel de texture couvre 2,0 à 3,4 mm de surface. Aucune trame, aucun cheveu, aucun pore ne peut y tenir. Les couleurs sont presque unies et toutes les matières renvoient la lumière de la même façon.

## Les 15 axes

### Le regard

| N° | Constat | Correction |
| ---: | --- | --- |
| 1 | **Œil anatomique sur un visage de dessin animé** : amande, caroncule, bord humide rose | Ouverture ovale et simple, sans caroncule ni bord humide |
| 2 | **Regard fixe** : iris petit, entouré de blanc de tous côtés (Tom, Claire, Mei, Hana, Moussa) | Iris et pupille plus grands, toujours coupés par la paupière du haut |
| 3 | **Œil de verre** : reflet en forme de fenêtre à barreaux, anneau sombre, dégradé sale | Un point de lumière rond et un petit rappel opposé ; iris à deux tons doux |
| 4 | **Deux yeux dépareillés** : tailles et formes différentes, axes qui divergent (Claire, David, Julien) | Une même forme des deux côtés ; l'expression passe par les sourcils et la hauteur de paupière |
| 5 | **Plis gravés autour des yeux** : doubles paupières, poches et pattes d'oie creusées (Moussa, Min-Jun, Haruo, Tom) | Volumes ronds, une seule ligne de paupière nette ; l'âge se lit dans la forme, pas dans les sillons |

### Le visage

| N° | Constat | Correction |
| ---: | --- | --- |
| 6 | **Peau en plastique** : teinte unie, brillance de bois verni sur les peaux foncées (Aïcha, Moussa, David) | Peau plus mate, grain fin, nuances chaudes et froides par zones, lumière qui rosit au bord de l'ombre |
| 7 | **Bouches taillées au couteau** : fente noire, coins anguleux, bouche ouverte en polygone (Tom, Ren) | Courbes lissées, commissures arrondies, intérieur chaud au lieu de noir |
| 8 | **Sourcils en barre de plastique**, coupés net aux deux bouts (Léa, Kenji, David, Manech) | Effilés aux deux bouts, moins épais, poils visibles |
| 9 | **Cheveux en pâte à modeler** : masses lisses sans mèches fines | Fibres dans le sens de la mèche, racines sombres, pointes claires |

### Les vêtements et les matières

| N° | Constat | Correction |
| ---: | --- | --- |
| 10 | **Tissus sans trame** : laine, jean, jersey et nylon ont la même surface | Une matière reconnaissable par vêtement : jean sergé, velours, maille, toile, drap de laine, cuir grainé |
| 11 | **Pas de coutures** : ourlets, poches et fermetures à peine marqués, donc pas d'échelle | Surpiqûres le long des coutures, des ourlets et des poches |
| 12 | **Couleurs uniformes** : un aplat par pièce, vêtements sortis d'usine | Arêtes éclaircies, creux plus profonds, usure aux genoux, coudes et ourlets |
| 13 | **Chaussures pixelisées** : bords de couleur en escalier (Claire), détails flous | Plus de pixels sur les chaussures, limites nettes et lissées |

### La forme et la lumière

| N° | Constat | Correction |
| ---: | --- | --- |
| 14 | **Contours à facettes** : manches, boucles, chapeau, revers et créoles montrent leurs polygones | Plus de triangles là où le contour se voit |
| 15 | **Toutes les matières brillent pareil** | Une réponse par matière : duvet clair sur les tissus, reflet étiré sur les cheveux, cuir lustré, peau douce |

## Prompt de travail

> Tu retravailles les dix-neuf personnages 3D du musée de Manech. Ils sont écrits en Python (`blender/v2/personnages/`) et dessinés par `assets/js/world/personnages.js`. Traite les 15 axes ci-dessus. Manech trouve que les yeux font peur et que les textures font lisse : ces deux points passent avant tout le reste.
>
> **Intention.** Des figurines de film d'animation, chaleureuses, que l'on a envie d'aborder. Chaque personne reste reconnaissable : mêmes proportions, mêmes tenues, mêmes couleurs, mêmes accessoires, mêmes gestes.
>
> **1. Le regard (axes 1 à 5)**, dans `regard.py`, `tetes.py` et les dix-neuf têtes.
> - Décris une forme d'œil commune par quelques réglages : largeur, hauteur, inclinaison, paupière plus ou moins lourde, joue qui remonte. Chaque personne n'est qu'un réglage de cette forme.
> - Mêmes yeux à gauche et à droite. Un écart de hauteur de paupière est permis s'il sert l'expression (le critique, le papa fatigué), jamais un écart de taille.
> - Iris d'au moins 55 % du globe, coupé par la paupière du haut. Pupille large. Aucun blanc visible au-dessus de l'iris.
> - Ni caroncule, ni bord humide, ni poche gravée. Une seule ligne de paupière.
> - Dans le site, remplace le reflet de verrière par un point rond et un petit rappel opposé.
> - L'œil doit toujours se fermer complètement quand la personne cligne.
>
> **2. Le visage (axes 6 à 9)**, dans `tetes.py`, `anatomie.py`, `coiffure.py`.
> - Lisse les courbes des bouches ouvertes, arrondis les commissures, réchauffe l'intérieur.
> - Effile les sourcils, réduis leur épaisseur.
> - Calcule le sens des mèches sur la sculpture et peins des fibres dans ce sens.
> - Rends la peau plus mate et nuance-la par zones.
>
> **3. Les matières (axes 10 à 13 et 15)**, dans `fabrique.py`, les sept corps et `personnages.js`.
> - Donne à chaque pièce un nom de matière et transmets-le au site par sommet.
> - Le site ajoute un grain fin, répété, propre à chaque matière, calculé dans la pose de repos pour ne pas glisser quand la personne bouge. Il s'efface au loin sans scintiller.
> - Ajoute surpiqûres, arêtes éclaircies et usure à la cuisson. Donne aux chaussures leur juste part de pixels.
>
> **4. La forme (axe 14).** Augmente les triangles sur ce qui dessine le contour.
>
> **Méthode.** Travaille d'abord sur quatre visages d'épreuve (Tom, Claire, David, Moussa), compare chaque essai à l'image d'avant, corrige, puis étends aux quinze autres. Ne lance la cuisson complète qu'une fois les aperçus bons. Regarde toi-même chaque image avant de conclure.
>
> **Ne casse rien.** Mêmes identifiants, même ordre dans `registre.py`, mêmes os, mêmes noms de fichiers. Version légère pour téléphone conservée. Si la carte graphique refuse le nouveau grain, le personnage s'affiche sans lui.
>
> **C'est fini quand** les dix-neuf visages, vus de face dans le site, ne montrent plus aucun regard fixe ou dépareillé, quand on reconnaît un jean, une laine et un cuir à deux mètres, quand personne ne montre d'erreur dans la console et que la fluidité dans la Salle Rouge reste équivalente. Refais alors les portraits du billet, les planches et `docs/personnages.md`.

## Bilan

| Axes | Résultat |
| --- | --- |
| 1 à 5, le regard | Fait sur les dix-neuf visages. Regardés de face, de loin et paupières fermées |
| 6 à 9, le visage | Fait. Moussa garde deux plis au front et Henri ses rides de moue : elles font leur caractère |
| 10 à 12, les étoffes | Fait. Huit trames, surpiqûres, usure. Le jean, la maille et le cuir se reconnaissent d'emblée ; la toile et le feutre restent discrets |
| 13, les chaussures | Fait. Les bandes de couleur ont des bords droits |
| 14, les contours | Mieux, pas parfait : les pointes des cheveux courts et les lacets montrent encore quelques facettes de très près |
| 15, une réponse par matière | Fait pour la peau, les lainages, les velours et le cuir. Les cheveux n'ont pas de reflet à part : ce sont leurs fibres qui l'étirent |

La fluidité n'est pas restée tout à fait équivalente sur ordinateur : voir les [mesures](rapport-musee-v2.md#yeux-et-matières).
