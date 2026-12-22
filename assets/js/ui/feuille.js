/**
 * Feuille de salle : le texte d'un panneau mural, en grands caractères. Sur un écran étroit, un panneau de 4,60 m
 * entre en entier mais ne se lit plus ; la feuille se pose dessous (téléphone droit) ou à sa droite (téléphone couché).
 * Rien n'est écrit ici : ce sont les textes que portent les panneaux.
 */
import { miseEnPage } from "../core/device.js";
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { escapeHTML as esc } from "../core/security.js";
import { museum } from "../data/musee.js";
import { profile } from "../data/profile.js";

const { hall, rouge, expo } = museum;
const p = (texte, classe = "") => `<p${classe && ` class="${classe}"`}>${esc(texte)}</p>`;
const notice = ({ title, text }) => [title, p(text)];

/** Pour chaque panneau : titre, corps. La salle, elle, se lit sur le panneau, qui reste en vue. */
const TEXTES = {
  PANEL_profil: () => [profile.fullName,
    p(profile.role, "feuille__sous") + p(profile.intro) + p(`${profile.location}. ${profile.availability.label}.`, "feuille__note")],
  PANEL_demarche: () => [hall.approach, profile.approach.map((a) => `<h3>${esc(a.title)}</h3>${p(a.text)}`).join("")],
  PANEL_parcours: () => [hall.journey, profile.timeline.map((b) => `<h3>${esc(b.tense)}</h3>${b.items.map((i) => p(i.text)).join("")}`).join("")],
  PANEL_visite: () => [hall.guide, `<dl>${hall.controls.map(([geste, effet]) => `<div><dt>${esc(geste)}</dt><dd>${esc(effet)}</dd></div>`).join("")}</dl>`],
  PANEL_expo: () => [expo.title, p(expo.text) + p(expo.hint, "feuille__fort")],
  NOTICE_smartline: () => notice(rouge.notices.smartline),
  NOTICE_biblio: () => notice(rouge.notices.biblio),
};

export function createFeuille({ onClose }) {
  const el = document.createElement("section");
  el.className = "feuille";
  el.hidden = true;
  el.setAttribute("aria-labelledby", "feuille-titre");
  el.innerHTML = `
    <header class="feuille__tete">
      <h2 class="feuille__titre" id="feuille-titre"></h2>
      <button class="plaque-btn" type="button" aria-label="${L("Revenir à la visite (Échap)", "Back to the visit (Esc)")}">${icons.close}</button>
    </header>
    <div class="feuille__texte" tabindex="0" role="group" aria-labelledby="feuille-titre"></div>`;
  document.body.append(el);
  const [titre, bouton, texte] = [".feuille__titre", "button", ".feuille__texte"].map((s) => el.querySelector(s));
  bouton.addEventListener("click", () => onClose());
  let ouverte = false;

  return {
    /** Pose la feuille du panneau `id` s'il en a une et si l'écran est étroit ; sinon la range. */
    open(id) {
      const mise = miseEnPage();
      if (!TEXTES[id] || mise === "colonnes") { this.close(); return false; }
      const nouvelle = !ouverte || el.dataset.panneau !== id;
      ouverte = true;
      el.classList.toggle("is-cote", mise === "cote");
      if (nouvelle) {
        const [t, corps] = TEXTES[id]();
        el.dataset.panneau = id;
        titre.textContent = t;
        texte.innerHTML = corps;
        el.hidden = false;
        texte.scrollTop = 0;
        requestAnimationFrame(() => el.classList.toggle("is-open", ouverte));
        bouton.focus({ preventScroll: true });
      }
      return true;
    },
    close() {
      ouverte = false;
      el.classList.remove("is-open");
      setTimeout(() => { if (!ouverte) el.hidden = true; }, 280);
    },
    /** Bande que la feuille occupe, en pixels depuis le bas ou depuis la droite ; null si elle est rangée. */
    get place() {
      if (!ouverte) return null;
      return el.classList.contains("is-cote") ? { droite: innerWidth - el.offsetLeft } : { bas: innerHeight - el.offsetTop };
    },
  };
}
