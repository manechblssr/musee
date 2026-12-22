/**
 * Désignation : ce que l'on vise est encadré de quatre équerres de laiton, et un cartel se pose
 * dessous avec son nom et le geste à faire. Le cartel ne recouvre pas l'œuvre.
 */
import * as THREE from "three";
import { L } from "../core/i18n.js";
import { exhibitById } from "../data/collection.js";
import { rooms } from "../data/rooms.js";
import { icons } from "../core/icons.js";

const v = new THREE.Vector3();

function describe(item, fallbackLabel) {
  if (item.kind === "exhibit") {
    const ex = exhibitById(item.id);
    if (ex) return { name: ex.title, verb: L("Examiner", "Examine") };
    return { name: "", verb: L("Examiner", "Examine") };
  }
  if (item.kind === "salon") {
    // fallbackLabel vaut « Examiner « Titre » »
    const m = /[«“](.+)[»”]/.exec(fallbackLabel ?? "");
    return { name: m ? m[1] : "", verb: L("Examiner", "Examine") };
  }
  if (item.kind === "teleport" || item.kind === "walkto") {
    const r = rooms[item.id];
    return { name: r ? r.name : "", verb: item.kind === "walkto" ? L("S'y rendre", "Walk there") : L("Entrer", "Enter") };
  }
  if (item.kind === "contact") return { name: L("Billet d'entrée", "Admission ticket"), verb: L("Écrire", "Write") };
  if (item.kind === "guestbook") return { name: L("Livre d'or", "Guestbook"), verb: L("Signer", "Sign") };
  if (item.kind === "cycle") return { name: L("Cycle solaire", "Daylight cycle"), verb: L("Changer", "Switch") };
  if (item.kind === "guide") return { name: L("Guide de visite", "Visitor guide"), verb: L("Ouvrir", "Open") };
  if (item.kind === "read") return { name: item.nom ?? L("Panneau mural", "Wall panel"), verb: item.geste ?? L("Lire", "Read") };
  if (item.kind === "mouton") return { name: L("Mouton doré", "Golden sheep"), verb: L("Attraper", "Catch") };
  if (item.kind === "npc") return { name: fallbackLabel?.replace(/^(Écouter|Listen to)\s+/i, "") ?? "", verb: L("Écouter", "Listen") };
  if (item.kind === "link") return { name: item.contact?.label ?? "", verb: item.contact?.href ? L("Ouvrir", "Open") : L("Bientôt", "Soon") };
  if (item.kind === "map") {
    const m = /:\s*(.+)$/.exec(fallbackLabel ?? "");
    return { name: m ? m[1] : L("Plan du musée", "Museum plan"), verb: m ? L("Aller", "Go") : L("Choisir", "Choose") };
  }
  return { name: "", verb: fallbackLabel ?? "" };
}

const GESTE = matchMedia("(hover: none)").matches;
const ENTREE = L("Entrée", "Enter");

/** Rectangle à l'écran d'une boîte ou d'un rectangle du monde ; null si une partie passe derrière l'œil. */
function rectangle(points, camera, W, H) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) {
    v.copy(p).applyMatrix4(camera.matrixWorldInverse);
    if (v.z > -0.12) return null;
    v.applyMatrix4(camera.projectionMatrix);
    const x = (v.x * 0.5 + 0.5) * W;
    const y = (-v.y * 0.5 + 0.5) * H;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

const coins = Array.from({ length: 8 }, () => new THREE.Vector3());
function coinsDe(mesh, work) {
  if (work) {
    const n = new THREE.Vector3(work.normal[0], 0, work.normal[2]).normalize();
    const d = new THREE.Vector3(0, 1, 0).cross(n);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) =>
      coins[i].set(...work.center).addScaledVector(d, a * (work.width / 2 + 0.07)).setY(work.center[1] + b * (work.height / 2 + 0.07)));
  }
  const f = mesh.userData.frame;
  if (f) return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => coins[i].copy(f.center).addScaledVector(f.U, a / 2).addScaledVector(f.V, b / 2));
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  coins.forEach((c, i) => c.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(mesh.matrixWorld));
  return coins;
}

export function createHalo() {
  const el = document.createElement("div");
  el.className = "halo";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `
    <div class="halo__frame"></div>
    <p class="halo__tag"><span class="halo__name" data-name></span><span class="halo__verb">${GESTE ? "" : icons.souris}<span data-verb></span></span></p>`;
  document.body.append(el);

  const tag = el.querySelector(".halo__tag");
  const cadre = el.querySelector(".halo__frame");
  const nameEl = el.querySelector("[data-name]");
  const verbEl = el.querySelector("[data-verb]");
  let key = "";
  let shown = false;
  let tw = 160, th = 52;

  function hide() {
    if (!shown) return;
    shown = false;
    el.classList.remove("is-on");
    key = "";
  }

  /** `hover` : { mesh, item, work, point, label } (interaction.hover) ou null ; `clavier` : visée sans souris. */
  function update(hover, camera, clavier = false) {
    if (!hover?.label) return hide();
    const { item, label, mesh, work } = hover;
    const k = `${label}|${item.kind}|${item.id}|${clavier}`;
    if (k !== key) {
      key = k;
      const d = describe(item, label);
      nameEl.textContent = d.name;
      verbEl.textContent = clavier && !GESTE ? `${d.verb} (${ENTREE})` : d.verb;
      tw = tag.offsetWidth || 160;
      th = tag.offsetHeight || 52;
    }
    const W = innerWidth;
    const H = innerHeight;
    const carte = document.querySelector(".tour:not([hidden]):not(.is-away)")?.getBoundingClientRect(); // lue avant toute écriture
    // l'œuvre visée est encadrée ; son cartel se pose sous le cadre, comme au mur
    const r = rectangle(coinsDe(mesh, work), camera, W, H);
    const m = 6;
    const visible = r && r.x1 - r.x0 < W * 1.5 && r.y1 - r.y0 < H * 1.5;
    el.classList.toggle("is-sans-cadre", !visible);
    let cx = W / 2;
    let ty = H * 0.5 + 34;
    if (r) {
      const x0 = Math.max(m, r.x0 - m), y0 = Math.max(m, r.y0 - m), x1 = Math.min(W - m, r.x1 + m), y1 = Math.min(H - m, r.y1 + m);
      if (visible) {
        cadre.style.transform = `translate3d(${x0.toFixed(1)}px, ${y0.toFixed(1)}px, 0)`;
        cadre.style.width = `${Math.max(12, x1 - x0).toFixed(1)}px`;
        cadre.style.height = `${Math.max(12, y1 - y0).toFixed(1)}px`;
      }
      cx = (Math.max(0, r.x0) + Math.min(W, r.x1)) / 2;
      ty = r.y1 + m + 10;
    }
    const x = Math.max(12, Math.min(W - tw - 12, cx - tw / 2));
    // la carte de la visite, posée en bas de l'écran, ne recouvre pas le cartel : il remonte au-dessus
    const sol = carte && x < carte.right && x + tw > carte.left ? carte.top - 10 : H - 18;
    const y = Math.max(84, Math.min(sol - th, ty));
    tag.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

    if (!shown) {
      shown = true;
      el.classList.add("is-on");
    }
  }

  return { update, hide };
}
