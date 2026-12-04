/**
 * Éclairage muséal.
 * - Ambiance : ciel hémisphérique doux (piloté par le cycle solaire) ; reflets capturés par salle (daylight.js).
 * - Projecteurs : un nombre FIXE de SpotLight/PointLight réattribués à la salle visitée.
 *   Le nombre de lumières ne change jamais (pas de recompilation de shader), le coût
 *   par pixel reste constant quel que soit le nombre de salles : condition des 60 fps.
 * - Faisceaux et halos : cônes additifs et sprites, purement visuels et peu coûteux.
 * - Poussière en suspension dans la Grande Salle Rouge.
 * - Luminaires (appliques, lustres, suspensions) : halos et ampoules qui s'allument
 *   progressivement quand le jour baisse (signal `setNight` venu du cycle solaire),
 *   chacun à son rythme, comme un régisseur qui fait le tour des salles.
 */
import * as THREE from "three";
import { glowTexture } from "../core/textures.js";
import { roomAt } from "./museum.js";

const SPOT_POOL = 10;
const POINT_POOL = 5;
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export function createLighting(renderer, scene, plan, { quality, materials }) {
  // les reflets (scene.environment) sont capturés salle par salle par daylight.js
  // direction artistique « théâtrale » : ambiance chaude et basse, les projecteurs sculptent les volumes
  const hemi = new THREE.HemisphereLight("#FFEFD6", "#5A2E22", 0.44);
  scene.add(hemi);

  // Repères : salle de chaque projecteur
  const spots = plan.spots.map((s) => ({
    ...s,
    p: v3(s.pos),
    t: v3(s.target),
    room: roomAt(plan, s.pos[0], s.pos[2]) ?? roomAt(plan, s.target[0], s.target[2]),
  }));
  const points = plan.points.map((p) => ({ ...p, p: v3(p.pos), room: roomAt(plan, p.pos[0], p.pos[2]) }));

  const spotPool = Array.from({ length: SPOT_POOL }, (_, i) => {
    const l = new THREE.SpotLight("#FFF1DC", 0, 18, 0.3, 0.55, 2);
    l.userData = { base: 0, kind: "spot" };
    if (i === 0 && quality.shadows) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.02;
      l.shadow.radius = 4;
      l.shadow.camera.near = 0.3;
      l.shadow.camera.far = 16;
    }
    scene.add(l, l.target);
    return l;
  });
  const pointPool = Array.from({ length: POINT_POOL }, () => {
    const l = new THREE.PointLight("#FFE8CC", 0, 16, 2);
    l.userData = { base: 0, kind: "ambiance" };
    scene.add(l);
    return l;
  });

  /** Effets visuels permanents : faisceaux d'œuvres et halos des têtes. */
  const fx = new THREE.Group();
  fx.name = "light-fx";
  const glow = glowTexture();
  const headHalos = [];
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color("#FFE7C2") }, uStrength: { value: 0.11 } },
    vertexShader: /* glsl */ `
      varying float vAlong; varying vec3 vN; varying vec3 vView;
      void main() {
        vAlong = uv.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uStrength;
      varying float vAlong; varying vec3 vN; varying vec3 vView;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vView))), 1.6);
        float fall = pow(vAlong, 1.4);
        gl_FragColor = vec4(uColor * uStrength * edge * fall, 1.0);
      }`,
  });
  for (const s of spots) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: "#FFE9C8", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85,
    }));
    halo.position.copy(s.p);
    halo.scale.setScalar(0.42);
    fx.add(halo);
    headHalos.push(halo);
    const isArt = !/^(panel-|map|socials|guestbook|counter)/.test(s.id);
    if (!isArt) continue;
    const dir = s.t.clone().sub(s.p);
    const len = dir.length() * 0.96;
    const radius = Math.tan(s.angle) * len * 0.9;
    // cône ouvert : uv.y = 1 côté projecteur, 0 côté œuvre
    const geo = new THREE.ConeGeometry(radius, len, 28, 1, true);
    geo.translate(0, -len / 2, 0);
    const cone = new THREE.Mesh(geo, beamMat);
    cone.position.copy(s.p);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    cone.renderOrder = 2;
    fx.add(cone);
  }
  scene.add(fx);

  // Poussière en suspension dans le Hall et la Grande Salle Rouge : chaque grain s'allume
  // quand il se trouve dans un rayon de soleil tombé d'une verrière (remontée le long du rayon
  // jusqu'au plafond : le point d'entrée est-il dans l'ouverture ?), et reste à peine visible ailleurs.
  const zones = ["hall", "rouge"].map((id) => plan.rooms.find((r) => r.id === id)).filter(Boolean);
  const skylights = (plan.openings ?? []).filter((o) => o.kind === "verriere").slice(0, 2).map((o) => {
    const xs = o.poly.map((p) => p[0]);
    const zs = o.poly.map((p) => p[2]);
    return { rect: new THREE.Vector4(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)), y: o.poly[0][1] };
  });
  while (skylights.length < 2) skylights.push({ rect: new THREE.Vector4(0, 0, 0, 0), y: 0 });
  const DUST = Math.round(quality.dust * 2.6);
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST * 3);
  const dustSeed = new Float32Array(DUST);
  const vol = zones.map((r) => (r.max[0] - r.min[0]) * (r.max[1] - r.min[1]) * r.height);
  const volSum = vol.reduce((a, b) => a + b, 0);
  for (let i = 0; i < DUST; i++) {
    let pick = Math.random() * volSum;
    let r = zones[0];
    for (let k = 0; k < zones.length; k++) { if ((pick -= vol[k]) <= 0) { r = zones[k]; break; } }
    dustPos[i * 3] = THREE.MathUtils.lerp(r.min[0] + 0.4, r.max[0] - 0.4, Math.random());
    dustPos[i * 3 + 1] = 0.3 + Math.random() * (r.height - 0.6);
    dustPos[i * 3 + 2] = THREE.MathUtils.lerp(r.min[1] + 0.4, r.max[1] - 0.4, Math.random());
    dustSeed[i] = Math.random() * 100;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("seed", new THREE.BufferAttribute(dustSeed, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uMap: { value: glow }, uScale: { value: renderer.getPixelRatio() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: 0 }, uSunColor: { value: new THREE.Color("#FFE8C8") },
      uSky0: { value: skylights[0].rect }, uSkyY0: { value: skylights[0].y },
      uSky1: { value: skylights[1].rect }, uSkyY1: { value: skylights[1].y },
    },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uTime, uScale, uSun, uSkyY0, uSkyY1;
      uniform vec3 uSunDir;
      uniform vec4 uSky0, uSky1;
      varying float vA; varying float vLit;
      float lit(vec3 p, vec4 r, float y) {
        if (uSunDir.y < 0.05 || r.z <= r.x) return 0.0;
        vec3 q = p + uSunDir * ((y - p.y) / uSunDir.y);
        vec2 e = min(q.xz - r.xy, r.zw - q.xz);
        return smoothstep(0.0, 0.35, min(e.x, e.y));
      }
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.11 + seed) * 0.35;
        p.y += sin(uTime * 0.07 + seed * 1.7) * 0.25;
        p.z += cos(uTime * 0.09 + seed * 0.6) * 0.35;
        vLit = uSun * max(lit(p, uSky0, uSkyY0), lit(p, uSky1, uSkyY1));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (18.0 + 10.0 * vLit) * uScale / -mv.z;
        vA = 0.5 + 0.5 * sin(uTime * 0.6 + seed * 3.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uSunColor; varying float vA; varying float vLit;
      void main() {
        float a = (0.05 + 0.55 * vLit) * vA;
        gl_FragColor = texture2D(uMap, gl_PointCoord) * vec4(mix(vec3(1.0, 0.93, 0.8), uSunColor, vLit), a);
      }`,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  if (DUST) scene.add(dust);

  /* Luminaires : halos chauds et allumage échelonné ------------------------- */
  const fixtures = new THREE.Group();
  fixtures.name = "fixtures";
  const fixtureHalos = plan.fixtures.map((f, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: "#FFD8A0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
    }));
    sp.position.set(...f.pos);
    const size = f.kind === "lustre" ? 1.6 + f.radius : f.kind === "suspension" ? 1.1 : 0.85;
    sp.scale.setScalar(size);
    sp.userData = { lit: 0, rate: 0.6 + ((i * 7) % 5) * 0.28, size, flicker: f.kind === "lustre" ? 1 : 0, seed: i * 1.7 };
    fixtures.add(sp);
    return sp;
  });
  scene.add(fixtures);
  let night = 0;      // consigne venue du cycle solaire (0 jour, 1 nuit)
  let nightLit = 0;   // valeur lissée, pour un allumage progressif

  /** Intensité effective d'une lumière selon le moment de la journée. */
  const effective = (l) => {
    const { base, kind } = l.userData;
    if (kind === "lustre") return base * (0.12 + 1.6 * nightLit);
    if (kind === "spot") return base * (0.8 + 0.45 * nightLit);
    return base * (0.5 + 0.8 * nightLit);
  };

  let current = null;
  let lastAt = new THREE.Vector3();

  /** Attribue les lumières de la mutualisation à la salle visitée, puis aux plus proches. */
  function assign(room, at, { instant = false, force = false } = {}) {
    if (room === current && !force) return;
    current = room;
    lastAt = at.clone();
    const rank = (o) => (o.room === room ? 0 : 1000) + o.p.distanceTo(at);
    const sorted = [...spots].sort((a, b) => rank(a) - rank(b));
    // le projecteur à ombre de la salle passe en tête (lumière 0 = seule à projeter des ombres)
    const sh = sorted.findIndex((s) => s.shadow && s.room === room);
    if (sh > 0) sorted.unshift(sorted.splice(sh, 1)[0]);
    spotPool.forEach((l, i) => {
      const s = sorted[i];
      if (!s) { l.userData.base = 0; return; }
      l.position.copy(s.p);
      l.target.position.copy(s.t);
      l.target.updateMatrixWorld();
      l.angle = s.angle;
      l.color.set(s.color);
      l.distance = s.p.distanceTo(s.t) * 2.2;
      l.userData.base = s.intensity * (s.room === room ? 1.45 : 0.6); // éclairage scénographique : œuvres plus détachées
      l.intensity = instant ? effective(l) : 0;
    });
    const ps = [...points].sort((a, b) => rank(a) - rank(b));
    pointPool.forEach((l, i) => {
      const p = ps[i];
      if (!p) { l.userData.base = 0; return; }
      l.position.copy(p.p);
      l.color.set(p.color);
      l.distance = p.distance;
      l.userData.base = p.intensity;
      l.userData.kind = p.kind ?? "ambiance";
      l.intensity = instant ? effective(l) : 0;
    });
    renderer.shadowMap.needsUpdate = true;
  }

  function update(dt, time) {
    nightLit += (night - nightLit) * (1 - Math.exp(-dt * 0.9));
    const k = 1 - Math.exp(-dt * 5);
    for (const l of spotPool) l.intensity += (effective(l) - l.intensity) * k;
    for (const l of pointPool) l.intensity += (effective(l) - l.intensity) * k;
    // chaque luminaire suit la consigne à son propre rythme : allumage échelonné
    let litSum = 0;
    for (const sp of fixtureHalos) {
      const u = sp.userData;
      u.lit += (night - u.lit) * (1 - Math.exp(-dt * u.rate));
      litSum += u.lit;
      const flick = u.flicker ? 0.94 + 0.06 * Math.sin(time * 9 + u.seed) * Math.sin(time * 5.3 + u.seed * 2) : 1;
      sp.material.opacity = (0.12 + 0.75 * u.lit) * flick;
      sp.scale.setScalar(u.size * (0.8 + 0.3 * u.lit));
    }
    const avg = fixtureHalos.length ? litSum / fixtureHalos.length : nightLit;
    if (materials?.M_Bulb) materials.M_Bulb.emissiveIntensity = 0.45 + 2.6 * avg;
    if (materials?.M_Shade) materials.M_Shade.emissiveIntensity = 0.08 + 0.8 * avg;
    if (materials?.M_LampGlass) materials.M_LampGlass.emissiveIntensity = 0.75 + 2.2 * avg;
    beamMat.uniforms.uStrength.value = 0.07 + 0.08 * nightLit;
    for (const h of headHalos) h.material.opacity = 0.45 + 0.5 * nightLit;
    dustMat.uniforms.uTime.value = time;
  }

  return {
    hemi,
    assign,
    update,
    /** Consigne d'éclairage intérieur : 0 en plein jour, 1 la nuit. */
    setNight(v) { night = v; },
    snapshot: () => ({ room: current, at: lastAt.clone(), intensities: [...spotPool, ...pointPool].map((l) => l.intensity) }),
    restore(snap) {
      if (!snap.room) return;
      assign(snap.room, snap.at, { force: true, instant: true });
      [...spotPool, ...pointPool].forEach((l, i) => (l.intensity = snap.intensities[i]));
    },
    /** Effets additifs à masquer pendant la capture des reflets. */
    effects: [fx, fixtures, dust],
    setPixelRatio: (r) => (dustMat.uniforms.uScale.value = r),
    /** Soleil courant (direction vers le soleil, force 0..1) : allume la poussière dans les rayons. */
    setSun(dir, strength, color) {
      dustMat.uniforms.uSunDir.value.copy(dir);
      dustMat.uniforms.uSun.value = strength;
      if (color) dustMat.uniforms.uSunColor.value.copy(color);
    },
  };
}
