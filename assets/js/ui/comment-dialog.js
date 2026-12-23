/**
 * Fenêtre « Commenter cette œuvre ». Le commentaire est signé du pseudo et du personnage choisis
 * à l'entrée du musée (data/moi.js) : il est publié pour tous (data/comments.js) et ce même personnage
 * entre dans la salle et se promène devant l'œuvre.
 */
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { comments, formatDate } from "../data/comments.js";
import { moi } from "../data/moi.js";
import { interprete, legende, portrait } from "../data/distribution.js";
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
    const qui = interprete(me);
    const nom = `<strong>${esc(moi.name)}</strong>${moi.owner ? creatorBadge({ model: me.model }) : ""}`;
    el.querySelector("[data-as]").innerHTML = `<img src="${portrait(qui)}" alt="" width="44" height="44"><span>${L(`Publié en tant que ${nom}`, `Posted as ${nom}`)}${
      moi.owner ? "" : `<br>${L(`Personnage : ${esc(legende(qui))}`, `Character: ${esc(legende(qui))}`)}`}</span>`;
  };
  const paintList = () => {
    list.innerHTML = comments
      .forWork(work.id)
      .slice()
      .reverse()
      .map((c) => {
        const id = esc(c.id);
        const owner = moi.owner && !c.local;
        const tools = owner
          ? `<span class="book-list__tools"><button class="book-list__del" type="button" data-reply="${id}">${c.reply ? L("Modifier ma réponse", "Edit my reply") : L("Répondre", "Reply")}</button><button class="book-list__del" type="button" data-del="${id}">${L("Supprimer", "Delete")}</button></span>`
          : comments.isMine(c.id) ? `<button class="book-list__del" type="button" data-del="${id}">${L("Retirer", "Remove")}</button>` : "";
        return `<li data-id="${id}"><q>${esc(c.text)}</q><span class="book-list__by">${esc(c.name)}${creatorBadge(c)}, ${formatDate(c.date)}</span>${replyHTML(c)}${tools}</li>`;
      })
      .join("");
  };
  // réponse du créateur, inscrite sous le commentaire
  const replyHTML = (c) => (c.reply
    ? `<p class="book-list__reply"><span>${L("Réponse de Manech", "Manech's reply")}${c.replyDate ? `, ${formatDate(c.replyDate)}` : ""}</span>${esc(c.reply)}</p>`
    : "");
  const replyForm = (c) => `<form class="book-list__answer" data-answer="${esc(c.id)}">
      <label class="sr-only" for="rp-${esc(c.id)}">${L("Votre réponse", "Your reply")}</label>
      <textarea id="rp-${esc(c.id)}" rows="2" maxlength="400" placeholder="${L("Votre réponse, visible par tous", "Your reply, visible to everyone")}">${esc(c.reply ?? "")}</textarea>
      <span class="book-list__tools">
        ${c.reply ? `<button class="book-list__del" type="button" data-unreply="${esc(c.id)}">${L("Retirer la réponse", "Remove reply")}</button>` : ""}
        <button class="book-list__del" type="button" data-cancel>${L("Annuler", "Cancel")}</button>
        <button class="book-list__del book-list__send" type="submit">${L("Publier la réponse", "Post reply")}</button>
      </span>
      <p class="field__error" aria-live="polite"></p>
    </form>`;
  const sendReply = async (form, id, text) => {
    const btns = form.querySelectorAll("button");
    btns.forEach((x) => (x.disabled = true));
    try {
      await comments.reply(id, text);
      paintList();
    } catch (err) {
      btns.forEach((x) => (x.disabled = false));
      form.querySelector(".field__error").textContent = err.message;
    }
  };
  list.addEventListener("submit", (e) => {
    const f = e.target.closest("[data-answer]");
    if (!f) return;
    e.preventDefault();
    const text = cleanText(f.querySelector("textarea").value, 400);
    if (text.length < 2) { f.querySelector(".field__error").textContent = L("Écrivez quelques mots.", "Write a few words."); return; }
    sendReply(f, f.dataset.answer, text);
  });
  // créateur : répondre ou supprimer ; visiteur : retirer un de ses commentaires (son visiteur quitte la salle)
  list.addEventListener("click", async (e) => {
    const r = e.target.closest("[data-reply]");
    if (r) {
      const c = comments.forWork(work.id).find((x) => x.id === r.dataset.reply);
      const li = r.closest("li");
      if (!c || li.querySelector("form")) return;
      r.closest(".book-list__tools").hidden = true;
      li.insertAdjacentHTML("beforeend", replyForm(c));
      li.querySelector("textarea").focus();
      return;
    }
    if (e.target.closest("[data-cancel]")) return paintList();
    const u = e.target.closest("[data-unreply]");
    if (u) return sendReply(u.closest("form"), u.dataset.unreply, "");
    const b = e.target.closest("[data-del]");
    if (!b || b.disabled) return;
    const asOwner = moi.owner && !comments.isMine(b.dataset.del);
    if (asOwner && b.dataset.confirm !== "1") {
      // double clic de confirmation : supprimer le commentaire d'un visiteur est définitif
      b.dataset.confirm = "1";
      b.textContent = L("Confirmer la suppression", "Confirm deletion");
      return;
    }
    b.disabled = true;
    try {
      if (await comments.remove(b.dataset.del, { asOwner })) {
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

  let ouvert = false;
  const close = () => {
    if (!ouvert) return;
    ouvert = false;
    el.classList.remove("is-open");
    setTimeout(() => { if (!ouvert) el.hidden = true; }, 280);
    lastFocus?.focus?.({ preventScroll: true });
    onClose();
  };
  el.addEventListener("click", (e) => e.target.closest("[data-close]") && close());

  return {
    open(ex) {
      work = ex;
      ouvert = true;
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
    refresh() { if (ouvert && work) paintList(); },
    close,
    get isOpen() { return ouvert; },
  };
}
