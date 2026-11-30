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
const RADIUS = 0.3;
const MAX_VISIBLE = 64;
const JOINTS = ["hips", "head", "shoulderL", "shoulderR", "elbowL", "elbowR", "hipL", "hipR", "kneeL", "kneeR"];

function blobTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(30,21,18,.55)");
  g.addColorStop(1, "rgba(30,21,18,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export async function createVisitors({ scene, world, colliders }) {
  // quatre personnages low poly (blender/build_visitor.py) : randonneur, étudiante, monsieur au béret, doudoune
  const loader = new GLTFLoader();
  const templates = await Promise.all([1, 2, 3, 4].map((n) => loader.loadAsync(`assets/models/visiteur-${n}.glb`).then((g) => g.scene)));
  for (const t of templates) {
    t.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
      }
    });
  }
  const blobGeo = new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2);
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
      const im = new THREE.InstancedMesh(p.geometry, mat, MAX_VISIBLE);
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
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, MAX_VISIBLE);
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
  function dress(seed, chosen) {
    const rand = rng(seed >>> 0 || 1);
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const look = Object.fromEntries(Object.entries(LOOKS).map(([k, list]) => [k, pick(list)]));
    if (look.V_Scarf === look.V_Coat) look.V_Scarf = LOOKS.V_Scarf[0];
    const drawn = Math.floor(rand() * models.length);
    const index = Number.isInteger(chosen) && chosen >= 0 && chosen < models.length ? chosen : drawn;
    return { rand, look, index };
  }

  /* Création d'un visiteur ------------------------------------------------- */
  function spawn(comment, { enter = false } = {}) {
    const a = art.get(comment.work);
    if (!a) return null;
    const { rand, look, index } = dress(comment.seed || 1, comment.model);
    // le personnage choisi dans le formulaire (ou tiré au sort pour les anciens commentaires) ;
    // le clone ne sert que de squelette
    const model = models[index];
    const root = model.template.clone(true);
    const parts = {};
    const meshes = [];
    root.traverse((o) => {
      if (JOINTS.includes(o.name)) parts[o.name] = o;
      if (o.isMesh) {
        meshes.push(o);
        o.visible = false;
      }
    });
    const colors = meshes.map((m) => new THREE.Color(look[m.material.name] ?? "#ffffff"));
    // légère variation de taille et de carrure (±6 %, ±4 %)
    const height = 0.94 + rand() * 0.12;
    const girth = 0.96 + rand() * 0.08;
    root.scale.set(height * girth, height, height * girth);
    const holder = new THREE.Group();
    holder.add(root);
    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.name = `NPC_${comment.id}`;
    holder.add(proxy);
    group.add(holder);

    const room = rooms.get(a.room);
    const npc = {
      comment, art: a, rand, holder, root, parts, proxy, meshes, colors, model, shown: false,
      x: 0, z: 0, yaw: 0, target: new THREE.Vector3(),
      mode: "walk", timer: 0, phase: rand() * 6, speed: 0.62 + rand() * 0.22,
      thinker: rand() < 0.45, talkTime: 0, stuck: 0, lastDist: Infinity, yieldTimer: 0,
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
      const g = t * 3.2;
      P.shoulderR[0] = -0.45 + Math.sin(g) * 0.22;
      P.shoulderR[2] = -0.22;
      P.elbowR[0] = -1.15 + Math.sin(g * 1.3 + 1) * 0.32;
      P.shoulderL[0] = -0.15 + Math.sin(g * 0.7 + 2) * 0.14;
      P.shoulderL[2] = 0.12;
      P.elbowL[0] = -0.6 + Math.max(0, Math.sin(g * 0.5)) * 0.5;
      P.head[0] = Math.sin(t * 4.6) * 0.07 + lookPitch;
      P.head[1] = lookYaw * 0.5 + Math.sin(t * 1.3) * 0.08;
      P.hips[1] = lookYaw * 0.3;
      P.kneeL[0] = 0.06;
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
    const k = 1 - Math.exp(-dt * (npc.mode === "walk" ? 14 : 6));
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
      npc.yaw += angleTo(npc.yaw, want) * (1 - Math.exp(-dt * 6));
      lookYaw = Math.max(-0.5, Math.min(0.5, angleTo(npc.yaw, want)));
      lookPitch = -0.05;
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
        m.color.set(look[o.material.name] ?? "#ffffff");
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
      if (talking && talking !== npc) talking.mode = "observe";
      talking = npc;
      npc.mode = "talk";
      npc.talkTime = 0;
    },
    endTalk() {
      if (!talking) return;
      talking.mode = "observe";
      talking.timer = 2 + talking.rand() * 3;
      talking = null;
    },
    get talking() { return talking; },
    /** Position de la tête à l'écran, pour la bulle de dialogue. */
    headOf(npc, out = headWorld) {
      return npc.parts.head.getWorldPosition(out).add(new THREE.Vector3(0, 0.66, 0));
    },
    update(dt, t, camera, currentRoom) {
      const player = { x: camera.position.x, z: camera.position.z };
      let k = 0;
      for (const m of models) m.k = 0;
      for (const npc of npcs) {
        const { lookYaw, lookPitch } = step(npc, dt, t, player);
        const near = npc.art.room === currentRoom || Math.hypot(player.x - npc.x, player.z - npc.z) < 16;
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
  };
}
