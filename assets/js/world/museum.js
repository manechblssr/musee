/**
 * Chargement du bâtiment (GLB exporté par blender/build_museum.py) et habillage
 * des matériaux : le GLB ne contient que des couleurs de base, le site applique
 * les textures procédurales par nom de matériau.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { applyBakedAO, applyBakedPBR, applyPBR, applyWear, buildTextureSet, withRelief } from "../core/textures.js";

const MODEL = "assets/models/musee.glb";
const PLAN = "assets/models/musee.json";

/** Prefixes des surfaces habillées ou cliquables (objets séparés dans le GLB). */
export const DYN_PREFIXES = ["CANVAS_", "CARTEL_", "PANEL_", "SIGN_", "PLAQUE_", "MAP_", "FLOOR_", "SOCIAL_", "DESK_", "GUESTBOOK_", "VITRINE_", "TOTEM_", "GUIDES_", "SALON_", "TICKET_", "MIRROR_", "FACADE_"];

function materialLibrary(tex) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    M_Stone: std({ map: tex.stone, roughness: 0.84 }),
    M_Paving: std({ map: tex.stone, roughness: 0.82, vertexColors: true }),
    // sols vernis : clearcoat pour reflets + vertexColors pour les micro-variations TileVar par dalle/lame
    M_Marble: new THREE.MeshPhysicalMaterial({ map: tex.marble, roughness: 0.2, clearcoat: 0.48, clearcoatRoughness: 0.08, envMapIntensity: 1.05, vertexColors: true }),
    M_Plaster: std({ map: tex.plaster, roughness: 0.88 }),
    M_Molding: std({ color: "#F5EEE1", roughness: 0.62 }),
    M_RedWall: std({ map: tex.damask, roughness: 0.84 }),
    M_Parquet: new THREE.MeshPhysicalMaterial({ map: tex.parquet, roughness: 0.38, clearcoat: 0.28, clearcoatRoughness: 0.16, envMapIntensity: 0.9, vertexColors: true }),
    M_Gold: std({ color: "#C9A24B", metalness: 1, roughness: 0.3, envMapIntensity: 1.4 }),
    M_WoodDark: new THREE.MeshPhysicalMaterial({ map: tex.woodDark, roughness: 0.44, clearcoat: 0.16, clearcoatRoughness: 0.2 }),
    M_WoodLight: new THREE.MeshPhysicalMaterial({ map: tex.woodLight, roughness: 0.48, clearcoat: 0.18, clearcoatRoughness: 0.2 }),
    M_Leather: std({ color: "#452629", roughness: 0.5 }),
    M_DarkWall: std({ map: tex.darkWall, roughness: 0.86 }),
    M_Concrete: std({ map: tex.concrete, roughness: 0.5, envMapIntensity: 0.6, vertexColors: true }),
    M_Plinth: std({ color: "#FFFDF8", roughness: 0.68 }),
    M_Grout: std({ color: "#665C52", roughness: 0.92 }),
    M_GroutWood: std({ color: "#281910", roughness: 0.9 }),
    M_Glass: new THREE.MeshPhysicalMaterial({
      color: "#EBF4FA", roughness: 0.04, metalness: 0, ior: 1.5, transparent: true, opacity: 0.18,
      envMapIntensity: 1.4, specularIntensity: 1, depthWrite: false, side: THREE.DoubleSide,
    }),
    M_SkylightGlass: new THREE.MeshPhysicalMaterial({
      color: "#F3F8FC", roughness: 0.06, metalness: 0, ior: 1.5, transparent: true, opacity: 0.14,
      envMapIntensity: 1.2, specularIntensity: 1, depthWrite: false, side: THREE.DoubleSide,
    }),
    M_FrostedGlass: new THREE.MeshPhysicalMaterial({
      color: "#DFE8EC", roughness: 0.38, metalness: 0, ior: 1.5, transparent: true, opacity: 0.58,
      envMapIntensity: 1.0, depthWrite: false, side: THREE.DoubleSide,
    }),
    M_Water: new THREE.MeshPhysicalMaterial({
      color: "#D8EEF5", roughness: 0.02, metalness: 0, ior: 1.33, transparent: true, opacity: 0.3,
      clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, depthWrite: false,
    }),
    M_SoapAmber: new THREE.MeshPhysicalMaterial({
      color: "#9C5216", roughness: 0.14, metalness: 0, transparent: true, opacity: 0.78,
      clearcoat: 0.7, clearcoatRoughness: 0.08,
    }),
    M_Rayon: std({ color: "#6F9A76", roughness: 0.45, emissive: "#6F9A76", emissiveIntensity: 0.35 }),
    M_ShopWall: std({ map: tex.shopWall, roughness: 0.86 }),
    M_WoodFloor: new THREE.MeshPhysicalMaterial({ map: tex.planks, roughness: 0.42, clearcoat: 0.24, clearcoatRoughness: 0.18, vertexColors: true }),
    M_Tile: new THREE.MeshPhysicalMaterial({ map: tex.tile, roughness: 0.22, clearcoat: 0.65, clearcoatRoughness: 0.08, vertexColors: true }),
    M_TileAccent: new THREE.MeshPhysicalMaterial({ color: "#DFD3C0", roughness: 0.24, clearcoat: 0.58, clearcoatRoughness: 0.08, vertexColors: true }),
    M_TileFloor: new THREE.MeshPhysicalMaterial({ map: tex.tileFloor, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.14, vertexColors: true }),
    M_TileFloorDark: new THREE.MeshPhysicalMaterial({ color: "#C0AA92", roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.14, vertexColors: true }),
    // ciel des verrières et fenêtres : remplacé par le shader du cycle solaire (daylight.js)
    M_Sky: new THREE.MeshBasicMaterial({ color: "#FFFCF4", toneMapped: false }),
    M_Window: new THREE.MeshBasicMaterial({ color: "#FFFCF4", toneMapped: false, side: THREE.DoubleSide }),
    // ampoules et abat-jour : leur émission suit l'allumage de nuit (lighting.js)
    M_Bulb: std({ color: "#FFE2B8", emissive: "#FFD08A", emissiveIntensity: 1, roughness: 0.3 }),
    M_Shade: std({ color: "#FAF5EC", emissive: "#FFC98A", emissiveIntensity: 0.3, roughness: 0.8, side: THREE.DoubleSide }),
    M_MonsteraLeaf: new THREE.MeshPhysicalMaterial({ color: "#2E5D38", roughness: 0.42, clearcoat: 0.18, clearcoatRoughness: 0.24, side: THREE.DoubleSide }),
    M_Leaf: new THREE.MeshPhysicalMaterial({ color: "#46704D", roughness: 0.46, clearcoat: 0.18, clearcoatRoughness: 0.24, side: THREE.DoubleSide }),
    M_Leaf2: new THREE.MeshPhysicalMaterial({ color: "#649468", roughness: 0.46, clearcoat: 0.18, clearcoatRoughness: 0.24, side: THREE.DoubleSide }),
    M_TrailingLeaf: new THREE.MeshPhysicalMaterial({ color: "#528554", roughness: 0.44, clearcoat: 0.18, clearcoatRoughness: 0.24, side: THREE.DoubleSide }),
    M_Terracotta: std({ color: "#A95743", roughness: 0.82 }),
    M_CeramicGlaze: new THREE.MeshPhysicalMaterial({ color: "#5B7D72", roughness: 0.24, clearcoat: 0.65, clearcoatRoughness: 0.08 }),
    M_CeramicCream: new THREE.MeshPhysicalMaterial({ color: "#EFE6D7", roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.08 }),
    M_Statue: new THREE.MeshPhysicalMaterial({ color: "#F3EBDD", roughness: 0.36, sheen: 0.4, sheenColor: "#FFF4E2", sheenRoughness: 0.6 }),
    M_MarbleVein: new THREE.MeshPhysicalMaterial({ map: tex.marbleVein, roughness: 0.24, clearcoat: 0.4, clearcoatRoughness: 0.1, envMapIntensity: 1.05 }),
    M_Soil: std({ color: "#2F1E16", roughness: 0.94 }),
    M_Metal: std({ color: "#2B221F", metalness: 0.9, roughness: 0.4, envMapIntensity: 1.2 }),
    M_Chrome: std({ color: "#DCE2E8", metalness: 1, roughness: 0.12, envMapIntensity: 1.8 }),
    M_Velvet: std({ color: "#6E1E2F", roughness: 0.9 }),
    M_YellowSign: std({ color: "#E6B61C", roughness: 0.42 }),
    M_FireRed: new THREE.MeshPhysicalMaterial({ color: "#B8231D", roughness: 0.3, clearcoat: 0.45, clearcoatRoughness: 0.12 }),
    M_Rubber: std({ color: "#201D1C", roughness: 0.78 }),
    M_ToiletPaper: std({ color: "#F7F4ED", roughness: 0.88 }),
    M_Brochure: std({ color: "#F7EFE2", roughness: 0.66 }),
    M_BookA: std({ color: "#6B1E2E", roughness: 0.7 }),
    M_BookB: std({ color: "#C9A24B", roughness: 0.65 }),
    M_BookC: std({ color: "#5E8766", roughness: 0.7 }),
    M_BookD: std({ color: "#C4833A", roughness: 0.7 }),
    M_BookE: std({ color: "#A15247", roughness: 0.7 }),
    M_BookF: std({ color: "#6D5F57", roughness: 0.7 }),
    // miroirs des toilettes : métal poli, ils renvoient la sonde d'environnement de la salle
    M_Mirror: std({ color: "#EEEAE2", metalness: 1, roughness: 0.03, envMapIntensity: 2.2 }),
    M_Porcelain: new THREE.MeshPhysicalMaterial({ color: "#FAF7F0", roughness: 0.14, clearcoat: 0.85, clearcoatRoughness: 0.06 }),
    M_Lacquer: new THREE.MeshPhysicalMaterial({ color: "#3A0F18", roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
    M_TicketPaper: std({ color: "#F4E8D2", roughness: 0.84 }),
    M_Bronze: std({ color: "#5A3E26", metalness: 1, roughness: 0.38, envMapIntensity: 1.2 }),
    M_Flower: std({ color: "#E6B0A0", roughness: 0.65 }),
    // Extérieur & Parc paysager (00_Exterieur_Environnement)
    M_FacadePlaster: std({ color: "#DECBB0", roughness: 0.84 }),
    M_FacadeStoneBase: std({ color: "#B8A58C", roughness: 0.84 }),
    M_RoofSlate: std({ color: "#3C424A", roughness: 0.62, metalness: 0.1 }),
    M_RoofZinc: std({ color: "#686C6E", roughness: 0.40, metalness: 0.85, envMapIntensity: 1.1 }),
    M_Grass: std({ color: "#5B7A47", roughness: 0.88 }),
    M_HillGrass: std({ color: "#6B8554", roughness: 0.90 }),
    M_Gravel: std({ color: "#D0C2AA", roughness: 0.92 }),
    M_Bark: std({ color: "#4E3829", roughness: 0.90 }),
    M_CanopyWarm: std({ color: "#5E8244", roughness: 0.72 }),
    M_CanopyDeep: std({ color: "#365637", roughness: 0.74 }),
    M_CanopyGold: std({ color: "#BD7934", roughness: 0.68 }),
    M_Hedge: std({ color: "#3F643B", roughness: 0.76 }),
    M_FlowerWarm: std({ color: "#C85A46", roughness: 0.62 }),
    M_FlowerGold: std({ color: "#E0A042", roughness: 0.60 }),
    M_FlowerCream: std({ color: "#F4E9D6", roughness: 0.64 }),
    M_LampGlass: std({ color: "#FFE8BA", emissive: "#FFD082", emissiveIntensity: 1.35, roughness: 0.25 }),
    M_BannerFabric: std({ color: "#6B1E2E", roughness: 0.84 }),
    M_BannerCream: std({ color: "#F4EBD8", roughness: 0.80 }),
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
  const bakedOk = await applyBakedPBR(mats);
  if (!bakedOk) await applyPBR(mats);
  withRelief(mats);
  applyWear(mats);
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
    const glass = name === "M_Glass" || name === "M_SkylightGlass" || name === "M_FrostedGlass"
      || name === "M_Water" || name === "M_Sky" || name === "M_Window" || name === "M_Bulb" || name === "M_LampGlass";
    o.castShadow = !glass;
    o.receiveShadow = !glass;
  });
  await applyBakedAO(mats, root);
  if (mats.M_Mirror) {
    mats.M_Mirror.aoMap = null;
    mats.M_Mirror.envMapIntensity = 2.6;
    mats.M_Mirror.needsUpdate = true;
  }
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
const STATUE_VERSIONS = { marble_bust_01: "manech-v2" };

async function loadStatues(slots) {
  const group = new THREE.Group();
  group.name = "STATUES";
  const loader = new GLTFLoader();
  const models = new Map();
  await Promise.all([...new Set(slots.map((s) => s.model))].map(async (name) => {
    try {
      const qs = STATUE_VERSIONS[name] ? `?v=${STATUE_VERSIONS[name]}` : "";
      const g = await loader.loadAsync(`assets/models/statues/${name}.glb${qs}`);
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
    mat.map = null;
    mat.aoMap = null;
    mat.normalMap = null;
    mat.roughnessMap = null;
    mat.color.set("#C9A24B");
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
