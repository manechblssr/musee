/**
 * Plan architectural du musée (style galerie d'art / papier albâtre).
 * Trois usages :
 *  - Mini-carte temps réel dans le HUD (drawMiniMap)
 *  - Grand plan interactif (touche M, drawMap sans légende interne : index HTML à côté)
 *  - Table d'orientation du Hall dans le décor 3D (drawMap avec legend: true)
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

function drawPlayerMarker(ctx, vx, vy, yaw, r) {
  ctx.save();
  ctx.translate(vx, vy);
  ctx.rotate(-yaw);
  const cone = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 4.4);
  cone.addColorStop(0, "rgba(107, 30, 46, .34)");
  cone.addColorStop(1, "rgba(107, 30, 46, 0)");
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r * 4.4, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = INK.accent;
  ctx.strokeStyle = "#FFFDF8";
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
 * Mini-carte architecturale minimaliste pour le coin du HUD.
 */
export function drawMiniMap(ctx, W, H, plan, { player, currentRoom, visited } = {}) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#FAF5EC";
  ctx.fillRect(0, 0, W, H);

  const { x0, x1, z0, z1 } = computeBounds(plan);
  const pad = Math.min(W, H) * 0.1;
  const s = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0));
  const ox = (W - (x1 - x0) * s) / 2;
  const oy = (H - (z1 - z0) * s) / 2;
  const px = (x) => ox + (x - x0) * s;
  const py = (z) => oy + (z - z0) * s;

  // Remplissage des pièces
  for (const r of plan.rooms) {
    const rx = px(r.min[0]);
    const ry = py(r.min[1]);
    const rw = (r.max[0] - r.min[0]) * s;
    const rh = (r.max[1] - r.min[1]) * s;
    const active = currentRoom === r.id;
    ctx.fillStyle = active ? "#F5E7E7" : "#FFFDF8";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = active ? "#6B1E2E" : "#2B1B17";
    ctx.lineWidth = active ? 2 : 1.3;
    ctx.strokeRect(rx, ry, rw, rh);
  }

  // Passages ouverts (efface la cloison entre pièces communicantes)
  ctx.fillStyle = "#FFFDF8";
  for (const d of DOORWAYS) {
    ctx.fillRect(px(d.x0), py(d.z0), Math.max(3, (d.x1 - d.x0) * s), Math.max(3, (d.z1 - d.z0) * s));
  }

  // Points d'œuvres clés
  drawArtMarkers(ctx, plan, px, py, visited, Math.max(3.2, s * 0.55));

  // Visiteur
  if (player) {
    drawPlayerMarker(ctx, px(player.x), py(player.z), player.yaw, Math.max(4.5, s * 0.72));
  }
}

/**
 * Grand plan architectural interactif (modale M + table d'orientation du Hall).
 * @returns {Array<{id:string,x:number,y:number,w:number,h:number}>} zones cliquables
 */
export function drawMap(ctx, W, H, plan, o = {}) {
  const regions = [];
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#FAF5EC";
  ctx.fillRect(0, 0, W, H);

  // Grille architecturale ultra-discrète
  const gridStep = Math.round(Math.min(W, H) / 18);
  ctx.strokeStyle = "rgba(230, 218, 203, .55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = gridStep; gx < W; gx += gridStep) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
  for (let gy = gridStep; gy < H; gy += gridStep) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
  ctx.stroke();

  const pad = Math.min(W, H) * 0.065;
  const legendW = o.legend ? W * 0.37 : 0;
  const topOffset = o.legend ? pad * 1.45 : pad * 0.9;
  const area = { x: pad, y: topOffset, w: W - legendW - pad * 2, h: H - topOffset - pad };

  const { x0, x1, z0, z1 } = computeBounds(plan);
  const s = Math.min(area.w / (x1 - x0), area.h / (z1 - z0));
  const ox = area.x + (area.w - (x1 - x0) * s) / 2;
  const oy = area.y + (area.h - (z1 - z0) * s) / 2;
  const px = (x) => ox + (x - x0) * s;
  const py = (z) => oy + (z - z0) * s;

  if (o.legend) {
    ctx.fillStyle = INK.text;
    ctx.font = `700 ${Math.round(H * 0.055)}px ${FONT.display}`;
    ctx.textAlign = "left";
    ctx.fillText(L("Plan du musée", "Museum plan"), pad, pad * 1.05);
  }

  const unit = Math.max(1, s * 0.25);

  // 1. Emprises des salles
  for (const r of plan.rooms) {
    const rx = px(r.min[0]);
    const ry = py(r.min[1]);
    const rw = (r.max[0] - r.min[0]) * s;
    const rh = (r.max[1] - r.min[1]) * s;
    const hot = o.hover === r.id;
    const current = o.currentRoom === r.id;

    ctx.fillStyle = hot ? "#F5E7E7" : current ? "#FBF3F3" : "#FFFDF8";
    ctx.fillRect(rx, ry, rw, rh);

    if (hot) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();
      ctx.strokeStyle = "rgba(107, 30, 46, .14)";
      ctx.lineWidth = Math.max(1, unit * 0.55);
      for (let d = -rh; d < rw; d += unit * 5.5) {
        ctx.beginPath();
        ctx.moveTo(rx + d, ry + rh);
        ctx.lineTo(rx + d + rh, ry);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.strokeStyle = hot || current ? INK.accent : INK.text;
    ctx.lineWidth = Math.max(1.5, unit * (hot || current ? 1.5 : 1.05));
    ctx.strokeRect(rx, ry, rw, rh);
    regions.push({ id: r.id, x: rx, y: ry, w: rw, h: rh });
  }

  // 2. Passages architecturaux ouverts
  ctx.fillStyle = "#FFFDF8";
  for (const d of DOORWAYS) {
    ctx.fillRect(px(d.x0), py(d.z0), Math.max(4, (d.x1 - d.x0) * s), Math.max(4, (d.z1 - d.z0) * s));
  }

  // 3. Numéros et intitulés de salles
  for (const r of plan.rooms) {
    const meta = rooms[r.id];
    const rx = px(r.min[0]);
    const ry = py(r.min[1]);
    const rw = (r.max[0] - r.min[0]) * s;
    const rh = (r.max[1] - r.min[1]) * s;
    const hot = o.hover === r.id;
    const current = o.currentRoom === r.id;

    // Numéro discret en coin haut gauche (Space Mono)
    const badgeSize = Math.max(18, Math.min(28, unit * 7.5));
    ctx.fillStyle = hot || current ? INK.accent : "#F3EBDD";
    ctx.fillRect(rx + 6, ry + 6, badgeSize, badgeSize * 0.85);
    ctx.fillStyle = hot || current ? "#FFFDF8" : INK.accent;
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(badgeSize * 0.52)}px ${FONT.mono}`;
    ctx.fillText(`0${meta.key}`, rx + 6 + badgeSize / 2, ry + 6 + badgeSize * 0.6);

    ctx.fillStyle = hot || current ? INK.accent : INK.text;
    const fs = Math.max(11, Math.min(rw * 0.125, H * 0.032));
    ctx.font = `700 ${Math.round(fs)}px ${FONT.display}`;
    const label = r.id === "rouge"
      ? L("Grande Salle Rouge", "Grand Red Gallery")
      : r.id === "expo"
        ? L("Exposition", "Exhibition")
        : meta.name.replace(" du musée", "").replace(" d'entrée", "").replace("Museum ", "").replace("Entrance ", "");
    ctx.save();
    if (r.id === "rouge") {
      ctx.translate(rx + rw / 2, ry + rh / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, fs * 0.35);
    } else {
      ctx.fillText(label, rx + rw / 2, ry + rh / 2 + fs * 0.35);
    }
    ctx.restore();
  }

  // 4. Repère Entrée (sud du Hall)
  ctx.fillStyle = INK.muted;
  ctx.font = `600 ${Math.max(10, Math.round(H * 0.019))}px ${FONT.mono}`;
  ctx.textAlign = "center";
  ctx.fillText(L("ENTRÉE", "ENTRANCE"), px(0), py(8.1) + Math.max(14, unit * 5.2));

  // 5. Marqueurs d'œuvres clés (distinction consultées vs à découvrir)
  drawArtMarkers(ctx, plan, px, py, o.visited, Math.max(6, unit * 2.6));

  // 6. Boussole sobre en bas à droite du plan
  const cx = area.x + area.w - Math.max(22, unit * 8);
  const cy = area.y + area.h - Math.max(22, unit * 8);
  const cr = Math.max(12, unit * 4.5);
  ctx.strokeStyle = "#D5C5B1";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, cr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = INK.accent;
  ctx.beginPath();
  ctx.moveTo(cx, cy - cr * 0.78);
  ctx.lineTo(cx + cr * 0.28, cy + cr * 0.05);
  ctx.lineTo(cx - cr * 0.28, cy + cr * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(cr * 0.6)}px ${FONT.mono}`;
  ctx.textAlign = "center";
  ctx.fillText("N", cx, cy + cr * 0.72);

  // 7. Visiteur en temps réel
  if (o.player) {
    drawPlayerMarker(ctx, px(o.player.x), py(o.player.z), o.player.yaw, Math.max(6.5, unit * 2.9));
  }

  // 8. Légende intégrée (uniquement pour la table 3D du Hall : MAP_table)
  if (o.legend) {
    const lx = W - legendW;
    const lw = legendW - pad;
    let ly = topOffset;
    ctx.textAlign = "left";
    ctx.fillStyle = INK.muted;
    ctx.font = `italic 400 ${Math.round(H * 0.032)}px ${FONT.display}`;
    ctx.fillText(L("Cliquez sur une salle pour y aller", "Click a room to teleport"), lx, ly);
    ly += H * 0.035;
    const rowH = (H - ly - pad) / roomOrder.length;
    roomOrder.forEach((id) => {
      const meta = rooms[id];
      const hot = o.hover === id;
      ctx.strokeStyle = "#E6DACB";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, ly + rowH * 0.94);
      ctx.lineTo(lx + lw, ly + rowH * 0.94);
      ctx.stroke();
      ctx.fillStyle = INK.accent;
      ctx.font = `700 ${Math.round(rowH * 0.26)}px ${FONT.mono}`;
      ctx.fillText(`0${meta.key}`, lx, ly + rowH * 0.48);
      ctx.fillStyle = hot ? INK.accent : INK.text;
      ctx.font = `700 ${Math.round(rowH * 0.25)}px ${FONT.display}`;
      ctx.fillText(meta.name, lx + rowH * 0.56, ly + rowH * 0.46);
      ctx.fillStyle = INK.muted;
      ctx.font = `400 ${Math.round(rowH * 0.165)}px ${FONT.body}`;
      ctx.fillText(meta.subtitle, lx + rowH * 0.56, ly + rowH * 0.72);
      regions.push({ id, x: lx, y: ly + rowH * 0.08, w: lw, h: rowH * 0.84 });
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
