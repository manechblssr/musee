/**
 * Orientation dans le décor :
 * - flèches de laiton incrustées au sol, sur les derniers mètres avant chaque sortie du Hall
 *   (et de la Boutique vers les Toilettes), tracées sur le vrai chemin de marche ;
 * - plaques de sol nommant la destination au début de chaque tracé ;
 * - poteau indicateur à lames fléchées près de l'arrivée (cliquable : le pilote y conduit) ;
 * - repère de destination : anneau doré au sol au survol et pendant la marche assistée.
 * Une seule InstancedMesh pour toutes les flèches : un appel de rendu.
 */
import * as THREE from "three";
import { L } from "../core/i18n.js";
import { FONT, INK, paper } from "../core/canvas.js";
import { roomAt } from "./museum.js";
import { laiton, mobile } from "./matieres.js";

const GOLD = "#C9A24B";
const INK_C = "#2B1B17";
const BURGUNDY = "#6B1E2E";
const CREAM = "#FAF5EC";

/** Destinations balisées : depuis (salle de départ), vers (salle), libellé. */
const ROUTES = [
  { from: "hall", to: "rouge", title: L("Projets", "Projects"), sub: L("Grande Salle Rouge", "Great Red Gallery") },
  { from: "hall", to: "expo", title: L("Galerie", "Gallery"), sub: L("Dessins et peintures", "Drawings and paintings") },
  { from: "hall", to: "boutique", title: L("Contact", "Contact"), sub: L("Boutique et livre d'or", "Shop and guestbook") },
  { from: "boutique", to: "wc", title: L("Toilettes", "Restrooms"), sub: L("Salons de toilette", "Powder rooms") },
];

/** Contour d'un chevron à 45° pointant vers -Y, élargi de `e` mètres ; `sens` -1 le retourne. */
function contourChevron(e = 0, sens = 1) {
  const r = e * Math.SQRT2;
  const bord = 0.22 + e;
  return new THREE.Shape([
    [-bord, 0.1 + e - r], [0, -0.12 - r], [bord, 0.1 + e - r], [bord, 0.2 + e + r], [0, -0.02 + r], [-bord, 0.2 + e + r],
  ].map(([x, y]) => new THREE.Vector2(x, y * sens)));
}

/** Laiton serti d'un joint de bronze sombre : la flèche ressort sur le marbre comme sur le parquet clair. */
function chevronGeometry() {
  const laitonPlat = new THREE.ExtrudeGeometry(contourChevron(), { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.008, bevelSegments: 1 });
  laitonPlat.rotateX(Math.PI / 2); // à plat, la pointe vers -Z
  const joint = new THREE.ShapeGeometry(contourChevron(0.026, -1)).toNonIndexed();
  joint.rotateX(-Math.PI / 2);
  const g = new THREE.BufferGeometry();
  for (const nom of ["position", "normal", "uv"]) {
    const [a, b] = [laitonPlat.attributes[nom], joint.attributes[nom]];
    g.setAttribute(nom, new THREE.Float32BufferAttribute([...a.array, ...b.array], a.itemSize));
  }
  const teintes = new Float32Array(g.attributes.position.count * 3).fill(1);
  for (let i = laitonPlat.attributes.position.count; i < g.attributes.position.count; i++) teintes.set([0.09, 0.06, 0.05], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(teintes, 3));
  return g;
}

function plaqueTexture(title, sub, { w = 512, h = 192, arrow = 0 } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  // plaque émaillée crème, bande bordeaux côté flèche
  paper(x, w, h);
  x.fillStyle = BURGUNDY;
  if (arrow > 0) x.fillRect(w - 110, 0, 110, h);
  else if (arrow < 0) x.fillRect(0, 0, 110, h);
  else x.fillRect(0, h - 14, w, 14);
  const left = arrow < 0 ? 140 : 40;
  const right = arrow > 0 ? w - 140 : w - 40;
  x.textAlign = arrow < 0 ? "right" : arrow > 0 ? "left" : "center";
  const tx = arrow < 0 ? right : arrow > 0 ? left : w / 2;
  x.fillStyle = INK_C;
  x.font = `700 ${Math.round(h * 0.34)}px ${FONT.display}`;
  x.fillText(title, tx, h * 0.52);
  x.fillStyle = INK.muted;
  x.font = `500 ${Math.round(h * 0.15)}px ${FONT.body}`;
  x.fillText(sub, tx, h * 0.78);
  if (arrow) {
    x.fillStyle = CREAM;
    const ax = arrow > 0 ? w - 55 : 55;
    x.beginPath();
    x.moveTo(ax + arrow * 26, h / 2);
    x.lineTo(ax - arrow * 16, h / 2 - 30);
    x.lineTo(ax - arrow * 16, h / 2 + 30);
    x.closePath();
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Point situé à `d` mètres le long d'une polyligne, et sa direction. */
function along(path, d) {
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const l = Math.hypot(bx - ax, bz - az);
    if (acc + l >= d) {
      const t = (d - acc) / l;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / l, dz: (bz - az) / l };
    }
    acc += l;
  }
  return null;
}
const lengthOf = (path) => path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);

export function createWayfinding({ scene, plan, nav }) {
  const group = new THREE.Group();
  group.name = "ORIENTATION";
  const reglage = { roughness: 0.34, polygonOffset: true, polygonOffsetFactor: -2 };
  const brass = laiton(reglage);

  /* Tracés au sol ----------------------------------------------------------- */
  const spawnOf = (id) => plan.rooms.find((r) => r.id === id).spawn.pos;
  const marks = [];
  const plaques = [];
  for (const r of ROUTES) {
    const a = spawnOf(r.from);
    const b = spawnOf(r.to);
    const path = nav.path(a[0], a[2], b[0], b[2]);
    if (!path) continue;
    // sortie de la salle de départ : premier point du chemin hors de la salle
    const total = lengthOf(path);
    let exit = total;
    for (let d = 0; d < total; d += 0.2) {
      const p = along(path, d);
      if (roomAt(plan, p.x, p.z) !== r.from) { exit = d; break; }
    }
    const run = r.from === "hall" ? 4.4 : 3.2;
    const start = Math.max(0.6, exit - run);
    for (let d = start + 0.9; d < exit - 0.35; d += 0.85) marks.push(along(path, d));
    plaques.push({ ...r, at: along(path, start) });
  }
  const chevrons = new THREE.InstancedMesh(chevronGeometry(), laiton({ ...reglage, vertexColors: true }), Math.max(1, marks.length));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  marks.forEach((p, i) => {
    q.setFromAxisAngle(up, Math.atan2(-p.dx, -p.dz));
    m4.compose(new THREE.Vector3(p.x, 0.004, p.z), q, new THREE.Vector3(1, 1, 1));
    chevrons.setMatrixAt(i, m4);
  });
  chevrons.count = marks.length;
  chevrons.receiveShadow = true;
  group.add(chevrons);

  // plaques de sol : se lisent en marchant vers la sortie
  for (const p of plaques) {
    if (!p.at) continue;
    const mat = mobile({ map: plaqueTexture(p.title, p.sub), roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -2 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.43), mat);
    mesh.rotation.order = "YXZ";
    mesh.rotation.set(-Math.PI / 2, Math.atan2(-p.at.dx, -p.at.dz), 0);
    mesh.position.set(p.at.x, 0.005, p.at.z);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  /* Poteau indicateur près de l'arrivée du Hall ------------------------------ */
  const hallSpawn = spawnOf("hall");
  const post = new THREE.Group();
  const spot = nav.snap(hallSpawn[0] + 3.4, hallSpawn[2] - 3.3, 8) ?? [hallSpawn[0] + 3.4, hallSpawn[2] - 3.3];
  post.position.set(spot[0], 0, spot[1]);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 16), brass);
  pole.position.y = 1.25;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.08, 24), brass);
  foot.position.y = 0.04;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), brass);
  finial.position.y = 2.55;
  for (const m of [pole, foot, finial]) { m.castShadow = true; post.add(m); }
  const blades = [];
  const bladeGeo = new THREE.BoxGeometry(0.98, 0.25, 0.035);
  ROUTES.filter((r) => r.from === "hall").forEach((r, i) => {
    const target = spawnOf(r.to);
    const yaw = Math.atan2(-(target[2] - spot[1]), target[0] - spot[0]); // +X local vers la salle
    const arm = new THREE.Group();
    arm.rotation.y = yaw;
    arm.position.y = 2.22 - i * 0.32;
    const face = (side) => mobile({ map: plaqueTexture(r.title, r.sub, { arrow: side }), roughness: 0.42 });
    const wood = mobile({ color: BURGUNDY, roughness: 0.5 });
    const blade = new THREE.Mesh(bladeGeo, [wood, wood, wood, wood, face(1), face(-1)]);
    blade.position.x = 0.52;
    blade.castShadow = true;
    arm.add(blade);
    post.add(arm);
    blades.push({ mesh: blade, room: r.to, title: r.title });
  });
  group.add(post);

  /* Repère de destination ---------------------------------------------------- */
  const ringMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.3, 48), ringMat);
  ring.rotation.x = -Math.PI / 2;
  const dotMat = ringMat.clone();
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), dotMat);
  dot.rotation.x = -Math.PI / 2;
  const marker = new THREE.Group();
  marker.add(ring, dot);
  marker.renderOrder = 2;
  group.add(marker);
  let target = null;
  let hover = null;
  let pulse = 0;

  scene.add(group);

  return {
    group,
    /** Lames du poteau : à rendre cliquables par l'interaction. */
    blades,
    /** Sol survolé (point ou null) ; prioritaire : la destination de la marche en cours. */
    hoverFloor(p) { hover = p && nav.walkable(p.x, p.z) ? p : null; },
    setTarget(p) { target = p; pulse = 0; },
    update(dt) {
      pulse += dt;
      const p = target ?? hover;
      const want = target ? 0.95 : hover ? 0.55 : 0;
      ringMat.opacity += (want - ringMat.opacity) * Math.min(1, dt * 10);
      dotMat.opacity = ringMat.opacity * (target ? 1 : 0.6);
      marker.visible = ringMat.opacity > 0.01;
      if (!p) return;
      marker.position.set(p.x, 0.012, p.z);
      const s = target ? 1 + 0.12 * Math.sin(pulse * 6) : 1;
      ring.scale.setScalar(s);
    },
  };
}
