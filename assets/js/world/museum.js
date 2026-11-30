/**
 * Chargement du bâtiment (GLB exporté par blender/build_museum.py) et habillage
 * des matériaux : le GLB ne contient que des couleurs de base, le site applique
 * les textures procédurales par nom de matériau.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { applyBakedAO, applyPBR, applyWear, buildTextureSet, withRelief } from "../core/textures.js";

const MODEL = "assets/models/musee.glb";
const PLAN = "assets/models/musee.json";

/** Prefixes des surfaces habillées ou cliquables (objets séparés dans le GLB). */
export const DYN_PREFIXES = ["CANVAS_", "CARTEL_", "PANEL_", "SIGN_", "PLAQUE_", "MAP_", "FLOOR_", "SOCIAL_", "DESK_", "GUESTBOOK_", "VITRINE_", "TOTEM_", "GUIDES_", "SALON_", "TICKET_", "MIRROR_", "FACADE_"];

function materialLibrary(tex) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    M_Stone: std({ map: tex.stone, roughness: 0.86 }),
    // sols vernis : couche de vernis (clearcoat) pour des reflets nets de la salle (env map par salle)
    M_Marble: new THREE.MeshPhysicalMaterial({ map: tex.marble, roughness: 0.18, clearcoat: 0.7, clearcoatRoughness: 0.08, envMapIntensity: 1.1 }),
    M_Plaster: std({ map: tex.plaster, roughness: 0.92 }),
    M_Molding: std({ color: "#FAF5EC", roughness: 0.62 }),
    M_RedWall: std({ map: tex.damask, roughness: 0.88 }),
    M_Parquet: new THREE.MeshPhysicalMaterial({ map: tex.parquet, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.14, envMapIntensity: 1 }),
    M_Gold: std({ color: "#C9A24B", metalness: 1, roughness: 0.3, envMapIntensity: 1.4 }),
    M_WoodDark: std({ map: tex.woodDark, roughness: 0.48 }),
    M_WoodLight: std({ map: tex.woodLight, roughness: 0.55 }),
    M_Leather: std({ color: "#3E2628", roughness: 0.5 }),
    M_DarkWall: std({ map: tex.darkWall, roughness: 0.92 }),
    M_Concrete: std({ map: tex.concrete, roughness: 0.5, envMapIntensity: 0.6 }),
    M_Plinth: std({ color: "#FFFDF8", roughness: 0.72 }),
    M_Glass: new THREE.MeshPhysicalMaterial({
      color: "#FFFFFF", roughness: 0.03, metalness: 0, ior: 1.5, transparent: true, opacity: 0.16,
      envMapIntensity: 1.4, specularIntensity: 1, depthWrite: false, side: THREE.DoubleSide,
    }),
    M_Rayon: std({ color: "#6F9A76", roughness: 0.5, emissive: "#6F9A76", emissiveIntensity: 0.35 }),
    M_ShopWall: std({ map: tex.shopWall, roughness: 0.9 }),
    M_WoodFloor: new THREE.MeshPhysicalMaterial({ map: tex.planks, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.2 }),
    M_Tile: std({ map: tex.tile, roughness: 0.22 }),
    M_TileFloor: std({ map: tex.tileFloor, roughness: 0.4 }),
    // ciel des verrières et fenêtres : remplacé par le shader du cycle solaire (daylight.js)
    M_Sky: new THREE.MeshBasicMaterial({ color: "#FFFCF4", toneMapped: false }),
    M_Window: new THREE.MeshBasicMaterial({ color: "#FFFCF4", toneMapped: false, side: THREE.DoubleSide }),
    // ampoules et abat-jour : leur émission suit l'allumage de nuit (lighting.js)
    M_Bulb: std({ color: "#FFE2B8", emissive: "#FFD08A", emissiveIntensity: 1, roughness: 0.4 }),
    M_Shade: std({ color: "#FAF5EC", emissive: "#FFC98A", emissiveIntensity: 0.3, roughness: 0.85, side: THREE.DoubleSide }),
    M_Leaf: std({ color: "#4E6E55", roughness: 0.55, side: THREE.DoubleSide }),
    M_Leaf2: std({ color: "#6F9A76", roughness: 0.55, side: THREE.DoubleSide }),
    M_Terracotta: std({ color: "#A4574C", roughness: 0.78 }),
    M_Statue: new THREE.MeshPhysicalMaterial({ color: "#F3EBDD", roughness: 0.36, sheen: 0.4, sheenColor: "#FFF4E2", sheenRoughness: 0.6 }),
    M_MarbleVein: std({ map: tex.marbleVein, roughness: 0.22, envMapIntensity: 1.1 }),
    M_Soil: std({ color: "#2B1B17", roughness: 1 }),
    M_Metal: std({ color: "#2B1B17", metalness: 0.8, roughness: 0.42 }),
    M_Velvet: std({ color: "#6B1E2E", roughness: 0.95 }),
    M_BookA: std({ color: "#6B1E2E", roughness: 0.7 }),
    M_BookB: std({ color: "#C9A24B", roughness: 0.6 }),
    M_BookC: std({ color: "#6F9A76", roughness: 0.7 }),
    M_BookD: std({ color: "#C98A3E", roughness: 0.7 }),
    M_BookE: std({ color: "#A4574C", roughness: 0.7 }),
    M_BookF: std({ color: "#7A6A62", roughness: 0.7 }),
    // miroirs des toilettes : métal poli, ils renvoient la sonde d'environnement de la salle
    M_Mirror: std({ color: "#EEEAE2", metalness: 1, roughness: 0.04, envMapIntensity: 2.2 }),
    M_Porcelain: new THREE.MeshPhysicalMaterial({ color: "#FBF8F2", roughness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.06 }),
    M_Lacquer: new THREE.MeshPhysicalMaterial({ color: "#3A0F18", roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
    M_TicketPaper: std({ color: "#F4E9D4", roughness: 0.88 }),
    M_Bronze: std({ color: "#5A3E26", metalness: 1, roughness: 0.4, envMapIntensity: 1.2 }),
    M_Flower: std({ color: "#E9B7A8", roughness: 0.7 }),
  };
}

export async function loadPlan() {
  const r = await fetch(PLAN);
  if (!r.ok) throw new Error(`Plan du musée introuvable (${r.status})`);
  return r.json();
}

export async function loadMuseum(plan, onProgress) {
  const gltf = await new GLTFLoader().loadAsync(MODEL, (e) => {
    if (e.lengthComputable) onProgress?.(e.loaded / e.total);
  });
  const root = gltf.scene;
  const mats = materialLibrary(buildTextureSet());
  await applyPBR(mats);
  withRelief(mats);
  applyWear(mats);
  // dallage du parvis : même pierre, mais sans carte d'AO (il n'est pas cuit)
  mats.M_Paving = mats.M_Stone.clone();
  for (const [k, m] of Object.entries(mats)) m.name = k;
  const dyn = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material?.name;
    if (DYN_PREFIXES.some((p) => o.name.startsWith(p))) {
      dyn.set(o.name, o);
      if (o.name.startsWith("VITRINE_")) o.material = mats.M_Glass;
      o.castShadow = false;
      o.receiveShadow = !o.name.startsWith("VITRINE_");
      return;
    }
    if (mats[name]) o.material = mats[name];
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    const glass = name === "M_Glass" || name === "M_Sky" || name === "M_Window" || name === "M_Bulb";
    o.castShadow = !glass;
    o.receiveShadow = !glass;
  });
  await applyBakedAO(mats, root);
  // battants des portes d'entrée : pivotent autour de leurs gonds pendant la cinématique d'arrivée
  const doors = ["DOOR_L", "DOOR_R"].map((n) => root.getObjectByName(n)).filter(Boolean);
  for (const d of doors) {
    d.matrixAutoUpdate = true;
    d.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.matrixAutoUpdate = true; } });
  }
  root.updateMatrixWorld(true);

  const [statues, galerie, title] = await Promise.all([
    loadStatues(plan.statues ?? []),
    fetch("assets/galerie/galerie.json").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    loadTitle(mats),
  ]);
  if (title) root.add(title.group);
  root.add(statues);

  const colliders = plan.colliders.map(([x0, z0, x1, z1]) => ({ x0, z0, x1, z1 }));
  return { root, plan, dyn, colliders, materials: mats, doors, galerie, title };
}

/** Salle contenant le point (x, z), ou null dans l'épaisseur d'un passage. */
export function roomAt(plan, x, z) {
  for (const r of plan.rooms) {
    if (x >= r.min[0] && x <= r.max[0] && z >= r.min[1] && z <= r.max[1]) return r.id;
  }
  return null;
}

/**
 * Statues scannées (Poly Haven, CC0), un GLB par modèle avec ses cartes PBR
 * (couleur, normales, rugosité). Chaque emplacement du plan donne le centre bas,
 * l'orientation et la hauteur voulue ; le modèle est chargé une fois puis cloné.
 */
async function loadStatues(slots) {
  const group = new THREE.Group();
  group.name = "STATUES";
  const loader = new GLTFLoader();
  const models = new Map();
  await Promise.all([...new Set(slots.map((s) => s.model))].map(async (name) => {
    try {
      const g = await loader.loadAsync(`assets/models/statues/${name}.glb`);
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.material.envMapIntensity = 1.15;
      });
      const box = new THREE.Box3().setFromObject(g.scene);
      models.set(name, { scene: g.scene, height: box.max.y - box.min.y, minY: box.min.y });
    } catch (err) {
      console.warn(`Statue ${name} indisponible`, err);
    }
  }));
  for (const s of slots) {
    const m = models.get(s.model);
    if (!m) continue;
    const o = m.scene.clone(true);
    const k = s.height / m.height;
    o.scale.setScalar(k);
    o.rotation.y = s.yaw;
    o.position.set(s.pos[0], s.pos[1] - m.minY * k, s.pos[2]);
    o.updateMatrixWorld(true);
    o.traverse((c) => { c.matrixAutoUpdate = false; });
    group.add(o);
  }
  return group;
}

/**
 * « MANECH / BLOSSIER » en lettres d'or extrudées (blender/build_extras.py), posé derrière la façade,
 * sur le toit de la Grande Salle Rouge. Chaque lettre est un nœud animé par la cinématique d'arrivée.
 */
async function loadTitle(mats) {
  try {
    const g = await new GLTFLoader().loadAsync("assets/models/titre.glb");
    const mat = mats.M_Gold.clone();
    mat.aoMap = null;
    mat.normalMap = null;
    mat.roughness = 0.32;
    mat.envMapIntensity = 1.6;
    // or lumineux : le titre se lit contre le ciel, de jour comme de nuit
    mat.emissive = new THREE.Color("#C9A24B");
    mat.emissiveIntensity = 0.28;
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
    return { group, letters };
  } catch (err) {
    console.warn("Titre indisponible", err);
    return null;
  }
}
