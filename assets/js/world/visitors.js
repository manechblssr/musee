/**
 * Visiteurs vivants (PNJ) : chaque commentaire laissé sur une œuvre fait entrer un visiteur
 * qui flâne devant elle. Il marche vers un point de vue, s'arrête, observe (tête levée vers
 * le tableau, parfois la main au menton), repart, sans jamais quitter le périmètre de l'œuvre.
 * Abordé, il se tourne vers le visiteur, parle avec les mains et répète son commentaire.
 *
 * Les personnages viennent de blender/build_visitor.py (quatre modèles low poly) : pièces rigides articulées, animées ici
 * par des poses calculées (marche, observation, contemplation, dialogue) et mélangées en douceur.
 * Apparence (manteau, écharpe, cheveux, carnation, taille) tirée de la graine du commentaire,
 * dans les teintes du nuancier.
 *
 * Rendu instancié : chaque pièce du mannequin est UN maillage instancié partagé par tous les
 * visiteurs (teinte par instance). Le nombre d'appels de rendu reste fixe (une quinzaine),
 * qu'il y ait 2 ou 60 visiteurs : condition des 60 images par seconde.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { rng } from "../core/textures.js";
import { roomAt } from "./museum.js";
import { laiton, eclairer, mobile } from "./matieres.js";
import { L } from "../core/i18n.js";
import { insister } from "../core/reseau.js";

const LOOKS = {
  V_Coat: ["#E07A3A", "#6B1E2E", "#C98A3E", "#6F9A76", "#A4574C", "#3E2628", "#DDA465", "#7A6A62", "#F3EBDD", "#2E4A3E"],
  V_Trousers: ["#26305A", "#2F3B66", "#2B1B17", "#352721", "#7A6A62", "#3B2A23", "#1E1512"],
  V_Hair: ["#2B1B17", "#3A241C", "#7A4A26", "#9A8A80", "#C98A3E", "#E6DACB"],
  V_Scarf: ["#2E4A3E", "#C9A24B", "#FAF5EC", "#6B1E2E", "#6F9A76", "#DDA465", "#A33A4F", "#26305A"],
  V_Skin: ["#F1D3BC", "#E7C3A5", "#D3A47E", "#B07A55", "#7E5539"],
  V_Shoe: ["#7A4128", "#5A3E26", "#1E1512", "#3A241C", "#A4574C"],
  V_Eye: ["#1E1512"],
  V_White: ["#FAF5EC", "#F3EBDD"],
};
const PUBLIC_MODELS = 4;      // visiteur-1..4 ; visiteur-5 = personnage exclusif du créateur
export const OWNER_MODEL = 4; // indice de visiteur-5
const RADIUS = 0.3;
const MAX_VISIBLE = 96;
const JOINTS = ["hips", "head", "shoulderL", "shoulderR", "elbowL", "elbowR", "hipL", "hipR", "kneeL", "kneeR"];
/**
 * Retrouve le nom canonique d'une articulation : Blender suffixe `.001/.002/.003` sur visiteur-2..4
 * (que GLTFLoader nettoie en `head001` et éclate en sous-maillages `head001_1`, `head001_2`…).
 */
const jointNameOf = (name) => {
  if (!name || /_\d+$/.test(name)) return null;
  const base = name.replace(/\.?\d+$/, "");
  return JOINTS.includes(base) ? base : null;
};

/** Ombre de contact, noire : une teinte brune passerait par l'exposition de la salle et éclaircirait le sol. */
function blobTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [t, a] of [[0, 0.72], [0.3, 0.54], [0.62, 0.19], [1, 0]]) g.addColorStop(t, `rgba(0,0,0,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export async function createVisitors({ scene, world, colliders }) {
  // quatre personnages low poly (blender/build_visitor.py) : randonneur, étudiante, monsieur au béret, doudoune
  const loader = new GLTFLoader();
  // 1 à 4 : personnages ouverts à tous ; 5 : personnage exclusif du créateur (attribué par le serveur seulement)
  const venus = await Promise.all([1, 2, 3, 4, 5].map((n) => insister(() => loader.loadAsync(`assets/models/visiteur-${n}.glb`))
    .then((g) => g.scene, (err) => { console.warn(`Visiteur ${n} indisponible`, err); return null; })));
  const doublure = venus.find(Boolean); // un personnage qui n'arrive pas est remplacé par un autre
  if (!doublure) throw new Error("Aucun personnage n'a pu être chargé");
  const templates = venus.map((t) => t ?? doublure.clone(true));
  // teintes d'origine des matériaux (les O_* du créateur ne sont jamais tirés au sort)
  const baseTint = {};
  for (const t of templates) {
    t.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
        baseTint[o.material.name] ??= `#${o.material.color.getHexString()}`;
      }
    });
  }
  const blobGeo = new THREE.CircleGeometry(0.52, 24).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
  const proxyGeo = new THREE.CapsuleGeometry(0.28, 1.1, 4, 8).translate(0, 0.85, 0);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const group = new THREE.Group();
  group.name = "visiteurs";
  scene.add(group);

  // une primitive de chaque modèle = un maillage instancié pour tous les visiteurs de ce modèle ;
  // matériaux à facettes (ombrage plat), teinte par instance
  const models = templates.map((template) => {
    const prims = [];
    template.traverse((o) => o.isMesh && prims.push(o));
    const batches = prims.map((p) => {
      const mat = p.material.clone();
      mat.color.set("#ffffff");
      mat.flatShading = true;
      eclairer(mat, { mode: "sonde" }); // lumière cuite de la salle où il se tient
      const im = new THREE.InstancedMesh(p.geometry, mat, MAX_VISIBLE + 1); // une place de plus : le visiteur lui-même, dans les miroirs
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, new THREE.Color());
      im.count = 0;
      im.frustumCulled = false;
      im.receiveShadow = true;
      group.add(im);
      return { im, name: p.material.name };
    });
    return { template, batches, k: 0 };
  });
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, MAX_VISIBLE + 1);
  blobs.count = 0;
  blobs.frustumCulled = false;
  blobs.renderOrder = 1;
  group.add(blobs);
  const blobMatrix = new THREE.Matrix4();

  const staticColliders = colliders.slice();
  const npcs = [];
  const art = new Map(world.plan.art.map((a) => [a.id, a]));
  const rooms = new Map(world.plan.rooms.map((r) => [r.id, r]));

  /* Points de vue autour d'une œuvre -------------------------------------- */
  function free(x, z, self) {
    for (const c of staticColliders) {
      if (x > c.x0 - 0.45 && x < c.x1 + 0.45 && z > c.z0 - 0.45 && z < c.z1 + 0.45) return false;
    }
    for (const n of npcs) {
      if (n !== self && Math.hypot(n.target.x - x, n.target.z - z) < 0.8) return false;
    }
    return true;
  }

  function pickSpot(npc) {
    const a = npc.art;
    const room = rooms.get(a.room);
    const c = new THREE.Vector3(...a.center);
    const n = new THREE.Vector3(a.normal[0], 0, a.normal[2]).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(n);
    for (let i = 0; i < 24; i++) {
      let p;
      if (a.style === "vitrine") {
        const ang = npc.rand() * Math.PI * 2;
        const r = 1.05 + npc.rand() * 1.1;
        p = new THREE.Vector3(c.x + Math.cos(ang) * r, 0, c.z + Math.sin(ang) * r);
      } else {
        p = c.clone().setY(0).addScaledVector(n, 1.5 + npc.rand() * 2.1).addScaledVector(right, (npc.rand() - 0.5) * 3.6);
      }
      if (p.x < room.min[0] + 0.5 || p.x > room.max[0] - 0.5 || p.z < room.min[1] + 0.5 || p.z > room.max[1] - 0.5) continue;
      if (free(p.x, p.z, npc)) return p;
    }
    return c.clone().setY(0).addScaledVector(n, 2.4);
  }

  /**
   * Tenue d'un visiteur à partir de sa graine : une teinte par matériau pour toutes les pièces.
   * Le tirage du modèle consomme toujours un nombre, pour que la tenue et la carrure restent
   * identiques entre l'aperçu du formulaire et le visiteur dans la salle.
   */
  /** Teinte d'un matériau : palette tirée au sort, sinon la couleur du modèle (personnage du créateur). */
  const tint = (look, name) => look[name] ?? baseTint[name] ?? "#ffffff";

  function dress(seed, chosen) {
    const rand = rng(seed >>> 0 || 1);
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const look = Object.fromEntries(Object.entries(LOOKS).map(([k, list]) => [k, pick(list)]));
    if (look.V_Scarf === look.V_Coat) look.V_Scarf = LOOKS.V_Scarf[0];
    const drawn = Math.floor(rand() * PUBLIC_MODELS); // jamais le personnage du créateur au hasard
    const index = Number.isInteger(chosen) && chosen >= 0 && chosen < models.length ? chosen : drawn;
    return { rand, look, index };
  }

  /**
   * File d'attente devant le musée, vue pendant l'arrivée : une personne par visiteur du site.
   * Couloirs en serpentin entre potelets dorés et cordons bordeaux, à droite des portes puis à gauche,
   * toujours à l'écart de l'axe central où passe la caméra. Tout est figé (matrices calculées une fois,
   * maillages instanciés) : le coût par image est celui de quelques appels de dessin.
   */
  function buildQueue(count, max = 500) {
    // couloirs strictement dans la zone dallée libre du parvis (entre l'axe central et les statues/jardinières)
    const SP = 0.85, LS = 1.45, XA = 2.7, XB = 8.2, Z0 = 13.0, ZMAX = 20.5;
    const perLane = Math.floor((XB - XA) / SP) + 1;
    const lanesPerSide = Math.floor((ZMAX - Z0) / LS) + 1;
    const capacity = perLane * lanesPerSide * 2;
    // ~2 500 triangles par personne : au-delà du plafond, la file ne s'allonge plus à l'écran
    const n = Math.max(0, Math.min(count, capacity, max));
    const people = [];
    for (let i = 0; i < n; i++) {
      const lane = Math.floor(i / perLane);
      const side = lane < lanesPerSide ? 1 : -1;
      const l = lane % lanesPerSide;
      const k = i % perLane;
      const forward = l % 2 === 0; // couloir pair : on avance vers la porte (vers l'axe central)
      const xa = XA + (forward ? k : perLane - 1 - k) * SP;
      const r = rng(0x9e3779b1 ^ Math.imul(i + 1, 2654435761));
      people.push({
        x: side * (xa + (r() - 0.5) * 0.14),
        z: Z0 + l * LS + (r() - 0.5) * 0.18,
        // chacun regarde la personne devant lui (avant = +z à yaw 0) : vers l'axe dans un couloir pair,
        // vers l'extérieur dans un couloir impair
        yaw: (forward ? -1 : 1) * side * Math.PI / 2 + (r() - 0.5) * 0.5,
        seed: (Math.imul(i + 7, 2246822519) ^ 0x5bd1e995) >>> 0,
      });
    }
    const lanesUsed = [Math.min(lanesPerSide, Math.ceil(n / perLane)), Math.max(0, Math.ceil(n / perLane) - lanesPerSide)];

    const q = new THREE.Group();
    q.name = "file-attente";
    const m4 = new THREE.Matrix4();
    const pm = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const color = new THREE.Color();

    // personnes : par modèle, un maillage instancié par pièce, matrice = personne × pièce (pose de repos)
    const dressed = people.map((p) => ({ p, d: dress(p.seed) }));
    templates.forEach((template, mi) => {
      const mine = dressed.filter((e) => e.d.index === mi);
      if (!mine.length) return;
      template.updateMatrixWorld(true);
      const prims = [];
      template.traverse((o) => o.isMesh && prims.push(o));
      for (const prim of prims) {
        const mat = prim.material.clone();
        mat.color.set("#ffffff");
        mat.flatShading = true;
        // léger halo chaud (réverbères du parvis) : la file reste lisible la nuit, imperceptible le jour
        mat.emissive = new THREE.Color("#2B1B17");
        mat.emissiveIntensity = 0.35;
        eclairer(mat, { mode: "sonde" });
        const im = new THREE.InstancedMesh(prim.geometry, mat, mine.length);
        mine.forEach(({ p, d }, j) => {
          const h = 0.94 + d.rand() * 0.12;
          pm.compose(pos.set(p.x, 0, p.z), quat.setFromAxisAngle(up, p.yaw), scl.set(h, h, h));
          im.setMatrixAt(j, m4.multiplyMatrices(pm, prim.matrixWorld));
          im.setColorAt(j, color.set(tint(d.look, prim.material.name)));
        });
        im.computeBoundingSphere();
        im.receiveShadow = true;
        q.add(im);
      }
    });
    const shadows = new THREE.InstancedMesh(blobGeo, blobMat, Math.max(1, n));
    shadows.count = n;
    people.forEach((p, j) => shadows.setMatrixAt(j, m4.makeTranslation(p.x, 0.012, p.z)));
    shadows.computeBoundingSphere();
    shadows.renderOrder = 1;
    q.add(shadows);

    // potelets et cordons : une ligne entre deux couloirs, ouverte au bout où l'on tourne
    const posts = [];
    const ropes = [];
    [1, -1].forEach((side, si) => {
      const used = lanesUsed[si];
      if (!used) return;
      for (let b = 0; b <= used; b++) {
        const z = Z0 + (b - 0.5) * LS;
        let x0 = XA - 0.45, x1 = XB + 0.45;
        // entre deux couloirs, passage laissé à l'extrémité du virage
        if (b > 0 && b < used) { if (b % 2 === 1) x1 -= 1.1; else x0 += 1.1; }
        const steps = Math.max(1, Math.round((x1 - x0) / 2.6));
        for (let s = 0; s <= steps; s++) posts.push([side * (x0 + ((x1 - x0) * s) / steps), z]);
        for (let s = 0; s < steps; s++) ropes.push([side * (x0 + ((x1 - x0) * s) / steps), side * (x0 + ((x1 - x0) * (s + 1)) / steps), z]);
      }
    });
    if (posts.length) {
      const gold = laiton({ roughness: 0.32 });
      const red = mobile({ color: "#6B1E2E", roughness: 0.7 });
      const postGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.95, 10).translate(0, 0.475, 0);
      const baseGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.035, 18).translate(0, 0.0175, 0);
      const knobGeo = new THREE.SphereGeometry(0.05, 12, 8).translate(0, 0.97, 0);
      const ropeGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 8).rotateZ(Math.PI / 2);
      for (const geo of [postGeo, baseGeo, knobGeo]) {
        const im = new THREE.InstancedMesh(geo, gold, posts.length);
        posts.forEach(([x, z], j) => im.setMatrixAt(j, m4.makeTranslation(x, 0, z)));
        im.computeBoundingSphere();
        q.add(im);
      }
      const rim = new THREE.InstancedMesh(ropeGeo, red, ropes.length);
      ropes.forEach(([a, b, z], j) => {
        const len = Math.abs(b - a);
        // le cordon pend légèrement : centre un peu plus bas que les attaches
        rim.setMatrixAt(j, pm.compose(pos.set((a + b) / 2, 0.84, z), quat.identity(), scl.set(len, 1, 1)));
      });
      rim.computeBoundingSphere();
      q.add(rim);
    }
    // jamais écartée du rendu : le premier rendu (depuis le Hall, avant l'arrivée) envoie déjà
    // toute la file à la carte graphique, sans à-coup quand elle apparaît à l'écran
    q.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    q.userData.count = n;
    return q;
  }

  /**
   * Corps d'un visiteur : le personnage choisi (ou tiré au sort pour les anciens commentaires), sa tenue,
   * sa carrure. Le clone ne sert que de squelette : le rendu passe par les maillages instanciés.
   */
  function body(seed, chosen) {
    const { rand, look, index } = dress(seed, chosen);
    const model = models[index];
    const root = model.template.clone(true);
    const parts = {};
    const meshes = [];
    root.traverse((o) => {
      const jn = jointNameOf(o.name);
      if (jn && !parts[jn]) parts[jn] = o;
      if (o.isMesh) {
        meshes.push(o);
        o.visible = false;
      }
    });
    const colors = meshes.map((m) => new THREE.Color(tint(look, m.material.name)));
    // légère variation de taille et de carrure (±6 %, ±4 %)
    const height = 0.94 + rand() * 0.12;
    const girth = 0.96 + rand() * 0.08;
    root.scale.set(height * girth, height, height * girth);
    const holder = new THREE.Group();
    holder.add(root);
    group.add(holder);
    return { rand, holder, root, parts, meshes, colors, model };
  }

  /* Visiteurs en direct (autres personnes connectées) ------------------------ */
  const remotes = new Map();
  /** Étiquette discrète au-dessus de la tête ; le créateur porte un petit badge doré « créateur ». */
  function labelSprite(name, owner = false) {
    const W = 320, H = 64;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    const text = name.length > 18 ? `${name.slice(0, 17)}…` : name;
    g.font = "600 28px Inter, system-ui, sans-serif";
    const tw = g.measureText(text).width;
    g.font = "600 20px Inter, system-ui, sans-serif";
    const badge = owner ? L("créateur", "creator") : "";
    const bw = owner ? g.measureText(badge).width + 22 : 0;
    const w = Math.min(W - 8, tw + 36 + bw);
    const x0 = (W - w) / 2;
    g.fillStyle = owner ? "rgba(43, 27, 23, 0.82)" : "rgba(30, 21, 18, 0.72)";
    g.beginPath();
    g.roundRect(x0, 10, w, 44, 22);
    g.fill();
    g.strokeStyle = owner ? "rgba(201, 162, 75, 0.95)" : "rgba(201, 162, 75, 0.7)";
    g.lineWidth = owner ? 3 : 2;
    g.stroke();
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.font = "600 28px Inter, system-ui, sans-serif";
    g.fillStyle = "#FAF5EC";
    g.fillText(text, x0 + 18, 33);
    if (owner) {
      g.font = "600 20px Inter, system-ui, sans-serif";
      g.fillStyle = "#C9A24B";
      g.fillText(badge, x0 + 18 + tw + 14, 34);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.scale.set(1.05, 0.21, 1);
    sprite.position.y = 2.12;
    sprite.renderOrder = 2;
    return sprite;
  }
  function addRemote(p) {
    removeRemote(p.id);
    const b = body(Number(p.seed) >>> 0 || 1, p.model);
    const label = labelSprite(String(p.name || "Visiteur"), Boolean(p.o));
    b.holder.add(label);
    const r = {
      ...b, id: p.id, name: p.name, label, remote: true, shown: false,
      x: +p.x || 0, z: +p.z || 0, yaw: +p.y || 0, tx: +p.x || 0, tz: +p.z || 0, ty: +p.y || 0, m: p.m ? 1 : 0,
      mode: "observe", phase: b.rand() * 6, thinker: false, seen: performance.now(),
    };
    remotes.set(p.id, r);
    return r;
  }
  function removeRemote(id) {
    const r = remotes.get(id);
    if (!r) return;
    group.remove(r.holder);
    r.label.material.map.dispose();
    r.label.material.dispose();
    remotes.delete(id);
  }
  function stepRemote(r, dt) {
    const k = 1 - Math.exp(-dt * 9);
    const px = r.x, pz = r.z;
    // un saut de plus de 6 m (téléportation par la carte) n'est pas interpolé
    if (Math.hypot(r.tx - r.x, r.tz - r.z) > 6) { r.x = r.tx; r.z = r.tz; }
    r.x += (r.tx - r.x) * k;
    r.z += (r.tz - r.z) * k;
    r.yaw += angleTo(r.yaw, r.ty) * k;
    const speed = Math.hypot(r.x - px, r.z - pz) / Math.max(dt, 1e-3);
    r.mode = r.m || speed > 0.25 ? "walk" : "observe";
    if (r.mode === "walk") r.phase += dt * Math.max(speed, 0.9) * 5.2;
    r.holder.position.set(r.x, 0, r.z);
    r.holder.rotation.y = r.yaw;
    r.root.position.y = r.mode === "walk" ? Math.abs(Math.sin(r.phase)) * 0.028 : 0;
  }

  /* Le visiteur lui-même : jamais à l'écran, seulement dans les miroirs ----- */
  let soi = null;
  /** Range sa silhouette juste après les visiteurs visibles : `refleter` la montre le temps d'un reflet. */
  function placerSoi(dt, t, camera, k) {
    const { x, z } = camera.position;
    const vitesse = Math.hypot(x - soi.x, z - soi.z) / Math.max(dt, 1e-3);
    soi.allure += ((vitesse < 8 ? vitesse : 0) - soi.allure) * (1 - Math.exp(-dt * 10));
    soi.x = x;
    soi.z = z;
    soi.mode = soi.allure > 0.25 ? "walk" : "observe";
    if (soi.mode === "walk") soi.phase += dt * Math.max(soi.allure, 0.9) * 5.2;
    soi.holder.position.set(x, 0, z);
    soi.holder.rotation.y = camera.rotation.y + Math.PI; // le personnage regarde là où regarde la caméra
    soi.root.position.y = soi.mode === "walk" ? Math.abs(Math.sin(soi.phase)) * 0.028 : 0;
    applyPose(soi, targetPose(soi, t, 0, -camera.rotation.x * 0.8), dt);
    soi.holder.updateMatrixWorld(true);
    soi.meshes.forEach((m, j) => {
      const { im } = soi.model.batches[j];
      im.setMatrixAt(soi.model.k, m.matrixWorld);
      im.setColorAt(soi.model.k, soi.colors[j]);
    });
    blobs.setMatrixAt(k, blobMatrix.makeTranslation(x, 0.012, z));
  }

  /* Création d'un visiteur ------------------------------------------------- */
  function spawn(comment, { enter = false } = {}) {
    const a = art.get(comment.work);
    if (!a) return null;
    const { rand, holder, root, parts, meshes, colors, model } = body(comment.seed || 1, comment.model);
    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.name = `NPC_${comment.id}`;
    holder.add(proxy);

    const room = rooms.get(a.room);
    const npc = {
      comment, art: a, rand, holder, root, parts, proxy, meshes, colors, model, shown: false,
      x: 0, z: 0, yaw: 0, target: new THREE.Vector3(),
      mode: "walk", timer: 0, phase: rand() * 6, speed: 0.62 + rand() * 0.22,
      thinker: rand() < 0.45, talkTime: 0, speaking: false, turnStep: 0,
      stuck: 0, lastDist: Infinity, yieldTimer: 0,
      collider: { x0: 0, z0: 0, x1: 0, z1: 0 },
    };
    npcs.push(npc);
    if (enter) {
      npc.x = room.spawn.pos[0];
      npc.z = room.spawn.pos[2];
      npc.yaw = room.spawn.yaw + Math.PI; // même direction que le visiteur à son arrivée
    } else {
      const p = pickSpot(npc);
      npc.x = p.x;
      npc.z = p.z;
    }
    npc.target.copy(pickSpot(npc));
    colliders.push(npc.collider);
    return npc;
  }

  /* Poses ------------------------------------------------------------------ */
  function targetPose(npc, t, lookYaw, lookPitch) {
    const P = {};
    for (const j of JOINTS) P[j] = [0, 0, 0];
    const breathe = Math.sin(t * 1.7 + npc.phase) * 0.015;
    if (npc.mode === "walk") {
      const s = Math.sin(npc.phase);
      const c = Math.cos(npc.phase);
      P.hipL[0] = -s * 0.45;
      P.hipR[0] = s * 0.45;
      P.kneeL[0] = 0.12 + Math.max(0, c) * 0.75;
      P.kneeR[0] = 0.12 + Math.max(0, -c) * 0.75;
      P.shoulderL[0] = s * 0.38;
      P.shoulderR[0] = -s * 0.38;
      P.elbowL[0] = -0.25 - Math.max(0, -s) * 0.25;
      P.elbowR[0] = -0.25 - Math.max(0, s) * 0.25;
      P.hips[1] = s * 0.07;
      P.head[1] = -s * 0.05;
    } else if (npc.mode === "talk") {
      // Salutation chaleureuse au début (0..0.95s), puis gestes de parole vivants et variés
      const tt = npc.talkTime ?? 0;
      const active = npc.speaking ? 1.0 : 0.32;
      const greet = tt < 0.95 ? Math.sin((tt / 0.95) * Math.PI) : 0;
      const talkBlend = Math.min(1, Math.max(0, (tt - 0.45) / 0.45));
      const g = tt * 3.5 + npc.phase;
      const phrase = 0.5 + 0.5 * Math.sin(tt * 1.2 + npc.phase);
      const turnAmp = Math.min(1, Math.abs(lookYaw) * 1.9);

      // Gestuelle conversationnelle (main droite expressive + main gauche en appui)
      const rShX = -0.58 - Math.sin(g) * 0.28 * active;
      const rShZ = -0.22 - 0.14 * phrase * active;
      const rElX = -1.25 + Math.sin(g * 1.25 + 0.8) * 0.40 * active;
      const rElY = Math.sin(g * 0.9) * 0.20 * active;

      const lShX = -0.34 - Math.sin(g * 0.82 + 2.0) * 0.24 * active;
      const lShZ = 0.16 + 0.14 * (1 - phrase) * active;
      const lElX = -0.98 + Math.sin(g * 1.08 + 1.3) * 0.36 * active;

      // Mélange entre geste de salut (bras droit levé qui salue) et conversation
      P.shoulderR[0] = rShX * talkBlend * (1 - greet * 0.7) - 1.55 * greet;
      P.shoulderR[2] = rShZ * talkBlend * (1 - greet) + (-0.48 + Math.sin(tt * 14) * 0.22) * greet;
      P.elbowR[0] = rElX * talkBlend * (1 - greet * 0.5) - 0.82 * greet;
      P.elbowR[1] = rElY * talkBlend * (1 - greet);

      P.shoulderL[0] = lShX * talkBlend;
      P.shoulderL[2] = lShZ * talkBlend;
      P.elbowL[0] = lElX * talkBlend;

      // Tête vivante : suit le visiteur, hochements au rythme de la parole et léger penchement curieux
      P.head[0] = lookPitch + Math.sin(tt * 5.2) * 0.08 * active + 0.14 * greet;
      P.head[1] = lookYaw * 0.65 + Math.sin(tt * 1.65 + npc.phase) * 0.08 * active;
      P.head[2] = Math.sin(tt * 1.25 + 0.5) * 0.07 * active + 0.08 * greet;

      // Buste engagé vers le visiteur + pas naturel pendant le demi-tour
      P.hips[0] = 0.045 * active;
      P.hips[1] = lookYaw * 0.28 + Math.sin(tt * 1.35) * 0.055 * active;
      P.hips[2] = Math.sin(tt * 0.95) * 0.03;
      const stepS = Math.sin(npc.turnStep ?? 0) * turnAmp;
      P.hipL[0] = -stepS * 0.28;
      P.hipR[0] = stepS * 0.28;
      P.kneeL[0] = 0.07 + Math.max(0, stepS) * 0.32;
      P.kneeR[0] = 0.04 + Math.max(0, -stepS) * 0.32;
    } else {
      // observation : regard vers l'œuvre, poids sur une jambe, parfois la main au menton
      P.head[0] = lookPitch + Math.sin(t * 0.4 + npc.phase) * 0.04;
      P.head[1] = lookYaw + Math.sin(t * 0.23 + npc.phase) * 0.12;
      P.hips[2] = 0.035;
      P.kneeR[0] = 0.12;
      P.hipR[0] = -0.05;
      if (npc.thinker) {
        P.shoulderR[0] = -0.62;
        P.shoulderR[2] = -0.05;
        P.elbowR[0] = -1.95;
        P.shoulderL[0] = -0.28;
        P.elbowL[0] = -1.35;
        P.shoulderL[2] = -0.1;
      } else {
        P.shoulderL[0] = 0.18;
        P.shoulderR[0] = 0.18;
        P.elbowL[0] = -0.3;
        P.elbowR[0] = -0.3;
      }
    }
    P.hips[0] += breathe;
    return P;
  }

  function applyPose(npc, P, dt) {
    const rate = npc.mode === "walk" ? 14 : npc.mode === "talk" ? 12 : 6;
    const k = 1 - Math.exp(-dt * rate);
    for (const j of JOINTS) {
      const part = npc.parts[j];
      if (!part) continue;
      part.rotation.x += (P[j][0] - part.rotation.x) * k;
      part.rotation.y += (P[j][1] - part.rotation.y) * k;
      part.rotation.z += (P[j][2] - part.rotation.z) * k;
    }
  }

  /* Comportement ----------------------------------------------------------- */
  function collide(npc) {
    for (const c of staticColliders) {
      const nx = Math.max(c.x0, Math.min(npc.x, c.x1));
      const nz = Math.max(c.z0, Math.min(npc.z, c.z1));
      const dx = npc.x - nx;
      const dz = npc.z - nz;
      const d = Math.hypot(dx, dz);
      if (d < RADIUS && d > 1e-6) {
        npc.x += (dx / d) * (RADIUS - d);
        npc.z += (dz / d) * (RADIUS - d);
      }
    }
    for (const o of npcs) {
      if (o === npc) continue;
      const dx = npc.x - o.x;
      const dz = npc.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.62 && d > 1e-6) {
        npc.x += (dx / d) * (0.62 - d) * 0.5;
        npc.z += (dz / d) * (0.62 - d) * 0.5;
      }
    }
  }

  function step(npc, dt, t, player) {
    const a = npc.art;
    const dxp = player.x - npc.x;
    const dzp = player.z - npc.z;
    const toPlayer = Math.hypot(dxp, dzp);
    let lookYaw = 0;
    let lookPitch = 0;

    if (npc.mode === "talk") {
      npc.talkTime += dt;
      const want = Math.atan2(dxp, dzp);
      const diff = angleTo(npc.yaw, want);
      npc.yaw += diff * (1 - Math.exp(-dt * 9.5));
      if (Math.abs(diff) > 0.14) npc.turnStep = (npc.turnStep ?? 0) + dt * 10;
      const rem = angleTo(npc.yaw, want);
      lookYaw = Math.max(-0.78, Math.min(0.78, rem));
      const headY = 1.56 * npc.root.scale.y;
      lookPitch = Math.max(-0.35, Math.min(0.35, -Math.atan2((player.y ?? 1.65) - headY, Math.max(0.6, toPlayer))));
    } else if (npc.mode === "walk") {
      // laisse passer le visiteur s'il est juste devant lui, mais jamais plus d'une seconde et demie d'affilée
      const ahead = (Math.sin(npc.yaw) * dxp + Math.cos(npc.yaw) * dzp) / Math.max(toPlayer, 1e-3);
      npc.patience = Math.max(-3, (npc.patience ?? 0) - dt);
      if (toPlayer < 0.9 && ahead > 0.5 && npc.patience > -1.5 && npc.yieldTimer <= 0) npc.yieldTimer = 0.6;
      if (npc.yieldTimer > 0 && npc.patience > -1.5) {
        npc.yieldTimer -= dt;
      } else {
        if (toPlayer > 1.6) npc.patience = 0;
        const dx = npc.target.x - npc.x;
        const dz = npc.target.z - npc.z;
        const dist = Math.hypot(dx, dz);
        const want = Math.atan2(dx, dz);
        npc.yaw += angleTo(npc.yaw, want) * (1 - Math.exp(-dt * 5));
        const facing = Math.cos(angleTo(npc.yaw, want));
        const v = npc.speed * Math.max(0.15, facing) * Math.min(1, dist / 0.6 + 0.3);
        npc.x += Math.sin(npc.yaw) * v * dt;
        npc.z += Math.cos(npc.yaw) * v * dt;
        npc.phase += dt * v * 5.2;
        collide(npc);
        // coincé derrière un meuble : on choisit un autre point de vue
        npc.stuck = dist > npc.lastDist - 0.002 ? npc.stuck + dt : 0;
        npc.lastDist = dist;
        if (dist < 0.18) {
          npc.mode = "observe";
          npc.timer = 4 + npc.rand() * 7;
        } else if (npc.stuck > 1.6) {
          npc.target.copy(pickSpot(npc));
          npc.stuck = 0;
          npc.lastDist = Infinity;
        }
      }
    } else {
      // observation : se tourne doucement vers l'œuvre
      const want = Math.atan2(a.center[0] - npc.x, a.center[2] - npc.z);
      npc.yaw += angleTo(npc.yaw, want) * (1 - Math.exp(-dt * 2.2));
      lookYaw = Math.max(-0.6, Math.min(0.6, angleTo(npc.yaw, want)));
      const dist = Math.hypot(a.center[0] - npc.x, a.center[2] - npc.z);
      lookPitch = -Math.atan2(a.center[1] - 1.6, Math.max(0.5, dist)) * 0.8;
      npc.timer -= dt;
      if (npc.timer <= 0) {
        npc.mode = "walk";
        npc.target.copy(pickSpot(npc));
        npc.lastDist = Infinity;
        npc.stuck = 0;
      }
    }

    npc.holder.position.set(npc.x, 0, npc.z);
    npc.holder.rotation.y = npc.yaw;
    npc.root.position.y = npc.mode === "walk" ? Math.abs(Math.sin(npc.phase)) * 0.028 : 0;
    const r = 0.26;
    Object.assign(npc.collider, { x0: npc.x - r, z0: npc.z - r, x1: npc.x + r, z1: npc.z + r });
    return { lookYaw, lookPitch };
  }

  let talking = null;
  const headWorld = new THREE.Vector3();

  return {
    group,
    npcs,
    /** Fait entrer les visiteurs des commentaires existants, déjà en place devant leur œuvre. */
    populate(list) {
      list.forEach((c) => spawn(c));
    },
    modelCount: models.length,
    /** Visiteurs connectés en direct : arrivée, déplacement (cible réseau), départ. */
    live: {
      add: (p) => addRemote(p),
      move(d) {
        const r = remotes.get(d.id);
        if (!r) return;
        r.tx = +d.x || 0;
        r.tz = +d.z || 0;
        r.ty = +d.y || 0;
        r.m = d.m ? 1 : 0;
        r.seen = performance.now();
      },
      remove: (id) => removeRemote(id),
      clear() { for (const id of [...remotes.keys()]) removeRemote(id); },
      get count() { return remotes.size; },
      /** Diagnostic : positions affichées et cibles reçues. */
      list: () => [...remotes.values()].map((r) => ({ id: r.id, name: r.name, x: +r.x.toFixed(2), z: +r.z.toFixed(2), tx: r.tx, tz: r.tz, mode: r.mode, shown: r.shown })),
    },
    /** File d'attente de `count` personnes devant l'entrée (groupe à ajouter à la scène). */
    queue: (count, max) => buildQueue(count, max),
    /**
     * Personnage autonome pour un aperçu (sélecteur du formulaire de commentaire) : même modèle,
     * même tenue que le visiteur qui entrera dans la salle. Matériaux propres, à libérer avec dispose().
     */
    figure(seed, modelIndex) {
      const { look, index } = dress(seed, modelIndex);
      const root = templates[index].clone(true);
      const mats = [];
      root.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.material.clone();
        m.color.set(tint(look, o.material.name));
        m.flatShading = true;
        o.material = m;
        o.visible = true;
        mats.push(m);
      });
      root.userData.dispose = () => mats.forEach((m) => m.dispose());
      return root;
    },
    /** Nouveau commentaire : son visiteur entre par la porte de la salle et rejoint l'œuvre. */
    add(comment) {
      return spawn(comment, { enter: true });
    },
    remove(id) {
      const i = npcs.findIndex((n) => n.comment.id === id);
      if (i < 0) return null;
      const [n] = npcs.splice(i, 1);
      group.remove(n.holder);
      const ci = colliders.indexOf(n.collider);
      if (ci >= 0) colliders.splice(ci, 1);
      return n;
    },
    byProxy: (mesh) => npcs.find((n) => n.proxy === mesh),
    talk(npc) {
      if (talking && talking !== npc) {
        talking.mode = "observe";
        talking.speaking = false;
      }
      talking = npc;
      npc.mode = "talk";
      npc.talkTime = 0;
      npc.speaking = true;
      npc.turnStep = 0;
    },
    setSpeaking(v) {
      if (talking) talking.speaking = Boolean(v);
    },
    endTalk() {
      if (!talking) return;
      talking.mode = "observe";
      talking.speaking = false;
      talking.timer = 2 + talking.rand() * 3;
      talking = null;
    },
    get talking() { return talking; },
    /** Position du sommet de la tête (monde), proportionnelle à la taille du personnage. */
    headOf(npc, out = headWorld) {
      const sy = npc.root.scale.y || 1;
      if (npc.parts.head) npc.parts.head.getWorldPosition(out);
      else out.set(npc.x, 1.3 * sy, npc.z);
      return out.add(new THREE.Vector3(0, 0.56 * sy, 0));
    },
    /** Repères 3D précis (sommet tête, visage/bouche, rayon horizontal) pour aligner la bulle sans masquer le visage. */
    anchorOf(npc) {
      const sy = npc.root.scale.y || 1;
      const sx = npc.root.scale.x || 1;
      const neck = npc.parts.head
        ? npc.parts.head.getWorldPosition(new THREE.Vector3())
        : new THREE.Vector3(npc.x, 1.3 * sy, npc.z);
      return {
        top: neck.clone().add(new THREE.Vector3(0, 0.54 * sy, 0)),
        face: neck.clone().add(new THREE.Vector3(0, 0.28 * sy, 0)),
        radius: 0.28 * sx,
      };
    },
    update(dt, t, camera, currentRoom) {
      const player = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
      let k = 0;
      for (const m of models) m.k = 0;
      for (const npc of npcs) {
        const { lookYaw, lookPitch } = step(npc, dt, t, player);
        const near = npc === talking || npc.art.room === currentRoom || Math.hypot(player.x - npc.x, player.z - npc.z) < 16;
        npc.shown = near && k < MAX_VISIBLE;
        if (!npc.shown) continue;
        applyPose(npc, targetPose(npc, t, lookYaw, lookPitch), dt);
        npc.holder.updateMatrixWorld(true);
        const mk = npc.model.k++;
        npc.meshes.forEach((m, j) => {
          npc.model.batches[j].im.setMatrixAt(mk, m.matrixWorld);
          npc.model.batches[j].im.setColorAt(mk, npc.colors[j]);
        });
        blobs.setMatrixAt(k, blobMatrix.makeTranslation(npc.x, 0.012, npc.z));
        k++;
      }
      // visiteurs en direct : position du réseau lissée, marche tant qu'ils avancent
      for (const r of remotes.values()) {
        stepRemote(r, dt);
        const mk = r.model.k;
        r.shown = k < MAX_VISIBLE && mk < MAX_VISIBLE && Math.hypot(player.x - r.x, player.z - r.z) < 40;
        r.holder.visible = r.shown;
        if (!r.shown) continue;
        r.model.k++;
        applyPose(r, targetPose(r, t, 0, 0), dt);
        r.holder.updateMatrixWorld(true);
        r.meshes.forEach((m, j) => {
          r.model.batches[j].im.setMatrixAt(mk, m.matrixWorld);
          r.model.batches[j].im.setColorAt(mk, r.colors[j]);
        });
        blobs.setMatrixAt(k, blobMatrix.makeTranslation(r.x, 0.012, r.z));
        k++;
      }
      if (soi && currentRoom === "wc") placerSoi(dt, t, camera, k);
      for (const m of models) {
        for (const b of m.batches) {
          b.im.count = m.k;
          b.im.instanceMatrix.needsUpdate = true;
          b.im.instanceColor.needsUpdate = true;
        }
      }
      blobs.count = k;
      blobs.instanceMatrix.needsUpdate = true;
    },
    roomOf: (npc) => roomAt(world.plan, npc.x, npc.z),
    /** Personnage choisi sur le billet : celui que renvoient les miroirs. */
    seVoir({ model, seed }) {
      if (soi) group.remove(soi.holder);
      const b = body(seed, model);
      soi = { ...b, x: 0, z: 0, allure: 0, mode: "observe", phase: b.rand() * 6, thinker: false };
    },
    /** Montre (ou range) le visiteur lui-même, le temps de dessiner un reflet. */
    refleter(oui) {
      if (!soi) return;
      for (const { im } of soi.model.batches) im.count = soi.model.k + (oui ? 1 : 0);
      blobs.count += oui ? 1 : -1;
    },
  };
}
