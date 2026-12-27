/**
 * Salle d'exposition : accrochage tiré au sort à chaque visite parmi les œuvres de manech-galerie.
 *
 * Blender n'exporte que les plages de mur libres (plan.salon.spans). Ici :
 * 1. on tire un sous-ensemble mélangé des 55 œuvres (dessins et peintures) ;
 * 2. on les répartit sur les plages au prorata de leur surface, en rangées justifiées
 *    (la hauteur de chaque rangée suit le ratio largeur/hauteur exact de chaque image) ;
 * 3. on fabrique les cadres à la mesure de chaque œuvre (profil en gradins : bande extérieure,
 *    doucine, filet d'or), dorés pour les peintures, bois sombre à filet d'or pour les dessins ;
 * 4. toutes les toiles partagent un atlas (un seul appel de rendu), rempli à mesure que les images arrivent.
 * Chaque œuvre garde l'adresse exacte de sa page sur la galerie (dessin/<slug>/ ou peinture/<slug>/).
 */
import * as THREE from "three";
import { LITE } from "../core/device.js";
import { toileFinie } from "../core/canvas.js";
import { chargerImage } from "../core/reseau.js";
import { eclairer, matiereEnMetres } from "./matieres.js";

const ATLAS = LITE ? 2048 : 4096; // téléphone : atlas de 2048 px (16 Mo au lieu de 64)
const GAP = 0.34;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Rangées justifiées : chaque rangée remplit la largeur W sans déformer les œuvres. */
function justify(ratios, W, H, hmax = 1.75) {
  const n = ratios.length;
  let best = null;
  for (let r = 1; r <= Math.min(4, n); r++) {
    const total = ratios.reduce((a, b) => a + b, 0);
    const rows = [];
    let cur = [];
    let acc = 0;
    ratios.forEach((q, i) => {
      cur.push(i);
      acc += q;
      if (rows.length < r - 1 && acc >= (total * (rows.length + 1)) / r && n - i - 1 >= r - rows.length - 1) {
        rows.push(cur);
        cur = [];
      }
    });
    if (cur.length) rows.push(cur);
    const hs = rows.map((rw) => Math.min(hmax, (W - GAP * (rw.length - 1)) / rw.reduce((a, i) => a + ratios[i], 0)));
    const tot = hs.reduce((a, b) => a + b, 0) + GAP * (rows.length - 1);
    const k = tot > 0 ? Math.min(1, H / tot) : 1;
    const score = (tot * k) / H - 0.04 * Math.abs(rows.length - 2);
    if (!best || score > best.score) best = { score, rows: rows.map((rw, i) => ({ idx: rw, h: hs[i] * k })) };
  }
  return best.rows;
}

/** Choix et placement : renvoie [{ work, span, u, v, w, h }] (u le long du mur, v hauteur, au centre). */
function hang(works, spans) {
  const pool = shuffle([...works]);
  const count = Math.max(24, Math.round(pool.length * (0.68 + Math.random() * 0.24)));
  const chosen = pool.slice(0, count);
  const areas = spans.map((s) => s.length * (s.z1 - s.z0));
  const sum = areas.reduce((a, b) => a + b, 0);
  const quota = areas.map((a) => (chosen.length * a) / sum);
  const counts = quota.map(Math.floor);
  [...quota.keys()].sort((a, b) => quota[b] - counts[b] - (quota[a] - counts[a])).slice(0, chosen.length - counts.reduce((a, b) => a + b, 0)).forEach((i) => counts[i]++);
  const out = [];
  let wi = 0;
  spans.forEach((span, si) => {
    const group = chosen.slice(wi, wi + counts[si]);
    wi += counts[si];
    if (!group.length) return;
    const ratios = group.map((w) => w.w / w.h);
    const W = span.length - 0.3;
    const H = span.z1 - span.z0 - 0.2;
    const rows = justify(ratios, W, H);
    const block = rows.reduce((a, r) => a + r.h, 0) + GAP * (rows.length - 1);
    let v = (span.z0 + span.z1) / 2 + block / 2;
    for (const row of rows) {
      const rowW = row.idx.reduce((a, i) => a + ratios[i] * row.h, 0) + GAP * (row.idx.length - 1);
      let u = span.length / 2 - rowW / 2;
      for (const i of row.idx) {
        const w = ratios[i] * row.h;
        out.push({ work: group[i], span, u: u + w / 2, v: v - row.h / 2, w, h: row.h });
        u += w + GAP;
      }
      v -= row.h + GAP;
    }
  });
  return out;
}

/** Rangement des toiles dans l'atlas (rangées), résolution par mètre la plus haute qui tienne. */
function pack(sizes) {
  let ppm = Math.min(560, Math.sqrt((0.78 * ATLAS * ATLAS) / sizes.reduce((a, [w, h]) => a + w * h, 0)));
  for (;;) {
    const order = [...sizes.keys()].sort((a, b) => sizes[b][1] - sizes[a][1]);
    const cells = [];
    let x = 0, y = 0, row = 0, ok = true;
    for (const i of order) {
      const pw = Math.max(8, Math.floor(sizes[i][0] * ppm));
      const ph = Math.max(8, Math.floor(sizes[i][1] * ppm));
      if (x + pw > ATLAS) { x = 0; y += row + 2; row = 0; }
      if (y + ph > ATLAS) { ok = false; break; }
      cells[i] = [x, y, pw, ph];
      x += pw + 2;
      row = Math.max(row, ph);
    }
    if (ok) return cells;
    ppm *= 0.95;
  }
}

/** Coordonnées, dans l'atlas de lumière de la salle, du point du mur situé derrière `p`. */
function lumiereDuMur(span, p) {
  const [u0, v0, du, dv, eu, ev] = span.lum ?? [0, 0, 0, 0, 0, 0];
  const a = p.clone().sub(span.O).dot(span.D), z = p.y - span.O.y - span.z0;
  return [u0 + du * a + eu * z, v0 + dv * a + ev * z];
}

/** Accumulateur de pavés orientés sur un mur (u le long, v vertical, n vers la salle). */
function boxSink() {
  const pos = [], nor = [], uv = [], uv1 = [];
  let span = null;
  const quad = (a, b, c, d, n) => {
    for (const p of [a, b, c, a, c, d]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
    // UV en mètres le long de la baguette (le fil du bois et la patine gardent leur échelle) ;
    // second jeu d'UV : lumière cuite du mur derrière le cadre
    const l = a.distanceTo(b), h = a.distanceTo(d), couche = l >= h;
    for (const t of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) uv.push(couche ? t[0] * l : t[1] * h, couche ? t[1] * h : t[0] * l);
    for (const p of [a, b, c, a, c, d]) uv1.push(...lumiereDuMur(span, p));
  };
  return {
    box(mur, u0, u1, v0, v1, n0, n1) {
      span = mur;
      const O = span.O, D = span.D, N = span.N, Y = new THREE.Vector3(0, 1, 0);
      const P = (u, v, n) => O.clone().addScaledVector(D, u).addScaledVector(Y, v).addScaledVector(N, n);
      const c = [P(u0, v0, n1), P(u1, v0, n1), P(u1, v1, n1), P(u0, v1, n1), P(u0, v0, n0), P(u1, v0, n0), P(u1, v1, n0), P(u0, v1, n0)];
      // sens des faces selon l'orientation du repère (mur gauche/droit)
      const flip = D.clone().cross(Y).dot(N) < 0;
      const f = (a, b, cc, d, n) => (flip ? quad(d, cc, b, a, n) : quad(a, b, cc, d, n));
      f(c[0], c[1], c[2], c[3], N);                          // face avant
      f(c[1], c[5], c[6], c[2], D);                          // côté droit
      f(c[4], c[0], c[3], c[7], D.clone().negate());          // côté gauche
      f(c[3], c[2], c[6], c[7], Y);                          // dessus
      f(c[4], c[5], c[1], c[0], Y.clone().negate());          // dessous
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute("uv1", new THREE.Float32BufferAttribute(uv1, 2));
      return g;
    },
  };
}

/** Cadre à gradins autour d'une œuvre de w × h centrée en (u, v). */
function frame(sink, fillet, span, u, v, w, h, painting) {
  const t = Math.min(0.15, Math.max(0.07, 0.05 + 0.045 * Math.min(w, h)));
  const steps = painting
    ? [[t, 0.0, 0.05], [t * 0.7, 0.0, 0.075], [t * 0.35, 0.0, 0.095]]
    : [[t * 0.75, 0.0, 0.04], [t * 0.45, 0.0, 0.055]];
  for (const [band, n0, n1] of steps) {
    const x0 = u - w / 2, x1 = u + w / 2, y0 = v - h / 2, y1 = v + h / 2;
    sink.box(span, x0 - band, x1 + band, y1, y1 + band, n0, n1);
    sink.box(span, x0 - band, x1 + band, y0 - band, y0, n0, n1);
    sink.box(span, x0 - band, x0, y0, y1, n0, n1);
    sink.box(span, x1, x1 + band, y0, y1, n0, n1);
  }
  // filet d'or au ras de l'œuvre
  const e = 0.012;
  const x0 = u - w / 2, x1 = u + w / 2, y0 = v - h / 2, y1 = v + h / 2;
  fillet.box(span, x0 - e, x1 + e, y1, y1 + e, 0, 0.03);
  fillet.box(span, x0 - e, x1 + e, y0 - e, y0, 0, 0.03);
  fillet.box(span, x0 - e, x0, y0, y1, 0, 0.03);
  fillet.box(span, x1, x1 + e, y0, y1, 0, 0.03);
}

/**
 * Construit l'accrochage. Renvoie { group, mesh, works, workAt(uv) } ; l'atlas se remplit en arrière-plan.
 */
export function buildGallery(plan, catalog) {
  const base = plan.salon?.galerie ?? "https://galerie.manech.fun/";
  const spans = (plan.salon?.spans ?? []).map((s) => ({
    ...s,
    O: new THREE.Vector3(...s.origin),
    D: new THREE.Vector3(...s.dir).normalize(),
    N: new THREE.Vector3(...s.normal).normalize(),
  }));
  const group = new THREE.Group();
  group.name = "GALERIE";
  if (!spans.length || !catalog?.length) return { group, mesh: null, works: [], workAt: () => null };

  const placed = hang(catalog, spans);
  const cells = pack(placed.map((p) => [p.w, p.h]));
  const gold = boxSink(), wood = boxSink(), fillet = boxSink();
  const pos = [], nor = [], uv = [], uv1 = [];
  const works = [];
  placed.forEach((p, i) => {
    const { span, u, v, w, h, work } = p;
    const painting = work.kind === "peinture";
    frame(painting ? gold : wood, fillet, span, u, v, w, h, painting);
    // toile : un quad juste devant le mur, UV dans sa cellule de l'atlas
    const [cx, cy, cw, ch] = cells[i];
    const Y = new THREE.Vector3(0, 1, 0);
    const P = (du, dv) => span.O.clone().addScaledVector(span.D, u + du).addScaledVector(Y, v + dv).addScaledVector(span.N, 0.012);
    const a = P(-w / 2, -h / 2), b = P(w / 2, -h / 2), c = P(w / 2, h / 2), d = P(-w / 2, h / 2);
    const flip = span.D.clone().cross(Y).dot(span.N) < 0;
    const U = (x) => x / ATLAS, V = (y) => 1 - y / ATLAS;
    // murs sud et est : l'axe du mur (D) va vers la gauche du visiteur ; on retourne l'image
    // horizontalement pour qu'elle se lise à l'endroit (sinon dessins et signatures en miroir)
    const [ul, ur] = flip ? [U(cx + cw), U(cx)] : [U(cx), U(cx + cw)];
    const ta = [ul, V(cy + ch)], tb = [ur, V(cy + ch)], tc = [ur, V(cy)], td = [ul, V(cy)];
    const tri = flip ? [[a, ta], [c, tc], [b, tb], [a, ta], [d, td], [c, tc]] : [[a, ta], [b, tb], [c, tc], [a, ta], [c, tc], [d, td]];
    for (const [pt, t] of tri) { pos.push(pt.x, pt.y, pt.z); nor.push(span.N.x, span.N.y, span.N.z); uv.push(t[0], t[1]); uv1.push(...lumiereDuMur(span, pt)); }
    const mid = P(0, 0);
    works.push({
      ...work,
      id: `g:${work.slug}`,
      center: [mid.x, mid.y, mid.z],
      normal: [span.N.x, span.N.y, span.N.z],
      width: w,
      height: h,
      cell: cells[i],
      url: base + (work.lien ?? `${work.kind}/${encodeURIComponent(work.slug)}/index.html`),
    });
  });

  const carte = (m) => eclairer(m, { mode: "carte", salle: "expo", nr: Boolean(m.normalMap) });
  const goldMat = carte(matiereEnMetres("M_Gold", plan));
  const woodMat = carte(matiereEnMetres("M_WoodDark", plan, { color: "#C9B7A8" }));
  for (const [sink, mat] of [[gold, goldMat], [wood, woodMat], [fillet, goldMat]]) {
    const m = new THREE.Mesh(sink.geometry(), mat);
    m.castShadow = false;
    m.receiveShadow = true;
    group.add(m);
  }

  // atlas des œuvres : apprêt pendant le chargement, puis chaque image dans sa cellule
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#2B1B17";
  ctx.fillRect(0, 0, ATLAS, ATLAS);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  works.forEach((wk) => {
    const [x, y, w, h] = wk.cell;
    ctx.fillStyle = wk.kind === "peinture" ? "#3E2628" : "#F3EBDD";
    ctx.fillRect(x, y, w, h);
  });
  let pending = works.length;
  for (const wk of works) {
    chargerImage(`assets/galerie/${wk.slug}.webp`).then((img) => {
      const [x, y, w, h] = wk.cell;
      ctx.drawImage(img, x, y, w, h);
      ctx.fillStyle = wk.kind === "peinture" ? "rgba(201,162,75,0.06)" : "rgba(233,220,194,0.08)";
      ctx.fillRect(x, y, w, h);
    }, () => { /* l'apprêt reste */ }).then(() => {
      if (--pending === 0) toileFinie(tex);
      else if (pending % 5 === 0) tex.needsUpdate = true;
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("uv1", new THREE.Float32BufferAttribute(uv1, 2));
  const mesh = new THREE.Mesh(g, eclairer(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, envMapIntensity: 0.6, emissive: "#FFFFFF", emissiveMap: tex, emissiveIntensity: 0.03 }), { mode: "carte", salle: "expo" }));
  mesh.name = "GALERIE_toiles";
  mesh.userData.baseEmissive = 0.03;
  mesh.userData.noGlow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const workAt = (uvp) => {
    const px = uvp.x * ATLAS, py = (1 - uvp.y) * ATLAS;
    return works.find((w) => px >= w.cell[0] && px <= w.cell[0] + w.cell[2] && py >= w.cell[1] && py <= w.cell[1] + w.cell[3]) ?? null;
  };
  return { group, mesh, works, workAt };
}
