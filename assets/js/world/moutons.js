/**
 * Chasse aux moutons dorés : dix moutons (blender/build_extras.py) cachés dans les recoins des salles.
 * Un clic sur l'un d'eux le fait tourner, s'élever et disparaître dans une gerbe d'éclats d'or,
 * avec un carillon placé dans l'espace. Les trouvailles sont mémorisées (localStorage protégé).
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// cachettes, repère three (x, sol, z) et orientation ; à portée de clic depuis un point accessible
const SPOTS = [
  { at: [-7.7, 0, -6.4], yaw: 0.6, room: "hall" },        // derrière la reine gothique
  { at: [7.6, 0, 2.3], yaw: -2.2, room: "hall" },          // derrière la jarre d'olivier
  { at: [0, 0, -18.6], yaw: 1.4, room: "rouge" },          // sous la banquette
  { at: [5.55, 0, -37.0], yaw: -1.2, room: "rouge" },      // derrière un buste, au bout de la salle
  { at: [-2.6, 0, -39.8], yaw: 0.3, room: "rouge" },       // au pied du grand tableau, hors du cordon
  { at: [9.3, 0, 5.4], yaw: 2.4, room: "expo" },           // derrière la sculpture
  { at: [21.4, 0, -1.2], yaw: -0.4, room: "expo" },        // sous la banquette de la galerie
  { at: [-8.8, 0, 3.7], yaw: 1.9, room: "boutique" },      // derrière l'amphore à fougère
  { at: [-17.1, 0, 15.9], yaw: -2.8, room: "wc" },         // côté Dames, au bout de la banquette
  { at: [-28.6, 0, 16.0], yaw: 0.9, room: "wc" },          // côté Messieurs, sous la grande plante
];
const KEY = "musee:moutons";

const read = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]").filter((n) => Number.isInteger(n))); } catch { return new Set(); } };
const write = (set) => { try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch { /* stockage indisponible */ } };

export async function createSheepHunt({ scene, materials }) {
  const found = read();
  const group = new THREE.Group();
  group.name = "MOUTONS";
  scene.add(group);
  const sheep = [];
  let model;
  try {
    model = (await new GLTFLoader().loadAsync("assets/models/mouton.glb")).scene;
  } catch (err) {
    console.warn("Moutons indisponibles", err);
    return { sheep, group, total: SPOTS.length, get count() { return found.size; }, collect() {}, update() {} };
  }
  const mat = materials.M_Gold.clone();
  mat.aoMap = null;
  mat.normalMap = null;
  mat.roughness = 0.24;
  mat.envMapIntensity = 1.8;
  mat.emissive = new THREE.Color("#C9A24B");
  mat.emissiveIntensity = 0.06;
  SPOTS.forEach((s, i) => {
    if (found.has(i)) return;
    const o = model.clone(true);
    let mesh = null;
    o.traverse((m) => { if (m.isMesh) { m.material = mat; m.castShadow = true; mesh = m; } });
    o.position.set(...s.at);
    o.rotation.y = s.yaw;
    o.scale.setScalar(s.room === "rouge" && i === 2 ? 0.82 : 1);
    group.add(o);
    sheep.push({ id: i, root: o, mesh, spot: s, t: -1 });
  });

  // éclats d'or : petites paillettes émises à la collecte
  const sparkGeo = new THREE.BufferGeometry();
  const N = 90;
  sparkGeo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
  const sparkMat = new THREE.PointsMaterial({ color: "#FFD98A", size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  sparks.visible = false;
  scene.add(sparks);
  const vel = new Float32Array(N * 3);
  let sparkT = -1;

  function burst(at) {
    const p = sparkGeo.attributes.position.array;
    for (let i = 0; i < N; i++) {
      p[i * 3] = at.x; p[i * 3 + 1] = at.y + 0.2; p[i * 3 + 2] = at.z;
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2, sp = 0.8 + Math.random() * 1.6;
      vel[i * 3] = Math.cos(a) * Math.cos(e) * sp; vel[i * 3 + 1] = Math.sin(e) * sp + 1; vel[i * 3 + 2] = Math.sin(a) * Math.cos(e) * sp;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparks.visible = true;
    sparkT = 0;
  }

  let time = 0;
  return {
    sheep,
    group,
    total: SPOTS.length,
    get count() { return found.size; },
    /** Collecte : renvoie { count, total, done, position } ou null si déjà pris. */
    collect(id) {
      const s = sheep.find((x) => x.id === id);
      if (!s || s.t >= 0) return null;
      s.t = 0;
      found.add(id);
      write(found);
      const position = s.root.position.clone().add(new THREE.Vector3(0, 0.2, 0));
      burst(s.root.position);
      return { count: found.size, total: SPOTS.length, done: found.size === SPOTS.length, position };
    },
    update(dt) {
      time += dt;
      // lueur qui respire, pour que l'œil attentif les remarque
      mat.emissiveIntensity = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(time * 2.2));
      for (const s of sheep) {
        if (s.t < 0) continue;
        s.t += dt;
        const k = Math.min(1, s.t / 0.9);
        s.root.rotation.y += dt * (6 + 14 * k);
        s.root.position.y = s.spot.at[1] + Math.sin(k * Math.PI * 0.5) * 0.9;
        s.root.scale.setScalar(Math.max(0.001, 1 - k * k));
        if (k >= 1 && s.root.parent) group.remove(s.root);
      }
      if (sparkT >= 0) {
        sparkT += dt;
        const p = sparkGeo.attributes.position.array;
        for (let i = 0; i < N; i++) {
          vel[i * 3 + 1] -= 3.2 * dt;
          p[i * 3] += vel[i * 3] * dt; p[i * 3 + 1] += vel[i * 3 + 1] * dt; p[i * 3 + 2] += vel[i * 3 + 2] * dt;
        }
        sparkGeo.attributes.position.needsUpdate = true;
        sparkMat.opacity = Math.max(0, 1 - sparkT / 1.3);
        if (sparkT > 1.3) { sparkT = -1; sparks.visible = false; }
      }
    },
  };
}
