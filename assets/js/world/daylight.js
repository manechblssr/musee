/**
 * Cycle solaire en temps réel.
 * L'heure locale du visiteur (et son fuseau, pour situer le musée) donne la position
 * réelle du soleil : aube, jour, crépuscule, nuit. En découlent :
 * - le ciel vu par les verrières et fenêtres hautes (dégradé, disque solaire, étoiles) ;
 * - la lumière du soleil (angle, teinte, intensité) et ses ombres portées dans les salles :
 *   elle n'entre que par les vraies ouvertures du bâtiment ;
 * - les rayons volumétriques (god rays) qui descendent des verrières ;
 * - l'ambiance (ciel hémisphérique, exposition) et le signal « nuit » qui allume les luminaires ;
 * - des reflets propres à chaque salle (env map capturée dans la salle, à chaque phase).
 * Palette : uniquement des teintes du nuancier, éclaircies ou assombries.
 */
import * as THREE from "three";
import { L } from "../core/i18n.js";
import { getWasm } from "../core/wasm.js";

const RAD = Math.PI / 180;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ------------------------------------------------------------------------ */
/* Astronomie                                                                */
/* ------------------------------------------------------------------------ */

/** Lieu approximatif du visiteur, déduit du fuseau horaire (aucune géolocalisation). */
export function guessPlace(date = new Date()) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const w = getWasm();
  if (w?.guess_place_js) return w.guess_place_js(tz, date.getTimezoneOffset());
  const known = {
    "Europe/Paris": [48.85, 2.35], "Europe/Brussels": [50.85, 4.35], "Europe/Zurich": [46.95, 7.45],
    "Europe/Luxembourg": [49.6, 6.13], "America/Montreal": [45.5, -73.57], "America/Toronto": [43.65, -79.38],
    "Africa/Casablanca": [33.57, -7.59], "Africa/Dakar": [14.7, -17.45], "Europe/London": [51.5, -0.12],
  };
  if (known[tz]) return { lat: known[tz][0], lon: known[tz][1] };
  // à défaut : longitude du méridien du fuseau, latitude moyenne de l'hémisphère nord
  return { lat: 45, lon: -date.getTimezoneOffset() / 4 };
}

/** Position du soleil (algorithme simplifié de l'almanach, précision ~1°). */
export function sunPosition(date, lat, lon) {
  const d = date.getTime() / 86400000 - 10957.5; // jours depuis J2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24;
  const H = gmst * 15 * RAD + lon * RAD - ra;
  const phi = lat * RAD;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return { el, az: (az + 2 * Math.PI) % (2 * Math.PI), morning: Math.sin(H) < 0 };
}

/** Direction vers un astre dans le repère du musée (nord = -Z, est = +X). */
const dirFrom = (az, el, out = new THREE.Vector3()) =>
  out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();

/** Heures clés du jour (lever, midi solaire, coucher), par balayage de 5 minutes. */
export function solarDay(date, place) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const w = getWasm();
  if (w?.compute_solar_day_js) {
    const d = w.compute_solar_day_js(start.getTime(), place.lat, place.lon);
    return {
      rise: d.rise_ms != null ? new Date(d.rise_ms) : null,
      set: d.set_ms != null ? new Date(d.set_ms) : null,
      noon: new Date(d.noon_ms),
    };
  }
  let prev = sunPosition(start, place.lat, place.lon).el;
  let rise = null;
  let set = null;
  let noon = start;
  let best = -Infinity;
  for (let m = 5; m <= 1440; m += 5) {
    const t = new Date(start.getTime() + m * 60000);
    const el = sunPosition(t, place.lat, place.lon).el;
    if (prev < 0 && el >= 0) rise = t;
    if (prev >= 0 && el < 0) set = t;
    if (el > best) { best = el; noon = t; }
    prev = el;
  }
  return { rise, set, noon };
}

export const PHASES = {
  aube: { label: L("Aube", "Dawn"), icon: "dawn" },
  jour: { label: L("Jour", "Day"), icon: "sun" },
  crepuscule: { label: L("Crépuscule", "Dusk"), icon: "dusk" },
  nuit: { label: L("Nuit", "Night"), icon: "moon" },
};

/** État lumineux pour une date : phase, mélanges, couleurs (calculé par Rust WASM). */
export function skyState(date, place) {
  const w = getWasm();
  if (w?.compute_sky_state_js) {
    const s = w.compute_sky_state_js(date.getTime(), place.lat, place.lon);
    const col = (rgb) => new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
    return {
      date,
      el: s.el,
      az: s.az,
      deg: s.deg,
      morning: s.morning,
      phase: s.phase,
      dayK: s.day_k,
      lowK: s.low_k,
      twilight: s.twilight,
      zenith: col(s.zenith),
      horizon: col(s.horizon),
      sunColor: col(s.sun_color),
    };
  }
  const { el, az, morning } = sunPosition(date, place.lat, place.lon);
  const deg = el / RAD;
  const phase = deg < -6 ? "nuit" : deg < 6 ? (morning ? "aube" : "crepuscule") : "jour";
  const dayK = smooth(-6, 10, deg); // 0 nuit noire, 1 plein jour
  const lowK = 1 - smooth(4, 30, deg); // soleil rasant : lumière chaude
  const twilight = Math.exp(-(((deg + 1) / 7) ** 2)); // rougeoiement autour de l'horizon
  const C = (h) => new THREE.Color(h);
  const zenith = C("#1E1512").lerp(C("#3E2628"), smooth(-14, -4, deg)).lerp(C("#EAE3D6"), smooth(-2, 18, deg));
  const horizon = C("#261B16")
    .lerp(morning ? C("#F5E7E7") : C("#C98A3E"), smooth(-12, -2, deg))
    .lerp(morning ? C("#DDA465") : C("#A4574C"), twilight * 0.6)
    .lerp(C("#FFFCF4"), smooth(4, 24, deg));
  const sunColor = C("#FFF4E2").lerp(C("#DDA465"), lowK).lerp(C("#C98A3E"), twilight * 0.5);
  return { date, el, az, deg, morning, phase, dayK, lowK, twilight, zenith, horizon, sunColor };
}

/* ------------------------------------------------------------------------ */

export function createDaylight({ renderer, scene, world, lighting, quality, hideDuringBake }) {
  const place = guessPlace();
  const sunDir = new THREE.Vector3(0, 1, 0);

  /* Ciel des verrières et fenêtres ---------------------------------------- */
  const skyUniforms = {
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunDir: { value: sunDir },
    uSunColor: { value: new THREE.Color() },
    uSunAmount: { value: 0 },
    uStars: { value: 0 },
    uBright: { value: 1 },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uSunDir, uSunColor;
      uniform float uSunAmount, uStars, uBright, uTime;
      varying vec3 vWorld;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        vec3 dir = normalize(vWorld - cameraPosition);
        float t = clamp(dir.y * 1.15 + 0.08, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(t, 0.65));
        float s = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * uSunAmount * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.45 + pow(s, 4.0) * 0.12);
        vec3 cell = floor(dir * 260.0);
        float h = hash(cell);
        col += vec3(1.0, 0.95, 0.88) * step(0.9972, h) * uStars * (0.55 + 0.45 * sin(uTime * 1.7 + h * 60.0));
        gl_FragColor = vec4(col * uBright, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  world.root.traverse((o) => {
    if (o.isMesh && (o.name === "STATIC_M_Sky" || o.name === "STATIC_M_Window")) {
      o.material = skyMat;
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });

  /* Soleil (ou lune) et ses ombres ---------------------------------------- */
  const sun = new THREE.DirectionalLight("#FFF4E2", 0);
  const center = new THREE.Vector3(0, 0, -13);
  sun.target.position.copy(center);
  if (quality.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.sunShadow, quality.sunShadow);
    const cam = sun.shadow.camera;
    cam.left = -42; cam.right = 42; cam.top = 42; cam.bottom = -42;
    cam.near = 1; cam.far = 160;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3; // pénombre douce (échantillonnage PCF en disque)
  }
  scene.add(sun, sun.target);

  /* Rayons de soleil volumétriques ---------------------------------------- */
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color() }, uStrength: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec2 aShaft; varying vec2 vShaft; varying vec3 vWorld;
      void main() {
        vShaft = aShaft;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uStrength, uTime;
      varying vec2 vShaft; varying vec3 vWorld;
      void main() {
        float along = vShaft.x;              // 0 à l'ouverture, 1 au sol
        float edge = sin(3.14159 * vShaft.y); // fondu sur les arêtes du prisme
        float fall = pow(1.0 - along, 1.25) * (0.35 + 0.65 * smoothstep(0.0, 0.08, along));
        float near = smoothstep(0.4, 3.0, distance(cameraPosition, vWorld));
        float dust = 0.82 + 0.18 * sin(vWorld.x * 1.7 + vWorld.z * 1.3 + uTime * 0.35) * sin(vWorld.y * 2.3 - uTime * 0.21);
        gl_FragColor = vec4(uColor * uStrength * pow(edge, 0.6) * fall * near * dust, 1.0);
      }`,
  });
  const shafts = new THREE.Mesh(new THREE.BufferGeometry(), shaftMat);
  shafts.frustumCulled = false;
  shafts.renderOrder = 3;
  scene.add(shafts);
  const openings = world.plan.openings.map((o) => ({ ...o, pts: o.poly.map((p) => new THREE.Vector3(...p)), inward: new THREE.Vector3(...o.inward) }));

  /** Prisme de lumière : chaque ouverture extrudée le long des rayons jusqu'au sol. */
  function buildShafts(dir) {
    const pos = [];
    const att = [];
    const ray = dir.clone().negate(); // sens de propagation
    if (dir.y > 0.04) {
      for (const o of openings) {
        if (ray.dot(o.inward) < 0.05) continue; // le soleil est de l'autre côté
        const len = (p) => Math.min(p.y / -ray.y, o.kind === "fenetre" ? 11 : 16);
        const n = o.pts.length;
        for (let i = 0; i < n; i++) {
          const a = o.pts[i];
          const b = o.pts[(i + 1) % n];
          const qa = a.clone().addScaledVector(ray, len(a));
          const qb = b.clone().addScaledVector(ray, len(b));
          pos.push(...a.toArray(), ...b.toArray(), ...qb.toArray(), ...a.toArray(), ...qb.toArray(), ...qa.toArray());
          att.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aShaft", new THREE.Float32BufferAttribute(att, 2));
    shafts.geometry.dispose();
    shafts.geometry = g;
  }

  /* Reflets : une env map capturée dans chaque salle ----------------------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const probes = new Map();
  const probeAt = (room) => {
    const r = world.plan.rooms.find((x) => x.id === room);
    return new THREE.Vector3((r.min[0] + r.max[0]) / 2, Math.min(2.2, r.height * 0.4), (r.min[1] + r.max[1]) / 2);
  };
  function bake(room, phase) {
    const key = `${room}|${phase}`;
    if (probes.has(key)) return probes.get(key);
    const hidden = hideDuringBake().filter((o) => o.visible);
    hidden.forEach((o) => (o.visible = false));
    const restore = lighting.snapshot();
    lighting.assign(room, probeAt(room), { instant: true, force: true });
    const rt = pmrem.fromScene(scene, 0.03, 0.1, 60, { size: 128, position: probeAt(room) });
    lighting.restore(restore);
    hidden.forEach((o) => (o.visible = true));
    for (const [k, v] of probes) if (k.startsWith(`${room}|`)) { v.dispose(); probes.delete(k); }
    probes.set(key, rt);
    return rt;
  }

  /* Pilotage du temps : heure réelle ou aperçu ----------------------------- */
  const url = new URLSearchParams(location.search).get("heure");
  let override = null; // timestamp affiché
  let target = null;
  if (url && /^\d{1,2}(:\d{2})?$/.test(url)) {
    const [h, m = "0"] = url.split(":");
    const d = new Date();
    d.setHours(Number(h), Number(m), 0, 0);
    override = target = d.getTime();
  }
  let day = solarDay(new Date(), place);
  let state = skyState(new Date(override ?? Date.now()), place);
  let lastSunDir = new THREE.Vector3(0, -1, 0);
  let lastShaftBuild = -1;
  let envPhase = null;
  let currentRoom = null;
  const listeners = new Set();

  /** Heure d'aperçu d'une phase : l'occurrence la plus proche de maintenant (hier, aujourd'hui ou demain),
   *  pour que le soleil glisse sans traverser une journée entière. */
  function previewTime(phase) {
    const base = new Date();
    let t = null;
    if (phase === "aube") t = (day.rise ?? new Date(base.setHours(7, 30, 0, 0))).getTime() - 12 * 60000;
    if (phase === "jour") t = day.noon.getTime() - 90 * 60000;
    if (phase === "crepuscule") t = (day.set ?? new Date(base.setHours(18, 0, 0, 0))).getTime() + 6 * 60000;
    if (phase === "nuit") t = new Date(base.setHours(23, 30, 0, 0)).getTime();
    if (t === null) return null;
    const ref = override ?? Date.now();
    const DAY = 86400000;
    return [t - DAY, t, t + DAY].reduce((best, c) => (Math.abs(c - ref) < Math.abs(best - ref) ? c : best));
  }

  function apply(dt, force = false) {
    const now = Date.now();
    if (target !== null && override !== null && override !== target) {
      // glissement du soleil vers l'heure d'aperçu en ~2,5 s
      const step = (target - override) * Math.min(1, dt * 1.6);
      override = Math.abs(target - override) < 30000 ? target : override + step;
    } else if (target === null && override !== null) {
      const step = (now - override) * Math.min(1, dt * 1.6);
      override = Math.abs(now - override) < 30000 ? null : override + step;
    }
    const date = new Date(override ?? now);
    const prevPhase = state.phase;
    state = skyState(date, place);

    dirFrom(state.az, state.el, sunDir);
    // la nuit, la lune prend le relais : lumière pâle, venue de l'opposé
    const night = state.deg < -4;
    const lightDir = night ? dirFrom(state.az + Math.PI, Math.max(0.6, -state.el), new THREE.Vector3()) : sunDir.clone();
    const sunUp = smooth(-1, 6, state.deg);
    sun.color.copy(night ? new THREE.Color("#E9DDCF") : state.sunColor);
    sun.intensity = night ? 0.12 : 3.4 * sunUp * (0.45 + 0.55 * smooth(2, 35, state.deg));
    sun.position.copy(center).addScaledVector(lightDir, 80);
    if (force || lightDir.angleTo(lastSunDir) > 0.004) {
      lastSunDir.copy(lightDir);
      renderer.shadowMap.needsUpdate = true;
    }

    skyUniforms.uZenith.value.copy(state.zenith);
    skyUniforms.uHorizon.value.copy(state.horizon);
    skyUniforms.uSunColor.value.copy(state.sunColor);
    skyUniforms.uSunAmount.value = sunUp;
    skyUniforms.uStars.value = 1 - smooth(-12, -4, state.deg);
    skyUniforms.uBright.value = 0.55 + 1.05 * state.dayK;

    // rayons : forts au soleil rasant, discrets à midi, absents la nuit
    shaftMat.uniforms.uColor.value.copy(state.sunColor);
    shaftMat.uniforms.uStrength.value = sunUp * (0.26 + 0.3 * state.lowK);
    const t = performance.now();
    if (force || (t - lastShaftBuild > 2000 && sunDir.angleTo(shafts.userData.dir ?? new THREE.Vector3()) > 0.003)) {
      buildShafts(sunDir);
      shafts.userData.dir = sunDir.clone();
      lastShaftBuild = t;
    }

    // ambiance générale
    const hemi = lighting.hemi;
    // ambiance plus basse : les projecteurs et le soleil sculptent davantage les volumes
    hemi.intensity = 0.12 + 0.32 * state.dayK;
    hemi.color.copy(new THREE.Color("#3E2628").lerp(state.zenith, 0.6).lerp(new THREE.Color("#FFF6E8"), state.dayK * 0.6));
    scene.environmentIntensity = 0.2 + 0.26 * state.dayK;
    lighting.setSun?.(sunDir, sunUp * (0.45 + 0.55 * state.lowK), state.sunColor);
    renderer.toneMappingExposure = 1.12 - 0.1 * state.dayK;
    lighting.setNight(1 - state.dayK);

    if (state.phase !== prevPhase || force) {
      day = solarDay(date, place);
      listeners.forEach((fn) => fn(api.info()));
    }
    if (currentRoom && (envPhase !== state.phase || force)) {
      envPhase = state.phase;
      probes.forEach((v) => v.dispose());
      probes.clear();
      scene.environment = bake(currentRoom, state.phase).texture;
    }
  }

  const api = {
    sun,
    shafts,
    get state() { return state; },
    update(dt, time) {
      skyUniforms.uTime.value = time;
      shaftMat.uniforms.uTime.value = time;
      apply(dt);
    },
    /** Reflets de la salle visitée (capturés une fois par salle et par phase). */
    setRoom(room) {
      currentRoom = room;
      scene.environment = bake(room, state.phase).texture;
    },
    /** Aperçu d'une phase (aube, jour, crepuscule, nuit) ; null revient à l'heure réelle. */
    preview(phase) {
      const t = previewTime(phase);
      if (t === null) {
        target = null;
      } else {
        if (override === null) override = Date.now();
        target = t;
      }
      listeners.forEach((fn) => fn(api.info()));
    },
    get previewing() { return target !== null; },
    info() {
      const shown = new Date(target ?? override ?? Date.now());
      return { phase: state.phase, label: PHASES[state.phase].label, time: shown, rise: day.rise, set: day.set, preview: target !== null };
    },
    onChange(fn) { listeners.add(fn); },
    start(room) {
      apply(0.016, true);
      api.setRoom(room);
    },
  };
  return api;
}
