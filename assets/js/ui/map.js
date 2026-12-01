/**
 * Plan du musée : dessiné une fois pour la table d'orientation du Hall (dans le décor)
 * et pour la carte du guide de visite (touche M). Les deux renvoient des zones
 * cliquables qui téléportent vers la salle.
 */
import { L } from "../core/i18n.js";
import { rooms, roomOrder } from "../data/rooms.js";
import { FONT, INK, paper, roundRect } from "../core/canvas.js";

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} plan  musee.json
 * @param {object} o     { x, y, w, h } zone de dessin, player {x, z, yaw}, hover (id de salle), legend
 * @returns {Array<{id:string,x:number,y:number,w:number,h:number}>} zones cliquables
 */
export function drawMap(ctx, W, H, plan, o = {}) {
  const regions = [];
  // plan imprimé : carton crème, murs à l'encre, salles numérotées (comme un plan de musée plié)
  paper(ctx, W, H, { tone: "#D9C7A7" });
  const pad = Math.min(W, H) * 0.07;
  const legendW = o.legend ? W * 0.38 : 0;
  const area = { x: pad, y: pad * 1.4, w: W - legendW - pad * 2, h: H - pad * 2.4 };

  // emprise du bâtiment
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const r of plan.rooms) {
    x0 = Math.min(x0, r.min[0]); x1 = Math.max(x1, r.max[0]);
    z0 = Math.min(z0, r.min[1]); z1 = Math.max(z1, r.max[1]);
  }
  const s = Math.min(area.w / (x1 - x0), area.h / (z1 - z0));
  const ox = area.x + (area.w - (x1 - x0) * s) / 2;
  const oy = area.y + (area.h - (z1 - z0) * s) / 2;
  const px = (x) => ox + (x - x0) * s;
  const py = (z) => oy + (z - z0) * s;

  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.06)}px ${FONT.display}`;
  ctx.textAlign = "left";
  ctx.fillText(L("Plan du musée", "Museum plan"), pad, pad * 1.05);

  const unit = Math.max(1, s * 0.25);
  for (const r of plan.rooms) {
    const meta = rooms[r.id];
    const rx = px(r.min[0]);
    const ry = py(r.min[1]);
    const rw = (r.max[0] - r.min[0]) * s;
    const rh = (r.max[1] - r.min[1]) * s;
    const hot = o.hover === r.id;
    ctx.fillStyle = hot ? "#D8BFAF" : "#E6D7BC";
    ctx.fillRect(rx, ry, rw, rh);
    // salle survolée : hachures bordeaux, comme une zone signalée sur un plan imprimé
    if (hot) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();
      ctx.strokeStyle = "rgba(107,30,46,.35)";
      ctx.lineWidth = unit * 0.8;
      for (let d = -rh; d < rw; d += unit * 5) {
        ctx.beginPath();
        ctx.moveTo(rx + d, ry + rh);
        ctx.lineTo(rx + d + rh, ry);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.strokeStyle = INK.text;
    ctx.lineWidth = unit * (hot ? 2.6 : 2);
    ctx.strokeRect(rx, ry, rw, rh);
    // numéro de salle dans une pastille bordeaux, coin haut gauche
    const rr = Math.max(9, unit * 5);
    ctx.fillStyle = INK.accent;
    ctx.beginPath();
    ctx.arc(rx + rr * 1.5, ry + rr * 1.5, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK.creamEl;
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(rr * 1.15)}px ${FONT.display}`;
    ctx.fillText(meta.key, rx + rr * 1.5, ry + rr * 1.9);
    ctx.fillStyle = hot ? INK.accent : INK.text;
    const fs = Math.max(10, Math.min(rw * 0.13, H * 0.034));
    ctx.font = `600 ${Math.round(fs)}px ${FONT.body}`;
    const label = r.id === "rouge" ? L("Salle Rouge", "Red Gallery") : r.id === "expo" ? L("Exposition", "Exhibition") : meta.name.replace(" du musée", "").replace(" d'entrée", "").replace("Museum ", "").replace("Entrance ", "");
    ctx.save();
    if (r.id === "rouge") {
      ctx.translate(rx + rw / 2, ry + rh / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, fs * 0.35);
    } else {
      ctx.fillText(label, rx + rw / 2, ry + rh / 2 + fs * 0.35);
    }
    ctx.restore();
    regions.push({ id: r.id, x: rx, y: ry, w: rw, h: rh });
  }

  // boussole
  const cx = px(x1) - unit * 14;
  const cy = py(z1) - unit * 14;
  ctx.fillStyle = INK.text;
  ctx.beginPath();
  ctx.moveTo(cx, cy - unit * 9);
  ctx.lineTo(cx + unit * 3.5, cy);
  ctx.lineTo(cx - unit * 3.5, cy);
  ctx.fill();
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(unit * 6)}px ${FONT.mono}`;
  ctx.textAlign = "center";
  ctx.fillText("N", cx, cy + unit * 7);

  // visiteur
  if (o.player) {
    const { x, z, yaw } = o.player;
    const vx = px(x);
    const vy = py(z);
    const r = Math.max(6, unit * 4);
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(-yaw);
    const cone = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 4);
    cone.addColorStop(0, "rgba(107,30,46,.4)");
    cone.addColorStop(1, "rgba(107,30,46,0)");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 4, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
    ctx.fill();
    ctx.fillStyle = INK.accent;
    ctx.strokeStyle = INK.creamEl;
    ctx.lineWidth = r * 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (o.legend) {
    const lx = W - legendW;
    const lw = legendW - pad;
    let ly = pad * 1.4;
    ctx.textAlign = "left";
    ctx.fillStyle = INK.muted;
    ctx.font = `italic 400 ${Math.round(H * 0.036)}px ${FONT.display}`;
    ctx.fillText(L("Touchez une salle pour y aller", "Tap a room to go there"), lx, ly);
    ly += H * 0.03;
    const rowH = (H - ly - pad) / roomOrder.length;
    roomOrder.forEach((id) => {
      const meta = rooms[id];
      const hot = o.hover === id;
      // index du plan : numéro en grand, nom, sous-titre, filet fin entre les lignes
      ctx.strokeStyle = "rgba(43,27,23,.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, ly + rowH * 0.95);
      ctx.lineTo(lx + lw, ly + rowH * 0.95);
      ctx.stroke();
      ctx.fillStyle = INK.accent;
      ctx.font = `italic 700 ${Math.round(rowH * 0.42)}px ${FONT.display}`;
      ctx.fillText(meta.key, lx + rowH * 0.05, ly + rowH * 0.62);
      ctx.fillStyle = hot ? INK.accent : INK.text;
      ctx.font = `700 ${Math.round(rowH * 0.25)}px ${FONT.display}`;
      ctx.fillText(meta.name, lx + rowH * 0.55, ly + rowH * 0.47);
      ctx.fillStyle = INK.muted;
      ctx.font = `400 ${Math.round(rowH * 0.17)}px ${FONT.body}`;
      ctx.fillText(meta.subtitle, lx + rowH * 0.75, ly + rowH * 0.7);
      regions.push({ id, x: lx, y: ly + rowH * 0.1, w: lw, h: rowH * 0.8 });
      ly += rowH;
    });
  }
  return regions;
}

export function regionAt(regions, x, y) {
  // la légende est ajoutée après les salles : on la teste d'abord
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
  }
  return null;
}
