/**
 * Guide de visite (HUD) minimaliste : salle courante, viseur, indication contextuelle,
 * carte du musée (M), aide, joystick tactile, fondu de téléportation et écran d'entrée.
 * L'essentiel de l'interface vit dans le décor ; le HUD reste en retrait.
 */
import { L, LANG } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { rooms, roomOrder } from "../data/rooms.js";
import { drawMap, regionAt } from "../ui/map.js";

export function createHUD({ plan, onEnter, onTeleport, onMapOpen, onMapClose }) {
  const root = document.createElement("div");
  root.className = "hud";
  root.innerHTML = `
    <div class="hud-room" aria-live="polite">
      <span class="hud-room__num mono" data-num></span>
      <div><p class="hud-room__name" data-name></p><p class="hud-room__sub" data-sub></p></div>
    </div>
    <div class="hud-cross" aria-hidden="true"></div>
    <p class="hud-hint" data-hint aria-live="polite"></p>
    <p class="hud-online mono" data-online hidden title="${L("Visiteurs connectés en même temps que vous", "Visitors connected at the same time as you")}"><i aria-hidden="true"></i><span data-online-n>1</span>&nbsp;${L("en ligne", "online")}</p>
    <p class="hud-sheep mono" data-sheep aria-live="polite" title="${L("Moutons dorés trouvés", "Golden sheep found")}">${icons.sheep}<span data-sheep-n>0</span><span class="hud-sheep__of">/ 10</span></p>
    <button class="hud-time" data-act="cycle" aria-label="${L("Cycle du jour : changer d'aperçu", "Daylight cycle: change preview")}">
      <span class="hud-time__icon" data-time-icon aria-hidden="true"></span>
      <span class="hud-time__label" data-time-label></span>
      <span class="hud-time__clock mono" data-time-clock></span>
    </button>
    <nav class="hud-actions" aria-label="${L("Guide de visite", "Visitor guide")}">
      <button class="hud-btn hud-btn--icon hud-btn--lang" data-act="lang" lang="${LANG === "en" ? "fr" : "en"}" aria-label="${L("English version", "Version française")}">${LANG === "en" ? "FR" : "EN"}</button>
      <button class="hud-btn hud-btn--icon" data-act="sound" aria-pressed="false" aria-label="${L("Couper le son", "Mute sound")}">${icons.sound}</button>
      <button class="hud-btn hud-btn--go" data-act="go" aria-expanded="false" aria-controls="hud-go">${icons.tour}<span>${L("Aller à", "Go to")}</span><kbd>G</kbd></button>
      <button class="hud-btn" data-act="map" aria-keyshortcuts="M">${icons.plan}<span>${L("Carte", "Map")}</span><kbd>M</kbd></button>
      <button class="hud-btn hud-btn--help" data-act="help" aria-expanded="false" aria-controls="hud-help">?<span class="sr-only">${L("Commandes", "Controls")}</span></button>
    </nav>
    <div class="hud-go" id="hud-go" hidden>
      <p class="hud-go__head">${L("Se rendre directement", "Go straight to")}</p>
      <ul class="hud-go__list">
        <li><button type="button" data-go="rouge"><b>${L("Projets", "Projects")}</b><span>${L("Grande Salle Rouge", "Grand Red Gallery")}</span><kbd>2</kbd></button></li>
        <li><button type="button" data-go="expo"><b>${L("Galerie", "Gallery")}</b><span>${L("Dessins et peintures", "Drawings and paintings")}</span><kbd>3</kbd></button></li>
        <li><button type="button" data-go="boutique"><b>${L("Contact", "Contact")}</b><span>${L("Boutique, billet, livre d'or", "Shop, ticket, guestbook")}</span><kbd>4</kbd></button></li>
        <li><button type="button" data-go="hall"><b>${L("Accueil", "Welcome")}</b><span>${L("Hall d'entrée, profil", "Entrance hall, profile")}</span><kbd>1</kbd></button></li>
      </ul>
      <div class="hud-go__more">
        <button type="button" data-go="tour">${icons.tour}<span>${L("Visite guidée pas à pas", "Step-by-step guided tour")}</span></button>
        <a href="#texte" data-go="texte">${icons.livre}<span>${L("Version texte", "Text version")}</span></a>
      </div>
    </div>
    <div class="hud-help" id="hud-help" hidden>
      <h2>${L("Commandes", "Controls")}</h2>
      <dl>
        <div><dt>${L("Z Q S D ou W A S D", "Z Q S D or W A S D")}</dt><dd>${L("Marcher, Maj pour presser le pas", "Walk, Shift to speed up")}</dd></div>
        <div><dt>${L("Souris", "Mouse")}</dt><dd>${L("Regarder (clic dans la scène pour la verrouiller)", "Look around (click the scene to lock the mouse)")}</dd></div>
        <div><dt>${L("Clic", "Click")}</dt><dd>${L("Examiner, lire, ouvrir ; viser le sol : s'y rendre à pied", "Examine, read, open; aim at the floor: walk there")}</dd></div>
        <div><dt>G</dt><dd>${L("Aller à un espace, visite guidée, version texte", "Go to a space, guided tour, text version")}</dd></div>
        <div><dt>${L("M, puis 1 à 5", "M, then 1 to 5")}</dt><dd>${L("Carte du musée, aller à une salle", "Museum map, go to a room")}</dd></div>
        <div><dt>${L("Heure, en haut", "Time, at the top")}</dt><dd>${L("Aperçu de l'aube, du jour, du crépuscule et de la nuit, puis retour à l'heure réelle", "Preview dawn, day, dusk and night, then back to real time")}</dd></div>
        <div><dt>${L("Devant une œuvre", "In front of a work")}</dt><dd>${L("Survolez les étiquettes, glissez la souris pour explorer, molette pour zoomer", "Hover the labels, drag the mouse to explore, scroll to zoom")}</dd></div>
        <div><dt>${L("Un visiteur", "A visitor")}</dt><dd>${L("Clic pour l'écouter : il répète son commentaire", "Click to listen: they repeat their comment")}</dd></div>
        <div><dt>${L("Échap", "Esc")}</dt><dd>${L("Libérer la souris, revenir", "Release the mouse, go back")}</dd></div>
        <div class="touch-only"><dt>${L("Tactile", "Touch")}</dt><dd>${L("Pouce gauche pour marcher, glisser pour regarder, toucher pour examiner", "Left thumb to walk, swipe to look, tap to examine")}</dd></div>
      </dl>
    </div>
    <div class="hud-stick" aria-hidden="true"><span></span></div>
    <div class="hud-fade" aria-hidden="true"></div>
    <p class="hud-toast" role="status"></p>`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s);

  /* Arrivée : chargement muséal, puis la cinématique enchaîne sans bouton ------ */
  const start = document.querySelector("[data-start]");
  const temple = start.querySelector("[data-temple]");
  const status = start.querySelector("[data-status]");
  const STEPS = [
    [0, L("On allume les lustres…", "Lighting the chandeliers…")],
    [0.3, L("On dépoussière les cadres…", "Dusting the frames…")],
    [0.6, L("Les gardiens prennent leur poste…", "The guards are taking their posts…")],
    [0.9, L("On accorde la lumière du jour…", "Tuning the daylight…")],
    [1, L("Les portes s'ouvrent.", "The doors are opening.")],
  ];
  let shownStep = -1;

  /* Carte ----------------------------------------------------------------- */
  const mapModal = document.createElement("div");
  mapModal.className = "modal modal--map";
  mapModal.hidden = true;
  mapModal.innerHTML = `
    <div class="modal__scrim" data-close></div>
    <section class="modal__card" role="dialog" aria-modal="true" aria-labelledby="map-title">
      <button class="icon-btn modal__close" data-close aria-label="${L("Fermer la carte (Échap)", "Close the map (Esc)")}">${icons.close}</button>
      <h2 class="sr-only" id="map-title">${L("Carte du musée", "Museum map")}</h2>
      <canvas class="map-canvas" width="1200" height="800" aria-hidden="true"></canvas>
      <ul class="map-rooms">${roomOrder.map((id) => `<li><button class="btn btn--ghost" data-room="${id}"><kbd>${rooms[id].key}</kbd>${rooms[id].name}</button></li>`).join("")}</ul>
    </section>`;
  document.body.append(mapModal);
  const mapCanvas = mapModal.querySelector("canvas");
  const mctx = mapCanvas.getContext("2d");
  let regions = [];
  let mapPlayer = null;
  let mapHover = null;
  const paintMap = () => (regions = drawMap(mctx, mapCanvas.width, mapCanvas.height, plan, { legend: false, player: mapPlayer, hover: mapHover }));
  const toCanvas = (e) => {
    const r = mapCanvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * mapCanvas.width, ((e.clientY - r.top) / r.height) * mapCanvas.height];
  };
  mapCanvas.addEventListener("pointermove", (e) => {
    const id = regionAt(regions, ...toCanvas(e));
    mapCanvas.style.cursor = id ? "pointer" : "";
    if (id !== mapHover) { mapHover = id; paintMap(); }
  });
  mapCanvas.addEventListener("click", (e) => {
    const id = regionAt(regions, ...toCanvas(e));
    if (id) { closeMap(); onTeleport(id); }
  });
  mapModal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) closeMap();
    const b = e.target.closest("[data-room]");
    if (b) { closeMap(); onTeleport(b.dataset.room); }
  });
  function openMap(player) {
    mapPlayer = player;
    mapHover = null;
    paintMap();
    mapModal.hidden = false;
    requestAnimationFrame(() => mapModal.classList.add("is-open"));
    mapModal.querySelector("[data-room]").focus({ preventScroll: true });
    onMapOpen();
  }
  function closeMap() {
    if (mapModal.hidden) return;
    mapModal.classList.remove("is-open");
    setTimeout(() => (mapModal.hidden = true), 280);
    onMapClose();
  }

  /* Boutons --------------------------------------------------------------- */
  const help = $("#hud-help");
  const helpBtn = $("[data-act=help]");
  const go = $("#hud-go");
  const goBtn = $("[data-act=go]");
  const setGo = (open) => {
    go.hidden = !open;
    goBtn.setAttribute("aria-expanded", String(open));
    if (open) { help.hidden = true; helpBtn.setAttribute("aria-expanded", "false"); go.querySelector("button")?.focus({ preventScroll: true }); }
  };
  root.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]");
    if (g) {
      setGo(false);
      if (g.dataset.go === "texte") return; // lien #texte : la version texte s'ouvre d'elle-même
      e.preventDefault();
      api.requestGo?.(g.dataset.go);
      return;
    }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "go") setGo(go.hidden);
    if (b.dataset.act === "map") api.requestMap?.();
    if (b.dataset.act === "cycle") api.requestCycle?.();
    if (b.dataset.act === "sound") api.requestSound?.();
    if (b.dataset.act === "lang") api.requestLang?.();
    if (b.dataset.act === "help") {
      setGo(false);
      help.hidden = !help.hidden;
      helpBtn.setAttribute("aria-expanded", String(!help.hidden));
    }
  });

  /* Joystick tactile ------------------------------------------------------ */
  const stick = $(".hud-stick");
  const knob = stick.firstElementChild;
  const stickUI = {
    show(x, y) { stick.style.left = `${x}px`; stick.style.top = `${y}px`; stick.classList.add("is-on"); },
    move(dx, dy) { knob.style.transform = `translate(${dx}px, ${dy}px)`; },
    hide() { stick.classList.remove("is-on"); knob.style.transform = ""; },
  };

  const TIME_ICONS = {
    aube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6v3M5 10.5l1.6 1.4M19 10.5l-1.6 1.4"/></svg>',
    jour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>',
    crepuscule: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 9v3M9.5 6.5 12 9l2.5-2.5"/></svg>',
    nuit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  };
  let toastTimer = 0;
  const api = {
    requestCycle: null,
    /** Heure et phase du cycle solaire, en haut à droite. */
    setTime(info) {
      $("[data-time-icon]").innerHTML = TIME_ICONS[info.phase];
      $("[data-time-label]").textContent = info.preview ? L(`${info.label} (aperçu)`, `${info.label} (preview)`) : info.label;
      $("[data-time-clock]").textContent = info.time.toLocaleTimeString(LANG === "en" ? "en-GB" : "fr-FR", { hour: "2-digit", minute: "2-digit" });
      root.dataset.phase = info.phase;
    },
    toggleGo(open) { setGo(open ?? go.hidden); },
    get goOpen() { return !go.hidden; },
    showHelp() {
      help.hidden = false;
      helpBtn.setAttribute("aria-expanded", "true");
    },
    root,
    stickUI,
    requestMap: null,
    openMap,
    closeMap,
    get mapOpen() { return !mapModal.hidden; },
    progress(p) {
      temple.style.setProperty("--p", p.toFixed(3));
      const step = STEPS.reduce((k, [at], i) => (p >= at ? i : k), 0);
      if (step !== shownStep) {
        shownStep = step;
        status.textContent = STEPS[step][1];
      }
    },
    ready() {
      start.classList.add("is-ready");
    },
    /** Lève l'écran d'arrivée (la scène extérieure apparaît dessous). */
    reveal() {
      start.classList.add("is-gone");
      setTimeout(() => (start.hidden = true), 1200);
    },
    /** Fin de la cinématique : le HUD prend place, la visite est active. */
    enter() {
      root.classList.add("is-live");
      onEnter();
    },
    fail(message) {
      start.classList.add("is-error");
      start.querySelector("[data-status]").textContent = message;
    },
    setRoom(id) {
      const r = rooms[id];
      $("[data-num]").textContent = r.key;
      $("[data-name]").textContent = r.name;
      $("[data-sub]").textContent = r.subtitle;
      root.querySelector(".hud-room").classList.remove("is-flash");
      void root.offsetWidth;
      root.querySelector(".hud-room").classList.add("is-flash");
    },
    hint(text) {
      const el = $("[data-hint]");
      el.textContent = text ?? "";
      el.classList.toggle("is-on", Boolean(text));
    },
    setAiming(v) { root.classList.toggle("is-aiming", v); },
    setLocked(v) { root.classList.toggle("is-locked", v); },
    setInspecting(v) { root.classList.toggle("is-inspecting", v); },
    /** Bouton du son : pictogramme et libellé selon l'état. */
    setSound(muted) {
      const b = $("[data-act=sound]");
      b.innerHTML = muted ? icons.mute : icons.sound;
      b.setAttribute("aria-pressed", String(muted));
      b.setAttribute("aria-label", muted ? L("Rétablir le son", "Turn sound on") : L("Couper le son", "Mute sound"));
    },
    /** Pastille « n en ligne » (vous compris) ; masquée hors ligne. */
    setOnline(n, connected = true) {
      const el = $("[data-online]");
      el.hidden = !connected;
      el.querySelector("[data-online-n]").textContent = String(n);
    },
    /** Compteur discret des moutons dorés ; une pulsation à chaque trouvaille. */
    setSheep(count, total, pulse = false) {
      const el = $("[data-sheep]");
      el.querySelector("[data-sheep-n]").textContent = String(count);
      el.querySelector(".hud-sheep__of").textContent = `/ ${total}`;
      el.classList.toggle("is-found", count > 0);
      el.classList.toggle("is-done", count === total);
      if (pulse) { el.classList.remove("is-pulse"); void el.offsetWidth; el.classList.add("is-pulse"); }
    },
    toast(text) {
      const el = $(".hud-toast");
      el.textContent = text;
      el.classList.add("is-on");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove("is-on"), 2600);
    },
    /** Fondu au noir le temps d'un déplacement instantané. */
    fade(during) {
      const f = $(".hud-fade");
      f.classList.add("is-on");
      setTimeout(() => {
        during();
        requestAnimationFrame(() => f.classList.remove("is-on"));
      }, 260);
    },
  };
  return api;
}
