/**
 * Musée de Manech — point d'entrée.
 * Charge le bâtiment (Blender → GLB), l'habille, l'éclaire, puis lance la visite
 * à la première personne. Boucle de rendu unique, résolution adaptative pour tenir 60 fps.
 */
import { L } from "./core/i18n.js";
import { SOLEIL_DEDANS, TACTILE, consigne, echelleTexte, miseEnPage } from "./core/device.js";
import { initWasm } from "./core/wasm.js";
import * as THREE from "three";
import { loadMuseum, loadPlan, roomAt } from "./world/museum.js";
import { createLighting } from "./world/lighting.js";
import { createDaylight } from "./world/daylight.js";
import { creerVisibilite } from "./world/visibilite.js";
import { creerMiroir } from "./world/miroir.js";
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
import { createFeuille } from "./ui/feuille.js";
import { createCommentDialog } from "./ui/comment-dialog.js";
import { createDialogue } from "./ui/dialogue.js";
import { createVisitors } from "./world/visitors.js";
import { creerFigurants } from "./world/figurants.js";
import { MENTION, PREMIER, replique } from "./data/figurants.js";
import { metier } from "./data/distribution.js";
import { comments } from "./data/comments.js";
import { createBoutique, loadGuestbook } from "./ui/boutique.js";
import { guestbook } from "./data/guestbook.js";
import { visitCount } from "./data/visits.js";
import { trackSession } from "./data/session.js";
import { moi } from "./data/moi.js";
import { createEntrance } from "./ui/entrance.js";
import { createLive } from "./core/live.js";
import { api } from "./core/api.js";
import { loadFonts } from "./core/canvas.js";
import { exhibitById, exhibitsInRoom } from "./data/collection.js";
import { roomOrder } from "./data/rooms.js";
import { createNavigation } from "./player/navigation.js";
import { createWayfinding } from "./world/wayfinding.js";
import { createHalo } from "./ui/halo.js";
import { createTour } from "./ui/tour.js";
import { COUPURES, RAISONS, proposerReprise, replierEnTexte } from "./ui/repli.js";
import { lumiere, rendreImages, simplifier } from "./world/matieres.js";
import { GALERIE_URL } from "./data/musee.js";

const coarse = TACTILE;
const quality = { sunShadow: coarse ? 1024 : 2048, dust: coarse ? 180 : 520, maxRatio: coarse ? 1.5 : 1.75, reflets: coarse ? 128 : 256 };

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

document.documentElement.classList.add("est-lance"); // secours.js n'a plus rien à surveiller
applyStaticEnglish();
// version texte : générée depuis les mêmes sources que le musée 3D, avant tout chargement 3D
renderTexte();

async function boot() {
  const stage = document.querySelector("[data-stage]");
  if (!webglAvailable()) return replierEnTexte(RAISONS.webgl);
  await initWasm();
  // nombre de visiteurs du site (file d'attente devant le musée), demandé pendant le chargement
  const visitsP = visitCount();
  // fréquentation (entrées / temps passé) pour le tableau de bord du créateur
  trackSession();
  // Gestionnaire audio créé tôt pour être débloqué de manière synchrone au clic sur « Entrer dans le musée »
  const sound = createSound();
  const unlockFallback = () => sound.unlock({ fadeIn: 1.5 });
  addEventListener("pointerdown", unlockFallback, { capture: true, once: true });
  addEventListener("keydown", unlockFallback, { capture: true, once: true });
  addEventListener("pagehide", () => sound.dispose());

  // billet d'entrée (pseudo, personnage, visite en ligne), rempli pendant le chargement ;
  // pas de billet quand on reprend la visite après un changement de langue
  const resuming = (() => { try { return Boolean(sessionStorage.getItem("musee:reprise")); } catch { return false; } })();
  // le créateur, reconnu par le serveur (son adresse n'est jamais dans le site), entre directement
  // sous le nom « Manech » avec son personnage exclusif ; les autres remplissent leur billet
  const entranceP = api.whoami().then((isOwner) => {
    if (isOwner) { moi.setOwner(); return null; }
    return resuming ? null : createEntrance({ onSubmit: () => sound.unlock({ fadeIn: 1.5 }) });
  });

  /* Rendu ----------------------------------------------------------------- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch (err) {
    console.error(err);
    return replierEnTexte(RAISONS.webgl);
  }
  const avis = []; // ce qui manque se dit une fois dans le Hall, jamais derrière le billet
  // un shader refusé par la carte graphique : la visite continue avec un éclairage simplifié
  let shaderRefuse = new URLSearchParams(location.search).has("simple");
  renderer.debug.onShaderError = (gl, programme, vs, fs) => {
    shaderRefuse = true;
    console.warn("Shader refusé", gl.getProgramInfoLog(programme), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
  };
  let ratio = Math.min(devicePixelRatio, quality.maxRatio);
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // courbe neutre : les teintes du nuancier et des œuvres restent justes, les noirs ne se bouchent pas
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.className = "stage__canvas";
  renderer.domElement.setAttribute("aria-label", L("Vue en trois dimensions du musée", "Three-dimensional view of the museum"));
  renderer.domElement.setAttribute("role", "img");
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1E1512");
  const camera = new THREE.PerspectiveCamera(coarse ? 72 : 68, innerWidth / innerHeight, 0.05, 190);
  camera.rotation.order = "YXZ";
  sound.attach(camera, scene);

  /* Chargement ------------------------------------------------------------ */
  let world;
  let plan;
  try {
    plan = await loadPlan();
  } catch (err) {
    console.error(err);
    return replierEnTexte(RAISONS.chargement);
  }
  const hud = createHUD({
    plan,
    // fin de la cinématique : visite active tout de suite, sans fenêtre à fermer.
    // Le regard souris se verrouille au premier clic dans la scène (geste requis par le navigateur).
    onEnter: () => {
      started = true;
      hud.setRoom(currentRoom ?? "hall", { discret: true });
      tour?.invite();
      avis.forEach((texte, i) => setTimeout(() => hud.toast(texte, 7000), 3000 + i * 7600));
    },
    onTeleport: (id) => teleportTo(id),
    onMapOpen: () => { controls.unlock(); controls.setEnabled(false); },
    onMapClose: () => { if (!interaction.inspecting) { controls.setEnabled(true); relock(); } },
  });
  try {
    [world] = await Promise.all([loadMuseum(plan, (p) => hud.progress(p * 0.9)), loadFonts()]);
  } catch (err) {
    console.error(err);
    return replierEnTexte(RAISONS.chargement);
  }
  scene.add(world.root);

  const dressed = dressMuseum(world, { guestbookEntries: loadGuestbook() });
  const lighting = createLighting(renderer, scene, world.plan, { quality });
  const visibilite = creerVisibilite(world.plan, world.groupes);
  const vivants = []; // les reflets d'une salle sont capturés une fois pour toutes : les visiteurs, qui bougent, n'y figurent pas
  const daylight = createDaylight({
    renderer, scene, world, lighting, quality, visibilite,
    hideDuringBake: () => [...lighting.effects, daylight.shafts, ...vivants],
  });

  const controls = createControls(camera, renderer.domElement, world.colliders, {
    eye: world.plan.eye,
    onLockChange: (v) => {
      hud.setLocked(v);
      if (v) hud.hint(null);
    },
    onTurnKey: () => interaction.viserCentre(),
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
  let reading = null; // surface en cours de lecture (panneau, cartel, objet posé)
  let lu = null; // son nom, pour retrouver son texte

  const inspectPanel = createInspectPanel({
    onClose: () => closeInspect(),
    onStep: stepExhibit,
    onComment: (ex) => commentDialog.open(ex),
  });
  const feuille = createFeuille({ onClose: () => closeInspect() });
  const boutique = createBoutique({
    // relock() part dans le même geste que le clic de fermeture : pas de second clic sur la scène
    onClose: () => { sound.playCartelClose(); controls.setEnabled(true); relock(); },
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

  /* Orientation : marche assistée, balisage, halo de survol, visite guidée ---- */
  const nav = createNavigation(world.plan);
  const wayfinding = createWayfinding({ scene, plan: world.plan, nav });
  for (const b of wayfinding.blades) interaction.addTarget(b.mesh, { kind: "walkto", id: b.room, hint: L(`Aller à pied : ${b.title}`, `Walk to: ${b.title}`) });
  const halo = createHalo();

  /** Marche assistée jusqu'à (x, z), puis se tourne vers `face` ({yaw, pitch}). */
  function goTo(x, z, { face = null, done = null } = {}) {
    if (interaction.inspecting) closeInspect(true);
    const s = controls.state;
    const path = nav.path(s.x, s.z, x, z);
    if (!path) {
      hud.toast(L("Cet endroit n'est pas accessible à pied", "That spot cannot be reached on foot"));
      return false;
    }
    const end = path[path.length - 1];
    wayfinding.setTarget({ x: end[0], z: end[1] });
    controls.walk(path, {
      face,
      done: () => { wayfinding.setTarget(null); done?.(); },
      cancel: () => { wayfinding.setTarget(null); tour?.interrupted(); },
    });
    return true;
  }

  /** Point d'observation devant une surface habillée (panneau, comptoir, livre d'or…). */
  function standFor(meshName, dist = 2.2) {
    const mesh = world.dyn.get(meshName);
    if (!mesh) return null;
    const b = new THREE.Box3().setFromObject(mesh);
    const c = b.getCenter(new THREE.Vector3());
    const size = b.getSize(new THREE.Vector3());
    // assez de recul pour embrasser toute la surface (panneaux de 4 m du Hall)
    dist = Math.max(dist, Math.max(size.x, size.z) * 0.95);
    const room = world.plan.rooms.find((r) => r.id === roomAt(world.plan, c.x, c.z)) ?? world.plan.rooms[0];
    const rc = [(room.min[0] + room.max[0]) / 2, (room.min[1] + room.max[1]) / 2];
    let nx = 0, nz = 0;
    if (size.x < size.z && size.x < 0.3) nx = Math.sign(rc[0] - c.x) || 1;
    else if (size.z < 0.3) nz = Math.sign(rc[1] - c.z) || 1;
    else {
      const dx = rc[0] - c.x, dz = rc[1] - c.z;
      const l = Math.hypot(dx, dz) || 1;
      nx = dx / l; nz = dz / l;
    }
    const p = nav.snap(c.x + nx * dist, c.z + nz * dist, 10);
    if (!p) return null;
    const pitch = Math.atan2(c.y - world.plan.eye, Math.hypot(c.x - p[0], c.z - p[1]));
    return { x: p[0], z: p[1], face: { yaw: Math.atan2(-(c.x - p[0]), -(c.z - p[1])), pitch: Math.max(-0.6, Math.min(0.35, pitch)) } };
  }
  function standForArt(id) {
    const a = world.plan.art.find((x) => x.id === id);
    if (!a) return null;
    const d = Math.max(3.2, Math.min(6.5, a.width * 1.05));
    const p = nav.snap(a.center[0] + a.normal[0] * d, a.center[2] + a.normal[2] * d, 12);
    return p && { x: p[0], z: p[1], face: { yaw: Math.atan2(a.normal[0], a.normal[2]), pitch: 0.12 } };
  }

  const clip = (t, n = 230) => (t && t.length > n ? `${t.slice(0, t.lastIndexOf(" ", n))}…` : t ?? "");
  const tourStops = [
    {
      id: "accueil", where: () => standFor("PANEL_profil", 2.6),
      title: L("Accueil : le conservateur", "Welcome: the curator"),
      text: L("Les trois grands panneaux du Hall racontent qui est Manech, comment il travaille et d'où il vient. Au sol, les flèches de laiton mènent aux trois ailes.", "The three large panels in the Hall tell you who Manech is, how he works and where he comes from. The brass arrows on the floor lead to the three wings."),
      action: L("Lire le panneau", "Read the panel"),
      run: () => act({ kind: "read" }, { object: world.dyn.get("PANEL_profil") }),
    },
    ...exhibitsInRoom("rouge").filter((ex) => !ex.reserved).map((ex) => ({
      id: ex.id, where: () => standForArt(ex.id),
      title: L(`Projet ${ex.numeral} : ${ex.title}`, `Project ${ex.numeral}: ${ex.title}`),
      text: clip(ex.summary),
      action: L("Examiner l'œuvre", "Examine the work"),
      run: () => openExhibit(ex.id),
    })),
    {
      id: "galerie", where: () => ({ x: 16.4, z: -0.6, face: { yaw: 0, pitch: 0.08 } }),
      title: L("La galerie de dessins", "The drawing gallery"),
      text: L("Dessins et peintures sont accrochés serrés, comme dans un Salon. Choisissez une œuvre pour la voir de près, avec son cartel et le lien vers sa page en ligne.", "Drawings and paintings hang close together, Salon-style. Pick a work to see it up close, with its label and a link to its page online."),
      action: L("Examiner les œuvres", "Examine the works"),
      run: () => (galleryExhibits.length ? openExhibit(galleryExhibits[0].id) : open(GALERIE_URL, "_blank", "noopener")),
    },
    {
      id: "contact", where: () => standFor("DESK_contact", 1.6),
      title: L("Écrire au conservateur", "Write to the curator"),
      text: L("Au comptoir, un billet pour un message, une idée de projet ou une question. La réponse arrive par courriel.", "At the counter, a ticket for a message, a project idea or a question. The reply comes by email."),
      action: L("Écrire un billet", "Write a ticket"),
      run: () => act({ kind: "contact" }),
    },
    {
      id: "livre", where: () => standFor("GUESTBOOK_page", 1.5),
      title: L("Le livre d'or", "The guestbook"),
      text: L("Un mot pour finir la visite. Les signatures sont publiques : tous les visiteurs les lisent.", "A note to end the visit. Signatures are public and every visitor can read them."),
      action: L("Signer le livre d'or", "Sign the guestbook"),
      run: () => act({ kind: "guestbook" }),
    },
  ];
  const tour = createTour({
    stops: tourStops,
    onGo: (stop, done) => {
      if (interaction.inspecting) closeInspect(true);
      const w = stop.where();
      if (!w || !goTo(w.x, w.z, { face: w.face, done })) done();
    },
    onAction: (stop) => stop.run(),
    onEnd: () => controls.stopWalk(),
  });

  /* Visiteurs vivants : un par commentaire ------------------------------- */
  const visitors = await createVisitors({ scene, world, colliders: world.colliders, renderer, nav, vues: visibilite.vues });
  entranceP.then((e) => e?.attach(visitors.figure));
  // la file d'attente sur le parvis : une personne par visiteur du site, vue pendant l'arrivée
  const queue = visitors.queue(await visitsP, coarse ? 180 : 500);
  scene.add(queue);
  vivants.push(visitors.group, queue);

  /* Son et chasse aux moutons dorés --------------------------------------- */
  hud.setSound(sound.muted);
  hud.requestSound = () => hud.setSound(sound.toggleMute());
  const hunt = await createSheepHunt({ scene });
  for (const s of hunt.sheep) interaction.addTarget(s.mesh, { kind: "mouton", id: s.id, hint: L("Un mouton doré ! Cliquez pour l'attraper", "A golden sheep! Click to catch it") });
  hud.setSheep(hunt.count, hunt.total);
  const registerNpc = (npc) =>
    npc && interaction.addTarget(npc.proxy, {
      kind: "npc", id: npc.id, nom: npc.nom,
      geste: npc.comment ? L("Écouter", "Listen") : L("Parler", "Talk"),
      hint: npc.comment ? L(`Écouter ${npc.nom}`, `Listen to ${npc.nom}`) : L(`Parler à ${npc.nom}`, `Talk to ${npc.nom}`),
    });
  visitors.populate(comments.list());
  visitors.npcs.forEach(registerNpc);

  // des personnages du musée se promènent en attendant les commentaires ; ils laissent libres les seuils et les arrêts de la visite guidée
  const figurants = creerFigurants({
    world, nav, visiteurs: visitors, vues: visibilite.vues, oeuvres: dressed.gallery?.works ?? [],
    reserves: [
      ...world.plan.rooms.map(({ spawn: { pos } }) => ({ x: pos[0], z: pos[2], r: 1.7 })),
      ...tourStops.map((s) => s.where()).filter(Boolean).map(({ x, z }) => ({ x, z, r: 0.9 })),
    ],
    enVisite: () => started,
    arrivee: registerNpc,
    depart: (npc) => interaction.removeTarget(npc.proxy),
  });
  figurants.laisserPlace(comments.list().length);

  /** Aligne les visiteurs 3D sur la liste des commentaires publiés (ajouts d'autres visiteurs, retraits). */
  function reconcileVisitors() {
    const list = comments.list();
    const kept = new Set(list.map((c) => c.id));
    for (const npc of visitors.npcs.slice()) {
      if (!npc.comment || kept.has(npc.id)) continue;
      visitors.remove(npc.id);
      interaction.removeTarget(npc.proxy);
    }
    for (const c of list) if (!visitors.byId(c.id)) registerNpc(visitors.add(c));
    figurants.laisserPlace(list.length);
  }

  const commentDialog = createCommentDialog({
    // ouvert depuis l'examen d'une œuvre, on y revient ; ouvert par un figurant, on reprend la marche
    onClose: () => { if (!inspectId) { controls.setEnabled(true); relock(); } },
    onRemoved: () => {
      reconcileVisitors();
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
    onSpeakingChange: (v) => visitors.setSpeaking(v),
    onSeeWork: () => {
      const work = visitors.talking?.comment.work;
      endTalk();
      if (work) openExhibit(work);
    },
  });

  /** Un figurant dit une réplique (une autre s'il est abordé de nouveau) et propose l'action de ce qu'il regarde, ou de l'œuvre vers laquelle il va. */
  function saluer(npc) {
    const { salle, figurant: { arret, paroles } } = npc;
    const enRoute = npc.route.length > 0, ici = arret.salle === salle;
    const oeuvre = ici && arret.oeuvre ? exhibitOf(arret.oeuvre) : null;
    const item = ici && !enRoute && arret.objet ? dressed.items.get(arret.objet) : null;
    const faire = (libelle, f) => ({ libelle, faire: () => { endTalk(); f(); } });
    let action = null, mention = MENTION;
    if (oeuvre && salle === "rouge") {
      action = faire(L("Commenter cette œuvre", "Comment on this work"), () => { controls.setEnabled(false); commentDialog.open(oeuvre); });
      if (!comments.forWork(oeuvre.id).length) mention += `. ${PREMIER}`;
    } else if (oeuvre) action = faire(L("Examiner l'œuvre", "Examine the work"), () => act({ kind: "exhibit", id: oeuvre.id }));
    else if (item && item.kind !== "link") action = faire(item.invite ?? item.hint, () => act(item, { object: arret.objet }));
    else if (salle === "hall") action = faire(L("Suivre la visite guidée", "Follow the guided tour"), () => tour.start());
    paroles[salle] = (paroles[salle] ?? 0) + 1;
    dialogue.saluer({ nom: npc.nom, metier: metier(npc.personne.indice), titre: oeuvre?.title, enRoute, texte: replique(npc.personne.corps, salle, paroles[salle] % 2 === 0), mention, action });
  }

  let porteeVoix = 6.5; // au-delà, la conversation s'arrête ; abordé de plus loin, on garde cette distance et un pas de recul
  const _camRight = new THREE.Vector3();
  const _edgeWorld = new THREE.Vector3();
  function placeDialogue() {
    const npc = visitors.talking;
    if (!npc) return;
    camera.updateMatrixWorld();
    const { top, face, radius } = visitors.anchorOf(npc);
    _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _edgeWorld.copy(face).addScaledVector(_camRight, radius);
    const pt = top.project(camera);
    const pf = face.project(camera);
    const pe = _edgeWorld.project(camera);
    const topX = (pt.x * 0.5 + 0.5) * innerWidth;
    const topY = (-pt.y * 0.5 + 0.5) * innerHeight;
    const faceX = (pf.x * 0.5 + 0.5) * innerWidth;
    const faceY = (-pf.y * 0.5 + 0.5) * innerHeight;
    const halfWpx = Math.abs((pe.x * 0.5 + 0.5) * innerWidth - faceX);
    dialogue.place({ topX, topY, faceX, faceY, halfWpx, visible: pf.z < 1 && pt.z < 1 });
  }

  function endTalk({ relock: resume = false } = {}) {
    if (!visitors.talking && !dialogue.isOpen) return;
    visitors.endTalk();
    dialogue.close();
    if (resume) relock();
  }

  /* Actions --------------------------------------------------------------- */
  function teleportTo(id) {
    const room = world.plan.rooms.find((r) => r.id === id);
    if (!room) return;
    if (interaction.inspecting) closeInspect(true);
    sound.playTeleport();
    // les vantaux se referment, puis s'ouvrent sur le seuil : on fait les derniers pas dans la salle
    hud.fade(() => {
      const [x, , z] = room.spawn.pos;
      const { yaw } = room.spawn;
      const pas = reduit.matches ? 0 : 1.5;
      const x0 = x + Math.sin(yaw) * pas, z0 = z + Math.cos(yaw) * pas;
      const recul = pas && nav.walkable(x0, z0);
      controls.teleport(recul ? x0 : x, recul ? z0 : z, yaw);
      if (recul) controls.walk([[x0, z0], [x, z]], { face: { yaw, pitch: 0 } });
    });
  }
  const reduit = matchMedia("(prefers-reduced-motion: reduce)");

  /* Œuvres de la galerie (accrochage du Salon) : examinées comme les projets, id « g:<slug> » */
  const galleryWorks = dressed.gallery?.works ?? [];
  const galleryExhibits = galleryWorks.map((w) => ({ id: w.id, gallery: true, room: "expo", title: w.title, work: w }));
  const exhibitOf = (id) => exhibitById(id) ?? galleryExhibits.find((x) => x.id === id) ?? null;
  const listOf = (ex) => (ex.gallery ? galleryExhibits : exhibitsInRoom(ex.room));
  const artOf = (id) => world.plan.art.find((x) => x.id === id) ?? galleryWorks.find((w) => w.id === id);
  const padOf = (a) => (a.style === "vitrine" ? 0.15 : a.slug ? 0.1 : 0.35);

  function surfaceOf(id) {
    const a = artOf(id);
    return {
      center: new THREE.Vector3(...a.center),
      normal: new THREE.Vector3(...a.normal),
      width: a.width + padOf(a) * 2,
      height: a.height + padOf(a) * 2,
    };
  }

  /** Cadre de l'œuvre projeté à l'écran (en pixels), pour accrocher les étiquettes. */
  const corner = new THREE.Vector3();
  function artRect(id) {
    const a = artOf(id);
    const n = new THREE.Vector3(a.normal[0], 0, a.normal[2]).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(n);
    const pad = a.style === "vitrine" ? 0.05 : a.slug ? 0.06 : 0.32;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      corner.set(...a.center).addScaledVector(right, sx * (a.width / 2 + pad)).add(new THREE.Vector3(0, sy * (a.height / 2 + pad), 0)).project(camera);
      const px = (corner.x * 0.5 + 0.5) * innerWidth;
      const py = (-corner.y * 0.5 + 0.5) * innerHeight;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /* Suivi des œuvres consultées (badge sur la mini-carte et le grand plan) */
  const VISITED_KEY = "musee:visited";
  const visitedWorks = new Set((() => {
    try { return JSON.parse(localStorage.getItem(VISITED_KEY) || "[]"); } catch { return []; }
  })());
  const markVisited = (id) => {
    if (!id || visitedWorks.has(id)) return;
    visitedWorks.add(id);
    try { localStorage.setItem(VISITED_KEY, JSON.stringify([...visitedWorks])); } catch { /* stockage indisponible */ }
    hud.setVisited(visitedWorks);
  };
  hud.setVisited(visitedWorks);

  /** Place laissée à l'œuvre entre ses cartels : colonnes à gauche et à droite, commentaires et barre en bas. */
  function cadrage() {
    const W = innerWidth, H = innerHeight, mise = miseEnPage(), k = echelleTexte();
    // téléphone couché : l'œuvre à gauche, ses cartels en colonne à droite
    if (mise === "cote") return { fill: 0.46, fillH: 1 - (96 * k) / H, decalageX: 0.46, decalageY: (56 * k) / H };
    if (mise === "rangee") {
      const haut = 20, bas = Math.min(310 * k, H * 0.42);
      return { fill: 0.88, fillH: 1 - (haut + bas) / H, decalageY: (bas - haut) / H };
    }
    const colonne = Math.max(204 * k, Math.min(268 * k, W * 0.23)) + Math.max(26, Math.min(54, W * 0.04)) + 18;
    const haut = 34, bas = 196 * k;
    return { fill: Math.max(0.28, 1 - (2 * colonne) / W), fillH: Math.max(0.4, 1 - (haut + bas) / H), decalageY: (bas - haut) / H };
  }

  /** Lecture d'un panneau : il se range au-dessus de la feuille de salle ou à sa gauche ; sans elle, la consigne de retour garde sa bande en bas. */
  function lecture() {
    const W = innerWidth, H = innerHeight, k = echelleTexte(), f = feuille.place;
    if (f?.droite) return { fill: (1 - f.droite / W) * 0.86, fillH: 1 - 40 / H, decalageX: f.droite / W, decentrer: true };
    if (f) return { fill: 0.88, fillH: Math.max(0.12, 1 - (f.bas + 40) / H), decalageY: (f.bas - 8) / H, decentrer: true };
    return { fillH: Math.min(0.78, 1 - (96 * k) / H), decalageY: (48 * k) / H };
  }

  /** Cadre la surface lue et, sur un écran étroit, pose son texte à côté. Rejoué quand l'écran tourne. */
  function lire() {
    const f = feuille.open(lu);
    if (f) controls.unlock();
    interaction.focus(reading, lecture());
    hud.hint(f ? null : consigne(L("Clic ou Échap pour revenir", "Click or Esc to go back"), L("Touchez pour revenir", "Tap to go back")));
  }

  function openExhibit(id) {
    const ex = exhibitOf(id);
    if (!ex) return;
    const list = listOf(ex);
    inspectId = id;
    reading = null;
    feuille.close();
    controls.unlock();
    markVisited(id);
    interaction.focus(surfaceOf(id), { ...cadrage(), explore: true });
    inspectPanel.open(ex, list.indexOf(ex) + 1, list.length);
    hud.setInspecting(true);
    hud.hint(null);
  }

  function stepExhibit(d) {
    const ex = exhibitOf(inspectId);
    const list = listOf(ex);
    openExhibit(list[(list.indexOf(ex) + d + list.length) % list.length].id);
  }

  function closeInspect(instant = false) {
    if (!interaction.inspecting && !inspectId && !reading) return;
    if (!instant) sound.playCartelClose();
    inspectPanel.close();
    feuille.close();
    inspectId = null;
    reading = null;
    if (!instant) relock();
    const done = () => hud.setInspecting(false);
    if (instant) {
      interaction.release(done, { instant: true });
    } else {
      interaction.release(done);
    }
  }

  function act(item, hit) {
    if (visitors.talking && item.kind !== "npc") endTalk();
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
      case "exhibit": {
        // œuvre lointaine : le pilote y conduit d'abord, l'examen s'ouvre à l'arrivée
        const a = world.plan.art.find((x) => x.id === item.id);
        const far = a && Math.hypot(controls.state.x - a.center[0], controls.state.z - a.center[2]) > 7;
        const w = far && standForArt(item.id);
        if (w && goTo(w.x, w.z, { face: w.face, done: () => openExhibit(item.id) })) break;
        openExhibit(item.id);
        break;
      }
      case "walkto": {
        const room = world.plan.rooms.find((r) => r.id === item.id);
        if (room) goTo(room.spawn.pos[0], room.spawn.pos[2], { face: { yaw: room.spawn.yaw, pitch: 0 } });
        break;
      }
      case "read":
        reading = hit.object.userData.lecture ?? hit.object.userData.frame;
        lu = item.id;
        lire();
        hud.setInspecting(true);
        break;
      case "teleport":
        teleportTo(item.id);
        break;
      case "npc": {
        const npc = visitors.byId(item.id);
        if (!npc) break;
        controls.unlock();
        visitors.talk(npc);
        porteeVoix = Math.max(6.5, Math.hypot(camera.position.x - npc.x, camera.position.z - npc.z) + 1.5);
        // tourne doucement le regard vers le personnage pour cadrer son visage, ses gestes et sa bulle
        const dx = npc.x - controls.state.x;
        const dz = npc.z - controls.state.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.25) {
          const wantYaw = Math.atan2(-dx, -dz);
          const aimY = npc.visage;
          const wantPitch = Math.max(-0.35, Math.min(0.28, Math.atan2(aimY - world.plan.eye, dist)));
          controls.lookAt(wantYaw, wantPitch);
        }
        if (npc.figurant) saluer(npc);
        else dialogue.open(comments.list().find((c) => c.id === npc.id) ?? npc.comment, exhibitOf(npc.comment.work) ?? { title: npc.comment.work });
        npc.holder.updateMatrixWorld(true);
        placeDialogue();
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
        if (c.href.startsWith("mailto:")) {
          // la messagerie s'ouvre sur un message adressé à Manech ; l'adresse est aussi copiée,
          // au cas où aucune messagerie n'est configurée sur l'appareil
          location.href = c.href;
          navigator.clipboard?.writeText(c.value).catch(() => {});
          hud.toast(L(`Votre messagerie s'ouvre. Adresse copiée : ${c.value}`, `Your email app is opening. Address copied: ${c.value}`));
        }
        else open(c.href, "_blank", "noopener");
        break;
      }
      case "contact":
        controls.unlock();
        controls.setEnabled(false);
        boutique.openTicket();
        break;
      case "salon": {
        // une œuvre de l'accrochage : zoom et cartel, comme les projets ; le lien vers la galerie est dans le cartel
        const work = hit?.uv && item.workAt(hit.uv);
        if (work) {
          sound.open();
          openExhibit(work.id);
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
    if (inspectId) return;
    const ndc = controls.state.locked ? new THREE.Vector2(0, 0) : ndcOf(e);
    if (visitors.talking) {
      // un clic sur un autre visiteur change d'interlocuteur ; un clic ailleurs ferme la bulle
      if (!interaction.click(ndc)) endTalk();
      return;
    }
    const used = interaction.click(ndc);
    if (used) return;
    // souris : le premier clic verrouille le regard (comme avant) ; regard verrouillé ou tactile,
    // un clic au sol visé lance la marche assistée jusque-là
    if (!controls.state.locked && !coarse) {
      hud.hint(null);
      controls.lock();
      return;
    }
    const floor = interaction.floorAt(ndc);
    if (floor && nav.walkable(floor.x, floor.z)) {
      hud.hint(null);
      goTo(floor.x, floor.z);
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
      else if (hud.goOpen) hud.toggleGo(false);
      else if (controls.walking) controls.stopWalk();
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
    if (e.code === "KeyG") {
      e.preventDefault();
      if (hud.goOpen) hud.toggleGo(false);
      else { controls.unlock(); hud.toggleGo(true); }
      return;
    }
    if (e.code === "KeyM" || e.key === "m" || e.key === "M") {
      e.preventDefault();
      hud.requestMap();
      return;
    }
    // au clavier seul : Entrée agit sur ce que l'on a devant soi
    if ((e.key === "Enter" || e.code === "KeyF") && !e.repeat && !e.target.closest?.("button, a, [tabindex='0']:not(canvas)")) {
      if (reading) { e.preventDefault(); return closeInspect(); }
      if (inspectId || visitors.talking || hud.goOpen) return;
      interaction.viserCentre();
      const centre = new THREE.Vector2(0, 0);
      if (interaction.click(centre)) { e.preventDefault(); return; }
      const sol = interaction.floorAt(centre);
      if (sol && nav.walkable(sol.x, sol.z)) { e.preventDefault(); goTo(sol.x, sol.z); }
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

  hud.requestGo = (id) => {
    if (id === "tour") {
      tour.start();
      return;
    }
    controls.stopWalk();
    teleportTo(id);
  };
  hud.requestGuestbook = () => act({ kind: "guestbook" });
  hud.requestTicket = () => act({ kind: "contact" });

  hud.requestMap = () => {
    if (hud.mapOpen) return hud.closeMap();
    if (inspectId || reading) closeInspect(true);
    const s = controls.state;
    hud.openMap({ x: s.x, z: s.z, yaw: s.yaw });
  };

  let recadrer = 0;
  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    // téléphone tourné pendant l'examen ou la lecture : la surface se recadre pour sa nouvelle place
    clearTimeout(recadrer);
    recadrer = setTimeout(() => {
      if (inspectId) interaction.focus(surfaceOf(inspectId), { ...cadrage(), explore: true });
      else if (reading) lire();
    }, 160);
  });

  // Accès de diagnostic, seulement avec ?debug dans l'adresse
  if (new URLSearchParams(location.search).has("debug")) {
    window.__musee = { THREE, camera, controls, interaction, world, nav, goTo, tour, teleportTo, openExhibit, closeInspect, renderer, daylight, lighting, visibilite, visitors, figurants, comments, act, sound };
  }

  /* Préchauffage : compile les shaders avant d'ouvrir les portes ---------- */
  const r0 = roomAt(world.plan, spawn.pos[0], spawn.pos[2]);
  currentRoom = r0;
  daylight.start(r0, { parvis: true });
  hud.setTime(daylight.info());
  dressed.jour.redraw(daylight.info());
  controls.update(0.016);
  visibilite.toutVoir(true);
  await renderer.compileAsync(scene, camera);
  if (shaderRefuse) {
    simplifier(scene);
    await renderer.compileAsync(scene, camera);
    avis.push(L("Votre carte graphique refuse l'éclairage du musée : la visite continue en version simplifiée.", "Your graphics card rejects the museum's lighting: the visit continues in a simplified version."));
  }
  if (!visitors.figure) avis.push(L("Les visiteurs n'ont pas pu entrer. Leurs commentaires se lisent sur chaque œuvre.", "The visitors could not come in. Their comments can be read on each work."));
  // les glaces des toilettes renvoient vraiment la pièce ; sur téléphone, elles gardent le reflet capturé de la salle
  const miroir = coarse || shaderRefuse ? null : creerMiroir({
    renderer, scene, groupe: world.groupes.wc, visibilite, visiteurs: visitors,
    cacher: () => [...lighting.effects, daylight.shafts],
  });
  if (window.__musee) window.__musee.miroir = miroir;
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  rendreImages(renderer, scene);
  visibilite.toutVoir(false);
  hud.progress(1);
  hud.ready();
  entranceP.then((e) => e?.ready());

  /* Visite en direct : les autres personnes connectées, avec leur personnage et leur pseudo ---- */
  let live = null;
  const showOnline = () => hud.setOnline(visitors.live.count + 1, true);
  function startLive() {
    if (moi.owner && !live) hud.toast(L("Bonjour Manech, connecté en créateur", "Hello Manech, signed in as creator"));
    const me = moi.get();
    visitors.seVoir(me);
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
      if (SOLEIL_DEDANS) renderer.shadowMap.needsUpdate = true;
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

  /** Jamais d'image figée sans un mot : un feuillet dit ce qui s'est passé et propose de reprendre au même endroit. */
  function interrompre(coupure) {
    renderer.setAnimationLoop(null);
    controls.unlock();
    controls.setEnabled(false);
    const st = controls.state;
    proposerReprise(coupure, () => switchLanguage(LANG, { x: st.x, z: st.z, yaw: st.yaw, pitch: st.pitch ?? 0 }));
  }
  // la carte graphique peut reprendre sa mémoire (veille, pilote, onglet gourmand)
  renderer.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); interrompre(COUPURES.carte); });

  /* Boucle ---------------------------------------------------------------- */
  let last = performance.now();
  const lastEar = camera.position.clone();
  let time = 0;
  let miniTimer = 0;
  let miniKey = "";
  let clockTimer = 0;
  let clockKey = "";
  let salleSurvolee = null;
  let lastHoverObj = null;
  let promenade = 0;
  const perf = { acc: 0, n: 0, t: 0 };
  let plafond = { ratio: 0, jusqua: 0 };
  let courant = 0;
  // l'épaisseur des murs et les seuils comptent encore comme « dedans »
  const enPleinAir = (x, z) => !world.plan.rooms.some((r) => x > r.min[0] - 0.7 && x < r.max[0] + 0.7 && z > r.min[1] - 0.7 && z < r.max[1] + 0.7);

  function image() {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;

    const animating = interaction.animate(dt);
    if (intro.active && !started) intro.update(dt);
    else if (!animating && !interaction.inspecting) controls.update(dt);
    if (intro.active && started) intro.update(dt); // le flash se dissipe pendant que l'on marche déjà
    camera.updateMatrixWorld();

    const s = controls.state;
    const room = roomAt(world.plan, s.x, s.z);
    if (room && room !== currentRoom) {
      currentRoom = room;
      daylight.setRoom(room);
      if (started) hud.setRoom(room);
    }
    // pendant l'arrivée, l'œil est celui de la caméra, encore sur le parvis ; ensuite, celui du visiteur
    daylight.setDehors(started ? !room && enPleinAir(s.x, s.z) : enPleinAir(camera.position.x, camera.position.z));
    lighting.update(dt, time);
    daylight.update(dt, time);
    // rideaux du passage : ils bougent à peine, et davantage quand on vient de les frôler
    if (!reduit.matches) {
      const frole = Math.abs(s.x) < 2.2 && Math.abs(s.z + 8.6) < 1.6 ? Math.min(1, Math.hypot(s.vx, s.vz) / 3) : 0;
      courant += (frole - courant) * (1 - Math.exp(-dt * (frole > courant ? 5 : 0.8)));
      lumiere.uVent.value.set(time, courant);
    }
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
    const free = started && !interaction.inspecting && !boutique.isOpen && !hud.mapOpen && !hud.goOpen && !visitors.talking && !commentDialog.isOpen;
    interaction.update(free);
    const hover = free ? interaction.hover : null;
    const hoverObj = hover ? hover.work ?? hover.mesh : null;
    if (hoverObj && hoverObj !== lastHoverObj) sound.playHover();
    lastHoverObj = hoverObj;
    halo.update(hover, camera, interaction.clavier);
    hud.setAiming(Boolean(hover));
    wayfinding.hoverFloor(free && !hover && controls.state.locked ? interaction.floor : null);
    wayfinding.update(dt);
    tour.hide(!free);
    const { surface } = interaction;
    visitors.update(dt, time, camera, { salle: currentRoom, vx: surface ? 0 : s.vx, vz: surface ? 0 : s.vz, surface });
    figurants.update(dt);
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
      placeDialogue();
      // on s'éloigne : la conversation s'arrête
      const t = visitors.talking;
      if (Math.hypot(camera.position.x - t.x, camera.position.z - t.z) > porteeVoix) endTalk();
    }
    if (inspectId) inspectPanel.update(artRect(inspectId), interaction.explorePan);

    // mini-carte temps réel + estompement de l'aide contrôles dès la première marche
    if (started && Math.hypot(s.vx, s.vz) > 0.25) {
      hud.markMoved();
      // trois secondes de marche libre : l'invitation à la visite guidée se range d'elle-même
      if (!controls.walking && (promenade += dt) > 3) tour.promenade();
    }
    miniTimer += dt;
    if (started && miniTimer > 0.08) {
      miniTimer = 0;
      const mk = `${s.x.toFixed(1)}|${s.z.toFixed(1)}|${s.yaw.toFixed(2)}`;
      if (mk !== miniKey) {
        miniKey = mk;
        hud.updatePlayer({ x: s.x, z: s.z, yaw: s.yaw });
      }
    }

    // table du Hall : le repère suit le visiteur, le plan ne se repeint que si la salle survolée change
    if (interaction.mapHover !== salleSurvolee) dressed.map.survoler(salleSurvolee = interaction.mapHover);
    dressed.map.placer(s, salleSurvolee === currentRoom);

    miroir?.rendre(camera, currentRoom);
    // toujours, même quand tout se dessine : les visiteurs se montrent d'après cette liste de salles
    visibilite.update(camera);
    // le soleil a bougé : une image où tout le bâtiment projette son ombre
    if (renderer.shadowMap.needsUpdate) visibilite.toutVoir(true);
    renderer.render(scene, camera);
    visibilite.toutVoir(false);

    // résolution adaptative : vise 60 fps
    perf.acc += dt;
    perf.n++;
    perf.t += dt;
    if (perf.t > 2) {
      const avg = perf.acc / perf.n;
      const max = Math.min(devicePixelRatio, quality.maxRatio);
      let next = ratio;
      if (avg > 1 / 52 && ratio > 0.7) {
        next = Math.max(0.7, ratio - 0.15);
        plafond = { ratio: next, jusqua: now + 25000 }; // cette netteté est trop chère : on n'y retourne pas tout de suite
      } else if (avg < 1 / 58 && ratio < max && (now > plafond.jusqua || ratio + 0.05 < plafond.ratio)) {
        next = Math.min(max, ratio + 0.1);
      }
      if (avg > 1 / 52 && ratio <= 0.85) miroir?.couper(); // la netteté a déjà baissé : le reflet calculé s'arrête là
      if (next !== ratio) {
        ratio = next;
        renderer.setPixelRatio(ratio);
        renderer.setSize(innerWidth, innerHeight);
        lighting.setPixelRatio(ratio);
      }
      perf.acc = perf.n = perf.t = 0;
    }
  }
  let ratees = 0;
  renderer.setAnimationLoop(() => {
    // version texte ouverte par-dessus la visite : rien à dessiner, la carte graphique se repose
    if (document.documentElement.classList.contains("show-texte")) return;
    try {
      image();
      ratees = 0;
    } catch (err) {
      // une image ratée n'arrête pas la visite ; une série entière, si
      if (!ratees++) console.error(err);
      if (ratees > 60) interrompre(COUPURES.erreur);
    }
  });
}

boot().catch((err) => {
  console.error(err);
  replierEnTexte(RAISONS.panne);
});
