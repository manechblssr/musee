/**
 * Boutique du musée : le billet d'entrée (comptoir) et le livre d'or (pupitre).
 * Aucun serveur : le billet prépare un courriel complet dans la messagerie du visiteur ;
 * le livre d'or garde les mots signés sur cet appareil et propose de me les envoyer.
 *
 * Billet : on écrit directement sur le billet (lignes imprimées), puis on le composte.
 * Livre d'or : livre ouvert, mots répartis page par page, feuilletage continu en
 * glissant horizontalement (souris ou doigt) ; la dernière page reste libre pour écrire.
 */
import { L, longDate } from "../core/i18n.js";
import { profile } from "../data/profile.js";
import { icons } from "../core/icons.js";

const mail = profile.contacts.find((c) => c.id === "mail");
const TICKET_NO = "musee:billet-n";
const PURPOSES = [L("Proposition de mission", "Job or assignment offer"), "Collaboration", L("Question sur un projet", "Question about a project"), L("Simple bonjour", "Just saying hello")];
const INKS = ["#2B1B17", "#6B1E2E", "#3D4F43", "#5A3E26"];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
import { escapeHTML as esc, cleanName, cleanText, honeypotHTML, isEmail, looksLikeLink, spamGuard } from "../core/security.js";
import { guestbook } from "../data/guestbook.js";
import { moi } from "../data/moi.js";
import { creatorBadge } from "./badge.js";

function dialog(id, label, cls, body) {
  const el = document.createElement("div");
  el.className = `modal ${cls}`;
  el.hidden = true;
  el.innerHTML = `
    <div class="modal__scrim" data-close></div>
    <section class="modal__stage" role="dialog" aria-modal="true" aria-label="${label}">
      <button class="plaque-btn modal__close--float" data-close aria-label="${L("Fermer (Échap)", "Close (Esc)")}">${icons.close}</button>
      ${body}
    </section>`;
  document.body.append(el);
  return el;
}

/** Mots du livre d'or partagé, prêts à afficher (data/guestbook.js). */
export const loadGuestbook = () => guestbook.list();

function nextTicketNumber() {
  let n = 127;
  try {
    n = Number(localStorage.getItem(TICKET_NO)) || 127;
  } catch { /* numéro par défaut */ }
  return n;
}

/* Petit hachage stable : chaque mot garde sa pente, son retrait et son encre. */
function hash(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

export function createBoutique({ onClose, onGuestbook }) {
  const ticketGuard = spamGuard("billet");
  const bookGuard = spamGuard("livre-or");
  /* Billet d'entrée -------------------------------------------------------- */
  const ticket = dialog("ticket", L("Billet d'entrée : écrire au conservateur", "Admission ticket: write to the curator"), "modal--ticket", `
    <form class="billet" novalidate>
      <div class="billet__body">
        <p class="billet__house">${L("Musée de Manech", "Manech's Museum")}</p>
        <h2 class="billet__title">${L("Billet d'entrée", "Admission ticket")}</h2>
        <p class="billet__sub">${L("Écrivez sur le billet, puis compostez-le : votre messagerie s'ouvre avec le message prêt. Rien n'est conservé ici.", "Write on the ticket, then punch it: your email app opens with the message ready. Nothing is kept here.")}</p>
        <label class="billet__line"><span>${L("Nom du visiteur", "Visitor's name")}</span><input name="name" autocomplete="name" required minlength="2"></label>
        <p class="billet__err" data-err="name" aria-live="polite"></p>
        <label class="billet__line"><span>${L("Courriel", "Email")}</span><input name="email" type="email" autocomplete="email" required></label>
        <p class="billet__err" data-err="email" aria-live="polite"></p>
        <fieldset class="billet__boxes"><legend>${L("Objet de la visite", "Purpose of the visit")}</legend>
          ${PURPOSES.map((p, i) => `<label><input type="radio" name="purpose" value="${p}" ${i === 0 ? "checked" : ""}><span>${p}</span></label>`).join("")}
        </fieldset>
        <label class="billet__msg"><span>Message</span><textarea name="message" rows="5" required minlength="10"></textarea></label>
        <p class="billet__err" data-err="message" aria-live="polite"></p>
        ${honeypotHTML}
        <p class="billet__to">${L("Destinataire :", "To:")} ${esc(mail.value)}</p>
        <p class="billet__done" hidden role="status">${icons.check}<span>${L("Billet composté : votre messagerie a pris le relais. Si rien ne s'ouvre, écrivez à", "Ticket punched: your email app has taken over. If nothing opens, write to")} <a href="${mail.href}">${mail.value}</a>.</span></p>
      </div>
      <div class="billet__stub">
        <span class="billet__no" data-no></span>
        <button class="billet__punch" type="submit"><span>${L("Composter", "Punch")}</span><small>${L("et envoyer", "and send")}</small></button>
        <span class="billet__stamp" aria-hidden="true">${L("Émis", "Issued")}</span>
      </div>
    </form>`);
  const form = ticket.querySelector("form");
  const checks = {
    name: (v) => (v.trim().length >= 2 ? "" : L("Indiquez votre nom (2 lettres au moins).", "Please enter your name (at least 2 letters).")),
    email: (v) => (isEmail(v) ? "" : L("Une adresse valide, par exemple nom@domaine.fr.", "A valid address, for example name@domain.com.")),
    message: (v) => (v.trim().length >= 10 ? "" : L("Quelques mots de plus (10 caractères au moins).", "A few more words (at least 10 characters).")),
  };
  const check = (k) => {
    const input = form.elements[k];
    const msg = checks[k](input.value);
    form.querySelector(`[data-err=${k}]`).textContent = msg;
    input.setAttribute("aria-invalid", String(Boolean(msg)));
    input.closest("label").classList.toggle("is-invalid", Boolean(msg));
    return !msg;
  };
  for (const k of Object.keys(checks)) {
    form.elements[k].addEventListener("blur", () => form.elements[k].value && check(k));
    form.elements[k].addEventListener("input", () => form.elements[k].closest(".is-invalid") && check(k));
  }
  const paintNo = () => (form.querySelector("[data-no]").textContent = `N° ${String(nextTicketNumber()).padStart(6, "0")}`);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const ok = Object.keys(checks).map(check).every(Boolean);
    if (!ok) {
      form.querySelector("[aria-invalid=true]")?.focus();
      return;
    }
    const refused = ticketGuard.check(form);
    if (refused) {
      form.querySelector("[data-err=message]").textContent = refused;
      return;
    }
    const f = form.elements;
    // texte nettoyé (sans caractères de contrôle ni retours dans le sujet) et encodé dans le lien mailto
    const name = cleanName(f.name.value);
    const purpose = PURPOSES.includes(f.purpose.value) ? f.purpose.value : PURPOSES[0];
    const subject = L(`[Musée] ${purpose} — ${name}`, `[Museum] ${purpose} — ${name}`);
    const body = `${cleanText(f.message.value, 2000)}\n\n${name}\n${f.email.value.trim()}`;
    form.classList.add("is-punched");
    form.querySelector(".billet__done").hidden = false;
    try { localStorage.setItem(TICKET_NO, String(nextTicketNumber() + 1)); } catch { /* sans stockage, le numéro reste le même */ }
    location.href = `${mail.href}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });

  /* Livre d'or ------------------------------------------------------------- */
  const book = dialog("guestbook", L("Livre d'or", "Guestbook"), "modal--book", `
    <div class="livre" data-book>
      <div class="livre__cover" aria-hidden="true"></div>
      <div class="livre__spread">
        <div class="livre__base" data-base></div>
        <div class="page page--right livre__garde" aria-hidden="true">
          <svg viewBox="0 0 200 90" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="M62 32 100 12l38 20M66 38h68M66 32h68v6H66zM70 38v40M78 38v40M122 38v40M130 38v40M60 78h80M54 84h92M12 78V46h54M188 78V46h-54M4 78h192M22 54h10v10H22zM42 54h10v10H42zM148 54h10v10h-10zM168 54h10v10h-10zM90 78V52h20v26M100 52v26"/><circle cx="100" cy="24" r="3.4"/></svg>
          <p>${L("Fin du volume", "End of volume")}</p>
        </div>
        <div class="livre__leaves" data-leaves></div>
        <div class="livre__spine" aria-hidden="true"></div>
      </div>
      <div class="livre__measure" aria-hidden="true"><div class="page"><div class="page__inner" data-measure></div></div></div>
    </div>
    <div class="livre__bar">
      <button class="plaque-btn" data-turn="-1" aria-label="${L("Pages précédentes", "Previous pages")}">${icons.prev}</button>
      <p class="livre__where" data-where aria-live="polite"></p>
      <button class="plaque-btn" data-turn="1" aria-label="${L("Pages suivantes", "Next pages")}">${icons.next}</button>
    </div>
    <p class="livre__help">${L("Glissez la page vers la gauche ou la droite pour feuilleter.", "Drag the page left or right to leaf through.")}</p>`);
  const leavesEl = book.querySelector("[data-leaves]");
  const baseEl = book.querySelector("[data-base]");
  const whereEl = book.querySelector("[data-where]");
  const measure = book.querySelector("[data-measure]");
  const spread = book.querySelector(".livre__spread");

  const entryHTML = (e, i) => {
    const r = hash(`${e.name}${e.date}${i}`);
    const tilt = ((r - 0.5) * 2.4).toFixed(2);
    const indent = (6 + r * 18).toFixed(1);
    const ink = INKS[Math.floor(r * INKS.length)];
    return `<article class="mot" style="--tilt:${tilt}deg;--indent:${indent}%;--ink:${ink}">
      <p class="mot__text">${esc(e.text)}</p>
      <p class="mot__sign">${esc(e.name)}${creatorBadge(e)}<span>${L(", le ", ", on ")}${esc(e.date)}</span></p>
      ${e.reply ? `<p class="mot__reply"><span>${L("Réponse de Manech", "Manech's reply")}</span>${esc(e.reply)}</p>` : ""}
      ${moi.owner && !e.local && !e.id.startsWith("old-") ? `<p class="mot__tools">
        <button type="button" data-mot-reply="${esc(e.id)}">${e.reply ? L("Modifier ma réponse", "Edit my reply") : L("Répondre", "Reply")}</button>
        <button type="button" data-mot-del="${esc(e.id)}">${L("Supprimer", "Delete")}</button></p>` : ""}
    </article>`;
  };

  const writeHTML = () => `
    <form class="ecrire" novalidate>
      ${honeypotHTML}
      <p class="page__kicker">${L("À vous d'écrire", "Your turn to write")}</p>
      <label class="ecrire__text"><span class="sr-only">${L("Votre mot", "Your note")}</span>
        <textarea name="text" maxlength="220" rows="6" placeholder="${L("Votre mot, à l'encre…", "Your note, in ink…")}" required></textarea></label>
      <p class="ecrire__err" data-err="text" aria-live="polite"></p>
      <label class="ecrire__sign"><span>${L("Signé", "Signed")}</span><input name="name" maxlength="40" value="${esc(moi.name)}" readonly tabindex="-1" title="${L("Votre pseudo, choisi à l'entrée du musée", "Your nickname, chosen at the museum entrance")}"></label>
      <p class="ecrire__err" data-err="name" aria-live="polite"></p>
      <label class="ecrire__send"><input type="checkbox" name="send"><span>${L("M'envoyer aussi ce mot par courriel", "Also send me this note by email")}</span></label>
      <button class="btn btn--primary ecrire__btn" type="submit">${icons.livre}${L("Signer le livre", "Sign the book")}</button>
    </form>`;

  /** Répartit les mots sur des pages de la taille réelle, sans en couper aucun. */
  function paginate(entries) {
    const pages = [`<div class="page__title"><p class="page__kicker">${L("Musée de Manech", "Manech's Museum")}</p><h2>${L("Livre d'or", "Guestbook")}</h2>
      <p>${L("Les visiteurs laissent ici un mot. Feuilletez, puis signez à la dernière page.", "Visitors leave a note here. Leaf through, then sign on the last page.")}</p>
      <p class="page__fine">${guestbook.online
        ? L("Chaque mot signé ici est visible par tous les visiteurs du musée.", "Every note signed here can be read by all visitors to the museum.")
        : L("Les mots restent sur cet appareil ; cochez l'envoi pour qu'ils me parviennent.", "Notes stay on this device; tick the box to send them to me.")}</p>
      ${entries.length ? "" : `<p class="page__empty">${L("Personne n'a encore signé. La page d'en face vous attend.", "Nobody has signed yet. The facing page is waiting for you.")}</p>`}</div>`];
    let cur = "";
    const flush = () => { pages.push(cur); cur = ""; };
    entries.forEach((e, i) => {
      const html = entryHTML(e, i);
      measure.innerHTML = cur + html;
      if (measure.scrollHeight > measure.clientHeight + 1 && cur) {
        flush();
        cur = html;
      } else {
        cur += html;
      }
    });
    if (cur) flush();
    pages.push(writeHTML());
    if (pages.length % 2 === 0) pages.push(`<p class="page__end">${L("Fin du volume", "End of volume")}</p>`);
    measure.innerHTML = "";
    return pages;
  }

  let pages = [];
  let leaves = [];
  let pos = 0;          // feuilles tournées (valeur continue)
  let target = 0;
  let raf = 0;

  const pageHTML = (html, n) => `<div class="page__inner">${html}</div><span class="page__no">${n}</span>`;

  function build() {
    pages = paginate(loadGuestbook());
    baseEl.className = "page page--left";
    baseEl.innerHTML = pageHTML(pages[0], 1);
    const count = (pages.length - 1) / 2;
    leavesEl.innerHTML = Array.from({ length: count }, (_, i) => `
      <div class="leaf" data-i="${i}">
        <div class="page page--right leaf__front">${pageHTML(pages[2 * i + 1], 2 * i + 2)}<i class="leaf__shade"></i></div>
        <div class="page page--left leaf__back">${pageHTML(pages[2 * i + 2] ?? "", 2 * i + 3)}<i class="leaf__shade"></i></div>
      </div>`).join("");
    leaves = [...leavesEl.children];
    const wf = leavesEl.querySelector(".ecrire");
    wf?.addEventListener("submit", sign);
    // ouvre à la page où l'on écrit
    const writeLeaf = leaves.findIndex((l) => l.querySelector(".ecrire"));
    const back = leaves[writeLeaf]?.querySelector(".leaf__back .ecrire");
    pos = target = Math.max(0, back ? writeLeaf + 1 : writeLeaf);
    poserCote(back ? 0 : 1);
    render();
  }

  function render() {
    const n = leaves.length;
    leaves.forEach((leaf, i) => {
      const t = Math.min(1, Math.max(0, pos - i));
      const ang = -180 * t;
      leaf.style.transform = `rotateY(${ang.toFixed(2)}deg)`;
      // pile de droite : la première feuille dessus ; pile de gauche : la dernière tournée dessus
      leaf.style.zIndex = t < 0.5 ? String(n - i) : String(n + i + 1);
      const shade = Math.sin(t * Math.PI);
      leaf.style.setProperty("--shade", shade.toFixed(3));
      leaf.classList.toggle("is-turning", t > 0 && t < 1);
      leaf.querySelector(".leaf__front").inert = t >= 0.5;
      leaf.querySelector(".leaf__back").inert = t < 0.5;
    });
    const k = Math.round(pos);
    const total = pages.length;
    if (etroit.matches) {
      const page = 2 * Math.round(target) + cote;
      whereEl.textContent = L(`Page ${page + 1} sur ${total}`, `Page ${page + 1} of ${total}`);
      book.querySelector('[data-turn="-1"]').disabled = page <= 0;
      book.querySelector('[data-turn="1"]').disabled = page >= total - 1;
      return;
    }
    whereEl.textContent = 2 * k + 2 > total
      ? L(`Page ${total} sur ${total}`, `Page ${total} of ${total}`)
      : L(`Pages ${2 * k + 1} et ${2 * k + 2} sur ${total}`, `Pages ${2 * k + 1} and ${2 * k + 2} of ${total}`);
    book.querySelector('[data-turn="-1"]').disabled = k <= 0;
    book.querySelector('[data-turn="1"]').disabled = k >= n;
  }

  function animate() {
    cancelAnimationFrame(raf);
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      pos += (target - pos) * (1 - Math.exp(-dt * 9));
      if (Math.abs(target - pos) < 0.002 || reduced.matches) pos = target;
      render();
      if (pos !== target) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  const turnTo = (t) => {
    target = Math.max(0, Math.min(leaves.length, t));
    animate();
  };

  /* Téléphone tenu droit : une page à la fois, à taille lisible. Le livre garde ses deux pages ;
     on le fait glisser de la gauche à la droite, et on ne tourne une feuille qu'une fois sur deux. */
  const etroit = matchMedia("(max-width: 40em) and (orientation: portrait)");
  let cote = 0; // 0 : page de gauche, 1 : page de droite
  const poserCote = (c) => {
    cote = c;
    book.querySelector("[data-book]").style.setProperty("--cote", String(c));
  };
  function avancer(sens) {
    const k = Math.round(target);
    if (!etroit.matches) return turnTo(k + sens);
    const page = 2 * k + cote + sens;
    if (page < 0 || page > pages.length - 1) return;
    poserCote(page % 2);
    turnTo(Math.floor(page / 2));
    render();
  }
  etroit.addEventListener("change", () => { if (current === book) build(); });

  /* Feuilletage continu : glisser déplace les feuilles en temps réel ; au relâcher,
     la vitesse du geste choisit la page où l'on s'arrête. */
  let drag = null;
  spread.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("input, textarea, button, label, a")) return;
    cancelAnimationFrame(raf);
    drag = { x: e.clientX, pos, t: performance.now(), v: 0, lastX: e.clientX, id: e.pointerId, moved: false };
    spread.setPointerCapture(e.pointerId);
  });
  spread.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const pageW = spread.clientWidth / 2;
    const now = performance.now();
    const dt = Math.max(1, now - drag.t);
    drag.v = 0.8 * drag.v + 0.2 * ((e.clientX - drag.lastX) / dt);
    drag.t = now;
    drag.lastX = e.clientX;
    if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true;
    if (etroit.matches) return;
    pos = Math.max(0, Math.min(leaves.length, drag.pos - (e.clientX - drag.x) / pageW));
    target = pos;
    render();
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const fling = -drag.v * 0.9; // px/ms -> feuilles
    if (etroit.matches) {
      const dx = (e?.clientX ?? drag.lastX) - drag.x;
      if (Math.abs(dx) > 32) avancer(dx < 0 ? 1 : -1);
    } else if (!drag.moved) {
      // simple clic : la moitié droite avance, la gauche recule
      const r = spread.getBoundingClientRect();
      turnTo(Math.round(pos) + (e && e.clientX > r.left + r.width / 2 ? 1 : -1));
    } else {
      turnTo(Math.round(pos + fling));
    }
    drag = null;
  };
  spread.addEventListener("pointerup", endDrag);
  spread.addEventListener("pointercancel", endDrag);
  book.addEventListener("click", (e) => {
    const b = e.target.closest("[data-turn]");
    if (b) avancer(Number(b.dataset.turn));
  });

  /* Créateur : répondre à un mot ou le supprimer --------------------------------- */
  const answer = document.createElement("form");
  answer.className = "mot-answer";
  answer.hidden = true;
  answer.innerHTML = `
    <p class="mot-answer__quote" data-quote></p>
    <label class="sr-only" for="mot-answer-text">${L("Votre réponse", "Your reply")}</label>
    <textarea id="mot-answer-text" rows="3" maxlength="400" placeholder="${L("Votre réponse, visible par tous", "Your reply, visible to everyone")}"></textarea>
    <p class="mot-answer__err" aria-live="polite"></p>
    <p class="mot-answer__bar">
      <button type="button" class="btn" data-unreply hidden>${L("Retirer la réponse", "Remove reply")}</button>
      <button type="button" class="btn" data-cancel>${L("Annuler", "Cancel")}</button>
      <button type="submit" class="btn btn--primary">${L("Publier la réponse", "Post reply")}</button>
    </p>`;
  book.querySelector("[data-book]").after(answer);
  let answering = null;
  /** Reconstruit le livre en restant sur la double page courante. */
  const rebuild = () => {
    const k = Math.round(pos);
    build();
    pos = target = Math.min(k, leaves.length);
    render();
    onGuestbook(guestbook.list());
  };
  const closeAnswer = () => { answer.hidden = true; answering = null; };
  const sendAnswer = async (text) => {
    const btns = answer.querySelectorAll("button");
    btns.forEach((x) => (x.disabled = true));
    try {
      await guestbook.reply(answering, text);
      closeAnswer();
      rebuild();
    } catch (err) {
      answer.querySelector(".mot-answer__err").textContent = err.message;
    } finally {
      btns.forEach((x) => (x.disabled = false));
    }
  };
  answer.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = cleanText(answer.elements[0].value, 400);
    if (text.length < 2) { answer.querySelector(".mot-answer__err").textContent = L("Écrivez quelques mots.", "Write a few words."); return; }
    sendAnswer(text);
  });
  answer.querySelector("[data-cancel]").addEventListener("click", closeAnswer);
  answer.querySelector("[data-unreply]").addEventListener("click", () => sendAnswer(""));
  book.addEventListener("click", async (e) => {
    const r = e.target.closest("[data-mot-reply]");
    if (r) {
      const entry = guestbook.list().find((x) => x.id === r.dataset.motReply);
      if (!entry) return;
      answering = entry.id;
      answer.querySelector("[data-quote]").textContent = `« ${entry.text} » ${entry.name}`;
      answer.elements[0].value = entry.reply ?? "";
      answer.querySelector("[data-unreply]").hidden = !entry.reply;
      answer.querySelector(".mot-answer__err").textContent = "";
      answer.hidden = false;
      answer.elements[0].focus();
      return;
    }
    const d = e.target.closest("[data-mot-del]");
    if (!d || d.disabled) return;
    if (d.dataset.confirm !== "1") {
      // deuxième clic pour confirmer : la suppression est définitive
      d.dataset.confirm = "1";
      d.textContent = L("Confirmer ?", "Confirm?");
      return;
    }
    d.disabled = true;
    try {
      await guestbook.remove(d.dataset.motDel);
      rebuild();
    } catch (err) {
      d.disabled = false;
      d.textContent = err.message;
    }
  });
  book.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea")) return;
    if (e.key === "ArrowRight") avancer(1);
    if (e.key === "ArrowLeft") avancer(-1);
  });

  async function sign(e) {
    e.preventDefault();
    const f = e.currentTarget;
    if (f.dataset.busy) return;
    // signé du pseudo choisi à l'entrée (data/moi.js)
    const name = cleanName(moi.name);
    const text = cleanText(f.elements.text.value, 220);
    const errs = {
      name: name.length >= 2 ? "" : L("Signez de deux lettres au moins.", "Sign with at least two letters."),
      text: text.length < 3 ? L("Un mot, au moins.", "At least one word.") : looksLikeLink(text) ? L("Les liens ne sont pas acceptés dans le livre d'or.", "Links are not allowed in the guestbook.") : bookGuard.check(f),
    };
    for (const [k, msg] of Object.entries(errs)) {
      f.querySelector(`[data-err=${k}]`).textContent = msg;
      f.elements[k].setAttribute("aria-invalid", String(Boolean(msg)));
    }
    if (errs.name || errs.text) {
      f.querySelector("[aria-invalid=true]").focus();
      return;
    }
    const send = f.elements.send.checked;
    f.dataset.busy = "1";
    f.querySelector(".ecrire__btn").disabled = true;
    try {
      await guestbook.add({ name, text, elapsed: bookGuard.elapsed(), site: f.elements.site?.value ?? "" });
    } catch (err) {
      // refus du serveur (fréquence, contenu) : message affiché sous le mot
      f.querySelector("[data-err=text]").textContent = err.message;
      f.elements.text.setAttribute("aria-invalid", "true");
      delete f.dataset.busy;
      f.querySelector(".ecrire__btn").disabled = false;
      return;
    }
    onGuestbook(guestbook.list());
    // le livre se rouvre sur la page d'écriture, juste après le mot qu'on vient de signer
    build();
    book.querySelectorAll(".mot").forEach((m, i, all) => i === all.length - 1 && m.classList.add("is-fresh"));
    if (send) location.href = `${mail.href}?subject=${encodeURIComponent(L(`[${L("Livre d'or", "Guestbook")}] ${name}`, `[Guestbook] ${name}`))}&body=${encodeURIComponent(text)}`;
  }

  /* Ouverture / fermeture ---------------------------------------------------- */
  let current = null;
  let lastFocus = null;
  const open = (el) => {
    lastFocus = document.activeElement;
    current = el;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add("is-open"));
  };
  const close = () => {
    if (!current) return;
    const el = current;
    current = null;
    el.classList.remove("is-open");
    setTimeout(() => { if (current !== el) el.hidden = true; }, 280);
    lastFocus?.focus?.({ preventScroll: true });
    onClose();
  };
  for (const el of [ticket, book]) {
    el.addEventListener("click", (e) => e.target.closest("[data-close]") && close());
  }
  // la pagination suit la taille du livre : on la refait si la fenêtre change
  let resizeTimer = 0;
  addEventListener("resize", () => {
    if (current !== book) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (!book.querySelector(".ecrire textarea:focus")) build(); }, 200);
  });
  return {
    openTicket: () => {
      ticketGuard.arm();
      form.classList.remove("is-punched");
      form.querySelector(".billet__done").hidden = true;
      paintNo();
      open(ticket);
      form.elements.name.focus({ preventScroll: true });
    },
    openGuestbook: () => {
      bookGuard.arm();
      open(book);
      // mesure après affichage : la pagination dépend de la taille réelle des pages
      requestAnimationFrame(() => {
        build();
        book.querySelector(".ecrire textarea")?.focus({ preventScroll: true });
      });
    },
    close,
    get isOpen() { return Boolean(current); },
  };
}
