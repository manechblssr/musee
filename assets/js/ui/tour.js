/**
 * Visite guidée pas à pas : un bandeau en bas de l'écran, une étape par lieu.
 * Chaque étape conduit le visiteur (marche assistée), puis propose l'action du lieu
 * (examiner l'œuvre, ouvrir le livre d'or, écrire au conservateur…).
 * À la première arrivée, le bandeau invite à choisir : visite guidée ou visite libre.
 */
import { L } from "../core/i18n.js";

const SEEN = "musee:visite-guidee";

/**
 * @param {{ stops: Array<{id:string,title:string,text:string,action?:string}>,
 *           onGo:(stop, done:()=>void)=>void, onAction:(stop)=>void, onEnd?:()=>void }} o
 */
export function createTour({ stops, onGo, onAction, onEnd }) {
  const el = document.createElement("section");
  el.className = "tour";
  el.hidden = true;
  el.setAttribute("aria-label", L("Visite guidée", "Guided tour"));
  el.innerHTML = `
    <p class="tour__step mono" data-step aria-live="polite"></p>
    <h2 class="tour__title" data-title></h2>
    <p class="tour__text" data-text></p>
    <div class="tour__row">
      <button class="tour__btn" type="button" data-prev>${L("Précédent", "Previous")}</button>
      <button class="tour__btn tour__btn--main" type="button" data-act></button>
      <button class="tour__btn" type="button" data-next></button>
    </div>
    <button class="tour__close" type="button" data-close aria-label="${L("Quitter la visite guidée", "Leave the guided tour")}">×</button>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  const step = $("[data-step]");
  const title = $("[data-title]");
  const text = $("[data-text]");
  const prev = $("[data-prev]");
  const act = $("[data-act]");
  const next = $("[data-next]");

  let i = -1;
  let mode = "off"; // off | invite | tour
  let arrived = false;

  function render() {
    el.hidden = mode === "off";
    el.dataset.mode = mode;
    if (mode === "invite") {
      step.textContent = L("Bienvenue", "Welcome");
      title.textContent = L("Par où commencer ?", "Where to start?");
      text.textContent = L(
        `Suivez la visite guidée en ${stops.length} étapes : le pilote vous conduit d'une œuvre à l'autre. Ou explorez librement : cliquez dans la scène pour regarder, sur une œuvre pour l'examiner.`,
        `Follow the ${stops.length}-step guided tour: you are walked from one piece to the next. Or explore freely: click the scene to look around, a work to examine it.`,
      );
      prev.hidden = true;
      act.hidden = false;
      act.textContent = L("Commencer la visite guidée", "Start the guided tour");
      next.hidden = false;
      next.textContent = L("Explorer librement", "Explore freely");
      return;
    }
    if (mode !== "tour") return;
    const s = stops[i];
    step.textContent = arrived
      ? L(`Étape ${i + 1} sur ${stops.length}`, `Step ${i + 1} of ${stops.length}`)
      : L(`Étape ${i + 1} sur ${stops.length}, en chemin…`, `Step ${i + 1} of ${stops.length}, on the way…`);
    title.textContent = s.title;
    text.textContent = s.text;
    prev.hidden = i === 0;
    act.hidden = !s.action;
    act.textContent = s.action ?? "";
    act.disabled = !arrived;
    next.hidden = false;
    next.textContent = i === stops.length - 1 ? L("Terminer la visite", "Finish the tour") : L("Étape suivante", "Next step");
  }

  function go(k) {
    i = Math.max(0, Math.min(stops.length - 1, k));
    mode = "tour";
    arrived = false;
    render();
    const at = i;
    onGo(stops[i], () => {
      if (at !== i || mode !== "tour") return;
      arrived = true;
      render();
    });
  }

  function end() {
    mode = "off";
    i = -1;
    render();
    try { localStorage.setItem(SEEN, "1"); } catch { /* stockage indisponible : sans effet */ }
    onEnd?.();
  }

  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.matches("[data-close]")) return end();
    if (mode === "invite") {
      if (b.matches("[data-act]")) go(0);
      else if (b.matches("[data-next]")) end();
      return;
    }
    if (b.matches("[data-prev]")) go(i - 1);
    else if (b.matches("[data-next]")) (i === stops.length - 1 ? end() : go(i + 1));
    else if (b.matches("[data-act]") && arrived) onAction(stops[i]);
  });

  return {
    get active() { return mode === "tour"; },
    get visible() { return mode !== "off"; },
    /** Invitation de première visite (une seule fois par navigateur). */
    invite() {
      let seen = false;
      try { seen = localStorage.getItem(SEEN) === "1"; } catch { /* rien */ }
      if (seen || mode !== "off") return;
      mode = "invite";
      render();
    },
    start: () => go(0),
    /** Le visiteur a repris la main (touche, joystick) : la visite reste ouverte, l'étape attend. */
    interrupted() {
      if (mode !== "tour" || arrived) return;
      arrived = true;
      render();
    },
    end,
    hide(v) { el.classList.toggle("is-away", v); },
  };
}
