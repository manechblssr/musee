/**
 * Présentoir : un personnage sur son socle, éclairé pour lui seul. Il sert à l'aperçu du billet d'entrée (ui/avatar-picker.js) et à
 * photographier les portraits de assets/img/visiteurs (blender/v2/outils/portraits.mjs) : l'image et l'aperçu montrent la même chose.
 */
import * as THREE from "three";
import { LITE } from "../core/device.js";

/** Cadrages : hauteur visible (m), hauteur visée, format. Le personnage regarde vers +Z. */
export const PIED = { champ: 2.12, vise: 0.9, format: 10 / 17 };

/** Trois panneaux lumineux dans une boîte sombre : de quoi faire briller lunettes, boucles et vinyle. */
function reflets(renderer) {
  const boite = new THREE.Scene();
  const mur = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 8), new THREE.MeshBasicMaterial({ color: "#8A7E72", side: THREE.BackSide }));
  boite.add(mur);
  for (const [x, y, z, l, h, c] of [[0, 2.9, 0, 5, 5, 3.2], [-3.8, 0.8, 1.5, 2, 3.4, 5], [3.8, 0.4, 0.5, 1.4, 3, 2.2]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c * 0.95, c * 0.87), side: THREE.DoubleSide }));
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    boite.add(p);
  }
  const outil = new THREE.PMREMGenerator(renderer);
  const cible = outil.fromScene(boite, 0.03);
  outil.dispose();
  boite.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return cible;
}

export function creerPresentoir(canvas, { largeur, hauteur, dpr = Math.min(devicePixelRatio, 2), garder = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power", preserveDrawingBuffer: garder });
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NeutralToneMapping; // comme dans les salles : les couleurs du billet sont celles du musée
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const env = LITE ? null : reflets(renderer);
  if (env) scene.environment = env.texture;
  scene.add(new THREE.HemisphereLight("#FFF6E8", "#8A5A48", env ? 0.75 : 1.5));
  for (const [couleur, force, x, y, z] of [["#FFE9CC", 2.3, 1.8, 3, 3], ["#C9A24B", 1.5, -2.2, 2.2, -2.4], ["#FFD9C0", 0.45, -2.6, 0.8, 2.4]]) {
    const l = new THREE.DirectionalLight(couleur, force);
    l.position.set(x, y, z);
    scene.add(l);
  }
  const socle = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.09, 56), new THREE.MeshStandardMaterial({ color: "#6B1E2E", roughness: 0.42 }));
  socle.position.y = -0.045;
  const filet = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.008, 8, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#C9A24B", roughness: 0.3, metalness: 1 }));
  filet.position.y = -0.006;
  const plateau = new THREE.Group();
  plateau.add(socle, filet);
  scene.add(plateau);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30);

  const p = {
    renderer, scene, camera, plateau, socle,
    taille(l, h) { renderer.setSize(l, h, false); camera.aspect = l / h; camera.updateProjectionMatrix(); },
    /** Place l'appareil : `champ` mètres de haut dans l'image, à hauteur `vise`. */
    cadrer({ champ, vise, x = 0, plongee = 0.05 }) {
      const d = champ / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.position.set(x, vise + d * plongee, d);
      camera.lookAt(x, vise, 0);
    },
    dessiner() { renderer.render(scene, camera); },
    dispose() {
      env?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  p.taille(largeur, hauteur);
  p.cadrer(PIED);
  return p;
}
