/**
 * Interface de visite. Le visiteur garde en main le billet rempli à l'accueil :
 * - haut-gauche : le billet, avec la salle courante et un poinçon par salle visitée (menu des salles : G) ;
 * - haut-droite : la plaque de service (plan M, langue, son, aide, accueil) ;
 * - centre      : un point ; l'œuvre visée est encadrée et son cartel se pose dessous (ui/halo.js) ;
 * - bas-gauche  : le petit plan, repliable ;
 * - bas-centre  : les consignes, qui s'effacent dès les premiers pas, et l'enseigne de la salle où l'on entre.
 * Ces éléments restent sur les bords : le centre de l'écran appartient aux œuvres.
 */
import { L, LANG } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { rooms, roomOrder } from "../data/rooms.js";
import { exhibits } from "../data/collection.js";
import { drawMap, drawMiniMap, regionAt } from "../ui/map.js";
import "../core/focus.js";

const KEY_WORKS = [
  ...exhibits.filter((e) => !e.reserved).map((e) => ({ id: e.id, title: e.title, room: e.room })),
  { id: "expo-salon", title: L("Galerie de dessins & peintures", "Drawing & painting gallery"), room: "expo", salon: true },
];

export function createHUD({ plan, onEnter, onTeleport, onMapOpen, onMapClose }) {
  const isCompact = matchMedia("(max-width: 48em), (pointer: coarse)").matches;
  let currentRoomId = "hall";
  let visitedWorks = new Set();

  const root = document.createElement("div");
  root.className = "hud";
  root.innerHTML = `
    <!-- Haut-gauche : le billet d'entrée. Souche (retour au portfolio), salle courante, cinq poinçons -->
    <header class="talon" aria-label="${L("Votre billet : salle actuelle", "Your ticket: current room")}">
      <span class="talon__fond" aria-hidden="true"></span>
      <a class="talon__souche" href="https://manech.fun/" aria-label="${L("Retour au portfolio manech.fun", "Back to the manech.fun portfolio")}" title="${L("Retour au portfolio", "Back to the portfolio")}">
        ${icons.arrowLeft}
      </a>
      <button class="talon__salle" type="button" data-act="go" aria-expanded="false" aria-controls="hud-go" title="${L("Changer de salle (G)", "Switch room (G)")}">
        <span class="talon__num" data-num>1</span>
        <span class="talon__nom"><span data-name></span></span>
        <span class="talon__chev" aria-hidden="true">${icons.chevronDown}</span>
        <span class="talon__trous" aria-hidden="true">${roomOrder.map((id) => `<i data-trou="${id}"></i>`).join("")}</span>
        <span class="sr-only" data-poincons></span>
      </button>
    </header>

    <!-- Haut-droite : plaque de service -->
    <nav class="plaque" aria-label="${L("Outils du musée", "Museum tools")}">
      <button class="plaque__outil" type="button" data-act="map" aria-keyshortcuts="M" aria-label="${L("Plan du musée (M)", "Museum plan (M)")}">
        ${icons.plan}<span>${L("Plan", "Map")}</span>
      </button>
      <button class="plaque__outil plaque__outil--large" type="button" data-act="lang" lang="${LANG === "en" ? "fr" : "en"}" title="${LANG === "en" ? "Passer en français" : "Switch to English"}" aria-label="${LANG === "en" ? "Version française" : "English version"}">
        <span class="plaque__langue">${LANG === "en" ? "FR" : "EN"}</span>
      </button>
      <button class="plaque__outil plaque__outil--large" type="button" data-act="sound" aria-pressed="false" aria-label="${L("Couper le son", "Mute sound")}">
        ${icons.sound}
      </button>
      <button class="plaque__outil plaque__outil--large" type="button" data-act="help" aria-expanded="false" aria-controls="hud-help" aria-label="${L("Aide et contrôles", "Controls help")}">
        ${icons.help}
      </button>
      <button class="plaque__outil" type="button" data-act="menu" aria-expanded="false" aria-controls="hud-menu" aria-label="${L("Accueil du musée : livre d'or, message, lumière, réglages", "Museum desk: guestbook, message, light, settings")}">
        ${icons.livre}<span>${L("Accueil", "Desk")}</span><i class="plaque__point" data-online-dot hidden aria-hidden="true"></i>
      </button>
    </nav>

    <!-- Popover Salles (G ou clic sur le badge salle) -->
    <div class="hud-pop hud-pop--left" id="hud-go" hidden>
      <div class="hud-pop__head">
        <span class="hud-pop__title">${L("Salles du musée", "Museum rooms")}</span>
        <span class="sans-tactile hud-pop__kicker">${L("Touches 1 à 5", "Keys 1 to 5")}</span>
      </div>
      <ul class="hud-pop__list" data-go-list>
        ${roomOrder.map((id) => `
          <li><button class="hud-pop__item" type="button" data-go="${id}">
            <span class="hud-pop__num">${rooms[id].key}</span>
            <span><b>${rooms[id].name}<em data-ici hidden>${L("vous êtes ici", "you are here")}</em></b><small>${rooms[id].subtitle}</small></span>
            <span class="hud-pop__vue" data-vue="${id}" hidden>${icons.check}<span class="sr-only">${L("visitée", "visited")}</span></span>
          </button></li>`).join("")}
      </ul>
      <div class="hud-pop__section">
        <button class="hud-pop__item" type="button" data-go="tour">
          ${icons.tour}<span><b>${L("Visite guidée", "Guided tour")}</b><small>${L("Parcours en 7 arrêts", "7-stop walkthrough")}</small></span><span></span>
        </button>
      </div>
    </div>

    <!-- Popover Infos / Livre d'or / Ambiance / Langue -->
    <div class="hud-pop hud-pop--right" id="hud-menu" hidden>
      <div class="hud-pop__head">
        <span class="hud-pop__title">${L("Accueil du musée", "Museum desk")}</span>
        <span class="hud-pop__kicker" data-menu-clock></span>
      </div>
      <div class="hud-pop__list">
        <button class="hud-pop__item" type="button" data-act="guestbook">
          ${icons.livre}<span><b>${L("Livre d'or", "Guestbook")}</b><small>${L("Lire ou laisser un mot", "Read or sign a note")}</small></span><span></span>
        </button>
        <button class="hud-pop__item" type="button" data-act="ticket">
          ${icons.ticket}<span><b>${L("Écrire au conservateur", "Write to the curator")}</b><small>${L("Contact & propositions", "Contact & inquiries")}</small></span><span></span>
        </button>
        <button class="hud-pop__item" type="button" data-act="cycle">
          <span data-time-icon aria-hidden="true">${icons.sun}</span>
          <span><b data-time-label>${L("Lumière du jour", "Daylight")}</b><small>${L("Changer d'heure (aube, jour, soir, nuit)", "Preview dawn, day, dusk, night")}</small></span>
          <span class="hud-pop__val" data-time-clock></span>
        </button>
      </div>
      <div class="hud-pop__section compact-only">
        <button class="hud-pop__item" type="button" data-act="sound">
          <span data-sound-icon aria-hidden="true">${icons.sound}</span><span data-sound-label>${L("Couper le son", "Mute sound")}</span><span></span>
        </button>
        <button class="hud-pop__item" type="button" data-act="help">
          ${icons.help}<span>${L("Comment se déplacer", "How to move around")}</span><span></span>
        </button>
      </div>
      <div class="hud-pop__section">
        <button class="hud-pop__item" type="button" data-act="lang" lang="${LANG === "en" ? "fr" : "en"}">
          ${icons.compass}<span>${LANG === "en" ? "Version française" : "English version"}</span><kbd>${LANG === "en" ? "FR" : "EN"}</kbd>
        </button>
        <a class="hud-pop__item" href="#texte" data-go="texte">
          ${icons.info}<span>${L("Version texte accessible", "Accessible text version")}</span><span></span>
        </a>
      </div>
      <div class="hud-pop__meta">
        <span class="hud-pill-stat" data-sheep title="${L("Moutons dorés cachés", "Hidden golden sheep")}">${icons.sheep}<span><span data-sheep-n>0</span><span class="hud-sheep__of">/10</span> ${L("moutons", "sheep")}</span></span>
        <span class="hud-pill-stat" data-online hidden><i aria-hidden="true"></i><span data-online-n>1</span>&nbsp;${L("en ligne", "online")}</span>
        <span class="hud-pill-stat" data-visited-pill>${icons.check}<span><span data-visited-n>0</span>/${KEY_WORKS.length} ${L("œuvres vues", "works seen")}</span></span>
      </div>
    </div>

    <!-- Popover Aide contrôles -->
    <div class="hud-pop hud-pop--right hud-help" id="hud-help" hidden>
      <div class="hud-pop__head">
        <span class="hud-pop__title">${L("Contrôles", "Controls")}</span>
        <button class="hud-pop__fermer" type="button" data-act="help" aria-label="${L("Fermer l'aide", "Close help")}">${icons.close}</button>
      </div>
      <dl>
        <div><dt>${L("<kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd>", "<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>")}</dt><dd>${L("Marcher (ou les flèches). Maj pour presser le pas.", "Walk (or the arrows). Shift to hurry.")}</dd></div>
        <div><dt>${L("Souris", "Mouse")}</dt><dd>${L("Un clic dans la scène pour regarder autour de soi.", "Click the scene to look around.")}</dd></div>
        <div><dt>${L("Clic", "Click")}</dt><dd>${L("Examiner une œuvre, ou marcher jusqu'au point visé au sol.", "Examine a work, or walk to the spot on the floor.")}</dd></div>
        <div><dt>${L("<kbd>A</kbd><kbd>E</kbd>", "<kbd>Q</kbd><kbd>E</kbd>")}</dt><dd>${L("Au clavier seul : tourner la tête à gauche, à droite.", "Keyboard only: turn left, turn right.")}</dd></div>
        <div><dt><kbd>${L("Entrée", "Enter")}</kbd></dt><dd>${L("Au clavier seul : examiner ce qui est devant vous.", "Keyboard only: examine what is in front of you.")}</dd></div>
        <div><dt><kbd>M</kbd><kbd>G</kbd></dt><dd>${L("Ouvrir le plan, ouvrir la liste des salles.", "Open the plan, open the room list.")}</dd></div>
        <div><dt><kbd>1</kbd> ${L("à", "to")} <kbd>5</kbd></dt><dd>${L("Aller directement à une salle.", "Go straight to a room.")}</dd></div>
        <div><dt><kbd>${L("Échap", "Esc")}</kbd></dt><dd>${L("Libérer la souris ou fermer un panneau.", "Release the mouse or close a panel.")}</dd></div>
        <div class="touch-only"><dt>${L("Marcher", "Walk")}</dt><dd>${L("Pouce gauche posé sur l'écran, puis glissé vers où aller.", "Left thumb on the screen, then slide where you want to go.")}</dd></div>
        <div class="touch-only"><dt>${L("Regarder", "Look")}</dt><dd>${L("Glisser un doigt sur la moitié droite.", "Slide a finger on the right half.")}</dd></div>
        <div class="touch-only"><dt>${L("Examiner", "Examine")}</dt><dd>${L("Toucher une œuvre ; toucher le sol pour s'y rendre.", "Tap a work; tap the floor to walk there.")}</dd></div>
      </dl>
    </div>

    <!-- Centre : réticule minimaliste -->
    <div class="hud-cross" aria-hidden="true"></div>
    <p class="hud-hint" data-hint aria-live="polite"></p>

    <!-- Enseigne : le nom de la salle, peint en grand, au moment où l'on y entre -->
    <p class="enseigne" data-enseigne aria-hidden="true"><span data-enseigne-num></span><b data-enseigne-nom></b><small data-enseigne-sous></small></p>
    <p class="sr-only" data-annonce aria-live="polite"></p>

    <!-- Bas-gauche : mini-carte architecturale repliable -->
    <div class="hud-bl">
      <div class="hud-mini" data-mini-box ${isCompact ? "hidden" : ""}>
        <div class="hud-mini__head">
          <span class="hud-mini__label">${L("Plan", "Map")}</span>
          <span class="hud-mini__btns">
            <button class="hud-mini__btn" type="button" data-act="map" aria-label="${L("Agrandir le plan (M)", "Expand plan (M)")}">${icons.expand}</button>
            <button class="hud-mini__btn" type="button" data-act="mini-hide" aria-label="${L("Masquer la mini-carte", "Hide mini-map")}">${icons.minus}</button>
          </span>
        </div>
        <canvas class="hud-mini__canvas" width="416" height="288" data-mini-canvas title="${L("Ouvrir le grand plan (M)", "Open full plan (M)")}"></canvas>
      </div>
      <button class="hud-mini-toggle" type="button" data-act="mini-show" ${isCompact ? "" : "hidden"} aria-label="${L("Afficher la mini-carte", "Show mini-map")}">
        ${icons.plan}<span>${L("Plan", "Map")}</span>
      </button>
    </div>

    <!-- Bas-centre : aide contrôles non intrusive (s'estompe à la marche) -->
    <p class="hud-controls hud-controls--desk" data-controls-desk aria-hidden="true">
      <span><kbd>${L("Z", "W")}</kbd><kbd>${L("Q", "A")}</kbd><kbd>S</kbd><kbd>D</kbd> ${L("marcher", "walk")}</span>
      <span>${icons.souris} ${L("cliquer pour regarder", "click to look")}</span>
      <span>${icons.inspect} ${L("cliquer une œuvre pour l'examiner", "click a work to examine it")}</span>
    </p>
    <p class="hud-controls hud-controls--touch" data-controls-touch aria-hidden="true">
      <span>${L("Pouce gauche : marcher", "Left thumb: walk")}</span>
      <span>${L("Glisser à droite : regarder", "Swipe right side: look")}</span>
    </p>

    <div class="hud-stick" aria-hidden="true"><span></span></div>
    <div class="hud-fade" aria-hidden="true"></div>
    <p class="hud-toast" role="status"></p>`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s);

  /* Écran de chargement --------------------------------------------------- */
  const start = document.querySelector("[data-start]");
  const status = start.querySelector("[data-status]");
  const progEl = start.querySelector("[data-progress]");
  const progFill = start.querySelector("[data-progress-fill]");
  const progPct = start.querySelector("[data-progress-pct]");
  const STEPS = [
    [0, L("On allume les lustres…", "Lighting the chandeliers…")],
    [0.3, L("On prépare les salles…", "Preparing the galleries…")],
    [0.6, L("On accroche les œuvres…", "Hanging the artworks…")],
    [0.9, L("On accorde la lumière du jour…", "Tuning the daylight…")],
    [1, L("Les portes s'ouvrent.", "The doors are opening.")],
  ];
  let shownStep = -1;

  /* Mini-carte temps réel ------------------------------------------------- */
  const miniBox = $("[data-mini-box]");
  const miniToggle = $("[data-act=mini-show]");
  const miniCanvas = $("[data-mini-canvas]");
  const miniCtx = miniCanvas.getContext("2d");
  let lastPlayer = { x: 0, z: 5.6, yaw: 0 };

  function paintMini() {
    if (miniBox.hidden) return;
    drawMiniMap(miniCtx, miniCanvas.width, miniCanvas.height, plan, {
      player: lastPlayer,
      currentRoom: currentRoomId,
      visited: visitedWorks,
    });
  }
  miniCanvas.addEventListener("click", () => api.requestMap?.());

  /* Grand plan architectural interactif (M) ------------------------------- */
  const mapModal = document.createElement("div");
  mapModal.className = "modal modal--map";
  mapModal.hidden = true;
  mapModal.innerHTML = `
    <div class="modal__scrim" data-close></div>
    <section class="modal__card" role="dialog" aria-modal="true" aria-labelledby="map-title">
      <button class="icon-btn modal__close" type="button" data-close aria-label="${L("Fermer le plan (Échap)", "Close plan (Esc)")}">${icons.close}</button>
      <header class="map-head">
        <div>
          <h2 class="map-head__title" id="map-title">${L("Plan du musée", "Museum floor plan")}</h2>
          <p class="map-head__sub">${L("Choisissez une salle, sur le plan ou dans la liste, pour vous y rendre.", "Pick a room, on the plan or in the list, to go there.")}</p>
        </div>
        <div class="map-legend" aria-label="${L("Légende", "Legend")}">
          <span class="map-legend__item"><i class="map-legend__dot map-legend__dot--you"></i>${L("Vous", "You")}</span>
          <span class="map-legend__item"><i class="map-legend__dot map-legend__dot--todo"></i>${L("À découvrir", "To discover")}</span>
          <span class="map-legend__item"><i class="map-legend__dot map-legend__dot--done"></i>${L("Consultée", "Visited")}</span>
        </div>
      </header>
      <div class="map-layout">
        <div class="map-stage">
          <canvas class="map-canvas" width="1160" height="1200" aria-hidden="true"></canvas>
        </div>
        <aside class="map-sidebar">
          <p class="map-sidebar__kicker">${L("Salles", "Rooms")}</p>
          <ul class="map-rooms" data-map-rooms>
            ${roomOrder.map((id) => `
              <li><button class="map-room-btn" type="button" data-room="${id}">
                <span class="map-room-btn__num" aria-hidden="true">${rooms[id].key}</span>
                <span><span class="map-room-btn__name">${rooms[id].name}<em data-ici hidden>${L("vous êtes ici", "you are here")}</em></span><span class="map-room-btn__sub">${rooms[id].subtitle}</span></span>
              </button></li>`).join("")}
          </ul>
          <div class="map-works">
            <p class="map-sidebar__kicker" data-map-works-title>${L("Œuvres clés", "Key works")}</p>
            <ul class="map-works__list" data-map-works></ul>
          </div>
        </aside>
      </div>
    </section>`;
  document.body.append(mapModal);

  const mapCanvas = mapModal.querySelector("canvas");
  const mctx = mapCanvas.getContext("2d");
  const mapWorksEl = mapModal.querySelector("[data-map-works]");
  const mapWorksTitle = mapModal.querySelector("[data-map-works-title]");
  let regions = [];
  let mapPlayer = null;
  let mapHover = null;

  const isWorkVisited = (w) => (w.salon ? [...visitedWorks].some((id) => String(id).startsWith("g:")) : visitedWorks.has(w.id));

  function updateVisitedUI() {
    const count = KEY_WORKS.filter(isWorkVisited).length;
    const pillN = $("[data-visited-n]");
    if (pillN) pillN.textContent = String(count);
    const pill = $("[data-visited-pill]");
    if (pill) pill.classList.toggle("is-done", count === KEY_WORKS.length);
    if (mapWorksTitle) {
      mapWorksTitle.textContent = L(`Œuvres clés, ${count} ${count > 1 ? "vues" : "vue"} sur ${KEY_WORKS.length}`, `Key works, ${count} of ${KEY_WORKS.length} seen`);
    }
    if (mapWorksEl) {
      mapWorksEl.innerHTML = KEY_WORKS.map((w) => {
        const seen = isWorkVisited(w);
        return `<li class="map-work-item ${seen ? "is-visited" : ""}">
          <span>${w.title}</span>
          <span class="map-work-badge ${seen ? "map-work-badge--done" : "map-work-badge--todo"}">${seen ? `${icons.check}${L("Vue", "Seen")}` : L("À voir", "To see")}</span>
        </li>`;
      }).join("");
    }
    paintMini();
  }

  const paintMap = () => {
    regions = drawMap(mctx, mapCanvas.width, mapCanvas.height, plan, {
      legend: false,
      player: mapPlayer,
      hover: mapHover,
      currentRoom: currentRoomId,
      visited: visitedWorks,
    });
    mapModal.querySelectorAll("[data-room]").forEach((btn) => {
      const ici = btn.dataset.room === currentRoomId;
      btn.classList.toggle("is-here", ici);
      btn.setAttribute("aria-current", ici ? "location" : "false");
      btn.querySelector("[data-ici]").hidden = !ici;
    });
  };
  const toCanvas = (e) => {
    const r = mapCanvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * mapCanvas.width, ((e.clientY - r.top) / r.height) * mapCanvas.height];
  };
  mapCanvas.addEventListener("pointermove", (e) => {
    const id = regionAt(regions, ...toCanvas(e));
    mapCanvas.style.cursor = id ? "pointer" : "";
    if (id !== mapHover) { mapHover = id; paintMap(); }
  });
  mapCanvas.addEventListener("pointerleave", () => {
    if (mapHover !== null) { mapHover = null; paintMap(); }
  });
  mapCanvas.addEventListener("click", (e) => {
    const id = regionAt(regions, ...toCanvas(e));
    if (id) { closeMap(false); onTeleport(id); }
  });
  mapModal.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const b = e.target.closest("[data-room]");
    if (b && b.dataset.room !== mapHover) { mapHover = b.dataset.room; paintMap(); }
  });
  mapModal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) closeMap();
    const b = e.target.closest("[data-room]");
    if (b) { closeMap(false); onTeleport(b.dataset.room); }
  });

  let avantPlan = null;
  let planOuvert = false; // faux dès qu'on le ferme, avant la fin du fondu : les touches des salles répondent aussitôt
  function openMap(player) {
    planOuvert = true;
    closePopovers();
    avantPlan = document.activeElement;
    mapPlayer = player ?? lastPlayer;
    mapHover = null;
    updateVisitedUI();
    paintMap();
    mapModal.hidden = false;
    requestAnimationFrame(() => mapModal.classList.add("is-open"));
    mapModal.querySelector("[data-room]")?.focus({ preventScroll: true });
    onMapOpen();
  }
  /** `revenir` : le clavier reprend où il était ; inutile quand on part dans une autre salle. */
  function closeMap(revenir = true) {
    if (!planOuvert) return;
    planOuvert = false;
    mapModal.classList.remove("is-open");
    if (revenir) avantPlan?.focus?.({ preventScroll: true });
    else document.activeElement?.blur?.();
    setTimeout(() => { if (!planOuvert) mapModal.hidden = true; }, 280);
    onMapClose();
  }

  /* Popovers (Salles / Infos / Aide) -------------------------------------- */
  const popGo = $("#hud-go");
  const popMenu = $("#hud-menu");
  const popHelp = $("#hud-help");
  const btnGo = $("[data-act=go]");
  const btnMenu = $("[data-act=menu]");
  const btnHelp = $(".plaque [data-act=help]");
  const POPOVERS = [
    [popGo, btnGo],
    [popMenu, btnMenu],
    [popHelp, btnHelp],
  ];

  function closePopovers() {
    for (const [el, btn] of POPOVERS) {
      if (el.contains(document.activeElement)) btn.focus({ preventScroll: true }); // une fenêtre ouverte d'ici y rendra le clavier
      el.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    }
  }
  function togglePopover(targetEl, targetBtn, force) {
    const willOpen = force ?? targetEl.hidden;
    closePopovers();
    if (willOpen) {
      targetEl.hidden = false;
      targetBtn.setAttribute("aria-expanded", "true");
      targetEl.querySelector("button, a")?.focus({ preventScroll: true });
    }
  }

  // Clic en dehors ferme les popovers ouverts
  document.addEventListener("pointerdown", (e) => {
    if (!POPOVERS.some(([el]) => !el.hidden)) return;
    if (e.target.closest(".hud-pop, .talon, .plaque")) return;
    closePopovers();
  });

  root.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]");
    if (g) {
      closePopovers();
      if (g.dataset.go === "texte") return;
      e.preventDefault();
      api.requestGo?.(g.dataset.go);
      return;
    }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "go") togglePopover(popGo, btnGo);
    else if (act === "menu") togglePopover(popMenu, btnMenu);
    else if (act === "help") { togglePopover(popHelp, btnHelp); if (popHelp.hidden) btnHelp.focus({ preventScroll: true }); }
    else if (act === "map") { closePopovers(); api.requestMap?.(); }
    else if (act === "cycle") api.requestCycle?.();
    else if (act === "sound") api.requestSound?.();
    else if (act === "lang") api.requestLang?.();
    else if (act === "guestbook") { closePopovers(); api.requestGuestbook?.(); }
    else if (act === "ticket") { closePopovers(); api.requestTicket?.(); }
    else if (act === "mini-hide") {
      miniBox.hidden = true;
      miniToggle.hidden = false;
    } else if (act === "mini-show") {
      miniBox.hidden = false;
      miniToggle.hidden = true;
      paintMini();
    }
  });

  /* Estompement automatique de l'aide contrôles --------------------------- */
  const ctrlDesk = $("[data-controls-desk]");
  const ctrlTouch = $("[data-controls-touch]");
  let controlsFaded = false;
  let fadeTimer = 0;
  function fadeControls() {
    if (controlsFaded) return;
    controlsFaded = true;
    clearTimeout(fadeTimer);
    ctrlDesk?.classList.add("is-faded");
    ctrlTouch?.classList.add("is-faded");
  }

  /* Joystick tactile ------------------------------------------------------ */
  const stick = $(".hud-stick");
  const knob = stick.firstElementChild;
  const stickUI = {
    show(x, y) { fadeControls(); stick.style.left = `${x}px`; stick.style.top = `${y}px`; stick.classList.add("is-on"); },
    move(dx, dy) { knob.style.transform = `translate(${dx}px, ${dy}px)`; },
    hide() { stick.classList.remove("is-on"); knob.style.transform = ""; },
  };

  const TIME_ICONS = {
    aube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6v3M5 10.5l1.6 1.4M19 10.5l-1.6 1.4"/></svg>',
    jour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>',
    crepuscule: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 9v3M9.5 6.5 12 9l2.5-2.5"/></svg>',
    nuit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  };

  /* Billet : une salle visitée est poinçonnée, le trou reste d'une visite à l'autre ------------- */
  const POINCONS = "musee:billet";
  const poinconnees = new Set((() => {
    try { return JSON.parse(localStorage.getItem(POINCONS) || "[]").filter((id) => rooms[id]); } catch { return []; }
  })());
  const fond = $(".talon__fond");
  function peindrePoincons() {
    roomOrder.forEach((id, i) => {
      const fait = poinconnees.has(id);
      const trou = $(`[data-trou="${id}"]`);
      trou.classList.toggle("is-fait", fait);
      trou.classList.toggle("is-ici", id === currentRoomId);
      fond.style.setProperty(`--p${i + 1}`, fait ? "4.6px" : "0px");
      $(`[data-vue="${id}"]`).hidden = !fait;
    });
    $("[data-poincons]").textContent = L(`${poinconnees.size} salles visitées sur ${roomOrder.length}. Changer de salle.`, `${poinconnees.size} of ${roomOrder.length} rooms visited. Switch room.`);
  }

  const enseigne = $("[data-enseigne]");
  let enseigneTimer = 0;
  function montrerEnseigne(r) {
    $("[data-enseigne-num]").textContent = r.key;
    $("[data-enseigne-nom]").textContent = r.name;
    $("[data-enseigne-sous]").textContent = r.subtitle;
    $("[data-annonce]").textContent = L(`Salle ${r.key}, ${r.name}`, `Room ${r.key}, ${r.name}`);
    enseigne.classList.remove("is-on");
    void enseigne.offsetWidth;
    enseigne.classList.add("is-on");
    clearTimeout(enseigneTimer);
    enseigneTimer = setTimeout(() => enseigne.classList.remove("is-on"), 2600);
  }

  let toastTimer = 0;
  const api = {
    onPunch: null,
    requestCycle: null,
    requestMap: null,
    requestGo: null,
    requestSound: null,
    requestLang: null,
    requestGuestbook: null,
    requestTicket: null,
    root,
    stickUI,
    openMap,
    closeMap,
    get mapOpen() { return planOuvert; },
    get goOpen() { return POPOVERS.some(([el]) => !el.hidden); },
    toggleGo(open) {
      if (open === false) {
        const [, btn] = POPOVERS.find(([el]) => el.contains(document.activeElement)) ?? [];
        closePopovers();
        return btn?.focus({ preventScroll: true });
      }
      togglePopover(popGo, btnGo, open);
    },
    showHelp() { togglePopover(popHelp, btnHelp, true); },
    setTime(info) {
      const clock = info.time.toLocaleTimeString(LANG === "en" ? "en-GB" : "fr-FR", { hour: "2-digit", minute: "2-digit" });
      $("[data-time-icon]").innerHTML = TIME_ICONS[info.phase] ?? icons.sun;
      $("[data-time-label]").textContent = info.preview ? L(`${info.label} (aperçu)`, `${info.label} (preview)`) : info.label;
      $("[data-time-clock]").textContent = clock;
      const mc = $("[data-menu-clock]");
      if (mc) mc.textContent = `${info.label} · ${clock}`;
      root.dataset.phase = info.phase;
    },
    progress(p) {
      const clamped = Math.max(0, Math.min(1, p));
      const pct = Math.round(clamped * 100);
      start.style.setProperty("--p", clamped.toFixed(3));
      if (progFill) progFill.style.width = `${pct}%`;
      if (progPct) progPct.textContent = `${pct} %`;
      progEl?.setAttribute("aria-valuenow", String(pct));
      const step = STEPS.reduce((k, [at], i) => (clamped >= at ? i : k), 0);
      if (step !== shownStep) {
        shownStep = step;
        status.textContent = STEPS[step][1];
      }
    },
    ready() { start.classList.add("is-ready"); },
    reveal() {
      start.classList.add("is-gone");
      setTimeout(() => (start.hidden = true), 1050);
    },
    enter() {
      root.classList.add("is-live");
      paintMini();
      updateVisitedUI();
      fadeTimer = setTimeout(fadeControls, 11000);
      onEnter();
    },
    fail(message) {
      start.classList.add("is-error");
      start.querySelector("[data-status]").textContent = message;
    },
    /** Entrée dans une salle : le billet change de nom, la salle est poinçonnée, l'enseigne passe. */
    setRoom(id, { discret = false } = {}) {
      const r = rooms[id];
      if (!r) return;
      const change = id !== currentRoomId || !poinconnees.size;
      currentRoomId = id;
      $("[data-num]").textContent = String(r.key);
      $("[data-name]").textContent = r.name;
      const neuve = !poinconnees.has(id);
      if (neuve) {
        poinconnees.add(id);
        try { localStorage.setItem(POINCONS, JSON.stringify([...poinconnees])); } catch { /* stockage indisponible */ }
        if (!discret) api.onPunch?.(id);
      }
      peindrePoincons();
      const nom = root.querySelector(".talon__nom");
      nom.classList.remove("is-neuf");
      void nom.offsetWidth;
      nom.classList.add("is-neuf");
      root.querySelectorAll("[data-go-list] [data-go]").forEach((btn) => {
        const ici = btn.dataset.go === id;
        btn.classList.toggle("is-current", ici);
        btn.setAttribute("aria-current", ici ? "location" : "false");
        btn.querySelector("[data-ici]").hidden = !ici;
      });
      if (change && !discret) montrerEnseigne(r);
      paintMini();
    },
    updatePlayer(player) {
      lastPlayer = player;
      paintMini();
    },
    setVisited(set) {
      visitedWorks = set instanceof Set ? set : new Set(set ?? []);
      updateVisitedUI();
      if (!mapModal.hidden) paintMap();
    },
    markMoved: fadeControls,
    hint(text) {
      const el = $("[data-hint]");
      el.textContent = text ?? "";
      el.classList.toggle("is-on", Boolean(text));
    },
    setAiming(v) { root.classList.toggle("is-aiming", v); },
    setLocked(v) {
      root.classList.toggle("is-locked", v);
      if (v) { closePopovers(); fadeControls(); }
    },
    setInspecting(v) {
      root.classList.toggle("is-inspecting", v);
      if (v) closePopovers();
    },
    setSound(muted) {
      const texte = muted ? L("Rétablir le son", "Turn sound on") : L("Couper le son", "Mute sound");
      const b = $(".plaque [data-act=sound]");
      b.innerHTML = muted ? icons.mute : icons.sound;
      b.setAttribute("aria-pressed", String(muted));
      b.setAttribute("aria-label", texte);
      $("[data-sound-icon]").innerHTML = muted ? icons.mute : icons.sound;
      $("[data-sound-label]").textContent = texte;
    },
    setOnline(n, connected = true) {
      const el = $("[data-online]");
      el.hidden = !connected;
      el.querySelector("[data-online-n]").textContent = String(n);
      const dot = $("[data-online-dot]");
      if (dot) dot.hidden = !connected || n < 2;
    },
    setSheep(count, total, pulse = false) {
      const el = $("[data-sheep]");
      el.querySelector("[data-sheep-n]").textContent = String(count);
      el.querySelector(".hud-sheep__of").textContent = `/${total}`;
      el.classList.toggle("is-done", count === total);
      if (pulse) api.toast(L(`Mouton doré : ${count} / ${total}`, `Golden sheep: ${count} / ${total}`));
    },
    toast(text, duree = 2600) {
      const el = $(".hud-toast");
      el.textContent = text;
      el.classList.add("is-on");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove("is-on"), duree);
    },
    fade(during) {
      const f = $(".hud-fade");
      f.classList.add("is-on");
      setTimeout(() => {
        during();
        // deux images : la salle d'arrivée est dessinée avant que les vantaux ne s'ouvrent
        requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove("is-on")));
      }, 320);
    },
  };
  return api;
}
