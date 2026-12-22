/**
 * Plan du musée, tracé depuis les obstacles réels de la visite. Trois usages :
 *  - petit plan du HUD (drawMiniMap) ;
 *  - grand plan de la touche M (drawMap, liste des salles en HTML à côté) ;
 *  - table d'orientation du Hall dans le décor (drawMap avec legend: true).
 */
import { L } from "../core/i18n.js";
import { rooms, roomOrder } from "../data/rooms.js";
import { FONT, INK } from "../core/canvas.js";

/** Passages ouverts entre les salles (coordonnées monde Three.js x, z) pour dessiner les baies. */
const DOORWAYS = [
  { x0: -2.0, z0: -8.4, x1: 2.0, z1: -8.0 },     // Hall <-> Grande Salle Rouge
  { x0: 8.0, z0: -2.0, x1: 8.4, z1: 2.0 },       // Hall <-> Salle d'exposition
  { x0: -8.4, z0: -2.0, x1: -8.0, z1: 2.0 },     // Hall <-> Boutique
  { x0: -21.65, z0: 6.0, x1: -20.55, z1: 6.4 },  // Boutique <-> Toilettes
  { x0: -2.1, z0: 7.85, x1: 2.1, z1: 8.35 },     // Entrée principale (sud)
];

function computeBounds(plan) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const r of plan.rooms) {
    x0 = Math.min(x0, r.min[0]); x1 = Math.max(x1, r.max[0]);
    z0 = Math.min(z0, r.min[1]); z1 = Math.max(z1, r.max[1]);
  }
  return { x0, x1, z0, z1 };
}

/** Repère clair, pour un visiteur posé sur une salle peinte en bordeaux. */
export const REPERE_CLAIR = { corps: "#FFFDF8", bord: "#2B1B17", cone: "250, 245, 236" };
export function drawPlayerMarker(ctx, vx, vy, yaw, r, { corps = INK.accent, bord = "#FFFDF8", cone = "107, 30, 46" } = {}) {
  ctx.save();
  ctx.translate(vx, vy);
  ctx.rotate(-yaw);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 5);
  g.addColorStop(0, `rgba(${cone}, .5)`);
  g.addColorStop(1, `rgba(${cone}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r * 5, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = corps;
  ctx.strokeStyle = bord;
  ctx.lineWidth = Math.max(1.5, r * 0.36);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawArtMarkers(ctx, plan, px, py, visited, radius) {
  const seen = visited instanceof Set ? visited : new Set(visited ?? []);
  const items = [];
  for (const a of plan.art ?? []) {
    // léger décalage vers l'intérieur de la salle pour ne pas coller sur le trait du mur
    const mx = px(a.center[0] + (a.normal?.[0] ?? 0) * 0.8);
    const my = py(a.center[2] + (a.normal?.[2] ?? 0) * 0.8);
    const done = seen.has(a.id);
    items.push({ id: a.id, x: mx, y: my, done });
  }
  // point clé pour la Galerie d'exposition (contre le mur est, sans chevaucher l'intitulé centré)
  const expoDone = [...seen].some((id) => String(id).startsWith("g:"));
  items.push({ id: "expo-salon", x: px(23.1), y: py(-1.0), done: expoDone });

  for (const m of items) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(m.x, m.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = m.done ? "#6F9A76" : "#C9A24B";
    ctx.fill();
    ctx.strokeStyle = m.done ? "#FFFDF8" : "#2B1B17";
    ctx.lineWidth = Math.max(1.2, radius * 0.28);
    ctx.stroke();
    if (m.done && radius >= 5) {
      ctx.strokeStyle = "#FFFDF8";
      ctx.lineWidth = Math.max(1.4, radius * 0.3);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(m.x - radius * 0.38, m.y + radius * 0.05);
      ctx.lineTo(m.x - radius * 0.08, m.y + radius * 0.36);
      ctx.lineTo(m.x + radius * 0.42, m.y - radius * 0.32);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Petit plan du HUD, imprimé en crème sur le carton bordeaux du billet : murs pleins, salle courante
 * éclairée, œuvres vues cochées en crème, œuvres à voir en laiton.
 */
export function drawMiniMap(ctx, W, H, plan, { player, currentRoom, visited } = {}) {
  ctx.clearRect(0, 0, W, H);
  const { x0, x1, z0, z1 } = computeBounds(plan);
  const pad = Math.min(W, H) * 0.06;
  const s = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0));
  const ox = (W - (x1 - x0) * s) / 2;
  const oy = (H - (z1 - z0) * s) / 2;
  const px = (x) => ox + (x - x0) * s;
  const py = (z) => oy + (z - z0) * s;

  for (const r of plan.rooms) {
    const active = currentRoom === r.id;
    ctx.fillStyle = active ? "rgba(250, 245, 236, .26)" : "rgba(43, 27, 23, .24)";
    ctx.fillRect(px(r.min[0]), py(r.min[1]), (r.max[0] - r.min[0]) * s, (r.max[1] - r.min[1]) * s);
  }
  // murs d'un seul trait, puis baies effacées
  ctx.strokeStyle = "#FAF5EC";
  ctx.lineWidth = Math.max(1.6, s * 0.4);
  for (const r of plan.rooms) ctx.strokeRect(px(r.min[0]), py(r.min[1]), (r.max[0] - r.min[0]) * s, (r.max[1] - r.min[1]) * s);
  for (const d of DOORWAYS) {
    const m = s * 0.35;
    const vertical = d.x1 - d.x0 < d.z1 - d.z0;
    const x = px(d.x0) - (vertical ? m : 0), y = py(d.z0) - (vertical ? 0 : m);
    const w = (d.x1 - d.x0) * s + (vertical ? m * 2 : 0), h = (d.z1 - d.z0) * s + (vertical ? 0 : m * 2);
    ctx.clearRect(x, y, w, h);
    ctx.fillStyle = "rgba(250, 245, 236, .14)";
    ctx.fillRect(x, y, w, h);
  }

  const vues = visited instanceof Set ? visited : new Set(visited ?? []);
  const points = (plan.art ?? []).map((a) => [a.center[0] + (a.normal?.[0] ?? 0) * 0.8, a.center[2] + (a.normal?.[2] ?? 0) * 0.8, vues.has(a.id)]);
  points.push([23.1, -1.0, [...vues].some((id) => String(id).startsWith("g:"))]);
  const rp = Math.max(2.6, s * 0.42);
  for (const [x, z, vue] of points) {
    ctx.beginPath();
    ctx.arc(px(x), py(z), rp, 0, Math.PI * 2);
    ctx.fillStyle = vue ? "rgba(250, 245, 236, .5)" : "#C9A24B";
    ctx.fill();
  }
  if (player) drawPlayerMarker(ctx, px(player.x), py(player.z), player.yaw, Math.max(5, s * 0.66), REPERE_CLAIR);
}

/** Sols du grand plan, dans la teinte de chaque salle. */
const SOLS = { hall: "#F6EEDF", rouge: "#EED6D3", expo: "#E2D3C3", boutique: "#F1E1BF", wc: "#E6E8DA" };

/**
 * Grand plan du musée (touche M et table d'orientation du Hall) : murs pleins et mobilier tirés des
 * obstacles réels de la visite, pas d'un dessin à part. Ce qui est sur le plan est là dans la salle.
 * @returns {Array<{id:string,x:number,y:number,w:number,h:number}>} zones cliquables, avec `repere` :
 *   où tombe un point du musée sur ce plan, et le rayon du repère du visiteur à cette échelle
 */
export function drawMap(ctx, W, H, plan, o = {}) {
  const regions = [];
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#FAF5EC";
  ctx.fillRect(0, 0, W, H);

  const pad = Math.min(W, H) * (o.legend ? 0.065 : 0.03);
  const legendW = o.legend ? W * 0.37 : 0;
  const topOffset = o.legend ? pad * 1.7 : pad;
  const bas = o.legend ? pad * 1.5 : pad; // la tringle de la table cache le bord bas du plan
  const area = { x: pad, y: topOffset, w: W - legendW - pad * 2, h: H - topOffset - bas };
  const { x0, x1, z0, z1 } = computeBounds(plan);
  const s = Math.min(area.w / (x1 - x0), area.h / (z1 - z0));
  const ox = area.x + (area.w - (x1 - x0) * s) / 2;
  const oy = area.y + (area.h - (z1 - z0) * s) / 2;
  const px = (x) => ox + (x - x0) * s;
  const py = (z) => oy + (z - z0) * s;
  const boite = (a, b, c, d) => [px(a), py(b), (c - a) * s, (d - b) * s];
  const chaude = (id) => o.toutes || o.hover === id || (!o.hover && o.currentRoom === id);

  if (o.legend) {
    ctx.fillStyle = INK.accent;
    ctx.font = `700 ${Math.round(H * 0.06)}px ${FONT.display}`;
    ctx.textAlign = "left";
    ctx.fillText(L("Plan du musée", "Museum plan"), pad, pad * 1.15);
  }

  // 1. Sols ; la salle survolée, ou celle où l'on est, prend le bordeaux des cartels
  for (const r of plan.rooms) {
    const b = boite(r.min[0], r.min[1], r.max[0], r.max[1]);
    ctx.fillStyle = chaude(r.id) ? INK.accent : SOLS[r.id] ?? "#FFFDF8";
    ctx.fillRect(...b);
    regions.push({ id: r.id, x: b[0], y: b[1], w: b[2], h: b[3] });
  }

  // 2. Murs pleins, puis mobilier au trait
  const salleDe = (x, z) => plan.rooms.find((r) => x >= r.min[0] && x <= r.max[0] && z >= r.min[1] && z <= r.max[1])?.id;
  ctx.lineWidth = Math.max(1, s * 0.07);
  for (const [a, b, c, d] of plan.colliders ?? []) {
    if (a === -2.1 && c === 2.1) continue; // vantaux de l'entrée, ouverts sur le plan
    const ep = Math.min(c - a, d - b);
    const lg = Math.max(c - a, d - b);
    if (ep <= 0.205 && lg > 0.6) {
      const m = Math.max(0, (Math.max(3, s * 0.42) / s - ep) / 2); // épaisseur lisible à petite échelle
      ctx.fillStyle = INK.text;
      ctx.fillRect(...boite(a - m, b - m, c + m, d + m));
    } else if (!o.legend && lg > 0.5 && ep > 0.28) {
      const clair = chaude(salleDe((a + c) / 2, (b + d) / 2));
      ctx.strokeStyle = clair ? "rgba(250, 245, 236, .55)" : "rgba(43, 27, 23, .42)";
      if (Math.abs((c - a) - (d - b)) < 0.05) {
        ctx.beginPath();
        ctx.arc(px((a + c) / 2), py((b + d) / 2), (ep / 2) * s, 0, Math.PI * 2);
        ctx.stroke();
      } else ctx.strokeRect(...boite(a, b, c, d));
    }
  }

  // 3. Numéro et nom de chaque salle
  const mots = {
    hall: ["Hall"],
    rouge: L(["Grande", "Salle Rouge"], ["Great", "Red Gallery"]),
    expo: L(["Exposition"], ["Exhibition"]),
    boutique: L(["Boutique"], ["Shop"]),
    wc: L(["Toilettes"], ["Restrooms"]),
  };
  ctx.textAlign = "center";
  for (const r of plan.rooms) {
    // aux toilettes, une cloison passe au milieu : le nom se range côté Messieurs, le plus large des deux
    const cx = px(r.id === "wc" ? -25.15 : (r.min[0] + r.max[0]) / 2);
    const cy = py(r.id === "wc" ? 12.7 : (r.min[1] + r.max[1]) / 2);
    const lignes = mots[r.id] ?? [r.name];
    const petit = r.id === "wc" ? 0.84 : 1;
    const fs = s * (o.legend ? 2.1 : 1.72) * petit;
    const num = s * 3.4 * petit;
    const clair = chaude(r.id);
    let y = cy - (num * 0.8 + lignes.length * fs * 1.15) / 2 + num * 0.72;
    // halo de la couleur du sol : le nom reste net au-dessus du mobilier
    ctx.lineJoin = "round";
    ctx.strokeStyle = clair ? INK.accent : SOLS[r.id] ?? "#FFFDF8";
    ctx.lineWidth = s * 0.7;
    const ecrire = (t, yy) => { ctx.strokeText(t, cx, yy); ctx.fillText(t, cx, yy); };
    ctx.font = `700 ${Math.round(num)}px ${FONT.display}`;
    ctx.fillStyle = clair ? "#E3C27A" : INK.accent;
    ecrire(String(rooms[r.id].key), y);
    ctx.font = `700 ${Math.round(fs)}px ${FONT.display}`;
    ctx.fillStyle = clair ? "#FFFDF8" : INK.text;
    for (const l of lignes) { y += fs * 1.15; ecrire(l, y); }
  }

  // 4. Entrée : les marches du perron, au sud du Hall
  ctx.fillStyle = INK.text;
  for (let i = 0; i < 3; i++) ctx.fillRect(px(-2.6 - i * 0.5), py(9.1 + i * 0.75), (5.2 + i) * s, Math.max(1, s * 0.1));
  ctx.font = `600 ${Math.round(s * (o.legend ? 1.5 : 1.25))}px ${FONT.body}`;
  ctx.fillText(L("Entrée", "Entrance"), px(0), py(12.7));

  // 5. Œuvres clés
  drawArtMarkers(ctx, plan, px, py, o.visited, Math.max(6, s * 0.62));

  // 6. Nord et échelle, sous la salle d'exposition
  if (!o.legend) {
    const ex = px(14.4);
    const ey = py(13.6);
    ctx.fillStyle = INK.text;
    ctx.fillRect(ex, ey, 10 * s, Math.max(2, s * 0.12));
    for (const m of [0, 5, 10]) ctx.fillRect(ex + m * s - 1, ey - s * 0.5, 2, s * 0.5);
    ctx.font = `500 ${Math.round(s * 1.15)}px ${FONT.body}`;
    ctx.textAlign = "left";
    ctx.fillText("10 m", ex, ey + s * 1.5);
    ctx.fillText(L("Le nord est en haut", "North is up"), ex, ey - s * 1.05);
  }

  // 7. Le visiteur
  regions.repere = { px, py, rayon: Math.max(6.5, s * 0.75) };
  if (o.player) {
    const { x, z, yaw } = o.player;
    drawPlayerMarker(ctx, px(x), py(z), yaw, regions.repere.rayon, chaude(salleDe(x, z)) ? REPERE_CLAIR : undefined);
  }

  // 8. Liste des salles, sur la table du Hall seulement
  if (o.legend) {
    const lx = W - legendW;
    const lw = legendW - pad;
    let ly = topOffset;
    ctx.textAlign = "left";
    ctx.fillStyle = INK.muted;
    ctx.font = `500 ${Math.round(H * 0.03)}px ${FONT.body}`;
    ctx.fillText(L("Touchez une salle pour y aller", "Pick a room to go there"), lx, ly);
    ly += H * 0.035;
    const rowH = (H - ly - bas) / roomOrder.length;
    roomOrder.forEach((id) => {
      const meta = rooms[id];
      const hot = chaude(id);
      const ligne = { x: lx - rowH * 0.12, y: ly + rowH * 0.04, w: lw + rowH * 0.12, h: rowH * 0.88 };
      if (hot) { ctx.fillStyle = INK.accent; ctx.fillRect(ligne.x, ligne.y, ligne.w, ligne.h); }
      ctx.fillStyle = "#E6DACB";
      ctx.fillRect(lx, ly + rowH * 0.94, lw, 1.5);
      ctx.fillStyle = hot ? "#E3C27A" : INK.accent;
      ctx.font = `700 ${Math.round(rowH * 0.5)}px ${FONT.display}`;
      ctx.fillText(String(meta.key), lx, ly + rowH * 0.66);
      ctx.fillStyle = hot ? "#FFFDF8" : INK.text;
      ctx.font = `700 ${Math.round(rowH * 0.27)}px ${FONT.display}`;
      ctx.fillText(meta.name, lx + rowH * 0.56, ly + rowH * 0.44);
      ctx.fillStyle = hot ? "#F3E9DC" : INK.muted;
      ctx.font = `400 ${Math.round(rowH * 0.18)}px ${FONT.body}`;
      ctx.fillText(meta.subtitle, lx + rowH * 0.56, ly + rowH * 0.72, lw - rowH * 0.6);
      regions.push({ id, ...ligne });
      ly += rowH;
    });
  }
  return regions;
}

export function regionAt(regions, x, y) {
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
  }
  return null;
}
