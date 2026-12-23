/**
 * Visiteurs vivants (PNJ) : chaque commentaire laissé sur une œuvre fait entrer un visiteur qui flâne devant elle. Il marche vers
 * un point de vue, s'arrête, observe à sa façon (la touriste cadre une photo, l'enfant montre du doigt, le critique pince les
 * doigts…), repart, sans jamais quitter le périmètre de l'œuvre. Abordé, il se tourne vers le visiteur, le salue, parle avec les
 * mains et répète son commentaire.
 *
 * Ce module décide de ce que chacun fait. L'interprète vient du commentaire (data/distribution.js), les personnages et leur
 * dessin de world/personnages.js, leurs gestes de world/jeu.js.
 */
import * as THREE from "three";
import { rng } from "../core/textures.js";
import { roomAt } from "./museum.js";
import { laiton, mobile } from "./matieres.js";
import { chargerPersonnages, creerTroupe } from "./personnages.js";
import { Acteur } from "./jeu.js";
import { interprete, MANECH, PUBLICS } from "../data/distribution.js";
import { LITE } from "../core/device.js";
import { L } from "../core/i18n.js";

const RADIUS = 0.3;
const MAX_VISIBLE = 96;
const RAYON = 1.15; // d'une personne bras écartés, pour savoir si elle est dans l'image
/** De près, textures et relief ; plus loin, la version foule. Au téléphone, seulement les plus proches. */
const PRES = LITE ? { distance: 5, nombre: 4 } : { distance: 10, nombre: 16 };
/** Chances de jouer la posture propre au rôle pendant un arrêt, et combien de temps elle dure. */
const SIGNATURE = {
  critique: [0.6, 3, 6], touriste: [0.75, 3, 5], retraite: [0.6, 4, 8], etudiante: [0.55, 4, 8],
  parent: [0.45, 1.7, 2.6], enfant: [0.8, 2.5, 5], createur: [0.5, 3, 7],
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

/** Largeur de l'ombre de contact, par rapport à un adulte. */
const ampleur = (personne) => Math.max(0.7, Math.min(1, personne.haut / 1.75));
const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export async function createVisitors({ scene, world, colliders, renderer }) {
  // si les personnages n'arrivent pas, le musée reste ouvert : les commentaires se lisent devant chaque œuvre
  const atelier = await chargerPersonnages().catch((err) => { console.warn("Les visiteurs ne peuvent pas entrer", err); return null; });
  const blobGeo = new THREE.CircleGeometry(0.52, 24).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
  const proxyGeo = new THREE.CapsuleGeometry(0.28, 1.1, 4, 8).translate(0, 0.85, 0);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const group = new THREE.Group();
  group.name = "visiteurs";
  scene.add(group);

  // une place par visiteur visible ; à part, le visiteur lui-même, qui n'existe que dans les miroirs
  const troupe = atelier && creerTroupe(atelier, group, { places: MAX_VISIBLE, renderer });
  troupe?.prechauffer();
  const seul = new THREE.Group();
  seul.visible = false;
  group.add(seul);
  const reflet = atelier && creerTroupe(atelier, seul, { places: 1, renderer });
  const ombreSoi = new THREE.Mesh(blobGeo, blobMat);
  ombreSoi.renderOrder = 1;
  seul.add(ombreSoi);
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, MAX_VISIBLE);
  blobs.count = 0;
  blobs.frustumCulled = false;
  blobs.renderOrder = 1;
  group.add(blobs);
  const blobMatrix = new THREE.Matrix4();
  const _v = new THREE.Vector3();
  const champ = new THREE.Frustum();
  const vueProjetee = new THREE.Matrix4();
  const boule = new THREE.Sphere(new THREE.Vector3(), RAYON);

  /** Donne corps à un visiteur : l'interprète, son jeu, sa taille (deux Henri ne font pas exactement la même). */
  function incarner(profil) {
    const personne = atelier.personnes[interprete(profil)];
    const rand = rng(Number(profil.seed) >>> 0 || 1);
    const acteur = new Acteur(atelier, personne, rand);
    const taille = personne.indice === MANECH ? 1 : 0.97 + rand() * 0.06;
    const holder = new THREE.Group();
    holder.scale.setScalar(taille);
    group.add(holder);
    acteur.jouer(0, rand() * 60, { mode: "observe" });
    const v = { personne, acteur, rand, taille, holder, x: 0, z: 0, yaw: 0, shown: false, pres: false, d: Infinity, absent: 0, jeu: { mode: "observe", vitesse: 0, tourne: 0, lacet: 0, tangage: 0, temps: 0, parle: false, signature: false } };
    v.visage = visage(v, _v).y; // hauteur du regard, pour lever ou baisser les yeux vers lui
    return v;
  }
  /** Milieu du visage, dans la pose du moment (monde). */
  function visage(v, out) {
    const o = v.personne.articulations.oeilG;
    return v.acteur.point("tete", 0, o[1] - (v.personne.haut - o[1]) * 0.3, o[2], out).applyMatrix4(v.holder.matrixWorld);
  }
  const placer = (v) => {
    v.holder.position.set(v.x, 0, v.z);
    v.holder.rotation.y = v.yaw;
    v.holder.updateMatrixWorld(true);
  };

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
   * File d'attente devant le musée, vue pendant l'arrivée : une personne par visiteur du site.
   * Couloirs en serpentin entre potelets dorés et cordons bordeaux, à droite des portes puis à gauche,
   * toujours à l'écart de l'axe central où passe la caméra. Les poses sont calculées une fois, un balancement les anime dans
   * la carte graphique : le coût par image est celui de quelques appels de dessin.
   */
  let file = null;
  function buildQueue(count, max = 500) {
    // couloirs strictement dans la zone dallée libre du parvis (entre l'axe central et les statues/jardinières)
    const SP = 0.85, LS = 1.45, XA = 2.7, XB = 8.2, Z0 = 13.0, ZMAX = 20.5;
    const perLane = Math.floor((XB - XA) / SP) + 1;
    const lanesPerSide = Math.floor((ZMAX - Z0) / LS) + 1;
    const capacity = perLane * lanesPerSide * 2;
    // ~4 800 triangles par personne : une fois le parvis plein, la file ne s'allonge plus à l'écran
    const n = atelier ? Math.max(0, Math.min(count, capacity, max)) : 0;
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
        rand: r,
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

    if (n) {
      // léger halo chaud (réverbères du parvis) : la file reste lisible la nuit, imperceptible le jour
      const attente = creerTroupe(atelier, q, { places: n, halo: 0.35, souffle: true });
      attente.commencer();
      let avant = [-1, -1];
      for (const p of people) {
        // tirage sans voisins jumeaux : ni la même personne, ni deux fois le même rôle de suite
        let i;
        do i = Math.floor(p.rand() * PUBLICS); while (avant.includes(i) || Math.floor(i / 3) === Math.floor(avant[0] / 3));
        avant = [i, avant[0]];
        const personne = atelier.personnes[i];
        const acteur = new Acteur(atelier, personne, p.rand);
        acteur.jouer(0, p.rand() * 60, { mode: "observe", signature: p.rand() < 0.4, lacet: (p.rand() - 0.5) * 0.9 });
        const h = 0.97 + p.rand() * 0.06;
        p.ombre = h * ampleur(personne);
        attente.poser(personne, pm.compose(pos.set(p.x, 0, p.z), quat.setFromAxisAngle(up, p.yaw), scl.set(h, h, h)), acteur.os);
      }
      attente.finir();
      q.userData.vivre = attente.vivre;
    }
    const shadows = new THREE.InstancedMesh(blobGeo, blobMat, Math.max(1, n));
    shadows.count = n;
    people.forEach((p, j) => shadows.setMatrixAt(j, m4.makeScale(p.ombre, 1, p.ombre).setPosition(p.x, 0.012, p.z)));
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
    file = q;
    return q;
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
    sprite.renderOrder = 2;
    return sprite;
  }
  function addRemote(p) {
    removeRemote(p.id);
    if (!atelier) return null;
    const label = labelSprite(String(p.name || "Visiteur"), Boolean(p.o));
    const r = {
      ...incarner(p), id: p.id, name: p.name, label, remote: true,
      x: +p.x || 0, z: +p.z || 0, yaw: +p.y || 0, tx: +p.x || 0, tz: +p.z || 0, ty: +p.y || 0, m: p.m ? 1 : 0,
      mode: "observe", allure: 0, seen: performance.now(),
    };
    label.position.y = r.personne.haut + 0.2;
    r.holder.add(label);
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
  /** Marche d'après le chemin réellement parcouru (réseau ou caméra) : en avant, à reculons, ou sur place quand on se tourne. */
  function suivre(v, x, z, yaw, dt, enMarche) {
    const sur = 1 / Math.max(dt, 1e-3);
    const vx = (x - v.x) * sur, vz = (z - v.z) * sur, vitesse = Math.hypot(vx, vz);
    const sens = vx * Math.sin(yaw) + vz * Math.cos(yaw) < -0.1 * vitesse ? -1 : 1;
    v.allure += ((vitesse < 8 ? vitesse * sens : 0) - v.allure) * (1 - Math.exp(-dt * 10));
    v.mode = Math.abs(v.allure) > 0.25 || (enMarche && vitesse > 0.02) ? "walk" : "observe";
    Object.assign(v.jeu, { mode: v.mode, vitesse: v.allure, tourne: angleTo(v.yaw, yaw) * sur, lacet: 0, tangage: 0 });
    v.x = x;
    v.z = z;
    v.yaw = yaw;
  }
  function stepRemote(r, dt) {
    const k = 1 - Math.exp(-dt * 9);
    // un saut de plus de 6 m (téléportation par la carte) n'est pas interpolé
    if (Math.hypot(r.tx - r.x, r.tz - r.z) > 6) { r.x = r.tx; r.z = r.tz; }
    suivre(r, r.x + (r.tx - r.x) * k, r.z + (r.tz - r.z) * k, r.yaw + angleTo(r.yaw, r.ty) * k, dt, r.m);
  }

  /* Le visiteur lui-même : jamais à l'écran, seulement dans les miroirs ----- */
  let soi = null;
  /** Range sa silhouette dans son propre groupe : `refleter` la montre le temps d'un reflet. */
  function placerSoi(dt, t, camera) {
    suivre(soi, camera.position.x, camera.position.z, camera.rotation.y + Math.PI, dt, false); // il regarde là où regarde la caméra
    soi.jeu.tangage = -camera.rotation.x * 0.8;
    soi.acteur.jouer(dt, t, soi.jeu);
    placer(soi);
    reflet.commencer();
    reflet.poser(soi.personne, soi.holder.matrixWorld, soi.acteur.os, true, 0);
    reflet.finir();
    const s = soi.taille * ampleur(soi.personne);
    ombreSoi.scale.set(s, 1, s);
    ombreSoi.position.set(soi.x, 0.012, soi.z);
  }

  /* Création d'un visiteur ------------------------------------------------- */
  function spawn(comment, { enter = false } = {}) {
    const a = art.get(comment.work);
    if (!a || !atelier) return null;
    const v = incarner(comment);
    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.name = `NPC_${comment.id}`;
    proxy.scale.y = v.personne.haut / 1.7;
    v.holder.add(proxy);

    const room = rooms.get(a.room);
    const npc = Object.assign(v, {
      comment, art: a, proxy, target: new THREE.Vector3(),
      mode: "walk", timer: 0, speed: (0.6 + v.rand() * 0.14) * v.personne.silhouette.allure.vitesse,
      signature: false, geste: 0, talkTime: 0, speaking: false,
      stuck: 0, lastDist: Infinity, yieldTimer: 0,
      collider: { x0: 0, z0: 0, x1: 0, z1: 0 },
    });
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
    const avant = npc.yaw, j = npc.jeu;
    j.vitesse = j.lacet = j.tangage = 0;
    j.signature = false;

    if (npc.mode === "talk") {
      npc.talkTime += dt;
      const want = Math.atan2(dxp, dzp);
      const tour = angleTo(npc.yaw, want) * (1 - Math.exp(-dt * 7));
      npc.yaw += Math.max(-dt * 4.4, Math.min(dt * 4.4, tour)); // il se retourne en quelques pas, pas d'un bloc
      j.lacet = Math.max(-1, Math.min(1, angleTo(npc.yaw, want)));
      j.tangage = -Math.atan2((player.y ?? 1.65) - npc.visage, Math.max(0.6, toPlayer));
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
        j.vitesse = v;
        collide(npc);
        // coincé derrière un meuble : on choisit un autre point de vue
        npc.stuck = dist > npc.lastDist - 0.002 ? npc.stuck + dt : 0;
        npc.lastDist = dist;
        if (dist < 0.18) {
          npc.mode = "observe";
          npc.timer = 5 + npc.rand() * 8;
          npc.signature = false;
          npc.geste = 0.7 + npc.rand() * 1.2;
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
      j.lacet = Math.max(-0.7, Math.min(0.7, angleTo(npc.yaw, want)));
      const dist = Math.hypot(a.center[0] - npc.x, a.center[2] - npc.z);
      j.tangage = -Math.atan2(a.center[1] - npc.visage, Math.max(0.5, dist)) * 0.8;
      // de temps en temps, la posture qui lui ressemble : cadrer une photo, montrer du doigt, boire une gorgée…
      npc.geste -= dt;
      if (npc.geste <= 0) {
        const [chance, min, max] = SIGNATURE[npc.personne.corps];
        npc.signature = !npc.signature && npc.rand() < chance;
        npc.geste = npc.signature ? min + npc.rand() * (max - min) : 1.6 + npc.rand() * 3;
      }
      j.signature = npc.signature;
      npc.timer -= dt;
      if (npc.timer <= 0) {
        npc.mode = "walk";
        npc.target.copy(pickSpot(npc));
        npc.lastDist = Infinity;
        npc.stuck = 0;
      }
    }

    j.mode = npc.mode;
    j.parle = npc.speaking;
    j.temps = npc.talkTime;
    j.tourne = angleTo(avant, npc.yaw) / Math.max(dt, 1e-3);
    const r = 0.26;
    Object.assign(npc.collider, { x0: npc.x - r, z0: npc.z - r, x1: npc.x + r, z1: npc.z + r });
  }

  let talking = null;
  const visibles = [];
  let prochain = 0;

  return {
    group,
    npcs,
    /** Fait entrer les visiteurs des commentaires existants, déjà en place devant leur œuvre. */
    populate(list) {
      list.forEach((c) => spawn(c));
    },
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
     * Personnage autonome, pour l'aperçu du billet : le même que dans les salles, avec les mêmes gestes, éclairé par l'aperçu.
     * `jouer(dt, t, jeu)` l'anime ; `pret` dit si sa version détaillée est arrivée ; à libérer avec dispose().
     */
    figure: atelier && ((indice) => {
      const personne = atelier.personnes[indice];
      const morceaux = [atelier.kit(personne.corps, 0), atelier.kit(personne.id, 0)];
      const root = new THREE.Group();
      const seule = creerTroupe(atelier, root, { places: 1, sondes: false });
      const acteur = new Acteur(atelier, personne, rng(indice + 11));
      const place = new THREE.Matrix4();
      return {
        root, personne,
        get pret() { return morceaux.every((k) => k.pret); },
        promesse: Promise.all(morceaux.map((k) => k.promesse)),
        jouer(dt, t, jeu = { mode: "observe" }) {
          acteur.jouer(dt, t, jeu);
          seule.commencer();
          seule.poser(personne, place, acteur.os, true, 0);
          seule.finir();
        },
        dispose: () => seule.dispose(),
      };
    }),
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
    /** Repères 3D précis (sommet de la tête, visage, demi-largeur) pour aligner la bulle sans masquer le visage. */
    anchorOf(npc) {
      placer(npc);
      const face = visage(npc, new THREE.Vector3());
      const o = npc.personne.articulations.oeilG;
      const top = npc.acteur.point("tete", 0, npc.personne.haut, o[2] * 0.4, new THREE.Vector3()).applyMatrix4(npc.holder.matrixWorld);
      return { top, face, radius: npc.personne.large * npc.taille };
    },
    update(dt, t, camera, currentRoom) {
      if (!atelier) return;
      file?.userData.vivre?.(t);
      const player = camera.position;
      const glace = currentRoom === "wc"; // le miroir montre aussi ceux qui sont hors de l'image
      champ.setFromProjectionMatrix(vueProjetee.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      visibles.length = 0;
      const voir = (v, loin) => {
        v.d = Math.hypot(player.x - v.x, player.z - v.z);
        boule.center.set(v.x, 0.95, v.z);
        v.shown = (v.d < loin || v.art?.room === currentRoom) && (v === talking || glace || champ.intersectsSphere(boule));
        if (v.shown) visibles.push(v);
        else v.absent += dt;
      };
      for (const npc of npcs) {
        step(npc, dt, t, player);
        voir(npc, npc === talking ? Infinity : 16);
      }
      // visiteurs en direct : position du réseau lissée, marche tant qu'ils avancent
      for (const r of remotes.values()) {
        stepRemote(r, dt);
        voir(r, 40);
      }
      visibles.sort((a, b) => a.d - b.d);
      troupe.commencer();
      visibles.forEach((v, i) => {
        if (i >= MAX_VISIBLE) { v.shown = false; return; }
        v.pres = v === talking || (i < PRES.nombre && v.d < PRES.distance + (v.pres ? 1.5 : 0));
        if (v.absent > 0.6) v.acteur.reprendre();
        v.absent = 0;
        v.acteur.jouer(dt, t, v.jeu);
        placer(v);
        troupe.poser(v.personne, v.holder.matrixWorld, v.acteur.os, v.pres, i);
        const s = v.taille * ampleur(v.personne);
        blobs.setMatrixAt(i, blobMatrix.makeScale(s, 1, s).setPosition(v.x, 0.012, v.z));
      });
      troupe.finir();
      blobs.count = Math.min(visibles.length, MAX_VISIBLE);
      blobs.instanceMatrix.needsUpdate = true;
      for (const r of remotes.values()) r.holder.visible = r.shown;
      if (soi && glace) placerSoi(dt, t, camera);
      else if (soi) reflet.preparer(soi.personne); // en chemin : devant la glace, il est déjà là

      // les plus proches de la salle arrivent en détail avant qu'on ne soit devant eux
      if ((prochain -= dt) < 0) {
        prochain = 0.4;
        const ici = [...npcs, ...remotes.values()].filter((v) => v.d < PRES.distance * 2).sort((a, b) => a.d - b.d).slice(0, PRES.nombre);
        ici.forEach((v, i) => troupe.annoncer(v.personne, 10 + i));
      }
    },
    roomOf: (npc) => roomAt(world.plan, npc.x, npc.z),
    /** Personnage choisi sur le billet, qui vient d'être rendu : celui que renvoient les miroirs. */
    seVoir(profil) {
      if (!atelier) return;
      atelier.billetRendu = true;
      if (soi) group.remove(soi.holder);
      soi = { ...incarner(profil), allure: 0, mode: "observe" };
    },
    /** Montre (ou range) le visiteur lui-même, le temps de dessiner un reflet. */
    refleter(oui) {
      seul.visible = Boolean(soi) && oui;
    },
  };
}
