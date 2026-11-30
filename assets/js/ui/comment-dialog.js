/**
 * Fenêtre « Commenter cette œuvre ». Le commentaire est signé du pseudo et du personnage choisis
 * à l'entrée du musée (data/moi.js) : il est publié pour tous (data/comments.js) et ce même personnage,
 * dans la même tenue, entre dans la salle et se promène devant l'œuvre.
 */
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { comments, formatDate } from "../data/comments.js";
import { moi } from "../data/moi.js";
import { MODEL_NAMES } from "./avatar-picker.js";

import { escapeHTML as esc, cleanText, honeypotHTML, looksLikeLink, spamGuard } from "../core/security.js";
import { creatorBadge } from "./badge.js";

export function createCommentDialog({ onClose, onPosted, onRemoved }) {
  const el = document.createElement("div");
  el.className = "modal modal--comment";
  el.hidden = true;
  el.innerHTML = `
    <div class="modal__scrim" data-close></div>
    <section class="modal__card" role="dialog" aria-modal="true" aria-labelledby="comment-title">
      <button class="icon-btn modal__close" data-close aria-label="${L("Fermer (Échap)", "Close (Esc)")}">${icons.close}</button>
      <h2 class="modal__title" id="comment-title"></h2>
      <p class="modal__lead">${comments.online
        ? L("Votre personnage entre dans la salle, se promène devant l'œuvre et répète votre commentaire à qui l'aborde. Commentaire et personnage sont visibles par tous.", "Your character walks into the room, strolls in front of the work and repeats your comment to anyone who approaches. Comment and character are visible to everyone.")
        : L("Votre personnage entre dans la salle, se promène devant l'œuvre et répète votre commentaire à qui l'aborde.", "Your character walks into the room, strolls in front of the work and repeats your comment to anyone who approaches.")}</p>
      <form class="book-form" novalidate>
        ${honeypotHTML}
        <p class="comment-as" data-as></p>
        <div class="field"><label for="cm-text">${L("Votre commentaire", "Your comment")}</label><textarea id="cm-text" name="text" rows="4" maxlength="280" required></textarea><p class="field__hint"><span data-count>0</span> ${L("sur 280 caractères", "of 280 characters")}</p><p class="field__error" aria-live="polite"></p></div>
        <div class="ticket-form__foot"><span></span><button class="btn btn--primary" type="submit" data-submit>${icons.livre}${L("Publier le commentaire", "Post the comment")}</button></div>
      </form>
      <ol class="book-list" aria-label="${L("Commentaires déjà laissés sur cette œuvre", "Comments already left on this work")}"></ol>
    </section>`;
  document.body.append(el);
  const form = el.querySelector("form");
  const list = el.querySelector(".book-list");
  const count = el.querySelector("[data-count]");
  const submitBtn = form.querySelector("[data-submit]");
  let work = null;
  const guard = spamGuard("commentaire");
  let lastFocus = null;

  const paintAs = () => {
    const me = moi.get();
    el.querySelector("[data-as]").innerHTML = L(
      `Publié en tant que <strong>${esc(moi.name)}</strong> · ${esc(MODEL_NAMES[me.model] ?? "")}`,
      `Posted as <strong>${esc(moi.name)}</strong> · ${esc(MODEL_NAMES[me.model] ?? "")}`);
    if (moi.owner) el.querySelector("[data-as]").insertAdjacentHTML("beforeend", creatorBadge({ model: me.model }));
  };
  const paintList = () => {
    list.innerHTML = comments
      .forWork(work.id)
      .slice()
      .reverse()
      .map((c) => `<li><q>${esc(c.text)}</q><span class="book-list__by">${esc(c.name)}${creatorBadge(c)}, ${formatDate(c.date)}</span>${comments.isMine(c.id) ? `<button class="book-list__del" type="button" data-del="${esc(c.id)}">${L("Retirer", "Remove")}</button>` : ""}</li>`)
      .join("");
  };
  // retirer un de ses commentaires : son visiteur quitte la salle
  list.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del]");
    if (!b || b.disabled) return;
    b.disabled = true;
    try {
      if (await comments.remove(b.dataset.del)) {
        paintList();
        onRemoved?.(b.dataset.del);
      }
    } catch (err) {
      b.disabled = false;
      b.textContent = err.message;
    }
  });
  form.elements.text.addEventListener("input", () => (count.textContent = form.elements.text.value.length));

  const setError = (msg) => {
    const field = form.elements.text.closest(".field");
    field.classList.toggle("is-invalid", Boolean(msg));
    field.querySelector(".field__error").textContent = msg;
    form.elements.text.setAttribute("aria-invalid", String(Boolean(msg)));
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitBtn.disabled) return;
    const text = cleanText(form.elements.text.value, 280);
    const msg = text.length < 4 ? L("Écrivez au moins quelques mots.", "Write at least a few words.")
      : looksLikeLink(text) ? L("Les liens ne sont pas acceptés dans les commentaires.", "Links are not allowed in comments.") : "";
    setError(msg);
    if (msg) return form.elements.text.focus();
    const refused = guard.check(form);
    if (refused) return setError(refused);
    submitBtn.disabled = true;
    submitBtn.setAttribute("aria-busy", "true");
    const me = moi.get();
    try {
      const { entry, shared } = await comments.add({
        work: work.id, name: moi.name, text, model: me.model, seed: me.seed,
        elapsed: guard.elapsed(), site: form.elements.site?.value ?? "",
      });
      form.elements.text.value = "";
      count.textContent = "0";
      paintList();
      onPosted(entry, work, shared);
    } catch (err) {
      setError(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.removeAttribute("aria-busy");
    }
  });

  const close = () => {
    if (el.hidden) return;
    el.classList.remove("is-open");
    setTimeout(() => (el.hidden = true), 280);
    lastFocus?.focus?.({ preventScroll: true });
    onClose();
  };
  el.addEventListener("click", (e) => e.target.closest("[data-close]") && close());

  return {
    open(ex) {
      work = ex;
      guard.arm();
      lastFocus = document.activeElement;
      el.querySelector("#comment-title").textContent = L(`Commenter « ${ex.title} »`, `Comment on “${ex.title}”`);
      paintAs();
      paintList();
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add("is-open"));
      form.elements.text.focus({ preventScroll: true });
    },
    /** Rafraîchit la liste si la fenêtre est ouverte (nouveaux commentaires publiés par d'autres). */
    refresh() { if (!el.hidden && work) paintList(); },
    close,
    get isOpen() { return !el.hidden; },
  };
}
