/**
 * Désignation et examen.
 * - Survol : rayon depuis le centre de l'écran (souris verrouillée) ou sous le curseur ;
 *   les murs masquent ce qui est derrière eux.
 * - Clic : action de l'objet (examiner, lire, se téléporter, ouvrir un lien, un formulaire...).
 * - Examen : la caméra glisse face à l'œuvre ou au panneau, puis revient au point de départ.
 *   Devant une œuvre, le curseur fait glisser la caméra (exploration) et la molette zoome.
 */
import { L } from "../core/i18n.js";
import * as THREE from "three";
import { rooms } from "../data/rooms.js";

const REACH = 11;
const FLOOR_REACH = 28;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function createInteraction({ camera, dom, world, dressed, controls, onHint, onAction }) {
  const ray = new THREE.Raycaster();
  ray.far = FLOOR_REACH;
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const groundHit = new THREE.Vector3();
  const targets = [...dressed.items.keys()];
  const pickables = [...targets, world.occlusion]; // murs simplifiés : le rayon s'arrête à la salle
  const pointer = new THREE.Vector2();
  let pointerKnown = false;
  const CENTRE = new THREE.Vector2(0, 0);
  let hovered = null;
  let hoverHit = null;
  let mapHover = null;
  let salonHover = null;
  let label = null;
  let floor = null;
  let frame = 0;

  // suivi du curseur sur toute la fenêtre : les étiquettes d'examen recouvrent la scène
  addEventListener("pointermove", (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    pointerKnown = true;
  });

  /** Objet désigné (à portée), sinon point du sol visible sous le rayon (clic pour s'y rendre). */
  function cast(ndc) {
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit && hit.distance <= REACH && dressed.items.has(hit.object)) return { hit, floor: null };
    let point = null;
    if (ray.ray.direction.y < -0.04 && ray.ray.intersectPlane(ground, groundHit)) {
      const d = groundHit.distanceTo(ray.ray.origin);
      if (d < FLOOR_REACH && (!hit || hit.distance > d)) point = groundHit.clone();
    }
    return { hit: null, floor: point };
  }
  const pick = (ndc) => cast(ndc).hit;

  // la lampe monte sur ce que l'on regarde et redescend quand on s'en détourne
  const lueurs = new Map();
  function animerLueurs(dt) {
    for (const [m, but] of lueurs) {
      m.emissiveIntensity += (but - m.emissiveIntensity) * (1 - Math.exp(-dt * (but > m.emissiveIntensity ? 7 : 4)));
      if (Math.abs(but - m.emissiveIntensity) < 0.002) { m.emissiveIntensity = but; lueurs.delete(m); }
    }
  }

  function setHovered(mesh) {
    if (hovered === mesh) return;
    if (hovered?.material?.emissiveIntensity !== undefined) lueurs.set(hovered.material, hovered.userData.baseEmissive ?? 0);
    hovered = mesh;
    if (hovered?.material?.emissiveIntensity !== undefined && !hovered.userData.noGlow) lueurs.set(hovered.material, (hovered.userData.baseEmissive ?? 0) + 0.22);
    const item = hovered && dressed.items.get(hovered);
    label = item ? item.hint : null;
    dom.style.cursor = item && !controls.state.locked ? "pointer" : "";
  }

  function update(active) {
    if (!active) {
      setHovered(null);
      floor = null;
      return;
    }
    if (++frame % 2) return;
    const ndc = controls.state.locked || !pointerKnown ? CENTRE : pointer;
    const c = cast(ndc);
    hoverHit = c.hit;
    floor = c.floor;
    setHovered(hoverHit?.object ?? null);
    const item = hoverHit && dressed.items.get(hoverHit.object);
    // accrochage de la galerie : le titre de l'œuvre visée, pas celui de tout le mur
    const work = item?.kind === "salon" && hoverHit.uv ? item.workAt(hoverHit.uv) : null;
    if (item?.kind === "salon" && work !== salonHover) {
      salonHover = work;
      label = work ? L(`Examiner « ${work.title} »`, `Examine “${work.title}”`) : null;
    } else if (item?.kind !== "salon") salonHover = null;
    const next = item?.kind === "map" && hoverHit.uv ? dressed.map.roomAtUV(hoverHit.uv) : null;
    if (next !== mapHover) {
      mapHover = next;
      label = next ? L(`Aller à : ${rooms[next].name}`, `Go to: ${rooms[next].name}`) : item?.hint ?? null;
    }
  }

  /** Point du sol sous `ndc`, ou null (mur, objet, trop loin). */
  function floorAt(ndc) {
    return cast(ndc).floor;
  }

  function click(ndc) {
    const hit = pick(ndc);
    if (!hit) return false;
    const item = dressed.items.get(hit.object);
    onAction(item, hit);
    return true;
  }

  /* Examen : glissement de caméra ---------------------------------------- */
  const tween = { active: false, t: 0, dur: 0.9, from: null, to: null, done: null };
  let saved = null;
  let retour = null; // point de départ, tant que la caméra n'y est pas revenue
  let cadree = null; // surface examinée, jusqu'au retour de la caméra

  /** Objectif : tangente du demi-champ vertical, et décentrement en part de l'image (vers la droite, vers le bas). */
  const objectif = () => ({ tan: Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), dx: camera.view?.offsetX ?? 0, dy: camera.view?.offsetY ?? 0 });
  function regler({ tan, dx, dy }) {
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tan));
    camera.view = dx || dy ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: dx, offsetY: dy, width: 1, height: 1 } : null;
    camera.updateProjectionMatrix();
  }
  const depart = () => ({ pos: camera.position.clone(), q: camera.quaternion.clone(), optique: objectif() });

  /**
   * Point de vue centré face à une surface (centre, normale, taille en mètres).
   * `fill`, `fillH` : parts de la largeur et de la hauteur occupées par la surface (le reste va aux cartels).
   * `V` : le haut de la surface ; il sert de haut à l'image pour ce qui est posé à plat.
   * `recul` : place libre devant la surface. Au-delà, une colonne passerait devant : la caméra s'arrête là et le champ
   * s'élargit d'autant. La surface étant de face, elle garde sa taille et ses proportions à l'écran.
   */
  function viewFor({ center, normal, width, height, V, recul = Infinity }, { fill = 0.78, fillH = fill, decalageY = 0, decalageX = 0, decentrer = false } = {}) {
    const base = (saved?.optique ?? objectif()).tan;
    const n = normal.clone().normalize();
    const plat = Boolean(V) && Math.abs(n.y) > 0.85;
    const haut = plat ? V.clone().normalize() : new THREE.Vector3(0, 1, 0);
    const voulu = Math.max(plat ? 0.42 : 0.9, height / fillH / 2 / base, width / fill / 2 / (base * camera.aspect));
    const dist = Math.min(voulu, recul);
    const tan = (base * voulu) / dist;
    // `decalageY` remonte l'œuvre dans l'écran (part de la demi-hauteur), pour laisser le bas à la barre ;
    // `decalageX` la pousse vers la gauche (part de la demi-largeur) : les cartels se rangent à droite.
    // Un petit décalage déplace la caméra ; un grand (`decentrer`) décentre l'objectif, sans quoi elle passerait sous le sol.
    const lookAt = center.clone();
    if (!decentrer) {
      lookAt.addScaledVector(haut, -decalageY * dist * tan);
      if (decalageX) lookAt.addScaledVector(new THREE.Vector3(0, 1, 0).cross(n).normalize(), decalageX * dist * tan * camera.aspect);
    }
    const pos = lookAt.clone().addScaledVector(n, dist);
    pos.y = Math.max(0.9, Math.min(pos.y, 4.5));
    const m = new THREE.Matrix4().lookAt(pos, lookAt, haut);
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    return {
      pos, q, d: pos.distanceTo(lookAt), hfov: 2 * Math.atan(tan * camera.aspect), vfov: 2 * Math.atan(tan),
      optique: { tan, dx: decentrer ? decalageX / 2 : 0, dy: decentrer ? decalageY / 2 : 0 },
    };
  }

  /* Exploration au curseur et zoom à la molette ---------------------------- */
  const explore = { on: false, view: null, x: 0, y: 0, zoom: 1, zoomGoal: 1, px: 0, py: 0 };
  // molette : zoom, sauf au-dessus d'une étiquette (dont le contenu peut défiler)
  addEventListener("wheel", (e) => {
    if (!explore.on || e.target.closest?.(".tag")) return;
    explore.zoomGoal = THREE.MathUtils.clamp(explore.zoomGoal * (1 + e.deltaY * 0.0012), 0.45, 1.2);
  }, { passive: true });

  function exploreStep(dt) {
    const v = explore.view;
    const k = 1 - Math.exp(-dt * 4);
    const touch = matchMedia("(hover: none)").matches;
    const gx = touch ? 0 : pointer.x;
    const gy = touch ? 0 : pointer.y;
    explore.x += (gx - explore.x) * k;
    explore.y += (gy - explore.y) * k;
    explore.zoom += (explore.zoomGoal - explore.zoom) * k;
    const d = v.d * explore.zoom;
    const halfW = d * Math.tan(v.hfov / 2);
    const halfH = d * Math.tan(v.vfov / 2);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(v.q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(v.q);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.q);
    // vue d'ensemble : simple parallaxe, l'œuvre reste entre ses cartels ; de près, le curseur parcourt la toile
    const libre = THREE.MathUtils.clamp((1 - explore.zoom) * 2.2, 0, 1);
    const ox = explore.x * halfW * (0.035 + 0.75 * libre);
    const oy = explore.y * halfH * (0.03 + 0.6 * libre);
    camera.position.copy(v.pos).addScaledVector(fwd, v.d - d).addScaledVector(right, ox).addScaledVector(up, oy);
    camera.quaternion.copy(v.q);
    // glissement exprimé en pixels, pour la parallaxe des étiquettes
    explore.px = -(ox / halfW) * (innerWidth / 2);
    explore.py = (oy / halfH) * (innerHeight / 2);
  }

  function go(to, done) {
    const from = depart();
    // la durée suit le chemin : un pas de côté reste bref, une traversée de salle prend son temps
    const chemin = from.pos.distanceTo(to.pos) + from.q.angleTo(to.q) * 1.4;
    Object.assign(tween, { active: true, t: 0, dur: Math.min(1.5, 0.55 + chemin * 0.12), done, from, to });
  }

  /** Cadre la surface ; `opts.explore` active l'exploration au curseur une fois arrivé. */
  function focus(surface, opts = {}) {
    if (!saved) {
      saved = retour ?? depart();
      retour = null;
      controls.setEnabled(false);
    }
    const view = viewFor(surface, opts);
    cadree = surface;
    explore.on = false;
    explore.view = null;
    go(view, () => {
      if (!opts.explore) return;
      Object.assign(explore, { on: true, view, x: 0, y: 0, zoom: 1, zoomGoal: 1, px: 0, py: 0 });
    });
  }

  /** Retour au point de départ ; `instant` abandonne l'animation (téléportation). */
  function release(done, { instant = false } = {}) {
    explore.on = false;
    explore.view = null;
    if (instant) {
      if (saved || tween.active) controls.setEnabled(true);
      const origine = (saved ?? retour)?.optique;
      if (origine) regler(origine);
      tween.active = false;
      saved = retour = cadree = null;
      return done?.();
    }
    if (!saved) return done?.();
    retour = saved;
    saved = null;
    go(retour, () => {
      retour = cadree = null;
      controls.setEnabled(true);
      controls.syncFromCamera();
      done?.();
    });
  }

  function animate(dt) {
    animerLueurs(dt);
    if (!tween.active) {
      if (explore.on) exploreStep(dt);
      return false;
    }
    tween.t = Math.min(1, tween.t + dt / tween.dur);
    const k = ease(tween.t);
    camera.position.lerpVectors(tween.from.pos, tween.to.pos, k);
    camera.quaternion.slerpQuaternions(tween.from.q, tween.to.q, k);
    const [a, b] = [tween.from.optique, tween.to.optique];
    if (a.tan !== b.tan || a.dx !== b.dx || a.dy !== b.dy) regler({ tan: a.tan + (b.tan - a.tan) * k, dx: a.dx + (b.dx - a.dx) * k, dy: a.dy + (b.dy - a.dy) * k });
    if (tween.t >= 1) {
      tween.active = false;
      tween.done?.();
    }
    return true;
  }

  return {
    /** Rend un objet ajouté en cours de visite (visiteur) désignable. */
    addTarget(mesh, item) {
      dressed.items.set(mesh, item);
      pickables.push(mesh);
    },
    removeTarget(mesh) {
      dressed.items.delete(mesh);
      const i = pickables.indexOf(mesh);
      if (i >= 0) pickables.splice(i, 1);
      if (hovered === mesh) setHovered(null);
    },
    zoomBy(f) {
      if (explore.on) explore.zoomGoal = THREE.MathUtils.clamp(explore.zoomGoal * f, 0.45, 1.2);
    },
    get explorePan() { return { x: explore.px, y: explore.py }; },
    update,
    click,
    floorAt,
    /** Survol courant : objet, action, point visé ; ou sol visé (clic pour marcher). */
    get hover() {
      if (hovered) return { mesh: hovered, item: dressed.items.get(hovered), work: salonHover, point: hoverHit?.point ?? null, label };
      return null;
    },
    get floor() { return floor; },
    focus,
    release,
    animate,
    get inspecting() { return Boolean(saved) || tween.active; },
    /** Ce que l'on examine ou lit : { center, normal, width, height, V? }, ou null. */
    get surface() { return cadree; },
    get mapHover() { return mapHover; },
    clearHover: () => setHovered(null),
    /** Au clavier : on vise le centre de l'écran, jusqu'au prochain mouvement de souris. */
    viserCentre() { pointerKnown = false; },
    get clavier() { return !pointerKnown && !controls.state.locked; },
  };
}
