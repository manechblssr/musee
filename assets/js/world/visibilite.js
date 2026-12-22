/**
 * Visibilité par salle.
 * Une salle n'est dessinée que si l'une de ses ouvertures (porte ou fenêtre) apparaît à l'écran, en
 * partant de la salle où se tient le visiteur et en suivant les ouvertures de proche en proche.
 * Dans un angle de la Boutique, on ne paie donc ni la Grande Salle Rouge ni le jardin.
 * Une verrière ne laisse voir que le haut des murs voisins : deux maillages du dehors, sans le jardin.
 */
import * as THREE from "three";

const MURS = /^R_ext__M_(Stone|Plaster)$/;

export function creerVisibilite(plan, groupes) {
  const portails = [];
  const relier = (a, b, pts) => {
    portails.push({ de: a, vers: b, pts }, { de: b, vers: a, pts });
  };
  for (const p of plan.passages) {
    const pts = [];
    for (const x of [p.min[0], p.max[0]]) for (const z of [p.min[1], p.max[1]]) for (const y of [0, p.hauteur]) pts.push(new THREE.Vector3(x, y, z));
    relier(p.entre[0], p.entre[1], pts);
  }
  for (const o of plan.openings) {
    const pts = o.poly.map((q) => new THREE.Vector3(...q));
    if (o.kind === "verriere") portails.push({ de: o.room, vers: "murs", pts });
    else relier(o.room, "ext", pts);
  }
  const parSalle = Map.groupBy ? Map.groupBy(portails, (p) => p.de) : portails.reduce((m, p) => m.set(p.de, [...(m.get(p.de) ?? []), p]), new Map());

  const v = new THREE.Vector4();
  const pv = new THREE.Matrix4();
  const vues = new Set();
  let tout = false;

  /** Rectangle écran couvert par une ouverture, ou null si elle est entièrement derrière la caméra. */
  function cadre(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, devant = 0;
    for (const p of pts) {
      v.set(p.x, p.y, p.z, 1).applyMatrix4(pv);
      if (v.w <= 0.05) continue;
      devant++;
      x0 = Math.min(x0, v.x / v.w); x1 = Math.max(x1, v.x / v.w);
      y0 = Math.min(y0, v.y / v.w); y1 = Math.max(y1, v.y / v.w);
    }
    if (!devant) return null;
    return devant < pts.length ? [-1, -1, 1, 1] : [x0, y0, x1, y1]; // à cheval sur la caméra : plein écran
  }

  function suivre(id, r, reste, chemin) {
    vues.add(id);
    if (!reste) return;
    for (const p of parSalle.get(id) ?? []) {
      if (chemin.includes(p.vers)) continue;
      const c = cadre(p.pts);
      if (!c) continue;
      const n = [Math.max(r[0], c[0]), Math.max(r[1], c[1]), Math.min(r[2], c[2]), Math.min(r[3], c[3])];
      if (n[0] < n[2] && n[1] < n[3]) suivre(p.vers, n, reste - 1, [...chemin, p.vers]);
    }
  }

  function depart(c) {
    for (const r of plan.rooms) if (c.x >= r.min[0] - 0.02 && c.x <= r.max[0] + 0.02 && c.z >= r.min[1] - 0.02 && c.z <= r.max[1] + 0.02) return [r.id];
    for (const p of plan.passages) if (c.x >= p.min[0] - 0.1 && c.x <= p.max[0] + 0.1 && c.z >= p.min[1] - 0.1 && c.z <= p.max[1] + 0.1) return p.entre;
    return ["ext"];
  }

  const dehors = groupes.ext.children.map((o) => [o, MURS.test(o.name)]);
  let jardin = true;
  const appliquer = () => {
    for (const [id, g] of Object.entries(groupes)) g.visible = tout || vues.has(id);
    if (groupes.ext.visible !== jardin) {
      jardin = groupes.ext.visible;
      for (const [o, mur] of dehors) o.visible = jardin || mur;
    }
    groupes.ext.visible ||= vues.has("murs");
  };

  return {
    vues,
    /** À appeler avant chaque rendu. */
    update(camera) {
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      vues.clear();
      for (const id of depart(camera.position)) suivre(id, [-1, -1, 1, 1], 4, [id]);
      appliquer();
    },
    /** Le soleil traverse tout le bâtiment : toutes les salles projettent leur ombre. */
    toutVoir(oui) { tout = oui; appliquer(); },
    /** Une salle seule : la pièce vue dans son miroir. */
    seulement(id) {
      vues.clear();
      vues.add(id);
      appliquer();
    },
    /** Une salle et ses voisines immédiates, pour la capture de ses reflets. */
    autour(id) {
      vues.clear();
      vues.add(id);
      for (const p of parSalle.get(id) ?? []) vues.add(p.vers);
      appliquer();
    },
  };
}
