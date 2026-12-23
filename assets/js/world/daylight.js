/**
 * Cycle solaire en temps réel.
 * L'heure locale du visiteur (et son fuseau, pour situer le musée) donne la position
 * réelle du soleil : aube, jour, crépuscule, nuit. En découlent :
 * - le ciel vu par les verrières et fenêtres hautes (dégradé, disque solaire, étoiles) ;
 * - la lumière du soleil (angle, teinte, intensité) et ses ombres portées dans les salles :
 *   elle n'entre que par les vraies ouvertures du bâtiment ;
 * - les rayons doux qui descendent des verrières ;
 * - le mélange de la lumière cuite (jour teinté par le ciel, lampes selon l'allumage) et l'exposition,
 *   qui s'adapte à la salle comme l'œil d'un visiteur ;
 * - des reflets propres à chaque salle, capturés un par un pour ne jamais bloquer l'image.
 * Palette : uniquement des teintes du nuancier, éclaircies ou assombries.
 */
import * as THREE from "three";
import { L } from "../core/i18n.js";
import { getWasm } from "../core/wasm.js";
import { SOLEIL_DEDANS } from "../core/device.js";
import { SALLES, lumiere, blancDe, reglerLumiere, salles } from "./matieres.js";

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

export function createDaylight({ renderer, scene, world, lighting, quality, visibilite, hideDuringBake }) {
  const place = guessPlace();
  const sunDir = new THREE.Vector3(0, 1, 0);

  /* Ciel : un dôme, vu par les verrières, les fenêtres et depuis le parvis --- */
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
  const ciel = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * viewMatrix * vec4( position + cameraPosition, 1.0 );
        gl_Position.z = gl_Position.w * 0.999999; // derrière tout, jusqu'aux dernières collines
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uSunDir, uSunColor;
      uniform float uSunAmount, uStars, uBright, uTime;
      varying vec3 vDir;
      float hash( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
      // tirage sans sinus : l'arrondi du GPU y créait des cassures d'une case de nuage à l'autre
      float h2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float bruit( vec2 p ) {
        vec2 i = floor( p ), f = fract( p );
        f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y );
      }
      void main() {
        vec3 dir = normalize( vDir );
        float t = clamp( dir.y * 1.15 + 0.08, 0.0, 1.0 );
        vec3 col = mix( uHorizon, uZenith, pow( t, 0.65 ) );
        float s = max( dot( dir, normalize( uSunDir ) ), 0.0 );
        // voile de nuages : deux échelles, étirées par le vent, éclaircies du côté du soleil
        if ( dir.y > 0.02 ) {
          vec2 q = dir.xz / ( dir.y + 0.22 ) * 1.5 + uTime * vec2( 0.004, 0.0015 );
          float n = bruit( q * vec2( 1.0, 2.1 ) ) * 0.6 + bruit( q * vec2( 2.3, 4.7 ) + 7.0 ) * 0.28 + bruit( q * vec2( 5.1, 9.7 ) ) * 0.12;
          float nuage = smoothstep( 0.46, 0.78, n ) * smoothstep( 0.02, 0.22, dir.y );
          vec3 clair = mix( uHorizon, uSunColor, 0.35 + 0.4 * pow( s, 3.0 ) ) * 1.12;
          col = mix( col, clair, nuage * 0.55 * ( 1.0 - uStars * 0.85 ) );
          col *= 1.0 - 0.10 * smoothstep( 0.6, 0.9, n ) * ( 1.0 - uStars );
        }
        col += uSunColor * uSunAmount * ( pow( s, 900.0 ) * 6.0 + pow( s, 24.0 ) * 0.45 + pow( s, 4.0 ) * 0.12 );
        vec3 cell = floor( dir * 260.0 );
        float h = hash( cell );
        col += vec3( 1.0, 0.95, 0.88 ) * step( 0.9972, h ) * uStars * ( 0.55 + 0.45 * sin( uTime * 1.7 + h * 60.0 ) );
        gl_FragColor = vec4( col * uBright, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  ciel.name = "CIEL";
  ciel.frustumCulled = false;
  ciel.renderOrder = 2; // après les murs : ses nuages ne se calculent que là où l'on voit le ciel
  scene.add(ciel);

  /* Soleil (ou lune) et ses ombres ---------------------------------------- */
  const sun = new THREE.DirectionalLight("#FFF4E2", 0);
  const center = new THREE.Vector3(-1, 0, -8);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.sunShadow, quality.sunShadow);
  const cam = sun.shadow.camera;
  cam.left = -44; cam.right = 44; cam.top = 44; cam.bottom = -44;
  cam.near = 1; cam.far = 170;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.12; // assez pour les parois des puits de lumière, que le soleil rase
  sun.shadow.radius = 3; // pénombre douce (échantillonnage PCF en disque)
  scene.add(sun, sun.target);

  /* Rayons de soleil volumétriques ---------------------------------------- */
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color() }, uStrength: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 aShaft; varying vec3 vShaft; varying vec3 vWorld;
      void main() {
        vShaft = aShaft;
        vec4 wp = modelMatrix * vec4( position, 1.0 );
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uStrength, uTime;
      varying vec3 vShaft; varying vec3 vWorld;
      void main() {
        // x : 0 à l'ouverture, 1 au sol ; y, z : position dans la section (les bords s'effacent)
        vec2 b = smoothstep( vec2( 0.0 ), vec2( 0.34 ), vShaft.yz ) * smoothstep( vec2( 0.0 ), vec2( 0.34 ), 1.0 - vShaft.yz );
        float chute = pow( 1.0 - vShaft.x, 1.1 ) * ( 0.3 + 0.7 * smoothstep( 0.0, 0.12, vShaft.x ) );
        float pres = smoothstep( 0.8, 4.0, distance( cameraPosition, vWorld ) );
        float souffle = 0.88 + 0.12 * sin( vWorld.x * 1.1 + vWorld.z * 0.8 + uTime * 0.25 ) * sin( vWorld.y * 1.4 - uTime * 0.16 );
        gl_FragColor = vec4( uColor * uStrength * b.x * b.y * chute * pres * souffle, 1.0 );
      }`,
  });
  const shafts = new THREE.Mesh(new THREE.BufferGeometry(), shaftMat);
  shafts.frustumCulled = false;
  shafts.renderOrder = 3;
  shafts.name = "RAYONS";
  scene.add(shafts);
  const openings = world.plan.openings.filter((o) => o.poly.length === 4).map((o) => ({ ...o, pts: o.poly.map((p) => new THREE.Vector3(...p)), inward: new THREE.Vector3(...o.inward) }));

  /** Chaque ouverture devient une pile de nappes très transparentes, extrudées le long des rayons :
   *  l'œil lit un volume, jamais une vitre aux arêtes nettes. */
  const NAPPES = 7;
  function buildShafts(dir) {
    const pos = [];
    const att = [];
    const ray = dir.clone().negate(); // sens de propagation
    if (dir.y > 0.04) {
      for (const o of openings) {
        if (ray.dot(o.inward) < 0.05) continue; // le soleil est de l'autre côté
        const [A, B, C, D] = o.pts;
        const at = (u, v) => A.clone().lerp(B, u).lerp(D.clone().lerp(C, u), v);
        const len = (p) => Math.min(p.y / -ray.y, o.kind === "fenetre" ? 8 : 13);
        const nappe = (p, q, sp, sq) => {
          const pp = p.clone().addScaledVector(ray, len(p)), qq = q.clone().addScaledVector(ray, len(q));
          pos.push(...p.toArray(), ...q.toArray(), ...qq.toArray(), ...p.toArray(), ...qq.toArray(), ...pp.toArray());
          att.push(0, ...sp, 0, ...sq, 1, ...sq, 0, ...sp, 1, ...sq, 1, ...sp);
        };
        for (let i = 0; i < NAPPES; i++) {
          const k = (i + 0.5) / NAPPES;
          nappe(at(0, k), at(1, k), [0, k], [1, k]);
          nappe(at(k, 0), at(k, 1), [k, 0], [k, 1]);
        }
      }
    }
    // les nappes interpolent entre deux bords : on resserre la grille pour que le fondu reste lisse
    const g = new THREE.BufferGeometry();
    const P = [], T = [];
    const COUPES = 6;
    for (let q = 0; q < pos.length / 18; q++) {
      const v = (i) => new THREE.Vector3().fromArray(pos, q * 18 + i * 3), a = (i) => new THREE.Vector3().fromArray(att, q * 18 + i * 3);
      const [p0, p1, p2, p3] = [v(0), v(1), v(2), v(5)], [a0, a1, a2, a3] = [a(0), a(1), a(2), a(5)];
      const bil = (w, x, y, z, s, t) => w.clone().lerp(x, s).lerp(z.clone().lerp(y, s), t);
      for (let i = 0; i < COUPES; i++) {
        for (const [s, t] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]]) {
          P.push(...bil(p0, p1, p2, p3, s / COUPES, t).toArray());
          T.push(...bil(a0, a1, a2, a3, s / COUPES, t).toArray());
        }
      }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("aShaft", new THREE.Float32BufferAttribute(T, 3));
    shafts.geometry.dispose();
    shafts.geometry = g;
  }

  /* Reflets : une env map capturée dans chaque salle ----------------------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const probes = new Map();
  const probeAt = (room) => (room === "ext" ? new THREE.Vector3(0, 2.4, 17) : salles[room].uniforms.uBoiteCentre.value.clone());
  const poserReflet = (room, rt) => {
    probes.get(room)?.dispose();
    probes.set(room, rt);
    for (const m of salles[room].materiaux) m.envMap = rt.texture;
    if (room === currentRoom || (room === "ext" && !currentRoom)) scene.environment = rt.texture;
  };
  // avant la première capture : un dégradé neutre, pour que chaque matière soit compilée une seule fois
  {
    const s = new THREE.Scene();
    s.background = new THREE.Color("#8A7B66");
    const rt = pmrem.fromScene(s, 0, 0.1, 10, { size: 64 });
    for (const id of SALLES) for (const m of salles[id].materiaux) m.envMap = rt.texture;
    scene.environment = rt.texture;
  }
  const file = [];
  let attente = 0;
  function capturer(room) {
    const hidden = hideDuringBake().filter((o) => o.visible);
    hidden.forEach((o) => (o.visible = false));
    const ombres = renderer.shadowMap.needsUpdate;
    if (ombres) visibilite.toutVoir(true); else visibilite.autour(room);
    // le soleil de la scène dépend de l'endroit d'où l'on regarde ; celui des reflets, de la salle capturée
    const soleil = sun.intensity;
    sun.intensity = soleil * (room === "ext" ? REGLAGE.pleinAir : 1) / THREE.MathUtils.lerp(1, REGLAGE.pleinAir, grandAir);
    const rt = pmrem.fromScene(scene, 0, 0.1, 180, { size: quality.reflets, position: probeAt(room) });
    sun.intensity = soleil;
    if (ombres) visibilite.toutVoir(false);
    hidden.forEach((o) => (o.visible = true));
    poserReflet(room, rt);
  }
  /** Remet toutes les salles en file, la salle visitée d'abord. */
  function rafraichirReflets() {
    file.length = 0;
    file.push(...SALLES.filter((id) => id === currentRoom), ...SALLES.filter((id) => id !== currentRoom));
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
  let currentRoom = null;
  let dehors = false;
  let grandAir = 0;
  let refletsPour = null;
  let adaptation = 1;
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
    grandAir += ((dehors ? 1 : 0) - grandAir) * (force ? 1 : 1 - Math.exp(-dt * 1.6));
    sun.intensity *= THREE.MathUtils.lerp(1, REGLAGE.pleinAir, grandAir); // au-dehors, le soleil l'emporte sur le ciel : les ombres se dessinent
    sun.position.copy(center).addScaledVector(lightDir, 80);
    if (force || lightDir.angleTo(lastSunDir) > 0.004) {
      lastSunDir.copy(lightDir);
      if (SOLEIL_DEDANS || dehors || force) renderer.shadowMap.needsUpdate = true;
    }

    skyUniforms.uZenith.value.copy(state.zenith);
    skyUniforms.uHorizon.value.copy(state.horizon);
    skyUniforms.uSunColor.value.copy(state.sunColor);
    skyUniforms.uSunAmount.value = sunUp;
    skyUniforms.uStars.value = 1 - smooth(-12, -4, state.deg);
    skyUniforms.uBright.value = 0.5 + 0.75 * state.dayK;

    // rayons : présents au soleil rasant, discrets à midi, absents la nuit
    shaftMat.uniforms.uColor.value.copy(state.sunColor);
    shaftMat.uniforms.uStrength.value = sunUp * (0.030 + 0.034 * state.lowK);
    const t = performance.now();
    if (force || (t - lastShaftBuild > 2000 && sunDir.angleTo(shafts.userData.dir ?? new THREE.Vector3()) > 0.003)) {
      buildShafts(sunDir);
      shafts.userData.dir = sunDir.clone();
      lastShaftBuild = t;
    }
    lighting.setSun?.(sunDir, sunUp * (0.45 + 0.55 * state.lowK), state.sunColor);
    lighting.setNight(1 - state.dayK);

    // lumière cuite : le jour prend la couleur du ciel, les lampes montent quand il baisse
    teinte.copy(state.zenith).lerp(state.horizon, 0.45 + 0.35 * state.twilight);
    teinte.multiplyScalar(1 / Math.max(teinte.r, teinte.g, teinte.b, 0.001));
    teinte.lerp(blanc, 0.35 * state.dayK);
    const jour = REGLAGE.jour * (0.02 + 0.98 * state.dayK);
    const allumage = REGLAGE.lampes * (0.62 + 0.38 * lighting.allumage);
    // la balance des blancs suit la salle, au rythme de l'œil
    blancDe(dehors ? "ext" : currentRoom ?? "ext", teinte, jour, allumage, blancVise);
    blancVu.lerp(blancVise, force ? 1 : 1 - Math.exp(-dt * 1.4));
    reglerLumiere({ ciel: teinte, jour, allumage, blanc: blancVu });

    // l'œil s'adapte à la salle : une salle sombre s'éclaircit un peu, sans jamais égaler le Hall
    const niveau = salles[currentRoom ?? "ext"].uniforms.uNiveau.value;
    const vise = currentRoom && !dehors
      ? THREE.MathUtils.clamp((REGLAGE.cible / niveau) ** REGLAGE.souplesse, 0.5, 2.6)
      : THREE.MathUtils.lerp(REGLAGE.nuitDehors, REGLAGE.jourDehors, state.dayK); // au-dehors, le soleil commande
    adaptation = force ? vise : adaptation + (vise - adaptation) * (1 - Math.exp(-dt * 1.6));
    renderer.toneMappingExposure = REGLAGE.exposition * adaptation;

    if (state.phase !== prevPhase || force) {
      day = solarDay(date, place);
      listeners.forEach((fn) => fn(api.info()));
    }
    // reflets : une salle à la fois, quand la lumière a sensiblement changé
    const cle = `${Math.round(lumiere.uJour.value.x * 6)}|${Math.round(lumiere.uJour.value.z * 6)}|${Math.round(lighting.allumage * 5)}`;
    if (cle !== refletsPour) { refletsPour = cle; rafraichirReflets(); }
    if (file.length && !force && (attente -= dt) <= 0) {
      attente = 0.35;
      capturer(file.shift());
    }
  }
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const teinte = new THREE.Color();
  const blanc = new THREE.Color("#FFF8EC");
  const blancVise = new THREE.Color(1, 1, 1);
  const blancVu = new THREE.Color(1, 1, 1);

  const api = {
    sun,
    shafts,
    ciel,
    reglage: REGLAGE,
    get state() { return state; },
    update(dt, time) {
      skyUniforms.uTime.value = time;
      shaftMat.uniforms.uTime.value = time;
      apply(dt);
      if (calme) return;
      // un nuage passe de temps en temps devant le soleil : les verrières baissent d'un ton, puis reviennent
      const n = 0.5 + 0.5 * Math.sin(time * 0.085) * Math.sin(time * 0.031 + 1.7) + 0.12 * Math.sin(time * 0.23);
      const nuage = THREE.MathUtils.smoothstep(n, 0.55, 0.95) * state.dayK;
      lumiere.uJour.value.multiplyScalar(1 - 0.13 * nuage);
      sun.intensity *= 1 - 0.45 * nuage;
      shaftMat.uniforms.uStrength.value *= 1 - 0.7 * nuage;
    },
    /** Au-dehors, l'œil se règle sur le soleil ; la dernière salle visitée garde le reste (reflets, plan). */
    setDehors(oui) { dehors = oui; },
    /** Salle visitée : ses reflets servent aussi aux objets mobiles. */
    setRoom(room) {
      currentRoom = room;
      const rt = probes.get(room);
      if (rt) scene.environment = rt.texture;
      const i = file.indexOf(room);
      if (i > 0) file.unshift(file.splice(i, 1)[0]);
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
    /** Ouverture : tout est capturé avant la première image. `parvis` : la visite s'ouvre par le plan d'arrivée,
     *  l'œil est déjà réglé sur l'extérieur. */
    start(room, { parvis = false } = {}) {
      currentRoom = room;
      apply(0.016, true);
      lighting.poser();
      apply(0.016, true);
      capturer(room);
      capturer("ext");
      if (parvis) { dehors = true; apply(0.016, true); }
      rafraichirReflets();
    },
  };
  return api;
}

/** Dosage général, réglé à l'œil dans le site aux mêmes points de vue que l'audit. `pleinAir` : au-dehors, le soleil l'emporte sur le ciel. */
const REGLAGE = { pleinAir: 1.8, jour: 3.2, lampes: 1, cible: 0.5, souplesse: 0.55, exposition: 1.15, jourDehors: 0.56, nuitDehors: 1.5 };
