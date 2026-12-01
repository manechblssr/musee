/**
 * Affordance de survol : halo doré autour de l'objet désigné et étiquette d'action
 * (verbe explicite + précision : titre, technologies). Dessiné en HTML par-dessus la scène,
 * à partir de la boîte englobante projetée : aucun passe de rendu supplémentaire.
 * Les grandes surfaces (accrochage du Salon, plan du Hall) n'ont pas de cadre :
 * l'étiquette suit le point visé.
 */
import * as THREE from "three";
import { L } from "../core/i18n.js";
import { exhibitById } from "../data/collection.js";

const LOOSE = new Set(["salon", "map"]);
const box = new THREE.Box3();
const v = new THREE.Vector3();
const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7];

export function createHalo() {
  const el = document.createElement("div");
  el.className = "halo";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="halo__frame"></div><p class="halo__tag"><b data-verb></b><span data-more></span></p>`;
  document.body.append(el);
  const frame = el.querySelector(".halo__frame");
  const tag = el.querySelector(".halo__tag");
  const verb = el.querySelector("[data-verb]");
  const more = el.querySelector("[data-more]");
  const boxes = new WeakMap();
  let key = "";
  let shown = false;

  function boundsOf(mesh) {
    // les décors fixes ne bougent pas : boîte calculée une fois ; visiteurs et moutons à chaque image
    const still = mesh.matrixAutoUpdate === false;
    if (still && boxes.has(mesh)) return boxes.get(mesh);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const b = box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld).clone();
    if (still) boxes.set(mesh, b);
    return b;
  }

  function detail(item) {
    if (item.kind === "exhibit") {
      const ex = exhibitById(item.id);
      if (!ex || ex.reserved) return "";
      const tech = (ex.stack ?? []).slice(0, 3).map((s) => s.name).join(", ");
      return tech ? `${ex.title}
${tech}` : ex.title;
    }
    if (item.kind === "npc") return L("Son commentaire, de vive voix", "Their comment, out loud");
    if (item.kind === "walkto") return L("Le pilote vous y conduit", "Walks you there");
    return "";
  }

  function hide() {
    if (!shown) return;
    shown = false;
    el.classList.remove("is-on");
    key = "";
  }

  /** `hover` : { mesh, item, point, label } (interaction.hover) ou null. */
  function update(hover, camera, locked) {
    if (!hover?.label) return hide();
    const { mesh, item, point, label } = hover;
    const W = innerWidth;
    const H = innerHeight;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    let loose = LOOSE.has(item.kind);
    if (!loose) {
      const b = boundsOf(mesh);
      let behind = false;
      for (const i of CORNERS) {
        v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
        if (v.z > 1) behind = true;
        const px = (v.x * 0.5 + 0.5) * W;
        const py = (-v.y * 0.5 + 0.5) * H;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      // trop grand ou en partie derrière la caméra : étiquette seule, au point visé
      if (behind || x1 - x0 > W * 0.8 || y1 - y0 > H * 0.85) loose = true;
    }
    if (loose) {
      if (!point) return hide();
      v.copy(point).project(camera);
      const px = (v.x * 0.5 + 0.5) * W;
      const py = (-v.y * 0.5 + 0.5) * H;
      x0 = x1 = px;
      y0 = y1 = py;
    }
    const pad = 10;
    x0 = Math.max(8, x0 - pad); y0 = Math.max(8, y0 - pad);
    x1 = Math.min(W - 8, x1 + pad); y1 = Math.min(H - 8, y1 + pad);
    frame.style.display = loose ? "none" : "";
    if (!loose) frame.style.transform = `translate(${x0}px, ${y0}px)`;
    if (!loose) { frame.style.width = `${x1 - x0}px`; frame.style.height = `${y1 - y0}px`; }
    const k = `${label}|${item.kind}|${item.id}`;
    if (k !== key) {
      key = k;
      verb.textContent = label;
      const d = detail(item);
      more.textContent = d;
      more.hidden = !d;
    }
    // étiquette au-dessus du cadre, centrée ; en dessous si le cadre touche le haut de l'écran
    const tw = tag.offsetWidth;
    const th = tag.offsetHeight;
    const cx = Math.min(W - tw / 2 - 8, Math.max(tw / 2 + 8, (x0 + x1) / 2));
    let ty = y0 - th - 10;
    if (ty < 70) ty = Math.min(H - th - 8, y1 + 10);
    if (loose) ty = y0 - th - 18;
    tag.style.transform = `translate(${cx - tw / 2}px, ${ty}px)`;
    el.classList.toggle("is-locked", locked);
    if (!shown) {
      shown = true;
      el.classList.add("is-on");
    }
  }

  return { update, hide };
}
