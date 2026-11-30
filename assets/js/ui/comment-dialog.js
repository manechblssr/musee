/**
 * Fenêtre « Commenter cette œuvre ». Le commentaire est enregistré (data/comments.js),
 * puis un visiteur 3D le porte et vient se promener devant l'œuvre.
 */
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { comments, formatDate } from "../data/comments.js";

import { escapeHTML as esc, cleanName, cleanText, honeypotHTML, looksLikeLink, spamGuard } from "../core/security.js";

export function createCommentDialog({ onClose, onPosted, onRemoved }) {
  const el = document.createElement("div");
  el.className = "modal modal--comment";
  el.hidden = true;
  el.innerHTML = `
    <div class="modal__scrim" data-close></div>
    <section class="modal__card" role="dialog" aria-modal="true" aria-labelledby="comment-title">
      <button class="icon-btn modal__close" data-close aria-label="${L("Fermer (Échap)", "Close (Esc)")}">${icons.close}</button>
      <h2 class="modal__title" id="comment-title"></h2>
      <p class="modal__lead">${L("Votre commentaire fait entrer un visiteur dans la salle : il se promène devant l'œuvre et le répète à qui l'aborde. Il reste enregistré sur cet appareil.", "Your comment brings a visitor into the room: they stroll in front of the work and repeat it to anyone who approaches. It is saved on this device.")}</p>
      <form class="book-form" novalidate>
        ${honeypotHTML}
        <div class="field"><label for="cm-name">${L("Votre prénom ou pseudonyme", "Your first name or nickname")}</label><input id="cm-name" name="name" maxlength="40" autocomplete="nickname" required><p class="field__error" aria-live="polite"></p></div>
        <div class="field"><label for="cm-text">${L("Votre commentaire", "Your comment")}</label><textarea id="cm-text" name="text" rows="4" maxlength="280" required></textarea><p class="field__hint"><span data-count>0</span> ${L("sur 280 caractères", "of 280 characters")}</p><p class="field__error" aria-live="polite"></p></div>
        <div class="ticket-form__foot"><span></span><button class="btn btn--primary" type="submit">${icons.livre}${L("Publier le commentaire", "Post the comment")}</button></div>
      </form>
      <ol class="book-list" aria-label="${L("Commentaires déjà laissés sur cette œuvre", "Comments already left on this work")}"></ol>
    </section>`;
  document.body.append(el);
  const form = el.querySelector("form");
  const list = el.querySelector(".book-list");
  const count = el.querySelector("[data-count]");
  let work = null;
  const guard = spamGuard("commentaire");
  let lastFocus = null;

  const paintList = () => {
    list.innerHTML = comments
      .forWork(work.id)
      .slice()
      .reverse()
      .map((c) => `<li><q>${esc(c.text)}</q><span class="book-list__by">${esc(c.name)}, ${formatDate(c.date)}</span><button class="book-list__del" type="button" data-del="${esc(c.id)}">${L("Retirer", "Remove")}</button></li>`)
      .join("");
  };
  // retirer un commentaire (il est stocké sur cet appareil seulement) : son visiteur quitte la salle
  list.addEventListener("click", (e) => {
    const b = e.target.closest("[data-del]");
    if (!b) return;
    if (comments.remove(b.dataset.del)) {
      paintList();
      onRemoved?.(b.dataset.del);
    }
  });
  form.elements.text.addEventListener("input", () => (count.textContent = form.elements.text.value.length));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = cleanName(form.elements.name.value);
    const text = cleanText(form.elements.text.value, 280);
    const errs = {
      name: name.length >= 2 ? "" : L("Indiquez un prénom ou un pseudonyme (2 caractères minimum).", "Enter a first name or nickname (at least 2 characters)."),
      text: text.length < 4 ? L("Écrivez au moins quelques mots.", "Write at least a few words.") : looksLikeLink(text) ? L("Les liens ne sont pas acceptés dans les commentaires.", "Links are not allowed in comments.") : "",
    };
    for (const [k, msg] of Object.entries(errs)) {
      const field = form.elements[k].closest(".field");
      field.classList.toggle("is-invalid", Boolean(msg));
      field.querySelector(".field__error").textContent = msg;
      form.elements[k].setAttribute("aria-invalid", String(Boolean(msg)));
    }
    if (errs.name || errs.text) {
      form.querySelector("[aria-invalid=true]")?.focus();
      return;
    }
    const refused = guard.check(form);
    if (refused) {
      const field = form.elements.text.closest(".field");
      field.classList.add("is-invalid");
      field.querySelector(".field__error").textContent = refused;
      return;
    }
    const entry = comments.add({ work: work.id, name, text });
    form.elements.text.value = "";
    count.textContent = "0";
    paintList();
    onPosted(entry, work);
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
      paintList();
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add("is-open"));
      (form.elements.name.value ? form.elements.text : form.elements.name).focus({ preventScroll: true });
    },
    close,
    get isOpen() { return !el.hidden; },
  };
}
