/**
 * Guide de visite (HUD) éditorial — Règle des 90 % d'écran libre :
 * - Haut-gauche : retour discret vers le portfolio + badge de salle courante (sélecteur rapide G)
 * - Haut-droite : barre compacte unifiée (Carte M, Son, Infos / Livre d'or, Aide ?)
 * - Centre      : micro-point minimaliste + pilule contextuelle au survol (halo.js)
 * - Bas-gauche  : mini-carte architecturale repliable (repliée par défaut sur mobile)
 * - Bas-centre  : aide contrôles ultra-discrète qui s'estompe dès la première marche
 */
import { L, LANG } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { rooms, roomOrder } from "../data/rooms.js";
import { exhibits } from "../data/collection.js";
import { drawMap, drawMiniMap, regionAt } from "../ui/map.js";

const KEY_WORKS = [
  ...exhibits.filter((e) => !e.reserved).map((e) => ({ id: e.id, title: e.title, room: e.room })),
  { id: "expo-salon", title: L("Galerie de dessins & peintures", "Drawing & painting gallery"), room: "expo", salon: true },
];

export function createHUD({ plan, onEnter, onTeleport, onMapOpen, onMapClose }) {
  const isCompact = matchMedia("(max-width: 768px), (pointer: coarse)").matches;
  let currentRoomId = "hall";
  let visitedWorks = new Set();

  const root = document.createElement("div");
  root.className = "hud";
  root.innerHTML = `
    <!-- Haut-gauche : retour portfolio + repère de salle -->
    <header class="hud-tl" aria-label="${L("Navigation et salle actuelle", "Navigation and current room")}">
      <a class="hud-back" href="https://manech.fun/" aria-label="${L("Retour au portfolio classique manech.fun", "Back to manech.fun portfolio")}">
        ${icons.arrowLeft}<span>Portfolio</span>
      </a>
      <button class="hud-room" type="button" data-act="go" aria-expanded="false" aria-controls="hud-go" aria-live="polite" title="${L("Changer de salle (G)", "Switch room (G)")}">
        <span class="hud-room__num" data-num>01</span>
        <span class="hud-room__name" data-name></span>
        <span class="hud-room__chev" aria-hidden="true">${icons.chevronDown}</span>
      </button>
    </header>

    <!-- Haut-droite : barre d'outils compacte unifiée -->
    <nav class="hud-tr" aria-label="${L("Outils du musée", "Museum tools")}">
      <button class="hud-tool" type="button" data-act="map" aria-keyshortcuts="M" aria-label="${L("Plan du musée (M)", "Museum plan (M)")}">
        ${icons.plan}<span>${L("Carte", "Map")}</span><kbd>M</kbd>
      </button>
      <button class="hud-tool hud-tool--lang" type="button" data-act="lang" lang="${LANG === "en" ? "fr" : "en"}" title="${LANG === "en" ? "Passer en français" : "Switch to English"}" aria-label="${LANG === "en" ? "Version française" : "English version"}">
        ${LANG === "en" ? "FR" : "EN"}
      </button>
      <button class="hud-tool hud-tool--icon" type="button" data-act="sound" aria-pressed="false" aria-label="${L("Couper le son", "Mute sound")}">
        ${icons.sound}
      </button>
      <button class="hud-tool" type="button" data-act="menu" aria-expanded="false" aria-controls="hud-menu" aria-label="${L("Livre d'or et informations", "Guestbook and info")}">
        ${icons.livre}<span>${L("Infos", "Info")}</span><i class="hud-tool__dot" data-online-dot hidden aria-hidden="true"></i>
      </button>
      <button class="hud-tool hud-tool--icon" type="button" data-act="help" aria-expanded="false" aria-controls="hud-help" aria-label="${L("Aide et contrôles", "Controls help")}">
        ${icons.help}
      </button>
    </nav>

    <!-- Popover Salles (G ou clic sur le badge salle) -->
    <div class="hud-pop hud-pop--left" id="hud-go" hidden>
      <div class="hud-pop__head">
        <span class="hud-pop__title">${L("Salles du musée", "Museum rooms")}</span>
        <span class="hud-pop__kicker">1 – 5</span>
      </div>
      <ul class="hud-pop__list" data-go-list>
        ${roomOrder.map((id) => `
          <li><button class="hud-pop__item" type="button" data-go="${id}">
            <span class="mono-num">0${rooms[id].key}</span>
            <span><b>${rooms[id].name}</b><small>${rooms[id].subtitle}</small></span>
            <kbd>${rooms[id].key}</kbd>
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
        <span class="hud-pop__title">${L("Guide & infos", "Guide & info")}</span>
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
          <span class="mono-num" data-time-clock></span>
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
        <span class="hud-pill-stat" data-sheep title="${L("Moutons dorés cachés", "Hidden golden sheep")}">${icons.sheep}<span data-sheep-n>0</span><span class="hud-sheep__of">/10</span></span>
        <span class="hud-pill-stat" data-online hidden><i aria-hidden="true"></i><span data-online-n>1</span>&nbsp;${L("en ligne", "online")}</span>
        <span class="hud-pill-stat" data-visited-pill><span data-visited-n>0</span>/${KEY_WORKS.length}&nbsp;${L("vues", "seen")}</span>
      </div>
    </div>

    <!-- Popover Aide contrôles -->
    <div class="hud-pop hud-pop--right hud-help" id="hud-help" hidden>
      <div class="hud-pop__head">
        <span class="hud-pop__title">${L("Contrôles", "Controls")}</span>
        <span class="hud-pop__kicker">?</span>
      </div>
      <dl>
        <div><dt>${L("ZQSD / WASD", "WASD / ZQSD")}</dt><dd>${L("Marcher · Maj pour accélérer", "Walk · Shift to sprint")}</dd></div>
        <div><dt>${L("Souris", "Mouse")}</dt><dd>${L("Clic dans la scène pour regarder, glisser sinon", "Click scene to look, or drag")}</dd></div>
        <div><dt>${L("Clic", "Click")}</dt><dd>${L("Examiner une œuvre · Clic au sol pour y marcher", "Examine a work · Click floor to walk there")}</dd></div>
        <div><dt>M · G · 1–5</dt><dd>${L("Plan du musée, menu salles, accès direct", "Museum plan, room menu, direct jump")}</dd></div>
        <div><dt>${L("Échap", "Esc")}</dt><dd>${L("Libérer la souris ou fermer un panneau", "Release mouse or close a panel")}</dd></div>
        <div class="touch-only"><dt>${L("Tactile", "Touch")}</dt><dd>${L("Pouce gauche : marcher · Glisser : regarder · Toucher : examiner", "Left thumb: walk · Swipe: look · Tap: examine")}</dd></div>
      </dl>
    </div>

    <!-- Centre : réticule minimaliste -->
    <div class="hud-cross" aria-hidden="true"></div>
    <p class="hud-hint" data-hint aria-live="polite"></p>

    <!-- Bas-gauche : mini-carte architecturale repliable -->
    <div class="hud-bl">
      <div class="hud-mini" data-mini-box ${isCompact ? "hidden" : ""}>
        <div class="hud-mini__head">
          <span class="hud-mini__label">${L("Plan", "Plan")}</span>
          <span class="hud-mini__btns">
            <button class="hud-mini__btn" type="button" data-act="map" aria-label="${L("Agrandir le plan (M)", "Expand plan (M)")}">${icons.expand}</button>
            <button class="hud-mini__btn" type="button" data-act="mini-hide" aria-label="${L("Masquer la mini-carte", "Hide mini-map")}">${icons.minus}</button>
          </span>
        </div>
        <canvas class="hud-mini__canvas" width="312" height="216" data-mini-canvas title="${L("Ouvrir le grand plan (M)", "Open full plan (M)")}"></canvas>
      </div>
      <button class="hud-mini-toggle" type="button" data-act="mini-show" ${isCompact ? "" : "hidden"} aria-label="${L("Afficher la mini-carte", "Show mini-map")}">
        ${icons.plan}<span>${L("Plan", "Plan")}</span>
      </button>
    </div>

    <!-- Bas-centre : aide contrôles non intrusive (s'estompe à la marche) -->
    <p class="hud-controls hud-controls--desk" data-controls-desk aria-hidden="true">
      <span><b>${L("ZQSD", "WASD")}</b>${L("Marcher", "Walk")}</span>
      <span class="sep">·</span>
      <span><b>${L("Souris", "Mouse")}</b>${L("Regarder", "Look")}</span>
      <span class="sep">·</span>
      <span><b>${L("Clic", "Click")}</b>${L("Examiner", "Examine")}</span>
      <span class="sep">·</span>
      <span><b>M</b>${L("Plan", "Plan")}</span>
    </p>
    <p class="hud-controls hud-controls--touch" data-controls-touch aria-hidden="true">
      <span><b>${L("Pouce gauche", "Left thumb")}</b>${L("Marcher", "Walk")}</span>
      <span class="sep">·</span>
      <span><b>${L("Glisser", "Swipe")}</b>${L("Regarder", "Look")}</span>
    </p>

    <div class="hud-stick" aria-hidden="true"><span></span></div>
    <div class="hud-fade" aria-hidden="true"></div>
    <p class="hud-toast" role="status"></p>`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s);

  /* Écran de chargement --------------------------------------------------- */
  const start = document.querySelector("[data-start]");
  const temple = start.querySelector("[data-temple]");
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
          <p class="map-head__sub">${L("Cliquez sur une salle pour vous y téléporter directement.", "Click any room to teleport straight there.")}</p>
        </div>
        <div class="map-legend" aria-label="${L("Légende", "Legend")}">
          <span class="map-legend__item"><i class="map-legend__dot map-legend__dot--you"></i>${L("Vous", "You")}</span>
          <span class="map-legend__item"><i class="map-legend__dot map-legend__dot--todo"></i>${L("À découvrir", "To discover")}</span>
          <span class="map-legend__item"><i class="map-legend__dot map-legend__dot--done"></i>${L("Consultée", "Visited")}</span>
        </div>
      </header>
      <div class="map-layout">
        <div class="map-stage">
          <canvas class="map-canvas" width="1200" height="760" aria-hidden="true"></canvas>
        </div>
        <aside class="map-sidebar">
          <p class="map-sidebar__kicker">${L("Accès rapide", "Quick jump")}</p>
          <ul class="map-rooms" data-map-rooms>
            ${roomOrder.map((id) => `
              <li><button class="map-room-btn" type="button" data-room="${id}">
                <span class="map-room-btn__num">0${rooms[id].key}</span>
                <span><span class="map-room-btn__name">${rooms[id].name}</span><span class="map-room-btn__sub">${rooms[id].subtitle}</span></span>
                <kbd>${rooms[id].key}</kbd>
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
      mapWorksTitle.textContent = L(`Œuvres clés (${count}/${KEY_WORKS.length})`, `Key works (${count}/${KEY_WORKS.length})`);
    }
    if (mapWorksEl) {
      mapWorksEl.innerHTML = KEY_WORKS.map((w) => {
        const seen = isWorkVisited(w);
        return `<li class="map-work-item ${seen ? "is-visited" : ""}">
          <span>${w.title}</span>
          <span class="map-work-badge ${seen ? "map-work-badge--done" : "map-work-badge--todo"}">${seen ? L("✓ Vue", "✓ Seen") : L("À voir", "New")}</span>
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
      btn.classList.toggle("is-here", btn.dataset.room === currentRoomId);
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
    if (id) { closeMap(); onTeleport(id); }
  });
  mapModal.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const b = e.target.closest("[data-room]");
    if (b && b.dataset.room !== mapHover) { mapHover = b.dataset.room; paintMap(); }
  });
  mapModal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) closeMap();
    const b = e.target.closest("[data-room]");
    if (b) { closeMap(); onTeleport(b.dataset.room); }
  });

  function openMap(player) {
    closePopovers();
    mapPlayer = player ?? lastPlayer;
    mapHover = null;
    updateVisitedUI();
    paintMap();
    mapModal.hidden = false;
    requestAnimationFrame(() => mapModal.classList.add("is-open"));
    mapModal.querySelector("[data-room]")?.focus({ preventScroll: true });
    onMapOpen();
  }
  function closeMap() {
    if (mapModal.hidden) return;
    mapModal.classList.remove("is-open");
    setTimeout(() => (mapModal.hidden = true), 280);
    onMapClose();
  }

  /* Popovers (Salles / Infos / Aide) -------------------------------------- */
  const popGo = $("#hud-go");
  const popMenu = $("#hud-menu");
  const popHelp = $("#hud-help");
  const btnGo = $("[data-act=go]");
  const btnMenu = $("[data-act=menu]");
  const btnHelp = $("[data-act=help]");
  const POPOVERS = [
    [popGo, btnGo],
    [popMenu, btnMenu],
    [popHelp, btnHelp],
  ];

  function closePopovers() {
    for (const [el, btn] of POPOVERS) {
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
    if (e.target.closest(".hud-pop, .hud-tl, .hud-tr")) return;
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
    else if (act === "help") togglePopover(popHelp, btnHelp);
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

  let toastTimer = 0;
  const api = {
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
    get mapOpen() { return !mapModal.hidden; },
    get goOpen() { return POPOVERS.some(([el]) => !el.hidden); },
    toggleGo(open) {
      if (open === false) return closePopovers();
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
      temple?.style.setProperty("--p", clamped.toFixed(3));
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
    setRoom(id) {
      const r = rooms[id];
      if (!r) return;
      currentRoomId = id;
      $("[data-num]").textContent = `0${r.key}`;
      $("[data-name]").textContent = r.name;
      const roomBtn = root.querySelector(".hud-room");
      roomBtn.classList.remove("is-flash");
      void roomBtn.offsetWidth;
      roomBtn.classList.add("is-flash");
      root.querySelectorAll("[data-go-list] [data-go]").forEach((btn) => {
        btn.classList.toggle("is-current", btn.dataset.go === id);
      });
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
      const b = $("[data-act=sound]");
      b.innerHTML = muted ? icons.mute : icons.sound;
      b.setAttribute("aria-pressed", String(muted));
      b.setAttribute("aria-label", muted ? L("Rétablir le son", "Turn sound on") : L("Couper le son", "Mute sound"));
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
    toast(text) {
      const el = $(".hud-toast");
      el.textContent = text;
      el.classList.add("is-on");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove("is-on"), 2600);
    },
    fade(during) {
      const f = $(".hud-fade");
      f.classList.add("is-on");
      setTimeout(() => {
        during();
        requestAnimationFrame(() => f.classList.remove("is-on"));
      }, 240);
    },
  };
  return api;
}
