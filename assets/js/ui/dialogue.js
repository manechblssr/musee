/**
 * Bulle de dialogue d'un visiteur : suit précisément sa tête ou son visage à l'écran
 * (au-dessus quand il y a de la place, sur le côté ou dessous quand on est tout près pour
 * ne jamais masquer son visage ni ses gestes), cite son commentaire mot à mot et l'œuvre visée.
 */
import { echelleTexte } from "../core/device.js";
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { formatDate } from "../data/comments.js";

import { escapeHTML as esc } from "../core/security.js";
import { creatorBadge } from "./badge.js";

const clamp = (v, lo, hi) => (hi <= lo ? lo : Math.max(lo, Math.min(hi, v)));

export function createDialogue({ onClose, onSeeWork, onSpeakingChange }) {
  const el = document.createElement("aside");
  el.className = "speech";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-live", "polite");
  el.hidden = true;
  document.body.append(el);
  let typing = 0;
  let speaking = false;

  const setSpeaking = (v) => {
    if (speaking === v) return;
    speaking = v;
    el.classList.toggle("is-speaking", v);
    onSpeakingChange?.(v);
  };

  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "close") onClose();
    if (b.dataset.act === "work") onSeeWork();
  });

  return {
    open(comment, work) {
      const title = work?.title ?? comment.work;
      el.innerHTML = `
        <p class="speech__who"><span class="speech__dot" aria-hidden="true"></span><span class="speech__name">${esc(comment.name)}</span>${creatorBadge(comment)} ${L("devant «", "in front of “")} ${esc(title)} ${L("»", "”")}</p>
        <blockquote class="speech__text"></blockquote>
        <p class="speech__date">${formatDate(comment.date)}</p>
        ${comment.reply ? `<p class="speech__reply"><b>${L("Réponse de Manech", "Manech's reply")}</b> ${esc(comment.reply)}</p>` : ""}
        <div class="speech__actions">
          ${work?.id ? `<button class="btn btn--ghost" type="button" data-act="work">${L("Examiner l'œuvre", "Examine the work")}</button>` : ""}
          <button class="btn btn--primary" type="button" data-act="close">${icons.check}${L("Merci, au revoir", "Thank you, goodbye")}</button>
        </div>`;
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add("is-open"));
      // le commentaire s'écrit comme une parole, mot à mot (instantané si mouvement réduit)
      const q = el.querySelector(".speech__text");
      const words = comment.text.split(/(\s+)/);
      clearInterval(typing);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        q.textContent = comment.text;
        setSpeaking(false);
      } else {
        let i = 0;
        setSpeaking(true);
        typing = setInterval(() => {
          q.textContent += words[i++] ?? "";
          if (i >= words.length) {
            clearInterval(typing);
            setSpeaking(false);
          }
        }, 42);
      }
      el.querySelector("[data-act=close]").focus({ preventScroll: true });
    },
    /**
     * Aligne la bulle et sa pointe directement sur le personnage sans jamais recouvrir son visage.
     * Accepte { topX, topY, faceX, faceY, halfWpx, visible } (ou anciens x, y, visible).
     */
    place(anchor, yLegacy, visLegacy) {
      if (el.hidden) return;
      const a = typeof anchor === "object"
        ? anchor
        : { topX: anchor, topY: yLegacy, faceX: anchor, faceY: yLegacy + 36, halfWpx: 34, visible: visLegacy };
      const { topX, topY, faceX, faceY, halfWpx = 34, visible } = a;

      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;

      const pad = 12;
      const topMin = (innerWidth <= 768 ? 58 : 66) * echelleTexte();
      const botMax = innerHeight - 16;
      const tailGap = 15;
      const sideGap = Math.max(24, Math.min(260, halfWpx + 20));

      let side = "top";
      let px = 0;
      let py = 0;

      const fitsAbove = topY - h - tailGap >= topMin && topY <= innerHeight - 40;
      const fitsRight = innerWidth >= 520 && faceX + sideGap + w <= innerWidth - pad;
      const fitsLeft = innerWidth >= 520 && faceX - sideGap - w >= pad;

      if (fitsAbove) {
        side = "top";
        px = clamp(topX - w / 2, pad, innerWidth - w - pad);
        py = clamp(topY - h - tailGap, topMin, botMax - h);
      } else if (fitsRight || fitsLeft) {
        // Personnage proche : placer la bulle juste à côté de son visage pour garder ses gestes 100 % visibles
        const preferRight = fitsRight && (!fitsLeft || faceX <= innerWidth * 0.55);
        side = preferRight ? "right" : "left";
        px = preferRight ? faceX + sideGap : faceX - sideGap - w;
        px = clamp(px, pad, innerWidth - w - pad);
        py = clamp(faceY - h * 0.42, topMin, botMax - h);
      } else if (faceY + 62 + h <= botMax) {
        // Écran étroit (mobile) et personnage haut dans l'écran : bulle dessous, pointe vers le personnage
        side = "bottom";
        px = clamp(faceX - w / 2, pad, innerWidth - w - pad);
        py = clamp(Math.max(faceY + 68, topMin), topMin, botMax - h);
      } else {
        side = "top";
        px = clamp(topX - w / 2, pad, innerWidth - w - pad);
        py = clamp(topY - h - tailGap, topMin, botMax - h);
      }

      el.dataset.side = side;
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;

      const onScreen = visible && faceX > -40 && faceX < innerWidth + 40 && faceY > -40 && faceY < innerHeight + 40;
      el.dataset.tail = onScreen ? "on" : "off";
      if (side === "top" || side === "bottom") {
        const tx = clamp((side === "top" ? topX : faceX) - px, 22, w - 22);
        el.style.setProperty("--tail-x", `${tx.toFixed(1)}px`);
      } else {
        const ty = clamp(faceY - py, 24, h - 24);
        el.style.setProperty("--tail-y", `${ty.toFixed(1)}px`);
      }
      el.classList.toggle("is-offscreen", !visible);
    },
    close() {
      clearInterval(typing);
      setSpeaking(false);
      el.classList.remove("is-open");
      setTimeout(() => { if (!el.classList.contains("is-open")) el.hidden = true; }, 260);
    },
    get isOpen() { return !el.hidden && el.classList.contains("is-open"); },
    get isSpeaking() { return speaking; },
  };
}
