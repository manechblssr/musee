/**
 * Interface diégétique : tout ce qui se lit dans le décor est peint ici, sur les
 * surfaces nommées du GLB (cartels, panneaux, enseignes, cartes, livre d'or, carte au sol).
 * Renvoie aussi le registre des objets interactifs et l'action associée à chacun.
 */
import { L, LANG } from "../core/i18n.js";
import * as THREE from "three";
import { profile } from "../data/profile.js";
import { exhibitById, exhibitsInRoom } from "../data/collection.js";
import { rooms } from "../data/rooms.js";
import { FONT, INK, STATUS_COLOR, canvasTexture, fitPaint, makeCanvas, paper, roundRect, rule, surfaceFrame, wrap } from "../core/canvas.js";
import { paintArtwork } from "./paintings.js";
import { buildGallery } from "./galerie.js";
import { drawMap, regionAt } from "../ui/map.js";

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

function statusPill(ctx, x, y, h, status, label) {
  ctx.font = `600 ${Math.round(h * 0.5)}px ${FONT.body}`;
  const w = ctx.measureText(label).width + h * 1.4;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = `${STATUS_COLOR[status] ?? INK.muted}26`;
  ctx.fill();
  ctx.fillStyle = STATUS_COLOR[status] ?? INK.muted;
  ctx.beginPath();
  ctx.arc(x + h * 0.5, y + h / 2, h * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK.text;
  ctx.textAlign = "left";
  ctx.fillText(label, x + h * 0.85, y + h * 0.68);
  return w;
}

function paintCartel(ctx, W, H, ex) {
  paper(ctx, W, H, { tone: INK.creamEl, border: false });
  const m = W * 0.07;
  ctx.textAlign = "left";
  ctx.fillStyle = INK.accent;
  ctx.font = `400 ${Math.round(H * 0.06)}px ${FONT.mono}`;
  ctx.fillText(`N° ${ex.numeral} · ${rooms[ex.room].name.toUpperCase()}`, m, m + H * 0.04);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.11)}px ${FONT.display}`;
  let y = wrap(ctx, ex.title, m, m + H * 0.18, W - 2 * m, H * 0.12, { maxLines: 2 });
  ctx.fillStyle = INK.muted;
  ctx.font = `italic 400 ${Math.round(H * 0.065)}px ${FONT.display}`;
  y = wrap(ctx, `${ex.year} · ${ex.medium}`, m, y + H * 0.02, W - 2 * m, H * 0.075, { maxLines: 2 });
  rule(ctx, m, y + H * 0.01, W * 0.18, INK.gold, H * 0.008);
  ctx.fillStyle = INK.text;
  ctx.font = `400 ${Math.round(H * 0.056)}px ${FONT.body}`;
  wrap(ctx, ex.summary, m, y + H * 0.09, W - 2 * m, H * 0.07, { maxLines: 3 });
  statusPill(ctx, m, H - m - H * 0.1, H * 0.1, ex.status, ex.statusLabel);
  ctx.fillStyle = INK.accent;
  ctx.textAlign = "right";
  ctx.font = `700 ${Math.round(H * 0.05)}px ${FONT.mono}`;
  ctx.fillText("EXAMINER ▸", W - m, H - m - H * 0.03);
}

function panelHeader(ctx, W, H, kicker, title, { dark = true } = {}) {
  const m = W * 0.07;
  ctx.textAlign = "left";
  ctx.fillStyle = INK.gold;
  ctx.font = `400 ${Math.round(H * 0.035)}px ${FONT.mono}`;
  ctx.fillText(kicker.toUpperCase(), m, m + H * 0.03);
  ctx.fillStyle = dark ? INK.creamEl : INK.text;
  ctx.font = `700 ${Math.round(H * 0.1)}px ${FONT.display}`;
  ctx.fillText(title, m, m + H * 0.15);
  rule(ctx, m, m + H * 0.2, W * 0.14, INK.gold, H * 0.006);
  return { m, y: m + H * 0.28 };
}

function darkPanel(ctx, W, H, base = INK.accent) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(255,255,255,.06)");
  g.addColorStop(1, "rgba(0,0,0,.22)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const b = Math.min(W, H) * 0.03;
  ctx.strokeStyle = "rgba(201,162,75,.65)";
  ctx.lineWidth = Math.max(2, b * 0.12);
  ctx.strokeRect(b, b, W - 2 * b, H - 2 * b);
}

const PANELS = {
  PANEL_profil(ctx, W, H) {
    darkPanel(ctx, W, H);
    const m = W * 0.07;
    ctx.textAlign = "left";
    ctx.fillStyle = INK.gold;
    ctx.font = `400 ${Math.round(H * 0.035)}px ${FONT.mono}`;
    ctx.fillText(L("SALLE 1 · HALL D'ENTRÉE · LE CONSERVATEUR", "ROOM 1 · ENTRANCE HALL · THE CURATOR"), m, m + H * 0.03);
    ctx.fillStyle = INK.creamEl;
    ctx.font = `700 ${Math.round(H * 0.17)}px ${FONT.display}`;
    ctx.fillText(profile.name, m, m + H * 0.22);
    ctx.fillStyle = INK.gold;
    ctx.font = `italic 400 ${Math.round(H * 0.055)}px ${FONT.display}`;
    ctx.fillText(profile.role, m, m + H * 0.3);
    rule(ctx, m, m + H * 0.335, W * 0.14, INK.gold, H * 0.006);
    // deux paragraphes bornés : le pied de panneau reste toujours lisible
    ctx.fillStyle = INK.nightText;
    ctx.font = `400 ${Math.round(H * 0.035)}px ${FONT.body}`;
    let y = wrap(ctx, profile.intro, m, m + H * 0.41, W - 2 * m, H * 0.05, { maxLines: 9 });
    ctx.fillStyle = INK.nightMuted;
    ctx.font = `400 ${Math.round(H * 0.03)}px ${FONT.mono}`;
    ctx.fillText(`${profile.location.toUpperCase()} · ${profile.availability.label.toUpperCase()}`, m, H - m * 0.62);
  },
  PANEL_demarche(ctx, W, H) {
    darkPanel(ctx, W, H);
    let { m, y } = panelHeader(ctx, W, H, L("Salle 1 · Hall d'entrée", "Room 1 · Entrance hall"), L("Ma démarche", "My approach"));
    const nums = ["I", "II", "III"];
    profile.approach.forEach((a, i) => {
      ctx.fillStyle = INK.gold;
      ctx.font = `italic 400 ${Math.round(H * 0.075)}px ${FONT.display}`;
      ctx.textAlign = "left";
      ctx.fillText(nums[i], m, y + H * 0.05);
      ctx.fillStyle = INK.creamEl;
      ctx.font = `700 ${Math.round(H * 0.05)}px ${FONT.display}`;
      ctx.fillText(a.title, m + W * 0.1, y + H * 0.045);
      ctx.fillStyle = INK.nightText;
      ctx.font = `400 ${Math.round(H * 0.036)}px ${FONT.body}`;
      y = wrap(ctx, a.text, m + W * 0.1, y + H * 0.1, W - 2 * m - W * 0.1, H * 0.05, { maxLines: 6 }) + H * 0.035;
    });
  },
  PANEL_parcours(ctx, W, H) {
    darkPanel(ctx, W, H, "#3E2628");
    let { m, y } = panelHeader(ctx, W, H, L("Salle 1 · Hall d'entrée", "Room 1 · Entrance hall"), L("Parcours", "Journey"));
    const lineX = m + W * 0.02;
    ctx.strokeStyle = INK.gold;
    ctx.lineWidth = H * 0.004;
    ctx.beginPath();
    ctx.moveTo(lineX, y - H * 0.01);
    ctx.lineTo(lineX, H - m);
    ctx.stroke();
    for (const block of profile.timeline) {
      ctx.fillStyle = INK.gold;
      ctx.beginPath();
      ctx.arc(lineX, y + H * 0.01, H * 0.014, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK.gold;
      ctx.font = `400 ${Math.round(H * 0.033)}px ${FONT.mono}`;
      ctx.textAlign = "left";
      ctx.fillText(block.tense.toUpperCase(), lineX + W * 0.04, y + H * 0.022);
      y += H * 0.065;
      ctx.fillStyle = INK.nightText;
      ctx.font = `400 ${Math.round(H * 0.033)}px ${FONT.body}`;
      for (const item of block.items) {
        y = wrap(ctx, item.text, lineX + W * 0.04, y, W - lineX - m - W * 0.04, H * 0.045, { maxLines: 6 }) + H * 0.02;
      }
      y += H * 0.015;
    }
  },
  PANEL_visite(ctx, W, H) {
    darkPanel(ctx, W, H, "#3E2628");
    let { m, y } = panelHeader(ctx, W, H, L("Salle 1 · Hall d'entrée", "Room 1 · Entrance hall"), L("Guide de visite", "Visitor guide"));
    const rows = [
      ["Z Q S D · W A S D", L("Marcher (Maj pour presser le pas)", "Walk (Shift to speed up)")],
      [L("Souris", "Mouse"), L("Regarder autour de soi", "Look around")],
      [L("Clic", "Click"), L("Examiner une œuvre, lire un panneau, ouvrir une carte", "Examine a work, read a panel, open a card")],
      ["M", L("Carte du musée et téléportation", "Museum map and teleport")],
      [L("1 à 5", "1 to 5"), L("Aller directement à une salle", "Go straight to a room")],
      [L("Échap", "Esc"), L("Libérer la souris, revenir de l'examen", "Release the mouse, leave the close-up")],
    ];
    for (const [k, v] of rows) {
      ctx.font = `700 ${Math.round(H * 0.034)}px ${FONT.mono}`;
      const kw = ctx.measureText(k).width + H * 0.04;
      roundRect(ctx, m, y - H * 0.04, kw, H * 0.058, H * 0.012);
      ctx.fillStyle = "rgba(201,162,75,.18)";
      ctx.fill();
      ctx.strokeStyle = INK.gold;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = INK.creamEl;
      ctx.textAlign = "left";
      ctx.fillText(k, m + H * 0.02, y);
      ctx.fillStyle = INK.nightText;
      ctx.font = `400 ${Math.round(H * 0.034)}px ${FONT.body}`;
      ctx.fillText(v, m + kw + W * 0.03, y);
      y += H * 0.085;
    }
    ctx.fillStyle = INK.nightMuted;
    ctx.font = `400 ${Math.round(H * 0.027)}px ${FONT.mono}`;
  },
  PANEL_expo(ctx, W, H) {
    darkPanel(ctx, W, H, "#1E1512");
    let { m, y } = panelHeader(ctx, W, H, L("Salle 3 · Salle d'exposition", "Room 3 · Exhibition room"), L("Dessin et peinture", "Drawing and painting"));
    ctx.fillStyle = INK.nightText;
    ctx.font = `400 ${Math.round(H * 0.042)}px ${FONT.body}`;
    y = wrap(ctx, L("Toute la salle accueille la galerie de Manech : dessins au crayon et au fusain, peintures à l'huile et à l'acrylique, accrochés serrés comme au Salon de l'Académie, chacun dans un cadre taillé à ses proportions. L'accrochage change à chaque visite.", "The whole room hosts Manech's gallery: drawings in pencil and charcoal, oil and acrylic paintings, hung close together as at the Paris Salon, each in a frame cut to its proportions. The selection changes with every visit."), m, y + H * 0.02, W - 2 * m, H * 0.062);
    y += H * 0.03;
    ctx.fillStyle = INK.gold;
    ctx.font = `400 ${Math.round(H * 0.036)}px ${FONT.mono}`;
    y = wrap(ctx, L("Cliquez une œuvre pour l'ouvrir sur galerie.manech.fun", "Click a work to open it on galerie.manech.fun"), m, y + H * 0.02, W - 2 * m, H * 0.055);
  },
  PANEL_boutique(ctx, W, H) {
    paper(ctx, W, H, { tone: INK.creamEl });
    let { m, y } = panelHeader(ctx, W, H, L("Salle 4 · Boutique du musée", "Room 4 · Museum shop"), "Contact", { dark: false });
    const a = profile.availability;
    statusPill(ctx, m, y - H * 0.02, H * 0.085, a.status, a.label);
    y += H * 0.13;
    const rows = [
      ["Le comptoir", L("Écrire au conservateur : un billet à remplir, envoyé depuis votre messagerie.", "Write to the curator: a ticket to fill in, sent from your email app.")],
      [L("Le livre d'or", "The guestbook"), L("Laisser un mot de passage, à droite de l'entrée.", "Leave a note in passing, to the right of the entrance.")],
      [L("Les cartes", "The cards"), L("Courriel, GitHub et réseaux, au mur derrière le comptoir.", "Email, GitHub and social networks, on the wall behind the counter.")],
    ];
    for (const [t, d] of rows) {
      ctx.fillStyle = INK.accent;
      ctx.font = `700 ${Math.round(H * 0.05)}px ${FONT.display}`;
      ctx.textAlign = "left";
      ctx.fillText(t, m, y);
      ctx.fillStyle = INK.text;
      ctx.font = `400 ${Math.round(H * 0.04)}px ${FONT.body}`;
      y = wrap(ctx, d, m, y + H * 0.06, W - 2 * m, H * 0.055, { maxLines: 2 }) + H * 0.045;
    }
    ctx.fillStyle = INK.muted;
    ctx.font = `400 ${Math.round(H * 0.033)}px ${FONT.mono}`;
    ctx.fillText(a.detail.toUpperCase(), m, H - m);
  },
  PANEL_reseaux(ctx, W, H) {
    ctx.fillStyle = INK.text;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK.gold;
    ctx.textAlign = "center";
    ctx.font = `italic 400 ${Math.round(H * 0.5)}px ${FONT.display}`;
    ctx.fillText(L("Cartes postales · Coordonnées & réseaux", "Postcards · Contact & networks"), W / 2, H * 0.66);
  },
  PLAQUE_wc_hommes(ctx, W, H) {
    paintWcPlaque(ctx, W, H, L("Messieurs", "Gentlemen"), L("Cabinets, lavabos à l'anglaise", "Cubicles, English-style basins"));
  },
  PLAQUE_wc_dames(ctx, W, H) {
    paintWcPlaque(ctx, W, H, L("Dames", "Ladies"), L("Cabinets et salon de toilette", "Cubicles and powder room"));
  },
  PLAQUE_rouge(ctx, W, H) {
    paper(ctx, W, H, { tone: INK.creamEl, border: false });
    const m = W * 0.08;
    ctx.textAlign = "left";
    ctx.fillStyle = INK.accent;
    ctx.font = `400 ${Math.round(H * 0.06)}px ${FONT.mono}`;
    ctx.fillText("SALLE 2", m, m + H * 0.04);
    ctx.fillStyle = INK.text;
    ctx.font = `700 ${Math.round(H * 0.11)}px ${FONT.display}`;
    ctx.fillText(L("Grande Salle Rouge", "Great Red Gallery"), m, m + H * 0.18);
    ctx.font = `400 ${Math.round(H * 0.055)}px ${FONT.body}`;
    ctx.fillStyle = INK.muted;
    ctx.fillText(L("Projets principaux, accrochés sous verrière.", "Main projects, hung under the glass roof."), m, m + H * 0.27);
    let y = m + H * 0.4;
    exhibitsInRoom("rouge").forEach((ex) => {
      ctx.fillStyle = INK.gold;
      ctx.font = `700 ${Math.round(H * 0.05)}px ${FONT.mono}`;
      ctx.fillText(ex.numeral, m, y);
      ctx.fillStyle = INK.text;
      ctx.font = `400 ${Math.round(H * 0.055)}px ${FONT.body}`;
      ctx.fillText(ex.title, m + W * 0.1, y);
      y += H * 0.095;
    });
  },
};

/* Toilettes, billetterie --------------------------------------------------- */

/** Plaque émaillée crème à filet d'or, lettres gravées. */
function paintWcPlaque(ctx, W, H, title, sub) {
  paper(ctx, W, H, { tone: INK.creamEl, border: false });
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = Math.max(2, H * 0.025);
  ctx.strokeRect(H * 0.08, H * 0.08, W - H * 0.16, H - H * 0.16);
  ctx.lineWidth = Math.max(1, H * 0.008);
  ctx.strokeRect(H * 0.14, H * 0.14, W - H * 0.28, H - H * 0.28);
  ctx.textAlign = "center";
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(H * 0.36)}px ${FONT.display}`;
  ctx.fillText(title, W / 2, H * 0.56);
  ctx.fillStyle = INK.muted;
  ctx.font = `italic 400 ${Math.round(H * 0.13)}px ${FONT.display}`;
  ctx.fillText(sub, W / 2, H * 0.78);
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
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = Math.max(1, H * 0.02);
  ctx.strokeRect(H * 0.07, H * 0.07, W - stub - H * 0.14, H - H * 0.14);
  ctx.textAlign = "left";
  ctx.fillStyle = INK.accent;
  ctx.font = `italic 400 ${Math.round(H * 0.12)}px ${FONT.display}`;
  ctx.fillText(L("Musée de Manech", "Manech's Museum"), H * 0.18, H * 0.3);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.2)}px ${FONT.display}`;
  ctx.fillText(L("Billet d'entrée", "Admission ticket"), H * 0.18, H * 0.56);
  ctx.fillStyle = INK.muted;
  ctx.font = `400 ${Math.round(H * 0.1)}px ${FONT.body}`;
  ctx.fillText(L("Valable pour un message au conservateur", "Valid for one message to the curator"), H * 0.18, H * 0.78);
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
  ctx.fillText("Pour ma dame ♥", W * 0.96, H * 0.52);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,255,255,.35)";
  ctx.lineWidth = Math.max(1, H * 0.008);
  ctx.strokeText("Pour ma dame ♥", W * 0.96, H * 0.52);
}

/* Totems signalétiques ----------------------------------------------------- */

function totemFrame(ctx, W, H, kicker, title) {
  ctx.fillStyle = INK.nightEl;
  ctx.fillRect(0, 0, W, H);
  const m = W * 0.09;
  ctx.strokeStyle = "rgba(201,162,75,.6)";
  ctx.lineWidth = Math.max(2, W * 0.008);
  ctx.strokeRect(m * 0.5, m * 0.5, W - m, H - m);
  ctx.textAlign = "left";
  ctx.fillStyle = INK.gold;
  ctx.font = `400 ${Math.round(W * 0.05)}px ${FONT.mono}`;
  ctx.fillText(kicker.toUpperCase(), m, m * 1.7);
  ctx.fillStyle = INK.creamEl;
  ctx.font = `700 ${Math.round(W * 0.11)}px ${FONT.display}`;
  const y = wrap(ctx, title, m, m * 1.7 + W * 0.14, W - 2 * m, W * 0.12);
  rule(ctx, m, y - W * 0.04, W * 0.2, INK.gold, W * 0.008);
  return { m, y: y + W * 0.06 };
}

function paintTotemOrientation(ctx, W, H) {
  let { m, y } = totemFrame(ctx, W, H, L("Hall d'entrée · vous êtes ici", "Entrance hall · you are here"), "Orientation");
  const rows = [
    ["↑", "rouge", L("Tout droit", "Straight ahead")],
    ["→", "expo", L("Porte de droite", "Door on the right")],
    ["←", "boutique", L("Porte de gauche", "Door on the left")],
    ["↙", "wc", L("Par la boutique", "Through the shop")],
  ];
  const step = (H - y - m) / rows.length;
  for (const [arrow, id, how] of rows) {
    ctx.fillStyle = INK.gold;
    ctx.textAlign = "left";
    ctx.font = `700 ${Math.round(W * 0.14)}px ${FONT.body}`;
    ctx.fillText(arrow, m, y + W * 0.12);
    ctx.fillStyle = INK.creamEl;
    ctx.font = `700 ${Math.round(W * 0.068)}px ${FONT.display}`;
    wrap(ctx, rooms[id].name, m + W * 0.2, y + W * 0.07, W - 2 * m - W * 0.2, W * 0.075, { maxLines: 2 });
    ctx.fillStyle = INK.nightMuted;
    ctx.font = `400 ${Math.round(W * 0.045)}px ${FONT.body}`;
    ctx.fillText(`${rooms[id].key} · ${how}`, m + W * 0.2, y + W * 0.24);
    y += step;
  }
}

const fmtTime = (d) => (d ? d.toLocaleTimeString(LANG === "en" ? "en-GB" : "fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—");

export function paintTotemJour(ctx, W, H, info) {
  let { m, y } = totemFrame(ctx, W, H, L("Aujourd'hui au musée", "Today at the museum"), info ? info.label : L("Lumière du jour", "Daylight"));
  if (!info) return;
  const date = info.time.toLocaleDateString(LANG === "en" ? "en-GB" : "fr-FR", { weekday: "long", day: "numeric", month: "long" });
  ctx.fillStyle = INK.nightText;
  ctx.textAlign = "left";
  ctx.font = `italic 400 ${Math.round(W * 0.065)}px ${FONT.display}`;
  ctx.fillText(date.charAt(0).toUpperCase() + date.slice(1), m, y + W * 0.02);
  ctx.fillStyle = INK.creamEl;
  ctx.font = `700 ${Math.round(W * 0.2)}px ${FONT.mono}`;
  ctx.fillText(fmtTime(info.time), m, y + W * 0.27);
  if (info.preview) {
    ctx.fillStyle = INK.warn;
    ctx.font = `700 ${Math.round(W * 0.042)}px ${FONT.mono}`;
    ctx.fillText(L("APERÇU DU CYCLE", "CYCLE PREVIEW"), m, y + W * 0.36);
  }
  y += W * 0.48;
  const rows = [
    [L("Lever du soleil", "Sunrise"), fmtTime(info.rise)],
    [L("Coucher du soleil", "Sunset"), fmtTime(info.set)],
  ];
  for (const [k, v] of rows) {
    ctx.fillStyle = INK.nightMuted;
    ctx.font = `400 ${Math.round(W * 0.05)}px ${FONT.body}`;
    ctx.fillText(k, m, y);
    ctx.fillStyle = INK.gold;
    ctx.textAlign = "right";
    ctx.font = `700 ${Math.round(W * 0.055)}px ${FONT.mono}`;
    ctx.fillText(v, W - m, y);
    ctx.textAlign = "left";
    y += W * 0.1;
  }
  const notes = {
    aube: L("Le jour se lève sur la verrière ; les luminaires s'éteignent un à un.", "Day breaks over the glass roof; the lights go out one by one."),
    jour: L("Lumière naturelle par la verrière et les fenêtres hautes.", "Natural light through the glass roof and the high windows."),
    crepuscule: L("Le soleil rase les fenêtres ; les appliques s'allument.", "The sun skims the windows; the wall lights come on."),
    nuit: L("Visite nocturne : lustres et appliques allumés, étoiles sur la verrière.", "Night visit: chandeliers and wall lights on, stars over the glass roof."),
  };
  ctx.fillStyle = INK.nightText;
  ctx.font = `400 ${Math.round(W * 0.048)}px ${FONT.body}`;
  wrap(ctx, notes[info.phase], m, y + W * 0.05, W - 2 * m, W * 0.068, { maxLines: 4 });
  ctx.fillStyle = INK.nightMuted;
  ctx.font = `400 ${Math.round(W * 0.038)}px ${FONT.mono}`;
  wrap(ctx, L("Synchronisé sur l'heure de votre appareil", "Synced to your device's time"), m, H - m * 1.4, W - 2 * m, W * 0.05);
}

function paintTotemExpo(ctx, W, H) {
  let { m, y } = totemFrame(ctx, W, H, "Salle 3", L("La galerie", "The gallery"));
  const rows = [["34", L("dessins", "drawings"), L("crayon de bois, fusain", "graphite pencil, charcoal")], ["13", L("peintures", "paintings"), L("huile, acrylique", "oil, acrylic")], ["↻", L("accrochage", "hang"), L("tiré au sort à chaque visite, cadres au ratio de chaque œuvre", "drawn at random every visit, frames cut to each work's ratio")]];
  const step = (H - y - m) / (rows.length + 1);
  for (const [n, what, how] of rows) {
    ctx.textAlign = "left";
    ctx.fillStyle = INK.gold;
    ctx.font = `700 ${Math.round(W * 0.16)}px ${FONT.display}`;
    ctx.fillText(n, m, y + W * 0.15);
    ctx.fillStyle = INK.creamEl;
    ctx.font = `700 ${Math.round(W * 0.07)}px ${FONT.display}`;
    ctx.fillText(what, m + W * 0.3, y + W * 0.09);
    ctx.fillStyle = INK.nightMuted;
    ctx.font = `400 ${Math.round(W * 0.05)}px ${FONT.body}`;
    wrap(ctx, how, m + W * 0.3, y + W * 0.16, W - 2 * m - W * 0.3, W * 0.06, { maxLines: 2 });
    y += step;
  }
  ctx.fillStyle = INK.ok;
  ctx.font = `400 ${Math.round(W * 0.045)}px ${FONT.mono}`;
  wrap(ctx, L("Cliquez une œuvre pour l'ouvrir sur la galerie en ligne", "Click a work to open it in the online gallery"), m, y + W * 0.06, W - 2 * m, W * 0.06);
}

function paintGuides(ctx, W, H) {
  ctx.fillStyle = INK.text;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = INK.gold;
  ctx.font = `700 ${Math.round(H * 0.36)}px ${FONT.display}`;
  ctx.fillText(L("Guides de visite", "Visitor guides"), W / 2, H * 0.5);
  ctx.fillStyle = INK.nightMuted;
  ctx.font = `400 ${Math.round(H * 0.16)}px ${FONT.mono}`;
  ctx.fillText(L("SERVEZ-VOUS · CLIC POUR LES COMMANDES", "HELP YOURSELF · CLICK FOR CONTROLS"), W / 2, H * 0.8);
}

/** Inscription gravée sur la frise du portique : lettres capitales dorées sur pierre. */
function paintFacade(ctx, W, H) {
  ctx.fillStyle = "#EFE6D6";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${Math.round(H * 0.62)}px ${FONT.display}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${Math.round(H * 0.22)}px`;
  const text = "MVSÉE DE MANECH";
  // gravure : ombre portée dans le creux, puis dorure
  ctx.fillStyle = "rgba(43,27,23,0.45)";
  ctx.fillText(text, W / 2 + H * 0.025, H * 0.55 + H * 0.03);
  ctx.fillStyle = INK.gold;
  ctx.fillText(text, W / 2, H * 0.55);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

function paintSign(ctx, W, H, room) {
  ctx.fillStyle = INK.text;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = Math.max(2, H * 0.03);
  ctx.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12);
  const meta = rooms[room];
  ctx.textAlign = "center";
  ctx.fillStyle = INK.gold;
  ctx.font = `700 ${Math.round(H * 0.4)}px ${FONT.display}`;
  ctx.fillText(meta.name, W / 2, H * 0.55);
  ctx.fillStyle = INK.nightMuted;
  // sous-titre ramené à la largeur du panneau (« Salons de toilette, côté Messieurs et côté Dames » est long)
  const sub = `${meta.key} · ${meta.subtitle.toUpperCase()}`;
  let size = Math.round(H * 0.15);
  ctx.font = `400 ${size}px ${FONT.mono}`;
  while (size > 8 && ctx.measureText(sub).width > W - H * 0.4) {
    size -= 1;
    ctx.font = `400 ${size}px ${FONT.mono}`;
  }
  ctx.fillText(sub, W / 2, H * 0.8);
}

function paintSideCartel(ctx, W, H, ex) {
  ctx.fillStyle = INK.nightEl;
  ctx.fillRect(0, 0, W, H);
  const m = W * 0.07;
  ctx.textAlign = "left";
  ctx.fillStyle = INK.ok;
  ctx.font = `400 ${Math.round(H * 0.07)}px ${FONT.mono}`;
  ctx.fillText(`${ex.numeral} · ${ex.year}`, m, m + H * 0.05);
  ctx.fillStyle = INK.creamEl;
  ctx.font = `700 ${Math.round(H * 0.12)}px ${FONT.display}`;
  const y = wrap(ctx, ex.title, m, m + H * 0.22, W - 2 * m, H * 0.13, { maxLines: 2 });
  ctx.fillStyle = INK.nightMuted;
  ctx.font = `400 ${Math.round(H * 0.065)}px ${FONT.body}`;
  wrap(ctx, ex.medium, m, y + H * 0.02, W - 2 * m, H * 0.08, { maxLines: 2 });
  ctx.fillStyle = INK.gold;
  ctx.textAlign = "right";
  ctx.font = `700 ${Math.round(H * 0.06)}px ${FONT.mono}`;
  ctx.fillText("EXAMINER ▸", W - m, H - m);
}

const GLYPHS = { mail: "@", github: "</>", linkedin: "in", instagram: "◎", livre: "❦" };

function paintSocial(ctx, W, H, c) {
  paper(ctx, W, H, { tone: c.href ? INK.creamEl : INK.surfaceMuted });
  const m = W * 0.1;
  ctx.textAlign = "center";
  ctx.fillStyle = c.href ? INK.accent : INK.tertiary;
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.3, W * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK.creamEl;
  ctx.font = `700 ${Math.round(W * 0.15)}px ${FONT.mono}`;
  ctx.fillText(GLYPHS[c.id] ?? "•", W / 2, H * 0.3 + W * 0.055);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(W * 0.1)}px ${FONT.display}`;
  wrap(ctx, c.label, W / 2, H * 0.6, W - 2 * m, W * 0.11, { maxLines: 2, align: "center" });
  ctx.fillStyle = INK.muted;
  ctx.font = `400 ${Math.round(W * 0.065)}px ${FONT.body}`;
  wrap(ctx, c.value, W / 2, H * 0.78, W - 2 * m, W * 0.08, { maxLines: 2, align: "center" });
  ctx.fillStyle = c.href ? INK.accent : INK.tertiary;
  ctx.font = `700 ${Math.round(W * 0.06)}px ${FONT.mono}`;
  ctx.fillText(c.href ? "OUVRIR ▸" : "BIENTÔT", W / 2, H - m * 0.9);
}

function paintDesk(ctx, W, H) {
  paper(ctx, W, H, { tone: INK.creamEl });
  ctx.textAlign = "center";
  ctx.fillStyle = INK.accent;
  ctx.font = `400 ${Math.round(H * 0.08)}px ${FONT.mono}`;
  ctx.fillText("COMPTOIR · CONTACT", W / 2, H * 0.22);
  ctx.fillStyle = INK.text;
  ctx.font = `700 ${Math.round(H * 0.115)}px ${FONT.display}`;
  ctx.fillText(L("Écrire au conservateur", "Write to the curator"), W / 2, H * 0.43);
  ctx.fillStyle = INK.muted;
  ctx.font = `400 ${Math.round(H * 0.055)}px ${FONT.body}`;
  wrap(ctx, L("Un billet à remplir, envoyé depuis votre messagerie.", "A ticket to fill in, sent from your email app."), W / 2, H * 0.57, W * 0.8, H * 0.07, { align: "center" });
  roundRect(ctx, W * 0.26, H * 0.7, W * 0.48, H * 0.15, H * 0.075);
  ctx.fillStyle = INK.accent;
  ctx.fill();
  ctx.fillStyle = INK.creamEl;
  ctx.font = `700 ${Math.round(H * 0.055)}px ${FONT.mono}`;
  ctx.fillText(L("PRENDRE UN BILLET", "TAKE A TICKET"), W / 2, H * 0.795);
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
  ctx.fillText(L("Livre d'or", "Guestbook"), W * 0.26, H * 0.2);
  ctx.fillStyle = INK.muted;
  ctx.font = `italic 400 ${Math.round(H * 0.055)}px ${FONT.display}`;
  wrap(ctx, L("Un mot, une impression, un conseil de lecture : la plume est à vous.", "A note, an impression, a book tip: the pen is yours."), W * 0.26, H * 0.34, pw - m, H * 0.07, { align: "center" });
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(H * 0.045)}px ${FONT.mono}`;
  ctx.fillText(L("CLIQUER POUR SIGNER", "CLICK TO SIGN"), W * 0.26, H * 0.85);
  ctx.textAlign = "left";
  let y = H * 0.14;
  const lx = W / 2 + m * 0.6;
  const lw = pw - m * 1.2;
  if (!entries.length) {
    ctx.fillStyle = INK.tertiary;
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
    ctx.fillText(`— ${e.name}, ${e.date}`, lx, y + H * 0.01);
    y += H * 0.07;
    if (y > H * 0.85) break;
  }
}

function paintOnboarding(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  const k = H * 0.24;
  const key = (x, y, label, accent = false) => {
    roundRect(ctx, x, y, k, k, k * 0.18);
    ctx.fillStyle = accent ? "rgba(107,30,46,.85)" : "rgba(255,252,244,.82)";
    ctx.fill();
    ctx.strokeStyle = INK.gold;
    ctx.lineWidth = k * 0.05;
    ctx.stroke();
    ctx.fillStyle = accent ? INK.creamEl : INK.text;
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(k * 0.5)}px ${FONT.mono}`;
    ctx.fillText(label, x + k / 2, y + k * 0.68);
  };
  const bx = W * 0.07;
  const by = H * 0.18;
  key(bx + k * 1.1, by, "Z", true);
  key(bx, by + k * 1.1, "Q");
  key(bx + k * 1.1, by + k * 1.1, "S");
  key(bx + k * 2.2, by + k * 1.1, "D");
  ctx.fillStyle = INK.text;
  ctx.textAlign = "center";
  ctx.font = `600 ${Math.round(H * 0.075)}px ${FONT.body}`;
  ctx.fillText(L("Marcher", "Walk"), bx + k * 1.6, by + k * 2.75);
  // souris
  const mx = W * 0.56;
  const my = H * 0.18;
  const mw = k * 1.15;
  const mh = k * 1.8;
  roundRect(ctx, mx, my, mw, mh, mw / 2);
  ctx.fillStyle = "rgba(255,252,244,.82)";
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
  ctx.fillStyle = "rgba(107,30,46,.85)";
  ctx.beginPath();
  ctx.moveTo(mx + mw / 2, my + k * 0.05);
  ctx.lineTo(mx + mw / 2, my + mh * 0.4);
  ctx.lineTo(mx + k * 0.05, my + mh * 0.4);
  ctx.arcTo(mx + k * 0.05, my + k * 0.05, mx + mw / 2, my + k * 0.05, mw * 0.45);
  ctx.fill();
  ctx.fillStyle = INK.text;
  ctx.textAlign = "left";
  ctx.font = `600 ${Math.round(H * 0.075)}px ${FONT.body}`;
  ctx.fillText(L("Regarder", "Look"), mx + mw + k * 0.3, my + mh * 0.3);
  ctx.fillText(L("Clic : examiner", "Click: examine"), mx + mw + k * 0.3, my + mh * 0.62);
  ctx.fillStyle = INK.accent;
  ctx.font = `700 ${Math.round(H * 0.06)}px ${FONT.mono}`;
  ctx.fillText(L("M : CARTE", "M: MAP"), mx + mw + k * 0.3, my + mh * 0.92);
}

/* ------------------------------------------------------------------------ */

/**
 * Peint toutes les surfaces et renvoie le registre interactif.
 * @returns {{ items: Map<THREE.Mesh, object>, map: object, guestbook: object }}
 */
export function dressMuseum(world, { guestbookEntries }) {
  const items = new Map();
  const live = {};
  const ppmFor = (name) => (/^(CARTEL|SOCIAL|DESK|GUESTBOOK|PLAQUE|TOTEM|GUIDES|MIRROR)_/.test(name) ? 900 : /^TICKET_/.test(name) ? 2400 : name.startsWith("CANVAS_") ? 420 : 340);

  // salle d'exposition : accrochage tiré au sort à chaque visite parmi les œuvres de manech-galerie
  const gallery = buildGallery(world.plan, world.galerie, world.materials);
  world.root.add(gallery.group);
  if (gallery.mesh) items.set(gallery.mesh, { kind: "salon", id: "galerie", hint: null, workAt: gallery.workAt });

  for (const [name, mesh] of world.dyn) {
    const [prefix, ...rest] = name.split("_");
    const id = rest.join("_");
    if (prefix === "VITRINE") {
      items.set(mesh, { kind: "exhibit", id, hint: L("Examiner la vitrine", "Examine the display case") });
      continue;
    }
    const f = surfaceFrame(mesh);
    mesh.userData.frame = f;
    const { c, ctx, W, H } = makeCanvas(f.width, f.height, ppmFor(name));
    let emissive = 0.1;
    let transparent = false;
    const fit = (paint) => fitPaint(ctx, W, H, paint);
    let photo = null;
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
      items.set(mesh, { kind: "read", id: name, hint: L("Lire le panneau", "Read the panel") });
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
      live.map = { ctx, W, H, regions: null, hover: null };
      fit(() => { live.map.regions = drawMap(ctx, W, H, world.plan, { legend: true }); });
      emissive = 0.18;
      items.set(mesh, { kind: "map", id, hint: L("Choisir une salle sur le plan", "Choose a room on the plan") });
    } else if (name === "TOTEM_orientation") {
      fit(() => paintTotemOrientation(ctx, W, H));
      emissive = 0.2;
      items.set(mesh, { kind: "read", id: name, hint: L("Lire le totem d'orientation", "Read the orientation totem") });
    } else if (name === "TOTEM_jour") {
      fit(() => paintTotemJour(ctx, W, H, null));
      live.jour = { ctx, W, H };
      emissive = 0.22;
      items.set(mesh, { kind: "cycle", id: name, hint: L("Aperçu du cycle du jour", "Preview the daylight cycle") });
    } else if (name === "TOTEM_expo") {
      fit(() => paintTotemExpo(ctx, W, H));
      emissive = 0.2;
      items.set(mesh, { kind: "read", id: name, hint: L("Lire le totem", "Read the totem") });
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
      emissive = 0.02;
    } else if (prefix === "FLOOR") {
      paintOnboarding(ctx, W, H);
      transparent = true;
    }
    const tex = canvasTexture(c);
    if (photo) {
      // l'image du projet occupe la toile (le cadre a été taillé à son ratio) ; la composition peinte
      // reste dessous le temps du chargement
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
        ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        // vernis : léger voile chaud et vignettage, pour que la capture tienne comme un tableau
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
        g.addColorStop(0, "rgba(201,162,75,0.04)");
        g.addColorStop(1, "rgba(30,21,18,0.28)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        tex.needsUpdate = true;
      };
      img.src = photo;
    }
    mesh.material = surfaceMaterial(tex, { emissive, transparent });
    if (prefix === "MIRROR") mesh.material.depthWrite = false;
    mesh.userData.baseEmissive = emissive;
    if (live.map && prefix === "MAP") live.map.tex = tex;
    if (live.guestbook && prefix === "GUESTBOOK") live.guestbook.tex = tex;
    if (live.jour && name === "TOTEM_jour") live.jour.tex = tex;
  }

  /** Carte de la table : survol et position du visiteur, repeinte à la demande. */
  const map = {
    roomAtUV(uv) {
      const m = live.map;
      return regionAt(m.regions, uv.x * m.W, uv.y * m.H);
    },
    redraw(player, hover) {
      const m = live.map;
      fitPaint(m.ctx, m.W, m.H, () => { m.regions = drawMap(m.ctx, m.W, m.H, world.plan, { legend: true, player, hover }); });
      m.tex.needsUpdate = true;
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
  return { items, map, guestbook, jour };
}
