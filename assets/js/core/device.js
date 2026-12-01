/**
 * Profil d'appareil. Sur téléphone (écran tactile) ou machine à petite mémoire, le navigateur coupe
 * l'onglet au-delà de quelques centaines de Mo de mémoire graphique : la page se recharge en boucle.
 * En mode « léger », le musée garde la même scène mais allège ses textures :
 *   - pas de cartes d'occlusion précalculées (AO) ;
 *   - photos de matières sans cartes de relief ni de rugosité ;
 *   - panneaux peints et accrochage de la galerie en demi-résolution.
 * Forcer le mode léger sur ordinateur, pour tester : ajouter ?lite à l'adresse.
 */
const params = new URLSearchParams(location.search);
const touch = matchMedia("(pointer: coarse)").matches;
const lowMemory = typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 4;

export const LITE = params.has("lite") || ((touch || lowMemory) && !params.has("full"));
