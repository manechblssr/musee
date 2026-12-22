/**
 * Outils de peinture des surfaces habillées (cartels, panneaux, enseignes...).
 * Chaque surface du GLB porte des UV 0..1 : on retrouve sa taille réelle à partir
 * de la géométrie, puis on peint une toile canvas à la bonne densité de pixels.
 */
import * as THREE from "three";
import { LITE } from "./device.js";
import { icons } from "./icons.js";

export const FONT = {
  display: '"Playfair Display", Georgia, serif',
  body: 'Inter, "Segoe UI", Roboto, sans-serif',
  mono: '"Space Mono", Consolas, monospace',
};

export const INK = {
  cream: "#FAF5EC",
  creamEl: "#FFFCF4",
  surface: "#FFFDF8",
  surfaceMuted: "#F3EBDD",
  text: "#2B1B17",
  muted: "#66574F",
  tertiary: "#9A8A80",
  accent: "#6B1E2E",
  accentPeint: "#6F3946", // le même bordeaux en grand aplat dans les salles : le rendu sature les tons sombres, celui-ci y redonne l'accent
  accentDark: "#A33A4F",
  gold: "#C9A24B",
  border: "#E6DACB",
  ok: "#6F9A76",
  warn: "#C98A3E",
  err: "#A4574C",
  night: "#1E1512",
  nightEl: "#261B16",
  nightText: "#F3E9DC",
  nightMuted: "#B8A79B",
};

export const STATUS_COLOR = { ok: INK.ok, warn: INK.warn, err: INK.err, award: INK.gold };

/** Charge les polices avant de peindre (sinon le canvas retombe sur une police système). */
export function loadFonts() {
  const specs = [
    `700 64px ${FONT.display}`,
    `italic 400 64px ${FONT.display}`,
    `400 64px ${FONT.display}`,
    `400 32px ${FONT.body}`,
    `600 32px ${FONT.body}`,
    `400 32px ${FONT.mono}`,
    `700 32px ${FONT.mono}`,
  ];
  return Promise.race([
    Promise.all(specs.map((s) => document.fonts.load(s))).catch(() => {}),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
}

/**
 * Repère d'une surface plane dans le monde, déduit de trois sommets et de leurs UV :
 * P = O + Ux * u + Vy * v. Renvoie centre, axes, taille et normale.
 */
export function surfaceFrame(mesh) {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const P = (i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
  // glTF place l'origine des UV en haut à gauche : on revient au repère de Blender (bas à gauche)
  const T = (i) => {
    const t = new THREE.Vector2().fromBufferAttribute(uv, i);
    t.y = 1 - t.y;
    return t;
  };
  // trois coins de la toile : même sur une page courbe, ils donnent son plan moyen
  let a = 0, b = 0, c = 0;
  const m = [Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.count; i++) {
    const { x, y } = T(i);
    if (x + y < m[0]) { m[0] = x + y; a = i; }
    if (x - y > m[1]) { m[1] = x - y; b = i; }
    if (y - x > m[2]) { m[2] = y - x; c = i; }
  }
  const pa = P(a);
  const ta = T(a);
  const e1 = P(b).sub(pa);
  const e2 = P(c).sub(pa);
  const t1 = T(b).sub(ta);
  const t2 = T(c).sub(ta);
  const det = t1.x * t2.y - t1.y * t2.x;
  const U = e1.clone().multiplyScalar(t2.y).sub(e2.clone().multiplyScalar(t1.y)).divideScalar(det);
  const V = e2.clone().multiplyScalar(t1.x).sub(e1.clone().multiplyScalar(t2.x)).divideScalar(det);
  const origin = pa.clone().sub(U.clone().multiplyScalar(ta.x)).sub(V.clone().multiplyScalar(ta.y));
  const center = origin.clone().add(U.clone().multiplyScalar(0.5)).add(V.clone().multiplyScalar(0.5));
  const normal = U.clone().cross(V).normalize();
  return { center, U, V, normal, width: U.length(), height: V.length() };
}

/** Toile à la bonne densité pour une surface de w x h mètres. */
export function makeCanvas(w, h, ppm, max = LITE ? 1024 : 2048) {
  if (LITE) ppm *= 0.6; // téléphone : panneaux peints en résolution réduite (mémoire graphique)
  let cw = Math.round(w * ppm);
  let ch = Math.round(h * ppm);
  const k = Math.min(1, max / Math.max(cw, ch));
  cw = Math.max(16, Math.round(cw * k));
  ch = Math.max(16, Math.round(ch * k));
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext("2d");
  return { c, ctx, W: cw, H: ch, u: cw / w };
}

export function canvasTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false; // convention des UV glTF : le haut du canvas correspond à v = 0
  return t;
}

/** Peinture terminée : la toile rend sa mémoire dès que la carte graphique en a la copie (elle ne sera plus repeinte). */
export function toileFinie(t) {
  t.onUpdate = () => {
    t.onUpdate = null;
    t.image.width = t.image.height = 0;
  };
  t.needsUpdate = true;
}

/** Ponctuation française : jamais de « ? » ni de guillemet seul en début ou en fin de ligne. */
const insecable = (t) => String(t).replace(/ ([?!:;»])/g, "\u00A0$1").replace(/« /g, "«\u00A0");

/** Texte sur plusieurs lignes ; renvoie l'ordonnée sous le dernier trait. */
export function wrap(ctx, text, x, y, maxW, lineH, { maxLines = 99, align = "left" } = {}) {
  const lines = [];
  let line = "";
  for (const w of insecable(text).split(/[ \t\n]+/)) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  // pendant un ajustement (fitPaint), un texte trop long réduit d'abord sa police ;
  // les points de suspension ne viennent qu'au dernier passage, à la plus petite taille
  if (lines.length > maxLines && ctx.__fitting && !ctx.__lastPass) {
    ctx.__bottom = Infinity;
  } else if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxW && last.length) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  ctx.textAlign = align;
  const lh = lineH * (ctx.__fs ?? 1); // interligne réduit avec la police quand le texte est ajusté
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + lines.length * lh;
}

/**
 * Peinture ajustée d'un panneau, d'un cartel ou d'une enseigne : le texte ne touche jamais les bordures.
 * - chaque ligne trop longue pour l'espace entre son point d'ancrage et la marge intérieure est
 *   rendue dans une police plus petite (pas de compression horizontale) ;
 * - si le bas du texte passe sous la marge, toute la surface est repeinte avec des polices et des
 *   interlignes réduits de 8 % en 8 %, jusqu'à ce qu'elle tienne.
 * Les textes dessinés dans un repère transformé (tournés, déplacés) ne sont pas mesurés.
 */
export function fitPaint(ctx, W, H, paint, { margin = 0.055 } = {}) {
  const M = Math.min(W, H) * margin;
  const proto = CanvasRenderingContext2D.prototype;
  const fontDesc = Object.getOwnPropertyDescriptor(proto, "font");
  const scaled = (font, k) => font.replace(/(\d+(?:\.\d+)?)px/, (_, n) => `${(Number(n) * k).toFixed(1)}px`);
  Object.defineProperty(ctx, "font", {
    configurable: true,
    get() { return fontDesc.get.call(this); },
    set(v) { fontDesc.set.call(this, (ctx.__fs ?? 1) === 1 ? v : scaled(v, ctx.__fs)); },
  });
  ctx.fillText = function (text, x, y, maxW) {
    const t = this.getTransform();
    if (!t.isIdentity) return proto.fillText.call(this, text, x, y, maxW);
    const al = this.textAlign;
    const avail = al === "center" ? 2 * Math.min(x - M, W - M - x) : al === "right" || al === "end" ? x - M : W - M - x;
    const font = fontDesc.get.call(this);
    let w = this.measureText(text).width;
    if (avail > 8 && w > avail) {
      fontDesc.set.call(this, scaled(font, Math.max(0.45, avail / w)));
      w = this.measureText(text).width;
    }
    const m = this.measureText(text);
    ctx.__bottom = Math.max(ctx.__bottom ?? 0, y + (m.actualBoundingBoxDescent || 0));
    proto.fillText.call(this, text, x, y, maxW);
    fontDesc.set.call(this, font);
  };
  ctx.__fitting = true;
  for (let i = 0, fs = 1; i < 10; i++, fs *= 0.92) {
    ctx.__lastPass = i === 9;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.restore();
    ctx.__fs = fs;
    ctx.__bottom = 0;
    paint();
    if (ctx.__bottom <= H - M) break;
  }
  delete ctx.font;
  delete ctx.fillText;
  ctx.__fs = 1;
  ctx.__fitting = false;
}

export function rule(ctx, x, y, w, color = INK.accent, lw = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
}

/** Icône du HUD (core/icons.js) tracée au trait sur une toile, centrée en (cx, cy) : mêmes formes à l'écran et dans le décor. */
export function icone(ctx, nom, cx, cy, taille, { couleur = INK.accent, angle = 0, trait = 1.6 } = {}) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(taille / 24, taille / 24);
  ctx.translate(-12, -12);
  ctx.strokeStyle = ctx.fillStyle = couleur;
  ctx.lineWidth = trait;
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [, forme, attributs] of (icons[nom] ?? "").matchAll(/<(path|circle|rect)\s([^>]*?)\/?>/g)) {
    const v = (n) => attributs.match(new RegExp(`(?:^|\\s)${n}="([^"]*)"`))?.[1];
    const p = new Path2D(forme === "path" ? v("d") : undefined);
    if (forme === "circle") p.arc(+v("cx"), +v("cy"), +v("r"), 0, Math.PI * 2);
    if (forme === "rect") p.roundRect(+v("x"), +v("y"), +v("width"), +v("height"), +(v("rx") ?? 0));
    if (v("fill") === "currentColor") ctx.fill(p);
    if (v("stroke") !== "none") ctx.stroke(p);
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Carton imprimé de musée : teinte crème, nuages de fibres, grain fin et bords à peine plus sombres
 * (la lumière glisse sur un papier épais). Pas de filet doré : la hiérarchie vient de la typographie.
 */
export function paper(ctx, W, H, { tone = "#F2E9D8" } = {}) {
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, W, H);
  const r = Math.max(W, H);
  // nuages de fibres : grandes taches très légères
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * W, y = Math.random() * H, rad = r * (0.08 + Math.random() * 0.22);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, i % 2 ? "rgba(122,106,98,.045)" : "rgba(255,255,255,.07)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // fibres : petits traits orientés au hasard
  ctx.lineWidth = Math.max(0.6, r / 1400);
  for (let i = 0; i < (W * H) / 2600; i++) {
    const x = Math.random() * W, y = Math.random() * H, a = Math.random() * Math.PI, l = r * (0.004 + Math.random() * 0.01);
    ctx.strokeStyle = i % 3 ? "rgba(122,106,98,.07)" : "rgba(255,255,255,.12)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // grain
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < (W * H) / 700; i++) {
    ctx.fillStyle = i % 2 ? "#5A4A42" : "#FFFFFF";
    ctx.fillRect(Math.random() * W, Math.random() * H, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;
  // bords légèrement plus sombres
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, r * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(90,60,40,.09)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

/** Petite capitale d'étiquette : Inter demi-gras, couleur d'accent, casse normale. */
export function kicker(ctx, text, x, y, size, color = INK.accent) {
  ctx.fillStyle = color;
  ctx.font = `600 ${Math.round(size)}px ${FONT.body}`;
  ctx.fillText(text, x, y);
}
