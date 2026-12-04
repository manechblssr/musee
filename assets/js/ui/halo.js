/**
 * Pilule contextuelle de survol : discrète, lisible sur tous les fonds.
 * En vue verrouillée (FPS), elle se place calmement juste sous le réticule central.
 * En curseur libre, elle accompagne le point visé sans jamais déborder de l'écran.
 */
import * as THREE from "three";
import { L } from "../core/i18n.js";
import { exhibitById } from "../data/collection.js";
import { rooms } from "../data/rooms.js";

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
  if (item.kind === "read") return { name: L("Panneau mural", "Wall panel"), verb: L("Lire", "Read") };
  if (item.kind === "mouton") return { name: L("Mouton doré", "Golden sheep"), verb: L("Attraper", "Catch") };
  if (item.kind === "npc") return { name: fallbackLabel?.replace(/^(Écouter|Listen to)\s+/i, "") ?? "", verb: L("Écouter", "Listen") };
  if (item.kind === "link") return { name: item.contact?.label ?? "", verb: item.contact?.href ? L("Ouvrir", "Open") : L("Bientôt", "Soon") };
  if (item.kind === "map") {
    const m = /:\s*(.+)$/.exec(fallbackLabel ?? "");
    return { name: m ? m[1] : L("Plan du musée", "Museum plan"), verb: m ? L("Aller", "Go") : L("Choisir", "Choose") };
  }
  return { name: "", verb: fallbackLabel ?? "" };
}

export function createHalo() {
  const el = document.createElement("div");
  el.className = "halo";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `
    <div class="halo__frame"></div>
    <p class="halo__tag">
      <span class="halo__dot" aria-hidden="true"></span>
      <span class="halo__text"><span class="halo__name" data-name></span><span class="halo__verb" data-verb></span></span>
    </p>`;
  document.body.append(el);

  const tag = el.querySelector(".halo__tag");
  const nameEl = el.querySelector("[data-name]");
  const verbEl = el.querySelector("[data-verb]");
  let key = "";
  let shown = false;

  function hide() {
    if (!shown) return;
    shown = false;
    el.classList.remove("is-on");
    key = "";
  }

  /** `hover` : { mesh, item, point, label } (interaction.hover) ou null. */
  function update(hover, camera, locked) {
    if (!hover?.label) return hide();
    const { item, point, label } = hover;
    const k = `${label}|${item.kind}|${item.id}`;
    if (k !== key) {
      key = k;
      const d = describe(item, label);
      nameEl.textContent = d.name;
      verbEl.textContent = d.verb;
    }

    const W = innerWidth;
    const H = innerHeight;
    const tw = tag.offsetWidth || 160;
    const th = tag.offsetHeight || 30;
    let cx = W / 2;
    let ty = H / 2 + 22;

    if (!locked && point) {
      v.copy(point).project(camera);
      if (v.z <= 1) {
        cx = (v.x * 0.5 + 0.5) * W;
        ty = (-v.y * 0.5 + 0.5) * H - th - 16;
      }
    }

    const x = Math.max(12, Math.min(W - tw - 12, cx - tw / 2));
    const y = Math.max(64, Math.min(H - th - 20, ty));
    tag.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

    if (!shown) {
      shown = true;
      el.classList.add("is-on");
    }
  }

  return { update, hide };
}
