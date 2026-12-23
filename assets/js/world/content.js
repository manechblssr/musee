/**
 * Interface diégétique : tout ce qui se lit dans le décor est peint ici, sur les
 * surfaces nommées du GLB (cartels, panneaux, enseignes, cartes, livre d'or, carte au sol).
 * Renvoie aussi le registre des objets interactifs et l'action associée à chacun.
 */
import { L, LANG } from "../core/i18n.js";
import * as THREE from "three";
import { profile } from "../data/profile.js";
import { exhibitById, exhibitsInRoom, mediumLine } from "../data/collection.js";
import { rooms } from "../data/rooms.js";
import { museum, galleryStats } from "../data/musee.js";

// œuvres de la galerie par technique (totem de la Salle 3), calculées depuis galerie.json au chargement
let galleryCounts = { dessin: 0, peinture: 0, total: 0 };
import { FONT, INK, STATUS_COLOR, canvasTexture, fitPaint, icone, makeCanvas, paper, kicker, roundRect, rule, surfaceFrame, toileFinie, wrap } from "../core/canvas.js";
import { icons } from "../core/icons.js";
import { chargerImage } from "../core/reseau.js";
import { TACTILE, consigne } from "../core/device.js";
import { paintArtwork } from "./paintings.js";
import { buildGallery } from "./galerie.js";
import { drawMap, drawPlayerMarker, regionAt, REPERE_CLAIR } from "../ui/map.js";
import { eclairer, mobile } from "./matieres.js";

const AXE_Z = new THREE.Vector3(0, 0, 1);

/** Image de chaque projet, affichée dans son tableau de la Grande Salle Rouge. */
const PROJECT_IMAGES = {
  "ou-est-mon-livre": "assets/projets/ou-est-mon-livre.jpg",
  smartline: "assets/projets/smartline.jpg",
  "biblio-b1": "assets/projets/biblio-b1.jpg",
};

const SIGN_TARGET = { SIGN_rouge: "rouge", SIGN_expo: "expo", SIGN_boutique: "boutique", SIGN_wc_door: "wc" };

function surfaceMaterial(tex, { emissive = 0.1, transparent = false } = {}) {
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.82,
    emissive: "#ffffff",
    emissiveMap: tex,
    emissiveIntensity: emissive,
    transparent,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/* ------------------------------------------------------------------------ */
/* Peintres                                                                  */
/* ------------------------------------------------------------------------ */

function statusPill(ctx, x, y, h, status, label, { droite = false } = {}) {
  ctx.font = `600 ${Math.round(h * 0.5)}px ${FONT.body}`;
  const isAward = status === "award";
  const w = ctx.measureText(label).width + h * 1.45;
  if (droite) x -= w;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = isAward ? "rgba(201, 162, 75, 0.22)" : `${STATUS_COLOR[status] ?? INK.muted}26`;
  ctx.fill();
  if (isAward) {
    ctx.strokeStyle = "rgba(180, 132, 38, 0.65)";
    ctx.lineWidth = Math.max(1.5, h * 0.045);
    ctx.stroke();
    // médaille : deux pans de ruban et un disque
    const mx = x + h * 0.5;
    ctx.fillStyle = INK.accent;
    ctx.beginPath();
    ctx.moveTo(mx - h * 0.2, y + h * 0.18); ctx.lineTo(mx + h * 0.2, y + h * 0.18); ctx.lineTo(mx, y + h * 0.52);
    ctx.fill();
    ctx.fillStyle = "#B48426";
    ctx.beginPath();
    ctx.arc(mx, y + h * 0.62, h * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7A5312";
  } else {
    ctx.fillStyle = STATUS_COLOR[status] ?? INK.muted;
    ctx.beginPath();
    ctx.arc(x + h * 0.5, y + h / 2, h * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK.text;
  }
  ctx.textAlign = "left";
  ctx.fillText(label, x + h * 0.85, y + h * 0.68);
  return w;
}

function paintCartel(ctx, W, H, ex) {
  paper(ctx, W, H);
  const m = W * 0.07;
  ctx.textAlign = "left";
  kicker(ctx, `N° ${ex.numeral}, ${rooms[ex.room].name}`, m, m + H * 0.04, H * 0.06);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.11)}px ${FONT.display}`;
  let y = wrap(ctx, ex.title, m, m + H * 0.18, W - 2 * m, H * 0.12, { maxLines: 2 });
  ctx.fillStyle = INK.muted;
  ctx.font = `italic 400 ${Math.round(H * 0.065)}px ${FONT.display}`;
  y = wrap(ctx, `${ex.year}. ${mediumLine(ex)}`, m, y + H * 0.02, W - 2 * m, H * 0.075, { maxLines: 2 });
  rule(ctx, m, y + H * 0.01, W * 0.06, INK.accent, H * 0.012);
  ctx.fillStyle = INK.text;
  ctx.font = `400 ${Math.round(H * 0.056)}px ${FONT.body}`;
  wrap(ctx, ex.summary, m, y + H * 0.09, W - 2 * m, H * 0.07, { maxLines: 3 });
  statusPill(ctx, m, H - m - H * 0.1, H * 0.1, ex.status, ex.statusLabel);
  ctx.fillStyle = INK.accent;
  ctx.textAlign = "right";
  ctx.font = `italic 400 ${Math.round(H * 0.065)}px ${FONT.display}`;
  ctx.fillText(L("Voir de près", "See up close"), W - m, H - m - H * 0.03);
}
function panelHeader(ctx, W, H, kick, title) {
  const m = W * 0.07;
  ctx.textAlign = "left";
  kicker(ctx, kick, m, m + H * 0.035, H * 0.042);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.11)}px ${FONT.display}`;
  ctx.fillText(title, m, m + H * 0.16);
  rule(ctx, m, m + H * 0.205, W * 0.06, INK.accent, H * 0.012);
  return { m, y: m + H * 0.27, bas: H - m * 0.85 };
}
/** Panneau mural imprimé : carton crème, bande de couleur sur le bord gauche (bordeaux, prune ou nuit). */
function darkPanel(ctx, W, H, base = INK.accent) {
  paper(ctx, W, H);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W * 0.022, H);
}

const essai = document.createElement("canvas").getContext("2d");
/**
 * Le texte d'un panneau prend la plus grande taille qui tient dans le cadre : `poser(contexte, k)` met en page
 * à l'échelle `k` et renvoie l'ordonnée de sa dernière ligne, qui doit rester au-dessus de `bas`.
 * Les essais se font hors écran ; seule la bonne échelle est peinte.
 */
function auPlusGrand(ctx, bas, poser, { max = 1.9, min = 0.7 } = {}) {
  let k = max;
  while (k > min && poser(essai, k) > bas) k -= 0.03;
  return poser(ctx, k);
}

const PANELS = {
  PANEL_profil(ctx, W, H) {
    darkPanel(ctx, W, H);
    const m = W * 0.07, pied = H - m * 0.9;
    ctx.textAlign = "left";
    kicker(ctx, `${museum.hall.kicker}, ${museum.hall.curator.toLowerCase()}`, m, m + H * 0.035, H * 0.042);
    ctx.fillStyle = INK.text;
    // nom complet sur une ligne : la taille se réduit si le panneau est trop étroit
    const nameSize = Math.round(H * 0.18);
    ctx.font = `700 ${nameSize}px ${FONT.display}`;
    const fit = Math.min(1, (W - 2 * m) / ctx.measureText(profile.fullName).width);
    ctx.font = `700 ${Math.floor(nameSize * fit)}px ${FONT.display}`;
    ctx.fillText(profile.fullName, m, m + H * 0.205);
    ctx.fillStyle = INK.accent;
    ctx.font = `italic 400 ${Math.round(H * 0.068)}px ${FONT.display}`;
    ctx.fillText(profile.role, m, m + H * 0.3);
    rule(ctx, m, m + H * 0.34, W * 0.14, INK.accent, H * 0.006);
    auPlusGrand(ctx, pied - H * 0.095, (c, k) => {
      const t = H * 0.04 * k, ligne = t * 1.46;
      c.fillStyle = INK.text;
      c.font = `400 ${Math.round(t)}px ${FONT.body}`;
      return wrap(c, profile.intro, m, m + H * 0.355 + ligne, W - 2 * m, ligne) - ligne;
    });
    ctx.fillStyle = INK.muted;
    ctx.font = `500 ${Math.round(H * 0.038)}px ${FONT.body}`;
    ctx.fillText(`${profile.location}. ${profile.availability.label}.`, m, pied);
  },
  PANEL_demarche(ctx, W, H) {
    darkPanel(ctx, W, H);
    const { m, y, bas } = panelHeader(ctx, W, H, museum.hall.kicker, museum.hall.approach);
    const nums = ["I", "II", "III"], x = m + W * 0.1;
    auPlusGrand(ctx, bas, (c, k) => {
      const t = H * 0.036 * k, ligne = t * 1.44, titre = H * 0.052 * k;
      let v = y, fin = y;
      c.textAlign = "left";
      profile.approach.forEach((a, i) => {
        c.fillStyle = INK.accent;
        c.font = `italic 400 ${Math.round(titre * 1.45)}px ${FONT.display}`;
        c.fillText(nums[i], m, v + titre);
        c.fillStyle = INK.text;
        c.font = `700 ${Math.round(titre)}px ${FONT.display}`;
        c.fillText(a.title, x, v + titre * 0.95);
        c.font = `400 ${Math.round(t)}px ${FONT.body}`;
        const apres = wrap(c, a.text, x, v + titre * 0.95 + ligne * 1.12, W - m - x, ligne);
        fin = apres - ligne;
        v = apres + t * 0.6;
      });
      return fin;
    });
  },
  PANEL_parcours(ctx, W, H) {
    darkPanel(ctx, W, H, "#3E2628");
    const { m, y, bas } = panelHeader(ctx, W, H, museum.hall.kicker, museum.hall.journey);
    const lineX = m + W * 0.02, x = lineX + W * 0.04;
    ctx.strokeStyle = INK.accent;
    ctx.lineWidth = H * 0.004;
    ctx.beginPath();
    ctx.moveTo(lineX, y);
    ctx.lineTo(lineX, bas);
    ctx.stroke();
    auPlusGrand(ctx, bas, (c, k) => {
      const t = H * 0.033 * k, ligne = t * 1.4, titre = H * 0.038 * k;
      let v = y, fin = y;
      c.textAlign = "left";
      for (const block of profile.timeline) {
        c.fillStyle = INK.accent;
        c.beginPath();
        c.arc(lineX, v + titre * 0.62, H * 0.014, 0, Math.PI * 2);
        c.fill();
        c.font = `600 ${Math.round(titre)}px ${FONT.body}`;
        c.fillText(block.tense, x, v + titre);
        v += titre + ligne * 1.25;
        c.fillStyle = INK.text;
        c.font = `400 ${Math.round(t)}px ${FONT.body}`;
        for (const item of block.items) {
          v = wrap(c, item.text, x, v, W - m - x, ligne);
          fin = v - ligne;
          v += t * 0.42;
        }
        v += t * 0.1;
      }
      return fin;
    });
  },
  PANEL_visite(ctx, W, H) {
    darkPanel(ctx, W, H, "#3E2628");
    const { m, y, bas } = panelHeader(ctx, W, H, museum.hall.kicker, museum.hall.guide);
    auPlusGrand(ctx, bas, (c, k) => {
      const t = H * 0.034 * k, pas = t * 2.5;
      let v = y + t * 1.1, large = 0;
      c.textAlign = "left";
      for (const [touche, sens] of museum.hall.controls) {
        c.font = `700 ${Math.round(t)}px ${FONT.mono}`;
        const kw = c.measureText(touche).width + t * 1.2;
        roundRect(c, m, v - t * 1.18, kw, t * 1.72, t * 0.36);
        c.fillStyle = "rgba(201,162,75,.18)";
        c.fill();
        c.strokeStyle = INK.accent;
        c.lineWidth = 2;
        c.stroke();
        c.fillStyle = INK.text;
        c.fillText(touche, m + t * 0.6, v);
        c.font = `400 ${Math.round(t)}px ${FONT.body}`;
        c.fillText(sens, m + kw + t * 0.8, v);
        large = Math.max(large, m + kw + t * 0.8 + c.measureText(sens).width);
        v += pas;
      }
      return large > W - m * 0.8 ? Infinity : v - pas + t * 0.5;
    });
  },
  PANEL_expo(ctx, W, H) {
    darkPanel(ctx, W, H, "#1E1512");
    const { m, y, bas } = panelHeader(ctx, W, H, museum.expo.kicker, museum.expo.title);
    auPlusGrand(ctx, bas, (c, k) => {
      const t = H * 0.042 * k, ligne = t * 1.46;
      c.textAlign = "left";
      c.fillStyle = INK.text;
      c.font = `400 ${Math.round(t)}px ${FONT.body}`;
      const v = wrap(c, museum.expo.text, m, y + ligne, W - 2 * m, ligne);
      c.fillStyle = INK.accent;
      c.font = `600 ${Math.round(t)}px ${FONT.body}`;
      return wrap(c, museum.expo.hint, m, v + t * 0.55, W - 2 * m, ligne) - ligne;
    });
  },
  PANEL_boutique(ctx, W, H) {
    paper(ctx, W, H);
    const { m, y } = panelHeader(ctx, W, H, museum.boutique.kicker, museum.boutique.title);
    const a = profile.availability;
    statusPill(ctx, W - m, m + H * 0.07, H * 0.085, a.status, a.label, { droite: true });
    // l'adresse, en clair et cliquable : c'est l'information qu'on vient chercher ici
    const mail = profile.contacts.find((x) => x.id === "mail");
    const pied = H - m * 0.62, ligneAdresse = pied - H * 0.075;
    ctx.textAlign = "left";
    ctx.fillStyle = INK.accent;
    ctx.font = `600 ${Math.round(H * 0.078)}px ${FONT.body}`;
    icone(ctx, "mail", m + H * 0.045, ligneAdresse - H * 0.027, H * 0.1, { trait: 1.8 });
    ctx.fillText(mail.value, m + H * 0.12, ligneAdresse);
    ctx.fillStyle = INK.muted;
    ctx.font = `400 ${Math.round(H * 0.04)}px ${FONT.body}`;
    ctx.fillText(`${a.detail} ${consigne(L("Cliquez pour écrire.", "Click to write."), L("Touchez pour écrire.", "Tap to write."))}`, m, pied);
    const filet = ligneAdresse - H * 0.105;
    rule(ctx, m, filet, W - 2 * m, "rgba(201,162,75,.6)", H * 0.004);
    // trois lignes d'annuaire : le lieu à gauche, ce qu'on y fait à droite
    const xd = m + W * 0.23;
    auPlusGrand(ctx, filet - H * 0.045, (c, k) => {
      const t = H * 0.042 * k, ligne = t * 1.38;
      let v = y + t * 0.6, fin = v;
      c.textAlign = "left";
      for (const [lieu, usage] of museum.boutique.rows) {
        c.fillStyle = INK.accent;
        c.font = `700 ${Math.round(t * 1.18)}px ${FONT.display}`;
        if (c.measureText(lieu).width > W * 0.21) return Infinity;
        c.fillText(lieu, m, v);
        c.fillStyle = INK.text;
        c.font = `400 ${Math.round(t)}px ${FONT.body}`;
        const apres = wrap(c, usage, xd, v, W - m - xd, ligne);
        fin = apres - ligne;
        v = apres + t * 0.35;
      }
      return fin;
    });
  },
  PANEL_reseaux(ctx, W, H) {
    ctx.fillStyle = INK.text;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK.gold;
    ctx.textAlign = "center";
    ctx.font = `italic 400 ${Math.round(H * 0.5)}px ${FONT.display}`;
    ctx.fillText(museum.boutique.cards, W / 2, H * 0.66);
  },
  PLAQUE_wc_hommes(ctx, W, H) {
    paintWcPlaque(ctx, W, H, ...museum.wc.men);
  },
  PLAQUE_wc_dames(ctx, W, H) {
    paintWcPlaque(ctx, W, H, ...museum.wc.women);
  },
  PLAQUE_wc_sens(ctx, W, H) {
    paintWcSens(ctx, W, H, museum.wc.women[0], museum.wc.men[0]);
  },
  PLAQUE_rouge(ctx, W, H) {
    paper(ctx, W, H);
    const m = W * 0.08;
    ctx.textAlign = "left";
    kicker(ctx, museum.rouge.plaque, m, m + H * 0.04, H * 0.066);
    ctx.fillStyle = INK.text;
    ctx.font = `700 ${Math.round(H * 0.125)}px ${FONT.display}`;
    ctx.fillText(museum.rouge.title, m, m + H * 0.19);
    ctx.font = `400 ${Math.round(H * 0.058)}px ${FONT.body}`;
    ctx.fillStyle = INK.muted;
    ctx.fillText(museum.rouge.lead, m, m + H * 0.285);
    auPlusGrand(ctx, H - m, (c, k) => {
      const t = H * 0.06 * k, pas = t * 1.62;
      let v = m + H * 0.33 + pas * 0.9;
      c.textAlign = "left";
      for (const ex of exhibitsInRoom("rouge")) {
        c.fillStyle = INK.accent;
        c.font = `italic 700 ${Math.round(t * 1.08)}px ${FONT.display}`;
        c.fillText(ex.numeral, m, v);
        c.fillStyle = INK.text;
        c.font = `400 ${Math.round(t)}px ${FONT.body}`;
        c.fillText(ex.title, m + W * 0.12, v);
        v += pas;
      }
      return v - pas;
    });
  },
};

/* Toilettes, billetterie --------------------------------------------------- */

/** Plaque crème imprimée, nom en bordeaux, bande de couleur en pied. */
function paintWcPlaque(ctx, W, H, title, sub) {
  paper(ctx, W, H);
  ctx.fillStyle = INK.accent;
  ctx.fillRect(0, H * 0.93, W, H * 0.07);
  ctx.textAlign = "center";
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(H * 0.36)}px ${FONT.display}`;
  ctx.fillText(title, W / 2, H * 0.56);
  ctx.fillStyle = INK.muted;
  ctx.font = `italic 400 ${Math.round(H * 0.13)}px ${FONT.display}`;
  ctx.fillText(sub, W / 2, H * 0.78);
}

/** Plaque émaillée entre les deux portes : à chaque bout, une flèche et le côté où elle mène. */
function paintWcSens(ctx, W, H, gauche, droite) {
  ctx.fillStyle = INK.accentPeint;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = H * 0.014;
  ctx.strokeRect(H * 0.085, H * 0.085, W - H * 0.17, H * 0.83);
  ctx.fillStyle = INK.gold;
  ctx.fillRect(W / 2 - H * 0.007, H * 0.24, H * 0.014, H * 0.52);
  const fleche = H * 0.42, ecart = H * 0.16;
  let corps = H * 0.44;
  const police = () => { ctx.font = `700 ${Math.round(corps)}px ${FONT.display}`; };
  const large = (mot) => fleche + ecart + ctx.measureText(mot).width;
  police();
  while (corps > H * 0.2 && Math.max(large(gauche), large(droite)) > W / 2 - H * 0.8) { corps -= 2; police(); }
  ctx.fillStyle = INK.creamEl;
  for (const [mot, sens] of [[gauche, 1], [droite, -1]]) {   // chaque groupe est centré dans sa moitié, flèche vers la porte
    const bord = W / 2 - sens * (W / 4 + large(mot) / 2);
    icone(ctx, "arrowLeft", bord + (sens * fleche) / 2, H / 2, fleche, { couleur: "#E9D3A0", angle: sens > 0 ? 0 : Math.PI, trait: 2 });
    ctx.textAlign = sens > 0 ? "left" : "right";
    ctx.fillText(mot, bord + sens * (fleche + ecart), H / 2 + corps * 0.33);
  }
}

/** Billet du dessus de la pile : talon bordeaux perforé, titre gravé, numéro. */
export function paintTicketFace(ctx, W, H, { number = 127 } = {}) {
  ctx.fillStyle = "#F4E9D4";
  ctx.fillRect(0, 0, W, H);
  const stub = W * 0.24;
  ctx.fillStyle = INK.accent;
  ctx.fillRect(W - stub, 0, stub, H);
  ctx.fillStyle = "#F4E9D4";
  for (let y = H * 0.06; y < H; y += H * 0.1) {
    ctx.beginPath();
    ctx.arc(W - stub, y, H * 0.022, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = INK.accent;
  ctx.fillRect(0, 0, W - stub, H * 0.06);
  ctx.textAlign = "left";
  ctx.fillStyle = INK.accent;
  ctx.font = `italic 400 ${Math.round(H * 0.12)}px ${FONT.display}`;
  ctx.fillText(museum.name, H * 0.18, H * 0.3);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.2)}px ${FONT.display}`;
  ctx.fillText(museum.boutique.ticket, H * 0.18, H * 0.56);
  ctx.fillStyle = INK.muted;
  ctx.font = `400 ${Math.round(H * 0.1)}px ${FONT.body}`;
  ctx.fillText(museum.boutique.ticketValid, H * 0.18, H * 0.78);
  ctx.save();
  ctx.translate(W - stub / 2, H / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.fillStyle = "#F4E9D4";
  ctx.font = `700 ${Math.round(H * 0.13)}px ${FONT.mono}`;
  ctx.fillText(`N° ${String(number).padStart(6, "0")}`, 0, H * 0.05);
  ctx.restore();
}

/** Inscription tracée sur le miroir : lettres claires et diffuses, comme un verre dépoli. */
function paintMirrorNote(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = `italic 400 ${Math.round(H * 0.42)}px ${FONT.display}`;
  ctx.shadowColor = "rgba(255,255,255,.55)";
  ctx.shadowBlur = H * 0.06;
  ctx.fillStyle = "rgba(250,247,240,.62)";
  // le cœur est dessiné : tapé au clavier, certains téléphones en font un emoji rouge
  const cx = W * 0.96 - H * 0.17, cy = H * 0.53, r = H * 0.15;
  const coeur = new Path2D();
  coeur.moveTo(cx, cy + r);
  coeur.bezierCurveTo(cx - r * 1.5, cy, cx - r * 0.95, cy - r * 1.1, cx, cy - r * 0.35);
  coeur.bezierCurveTo(cx + r * 0.95, cy - r * 1.1, cx + r * 1.5, cy, cx, cy + r);
  ctx.fillText("Pour ma dame", W * 0.96 - H * 0.44, H * 0.52);
  ctx.fill(coeur);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,255,255,.35)";
  ctx.lineWidth = Math.max(1, H * 0.008);
  ctx.strokeText("Pour ma dame", W * 0.96 - H * 0.44, H * 0.52);
  ctx.stroke(coeur);
}

/* Totems signalétiques ----------------------------------------------------- */
function totemFrame(ctx, W, H, kick, title) {
  paper(ctx, W, H);
  ctx.fillStyle = INK.accent;
  ctx.fillRect(0, 0, W, W * 0.03);
  const m = W * 0.09;
  ctx.textAlign = "left";
  kicker(ctx, kick, m, m * 1.75, W * 0.062);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(W * 0.135)}px ${FONT.display}`;
  const y = wrap(ctx, title, m, m * 1.75 + W * 0.16, W - 2 * m, W * 0.14);
  rule(ctx, m, y - W * 0.055, W * 0.12, INK.accent, W * 0.014);
  return { m, y: y + W * 0.05 };
}

function paintTotemOrientation(ctx, W, H) {
  let { m, y } = totemFrame(ctx, W, H, museum.hall.orientationTitle, "Orientation");
  const rows = museum.hall.orientation;
  const step = (H - y - m * 0.6) / rows.length, x = m + W * 0.21;
  for (const [angle, id, how] of rows) {
    icone(ctx, "arrowLeft", m + W * 0.06, y + W * 0.075, W * 0.17, { angle: (angle * Math.PI) / 180, trait: 2 });
    ctx.fillStyle = INK.text;
    ctx.textAlign = "left";
    ctx.font = `700 ${Math.round(W * 0.092)}px ${FONT.display}`;
    const apres = wrap(ctx, rooms[id].name, x, y + W * 0.1, W - m * 0.7 - x, W * 0.1, { maxLines: 2 });
    ctx.fillStyle = INK.muted;
    ctx.font = `400 ${Math.round(W * 0.06)}px ${FONT.body}`;
    ctx.fillText(L(`${how}, salle ${rooms[id].key}`, `${how}, room ${rooms[id].key}`), x, apres - W * 0.012);
    y += step;
  }
}

const fmtTime = (d) => (d ? d.toLocaleTimeString(LANG === "en" ? "en-GB" : "fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—");

export function paintTotemJour(ctx, W, H, info) {
  let { m, y } = totemFrame(ctx, W, H, L("Aujourd'hui au musée", "Today at the museum"), info ? info.label : L("Lumière du jour", "Daylight"));
  if (!info) return;
  const date = info.time.toLocaleDateString(LANG === "en" ? "en-GB" : "fr-FR", { weekday: "long", day: "numeric", month: "long" });
  ctx.fillStyle = INK.text;
  ctx.textAlign = "left";
  ctx.font = `italic 400 ${Math.round(W * 0.085)}px ${FONT.display}`;
  ctx.fillText(date.charAt(0).toUpperCase() + date.slice(1), m, y + W * 0.05);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(W * 0.25)}px ${FONT.mono}`;
  ctx.fillText(fmtTime(info.time), m - W * 0.012, y + W * 0.34);
  if (info.preview) {
    ctx.fillStyle = "#8A5A12";
    ctx.font = `700 ${Math.round(W * 0.056)}px ${FONT.body}`;
    ctx.fillText(L("Aperçu du cycle", "Cycle preview"), m, y + W * 0.44);
  }
  y += W * 0.6;
  const rows = [
    [L("Lever du soleil", "Sunrise"), fmtTime(info.rise)],
    [L("Coucher du soleil", "Sunset"), fmtTime(info.set)],
  ];
  for (const [k, v] of rows) {
    ctx.fillStyle = INK.muted;
    ctx.font = `400 ${Math.round(W * 0.066)}px ${FONT.body}`;
    ctx.fillText(k, m, y);
    ctx.fillStyle = INK.accent;
    ctx.textAlign = "right";
    ctx.font = `700 ${Math.round(W * 0.07)}px ${FONT.mono}`;
    ctx.fillText(v, W - m, y);
    ctx.textAlign = "left";
    y += W * 0.125;
  }
  const notes = {
    aube: L("Le jour se lève sur la verrière ; les luminaires s'éteignent un à un.", "Day breaks over the glass roof; the lights go out one by one."),
    jour: L("Lumière naturelle par la verrière et les fenêtres hautes.", "Natural light through the glass roof and the high windows."),
    crepuscule: L("Le soleil rase les fenêtres ; les appliques s'allument.", "The sun skims the windows; the wall lights come on."),
    nuit: L("Visite nocturne : lustres et appliques allumés, étoiles sur la verrière.", "Night visit: chandeliers and wall lights on, stars over the glass roof."),
  };
  ctx.fillStyle = INK.text;
  ctx.font = `400 ${Math.round(W * 0.068)}px ${FONT.body}`;
  wrap(ctx, notes[info.phase], m, y + W * 0.07, W - 2 * m, W * 0.096, { maxLines: 5 });
  ctx.fillStyle = INK.muted;
  ctx.font = `400 ${Math.round(W * 0.054)}px ${FONT.body}`;
  wrap(ctx, L("Synchronisé sur l'heure de votre appareil", "Synced to your device's time"), m, H - m * 1.75, W - 2 * m, W * 0.074);
}

function paintTotemExpo(ctx, W, H) {
  let { m, y } = totemFrame(ctx, W, H, museum.expo.kicker.split(", ")[0], museum.expo.totemTitle);
  const rows = museum.expo.totem(galleryCounts);
  const pied = W * 0.5, step = (H - y - pied) / rows.length, x = m + W * 0.3;
  for (const [n, what, how] of rows) {
    ctx.textAlign = "left";
    ctx.fillStyle = INK.accent;
    ctx.font = `700 ${Math.round(W * 0.19)}px ${FONT.display}`;
    if (n) ctx.fillText(n, m, y + W * 0.16);
    else icone(ctx, "reset", m + W * 0.09, y + W * 0.1, W * 0.2, { trait: 1.9 });
    ctx.fillStyle = INK.text;
    ctx.font = `700 ${Math.round(W * 0.092)}px ${FONT.display}`;
    ctx.fillText(what, x, y + W * 0.09);
    ctx.fillStyle = INK.muted;
    ctx.font = `400 ${Math.round(W * 0.062)}px ${FONT.body}`;
    wrap(ctx, how, x, y + W * 0.18, W - m * 0.7 - x, W * 0.08, { maxLines: 2 });
    y += step;
  }
  ctx.fillStyle = "#3D6B4A";
  ctx.font = `400 ${Math.round(W * 0.056)}px ${FONT.body}`;
  wrap(ctx, museum.expo.totemHint, m, H - pied + W * 0.12, W - 2 * m, W * 0.078);
}
function paintGuides(ctx, W, H) {
  paper(ctx, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(H * 0.36)}px ${FONT.display}`;
  ctx.fillText(L("Guides de visite", "Visitor guides"), W / 2, H * 0.5);
  ctx.fillStyle = INK.muted;
  ctx.font = `500 ${Math.round(H * 0.15)}px ${FONT.body}`;
  ctx.fillText(L("Servez-vous : les commandes sont à l'intérieur", "Help yourself: the controls are inside"), W / 2, H * 0.8);
}

/** Inscription gravée sur la frise : capitales rehaussées de bordeaux, comme les lettres romaines l'étaient de rouge. */
function paintFacade(ctx, W, H) {
  ctx.clearRect(0, 0, W, H); // seules les lettres : la frise de pierre reste visible entre elles
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = "MVSÉE DE MANECH";
  let corps = Math.round(H * 0.74);
  const regler = () => {
    ctx.font = `700 ${corps}px ${FONT.display}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${Math.round(corps * 0.2)}px`;
  };
  regler();
  while (corps > 10 && ctx.measureText(text).width > W * 0.94) { corps -= 2; regler(); }
  // le creux prend la lumière en bas, l'ombre en haut
  ctx.fillStyle = "rgba(255, 253, 248, .85)";
  ctx.fillText(text, W / 2, H * 0.56 + corps * 0.035);
  ctx.fillStyle = INK.accent;
  ctx.fillText(text, W / 2, H * 0.56);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}
/** Enseigne émaillée au-dessus des portes : fond bordeaux, nom en capitales d'imprimerie crème. */
function paintSign(ctx, W, H, room) {
  ctx.fillStyle = INK.accent;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(255,255,255,.1)");
  g.addColorStop(0.5, "rgba(255,255,255,0)");
  g.addColorStop(1, "rgba(0,0,0,.18)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const meta = rooms[room];
  ctx.textAlign = "center";
  ctx.fillStyle = INK.creamEl;
  ctx.font = `700 ${Math.round(H * 0.4)}px ${FONT.display}`;
  ctx.fillText(meta.name, W / 2, H * 0.55);
  ctx.fillStyle = "rgba(255,252,244,.78)";
  const sub = L(`Salle ${meta.key}, ${meta.subtitle.toLowerCase()}`, `Room ${meta.key}, ${meta.subtitle.toLowerCase()}`);
  let size = Math.round(H * 0.15);
  ctx.font = `500 ${size}px ${FONT.body}`;
  while (size > 8 && ctx.measureText(sub).width > W - H * 0.4) {
    size -= 1;
    ctx.font = `500 ${size}px ${FONT.body}`;
  }
  ctx.fillText(sub, W / 2, H * 0.8);
}
function paintSideCartel(ctx, W, H, ex) {
  paper(ctx, W, H);
  const m = W * 0.07;
  ctx.textAlign = "left";
  kicker(ctx, `${ex.numeral}, ${ex.year}`, m, m + H * 0.05, H * 0.07);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.12)}px ${FONT.display}`;
  const y = wrap(ctx, ex.title, m, m + H * 0.22, W - 2 * m, H * 0.13, { maxLines: 2 });
  ctx.fillStyle = INK.muted;
  ctx.font = `400 ${Math.round(H * 0.065)}px ${FONT.body}`;
  wrap(ctx, mediumLine(ex), m, y + H * 0.02, W - 2 * m, H * 0.08, { maxLines: 3 });
  ctx.fillStyle = INK.accent;
  ctx.textAlign = "right";
  ctx.font = `italic 400 ${Math.round(H * 0.07)}px ${FONT.display}`;
  ctx.fillText(L("Voir de près", "See up close"), W - m, H - m);
}

function paintSocial(ctx, W, H, c) {
  paper(ctx, W, H, { tone: c.href ? INK.creamEl : INK.surfaceMuted });
  const m = W * 0.1;
  ctx.textAlign = "center";
  ctx.fillStyle = c.href ? INK.accent : INK.tertiary;
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.3, W * 0.2, 0, Math.PI * 2);
  ctx.fill();
  icone(ctx, c.id in icons ? c.id : "external", W / 2, H * 0.3, W * 0.22, { couleur: INK.creamEl, trait: 1.7 });
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(W * 0.1)}px ${FONT.display}`;
  wrap(ctx, c.label, W / 2, H * 0.6, W - 2 * m, W * 0.11, { maxLines: 2, align: "center" });
  ctx.fillStyle = INK.muted;
  ctx.font = `400 ${Math.round(W * 0.065)}px ${FONT.body}`;
  wrap(ctx, c.value, W / 2, H * 0.78, W - 2 * m, W * 0.08, { maxLines: 2, align: "center" });
  ctx.fillStyle = c.href ? INK.accent : INK.muted;
  ctx.font = `italic 400 ${Math.round(W * 0.085)}px ${FONT.display}`;
  ctx.fillText(c.href ? (c.id === "mail" ? L("Écrire", "Write") : L("Ouvrir", "Open")) : L("Bientôt", "Soon"), W / 2, H - m * 0.9);
}

function paintDesk(ctx, W, H) {
  paper(ctx, W, H);
  ctx.textAlign = "center";
  kicker(ctx, L("Comptoir", "Counter"), W / 2, H * 0.22, H * 0.075);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.115)}px ${FONT.display}`;
  ctx.fillText(L("Écrire au conservateur", "Write to the curator"), W / 2, H * 0.43);
  ctx.fillStyle = INK.muted;
  ctx.font = `400 ${Math.round(H * 0.06)}px ${FONT.body}`;
  wrap(ctx, L("Un billet à remplir ; il part depuis votre messagerie.", "A ticket to fill in; it goes out from your email app."), W / 2, H * 0.57, W * 0.8, H * 0.07, { align: "center" });
  roundRect(ctx, W * 0.26, H * 0.7, W * 0.48, H * 0.15, H * 0.075);
  ctx.fillStyle = INK.accent;
  ctx.fill();
  ctx.fillStyle = INK.creamEl;
  ctx.font = `600 ${Math.round(H * 0.06)}px ${FONT.body}`;
  ctx.fillText(L("Prendre un billet", "Take a ticket"), W / 2, H * 0.795);
}

export function paintGuestbook(ctx, W, H, entries) {
  ctx.fillStyle = "#3A241C";
  ctx.fillRect(0, 0, W, H);
  const pw = W / 2 - W * 0.02;
  for (const side of [0, 1]) {
    const x = side ? W / 2 + W * 0.005 : W * 0.015;
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(side ? 0 : 0.85, "#E6DACB");
    g.addColorStop(side ? 0.15 : 1, "#FFFCF4");
    g.addColorStop(side ? 1 : 0, "#FFFCF4");
    ctx.fillStyle = g;
    ctx.fillRect(x, H * 0.03, pw, H * 0.94);
  }
  const m = W * 0.05;
  ctx.textAlign = "center";
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(H * 0.1)}px ${FONT.display}`;
  ctx.fillText(museum.boutique.guestbook, W * 0.26, H * 0.2);
  ctx.fillStyle = INK.muted;
  ctx.font = `italic 400 ${Math.round(H * 0.055)}px ${FONT.display}`;
  wrap(ctx, museum.boutique.guestbookLead, W * 0.26, H * 0.34, pw - m, H * 0.07, { align: "center" });
  ctx.fillStyle = INK.accent;
  ctx.font = `italic 400 ${Math.round(H * 0.055)}px ${FONT.display}`;
  ctx.fillText(consigne(L("Cliquez pour signer", "Click to sign"), L("Touchez pour signer", "Tap to sign")), W * 0.26, H * 0.85);
  ctx.textAlign = "left";
  let y = H * 0.14;
  const lx = W / 2 + m * 0.6;
  const lw = pw - m * 1.2;
  if (!entries.length) {
    ctx.fillStyle = INK.muted;
    ctx.font = `italic 400 ${Math.round(H * 0.05)}px ${FONT.display}`;
    wrap(ctx, L("Page encore blanche. Les mots signés depuis cet appareil s'inscrivent ici.", "Still a blank page. Notes signed on this device appear here."), lx, y + H * 0.06, lw, H * 0.065);
    return;
  }
  for (const e of entries.slice(-4).reverse()) {
    ctx.fillStyle = INK.text;
    ctx.font = `italic 400 ${Math.round(H * 0.048)}px ${FONT.display}`;
    y = wrap(ctx, `« ${e.text} »`, lx, y + H * 0.04, lw, H * 0.058, { maxLines: 3 });
    ctx.fillStyle = INK.accent;
    ctx.font = `400 ${Math.round(H * 0.035)}px ${FONT.mono}`;
    ctx.fillText(`${e.name}, ${e.date}`, lx, y + H * 0.01);
    y += H * 0.07;
    if (y > H * 0.85) break;
  }
}

function paintOnboarding(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  // deux dalles de marbre clair serties de laiton, de part et d'autre de la pointe sud : les consignes ne se
  // mêlent plus aux anneaux de la rose des vents
  // au téléphone tenu droit, seul le milieu du sol entre dans l'écran : les dalles se resserrent
  for (const [x0, x1] of TACTILE ? [[0.175, 0.445], [0.525, 0.795]] : [[0.02, 0.44], [0.53, 0.985]]) {
    roundRect(ctx, W * x0, H * 0.06, W * (x1 - x0), H * 0.88, H * 0.014);
    ctx.fillStyle = "#EFE7D8";
    ctx.fill();
    ctx.strokeStyle = "#A9822F";
    ctx.lineWidth = H * 0.018;
    ctx.stroke();
  }
  if (TACTILE) return consignesTactiles(ctx, W, H);
  const k = H * 0.22;
  const key = (x, y, label, accent = false) => {
    roundRect(ctx, x, y, k, k, k * 0.18);
    ctx.fillStyle = accent ? "#6B1E2E" : "#FFFCF4";
    ctx.fill();
    ctx.strokeStyle = INK.gold;
    ctx.lineWidth = k * 0.05;
    ctx.stroke();
    ctx.fillStyle = accent ? INK.creamEl : INK.text;
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(k * 0.5)}px ${FONT.mono}`;
    ctx.fillText(label, x + k / 2, y + k * 0.68);
  };
  const bx = W * 0.23 - k * 1.6;
  const by = H * 0.17;
  key(bx + k * 1.1, by, L("Z", "W"), true);
  key(bx, by + k * 1.1, L("Q", "A"));
  key(bx + k * 1.1, by + k * 1.1, "S");
  key(bx + k * 2.2, by + k * 1.1, "D");
  ctx.fillStyle = INK.text;
  ctx.textAlign = "center";
  ctx.font = `600 ${Math.round(H * 0.095)}px ${FONT.body}`;
  ctx.fillText(L("Marcher", "Walk"), bx + k * 1.6, by + k * 2.85);
  // souris
  const mx = W * 0.553;
  const my = H * 0.26;
  const mw = k * 1.15;
  const mh = k * 1.8;
  roundRect(ctx, mx, my, mw, mh, mw / 2);
  ctx.fillStyle = "#FFFCF4";
  ctx.fill();
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = k * 0.05;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mx + mw / 2, my);
  ctx.lineTo(mx + mw / 2, my + mh * 0.4);
  ctx.moveTo(mx, my + mh * 0.4);
  ctx.lineTo(mx + mw, my + mh * 0.4);
  ctx.stroke();
  ctx.fillStyle = "#6B1E2E";
  ctx.beginPath();
  ctx.moveTo(mx + mw / 2, my + k * 0.05);
  ctx.lineTo(mx + mw / 2, my + mh * 0.4);
  ctx.lineTo(mx + k * 0.05, my + mh * 0.4);
  ctx.arcTo(mx + k * 0.05, my + k * 0.05, mx + mw / 2, my + k * 0.05, mw * 0.45);
  ctx.fill();
  ctx.fillStyle = INK.text;
  ctx.textAlign = "left";
  ctx.font = `600 ${Math.round(H * 0.076)}px ${FONT.body}`;
  ctx.fillText(L("Regarder", "Look"), mx + mw + k * 0.28, my + mh * 0.2);
  ctx.fillText(L("Clic : examiner", "Click: examine"), mx + mw + k * 0.28, my + mh * 0.58);
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(H * 0.066)}px ${FONT.mono}`;
  ctx.fillText(L("M : CARTE", "M: MAP"), mx + mw + k * 0.28, my + mh * 0.95);
}

/** Les mêmes consignes pour qui visite au doigt : le manche sous le pouce gauche, le regard sous le droit. */
function consignesTactiles(ctx, W, H) {
  const rond = (x, y, r, fond, bord) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fond;
    ctx.fill();
    if (!bord) return;
    ctx.strokeStyle = bord;
    ctx.lineWidth = H * 0.011;
    ctx.stroke();
  };
  const fleche = (x, y, angle, l, couleur) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-l * 0.5, l * 0.62);
    ctx.lineTo(0, 0);
    ctx.lineTo(l * 0.5, l * 0.62);
    ctx.strokeStyle = couleur;
    ctx.lineWidth = H * 0.018;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  };
  const legende = (x, titre, geste, plus) => {
    ctx.textAlign = "center";
    ctx.fillStyle = INK.text;
    ctx.font = `600 ${Math.round(H * 0.095)}px ${FONT.body}`;
    ctx.fillText(titre, x, H * 0.655);
    ctx.font = `500 ${Math.round(H * 0.062)}px ${FONT.body}`;
    ctx.fillText(geste, x, H * 0.75);
    ctx.fillStyle = INK.accent;
    ctx.font = `700 ${Math.round(H * 0.052)}px ${FONT.body}`;
    ctx.fillText(plus, x, H * 0.875);
  };
  const y = H * 0.335;
  const xg = W * 0.31;
  const xd = W * 0.66;
  // le manche, poussé vers l'avant
  rond(xg, y, H * 0.195, "#FFFCF4", INK.gold);
  [0, 1, 2, 3].forEach((i) => fleche(xg + Math.sin(i * Math.PI / 2) * H * 0.165, y - Math.cos(i * Math.PI / 2) * H * 0.165, i * Math.PI / 2, H * 0.045, i ? INK.gold : "#6B1E2E"));
  rond(xg, y - H * 0.035, H * 0.075, "#6B1E2E");
  legende(xg, L("Marcher", "Walk"), L("pouce gauche", "left thumb"), L("Plan : en haut", "Map: at the top"));
  // le doigt qui glisse
  ctx.beginPath();
  ctx.moveTo(xd - H * 0.2, y);
  ctx.lineTo(xd + H * 0.2, y);
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = H * 0.018;
  ctx.stroke();
  fleche(xd - H * 0.225, y, -Math.PI / 2, H * 0.08, INK.gold);
  fleche(xd + H * 0.225, y, Math.PI / 2, H * 0.08, INK.gold);
  rond(xd, y, H * 0.12, "#FFFCF4", INK.gold);
  rond(xd, y, H * 0.075, "#6B1E2E");
  legende(xd, L("Regarder", "Look"), L("pouce droit", "right thumb"), L("Toucher : examiner", "Tap: examine"));
}

/** Notice de vitrine : un titre, un filet, quelques lignes, lues debout. */
function paintNotice(ctx, W, H, { title, text }) {
  paper(ctx, W, H, { tone: "#F7F0E2" });
  const m = H * 0.14;
  ctx.textAlign = "left";
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(H * 0.17)}px ${FONT.display}`;
  ctx.fillText(title, m, m + H * 0.13);
  rule(ctx, m, m + H * 0.21, W - 2 * m);
  auPlusGrand(ctx, H - m * 0.55, (c, k) => {
    c.fillStyle = INK.text;
    c.font = `400 ${Math.round(H * 0.115 * k)}px ${FONT.body}`;
    return wrap(c, text, m, m + H * 0.27 + H * 0.115 * k, W - 2 * m, H * 0.155 * k);
  }, { max: 1.35 });
}

/** Affiche d'exposition : le genre en grand, l'œuvre à fond perdu dessous. Le bas disparaît dans le bac. */
function paintAffiche(ctx, W, H, genre, img = null) {
  const sombre = genre === "peinture";
  paper(ctx, W, H, { tone: sombre ? INK.accentPeint : "#F2E9D8" });
  const m = W * 0.07;
  ctx.textAlign = "left";
  ctx.fillStyle = sombre ? INK.creamEl : INK.accent;
  ctx.font = `700 ${Math.round(W * 0.165)}px ${FONT.display}`;
  ctx.fillText(museum.expo.kinds[genre], m * 0.9, m + W * 0.115);
  ctx.font = `600 ${Math.round(W * 0.036)}px ${FONT.body}`;
  ctx.fillStyle = sombre ? "#E9D3A0" : INK.muted;
  ctx.fillText(museum.name, m, m + W * 0.185);
  ctx.textAlign = "right";
  ctx.fillText(L("Salle 3", "Room 3"), W - m, m + W * 0.185);
  ctx.textAlign = "left";
  const y = m + W * 0.23, w = W - 2 * m, h = H - y - m;
  ctx.fillStyle = sombre ? "#571624" : "#E4D8C2";
  ctx.fillRect(m, y, w, h);
  if (!img) return;
  // cadrage plein cadre, le haut de l'œuvre d'abord : c'est lui qui dépasse du bac
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  ctx.drawImage(img, (img.naturalWidth - w / k) / 2, 0, w / k, h / k, m, y, w, h);
}

/**
 * Affiche du vestibule des toilettes. Le tableau occupe la moitié gauche ; à droite, sa ligne d'eau se prolonge
 * d'un filet d'or, le titre est posé dessus et se reflète dessous.
 */
function paintAfficheMiroir(ctx, W, H, { titre, note }, img = null) {
  const x = W / 2, eau = H * 0.6, m = H * 0.085, large = W - x - 2 * m;
  // le bordeaux de la plaque, assombri d'avance, surtout en haut : sous la rampe, il redevient celui du billet
  const [haut, bas] = ["#48202A", "#63323E"];
  const fond = ctx.createLinearGradient(0, 0, 0, eau);
  fond.addColorStop(0, haut);
  fond.addColorStop(1, bas);
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#1E1512";
  ctx.fillRect(0, 0, x, H);
  if (img) {   // sans les bords de la toile, que la photo laisse voir
    const b = img.width * 0.012;
    ctx.drawImage(img, b, b, img.width - 2 * b, img.height - 2 * b, 0, 0, x, H);
  }
  let corps = H * 0.2;
  const police = () => { ctx.font = `700 ${corps}px ${FONT.display}`; };
  police();
  corps *= Math.min(1, large / ctx.measureText(titre).width);
  police();
  ctx.textAlign = "left";
  ctx.fillStyle = INK.creamEl;
  ctx.fillText(titre, x + m, eau - H * 0.006);
  ctx.save();
  ctx.translate(0, 2 * eau);
  ctx.scale(1, -1);
  ctx.globalAlpha = 0.42;
  ctx.fillText(titre, x + m, eau - H * 0.006);
  ctx.restore();
  const voile = ctx.createLinearGradient(0, eau, 0, eau + corps * 0.86);
  voile.addColorStop(0, `${bas}1A`);
  voile.addColorStop(1, bas);
  ctx.fillStyle = voile;
  ctx.fillRect(x, eau, W - x, corps * 0.9);
  ctx.fillStyle = INK.gold;
  ctx.fillRect(x, eau, W - x, Math.max(2, H * 0.003));
  ctx.fillStyle = "#E9D3A0";
  ctx.font = `600 ${Math.round(H * 0.034)}px ${FONT.body}`;
  ctx.fillText(museum.name, x + m, m + H * 0.03);
  ctx.font = `italic 400 ${Math.round(H * 0.05)}px ${FONT.display}`;
  ctx.fillText(note, x + m, eau - corps * 1.08);
  ctx.font = `600 ${Math.round(H * 0.034)}px ${FONT.body}`;
  ctx.fillText(L(`Salle ${rooms.expo.key}`, `Room ${rooms.expo.key}`), x + m, H - m);
  ctx.font = `500 ${Math.round(H * 0.031)}px ${FONT.body}`;
  ctx.fillStyle = INK.creamEl;
  ctx.fillText(rooms.expo.subtitle, x + m, H - m - H * 0.052);
}

/* ------------------------------------------------------------------------ */

/** Études anatomiques choisies pour la vitrine d'atelier : au crayon, contrastées, au format de leur page. */
const CARNET = { CARNET_1: "tetes-sous-differents-angles", CARNET_2: "main-et-pieds", CARNET_3: "epaule" };

/** Dessin posé sur une feuille de l'atelier ; à défaut du dessin choisi, le plus récent qui soit en hauteur. */
function dessinDAtelier(nom, galerie) {
  const hauts = galerie.filter((w) => w.kind === "dessin" && w.w < w.h);
  return hauts.find((w) => w.slug === CARNET[nom]) ?? hauts.reduce((a, w) => (!a || w.date > a.date ? w : a), null);
}

/**
 * Peint toutes les surfaces et renvoie le registre interactif.
 * @returns {{ items: Map<THREE.Mesh, object>, map: object, guestbook: object }}
 */
export function dressMuseum(world, { guestbookEntries }) {
  galleryCounts = galleryStats(world.galerie);
  const items = new Map();
  const live = {};
  const ppmFor = (name) => (/^(CARTEL|SOCIAL|DESK|GUESTBOOK|PLAQUE|TOTEM|GUIDES|MIRROR|AFFICHE|CHEVALET)_/.test(name) ? 900
    : /^(TICKET|NOTICE|CARNET)_/.test(name) ? (name === "CARNET_1" ? 1300 : 2400) : name.startsWith("CANVAS_") ? 420 : name.startsWith("MAP_") ? 860 : 340);

  /** Vignette du visiteur, posée sur le plan de la table du Hall. */
  function repereDeTable(f, taille) {
    const cote = 128;
    const vignette = (teintes) => {
      const c = Object.assign(document.createElement("canvas"), { width: cote, height: cote });
      drawPlayerMarker(c.getContext("2d"), cote / 2, cote / 2, 0, cote / 10.4, teintes);
      const t = canvasTexture(c);
      t.flipY = true; // plan de three.js : le haut de l'image est en v = 1
      toileFinie(t);
      return t;
    };
    const vignettes = [vignette(), vignette(REPERE_CLAIR)];
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(taille, taille), mobile({
      map: vignettes[0], color: "#c4c4c4", roughness: 0.82, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    mesh.name = "TABLE_visiteur";
    const [u, v] = [f.U.clone().normalize(), f.V.clone().normalize()];
    const aPlat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, f.normal));
    world.groupes.hall.add(mesh);
    return { mesh, vignettes, aPlat, f };
  }

  // salle d'exposition : accrochage tiré au sort à chaque visite parmi les œuvres de manech-galerie
  const gallery = buildGallery(world.plan, world.galerie);
  world.groupes.expo.add(gallery.group);
  if (gallery.mesh) items.set(gallery.mesh, { kind: "salon", id: "galerie", hint: null, workAt: gallery.workAt });

  for (const [name, mesh] of world.dyn) {
    const [prefix, ...rest] = name.split("_");
    const id = rest.join("_");
    if (prefix === "VITRINE") {
      items.set(mesh, { kind: "exhibit", id, hint: L("Examiner la vitrine", "Examine the display case") });
      continue;
    }
    const f = surfaceFrame(mesh);
    // le bac de la boutique cache le pied des affiches : on désigne et on cadre ce qui dépasse
    mesh.userData.frame = f;
    if (prefix === "AFFICHE" && id !== "vestibule") mesh.userData.frame = { ...f, center: f.center.clone().addScaledVector(f.V, 0.19), V: f.V.clone().multiplyScalar(0.62), height: f.height * 0.62 };
    const { c, ctx, W, H } = makeCanvas(f.width, f.height, ppmFor(name));
    let emissive = 0.1;
    let transparent = false;
    const fit = (paint) => fitPaint(ctx, W, H, paint);
    let photo = null;
    let poser = null; // où va l'image quand elle n'occupe pas toute la surface
    let zones = null;
    if (prefix === "CANVAS") {
      paintArtwork(id, ctx, W, H);
      photo = PROJECT_IMAGES[id] ?? null;
      emissive = 0.04;
      items.set(mesh, { kind: "exhibit", id, hint: L("Examiner l'œuvre", "Examine the work") });
    } else if (prefix === "CARTEL") {
      const ex = exhibitById(id);
      if (ex.room === "expo") fit(() => paintSideCartel(ctx, W, H, ex));
      else fit(() => paintCartel(ctx, W, H, ex));
      items.set(mesh, { kind: "exhibit", id, hint: L("Lire le cartel", "Read the label") });
    } else if (PANELS[name]) {
      fit(() => PANELS[name](ctx, W, H));
      // les quatre panneaux du Hall : une colonne se dresse à 3,5 m du mur, la lecture se fait en deçà
      if (/^PANEL_(profil|demarche|parcours|visite)$/.test(name)) mesh.userData.frame.recul = 3.2;
      // « Coordonnées et réseaux » se lit avec les cinq cartes qu'il annonce, accrochées dessous
      if (name === "PANEL_reseaux") mesh.userData.lecture = { ...f, center: f.center.clone().add(new THREE.Vector3(0, -0.6, 0)), width: 4.2, height: 1.64 };
      // panneau Contact de la Boutique : un clic ouvre directement la messagerie
      const mail = name === "PANEL_boutique" && profile.contacts.find((x) => x.id === "mail");
      items.set(mesh, mail
        ? { kind: "link", id: "mail", contact: mail, hint: L(`Écrire à ${mail.value}`, `Email ${mail.value}`) }
        : { kind: "read", id: name, hint: L("Lire le panneau", "Read the panel") });
    } else if (prefix === "SIGN") {
      const room = SIGN_TARGET[name];
      fit(() => paintSign(ctx, W, H, room));
      emissive = 0.35;
      items.set(mesh, { kind: "teleport", id: room, hint: L(`Aller à : ${rooms[room].name}`, `Go to: ${rooms[room].name}`) });
    } else if (prefix === "SOCIAL") {
      const contact = profile.contacts.find((x) => x.id === id);
      fit(() => paintSocial(ctx, W, H, contact));
      items.set(mesh, { kind: "link", id, contact, hint: contact.href ? L(`Ouvrir : ${contact.label}`, `Open: ${contact.label}`) : L(`${contact.label} : bientôt`, `${contact.label}: coming soon`) });
    } else if (prefix === "DESK") {
      fit(() => paintDesk(ctx, W, H));
      items.set(mesh, { kind: "contact", id, hint: L("Écrire au conservateur", "Write to the curator") });
    } else if (prefix === "GUESTBOOK") {
      paintGuestbook(ctx, W, H, guestbookEntries);
      live.guestbook = { ctx, W, H };
      items.set(mesh, { kind: "guestbook", id, hint: L("Signer le livre d'or", "Sign the guestbook") });
    } else if (prefix === "MAP") {
      // deux plans peints une fois pour toutes, le second avec toutes ses salles allumées : le survol choisit
      // dans l'un ou l'autre et le visiteur est une vignette qui glisse. Rien ne repart vers la carte graphique
      const peindre = (c, toutes) => { let r; fitPaint(c, W, H, () => { r = drawMap(c, W, H, world.plan, { legend: true, toutes }); }); return r; };
      const regions = peindre(ctx, false);
      const allume = makeCanvas(f.width, f.height, ppmFor(name));
      peindre(allume.ctx, true);
      zones = { uAllumee: { value: canvasTexture(allume.c) }, uZones: { value: [new THREE.Vector4().setScalar(2), new THREE.Vector4().setScalar(2)] } }; // 2 : hors de la toile
      toileFinie(zones.uAllumee.value);
      live.map = { W, H, regions, zones: zones.uZones.value, repere: repereDeTable(f, (10.4 * regions.repere.rayon * f.width) / W) };
      emissive = 0;
      items.set(mesh, { kind: "map", id, hint: L("Choisir une salle sur le plan", "Choose a room on the plan") });
    } else if (name === "TOTEM_orientation") {
      fit(() => paintTotemOrientation(ctx, W, H));
      emissive = 0.2;
      items.set(mesh, { kind: "read", id: name, nom: L("Totem d'orientation", "Orientation totem"), hint: L("Lire le totem d'orientation", "Read the orientation totem") });
    } else if (name === "TOTEM_jour") {
      fit(() => paintTotemJour(ctx, W, H, null));
      live.jour = { ctx, W, H };
      emissive = 0.22;
      items.set(mesh, { kind: "cycle", id: name, hint: L("Aperçu du cycle du jour", "Preview the daylight cycle") });
    } else if (name === "TOTEM_expo") {
      fit(() => paintTotemExpo(ctx, W, H));
      emissive = 0.2;
      items.set(mesh, { kind: "read", id: name, nom: L("La galerie", "The gallery"), hint: L("Lire le totem", "Read the totem") });
    } else if (prefix === "GUIDES") {
      fit(() => paintGuides(ctx, W, H));
      emissive = 0.25;
      items.set(mesh, { kind: "guide", id: name, hint: L("Prendre un guide de visite", "Take a visitor guide") });
    } else if (prefix === "TICKET") {
      paintTicketFace(ctx, W, H);
      emissive = 0.06;
      items.set(mesh, { kind: "contact", id, hint: L("Écrire sur un billet", "Write on a ticket") });
    } else if (prefix === "MIRROR") {
      paintMirrorNote(ctx, W, H);
      transparent = true;
      emissive = 0.05;
    } else if (prefix === "FACADE") {
      fit(() => paintFacade(ctx, W, H));
      transparent = true;
      emissive = 0.02;
    } else if (prefix === "CARNET" || prefix === "CHEVALET") {
      // atelier de la Salle 3 : une feuille et le carnet ouvert dans la vitrine, le dernier dessin en date sur le chevalet
      const dessin = dessinDAtelier(name, world.galerie);
      paper(ctx, W, H);
      if (dessin) photo = `assets/galerie/${dessin.slug}.webp`;
      const reliure = { CARNET_2: W, CARNET_3: 0 }[name]; // côté où la page plonge dans le pli
      poser = (img) => {
        const k = Math.max(W / img.naturalWidth, H / img.naturalHeight); // l'image est celle de la feuille entière
        const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
        ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        if (prefix === "CARNET") { // sous la verrière, un papier trop blanc avalerait le trait
          ctx.globalCompositeOperation = "multiply";
          ctx.fillStyle = "#D8CFC0";
          ctx.fillRect(0, 0, W, H);
          ctx.globalCompositeOperation = "source-over";
        }
        if (reliure === undefined) return;
        const pli = ctx.createLinearGradient(reliure, 0, W - reliure, 0);
        for (const [t, a] of [[0, 0.5], [0.05, 0.24], [0.16, 0.07], [0.4, 0]]) pli.addColorStop(t, `rgba(43,27,23,${a})`);
        ctx.fillStyle = pli;
        ctx.fillRect(0, 0, W, H);
      };
      emissive = 0.03;
      const lieu = prefix === "CHEVALET" ? L("Sur le chevalet", "On the easel") : L("Dans la vitrine", "In the case");
      items.set(mesh, { kind: "read", id: name, nom: dessin?.title ?? lieu, geste: L("Regarder", "Look"), invite: L("Regarder le dessin", "Look at the drawing"), hint: dessin ? `${lieu}${L(" : ", ": ")}${dessin.title}` : lieu });
    } else if (prefix === "NOTICE") {
      f.recul = 0.42; // plus loin, l'arête en laiton de la vitrine cache le titre
      // vitrines de la Grande Salle Rouge
      const notice = museum.rouge.notices[id];
      fit(() => paintNotice(ctx, W, H, notice));
      emissive = 0.12;
      items.set(mesh, { kind: "read", id: name, nom: notice.title, hint: L("Lire la notice", "Read the label") });
    } else if (name === "AFFICHE_vestibule") {
      const { affiche } = museum.wc;
      const tableau = world.galerie.find((w) => w.slug === affiche.oeuvre);
      paintAfficheMiroir(ctx, W, H, affiche);
      if (tableau) photo = `assets/galerie/${tableau.slug}.webp`;
      poser = (img) => paintAfficheMiroir(ctx, W, H, affiche, img);
      emissive = 0.04;
      items.set(mesh, { kind: "read", id: name, nom: affiche.titre, geste: L("Regarder", "Look"), hint: L("Regarder l'affiche", "Look at the poster") });
    } else if (prefix === "AFFICHE") {
      // bac de la Boutique : l'affiche de devant montre une vraie œuvre de la Salle 3
      const genre = id === "1" ? "dessin" : "peinture";
      const voulue = id === "1" ? "le-sourire" : "pivoines-roses";
      const oeuvres = world.galerie.filter((w) => w.kind === genre);
      const tirage = oeuvres.find((w) => w.slug === voulue) ?? oeuvres[0];
      paintAffiche(ctx, W, H, genre);
      if (tirage) photo = `assets/galerie/${tirage.slug}.webp`;
      poser = (img) => paintAffiche(ctx, W, H, genre, img);
      emissive = 0.04;
      items.set(mesh, { kind: "read", id: name, nom: L("Affiche", "Poster"), geste: L("Regarder", "Look"), hint: L("Regarder l'affiche", "Look at the poster") });
    } else if (prefix === "FLOOR") {
      paintOnboarding(ctx, W, H);
      transparent = true;
    }
    const tex = canvasTexture(c);
    const vivante = prefix === "GUESTBOOK" || name === "TOTEM_jour"; // repeinte en cours de visite
    if (!photo && !vivante) toileFinie(tex);
    if (photo) {
      // l'image du projet occupe la toile (le cadre a été taillé à son ratio) ; la composition peinte
      // reste dessous le temps du chargement
      chargerImage(photo).then((img) => {
        if (poser) return poser(img);
        const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
        ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        // vernis : léger voile chaud et vignettage, pour que la capture tienne comme un tableau
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
        g.addColorStop(0, "rgba(201,162,75,0.04)");
        g.addColorStop(1, "rgba(30,21,18,0.28)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }).catch(() => { /* la composition peinte reste */ }).then(() => toileFinie(tex));
    }
    mesh.material = eclairer(surfaceMaterial(tex, { emissive, transparent }), { mode: "carte", salle: mesh.userData.salle, zones });
    if (prefix === "MIRROR") mesh.material.depthWrite = false;
    if (prefix === "MAP") {
      mesh.material.color.setScalar(0.66); // à plat sous la verrière, un papier blanc saturerait
      mesh.userData.noGlow = true; // la salle survolée s'allume déjà
    }
    mesh.userData.baseEmissive = emissive;
    if (live.guestbook && prefix === "GUESTBOOK") live.guestbook.tex = tex;
    if (live.jour && name === "TOTEM_jour") live.jour.tex = tex;
  }

  /** Plan de la table du Hall : salle survolée et position du visiteur. */
  const map = {
    roomAtUV(uv) {
      const m = live.map;
      return regionAt(m.regions, uv.x * m.W, uv.y * m.H);
    },
    survoler(salle) {
      const { W, H, regions, zones } = live.map;
      const siennes = regions.filter((r) => r.id === salle);
      zones.forEach((z, i) => { const r = siennes[i]; r ? z.set(r.x / W, r.y / H, (r.x + r.w) / W, (r.y + r.h) / H) : z.setScalar(2); });
    },
    /** Pose le visiteur ; `clair` : il est sur la salle que le survol vient de peindre en bordeaux. */
    placer({ x, z, yaw }, clair) {
      const { W, H, regions: { repere: { px, py } }, repere: { mesh, vignettes, aPlat, f } } = live.map;
      mesh.position.copy(f.center).addScaledVector(f.U, px(x) / W - 0.5).addScaledVector(f.V, 0.5 - py(z) / H);
      mesh.quaternion.setFromAxisAngle(AXE_Z, yaw).premultiply(aPlat);
      mesh.material.map = vignettes[clair ? 1 : 0];
    },
  };
  const guestbook = {
    redraw(entries) {
      const g = live.guestbook;
      paintGuestbook(g.ctx, g.W, g.H, entries);
      g.tex.needsUpdate = true;
    },
  };
  /** Totem « Aujourd'hui au musée » : suit le cycle solaire. */
  const jour = {
    redraw(info) {
      const j = live.jour;
      if (!j) return;
      fitPaint(j.ctx, j.W, j.H, () => paintTotemJour(j.ctx, j.W, j.H, info));
      j.tex.needsUpdate = true;
    },
  };
  return { items, map, guestbook, jour, gallery };
}
