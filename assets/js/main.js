/**
 * Musée de Manech — point d'entrée.
 * Charge le bâtiment (Blender → GLB), l'habille, l'éclaire, puis lance la visite
 * à la première personne. Boucle de rendu unique, résolution adaptative pour tenir 60 fps.
 */
import { L } from "./core/i18n.js";
import * as THREE from "three";
import { loadMuseum, loadPlan, roomAt } from "./world/museum.js";
import { createLighting } from "./world/lighting.js";
import { createDaylight } from "./world/daylight.js";
import { dressMuseum } from "./world/content.js";
import { createControls } from "./player/controls.js";
import { createInteraction } from "./player/interact.js";
import { createHUD } from "./hud/hud.js";
import { createIntro } from "./world/intro.js";
import { createSound } from "./core/sound.js";
import { LANG, switchLanguage, takeResume } from "./core/i18n.js";
import { applyStaticEnglish } from "./data/en-static.js";
import { renderTexte } from "./ui/texte.js";
import { createSheepHunt } from "./world/moutons.js";
import { createInspectPanel } from "./ui/inspect.js";
import { createCommentDialog } from "./ui/comment-dialog.js";
import { createDialogue } from "./ui/dialogue.js";
import { createVisitors } from "./world/visitors.js";
import { comments } from "./data/comments.js";
import { createBoutique, loadGuestbook } from "./ui/boutique.js";
import { guestbook } from "./data/guestbook.js";
import { visitCount } from "./data/visits.js";
import { moi } from "./data/moi.js";
import { createEntrance } from "./ui/entrance.js";
import { createLive } from "./core/live.js";
import { api } from "./core/api.js";
import { loadFonts } from "./core/canvas.js";
import { exhibitById, exhibitsInRoom } from "./data/collection.js";
import { roomOrder } from "./data/rooms.js";

const coarse = matchMedia("(pointer: coarse)").matches;
const quality = { shadows: !coarse, sunShadow: coarse ? 1024 : 2048, dust: coarse ? 180 : 520, maxRatio: coarse ? 1.5 : 1.75 };

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

applyStaticEnglish();
// version texte : générée depuis les mêmes sources que le musée 3D, avant tout chargement 3D
renderTexte();

async function boot() {
  const stage = document.querySelector("[data-stage]");
  if (!webglAvailable()) {
    document.documentElement.classList.add("no-webgl");
    return;
  }
  // nombre de visiteurs du site (file d'attente devant le musée), demandé pendant le chargement
  const visitsP = visitCount();
  // billet d'entrée (pseudo, personnage, visite en ligne), rempli pendant le chargement ;
  // pas de billet quand on reprend la visite après un changement de langue
  const resuming = (() => { try { return Boolean(sessionStorage.getItem("musee:reprise")); } catch { return false; } })();
  // le créateur, reconnu par le serveur (son adresse n'est jamais dans le site), entre directement
  // sous le nom « Manech » avec son personnage exclusif ; les autres remplissent leur billet
  const entranceP = api.whoami().then((isOwner) => {
    if (isOwner) { moi.setOwner(); return null; }
    return resuming ? null : createEntrance();
  });

  /* Rendu ----------------------------------------------------------------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  let ratio = Math.min(devicePixelRatio, quality.maxRatio);
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.className = "stage__canvas";
  renderer.domElement.setAttribute("aria-label", L("Vue en trois dimensions du musée", "Three-dimensional view of the museum"));
  renderer.domElement.setAttribute("role", "img");
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1E1512");
  const camera = new THREE.PerspectiveCamera(coarse ? 72 : 68, innerWidth / innerHeight, 0.05, 140);
  camera.rotation.order = "YXZ";

  /* Chargement ------------------------------------------------------------ */
  let world;
  let plan;
  try {
    plan = await loadPlan();
  } catch (err) {
    document.documentElement.classList.add("no-webgl");
    console.error(err);
    return;
  }
  const hud = createHUD({
    plan,
    // fin de la cinématique : visite active tout de suite, sans fenêtre à fermer.
    // Le regard souris se verrouille au premier clic dans la scène (geste requis par le navigateur).
    onEnter: () => {
      started = true;
      hud.setRoom(currentRoom ?? "hall");
      if (!coarse && !document.pointerLockElement) hud.hint(L("Cliquez dans la scène pour regarder à la souris", "Click the scene to look around with the mouse"));
    },
    onTeleport: (id) => teleportTo(id),
    onMapOpen: () => { controls.unlock(); controls.setEnabled(false); },
    onMapClose: () => { if (!interaction.inspecting) { controls.setEnabled(true); relock(); } },
  });
  try {
    [world] = await Promise.all([loadMuseum(plan, (p) => hud.progress(p * 0.9)), loadFonts()]);
  } catch (err) {
    hud.fail(L("Le bâtiment n'a pas pu être chargé. La version texte reste disponible ci-dessous.", "The building could not be loaded. The text version is still available below."));
    document.documentElement.classList.add("no-webgl");
    console.error(err);
    return;
  }
  scene.add(world.root);

  const dressed = dressMuseum(world, { guestbookEntries: loadGuestbook() });
  const lighting = createLighting(renderer, scene, world.plan, { quality, materials: world.materials });
  const daylight = createDaylight({
    renderer, scene, world, lighting, quality,
    hideDuringBake: () => [...lighting.effects, daylight.shafts],
  });

  const controls = createControls(camera, renderer.domElement, world.colliders, {
    eye: world.plan.eye,
    onLockChange: (v) => {
      hud.setLocked(v);
      if (!v && started && !interaction.inspecting && !boutique.isOpen && !hud.mapOpen) hud.hint(L("Clic dans la scène pour reprendre la visite", "Click the scene to resume the visit"));
    },
  });
  controls.setStickUI(hud.stickUI);
  const spawn = world.plan.rooms.find((r) => r.id === "hall").spawn;
  controls.teleport(spawn.pos[0], spawn.pos[2], spawn.yaw);

  let started = false;
  /** Reprend le regard souris tout de suite. Appelé pendant le clic de fermeture :
   *  requestPointerLock exige un geste de l'utilisateur, il ne doit pas attendre la fin d'une animation. */
  const relock = () => { if (!coarse && started && !document.pointerLockElement) controls.lock(); };
  let currentRoom = null;
  let inspectId = null;
  let reading = false;

  const inspectPanel = createInspectPanel({
    onClose: () => closeInspect(),
    onStep: stepExhibit,
    onComment: (ex) => commentDialog.open(ex),
  });
  const boutique = createBoutique({
    // relock() part dans le même geste que le clic de fermeture : pas de second clic sur la scène
    onClose: () => { controls.setEnabled(true); relock(); },
    onGuestbook: (entries) => dressed.guestbook.redraw(entries),
  });

  const interaction = createInteraction({
    camera,
    dom: renderer.domElement,
    world,
    dressed,
    controls,
    onHint: (t) => hud.hint(t),
    onAction: act,
  });

  /* Visiteurs vivants : un par commentaire ------------------------------- */
  const visitors = await createVisitors({ scene, world, colliders: world.colliders });
  entranceP.then((e) => e?.attach(visitors.figure));
  // la file d'attente sur le parvis : une personne par visiteur du site, vue pendant l'arrivée
  const queue = visitors.queue(await visitsP, coarse ? 180 : 500);
  scene.add(queue);

  /* Son et chasse aux moutons dorés --------------------------------------- */
  const sound = createSound();
  hud.setSound(sound.muted);
  hud.requestSound = () => hud.setSound(sound.toggle());
  const hunt = await createSheepHunt({ scene, materials: world.materials });
  for (const s of hunt.sheep) interaction.addTarget(s.mesh, { kind: "mouton", id: s.id, hint: L("Un mouton doré ! Cliquez pour l'attraper", "A golden sheep! Click to catch it") });
  hud.setSheep(hunt.count, hunt.total);
  const registerNpc = (npc) =>
    npc && interaction.addTarget(npc.proxy, { kind: "npc", id: npc.comment.id, hint: L(`Écouter ${npc.comment.name}`, `Listen to ${npc.comment.name}`) });
  visitors.populate(comments.list());
  visitors.npcs.forEach(registerNpc);

  /** Aligne les visiteurs 3D sur la liste des commentaires publiés (ajouts d'autres visiteurs, retraits). */
  const dropNpc = (id) => {
    const npc = visitors.npcs.find((n) => n.comment.id === id);
    if (npc) interaction.removeTarget(npc.proxy);
    visitors.remove(id);
  };
  function reconcileVisitors() {
    const list = comments.list();
    const kept = new Set(list.map((c) => c.id));
    for (const npc of visitors.npcs.slice()) if (!kept.has(npc.comment.id)) dropNpc(npc.comment.id);
    const present = new Set(visitors.npcs.map((n) => n.comment.id));
    for (const c of list) if (!present.has(c.id)) registerNpc(visitors.add(c));
  }

  const commentDialog = createCommentDialog({
    onClose: () => {},
    onRemoved: (id) => {
      dropNpc(id);
      inspectPanel.refresh();
    },
    onPosted: (entry, work, shared) => {
      // le visiteur choisi entre par la porte ; au-delà du plafond par œuvre, les plus anciens s'en vont
      reconcileVisitors();
      inspectPanel.refresh();
      hud.toast(shared
        ? L(`${entry.name} entre dans la salle pour voir « ${work.title} »`, `${entry.name} walks in to see “${work.title}”`)
        : L(`${entry.name} entre dans la salle (serveur injoignable : commentaire gardé sur cet appareil)`, `${entry.name} walks in (server unreachable: comment kept on this device)`));
    },
  });

  // commentaires et livre d'or publiés par tous : au chargement, puis toutes les 45 s si l'onglet est visible
  comments.subscribe((ev) => {
    if (ev.type !== "sync") return;
    reconcileVisitors();
    inspectPanel.refresh();
    commentDialog.refresh();
  });
  guestbook.subscribe((entries) => dressed.guestbook.redraw(entries));
  const syncAll = () => { comments.sync(); guestbook.sync(); };
  syncAll();
  setInterval(() => document.visibilityState === "visible" && syncAll(), 45e3);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && syncAll());

  const dialogue = createDialogue({
    onClose: () => endTalk({ relock: true }),
    onSeeWork: () => {
      const work = visitors.talking?.comment.work;
      endTalk();
      if (work) openExhibit(work);
    },
  });

  function endTalk({ relock: resume = false } = {}) {
    if (!visitors.talking) return;
    visitors.endTalk();
    dialogue.close();
    if (resume) relock();
  }

  /* Actions --------------------------------------------------------------- */
  function teleportTo(id) {
    const room = world.plan.rooms.find((r) => r.id === id);
    if (!room) return;
    if (interaction.inspecting) closeInspect(true);
    hud.fade(() => {
      controls.teleport(room.spawn.pos[0], room.spawn.pos[2], room.spawn.yaw);
    });
  }

  function surfaceOf(id) {
    const a = world.plan.art.find((x) => x.id === id);
    return {
      center: new THREE.Vector3(...a.center),
      normal: new THREE.Vector3(...a.normal),
      width: a.width + (a.style === "vitrine" ? 0.3 : 0.7),
      height: a.height + (a.style === "vitrine" ? 0.3 : 0.7),
    };
  }

  /** Cadre de l'œuvre projeté à l'écran (en pixels), pour accrocher les étiquettes. */
  const corner = new THREE.Vector3();
  function artRect(id) {
    const a = world.plan.art.find((x) => x.id === id);
    const n = new THREE.Vector3(a.normal[0], 0, a.normal[2]).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(n);
    const pad = a.style === "vitrine" ? 0.05 : 0.32;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      corner.set(...a.center).addScaledVector(right, sx * (a.width / 2 + pad)).add(new THREE.Vector3(0, sy * (a.height / 2 + pad), 0)).project(camera);
      const px = (corner.x * 0.5 + 0.5) * innerWidth;
      const py = (-corner.y * 0.5 + 0.5) * innerHeight;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  function openExhibit(id) {
    const ex = exhibitById(id);
    if (!ex) return;
    const list = exhibitsInRoom(ex.room);
    inspectId = id;
    reading = false;
    controls.unlock();
    // zoom centré ; l'œuvre laisse la place aux étiquettes suspendues autour d'elle
    interaction.focus(surfaceOf(id), { fill: innerWidth > 760 ? 0.46 : 0.6, explore: true });
    inspectPanel.open(ex, list.indexOf(ex) + 1, list.length);
    hud.setInspecting(true);
    hud.hint(null);
  }

  function stepExhibit(d) {
    const ex = exhibitById(inspectId);
    const list = exhibitsInRoom(ex.room);
    openExhibit(list[(list.indexOf(ex) + d + list.length) % list.length].id);
  }

  function closeInspect(instant = false) {
    if (!interaction.inspecting && !inspectId && !reading) return;
    inspectPanel.close();
    inspectId = null;
    reading = false;
    if (!instant) relock();
    const done = () => hud.setInspecting(false);
    if (instant) {
      interaction.release(done, { instant: true });
    } else {
      interaction.release(done);
    }
  }

  function act(item, hit) {
    if (item.kind !== "mouton") sound.click();
    if (["exhibit", "read", "contact", "guestbook", "map"].includes(item.kind)) sound.open();
    switch (item.kind) {
      case "mouton": {
        const r = hunt.collect(item.id);
        if (!r) break;
        interaction.removeTarget(hit.object);
        sound.collect(r.position);
        hud.setSheep(r.count, r.total, true);
        if (r.done) {
          sound.fanfare();
          hud.toast(L("Les dix moutons dorés sont retrouvés. Bravo, fin limier !", "All ten golden sheep found. Well done, sleuth!"));
        } else {
          hud.toast(L(`Mouton doré trouvé : ${r.count} sur ${r.total}`, `Golden sheep found: ${r.count} of ${r.total}`));
        }
        break;
      }
      case "exhibit":
        openExhibit(item.id);
        break;
      case "read":
        reading = true;
        interaction.focus(hit.object.userData.frame);
        hud.setInspecting(true);
        hud.hint(L("Clic ou Échap pour revenir", "Click or Esc to go back"));
        break;
      case "teleport":
        teleportTo(item.id);
        break;
      case "npc": {
        const npc = visitors.npcs.find((n) => n.comment.id === item.id);
        if (!npc) break;
        controls.unlock();
        visitors.talk(npc);
        dialogue.open(npc.comment, exhibitById(npc.comment.work));
        hud.hint(null);
        break;
      }
      case "cycle":
        cycleDay();
        break;
      case "guide":
        hud.showHelp();
        hud.toast(L("Guide de visite ouvert : bouton « ? » pour le refermer", "Visitor guide open: “?” button to close it"));
        break;
      case "map": {
        const id = hit.uv && dressed.map.roomAtUV(hit.uv);
        if (id) teleportTo(id);
        break;
      }
      case "link": {
        const c = item.contact;
        if (!c.href) { hud.toast(L(`${c.label} : bientôt disponible`, `${c.label}: coming soon`)); break; }
        controls.unlock();
        if (c.href.startsWith("mailto:")) location.href = c.href;
        else open(c.href, "_blank", "noopener");
        break;
      }
      case "contact":
        controls.unlock();
        controls.setEnabled(false);
        boutique.openTicket();
        break;
      case "salon": {
        // une œuvre de l'accrochage : sa page sur manech-galerie, dans un nouvel onglet
        const work = hit?.uv && item.workAt(hit.uv);
        if (work) {
          controls.unlock();
          window.open(work.url, "_blank", "noopener");
        }
        break;
      }
      case "guestbook":
        controls.unlock();
        controls.setEnabled(false);
        boutique.openGuestbook();
        break;
      default:
    }
  }

  /* Entrées --------------------------------------------------------------- */
  const ndcOf = (e) => new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  renderer.domElement.addEventListener("click", (e) => {
    if (!started || controls.wasDrag()) return;
    if (reading) { closeInspect(); return; }
    if (inspectId || visitors.talking) return;
    const ndc = controls.state.locked ? new THREE.Vector2(0, 0) : ndcOf(e);
    const used = interaction.click(ndc);
    if (!used && !controls.state.locked && !coarse) {
      hud.hint(null);
      controls.lock();
    }
  });

  addEventListener("keydown", (e) => {
    if (!started) return;
    // Échap ferme d'abord ce qui est ouvert, même depuis un champ de formulaire
    if (e.key === "Escape") {
      if (commentDialog.isOpen) commentDialog.close();
      else if (visitors.talking) endTalk();
      else if (boutique.isOpen) boutique.close();
      else if (hud.mapOpen) hud.closeMap();
      else if (inspectId || reading) closeInspect();
      return;
    }
    if (e.target.closest?.("input, textarea, select")) return;
    if (boutique.isOpen || hud.mapOpen || commentDialog.isOpen) return;
    if (inspectId && (e.key === "+" || e.key === "=" || e.key === "-")) {
      interaction.zoomBy(e.key === "-" ? 1.12 : 0.88);
      return;
    }
    if (inspectId && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      stepExhibit(e.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (e.code === "KeyM" || e.key === "m" || e.key === "M") {
      e.preventDefault();
      hud.requestMap();
      return;
    }
    const n = Number(e.key);
    if (n >= 1 && n <= roomOrder.length && !e.ctrlKey && !e.metaKey) teleportTo(roomOrder[n - 1]);
  });
  /** Aperçu du cycle : heure réelle → aube → jour → crépuscule → nuit → heure réelle. */
  const CYCLE = [null, "aube", "jour", "crepuscule", "nuit"];
  let cycleIndex = 0;
  function cycleDay() {
    cycleIndex = (cycleIndex + 1) % CYCLE.length;
    daylight.preview(CYCLE[cycleIndex]);
    hud.toast(CYCLE[cycleIndex] ? L("Aperçu du cycle : le soleil se déplace", "Cycle preview: the sun is moving") : L("Retour à l'heure réelle", "Back to real time"));
  }
  hud.requestCycle = cycleDay;
  daylight.onChange((info) => {
    hud.setTime(info);
    dressed.jour.redraw(info);
  });

  hud.requestMap = () => {
    if (hud.mapOpen) return hud.closeMap();
    if (inspectId || reading) closeInspect(true);
    const s = controls.state;
    hud.openMap({ x: s.x, z: s.z, yaw: s.yaw });
  };

  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // Accès de diagnostic, seulement avec ?debug dans l'adresse
  if (new URLSearchParams(location.search).has("debug")) {
    window.__musee = { THREE, camera, controls, interaction, world, teleportTo, openExhibit, closeInspect, renderer, daylight, lighting, visitors, comments, act };
  }

  /* Préchauffage : compile les shaders avant d'ouvrir les portes ---------- */
  const r0 = roomAt(world.plan, spawn.pos[0], spawn.pos[2]);
  lighting.assign(r0, camera.position);
  currentRoom = r0;
  daylight.start(r0);
  hud.setTime(daylight.info());
  dressed.jour.redraw(daylight.info());
  controls.update(0.016);
  await renderer.compileAsync(scene, camera);
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  hud.progress(1);
  hud.ready();
  entranceP.then((e) => e?.ready());

  /* Visite en direct : les autres personnes connectées, avec leur personnage et leur pseudo ---- */
  let live = null;
  const showOnline = () => hud.setOnline(visitors.live.count + 1, true);
  function startLive() {
    if (moi.owner && !live) hud.toast(L("Bonjour Manech · connecté en créateur ✦", "Hello Manech · signed in as creator ✦"));
    const me = moi.get();
    if (live || !me.online) return;
    live = createLive({
      profile: { name: moi.name, model: me.model, seed: me.seed },
      onWelcome: (d) => {
        visitors.live.clear();
        d.peers.forEach((p) => visitors.live.add(p));
        showOnline();
      },
      onJoin: (p) => {
        visitors.live.add(p);
        showOnline();
        hud.toast(L(`${p.name} entre dans le musée`, `${p.name} enters the museum`));
      },
      onMove: (d) => visitors.live.move(d),
      onLeave: (id) => { visitors.live.remove(id); showOnline(); },
      onStatus: (s) => {
        if (s === "online") return;
        visitors.live.clear();
        hud.setOnline(0, false);
        if (s === "full") hud.toast(L("Le musée en ligne est complet : visite en solo", "The online museum is full: solo visit"));
      },
    });
  }
  const liveLast = { x: NaN, z: NaN };
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  /* Arrivée : portes, travelling, flash blanc, Hall ----------------------- */
  const intro = createIntro({
    camera,
    doors: world.doors,
    title: world.title,
    onImpact: (k) => sound.impact(k),
    onDoors: () => sound.door(),
    from: world.plan.doors?.outside ?? [0, world.plan.eye, 21.5],
    to: world.plan.doors?.threshold ?? [0, world.plan.eye, 8.6],
    flash: document.querySelector("[data-flash]"),
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    onReveal: () => hud.reveal(),
    onGesture: () => { if (!coarse) controls.lock(); },
    onCut: () => {
      queue.visible = false; // dehors : plus visible une fois dans le Hall
      startLive();
      controls.teleport(spawn.pos[0], spawn.pos[2], spawn.yaw);
      controls.update(0.016);
      renderer.shadowMap.needsUpdate = true;
      hud.enter();
    },
  });
  // changement de langue : on reprend là où l'on était, sans rejouer l'arrivée
  const resume = takeResume();
  if (resume) {
    if (world.title) world.title.group.visible = false;
    queue.visible = false;
    controls.teleport(resume.x, resume.z, resume.yaw ?? 0, resume.pitch ?? 0);
    controls.update(0.016);
    hud.reveal();
    hud.enter();
    startLive();
  } else {
    // l'arrivée part quand le visiteur a validé son billet
    entranceP.then((e) => (e ? e.done : null)).then(() => intro.start());
  }
  hud.requestLang = () => {
    const st = controls.state;
    switchLanguage(LANG === "en" ? "fr" : "en", { x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch ?? 0 });
  };

  /* Boucle ---------------------------------------------------------------- */
  let last = performance.now();
  const lastEar = camera.position.clone();
  let time = 0;
  let mapTimer = 0;
  let clockTimer = 0;
  let clockKey = "";
  let mapKey = "";
  const perf = { acc: 0, n: 0, t: 0 };

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;

    const animating = interaction.animate(dt);
    if (intro.active && !started) intro.update(dt);
    else if (!animating && !interaction.inspecting) controls.update(dt);
    if (intro.active && started) intro.update(dt); // le flash se dissipe pendant que l'on marche déjà

    const s = controls.state;
    const room = roomAt(world.plan, s.x, s.z);
    if (room && room !== currentRoom) {
      currentRoom = room;
      lighting.assign(room, camera.position);
      daylight.setRoom(room);
      if (started) hud.setRoom(room);
    }
    lighting.update(dt, time);
    daylight.update(dt, time);
    // horloge du guide et du totem : une fois par minute (ou en continu pendant un aperçu)
    clockTimer += dt;
    if (clockTimer > (daylight.previewing ? 0.25 : 15)) {
      clockTimer = 0;
      const info = daylight.info();
      const key = `${info.phase}|${info.time.getHours()}:${info.time.getMinutes()}|${info.preview}`;
      if (key !== clockKey) {
        clockKey = key;
        hud.setTime(info);
        dressed.jour.redraw(info);
      }
    }
    interaction.update(started && !interaction.inspecting && !boutique.isOpen && !hud.mapOpen && !visitors.talking && !commentDialog.isOpen);
    visitors.update(dt, time, camera, currentRoom);
    // ma position pour les autres visiteurs (le personnage regarde là où regarde la caméra)
    if (live && started) {
      const moving = Math.hypot(s.x - liveLast.x, s.z - liveLast.z) > 0.004;
      liveLast.x = s.x;
      liveLast.z = s.z;
      live.update(performance.now(), s.x, s.z, wrapAngle(s.yaw + Math.PI), moving);
    }
    hunt.update(dt);
    // son : écoute à la caméra, pas selon la distance marchée, réverbération de la salle
    const moved = started && !interaction.inspecting ? Math.hypot(camera.position.x - lastEar.x, camera.position.z - lastEar.z) : 0;
    lastEar.copy(camera.position);
    const where = started ? currentRoom : roomAt(world.plan, camera.position.x, camera.position.z) ?? "dehors";
    sound.setRoom(where);
    sound.update(dt, camera, moved < 1.5 ? moved : 0, where);
    if (visitors.talking) {
      const head = visitors.headOf(visitors.talking).project(camera);
      dialogue.place((head.x * 0.5 + 0.5) * innerWidth, (-head.y * 0.5 + 0.5) * innerHeight, head.z < 1);
      // on s'éloigne : la conversation s'arrête
      const t = visitors.talking;
      if (Math.hypot(camera.position.x - t.x, camera.position.z - t.z) > 6) endTalk();
    }
    if (inspectId) inspectPanel.update(artRect(inspectId), interaction.explorePan);

    // carte de la table : repeinte quand le visiteur bouge dans le Hall ou survole une salle
    mapTimer += dt;
    if (currentRoom === "hall" && mapTimer > 0.2) {
      mapTimer = 0;
      const key = `${s.x.toFixed(1)}|${s.z.toFixed(1)}|${s.yaw.toFixed(1)}|${interaction.mapHover}`;
      if (key !== mapKey) {
        mapKey = key;
        dressed.map.redraw({ x: s.x, z: s.z, yaw: s.yaw }, interaction.mapHover);
      }
    }

    renderer.render(scene, camera);

    // résolution adaptative : vise 60 fps
    perf.acc += dt;
    perf.n++;
    perf.t += dt;
    if (perf.t > 2) {
      const avg = perf.acc / perf.n;
      const max = Math.min(devicePixelRatio, quality.maxRatio);
      let next = ratio;
      if (avg > 1 / 52 && ratio > 0.7) next = Math.max(0.7, ratio - 0.15);
      else if (avg < 1 / 75 && ratio < max) next = Math.min(max, ratio + 0.1);
      if (next !== ratio) {
        ratio = next;
        renderer.setPixelRatio(ratio);
        renderer.setSize(innerWidth, innerHeight);
        lighting.setPixelRatio(ratio);
      }
      perf.acc = perf.n = perf.t = 0;
    }
  });
}

boot();
