/**
 * Visite à la première personne.
 * - Clavier : ZQSD (AZERTY) ou WASD (QWERTY) — on lit la touche physique (event.code),
 *   donc les deux dispositions fonctionnent sans réglage ; flèches aussi. Maj : presser le pas.
 * - Clavier seul : touches physiques Q et E (A et E en AZERTY) pour tourner, Page haut/bas pour lever ou baisser les yeux.
 * - Souris : regard en pointeur verrouillé (clic sur la scène), ou glisser sans verrouillage.
 * - Tactile : joystick à gauche, glisser à droite pour regarder, toucher pour interagir.
 * - Collisions : cercle du visiteur contre les boîtes exportées par Blender, résolues axe par axe.
 */
import { clamp, smoothDamp } from "../core/motion.js";

const RADIUS = 0.32;
const WALK = 3.1;
const RUN = 5.6;
const LOOK = 0.0022;
const PITCH = 1.35;

export function createControls(camera, dom, colliders, { eye, onLockChange, onTurnKey }) {
  const state = {
    x: 0, z: 0, yaw: 0, pitch: 0,
    vx: 0, vz: 0,
    bob: 0,
    enabled: true,
    locked: false,
  };
  const keys = new Set();
  const look = { dx: 0, dy: 0 };
  const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
  let drag = null;
  let lastDrag = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Clavier ---------------------------------------------------------------- */
  const MOVE = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "KeyQ", "KeyE", "PageUp", "PageDown"]);
  const TOURNE = new Set(["KeyQ", "KeyE", "PageUp", "PageDown"]);
  let tourne = 0;
  let leve = 0;
  addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, textarea, select, [contenteditable], [tabindex='0']:not(canvas)")) return; // un texte à lire garde ses flèches
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVE.has(e.code)) {
      keys.add(e.code);
      if (/^(Arrow|Page)/.test(e.code)) e.preventDefault();
      if (TOURNE.has(e.code)) onTurnKey?.();
      // en marche, Entrée doit viser l'œuvre et non le dernier bouton utilisé
      if (state.enabled && e.target.matches?.("button, a") && !e.target.closest(".hud-pop")) e.target.blur();
    }
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());

  /* Souris ----------------------------------------------------------------- */
  // unadjustedMovement n'est pas pris en charge partout : second essai sans option, échec silencieux
  let premier = false;
  const lock = () => {
    const ignore = () => {};
    Promise.resolve(dom.requestPointerLock?.({ unadjustedMovement: true }))
      .catch(() => Promise.resolve(dom.requestPointerLock?.()).catch(ignore));
  };
  document.addEventListener("pointerlockchange", () => {
    state.locked = document.pointerLockElement === dom;
    premier = state.locked;
    onLockChange?.(state.locked);
  });
  document.addEventListener("mousemove", (e) => {
    if (!state.locked || !state.enabled) return;
    // au verrouillage, Chrome sous Windows peut livrer un saut de plusieurs centaines de pixels :
    // on écarte le premier événement et tout bond impossible à la main
    const bond = Math.abs(e.movementX) + Math.abs(e.movementY) > 420;
    if (premier || bond) { premier = false; return; }
    look.dx += e.movementX;
    look.dy += e.movementY;
  });
  // Sans verrouillage : glisser pour regarder (un clic bref reste un clic d'interaction)
  dom.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || state.locked || !state.enabled) return;
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
  });
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerType !== "mouse") return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    look.dx += dx * 1.4;
    look.dy += dy * 1.4;
  });
  addEventListener("pointerup", () => {
    lastDrag = drag?.moved ?? 0;
    drag = null;
  });

  /* Tactile ---------------------------------------------------------------- */
  const touchLook = new Map();
  dom.addEventListener("touchstart", (e) => {
    if (!state.enabled) return;
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && stick.id === null) {
        Object.assign(stick, { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 });
        stickUI?.show(t.clientX, t.clientY);
      } else {
        touchLook.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
    }
  }, { passive: true });
  dom.addEventListener("touchmove", (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) {
        const max = 56;
        let dx = t.clientX - stick.ox;
        let dy = t.clientY - stick.oy;
        const len = Math.hypot(dx, dy);
        if (len > max) { dx *= max / len; dy *= max / len; }
        stick.x = dx / max;
        stick.y = dy / max;
        stickUI?.move(dx, dy);
      } else if (touchLook.has(t.identifier)) {
        const p = touchLook.get(t.identifier);
        look.dx += (t.clientX - p.x) * 2.2;
        look.dy += (t.clientY - p.y) * 2.2;
        p.x = t.clientX;
        p.y = t.clientY;
      }
    }
    e.preventDefault();
  }, { passive: false });
  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) {
        Object.assign(stick, { id: null, x: 0, y: 0 });
        stickUI?.hide();
      }
      touchLook.delete(t.identifier);
    }
  };
  dom.addEventListener("touchend", endTouch);
  dom.addEventListener("touchcancel", endTouch);
  let stickUI = null;

  /* Collisions ------------------------------------------------------------- */
  function resolve(axis) {
    for (const c of colliders) {
      const nx = clamp(state.x, c.x0, c.x1);
      const nz = clamp(state.z, c.z0, c.z1);
      const dx = state.x - nx;
      const dz = state.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= RADIUS * RADIUS) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = RADIUS - d;
        if (axis === "x") state.x += (dx / d) * push;
        else state.z += (dz / d) * push;
      } else if (axis === "x") {
        state.x = state.x - c.x0 < c.x1 - state.x ? c.x0 - RADIUS : c.x1 + RADIUS;
      } else {
        state.z = state.z - c.z0 < c.z1 - state.z ? c.z0 - RADIUS : c.z1 + RADIUS;
      }
    }
  }

  /* Boucle ----------------------------------------------------------------- */
  let pitchVel = 0;
  let yawVel = 0;
  let yawGoal = 0;
  let pitchGoal = 0;

  /* Pilote automatique : suit un chemin [[x, z], …], puis se tourne vers `face` */
  let auto = null;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const AUTO_SPEED = 4.2;
  function steer(dt) {
    if (auto.phase === "walk") {
      const [tx, tz] = auto.path[auto.i];
      const dx = tx - state.x;
      const dz = tz - state.z;
      const d = Math.hypot(dx, dz);
      const last = auto.i === auto.path.length - 1;
      if (!last && d < 0.45) { auto.i++; return steer(dt); }
      if (last && d < 0.1) {
        auto.phase = "turn";
        return [0, 0];
      }
      const v = AUTO_SPEED * (last ? Math.min(1, 0.25 + d / 1.4) : 1);
      // le regard suit la marche, sans à-coup ; le tangage revient à l'horizon
      if (!lookHold) {
        const want = Math.atan2(-dx, -dz);
        yawGoal += wrap(want - yawGoal) * Math.min(1, dt * 5);
        pitchGoal += (-0.04 - pitchGoal) * Math.min(1, dt * 3);
      }
      return [(dx / d) * v, (dz / d) * v];
    }
    // dernière étape : face à l'œuvre, rotation douce plafonnée
    const face = auto.face;
    if (face) {
      const dy = wrap(face.yaw - yawGoal);
      const step = Math.min(Math.abs(dy), dt * 3.2);
      yawGoal += Math.sign(dy) * step;
      pitchGoal += ((face.pitch ?? 0) - pitchGoal) * Math.min(1, dt * 6);
      if (Math.abs(dy) > 0.02 || Math.abs(wrap(face.yaw - state.yaw)) > 0.05) return [0, 0];
    }
    const done = auto.done;
    auto = null;
    done?.();
    return [0, 0];
  }

  /* Orientation douce vers un point d'intérêt (ex. visiteur qui nous parle), annulée dès que l'utilisateur agit */
  let aim = null;
  let lookHold = 0;
  function update(dt) {
    // le visiteur regarde ailleurs pendant la marche : le pilote ne lui reprend pas le regard
    const manualLook = Math.abs(look.dx) + Math.abs(look.dy) > 0.5;
    lookHold = manualLook ? 1.4 : Math.max(0, lookHold - dt);
    if (manualLook) aim = null;
    if (state.enabled) {
      yawGoal -= look.dx * LOOK;
      pitchGoal = clamp(pitchGoal - look.dy * LOOK, -PITCH, PITCH);
    }
    look.dx = look.dy = 0;
    // au clavier : rotation progressive, 110° par seconde une fois lancée
    const sens = state.enabled ? (keys.has("KeyQ") ? 1 : 0) - (keys.has("KeyE") ? 1 : 0) : 0;
    const haut = state.enabled ? (keys.has("PageUp") ? 1 : 0) - (keys.has("PageDown") ? 1 : 0) : 0;
    tourne += (sens * 1.92 - tourne) * (1 - Math.exp(-dt * 9));
    leve += (haut * 0.9 - leve) * (1 - Math.exp(-dt * 9));
    if (sens || haut) { aim = null; lookHold = 1.4; }
    yawGoal += tourne * dt;
    pitchGoal = clamp(pitchGoal + leve * dt, -PITCH, PITCH);
    if (aim && state.enabled) {
      const dy = wrap(aim.yaw - yawGoal);
      const dp = aim.pitch - pitchGoal;
      const s = 1 - Math.exp(-dt * 7.5);
      yawGoal += dy * s;
      pitchGoal = clamp(pitchGoal + dp * s, -PITCH, PITCH);
      if (Math.abs(dy) < 0.012 && Math.abs(dp) < 0.012) aim = null;
    }
    // léger lissage du regard : la souris reste directe mais sans à-coups
    [state.yaw, yawVel] = smoothDamp(state.yaw, yawGoal, yawVel, 0.035, dt);
    [state.pitch, pitchVel] = smoothDamp(state.pitch, pitchGoal, pitchVel, 0.035, dt);

    let f = 0;
    let s = 0;
    if (state.enabled) {
      if (keys.has("KeyW") || keys.has("ArrowUp")) f += 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) f -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) s += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) s -= 1;
      f -= stick.y;
      s += stick.x;
    }
    const len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    // une touche, le joystick ou la souris reprennent la main sur le pilote automatique
    if (auto && len > 0.05) {
      const cancel = auto.cancel;
      auto = null;
      cancel?.();
    }
    const autoVel = auto && state.enabled ? steer(dt) : null;
    const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") || Math.hypot(stick.x, stick.y) > 0.95 ? RUN : WALK;
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    // avant = -Z à yaw 0
    let tx = (-sin * f + cos * s) * speed;
    let tz = (-cos * f - sin * s) * speed;
    if (autoVel) [tx, tz] = autoVel;
    const k = 1 - Math.exp(-dt * (len > 0 || autoVel ? 9 : 7));
    state.vx += (tx - state.vx) * k;
    state.vz += (tz - state.vz) * k;

    state.x += state.vx * dt;
    resolve("x");
    state.z += state.vz * dt;
    resolve("z");

    const moving = Math.hypot(state.vx, state.vz);
    state.bob += dt * moving * 2.4;
    const bob = reduced ? 0 : Math.sin(state.bob) * 0.028 * Math.min(1, moving / WALK);
    camera.position.set(state.x, eye + bob, state.z);
    camera.rotation.set(state.pitch, state.yaw, 0, "YXZ");
    return moving;
  }

  return {
    state,
    update,
    lock,
    unlock: () => document.exitPointerLock?.(),
    wasDrag: () => lastDrag > 6,
    setStickUI: (ui) => (stickUI = ui),
    /** Marche jusqu'au bout de `path`, puis se tourne vers `face` ({yaw, pitch}). */
    walk(path, { face = null, done = null, cancel = null } = {}) {
      if (auto) auto.cancel?.();
      auto = path && path.length > 1 ? { path, i: 1, face, done, cancel, phase: "walk" } : { path: [], i: 0, face, done, cancel, phase: "turn" };
    },
    stopWalk() {
      if (!auto) return;
      const cancel = auto.cancel;
      auto = null;
      cancel?.();
    },
    get walking() { return Boolean(auto); },
    get target() { return auto?.phase === "walk" ? auto.path[auto.path.length - 1] : null; },
    /** Tourne doucement la caméra vers (yaw, pitch) sans bloquer le visiteur. */
    lookAt(yaw, pitch = 0) {
      auto = null;
      aim = { yaw, pitch: clamp(pitch, -PITCH, PITCH) };
    },
    teleport(x, z, yaw, pitch = 0) {
      auto = null;
      aim = null;
      state.x = x;
      state.z = z;
      state.vx = state.vz = 0;
      state.yaw = yawGoal = yaw;
      state.pitch = pitchGoal = pitch;
      yawVel = pitchVel = 0;
    },
    /** Reprend la main après une animation de caméra (examen d'une œuvre). */
    syncFromCamera() {
      state.yaw = yawGoal = camera.rotation.y;
      state.pitch = pitchGoal = camera.rotation.x;
    },
    setEnabled(v) {
      state.enabled = v;
      if (!v) keys.clear();
    },
  };
}
