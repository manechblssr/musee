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
const OCCLUDERS = ["M_Stone", "M_RedWall", "M_DarkWall", "M_ShopWall", "M_Tile", "M_Molding", "M_WoodDark"];
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function createInteraction({ camera, dom, world, dressed, controls, onHint, onAction }) {
  const ray = new THREE.Raycaster();
  ray.far = FLOOR_REACH;
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const groundHit = new THREE.Vector3();
  const targets = [...dressed.items.keys()];
  const occluders = [];
  world.root.traverse((o) => {
    if (o.isMesh && OCCLUDERS.some((m) => o.name === `STATIC_${m}`)) occluders.push(o);
  });
  const pickables = [...targets, ...occluders];
  const pointer = new THREE.Vector2();
  let pointerKnown = false;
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

  function setHovered(mesh) {
    if (hovered === mesh) return;
    if (hovered?.material?.emissiveIntensity !== undefined) hovered.material.emissiveIntensity = hovered.userData.baseEmissive ?? 0;
    hovered = mesh;
    if (hovered?.material?.emissiveIntensity !== undefined && !hovered.userData.noGlow) hovered.material.emissiveIntensity = (hovered.userData.baseEmissive ?? 0) + 0.22;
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
    const ndc = controls.state.locked || !pointerKnown ? new THREE.Vector2(0, 0) : pointer;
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
      dressed.map.dirty = true;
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

  /**
   * Point de vue centré face à une surface (centre, normale, taille en mètres).
   * `fill` : part de l'écran occupée par la surface (plus petite = place pour les étiquettes).
   */
  function viewFor({ center, normal, width, height }, { fill = 0.78, shiftRight = 0 } = {}) {
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const d = Math.max(height / fill / 2 / Math.tan(vfov / 2), width / fill / 2 / Math.tan(hfov / 2));
    const n = normal.clone().normalize();
    const dist = Math.max(0.9, d);
    const right = new THREE.Vector3(0, 1, 0).cross(n).normalize();
    const offset = shiftRight * dist * Math.tan(hfov / 2);
    const lookAt = center.clone().addScaledVector(right, offset);
    const pos = lookAt.clone().addScaledVector(n, dist);
    pos.y = Math.max(0.9, Math.min(pos.y, 4.5));
    const m = new THREE.Matrix4().lookAt(pos, lookAt, new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    return { pos, q, d: pos.distanceTo(lookAt), hfov, vfov };
  }

  /* Exploration au curseur et zoom à la molette ---------------------------- */
  const explore = { on: false, view: null, x: 0, y: 0, zoom: 1, zoomGoal: 1, px: 0, py: 0 };
  // molette : zoom, sauf au-dessus du cartel éditorial (dont le contenu défile)
  addEventListener("wheel", (e) => {
    if (!explore.on || e.target.closest?.(".cartel__sheet, .tag")) return;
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
    const ox = explore.x * halfW * 0.42;
    const oy = explore.y * halfH * 0.32;
    camera.position.copy(v.pos).addScaledVector(fwd, v.d - d).addScaledVector(right, ox).addScaledVector(up, oy);
    camera.quaternion.copy(v.q);
    // glissement exprimé en pixels, pour la parallaxe des étiquettes
    explore.px = -(ox / halfW) * (innerWidth / 2);
    explore.py = (oy / halfH) * (innerHeight / 2);
  }

  function go(to, done) {
    Object.assign(tween, {
      active: true, t: 0, done,
      from: { pos: camera.position.clone(), q: camera.quaternion.clone() },
      to,
    });
  }

  /** Cadre la surface ; `opts.explore` active l'exploration au curseur une fois arrivé. */
  function focus(surface, opts = {}) {
    if (!saved) {
      saved = { pos: camera.position.clone(), q: camera.quaternion.clone() };
      controls.setEnabled(false);
    }
    const view = viewFor(surface, opts);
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
      tween.active = false;
      if (saved) {
        saved = null;
        controls.setEnabled(true);
      }
      return done?.();
    }
    if (!saved) return done?.();
    const back = saved;
    saved = null;
    go(back, () => {
      controls.setEnabled(true);
      controls.syncFromCamera();
      done?.();
    });
  }

  function animate(dt) {
    if (!tween.active) {
      if (explore.on) exploreStep(dt);
      return false;
    }
    tween.t = Math.min(1, tween.t + dt / tween.dur);
    const k = ease(tween.t);
    camera.position.lerpVectors(tween.from.pos, tween.to.pos, k);
    camera.quaternion.slerpQuaternions(tween.from.q, tween.to.q, k);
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
      if (hovered) return { mesh: hovered, item: dressed.items.get(hovered), point: hoverHit?.point ?? null, label };
      return null;
    },
    get floor() { return floor; },
    focus,
    release,
    animate,
    get inspecting() { return Boolean(saved) || tween.active; },
    get mapHover() { return mapHover; },
    clearHover: () => setHovered(null),
  };
}
