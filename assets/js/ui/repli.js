/**
 * Replis : le musée ne laisse jamais un écran noir sans explication.
 * - panne avant l'ouverture : la version texte s'affiche, avec la raison et un bouton pour réessayer ;
 * - image interrompue en cours de visite (carte graphique, erreur) : un feuillet propose de reprendre au même endroit.
 */
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";

/** Affiche la version texte, avec un bandeau qui dit ce qui s'est passé. */
export function replierEnTexte(raison) {
  document.documentElement.classList.add("no-webgl");
  document.querySelector(".hud")?.remove();
  const page = document.querySelector("#texte");
  if (!page || page.querySelector(".repli")) return;
  const b = document.createElement("div");
  b.className = "repli";
  b.setAttribute("role", "status");
  const p = document.createElement("p");
  p.textContent = raison;
  const a = document.createElement("button");
  a.type = "button";
  a.textContent = L("Réessayer la visite en 3D", "Try the 3D visit again");
  a.addEventListener("click", () => location.reload());
  b.append(p, a);
  page.prepend(b);
}

export const RAISONS = {
  webgl: L("La visite en 3D a besoin de WebGL, que ce navigateur ne propose pas ou a désactivé. Voici le musée en version texte.", "The 3D visit needs WebGL, which this browser does not offer or has turned off. Here is the text version of the museum."),
  chargement: L("Le bâtiment n'a pas pu être chargé, sans doute à cause de la connexion. Voici le musée en version texte.", "The building could not be loaded, most likely because of the connection. Here is the text version of the museum."),
  panne: L("La visite en 3D s'est arrêtée au démarrage. Voici le musée en version texte.", "The 3D visit stopped while starting. Here is the text version of the museum."),
};

export const COUPURES = {
  carte: L("La carte graphique a libéré la scène.", "The graphics card released the scene."),
  erreur: L("Une erreur a arrêté l'image.", "An error stopped the picture."),
};

/** Feuillet affiché quand l'image s'arrête en cours de visite. `reprendre` recharge au même endroit. */
export function proposerReprise(coupure, reprendre) {
  if (document.querySelector(".modal--reprise")) return;
  const m = document.createElement("div");
  m.className = "modal modal--reprise is-open";
  m.innerHTML = `
    <div class="modal__scrim"></div>
    <section class="modal__card" role="alertdialog" aria-modal="true" aria-labelledby="reprise-titre" aria-describedby="reprise-texte">
      <h2 class="modal__title" id="reprise-titre">${L("L'image s'est interrompue", "The picture was interrupted")}</h2>
      <p class="modal__lead" id="reprise-texte">${coupure} ${L("Votre billet est gardé : la visite reprend là où vous étiez.", "Your ticket is kept: the visit resumes where you were.")}</p>
      <div class="ticket-form__foot">
        <a class="btn btn--ghost" href="#texte">${L("Lire la version texte", "Read the text version")}</a>
        <button class="btn btn--primary" type="button">${icons.reset}${L("Reprendre la visite", "Resume the visit")}</button>
      </div>
    </section>`;
  document.body.append(m);
  const b = m.querySelector("button");
  b.addEventListener("click", reprendre);
  b.focus();
}
