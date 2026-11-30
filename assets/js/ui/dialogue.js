/**
 * Bulle de dialogue d'un visiteur : elle suit sa tête à l'écran, cite son commentaire
 * et l'œuvre dont il parle. Se ferme au bouton, à Échap, ou quand on s'éloigne.
 */
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { formatDate } from "../data/comments.js";

import { escapeHTML as esc } from "../core/security.js";
import { creatorBadge } from "./badge.js";

export function createDialogue({ onClose, onSeeWork }) {
  const el = document.createElement("aside");
  el.className = "speech";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-live", "polite");
  el.hidden = true;
  document.body.append(el);
  let typing = 0;

  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "close") onClose();
    if (b.dataset.act === "work") onSeeWork();
  });

  return {
    open(comment, work) {
      el.innerHTML = `
        <p class="speech__who"><span class="speech__name">${esc(comment.name)}</span>${creatorBadge(comment)} ${L("devant «", "in front of “")} ${esc(work.title)} ${L("»", "”")}</p>
        <blockquote class="speech__text"></blockquote>
        <p class="speech__date">${formatDate(comment.date)}</p>
        <div class="speech__actions">
          <button class="btn btn--ghost" type="button" data-act="work">${L("Examiner l'œuvre", "Examine the work")}</button>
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
      } else {
        let i = 0;
        typing = setInterval(() => {
          q.textContent += words[i++] ?? "";
          if (i >= words.length) clearInterval(typing);
        }, 45);
      }
      el.querySelector("[data-act=close]").focus({ preventScroll: true });
    },
    /** Place la bulle au-dessus de la tête (coordonnées écran), dans les limites de la fenêtre. */
    place(x, y, visible) {
      if (el.hidden) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const px = Math.max(12, Math.min(innerWidth - w - 12, x - w / 2));
      const py = Math.max(12, Math.min(innerHeight - h - 90, y - h - 18));
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
      el.style.setProperty("--tail-x", `${Math.max(24, Math.min(w - 24, x - px)).toFixed(0)}px`);
      el.classList.toggle("is-offscreen", !visible);
    },
    close() {
      clearInterval(typing);
      el.classList.remove("is-open");
      setTimeout(() => { if (!el.classList.contains("is-open")) el.hidden = true; }, 260);
    },
    get isOpen() { return !el.hidden && el.classList.contains("is-open"); },
  };
}
