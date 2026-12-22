/**
 * Billet d'entrée, sur l'écran d'accueil : pseudo, personnage, tenue, visite en ligne.
 * Se remplit pendant le chargement ; « Entrer dans le musée » lance l'arrivée (et sert de premier geste
 * pour le son et le verrouillage de la souris). Le choix est gardé (data/moi.js) et prérempli ensuite.
 */
import { L } from "../core/i18n.js";
import { checkPseudo, tidyPseudo, PSEUDO_MAX, PSEUDO_REASONS } from "../core/pseudo.js";
import { moi } from "../data/moi.js";
import { createAvatarPicker } from "./avatar-picker.js";

export function createEntrance({ modelCount = 4, onSubmit = null } = {}) {
  const start = document.querySelector("[data-start]");
  const me = moi.get();
  const form = document.createElement("form");
  form.className = "entree";
  form.noValidate = true;
  form.innerHTML = `
    <h2 class="entree__titre">${L("Votre billet d'entrée", "Your entry ticket")}</h2>
    <div class="field">
      <label for="entree-pseudo">${L("Votre pseudo", "Your nickname")}</label>
      <input id="entree-pseudo" name="pseudo" maxlength="${PSEUDO_MAX}" spellcheck="false" autocapitalize="words" autocomplete="nickname" placeholder="${L("Visiteur", "Visitor")}" value="">
      <p class="field__error" aria-live="polite"></p>
    </div>
    <fieldset class="entree__avatar"><legend>${L("Votre personnage", "Your character")}</legend><div data-avatar></div></fieldset>
    <label class="entree__online"><input type="checkbox" name="online"><span>${L("Visite en ligne : voir les autres visiteurs en direct (ils verront votre pseudo et votre personnage)", "Online visit: see other visitors live (they will see your nickname and character)")}</span></label>
    <div class="entree__souche"><button class="btn btn--primary entree__go" type="submit" disabled>${L("Le musée se prépare", "The museum is getting ready")}</button></div>`;
  form.elements.pseudo.value = me.name;
  form.elements.online.checked = me.online;
  start.append(form);
  start.classList.add("has-entree");

  const picker = createAvatarPicker(form.querySelector("[data-avatar]"), {
    model: me.model, seed: me.seed, modelCount, randomSeed: moi.randomSeed,
  });

  let resolve;
  const done = new Promise((r) => (resolve = r));
  const err = form.querySelector(".field__error");
  // pseudo vide : « Visiteur » ; sinon les règles communes au site et au serveur (core/pseudo.js)
  const pseudoError = (raw) => {
    if (!tidyPseudo(raw)) return "";
    const r = checkPseudo(raw);
    return r.ok ? "" : L(...PSEUDO_REASONS[r.reason]);
  };
  const showError = (msg) => {
    err.textContent = msg;
    form.elements.pseudo.setAttribute("aria-invalid", String(Boolean(msg)));
  };
  // retour pendant la saisie, une fois que la personne s'arrête de taper
  let typing = 0;
  form.elements.pseudo.addEventListener("input", () => {
    clearTimeout(typing);
    typing = setTimeout(() => showError(pseudoError(form.elements.pseudo.value)), 450);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const go = form.querySelector(".entree__go");
    if (go.disabled) return;
    const msg = pseudoError(form.elements.pseudo.value);
    showError(msg);
    if (msg) return form.elements.pseudo.focus();
    const name = tidyPseudo(form.elements.pseudo.value);
    const { model, seed } = picker.value;
    const profile = moi.set({ name, model, seed, online: form.elements.online.checked });
    onSubmit?.(profile);
    go.disabled = true;
    form.classList.add("is-sent");
    picker.destroy();
    resolve(profile);
  });

  return {
    /** Modèles chargés : l'aperçu 3D et les portraits apparaissent. */
    attach: (figure) => picker.attach(figure),
    /** Musée prêt : le bouton d'entrée s'active. */
    ready() {
      const go = form.querySelector(".entree__go");
      go.disabled = false;
      go.textContent = L("Entrer dans le musée", "Enter the museum");
      if (!form.elements.pseudo.value) form.elements.pseudo.focus({ preventScroll: true });
      else go.focus({ preventScroll: true });
    },
    /** Reprise après changement de langue : pas de billet à remplir. */
    skip() {
      picker.destroy();
      form.remove();
      start.classList.remove("has-entree");
      resolve(moi.get());
    },
    done,
  };
}
