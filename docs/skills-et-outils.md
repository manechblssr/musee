# Outils et sources de la refonte

Règle suivie : une licence claire, un code lu avant usage, aucun binaire opaque, aucun script d'installation. Les paquets npm ont été installés avec `--ignore-scripts`, hors du dépôt. Le site publié ne reçoit qu'un seul fichier tiers de plus : le décodeur meshoptimizer.

## Livré avec le site

| Outil | Licence | Ce qui a été pris | Ce qui a été laissé |
| --- | --- | --- | --- |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.3.0 | MIT | `meshopt_decoder_reference.js` (15,5 Ko), le décodeur de référence écrit en JavaScript pur. Il lit la géométrie compressée du musée. Copié dans `assets/vendor/meshoptimizer/` avec sa licence. | Le décodeur habituel, plus rapide mais qui embarque du WebAssembly en base64 : un binaire que l'on ne peut pas relire. |
| [three.js](https://threejs.org) r187 | MIT | Déjà présent. Moteur de rendu, chargeur GLB. | Les passes de post-traitement. Le vignettage est une simple couche CSS, sans coût pour le GPU. |

## Utilisé pour fabriquer et vérifier

| Outil | Licence | Usage |
| --- | --- | --- |
| [Blender](https://www.blender.org) 5.3 (module `bpy`) | GPL | Modélisation par script, cuisson de la lumière avec Cycles, export. Piloté en ligne de commande, sans toucher à la fenêtre Blender ouverte sur le poste. |
| [NumPy](https://numpy.org), [SciPy](https://scipy.org), [Pillow](https://python-pillow.org) | BSD, BSD, MIT-CMU | Textures calculées, assemblage des atlas de lumière, écriture des WebP. Volumes et cuisson des personnages. |
| [scikit-image](https://scikit-image.org) 0.26 | BSD | Transforme les volumes des personnages en maillages (*marching cubes*). |
| meshoptimizer 1.3.0, encodeur | MIT | `blender/v2/outils/comprimer.mjs` : réordonne les triangles et compresse chaque flux du GLB. |
| [glTF-Transform](https://gltf-transform.dev) 4.5.1 | MIT | Lecture et contrôle des GLB pendant la mise au point. Le compresseur final n'en dépend pas. |
| [playwright-core](https://playwright.dev) 1.66.1 | Apache-2.0 | Captures avant et après, mesures d'images par seconde, essais tactiles et cas limites, avec le Chrome installé. |

## Skills

| Skill | Ce qui a été suivi | Ce qui a été écarté |
| --- | --- | --- |
| `antialgorithm` | Partir de ce que ce musée possède déjà. Le billet composté et le livre d'or étaient les deux éléments d'interface les plus réussis : le HUD en découle (talon de billet, plaque émaillée, cartels, équerres de laiton). | Le tirage au sort d'une ambiance : l'identité du musée est fixée, seul son traitement restait ouvert. |

## Examinés, puis écartés

| Piste | Raison |
| --- | --- |
| [gltfpack](https://github.com/zeux/meshoptimizer) | Fusionne et renomme les nœuds. Le site s'appuie sur leurs noms pour ouvrir les portes, masquer les salles et brancher les matières. Le compresseur maison (une centaine de lignes) garde la structure telle quelle. |
| [InstancedMesh2](https://agargaro.github.io/instanced-mesh/getting-started/00-introduction) | Utile pour des milliers d'instances. Le découpage par salle suffit ici, sans dépendance de plus. |
| Compression KTX2 (Basis) et Draco | Leurs transcodeurs sont des modules WebAssembly. Les textures WebP et le décodeur en JavaScript pèsent déjà moins que le budget fixé. |
| Bibliothèques de post-traitement (occlusion d'écran, réflexions d'écran, halo) | Trop chères sur un GPU intégré. L'occlusion et la lumière rebondie sont cuites, les reflets viennent d'une carte par salle rattachée à ses murs. |
| Miroir plan pour le sol du Hall | Il redessine toute la scène à chaque image. Le procédé n'est gardé que pour les glaces des toilettes : la pièce est petite, le reflet est recadré sur la glace, et les téléphones s'en passent. |

## Références consultées pour la direction artistique

Consultées par recherche, à partir de leurs extraits et non lues en entier.

- [ERCO, *Lighting for Museums*](https://edisciplinas.usp.br/pluginfile.php/4989796/mod_resource/content/0/ERCO.%20LIGHTING%20FOR%20MUSEUMS.pdf) et [Alcon Lighting](https://www.alconlighting.com/blog/lighting-design/lighting-for-art) : murs baignés de lumière plus accents, projecteurs inclinés autour de 30° face à l'œuvre. Ce sont des pratiques de fabricants, pas une norme. Reprises pour les rampes de projecteurs et les réglettes.
- [ERCO à Art Basel](https://www.artbasel.com/stories/how-light-shapes-the-experience-of-art-erco-lighting) : la lumière guide aussi le déplacement d'une salle à l'autre.
- [Axiell, polices de musée](https://www.axiell.com/blog-post/the-definitive-museum-guide-to-fonts/) : lisibilité des cartels.
- [Smithsonian, *Developing Web-Based Exhibits*](https://exhibits.si.edu/wp-content/uploads/2021/01/2020-11-13_Developing_WebBased_Exhibits.pdf), [Penn State](https://www.psu.edu/news/research/story/choosing-interactive-tools-virtual-museums-mixes-art-and-science) et [arXiv 2310.11176](https://arxiv.org/abs/2310.11176) : expositions et visites en ligne.

Aucune ne donne de rapport chiffré entre ambiance et accent, ni de température de couleur de référence. Les niveaux du musée ont été réglés sur les captures et par la mesure.

## Textures et modèles

- Les 20 matières de `assets/textures/v2/` sont calculées par `blender/v2/matieres.py`, sans photographie tierce.
- Les statues (*Gothic Statue*, *Horse Statue 01*, *Lion Head*) viennent toujours de [Poly Haven](https://polyhaven.com), licence CC0. Le buste est celui de Manech, inchangé.
- Les visiteurs et Manech (`assets/models/personnages/`) sont modelés par `blender/v2/personnages/`, d'après la direction artistique et les planches fournies. Aucun modèle ni texture tiers.
