/**
 * Choix du personnage, sur le billet d'entrée (ui/entrance.js) : six rôles, trois interprètes par rôle, ou « Au hasard ».
 * Les portraits (assets/img/visiteurs) s'affichent tout de suite ; quand les modèles arrivent, le personnage choisi prend vie sur
 * son présentoir. Ce petit rendu ne tourne que tant que le billet est à l'écran ; destroy() rend le contexte WebGL.
 */
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { coder, enPied, interprete, legende, PERSONNES, portrait, PUBLICS, ROLES } from "../data/distribution.js";
import { creerPresentoir } from "./presentoir.js";

const calme = matchMedia("(prefers-reduced-motion: reduce)");
const FACE = -0.42; // de trois quarts, comme sur les portraits
const [REPOS, TOUR] = [6.2, 3.2]; // secondes de face, puis le temps d'un tour complet

/**
 * @param {HTMLElement} host  conteneur (le balisage est créé dedans)
 * @param {{ model:number, seed:number, onChange?:(v:{model:number, seed:number})=>void }} opts
 */
export function createAvatarPicker(host, { model, seed, onChange }) {
  const variation = (seed >>> 5) & 0x7ff;
  let qui = Math.min(interprete({ model, seed }), PUBLICS - 1);
  // chaque rôle se présente sous les traits d'un de ses interprètes, pas toujours le même
  const visage = Array.from({ length: 6 }, () => Math.floor(Math.random() * 3));
  const role = () => PERSONNES[qui].role;
  visage[role()] = qui % 3;

  host.classList.add("avatar");
  host.innerHTML = `
    <button class="avatar__hasard" type="button" data-hasard>${icons.de}${L("Au hasard", "Surprise me")}</button>
    <div class="avatar__scene">
      <img class="avatar__pied" data-pied alt="" width="200" height="340">
      <canvas class="avatar__preview" data-preview aria-hidden="true"></canvas>
    </div>
    <div class="avatar__roles" role="radiogroup" aria-label="${L("Personnage", "Character")}">
      ${ROLES.slice(0, 6).map((nom, r) => `
        <label class="avatar__choix">
          <input type="radio" name="avatar-role" value="${r}">
          <img alt="" data-role="${r}" width="96" height="96">
          <span>${nom}</span>
        </label>`).join("")}
    </div>
    <div class="avatar__gens" role="radiogroup" aria-label="${L("Qui l'incarne", "Who plays the part")}">
      ${[0, 1, 2].map((v) => `
        <label class="avatar__choix">
          <input type="radio" name="avatar-qui" value="${v}">
          <img alt="" data-qui="${v}" width="96" height="96">
          <span></span>
        </label>`).join("")}
    </div>
    <p class="sr-only" aria-live="polite" data-dire></p>`;
  const $ = (s) => host.querySelector(s);
  const pied = $("[data-pied]");
  const canvas = $("[data-preview]");

  let fabrique = null, scene = null, figure = null;
  let raf = 0, avant = 0, t = 0, salut = 0, vivant = true;

  function peindre() {
    const r = role();
    host.querySelectorAll("[data-role]").forEach((img) => { const s = portrait(+img.dataset.role * 3 + visage[+img.dataset.role]); if (img.getAttribute("src") !== s) img.src = s; });
    host.querySelectorAll("[name=avatar-role]").forEach((i) => { i.checked = +i.value === r; });
    host.querySelectorAll("[name=avatar-qui]").forEach((i) => {
      const p = PERSONNES[r * 3 + +i.value];
      i.checked = p.indice === qui;
      const img = i.nextElementSibling;
      if (img.getAttribute("src") !== portrait(p.indice)) img.src = portrait(p.indice);
      img.nextElementSibling.textContent = p.nom;
    });
    pied.src = enPied(qui);
  }
  function choisir(indice, { dire = false } = {}) {
    if (indice === qui) return;
    qui = indice;
    visage[role()] = qui % 3;
    peindre();
    presenter();
    if (dire) $("[data-dire]").textContent = legende(qui);
    onChange?.(valeur());
  }
  const valeur = () => coder(qui, variation);

  /* Aperçu vivant ---------------------------------------------------------- */
  function presenter() {
    if (!scene) return;
    host.classList.remove("is-vivant");
    if (figure) { scene.plateau.remove(figure.root); figure.dispose(); }
    figure = fabrique(qui);
    scene.plateau.add(figure.root);
    t = 0;
    salut = 0.5;
    if (calme.matches) figure.promesse.then(() => vivant && image(0));
  }
  function image(dt) {
    t += dt;
    const phase = t % (REPOS + TOUR) - REPOS;
    const k = phase > 0 ? phase / TOUR : 0;
    const tour = Math.PI * 2 * k * k * (3 - 2 * k);
    scene.plateau.rotation.y = FACE + tour;
    // il salue de son geste à lui, puis suit le visiteur des yeux tant qu'il lui fait face
    const face = tour < 0.9 || tour > 5.4 ? Math.atan2(Math.sin(-FACE - tour), Math.cos(FACE + tour)) : 0;
    figure.jouer(dt, t, { mode: "observe", vitesse: 0, tourne: 0, temps: t, parle: false, signature: t > salut && t < salut + 3.6, lacet: Math.max(-0.7, Math.min(0.7, face)), tangage: 0 });
    scene.dessiner();
    if (figure.pret) host.classList.add("is-vivant");
  }
  function boucle(ms) {
    if (!vivant || !scene) return;
    const dt = Math.min(0.05, (ms - (avant || ms)) / 1000);
    avant = ms;
    // caché par la version texte, il attend
    if (!document.documentElement.classList.contains("show-texte")) image(dt);
    raf = requestAnimationFrame(boucle);
  }

  host.addEventListener("change", (e) => {
    if (e.target.name === "avatar-role") choisir(+e.target.value * 3 + visage[+e.target.value]);
    if (e.target.name === "avatar-qui") choisir(role() * 3 + +e.target.value);
  });
  $("[data-hasard]").addEventListener("click", () => choisir((qui + 1 + Math.floor(Math.random() * (PUBLICS - 1))) % PUBLICS, { dire: true }));
  peindre();

  return {
    get value() { return valeur(); },
    /** Modèles chargés : le personnage choisi s'anime. Sans WebGL ni modèles, son portrait suffit. */
    attach(fn) {
      if (!fn || scene || !vivant) return;
      fabrique = fn;
      try {
        scene = creerPresentoir(canvas, { largeur: canvas.clientWidth || 120, hauteur: canvas.clientHeight || 204 });
      } catch (err) {
        console.warn("Aperçu du personnage indisponible, le portrait reste affiché", err);
        return;
      }
      presenter();
      if (!calme.matches) raf = requestAnimationFrame(boucle);
    },
    destroy() {
      vivant = false;
      cancelAnimationFrame(raf);
      figure?.dispose();
      scene?.dispose();
      figure = scene = null;
    },
  };
}
