/**
 * Cinématique d'arrivée.
 * 1. Plan large depuis le parvis, caméra haute : « BLOSSIER » puis « MANECH », lettres d'or de 4,5 m,
 *    tombent derrière la façade, sur le toit de la Grande Salle Rouge, et rebondissent (gravité,
 *    restitution, oscillation amortie) ; chaque impact est signalé au son.
 * 2. La caméra descend jusqu'au pied du portique, les portes monumentales s'ouvrent, elle avance
 *    et franchit le seuil dans un flash blanc qui se dissipe dans le Hall d'entrée.
 * La visite est active dès la sortie du flash. Un clic ou une touche abrège l'arrivée.
 * Avec « réduire les animations », l'arrivée est jouée sans balancement de caméra ni lettres qui oscillent.
 * Tout est piloté par la boucle de rendu (pas de setTimeout) pour rester calé sur les images.
 */
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const span = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const lerp = (a, b, k) => a + (b - a) * k;

const S = 4.0; // durée du plan large, avant la descente vers les portes
const T = {
  reveal: 0.35,
  craneTo: S + 0.7,       // la caméra rejoint le pied du portique
  doorsFrom: S + 1.2,
  doorsTo: S + 3.7,
  moveFrom: S + 0.7,
  moveTo: S + 5.0,
  flashFrom: S + 4.25,
  cut: S + 5.0,
  clearFrom: S + 5.12,
  end: S + 6.0,
};

// plan large : position, assiette, focale
const CRANE = [
  // légèrement plongeant : le titre au-dessus du toit et la file d'attente sur le parvis
  { t: 0, pos: [0, 11.5, 52], pitch: -0.05, fov: 44 },
  { t: 2.6, pos: [0, 9.5, 44], pitch: -0.02, fov: 46 },
  { t: S + 0.7, pos: [0, 1.65, 21.5], pitch: 0.16 }, // focale de la visite
];

export function createIntro({ camera, doors, title, from, to, flash, reduced, onReveal, onCut, onGesture, onImpact, onDoors }) {
  let t = 0;
  let active = false;
  let revealed = false;
  let cut = false;
  let doorsHeard = false;
  const OPEN = 1.42;
  const baseFov = camera.fov;

  /* Lettres : chute, rebonds, oscillation ----------------------------------- */
  const G = 24;
  const letters = (title?.letters ?? []).map((m, i) => {
    const row = m.userData.row ?? 0;
    const k = m.userData.index ?? i;
    return {
      m,
      rest: m.position.y,
      start: 0.45 + row * 1.15 + k * 0.085,
      y: m.position.y + 20 + k * 0.4,
      v: 0,
      tilt: reduced ? 0 : (Math.random() - 0.5) * 0.5,
      spin: reduced ? 0 : (Math.random() - 0.5) * 0.3,
      landed: false,
      bounces: 0,
    };
  });
  const settle = () => letters.forEach((L) => { L.y = L.rest; L.v = 0; L.tilt = 0; L.spin = 0; L.landed = true; place(L); });
  function place(L) {
    L.m.position.y = L.y;
    L.m.rotation.z = L.tilt;
    L.m.rotation.y = L.spin;
  }
  function stepLetters(dt) {
    for (const L of letters) {
      if (L.landed || t < L.start) { if (t < L.start) L.m.visible = false; continue; }
      L.m.visible = true;
      // pas fixes pour une physique stable même si une image traîne
      let left = dt;
      while (left > 0) {
        const h = Math.min(left, 1 / 240);
        left -= h;
        L.v -= G * h;
        L.y += L.v * h;
        if (L.y <= L.rest) {
          L.y = L.rest;
          const speed = -L.v;
          if (speed > 1.2 && L.bounces < 4) {
            L.v = speed * 0.42;
            L.bounces++;
            L.tilt *= -0.55;
            L.spin *= 0.5;
            onImpact?.(Math.min(1, speed / 20), L.m);
          } else {
            L.v = 0;
            L.landed = true;
          }
        }
      }
      // l'oscillation s'amortit, la lettre finit droite
      if (L.landed) { L.tilt *= 0.0; L.spin *= 0.0; }
      else { L.tilt *= Math.exp(-dt * 0.8); L.spin *= Math.exp(-dt * 0.8); }
      place(L);
    }
  }

  const skip = (e) => {
    // version texte par-dessus : ses clics ne passent pas l'arrivée et ne capturent pas la souris
    if (!active || cut || document.documentElement.classList.contains("show-texte")) return;
    if (e.type === "keydown" && (e.metaKey || e.ctrlKey || e.altKey)) return;
    if (e.target?.closest?.("a, button, input, textarea")) return;
    if (e.type === "pointerdown") onGesture?.();
    if (t < T.flashFrom) {
      t = T.flashFrom;
      settle();
    }
  };

  /** Sur un écran étroit, le plan large ouvre sa focale juste assez pour que le nom y tienne en entier. */
  const focale = (c) => {
    if (!c.fov) return baseFov;
    const d = c.pos[2] - (title?.group.position.z ?? 0);
    return Math.max(c.fov, Math.atan(((title?.demi ?? 0) * 1.09) / (d * camera.aspect)) * (360 / Math.PI));
  };
  function craneAt(time) {
    let a = CRANE[0], b = CRANE[CRANE.length - 1];
    for (let i = 0; i < CRANE.length - 1; i++) if (time >= CRANE[i].t && time <= CRANE[i + 1].t) { a = CRANE[i]; b = CRANE[i + 1]; break; }
    const k = ease(span(time, a.t, b.t));
    return { pos: a.pos.map((v, i) => lerp(v, b.pos[i], k)), pitch: lerp(a.pitch, b.pitch, k), fov: lerp(focale(a), focale(b), k) };
  }

  function place3D() {
    if (t < T.craneTo) {
      const c = craneAt(t);
      camera.position.set(...c.pos);
      camera.rotation.set(c.pitch, 0, 0);
      if (Math.abs(camera.fov - c.fov) > 0.01) { camera.fov = c.fov; camera.updateProjectionMatrix(); }
    } else {
      if (camera.fov !== baseFov) { camera.fov = baseFov; camera.updateProjectionMatrix(); }
      const k = ease(span(t, T.craneTo, T.moveTo));
      camera.position.set(lerp(from[0], to[0], k), lerp(from[1], to[1], k) + (reduced ? 0 : Math.sin(k * Math.PI) * 0.12), lerp(from[2], to[2], k));
      camera.rotation.set(0.16 * (1 - easeOut(span(t, T.craneTo, T.moveTo - 1.2))), 0, 0);
    }
    const d = ease(span(t, T.doorsFrom, T.doorsTo)) * OPEN;
    if (doors[0]) doors[0].rotation.y = d;
    if (doors[1]) doors[1].rotation.y = -d;
    if (!doorsHeard && t >= T.doorsFrom) { doorsHeard = true; onDoors?.(); }
  }

  const setFlash = (v) => { flash.style.opacity = v.toFixed(3); };

  return {
    get active() { return active; },
    start() {
      active = true;
      // l'arrivée est jouée même si le système demande moins d'animations (c'est la page d'accueil du musée) ;
      // dans ce cas seuls les mouvements secondaires sont retirés : pas de balancement de caméra, lettres droites
      t = 0;
      place3D();
      addEventListener("pointerdown", skip, true);
      addEventListener("keydown", skip, true);
    },
    update(dt) {
      if (!active) return;
      t += dt;
      if (!revealed && t >= T.reveal) {
        revealed = true;
        onReveal();
      }
      if (!cut) {
        stepLetters(dt);
        place3D();
      }
      if (t < T.cut) {
        setFlash(easeOut(span(t, T.flashFrom, T.cut)) ** 1.4);
      } else if (!cut) {
        cut = true;
        setFlash(1);
        doors.forEach((d) => (d.rotation.y = 0));
        if (title) title.group.visible = false; // inutile une fois dans le musée
        if (camera.fov !== baseFov) { camera.fov = baseFov; camera.updateProjectionMatrix(); }
        onCut();
      } else {
        setFlash(1 - easeOut(span(t, T.clearFrom, T.end)));
        if (t >= T.end) {
          active = false;
          setFlash(0);
          removeEventListener("pointerdown", skip, true);
          removeEventListener("keydown", skip, true);
        }
      }
    },
  };
}
