/**
 * Toiles des œuvres, peintes au canvas d'après le sujet de chaque projet.
 * Chaque tableau est une composition originale dans les teintes du nuancier ;
 * les emplacements réservés montrent une toile apprêtée, encore vierge.
 */
import { L } from "../core/i18n.js";
import { rng } from "../core/textures.js";
import { FONT, INK } from "../core/canvas.js";

/** Touches de pinceau et grain de toile, pour éviter l'aspect vectoriel. */
function canvasGrain(ctx, W, H, rand, strength = 1) {
  ctx.save();
  for (let i = 0; i < (W * H) / 260; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const a = rand() * Math.PI;
    const l = 4 + rand() * 18;
    ctx.globalAlpha = 0.05 * strength;
    ctx.strokeStyle = rand() < 0.5 ? "#000" : "#FFF";
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // trame croisée de la toile
  ctx.globalAlpha = 0.035 * strength;
  ctx.fillStyle = "#000";
  for (let x = 0; x < W; x += 3) ctx.fillRect(x, 0, 1, H);
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
  ctx.restore();
}

function vignette(ctx, W, H, a = 0.45) {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(20,10,8,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function dab(ctx, x, y, r, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.8, Math.random() * Math.PI, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Où est mon livre ? — la librairie de quartier, la nuit, et ses trois lumières d'état. */
function librairie(ctx, W, H, rand) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#1E1512");
  sky.addColorStop(0.55, "#3E2628");
  sky.addColorStop(1, "#261B16");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // façade
  const fx = W * 0.12;
  const fw = W * 0.76;
  const fy = H * 0.18;
  const fh = H * 0.62;
  ctx.fillStyle = INK.accent;
  ctx.fillRect(fx, fy, fw, fh);
  ctx.fillStyle = "#4E1520";
  ctx.fillRect(fx, fy, fw, fh * 0.1);
  ctx.fillStyle = INK.gold;
  ctx.font = `italic 400 ${Math.round(fh * 0.055)}px ${FONT.display}`;
  ctx.textAlign = "center";
  ctx.fillText("Librairie", W / 2, fy + fh * 0.072);
  // vitrine éclairée et rayonnages
  const wx = fx + fw * 0.08;
  const wy = fy + fh * 0.16;
  const ww = fw * 0.84;
  const wh = fh * 0.62;
  const warm = ctx.createLinearGradient(0, wy, 0, wy + wh);
  warm.addColorStop(0, "#FFE7B8");
  warm.addColorStop(1, "#E7B26A");
  ctx.fillStyle = warm;
  ctx.fillRect(wx, wy, ww, wh);
  const spines = ["#6B1E2E", "#C9A24B", "#6F9A76", "#C98A3E", "#A4574C", "#7A6A62", "#2B1B17", "#F3EBDD"];
  const shelves = 5;
  for (let s = 0; s < shelves; s++) {
    const sy = wy + (s + 1) * (wh / shelves);
    let x = wx + 6;
    while (x < wx + ww - 10) {
      const bw = W * (0.012 + rand() * 0.02);
      const bh = (wh / shelves) * (0.55 + rand() * 0.35);
      ctx.fillStyle = spines[(rand() * spines.length) | 0];
      ctx.fillRect(x, sy - bh - 4, bw, bh);
      ctx.fillStyle = "rgba(255,255,255,.18)";
      ctx.fillRect(x + bw * 0.2, sy - bh + 6, bw * 0.15, bh * 0.5);
      x += bw + 1 + rand() * 3;
    }
    ctx.fillStyle = "#3A241C";
    ctx.fillRect(wx, sy - 4, ww, 8);
  }
  // croisillons
  ctx.strokeStyle = "#2B1B17";
  ctx.lineWidth = Math.max(4, W * 0.008);
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.stroke();
  // rue, reflets et trois repères de disponibilité
  ctx.fillStyle = "#1E1512";
  ctx.fillRect(0, fy + fh, W, H - fy - fh);
  for (let i = 0; i < 40; i++) dab(ctx, rand() * W, fy + fh + rand() * (H - fy - fh), 6 + rand() * 30, "#E7B26A", 0.05);
  const pins = [[INK.ok, 0.25], [INK.warn, 0.5], [INK.err, 0.75]];
  for (const [col, px] of pins) {
    const x = W * px;
    const y = fy + fh + (H - fy - fh) * 0.5;
    const r = W * 0.035;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y - r * 0.6, r, Math.PI, 0);
    ctx.lineTo(x, y + r * 1.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#FFFDF8";
    ctx.beginPath();
    ctx.arc(x, y - r * 0.6, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  // étoiles
  for (let i = 0; i < 70; i++) dab(ctx, rand() * W, rand() * fy * 0.95, 1 + rand() * 2.2, "#F3E9DC", 0.4 + rand() * 0.5);
}

/** Popote — nature morte à la semaine : deux repas par jour, sept jours. */
function popote(ctx, W, H, rand) {
  const wall = ctx.createLinearGradient(0, 0, W, H);
  wall.addColorStop(0, "#F3EBDD");
  wall.addColorStop(1, "#E6DACB");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);
  // nappe à carreaux
  const ty = H * 0.3;
  ctx.fillStyle = "#FFFDF8";
  ctx.fillRect(0, ty, W, H - ty);
  const cs = W / 14;
  ctx.fillStyle = "rgba(107,30,46,.22)";
  for (let i = 0; i < 14; i++) ctx.fillRect(i * cs, ty, cs / 2, H - ty);
  for (let j = 0; ty + j * cs < H; j++) ctx.fillRect(0, ty + j * cs, W, cs / 2);
  // jours
  const days = ["L", "M", "M", "J", "V", "S", "D"];
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(W * 0.045)}px ${FONT.mono}`;
  ctx.textAlign = "center";
  const colW = W / 7;
  days.forEach((d, i) => ctx.fillText(d, colW * (i + 0.5), ty - H * 0.06));
  ctx.font = `italic 400 ${Math.round(W * 0.07)}px ${FONT.display}`;
  ctx.fillText("La semaine", W / 2, H * 0.12);
  const dishes = [
    ["#C98A3E", "#6F9A76"], ["#A4574C", "#F3EBDD"], ["#6F9A76", "#C9A24B"], ["#C9A24B", "#A4574C"],
    ["#6B1E2E", "#C98A3E"], ["#7A6A62", "#6F9A76"], ["#C98A3E", "#A4574C"],
  ];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 7; i++) {
      const x = colW * (i + 0.5);
      const y = ty + (H - ty) * (row ? 0.68 : 0.3);
      const r = colW * 0.4;
      ctx.fillStyle = "rgba(43,27,23,.18)";
      ctx.beginPath();
      ctx.ellipse(x + r * 0.08, y + r * 0.12, r, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFDF8";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK.gold;
      ctx.lineWidth = Math.max(2, r * 0.06);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.82, 0, Math.PI * 2);
      ctx.stroke();
      const [a, b] = dishes[(i + row * 3) % dishes.length];
      for (let k = 0; k < 14; k++) dab(ctx, x + (rand() - 0.5) * r * 0.9, y + (rand() - 0.5) * r * 0.9, r * (0.1 + rand() * 0.18), rand() < 0.6 ? a : b, 0.85);
    }
  }
  // liste de courses épinglée
  ctx.save();
  ctx.translate(W * 0.8, H * 0.14);
  ctx.rotate(0.08);
  ctx.fillStyle = "#FFFCF4";
  ctx.fillRect(-W * 0.09, -H * 0.06, W * 0.18, H * 0.13);
  ctx.strokeStyle = "rgba(122,106,98,.6)";
  ctx.lineWidth = 2;
  for (let l = 0; l < 5; l++) {
    ctx.beginPath();
    ctx.moveTo(-W * 0.07, -H * 0.035 + l * H * 0.02);
    ctx.lineTo(W * (0.02 + rand() * 0.05), -H * 0.035 + l * H * 0.02);
    ctx.stroke();
  }
  ctx.fillStyle = INK.accent;
  ctx.beginPath();
  ctx.arc(0, -H * 0.055, W * 0.01, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Calendrier de l'Avent — vingt-quatre cases sous un ciel d'hiver. */
function avent(ctx, W, H, rand) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#1E1512");
  sky.addColorStop(0.6, "#3E2628");
  sky.addColorStop(1, "#6B1E2E");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) dab(ctx, rand() * W, rand() * H, 1 + rand() * 3, "#FFFDF8", 0.25 + rand() * 0.6);
  const cols = 4;
  const rows = 6;
  const gw = W * 0.62;
  const gh = H * 0.6;
  const gx = (W - gw) / 2;
  const gy = (H - gh) / 2 + H * 0.02;
  const cw = gw / cols;
  const ch = gh / rows;
  const order = Array.from({ length: 24 }, (_, i) => i + 1).sort(() => rand() - 0.5);
  const opened = new Set(order.slice(0, 7));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  order.forEach((n, idx) => {
    const x = gx + (idx % cols) * cw;
    const y = gy + Math.floor(idx / cols) * ch;
    const pad = cw * 0.08;
    ctx.fillStyle = opened.has(n) ? "#FFE7B8" : "#4E1520";
    ctx.fillRect(x + pad, y + pad, cw - 2 * pad, ch - 2 * pad);
    if (opened.has(n)) {
      const g = ctx.createRadialGradient(x + cw / 2, y + ch / 2, 0, x + cw / 2, y + ch / 2, cw * 0.6);
      g.addColorStop(0, "rgba(255,253,248,.9)");
      g.addColorStop(1, "rgba(201,162,75,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x + pad, y + pad, cw - 2 * pad, ch - 2 * pad);
      // porte entrouverte
      ctx.fillStyle = "#6B1E2E";
      ctx.beginPath();
      ctx.moveTo(x + pad, y + pad);
      ctx.lineTo(x + pad + cw * 0.22, y + pad + ch * 0.06);
      ctx.lineTo(x + pad + cw * 0.22, y + ch - pad - ch * 0.06);
      ctx.lineTo(x + pad, y + ch - pad);
      ctx.fill();
    }
    ctx.strokeStyle = INK.gold;
    ctx.lineWidth = Math.max(2, cw * 0.025);
    ctx.strokeRect(x + pad, y + pad, cw - 2 * pad, ch - 2 * pad);
    ctx.fillStyle = opened.has(n) ? INK.accent : INK.gold;
    ctx.font = `700 ${Math.round(ch * 0.34)}px ${FONT.display}`;
    ctx.fillText(String(n), x + cw / 2 + (opened.has(n) ? cw * 0.08 : 0), y + ch / 2);
  });
  ctx.textBaseline = "alphabetic";
  // guirlande
  ctx.strokeStyle = "#6F9A76";
  ctx.lineWidth = W * 0.02;
  ctx.beginPath();
  ctx.moveTo(gx - W * 0.05, gy - H * 0.04);
  ctx.quadraticCurveTo(W / 2, gy + H * 0.04, gx + gw + W * 0.05, gy - H * 0.04);
  ctx.stroke();
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const x = (1 - t) * (1 - t) * (gx - W * 0.05) + 2 * (1 - t) * t * (W / 2) + t * t * (gx + gw + W * 0.05);
    const y = (1 - t) * (1 - t) * (gy - H * 0.04) + 2 * (1 - t) * t * (gy + H * 0.04) + t * t * (gy - H * 0.04);
    dab(ctx, x, y + W * 0.02, W * 0.016, i % 2 ? INK.gold : INK.err, 1);
  }
}

/** Emplacement réservé : toile apprêtée, esquisse au fusain, numéro au crayon. */
function reserved(numeral) {
  return (ctx, W, H, rand) => {
    ctx.fillStyle = "#F3EBDD";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(43,27,23,.12)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      const x = W * (0.2 + rand() * 0.6);
      ctx.moveTo(x, H * (0.2 + rand() * 0.2));
      ctx.bezierCurveTo(W * rand(), H * 0.5, W * rand(), H * 0.6, W * (0.2 + rand() * 0.6), H * (0.6 + rand() * 0.2));
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(43,27,23,.18)";
    ctx.setLineDash([12, 10]);
    ctx.strokeRect(W * 0.12, H * 0.12, W * 0.76, H * 0.76);
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(43,27,23,.35)";
    ctx.textAlign = "center";
    ctx.font = `italic 400 ${Math.round(W * 0.2)}px ${FONT.display}`;
    ctx.fillText(numeral, W / 2, H * 0.52);
    ctx.font = `400 ${Math.round(W * 0.035)}px ${FONT.mono}`;
    ctx.fillText(L("ESPACE RÉSERVÉ", "RESERVED SPACE"), W / 2, H * 0.62);
  };
}

/** SmartLine — un boulevard au crépuscule : le terre-plein central glisse et ouvre une voie de plus. */
function smartline(ctx, W, H, rand) {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.5);
  sky.addColorStop(0, "#3E2628");
  sky.addColorStop(0.6, "#A4574C");
  sky.addColorStop(1, "#DDA465");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const hz = H * 0.46;
  const vx = W * 0.5;
  // silhouettes de la ville
  ctx.fillStyle = "#2B1B17";
  for (let x = 0; x < W; ) {
    const bw = W * (0.04 + rand() * 0.07);
    const bh = H * (0.05 + rand() * 0.16);
    ctx.fillRect(x, hz - bh, bw + 1, bh);
    ctx.fillStyle = "rgba(255,214,150,.55)";
    for (let k = 0; k < 6; k++) ctx.fillRect(x + rand() * bw * 0.8, hz - rand() * bh * 0.9, W * 0.006, H * 0.006);
    ctx.fillStyle = "#2B1B17";
    x += bw;
  }
  // chaussée en perspective
  ctx.fillStyle = "#261B16";
  ctx.beginPath();
  ctx.moveTo(vx - W * 0.02, hz);
  ctx.lineTo(vx + W * 0.02, hz);
  ctx.lineTo(W * 1.1, H);
  ctx.lineTo(-W * 0.1, H);
  ctx.fill();
  const lane = (t, y) => vx + (t * W * 0.6) * ((y - hz) / (H - hz));
  // marquages
  ctx.strokeStyle = "rgba(250,245,236,.55)";
  for (const t of [-0.66, -0.33, 0.33, 0.66]) {
    for (let y = hz + 6; y < H; y += (y - hz) * 0.35 + 8) {
      const y2 = Math.min(H, y + (y - hz) * 0.16 + 3);
      ctx.lineWidth = 1 + (y - hz) / (H - hz) * W * 0.008;
      ctx.beginPath();
      ctx.moveTo(lane(t, y), y);
      ctx.lineTo(lane(t, y2), y2);
      ctx.stroke();
    }
  }
  // modules du terre-plein : blocs dorés à panneau solaire, décalés vers la droite (voie gagnée)
  for (let i = 0; i < 9; i++) {
    const y = hz + (H - hz) * Math.pow((i + 1) / 9, 1.8);
    const s = (y - hz) / (H - hz);
    const shift = i > 3 ? 0.18 : 0.18 * (i / 3);
    const cx = lane(0.05 + shift, y);
    const bw = W * 0.05 * s + 2;
    const bh = H * 0.05 * s + 1;
    ctx.fillStyle = "#C9A24B";
    ctx.fillRect(cx - bw / 2, y - bh, bw, bh);
    ctx.fillStyle = "#2B3A4A";
    ctx.fillRect(cx - bw * 0.45, y - bh * 1.35, bw * 0.9, bh * 0.32);
    ctx.fillStyle = i % 2 ? "#6F9A76" : "#FFD08A";
    ctx.fillRect(cx - bw * 0.08, y - bh * 0.7, bw * 0.16, bh * 0.2);
  }
  // phares et feux en traînées
  for (let i = 0; i < 70; i++) {
    const t = -0.95 + rand() * 1.9;
    const y = hz + (H - hz) * Math.pow(rand(), 1.6);
    const s = (y - hz) / (H - hz);
    const right = t > 0;
    dab(ctx, lane(t, y), y, W * 0.006 * s + 1, right ? "#FF6A4A" : "#FFF4D6", 0.8);
  }
  canvasGrain(ctx, W, H, rand, 1.1);
  vignette(ctx, W, H, 0.5);
}

/** Biblio B1 — une salle d'étude : rayonnages, lampe, un livre ouvert dont les pages sont du code. */
function biblio(ctx, W, H, rand) {
  ctx.fillStyle = "#2B1B17";
  ctx.fillRect(0, 0, W, H);
  // rayonnages
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = H * (0.04 + r * 0.095);
    ctx.fillStyle = "#3A241C";
    ctx.fillRect(0, y + H * 0.085, W, H * 0.012);
    for (let x = W * 0.02; x < W * 0.98; ) {
      const bw = W * (0.012 + rand() * 0.02);
      const bh = H * (0.055 + rand() * 0.028);
      ctx.fillStyle = ["#6B1E2E", "#C9A24B", "#6F9A76", "#C98A3E", "#A4574C", "#7A6A62", "#F3EBDD"][(rand() * 7) | 0];
      ctx.globalAlpha = 0.75 + rand() * 0.25;
      ctx.fillRect(x, y + H * 0.085 - bh, bw, bh);
      x += bw + 1;
    }
    ctx.globalAlpha = 1;
  }
  // halo de la lampe
  const lx = W * 0.72, ly = H * 0.6;
  const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, W * 0.6);
  g.addColorStop(0, "rgba(255,214,150,.55)");
  g.addColorStop(1, "rgba(255,214,150,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // table
  ctx.fillStyle = "#3A241C";
  ctx.fillRect(0, H * 0.68, W, H * 0.32);
  // lampe de bibliothèque
  ctx.fillStyle = "#6F9A76";
  ctx.beginPath();
  ctx.ellipse(lx, ly, W * 0.1, H * 0.03, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#C9A24B";
  ctx.fillRect(lx - W * 0.006, ly, W * 0.012, H * 0.08);
  ctx.fillRect(lx - W * 0.05, H * 0.675, W * 0.1, H * 0.012);
  // livre ouvert, pages couvertes de lignes de code
  const bx = W * 0.14, by = H * 0.6, bw = W * 0.46, bh = H * 0.2;
  ctx.fillStyle = "#F3EBDD";
  ctx.beginPath();
  ctx.moveTo(bx, by + bh * 0.1);
  ctx.quadraticCurveTo(bx + bw * 0.25, by - bh * 0.05, bx + bw / 2, by + bh * 0.08);
  ctx.quadraticCurveTo(bx + bw * 0.75, by - bh * 0.05, bx + bw, by + bh * 0.1);
  ctx.lineTo(bx + bw, by + bh);
  ctx.quadraticCurveTo(bx + bw * 0.75, by + bh * 0.88, bx + bw / 2, by + bh);
  ctx.quadraticCurveTo(bx + bw * 0.25, by + bh * 0.88, bx, by + bh);
  ctx.closePath();
  ctx.fill();
  for (const [x0, x1] of [[bx + bw * 0.06, bx + bw * 0.44], [bx + bw * 0.56, bx + bw * 0.94]]) {
    for (let k = 0; k < 9; k++) {
      const y = by + bh * (0.22 + k * 0.08);
      let x = x0 + (k % 3) * W * 0.012;
      while (x < x1 - 6) {
        const l = W * (0.01 + rand() * 0.04);
        ctx.fillStyle = ["#6B1E2E", "#6F9A76", "#C98A3E", "#2B1B17"][(rand() * 4) | 0];
        ctx.fillRect(x, y, Math.min(l, x1 - x), Math.max(2, H * 0.006));
        x += l + W * 0.008;
      }
    }
  }
  ctx.fillStyle = "rgba(43,27,23,.25)";
  ctx.fillRect(bx + bw / 2 - 1, by + bh * 0.08, 2, bh * 0.9);
  canvasGrain(ctx, W, H, rand, 1);
  vignette(ctx, W, H, 0.55);
}

const PAINTERS = {
  "ou-est-mon-livre": librairie,
  smartline,
  "biblio-b1": biblio,
};

export function paintArtwork(id, ctx, W, H) {
  const rand = rng([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const painter = PAINTERS[id] ?? reserved("");
  painter(ctx, W, H, rand);
  canvasGrain(ctx, W, H, rand, id.startsWith("oeuvre") ? 0.6 : 1);
  vignette(ctx, W, H, id.startsWith("oeuvre") ? 0.18 : 0.42);
}
