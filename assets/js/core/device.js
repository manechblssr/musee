/**
 * Profil d'appareil. Sur téléphone (écran tactile) ou machine à petite mémoire, le navigateur coupe
 * l'onglet au-delà de quelques centaines de Mo de mémoire graphique : la page se recharge en boucle.
 * En mode « léger », le musée garde la même scène mais allège ses textures :
 *   - cartes de lumière deux fois moins larges (512 à 1024 pixels au lieu de 1024 à 2048) ;
 *   - photos de matières sans cartes de relief ni de rugosité ;
 *   - panneaux peints et accrochage de la galerie en demi-résolution ;
 *   - musiques décodées en 32 kHz.
 * Forcer le mode léger sur ordinateur, pour tester : ajouter ?lite à l'adresse.
 */
const params = new URLSearchParams(location.search);
/** Visite au doigt : les consignes peintes et affichées changent. */
export const TACTILE = matchMedia("(pointer: coarse)").matches;
/** Même consigne, dite pour la souris ou pour le doigt. */
export const consigne = (souris, doigt) => (TACTILE ? doigt : souris);
const lowMemory = typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 4;

export const LITE = params.has("lite") || ((TACTILE || lowMemory) && !params.has("full"));

/** Au doigt, le soleil et ses ombres s'arrêtent au seuil : dans les salles, la matière ne les calcule même plus. */
export const SOLEIL_DEDANS = !TACTILE;

/* Mise en page, en em : les seuils suivent la taille de texte choisie dans le navigateur, comme ceux des feuilles
   de style. Le cadrage de la caméra et les étiquettes d'une œuvre lisent la même réponse. */
const large = matchMedia("(min-width: 47.5em)");
const couche = matchMedia("(max-height: 28.7em) and (orientation: landscape)");

/** Où se rangent les étiquettes : "colonnes" (de part et d'autre), "rangee" (dessous), "cote" (écran couché, à droite). */
export const miseEnPage = () => (couche.matches ? "cote" : large.matches ? "colonnes" : "rangee");

/** Agrandissement du texte demandé par le visiteur : 1 par défaut, 2 pour un texte deux fois plus grand. */
export const echelleTexte = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
