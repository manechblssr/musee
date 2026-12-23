/**
 * Miroirs des toilettes.
 * La pièce est redessinée depuis l'œil du visiteur retourné derrière la glace, et recadrée sur la seule
 * partie visible du miroir : ni pixel ni meuble dessiné pour rien. Le visiteur s'y voit avec le
 * personnage choisi sur son billet.
 * Sur téléphone, ou dès que la carte graphique peine, la glace garde le reflet capturé de la salle.
 */
import * as THREE from "three";
import { glace } from "./matieres.js";

const SALLE = "wc";
const LARGEUR = 1280; // au-delà, le reflet coûterait plus cher que la pièce
const PRES = 0.03;

/** Glaces de la salle : plan, sens et coins, lus dans la géométrie. */
function lirePlans(maille) {
  const { index, attributes: { position } } = maille.geometry;
  const plans = new Map();
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const n = new THREE.Vector3(), u = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    p.forEach((v, k) => v.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(maille.matrixWorld));
    n.subVectors(p[1], p[0]).cross(u.subVectors(p[2], p[0]));
    const aire = n.length() / 2;
    if (aire < 0.05) continue; // chants du verre
    n.normalize();
    const cle = `${n.toArray().map((x) => x.toFixed(2))}|${n.dot(p[0]).toFixed(3)}`;
    const e = plans.get(cle) ?? plans.set(cle, { plan: new THREE.Plane().setFromNormalAndCoplanarPoint(n, p[0]), boite: new THREE.Box3() }).get(cle);
    p.forEach((v) => e.boite.expandByPoint(v));
  }
  return [...plans.values()].map(({ plan, boite: { min, max } }) => ({
    plan,
    centre: min.clone().lerp(max, 0.5),
    // les glaces sont verticales : la boîte est plate, quatre coins suffisent
    coins: [[min.x, min.y, min.z], [max.x, min.y, max.z], [max.x, max.y, max.z], [min.x, max.y, min.z]].map((c) => new THREE.Vector3(...c)),
  }));
}

/**
 * @param {{ renderer, scene, groupe: THREE.Group, visibilite, cacher: () => THREE.Object3D[], visiteurs }} o
 *   groupe : la salle aux miroirs ; cacher : effets à éteindre dans le reflet ; visiteurs : pour s'y voir soi-même.
 */
export function creerMiroir({ renderer, scene, groupe, visibilite, cacher, visiteurs }) {
  const mailles = [];
  groupe.updateWorldMatrix(true, true);
  groupe.traverse((o) => { if (o.isMesh && o.material?.name === "M_Miroir") mailles.push(o); });
  const faces = mailles.flatMap(lirePlans);
  if (!faces.length) return null;
  // les glaces pendent dos à dos sur la même cloison : leurs faces visibles s'en éloignent
  const milieu = faces.reduce((m, f) => m.add(f.centre), new THREE.Vector3()).divideScalar(faces.length);
  const plans = faces.filter((f) => f.plan.distanceToPoint(milieu) < 0);

  const vide = glace.uReflet.value;
  let toile = null;
  let actif = true;
  const taille = new THREE.Vector2();
  const vue = new THREE.PerspectiveCamera();
  vue.matrixAutoUpdate = vue.matrixWorldAutoUpdate = false;
  const oeil = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const pv = new THREE.Matrix4(), biais = new THREE.Matrix4();
  const coupe = new THREE.Plane(), c4 = new THREE.Vector4(), q = new THREE.Vector4();

  const eteindre = () => { glace.uRefletPlan.value.set(0, 0, 0, 1); return false; };

  /** La glace la plus proche qui regarde le visiteur. */
  function choisir(o) {
    let mieux = null, dist = Infinity;
    for (const g of plans) {
      const d = g.plan.distanceToPoint(o);
      if (d > 0.02 && d < dist) { dist = d; mieux = g; }
    }
    return mieux;
  }

  /** Rectangle écran (coordonnées de -1 à 1) couvert par la glace, coupée devant l'œil ; null si elle est hors champ. */
  function cadrer(coins) {
    const v = coins.map((c) => new THREE.Vector4(c.x, c.y, c.z, 1).applyMatrix4(pv));
    const r = [Infinity, Infinity, -Infinity, -Infinity];
    const voir = (p) => { r[0] = Math.min(r[0], p.x / p.w); r[1] = Math.min(r[1], p.y / p.w); r[2] = Math.max(r[2], p.x / p.w); r[3] = Math.max(r[3], p.y / p.w); };
    v.forEach((a, i) => {
      const b = v[(i + 1) % 4];
      if (a.w >= PRES) voir(a);
      if ((a.w >= PRES) !== (b.w >= PRES)) voir(a.clone().lerp(b, (PRES - a.w) / (b.w - a.w)));
    });
    const [mx, my] = [4 / taille.x, 4 / taille.y]; // deux pixels de marge
    const R = [Math.max(-1, r[0] - mx), Math.max(-1, r[1] - my), Math.min(1, r[2] + mx), Math.min(1, r[3] + my)];
    return R[2] - R[0] > 0.01 && R[3] - R[1] > 0.01 ? R : null;
  }

  return {
    /** Appels de dessin du dernier reflet, pour les mesures. */
    appels: 0,
    get actif() { return actif; },
    /** La carte graphique peine : la glace reprend le reflet capturé de la salle. */
    couper() { actif = false; this.liberer(); },
    /** Rend la mémoire quand on quitte la pièce. */
    liberer() {
      if (toile) {
        toile.dispose();
        toile = null;
        glace.uReflet.value = vide;
      }
      return eteindre();
    },
    /** À appeler juste avant le rendu de l'image. */
    rendre(camera, salle) {
      this.appels = 0;
      if (!actif || salle !== SALLE) return this.liberer();
      oeil.setFromMatrixPosition(camera.matrixWorld);
      const g = choisir(oeil);
      if (!g) return eteindre();
      const { normal: n, constant: d } = g.plan;

      // l'œil retourné : même image, vue de derrière la glace
      camera.matrixWorld.extractBasis(x, y, z);
      z.reflect(n);
      y.reflect(n);
      x.crossVectors(y, z);
      oeil.addScaledVector(n, -2 * g.plan.distanceToPoint(oeil));
      vue.matrixWorld.makeBasis(x, y, z).setPosition(oeil);
      vue.matrixWorldInverse.copy(vue.matrixWorld).invert();
      const P = vue.projectionMatrix.copy(camera.projectionMatrix).elements;
      P[8] *= -1;

      renderer.getDrawingBufferSize(taille);
      pv.multiplyMatrices(vue.projectionMatrix, vue.matrixWorldInverse);
      const r = cadrer(g.coins);
      if (!r) return eteindre();
      const [W, H] = [Math.min(LARGEUR, taille.x), Math.round(taille.y * Math.min(1, LARGEUR / taille.x))];
      if (!toile || toile.width !== W || toile.height !== H) {
        toile?.dispose();
        toile = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
        toile.scissorTest = true;
        glace.uReflet.value = toile.texture;
      }
      const w = Math.min(W, Math.ceil((r[2] - r[0]) / 2 * taille.x)), h = Math.min(H, Math.ceil((r[3] - r[1]) / 2 * taille.y));
      toile.viewport.set(0, 0, w, h);
      toile.scissor.set(0, 0, w, h);

      // recadrage sur la partie visible
      const sx = 2 / (r[2] - r[0]), sy = 2 / (r[3] - r[1]);
      P[0] *= sx; P[8] = P[8] * sx + (r[2] + r[0]) / (r[2] - r[0]);
      P[5] *= sy; P[9] = P[9] * sy + (r[3] + r[1]) / (r[3] - r[1]);
      const kx = w / W / 2, ky = h / H / 2;
      glace.uRefletVue.value.multiplyMatrices(vue.projectionMatrix, vue.matrixWorldInverse) // avant le plan de coupe, qui ne touche qu'à la profondeur
        .premultiply(biais.set(kx, 0, 0, kx, 0, ky, 0, ky, 0, 0, 0.5, 0.5, 0, 0, 0, 1));

      // plan de coupe couché sur la glace (Lengyel) : le mur derrière elle n'entre pas dans l'image
      coupe.copy(g.plan).applyMatrix4(vue.matrixWorldInverse);
      c4.set(coupe.normal.x, coupe.normal.y, coupe.normal.z, coupe.constant);
      q.set((Math.sign(c4.x) + P[8]) / P[0], (Math.sign(c4.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
      c4.multiplyScalar(2 / c4.dot(q));
      P[2] = c4.x; P[6] = c4.y; P[10] = c4.z + 1; P[14] = c4.w;
      vue.projectionMatrixInverse.copy(vue.projectionMatrix).invert();

      const caches = [...mailles, ...cacher()].filter((o) => o.visible);
      caches.forEach((o) => { o.visible = false; });
      visibilite.seulement(SALLE);
      visiteurs?.refleter(true);
      const ombres = renderer.shadowMap.needsUpdate; // l'ombre du bâtiment entier se calcule à l'image suivante
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(toile);
      renderer.render(scene, vue);
      this.appels = renderer.info.render.calls;
      renderer.setRenderTarget(null);
      renderer.shadowMap.needsUpdate = ombres;
      visiteurs?.refleter(false);
      caches.forEach((o) => { o.visible = true; });
      glace.uRefletPlan.value.set(n.x, n.y, n.z, d);
      return true;
    },
  };
}
