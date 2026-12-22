/**
 * Langue du musée : français (par défaut) ou anglais.
 * Ordre de choix : paramètre ?lang=en|fr, puis préférence enregistrée, puis langue du navigateur.
 * Changer de langue recharge la page (les surfaces peintes, cartels et panneaux sont repeints)
 * en sautant l'arrivée et en replaçant le visiteur là où il était.
 */
const KEY = "musee:langue";

function pick() {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "en" || q === "fr") return q;
  try {
    const v = localStorage.getItem(KEY);
    if (v === "en" || v === "fr") return v;
  } catch { /* stockage indisponible */ }
  return (navigator.language || "fr").toLowerCase().startsWith("fr") ? "fr" : "en";
}

export const LANG = pick();
document.documentElement.lang = LANG;

/** Texte selon la langue : L("Bonjour", "Hello"). */
export const L = (fr, en) => (LANG === "en" ? en : fr);

/** Date longue dans la langue courante. */
export const longDate = (d) => {
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? "" : t.toLocaleDateString(LANG === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
};

/**
 * Remplace en profondeur les champs d'un objet de données par leur traduction
 * (tableaux remplacés élément par élément, objets fusionnés), uniquement en anglais.
 */
export function translate(target, en) {
  if (LANG !== "en" || !en) return target;
  for (const [k, v] of Object.entries(en)) {
    if (Array.isArray(v) && Array.isArray(target[k])) {
      v.forEach((item, i) => {
        if (item && typeof item === "object" && target[k][i] && typeof target[k][i] === "object") translate(target[k][i], item);
        else if (item !== undefined && item !== null) target[k][i] = item;
      });
    } else if (v && typeof v === "object" && target[k] && typeof target[k] === "object") {
      translate(target[k], v);
    } else {
      target[k] = v;
    }
  }
  return target;
}

/** Bascule de langue : mémorise la position, saute l'arrivée au rechargement. */
export function switchLanguage(next, state) {
  try {
    localStorage.setItem(KEY, next);
    sessionStorage.setItem("musee:reprise", JSON.stringify(state ?? {}));
  } catch { /* stockage indisponible : simple rechargement */ }
  const url = new URL(location.href);
  url.searchParams.delete("lang");
  location.replace(url.toString());
}

/** Position à reprendre après un changement de langue (une seule fois). */
export function takeResume() {
  try {
    const v = JSON.parse(sessionStorage.getItem("musee:reprise") ?? "null");
    sessionStorage.removeItem("musee:reprise");
    if (v && Number.isFinite(v.x) && Number.isFinite(v.z)) return v;
  } catch { /* rien à reprendre */ }
  return null;
}
