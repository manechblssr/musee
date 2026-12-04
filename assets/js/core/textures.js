/**
 * Textures procédurales du musée, dessinées au canvas (aucune image à télécharger).
 * Toutes sont raccordables : la géométrie porte des UV « monde » (1 unité = 1 m),
 * chaque texture déclare la surface réelle qu'elle couvre (`meters`).
 * Teintes : nuancier du site (tokens.css), éclaircies ou assombries.
 */
import * as THREE from "three";
import { LITE } from "./device.js";

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

/** Mélange deux couleurs hexadécimales. */
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const m = (s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `rgb(${m(16)},${m(8)},${m(0)})`;
}

/** Grain : petites taches semi-transparentes, dessinées en boucle pour raccorder. */
function speckle(ctx, w, h, rand, { count, min, max, colors, alpha }) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = min + rand() * (max - min);
    ctx.globalAlpha = alpha * (0.4 + rand() * 0.6);
    ctx.fillStyle = colors[(rand() * colors.length) | 0];
    for (const dx of [-w, 0, w]) {
      for (const dy of [-h, 0, h]) {
        if (x + dx + r < 0 || x + dx - r > w || y + dy + r < 0 || y + dy - r > h) continue;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function finish(c, meters, { srgb = true, aniso = 8 } = {}) {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / meters[0], 1 / meters[1]);
  tex.anisotropy = aniso;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------------ */

/** Parquet en point de Hongrie (chevron), lames de 9 cm, colonnes de 40 cm. */
function parquet() {
  const cw = 0.4;
  const plank = 0.09;
  const step = plank * Math.SQRT2; // hauteur verticale d'une lame posée à 45°
  const cols = 4;
  const rows = 16;
  const mW = cw * cols;
  const mH = step * rows;
  const ppm = 640;
  const [c, ctx] = canvas(Math.round(mW * ppm), Math.round(mH * ppm));
  const W = c.width;
  const H = c.height;
  const sx = W / mW;
  const sy = H / mH;
  const rand = rng(11);
  const tones = ["#7A4A26", "#8A5A2E", "#9A6334", "#A86E3A", "#93592C", "#B07A44"];
  ctx.fillStyle = "#4A2C18";
  ctx.fillRect(0, 0, W, H);
  for (let col = 0; col < cols; col++) {
    const s = col % 2 ? 1 : -1;
    const x0 = col * cw;
    for (let r = -2; r < rows + 2; r++) {
      const y = r * step;
      const tone = tones[(rand() * tones.length) | 0];
      const pts = [
        [x0, y],
        [x0 + cw, y + s * cw],
        [x0 + cw, y + s * cw + step],
        [x0, y + step],
      ];
      for (const dy of [-mH, 0, mH]) {
        ctx.beginPath();
        pts.forEach(([px, py], i) => ctx[i ? "lineTo" : "moveTo"](px * sx, (py + dy) * sy));
        ctx.closePath();
        ctx.fillStyle = tone;
        ctx.fill();
        // fil du bois, parallèle à la lame
        ctx.save();
        ctx.clip();
        for (let g = 0; g < 9; g++) {
          const off = rand() * step;
          ctx.strokeStyle = rand() < 0.5 ? "rgba(60,32,16,.22)" : "rgba(214,170,110,.14)";
          ctx.lineWidth = 0.6 + rand() * 1.4;
          ctx.beginPath();
          ctx.moveTo(x0 * sx, (y + off + dy) * sy);
          ctx.bezierCurveTo(
            (x0 + cw * 0.33) * sx, (y + off + s * cw * 0.33 + (rand() - 0.5) * 0.01 + dy) * sy,
            (x0 + cw * 0.66) * sx, (y + off + s * cw * 0.66 + (rand() - 0.5) * 0.01 + dy) * sy,
            (x0 + cw) * sx, (y + off + s * cw + dy) * sy,
          );
          ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = "rgba(38,20,10,.75)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }
  speckle(ctx, W, H, rand, { count: 2500, min: 0.5, max: 2, colors: ["#2B1B17", "#E0B27A"], alpha: 0.08 });
  return finish(c, [mW, mH]);
}

/** Tenture murale bordeaux : damas ton sur ton. */
function damask() {
  const [c, ctx] = canvas(512);
  const rand = rng(3);
  ctx.fillStyle = "#6B1E2E";
  ctx.fillRect(0, 0, 512, 512);
  speckle(ctx, 512, 512, rand, { count: 5000, min: 0.6, max: 1.6, colors: ["#4E1520", "#7E2A3B"], alpha: 0.35 });
  const motif = (x, y) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(140,46,64,.38)";
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(30, -18, 46, -70, 0, -96);
      ctx.bezierCurveTo(-46, -70, -30, -18, 0, 0);
    }
    ctx.fill();
    ctx.fillStyle = "rgba(78,21,32,.45)";
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(201,162,75,.10)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 60, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };
  for (const [x, y] of [[0, 0], [512, 0], [0, 512], [512, 512], [256, 256]]) motif(x, y);
  return finish(c, [0.9, 0.9]);
}

/** Pierre de taille : assises de 60 cm, blocs de 1,2 m décalés. */
function ashlar(base = "#EFE6D6") {
  const [c, ctx] = canvas(1024);
  const rand = rng(5);
  const m = 2.4;
  const s = 1024 / m;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 4; row++) {
    const y = row * 0.6;
    const off = row % 2 ? 0.6 : 0;
    for (let k = -1; k < 3; k++) {
      const x = off + k * 1.2;
      ctx.fillStyle = mix(base, rand() < 0.5 ? "#FFFCF4" : "#D9CBB4", rand() * 0.35);
      ctx.fillRect(x * s + 2, y * s + 2, 1.2 * s - 4, 0.6 * s - 4);
    }
  }
  speckle(ctx, 1024, 1024, rand, { count: 9000, min: 0.5, max: 2.2, colors: ["#B8A68D", "#FFFFFF", "#9A8A80"], alpha: 0.12 });
  ctx.strokeStyle = "rgba(122,106,98,.35)";
  ctx.lineWidth = 3;
  for (let row = 0; row <= 4; row++) {
    ctx.beginPath();
    ctx.moveTo(0, row * 0.6 * s);
    ctx.lineTo(1024, row * 0.6 * s);
    ctx.stroke();
    const off = row % 2 ? 0.6 : 0;
    for (let k = 0; k < 3; k++) {
      const x = (off + k * 1.2) * s;
      ctx.beginPath();
      ctx.moveTo(x, row * 0.6 * s);
      ctx.lineTo(x, (row + 1) * 0.6 * s);
      ctx.stroke();
    }
  }
  return finish(c, [m, m]);
}

/** Dallage de marbre : carreaux de 1 m, veines, cabochons bordeaux aux angles. */
function marble() {
  const [c, ctx] = canvas(1024);
  const rand = rng(17);
  const s = 512;
  const tiles = ["#F6F0E4", "#EDE3D2", "#EDE3D2", "#F6F0E4"];
  tiles.forEach((t, i) => {
    ctx.fillStyle = t;
    ctx.fillRect((i % 2) * s, ((i / 2) | 0) * s, s, s);
  });
  speckle(ctx, 1024, 1024, rand, { count: 6000, min: 0.5, max: 2, colors: ["#C9B9A0", "#FFFFFF"], alpha: 0.18 });
  for (let v = 0; v < 22; v++) {
    ctx.strokeStyle = `rgba(122,106,98,${0.05 + rand() * 0.12})`;
    ctx.lineWidth = 0.6 + rand() * 2;
    let x = rand() * 1024;
    let y = rand() * 1024;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (rand() - 0.3) * 120;
      y += (rand() - 0.5) * 90;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(122,106,98,.45)";
  ctx.lineWidth = 2;
  for (const p of [0, 512, 1024]) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 1024); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(1024, p); ctx.stroke();
  }
  for (const x of [0, 512, 1024]) {
    for (const y of [0, 512, 1024]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#6B1E2E";
      ctx.fillRect(-26, -26, 52, 52);
      ctx.strokeStyle = "#C9A24B";
      ctx.lineWidth = 4;
      ctx.strokeRect(-26, -26, 52, 52);
      ctx.restore();
    }
  }
  return finish(c, [2, 2]);
}

/** Marbre veiné des socles : fond ivoire, veines grises et dorées, sans cabochons. */
function marbleVein() {
  const [c, ctx] = canvas(512);
  const rand = rng(83);
  ctx.fillStyle = "#EFE6D6";
  ctx.fillRect(0, 0, 512, 512);
  speckle(ctx, 512, 512, rand, { count: 2500, min: 0.5, max: 2.5, colors: ["#C9B9A0", "#FFFFFF"], alpha: 0.2 });
  for (let v = 0; v < 16; v++) {
    ctx.strokeStyle = v % 5 ? `rgba(122,106,98,${0.08 + rand() * 0.18})` : "rgba(201,162,75,.35)";
    ctx.lineWidth = 0.6 + rand() * 2.2;
    let x = rand() * 512;
    let y = rand() * 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 10; k++) {
      x += (rand() - 0.25) * 70;
      y += (rand() - 0.5) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return finish(c, [1.2, 1.2]);
}

function concrete() {
  const [c, ctx] = canvas(512);
  const rand = rng(23);
  ctx.fillStyle = "#3B2A23";
  ctx.fillRect(0, 0, 512, 512);
  speckle(ctx, 512, 512, rand, { count: 1400, min: 6, max: 40, colors: ["#2F211B", "#46332A"], alpha: 0.12 });
  speckle(ctx, 512, 512, rand, { count: 6000, min: 0.5, max: 1.6, colors: ["#1E1512", "#5A463C"], alpha: 0.35 });
  return finish(c, [3, 3]);
}

function tiles(base, grout, size, meters, seed) {
  const [c, ctx] = canvas(512);
  const rand = rng(seed);
  const n = Math.round(meters / size);
  const s = 512 / n;
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      ctx.fillStyle = mix(base, "#FFFFFF", rand() * 0.25);
      ctx.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
    }
  }
  return finish(c, [meters, meters]);
}

/** Plancher de la boutique : lames de 18 cm, coupes décalées. */
function planks() {
  const [c, ctx] = canvas(1024);
  const rand = rng(31);
  const m = 2.16;
  const s = 1024 / m;
  const w = 0.18;
  const rows = Math.round(m / w);
  for (let r = 0; r < rows; r++) {
    let x = -rand() * 1.2;
    while (x < m) {
      const L = 0.9 + rand() * 1.1;
      ctx.fillStyle = mix("#A8743F", rand() < 0.5 ? "#C98A3E" : "#7A4A26", rand() * 0.5);
      for (const dx of [0, m]) ctx.fillRect((x - dx) * s, r * w * s, L * s, w * s);
      for (let g = 0; g < 5; g++) {
        ctx.strokeStyle = "rgba(60,32,16,.18)";
        ctx.lineWidth = 1;
        const gy = (r * w + rand() * w) * s;
        ctx.beginPath();
        ctx.moveTo(x * s, gy);
        ctx.lineTo((x + L) * s, gy + (rand() - 0.5) * 4);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(43,27,23,.6)";
      ctx.fillRect(((x + L + m) % m) * s - 1, r * w * s, 2, w * s);
      x += L;
    }
    ctx.fillStyle = "rgba(43,27,23,.55)";
    ctx.fillRect(0, r * w * s - 1, 1024, 2);
  }
  return finish(c, [m, m]);
}

/** Fil du bois pour le mobilier. */
function woodGrain(base) {
  const [c, ctx] = canvas(512);
  const rand = rng(41);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    const y = rand() * 512;
    ctx.strokeStyle = rand() < 0.5 ? "rgba(0,0,0,.14)" : "rgba(255,230,190,.07)";
    ctx.lineWidth = 0.5 + rand() * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 64) ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3);
    ctx.stroke();
  }
  return finish(c, [1.2, 1.2]);
}

function plaster(base, seed, blotch = 0.06) {
  const [c, ctx] = canvas(512);
  const rand = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  speckle(ctx, 512, 512, rand, { count: 900, min: 8, max: 46, colors: [mix(base, "#9A8A80", 0.25), mix(base, "#FFFFFF", 0.6)], alpha: blotch });
  speckle(ctx, 512, 512, rand, { count: 3000, min: 0.5, max: 1.4, colors: [mix(base, "#7A6A62", 0.3)], alpha: 0.12 });
  return finish(c, [2, 2]);
}

/** Dégradé radial doux, pour halos et flaques de lumière. */
export function glowTexture() {
  const [c, ctx] = canvas(128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,248,232,1)");
  g.addColorStop(0.25, "rgba(255,236,200,.55)");
  g.addColorStop(1, "rgba(255,236,200,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bibliothèque de cartes, créées à la demande. */
export function buildTextureSet() {
  return {
    parquet: parquet(),
    damask: damask(),
    stone: ashlar(),
    marble: marble(),
    concrete: concrete(),
    marbleVein: marbleVein(),
    tile: tiles("#FFFDF8", "#D9CBB4", 0.2, 0.8, 51),
    tileFloor: tiles("#E6DACB", "#9A8A80", 0.4, 1.2, 53),
    planks: planks(),
    woodDark: woodGrain("#3A241C"),
    woodLight: woodGrain("#C98A3E"),
    plaster: plaster("#FFFCF4", 61),
    shopWall: plaster("#F5E7E7", 67),
    darkWall: plaster("#2A1D18", 71, 0.012),
  };
}

/* ------------------------------------------------------------------------ */
/* Relief PBR : normales et rugosité dérivées de chaque texture peinte.
 * La luminance sert de carte de hauteur (joints, rainures et veines sont plus sombres,
 * donc en creux) ; un filtre de Sobel en tire la carte de normales, et les creux
 * reçoivent une rugosité plus forte que les faces polies. Calculé une fois au chargement. */

const RELIEF = {
  // matériau : [force des normales, rugosité des creux (0..1), lissage en px]
  M_Stone: [3.2, 0.3, 1.5],
  M_Marble: [0.35, 0.2, 3],
  M_Plaster: [0.4, 0.1, 3],
  M_RedWall: [1.6, 0.22, 1],
  M_Parquet: [2.0, 0.3, 1],
  M_WoodDark: [0.9, 0.22, 1.5],
  M_WoodLight: [0.9, 0.22, 1.5],
  M_DarkWall: [0.6, 0.15, 3],
  M_Concrete: [1.1, 0.25, 2],
  M_ShopWall: [0.35, 0.1, 3],
  M_WoodFloor: [2.0, 0.3, 1],
  M_Tile: [3.0, 0.5, 0.5],
  M_TileFloor: [3.0, 0.45, 0.5],
  M_MarbleVein: [0.1, 0.15, 4],
};

function reliefMaps(src, strength, roughK, blur) {
  const img = src.image;
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  const w = Math.max(4, Math.round(img.width * scale));
  const h = Math.max(4, Math.round(img.height * scale));
  const [c, ctx] = canvas(w, h);
  if (blur) ctx.filter = `blur(${blur * 0.6}px)`;
  ctx.drawImage(img, 0, 0, w, h);
  ctx.filter = "none";
  const px = ctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
  const [nc, nctx] = canvas(w, h);
  const [rc, rctx] = canvas(w, h);
  const nd = nctx.createImageData(w, h);
  const rd = rctx.createImageData(w, h);
  const at = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
  // dynamique locale : on normalise sur l'écart de luminance de la texture
  let lo = 1, hi = 0;
  for (let i = 0; i < lum.length; i += 7) { lo = Math.min(lo, lum[i]); hi = Math.max(hi, lum[i]); }
  const span = Math.max(0.05, hi - lo);
  const k = strength * scale / span;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -gx * k, ny = gy * k, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4;
      nd.data[i] = (nx * 0.5 + 0.5) * 255;
      nd.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      nd.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      nd.data[i + 3] = 255;
      const depth = 1 - (lum[y * w + x] - lo) / span; // 1 au fond des creux
      const r = 255 * Math.min(1, 0.78 + roughK * depth);
      rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = r;
      rd.data[i + 3] = 255;
    }
  }
  nctx.putImageData(nd, 0, 0);
  rctx.putImageData(rd, 0, 0);
  const wrap = (cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.copy(src.repeat);
    t.anisotropy = src.anisotropy;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };
  return { normalMap: wrap(nc), roughnessMap: wrap(rc) };
}

/** Ajoute cartes de normales et de rugosité aux matériaux texturés de la bibliothèque. */
export function withRelief(mats) {
  if (LITE) return; // téléphone : pas de cartes de relief calculées (mémoire graphique)
  const cache = new Map();
  for (const [name, [strength, roughK, blur]] of Object.entries(RELIEF)) {
    const m = mats[name];
    if (!m?.map || m.userData.pbr) continue;
    let maps = cache.get(m.map);
    if (!maps) {
      maps = reliefMaps(m.map, strength, roughK, blur);
      cache.set(m.map, maps);
    }
    m.normalMap = maps.normalMap;
    m.normalScale = new THREE.Vector2(1, 1);
    m.roughnessMap = maps.roughnessMap;
    m.roughness = Math.min(1, m.roughness * 1.08);
    m.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------------ */
/* Jeux PBR photographiques (Poly Haven, CC0) : albédo recoloré dans le nuancier,
 * carte de normales, et « ARM » (occlusion, rugosité, métal) dont on lit la rugosité. */

const PBR_FOR = {
  M_Stone: "stone",
  M_Plaster: "plaster",
  M_ShopWall: "shopwall",
  M_DarkWall: "darkwall",
  M_Parquet: "parquet",
  M_WoodDark: "wooddark",
  M_WoodLight: "woodlight",
  M_WoodFloor: "woodfloor",
  M_Concrete: "concrete",
  M_Molding: "molding",
  M_Plinth: "plinth",
  M_Leather: "leather",
  M_Terracotta: "terracotta",
};

const RELIEF_BOOST = { M_Stone: 1.9, M_Plaster: 1.6, M_Parquet: 1.4, M_WoodFloor: 1.4, M_Molding: 1.8, M_Plinth: 1.6, M_Leather: 1.7 };

export async function applyBakedPBR(mats, base = "assets/textures/baked/") {
  let meta;
  try {
    const r = await fetch(`${base}baked.json`);
    if (!r.ok) return false;
    meta = await r.json();
  } catch {
    return false;
  }
  const loader = new THREE.TextureLoader();
  const cache = new Map();
  const load = (file, meters, srgb) => {
    const key = `${file}|${meters}|${srgb ? 1 : 0}`;
    if (!cache.has(key)) {
      cache.set(key, loader.loadAsync(base + file).then((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1 / meters, 1 / meters);
        t.anisotropy = 8;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        return t;
      }));
    }
    return cache.get(key);
  };
  await Promise.all(Object.entries(meta).map(async ([name, s]) => {
    const m = mats[name];
    if (!m || !s) return;
    const [map, normalMap, roughMap] = await Promise.all([
      load(s.albedo, s.meters, true),
      LITE ? null : load(s.normal, s.meters, false),
      LITE ? null : load(s.rough, s.meters, false),
    ]);
    m.map = map;
    // l'albédo cuit dans Cycles porte déjà la teinte exacte du matériau
    if (m.color) m.color.set("#FFFFFF");
    if (LITE) {
      m.userData.pbr = true;
      m.needsUpdate = true;
      return;
    }
    m.normalMap = normalMap;
    const ns = s.normalScale ?? 0.6;
    m.normalScale = new THREE.Vector2(ns, ns);
    m.roughnessMap = roughMap;
    m.roughness = 1;
    m.userData.pbr = true;
    m.needsUpdate = true;
  }));
  return true;
}

export async function applyPBR(mats, base = "assets/textures/pbr/") {
  let meta;
  try {
    const r = await fetch(`${base}pbr.json`);
    if (!r.ok) return;
    meta = await r.json();
  } catch {
    return; // sans les photos, les textures peintes restent en place
  }
  const loader = new THREE.TextureLoader();
  const cache = new Map();
  const load = (file, meters, srgb) => {
    const key = `${file}|${meters}`;
    if (!cache.has(key)) {
      cache.set(key, loader.loadAsync(base + file).then((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1 / meters, 1 / meters);
        t.anisotropy = 8;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        return t;
      }));
    }
    return cache.get(key);
  };
  await Promise.all(Object.entries(PBR_FOR).map(async ([name, key]) => {
    const m = mats[name];
    const s = meta[key];
    if (!m || !s) return;
    // mode léger (téléphone) : la photo de la matière seule, sans cartes de relief ni de rugosité
    const [map, normalMap, arm] = await Promise.all([load(s.albedo, s.meters, true), LITE ? null : load(s.normal, s.meters, false), LITE ? null : load(s.arm, s.meters, false)]);
    m.map = map;
    if (LITE) {
      m.userData.pbr = true;
      m.needsUpdate = true;
      return;
    }
    m.normalMap = normalMap;
    // relief appuyé (grain, joints, veinage) : lecture « semi-peinte » sous la lumière rasante
    const k = RELIEF_BOOST[name] ?? 1.5;
    m.normalScale = new THREE.Vector2(k, k);
    m.roughnessMap = arm; // canal vert : rugosité mesurée
    m.roughness = 1;
    m.userData.pbr = true;
    m.needsUpdate = true;
  }));
}

/** Patine et micro-rayures : variations de rugosité (fines rayures plus brillantes, taches mates)
 *  et voile de patine sur l'or, le bronze et le métal ; rayures fines sur le verre. */
export function applyWear(mats) {
  const rand = rng(97);
  const S = 512;
  const [rc, r] = canvas(S);
  r.fillStyle = "rgb(150,150,150)";
  r.fillRect(0, 0, S, S);
  speckle(r, S, S, rand, { count: 900, min: 2, max: 14, colors: ["#B4B4B4", "#7A7A7A"], alpha: 0.18 });
  r.lineCap = "round";
  for (let i = 0; i < 520; i++) {
    const x = rand() * S, y = rand() * S, a = rand() * Math.PI, l = 6 + rand() * 60;
    r.strokeStyle = rand() < 0.75 ? "rgba(60,60,60,0.55)" : "rgba(230,230,230,0.4)";
    r.lineWidth = 0.6 + rand() * 0.8;
    r.beginPath();
    r.moveTo(x, y);
    r.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    r.stroke();
  }
  const rough = finish(rc, [0.6, 0.6], { srgb: false });
  const [pc, p] = canvas(256);
  p.fillStyle = "#FFFFFF";
  p.fillRect(0, 0, 256, 256);
  speckle(p, 256, 256, rand, { count: 260, min: 4, max: 26, colors: ["#C9B48A", "#9E8660", "#E8DCC2"], alpha: 0.16 });
  const patina = finish(pc, [0.9, 0.9]);
  // or ciselé : fins rinceaux et hachures gravés, convertis en carte de relief
  const [cc, cx] = canvas(512);
  cx.fillStyle = "#808080";
  cx.fillRect(0, 0, 512, 512);
  cx.strokeStyle = "#3A3A3A";
  cx.lineCap = "round";
  for (let i = 0; i < 46; i++) {
    const x = rand() * 512, y = rand() * 512, r0 = 10 + rand() * 26;
    cx.lineWidth = 1.4;
    cx.beginPath();
    for (let t = 0; t < 7; t += 0.2) cx.lineTo(x + Math.cos(t) * r0 * (1 - t / 9), y + Math.sin(t) * r0 * (1 - t / 9));
    cx.stroke();
  }
  cx.lineWidth = 0.8;
  cx.strokeStyle = "rgba(40,40,40,0.5)";
  for (let y = 0; y < 512; y += 5) {
    cx.beginPath();
    cx.moveTo(0, y);
    cx.lineTo(512, y + 3);
    cx.stroke();
  }
  const chased = reliefMaps(finish(cc, [0.25, 0.25], { srgb: false }), 2.2, 0.25, 0.5);
  for (const name of ["M_Gold", "M_Bronze", "M_Metal"]) {
    const m = mats[name];
    if (!m || m.userData.pbr) continue;
    m.roughnessMap = rough;
    m.roughness = Math.min(1, m.roughness / 0.59 * 0.95);
    if (name === "M_Gold") {
      m.normalMap = chased.normalMap;
      m.normalScale = new THREE.Vector2(0.6, 0.6);
    }
    if (!m.map) m.map = patina;
    m.needsUpdate = true;
  }
  if (mats.M_Glass) {
    const [gc, g] = canvas(512);
    g.fillStyle = "rgb(20,20,20)";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 160; i++) {
      const x = rand() * 512, y = rand() * 512, a = rand() * Math.PI, l = 10 + rand() * 90;
      g.strokeStyle = `rgba(255,255,255,${0.2 + rand() * 0.35})`;
      g.lineWidth = 0.5 + rand() * 0.6;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    mats.M_Glass.roughnessMap = finish(gc, [0.8, 0.8], { srgb: false });
    mats.M_Glass.roughness = 1;
    mats.M_Glass.needsUpdate = true;
  }
}

/** Occlusion ambiante précalculée dans Cycles (blender/bake_ao.py) : une carte par matériau fusionné,
 *  lue sur le second jeu d'UV (uv1). Elle n'atténue que l'ambiance et les reflets ;
 *  le soleil et les projecteurs restent dynamiques. Les matériaux partagés avec des objets
 *  sans uv1 (portes, socles habillés…) reçoivent une copie sans carte. */
export async function applyBakedAO(mats, root, base = "assets/models/ao/") {
  if (LITE) return; // téléphone : 37 cartes d'AO pèseraient ~160 Mo de mémoire graphique
  let list;
  try {
    const r = await fetch(`${base}ao.json`);
    if (!r.ok) return;
    list = await r.json();
  } catch {
    return;
  }
  // objets sans uv1 qui partagent un matériau cuit : copie du matériau, sans carte d'AO
  const plain = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.name.startsWith("STATIC_")) return;
    const name = o.material?.name;
    if (!list[name] || o.geometry.attributes.uv1) return;
    if (!plain.has(name)) plain.set(name, mats[name].clone());
    o.material = plain.get(name);
  });
  const loader = new THREE.TextureLoader();
  await Promise.all(Object.keys(list).map(async (name) => {
    const m = mats[name];
    if (!m) return;
    try {
      const t = await loader.loadAsync(`${base}${name}.jpg`);
      t.channel = 1;
      t.flipY = false;
      t.colorSpace = THREE.NoColorSpace;
      m.aoMap = t;
      m.aoMapIntensity = 1;
      m.needsUpdate = true;
    } catch {
      /* carte absente : le matériau reste sans AO */
    }
  }));
}
