/**
 * Chargement du bâtiment (blender/v2, exporté salle par salle) et branchement des matières.
 * La géométrie est compressée (EXT_meshopt_compression), la lumière indirecte est cuite :
 * voir matieres.js pour la façon dont le site la mélange selon l'heure.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { insister } from "../core/reseau.js";
import { MeshoptDecoder } from "../../vendor/meshoptimizer/meshopt_decoder_reference.js";
import { SALLES, chargerAtlas, eclairer, etalonner, matiereSalle, poserSondes, texturesPretes } from "./matieres.js";

const MODEL = "assets/models/v2/musee.glb";
const LUMIERE = "assets/models/v2/lumiere.bin";
const PLAN = "assets/models/musee-v2.json";

/** Prefixes des surfaces habillées ou cliquables (objets séparés dans le GLB). */
export const DYN_PREFIXES = ["CANVAS_", "CARTEL_", "PANEL_", "SIGN_", "PLAQUE_", "MAP_", "FLOOR_", "SOCIAL_", "DESK_", "GUESTBOOK_", "VITRINE_", "TOTEM_", "GUIDES_", "SALON_", "TICKET_", "MIRROR_", "FACADE_", "CARNET_", "CHEVALET_", "AFFICHE_", "NOTICE_"];
/** Petites toiles du décor : leur image est livrée avec le site. */
const DECOR = /^(Rouge|Boutique)_Painting_/;

MeshoptDecoder.supported = true;
MeshoptDecoder.ready ??= Promise.resolve();

/** Télécharge avec progression, même quand le serveur n'annonce pas la taille. */
async function telecharger(url, prevu, onProgress) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} introuvable (${r.status})`);
  const total = Number(r.headers.get("content-length")) || prevu;
  if (!r.body?.getReader) return r.arrayBuffer();
  const lecteur = r.body.getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    parts.push(value);
    n += value.length;
    onProgress?.(Math.min(1, n / total));
  }
  return new Blob(parts).arrayBuffer();
}

const lireJson = (url) => insister(async () => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} introuvable (${r.status})`);
  return r.json();
});

export const loadPlan = () => lireJson(PLAN);

export async function loadMuseum(plan, onProgress) {
  etalonner(plan);
  chargerAtlas(plan);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const [octets, lum] = await Promise.all([
    insister(() => telecharger(MODEL, 12e6, (k) => onProgress?.(k * 0.7))),
    insister(() => telecharger(LUMIERE, 1.5e6)).then((b) => new Uint8Array(b)),
  ]);
  poserSondes(plan, lum);
  const gltf = await loader.parseAsync(octets, "");
  onProgress?.(0.78);

  const root = new THREE.Group();
  root.name = "MUSEE";
  const groupes = {};
  for (const id of SALLES) {
    groupes[id] = new THREE.Group();
    groupes[id].name = `SALLE_${id}`;
    root.add(groupes[id]);
  }
  const portes = new THREE.Group();
  portes.name = "PORTES";
  groupes.hall.add(portes);

  const dyn = new Map();
  const mats = new Map();
  const matiere = (nom, salle, mode) => {
    const cle = `${nom}|${salle}|${mode}`;
    if (!mats.has(cle)) mats.set(cle, matiereSalle(nom, salle, plan, mode));
    return mats.get(cle);
  };
  const doors = {};
  const decor = [];

  gltf.scene.updateMatrixWorld(true);
  for (const o of [...gltf.scene.children]) {
    if (!o.isMesh) continue;
    const [sujet, nom] = o.name.split("__");
    if (DYN_PREFIXES.some((p) => o.name.startsWith(p)) || DECOR.test(o.name)) {
      const salle = salleDuPlan(plan, o);
      o.userData.salle = salle;
      o.receiveShadow = true;
      groupes[salle].add(o);
      if (DECOR.test(o.name)) decor.push(o);
      else {
        dyn.set(o.name, o);
        if (o.name.startsWith("VITRINE_")) {
          o.material = eclairer(new THREE.MeshStandardMaterial({ color: "#EBF4FA", roughness: 0.05, transparent: true, opacity: 0.1, depthWrite: false, envMapIntensity: 1.5 }), { mode: "sonde", salle });
        }
      }
      continue;
    }
    if (sujet === "DOOR_L" || sujet === "DOOR_R") {
      const d = (doors[sujet] ??= portes.children.find((c) => c.name === sujet) ?? new THREE.Group());
      if (!d.parent) {
        d.name = sujet;
        d.position.copy(o.position);
        portes.add(d);
      }
      o.position.set(0, 0, 0);
      o.material = matiere(nom, "hall", "sonde");
      d.add(o);
      continue;
    }
    if (sujet.startsWith("TPL_")) {
      const liste = plan.instances[sujet] ?? [];
      const im = new THREE.InstancedMesh(o.geometry, matiere(nom, "ext", "sommet"), liste.length);
      const m = new THREE.Matrix4();
      const ton = new THREE.Color();
      liste.forEach((a, i) => {
        im.setMatrixAt(i, m.fromArray(a));
        // deux arbres de la même essence n'ont jamais tout à fait le même vert
        if (nom === "M_Feuillage") im.setColorAt(i, ton.setRGB(1 + 0.16 * Math.sin(i * 2.4 + 1), 1 + 0.12 * Math.sin(i * 1.7), 1 + 0.14 * Math.sin(i * 3.1 + 2)));
      });
      im.name = o.name;
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      groupes.ext.add(im);
      continue;
    }
    const salle = sujet.slice(2); // R_<salle>
    o.material = matiere(nom, salle, "mixte");
    const clair = nom === "M_Verre" || nom === "M_Luminaire";
    o.castShadow = !clair;
    o.receiveShadow = !clair;
    if (nom === "M_Verre") o.renderOrder = 4;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
    groupes[salle].add(o);
  }
  habillerDecor(decor);

  const [statues, galerie, title] = await Promise.all([
    loadStatues(plan, lum, groupes),
    lireJson("assets/galerie/galerie.json").catch(() => []),
    loadTitle(),
    texturesPretes(),
  ]);
  if (title) root.add(title.group);
  onProgress?.(1);
  root.updateMatrixWorld(true);

  const colliders = plan.colliders.map(([x0, z0, x1, z1]) => ({ x0, z0, x1, z1 }));
  return { root, plan, dyn, colliders, groupes, doors: [doors.DOOR_L, doors.DOOR_R].filter(Boolean), galerie, title, statues, occlusion: murs(plan) };
}

/** Salle contenant le point (x, z), ou null dans l'épaisseur d'un passage. */
export function roomAt(plan, x, z) {
  for (const r of plan.rooms) {
    if (x >= r.min[0] && x <= r.max[0] && z >= r.min[1] && z <= r.max[1]) return r.id;
  }
  return null;
}

/** Salle d'une surface peinte : on avance un peu dans la direction où elle regarde. */
function salleDuPlan(plan, o) {
  const p = o.geometry.attributes.position, n = o.geometry.attributes.normal;
  let x = 0, z = 0;
  for (let i = 0; i < p.count; i++) { x += p.getX(i) / p.count; z += p.getZ(i) / p.count; }
  return roomAt(plan, x + n.getX(0) * 0.12 + o.position.x, z + n.getZ(0) * 0.12 + o.position.z) ?? (z > 8 ? "ext" : "hall");
}

/** Murs simplifiés (invisibles) : ils arrêtent le rayon qui désigne les œuvres, à coût constant. */
function murs(plan) {
  const pos = [];
  const quad = (ax, az, bx, bz, y0, y1) => pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
  for (const r of plan.rooms) {
    const [x0, z0] = r.min, [x1, z1] = r.max;
    for (const [axe, fixe, a, b] of [["x", z0, x0, x1], ["x", z1, x0, x1], ["z", x0, z0, z1], ["z", x1, z0, z1]]) {
      const trous = plan.passages
        .filter((p) => (axe === "x" ? fixe >= p.min[1] - 0.05 && fixe <= p.max[1] + 0.05 && p.max[0] > a && p.min[0] < b : fixe >= p.min[0] - 0.05 && fixe <= p.max[0] + 0.05 && p.max[1] > a && p.min[1] < b))
        .map((p) => (axe === "x" ? [p.min[0], p.max[0], p.hauteur] : [p.min[1], p.max[1], p.hauteur]))
        .sort((m, n) => m[0] - n[0]);
      const mur = (u, v, y0, y1) => (axe === "x" ? quad(u, fixe, v, fixe, y0, y1) : quad(fixe, u, fixe, v, y0, y1));
      let c = a;
      for (const [u, v, h] of trous) { mur(c, u, 0, r.height); mur(u, v, h, r.height); c = v; }
      mur(c, b, 0, r.height);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.name = "OCCLUSION";
  m.visible = false;
  m.updateMatrixWorld(true);
  return m;
}

/* Petites toiles du décor --------------------------------------------------- */
function habillerDecor(liste) {
  const charge = new THREE.TextureLoader();
  for (const o of liste) {
    const t = charge.load(`assets/textures/v2/decor/${o.name.replace(/_canvas$/i, "")}.webp`, undefined, undefined, () => { o.material.color.set("#8A6A4A"); });
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = 4;
    o.material = eclairer(new THREE.MeshStandardMaterial({ map: t, roughness: 0.62 }), { mode: "carte", salle: o.userData.salle });
  }
}

/**
 * Statues scannées (Poly Haven, CC0), un GLB par modèle avec ses cartes PBR
 * (couleur, normales, rugosité). Chaque emplacement du plan donne le centre bas,
 * l'orientation et la hauteur voulue ; le modèle est chargé une fois, chaque exemplaire
 * reçoit sa propre lumière cuite, sommet par sommet.
 */
const STATUE_VERSIONS = { marble_bust_01: "manech-v2" };

async function loadStatues(plan, lum, groupes) {
  const slots = plan.statues ?? [];
  const loader = new GLTFLoader();
  const models = new Map();
  await Promise.all([...new Set(slots.map((s) => s.model))].map(async (name) => {
    try {
      const qs = STATUE_VERSIONS[name] ? `?v=${STATUE_VERSIONS[name]}` : "";
      const g = await insister(() => loader.loadAsync(`assets/models/statues/${name}.glb${qs}`));
      const box = new THREE.Box3().setFromObject(g.scene);
      models.set(name, { scene: g.scene, height: box.max.y - box.min.y, minY: box.min.y });
    } catch (err) {
      console.warn(`Statue ${name} indisponible`, err);
    }
  }));
  const liste = [];
  slots.forEach((s, slot) => {
    const m = models.get(s.model);
    if (!m) return;
    const salle = roomAt(plan, s.pos[0], s.pos[2]) ?? "ext";
    const o = m.scene.clone(true);
    const k = s.height / m.height;
    o.scale.setScalar(k);
    o.rotation.y = s.yaw;
    o.position.set(s.pos[0], s.pos[1] - m.minY * k, s.pos[2]);
    o.updateMatrixWorld(true);
    let part = 0;
    o.traverse((c) => {
      c.matrixAutoUpdate = false;
      if (!c.isMesh) return;
      const l = plan.lumiere.statues.find((x) => x.slot === slot && x.part === part);
      part++;
      c.castShadow = c.receiveShadow = true;
      const mat = c.material.clone();
      mat.envMapIntensity = 1.1;
      const n = c.geometry.attributes.position.count;
      if (l && l.n === n) {
        // même forme pour tous les exemplaires, lumière propre à chacun
        const g = new THREE.BufferGeometry();
        g.index = c.geometry.index;
        for (const [a, v] of Object.entries(c.geometry.attributes)) g.setAttribute(a, v);
        for (const [a, d] of [["_jour", l.jour], ["_lampe", l.lampes]]) {
          const rgba = new Uint8Array(n * 4);
          for (let i = 0; i < n; i++) { rgba[i * 4] = lum[d + i * 3]; rgba[i * 4 + 1] = lum[d + i * 3 + 1]; rgba[i * 4 + 2] = lum[d + i * 3 + 2]; rgba[i * 4 + 3] = 255; }
          g.setAttribute(a, new THREE.BufferAttribute(rgba, 4, true));
        }
        g.boundingSphere = c.geometry.boundingSphere;
        c.geometry = g;
        c.material = eclairer(mat, { mode: "sommet", salle });
      } else {
        c.material = eclairer(mat, { mode: "sonde", salle });
      }
    });
    groupes[salle].add(o);
    liste.push(o);
  });
  return liste;
}

/**
 * « MANECH / BLOSSIER » en lettres d'or extrudées (blender/build_extras.py), posé derrière la façade,
 * sur le toit de la Grande Salle Rouge. Chaque lettre est un nœud animé par la cinématique d'arrivée.
 */
async function loadTitle() {
  try {
    const g = await insister(() => new GLTFLoader().loadAsync("assets/models/titre.glb"));
    // or lumineux : le titre se lit contre le ciel, de jour comme de nuit
    const mat = new THREE.MeshStandardMaterial({ color: "#C9A24B", metalness: 1, roughness: 0.32, envMapIntensity: 1.6, emissive: "#C9A24B", emissiveIntensity: 0.28 });
    eclairer(mat, { mode: "sonde", salle: "ext" });
    const group = new THREE.Group();
    group.name = "TITRE";
    group.position.set(0, 9.35, -14);
    const letters = [];
    for (const node of [...g.scene.children]) {
      const m = /^L(\d)_(\d+)_/.exec(node.name);
      if (!m) continue;
      node.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = true; } });
      node.userData.row = Number(m[1]);
      node.userData.index = Number(m[2]);
      group.add(node);
      letters.push(node);
    }
    const b = new THREE.Box3().setFromObject(group);
    return { group, letters, demi: Math.max(-b.min.x, b.max.x) };
  } catch (err) {
    console.warn("Titre indisponible", err);
    return null;
  }
}
