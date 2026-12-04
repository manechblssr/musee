/**
 * Cartel d'exposition éditorial : tiroir latéral droit sur grand écran (feuille glissante
 * basse sur mobile), aligné sur la charte du portfolio (#FFFDF8, bordures 1px #E6DACB,
 * typographie Playfair Display + Inter + Space Mono, confort de lecture 60ch).
 * Fermeture propre par bouton, clic sur le voile hors panneau, ou touche Échap.
 */
import { L, LANG } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { comments, formatDate } from "../data/comments.js";
import { mediumLine } from "../data/collection.js";
import { rooms } from "../data/rooms.js";
import { escapeHTML as esc } from "../core/security.js";
import { creatorBadge } from "./badge.js";

const PROJECT_IMG = {
  "ou-est-mon-livre": "assets/projets/ou-est-mon-livre.jpg",
  smartline: "assets/projets/smartline.jpg",
  "biblio-b1": "assets/projets/biblio-b1.jpg",
};

function renderGalleryBody(ex) {
  const w = ex.work;
  const painting = w.kind === "peinture";
  const genre = painting ? L("Peinture", "Painting") : L("Dessin", "Drawing");
  const d = w.date ? new Date(`${w.date}T12:00:00`) : null;
  const date = d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString(LANG === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : null;
  const ratio = w.w && w.h
    ? (w.w > w.h * 1.05 ? L("Paysage", "Landscape") : w.h > w.w * 1.05 ? L("Portrait", "Portrait") : L("Carré", "Square"))
    : null;
  const src = w.slug ? `assets/galerie/${encodeURIComponent(w.slug)}.webp` : "";

  const bodyHTML = `
    ${src ? `<figure class="cartel__media cartel__media--art"><img src="${src}" alt="${esc(w.title)}" loading="eager"></figure>` : ""}
    <header class="cartel__header">
      <div class="cartel__meta-row">
        <span class="cartel__kicker">${esc(genre)} · ${esc(rooms.expo.name)}</span>
      </div>
      <h2 class="cartel__title" id="cartel-title">${esc(w.title)}</h2>
      <p class="cartel__subtitle">${esc([w.material, date].filter(Boolean).join(" · "))}</p>
    </header>
    <section class="cartel__block">
      <p class="cartel__label">${L("Fiche technique", "Technical details")}</p>
      <dl class="cartel__dl">
        <div><dt>${L("Genre", "Genre")}</dt><dd>${esc(genre)}</dd></div>
        ${w.material ? `<div><dt>${L("Technique", "Medium")}</dt><dd>${esc(w.material)}</dd></div>` : ""}
        ${date ? `<div><dt>${L("Date", "Date")}</dt><dd>${esc(date)}</dd></div>` : ""}
        ${ratio ? `<div><dt>${L("Format", "Format")}</dt><dd>${esc(ratio)}</dd></div>` : ""}
      </dl>
    </section>
    <p class="cartel__fine">${L("Manech Blossier — Accrochage du Salon", "Manech Blossier — Salon hanging")}</p>`;

  const footHTML = `
    <a class="btn btn--primary" href="${esc(w.url)}" target="_blank" rel="noopener">${icons.external}${L("Voir sur la galerie", "View in the gallery")}</a>`;

  return { bodyHTML, footHTML };
}

function renderProjectBody(ex) {
  const list = comments.forWork(ex.id);
  const img = PROJECT_IMG[ex.id] ?? "";
  const roomName = rooms[ex.room]?.name ?? "";

  const links = [];
  if (ex.links?.demo) {
    links.push(`<a class="btn btn--primary" href="${esc(ex.links.demo)}" target="_blank" rel="noopener">${icons.external}${esc(ex.links.demoLabel ?? L("Voir le projet", "View project"))}</a>`);
  }
  if (ex.links?.source) {
    links.push(`<a class="btn btn--ghost" href="${esc(ex.links.source)}" target="_blank" rel="noopener">${icons.code}${L("Code source", "Source code")}</a>`);
  }
  for (const l of ex.links?.extra ?? []) {
    links.push(`<a class="btn btn--ghost" href="${esc(l.href)}" target="_blank" rel="noopener">${icons[l.icon] ?? icons.external}${esc(l.label)}</a>`);
  }

  const stackHTML = ex.stack?.length
    ? `<section class="cartel__block">
        <p class="cartel__label">${L("Stack technique", "Tech stack")}</p>
        <ul class="cartel__chips">
          ${ex.stack.map((s) => `<li class="cartel__chip" title="${esc(s.role)}">${esc(s.name)}</li>`).join("")}
        </ul>
      </section>`
    : "";

  const challengesHTML = ex.challenges?.length
    ? `<details class="cartel__details">
        <summary>${L(`Défis & solutions (${ex.challenges.length})`, `Challenges & solutions (${ex.challenges.length})`)}</summary>
        <div class="cartel__details-body">
          <ol class="cartel__list">${ex.challenges.map((c) => `<li>${esc(c)}</li>`).join("")}</ol>
        </div>
      </details>`
    : "";

  const archHTML = ex.architecture?.length
    ? `<details class="cartel__details">
        <summary>${L("Architecture & composition", "Architecture & structure")}</summary>
        <div class="cartel__details-body">
          <div class="cartel__arch">
            ${ex.architecture.map((l) => `<div class="cartel__arch-row"><b>${esc(l.layer)}</b><span>${l.items.map(esc).join(" · ")}</span></div>`).join("")}
          </div>
          ${ex.graph ? `<p class="cartel__fine">${L("Graphe de code :", "Code graph:")} ${ex.graph.nodes} ${L("nœuds", "nodes")} · ${ex.graph.edges} ${L("liens", "edges")}</p>` : ""}
        </div>
      </details>`
    : "";

  const commentsHTML = !ex.reserved
    ? `<section class="cartel__block">
        <p class="cartel__label">${L("Visiteurs", "Visitors")} ${list.length ? `(${list.length})` : ""}</p>
        ${list.length
          ? `<ul class="cartel__comments">${list.slice(-3).reverse().map((c) => `<li><q>${esc(c.text)}</q><span>${esc(c.name)}${creatorBadge(c)} · ${formatDate(c.date)}</span></li>`).join("")}</ul>`
          : `<p class="cartel__empty">${L("Aucun commentaire pour le moment. Votre mot fera entrer un visiteur dans la salle.", "No comments yet. Your note brings a visitor into the room.")}</p>`}
      </section>`
    : "";

  const bodyHTML = `
    ${img ? `<figure class="cartel__media"><img src="${img}" alt="${esc(ex.title)}" loading="eager"></figure>` : ""}
    <header class="cartel__header">
      <div class="cartel__meta-row">
        <span class="cartel__kicker">${L("N°", "No.")} ${esc(ex.numeral)} · ${esc(roomName)}</span>
        <span class="badge badge--${esc(ex.status)}"><span class="badge__dot"></span>${esc(ex.statusLabel)}</span>
      </div>
      <h2 class="cartel__title" id="cartel-title">${esc(ex.title)}</h2>
      <p class="cartel__subtitle">${esc(ex.year)} · ${esc(mediumLine(ex))}</p>
    </header>
    <p class="cartel__summary">${esc(ex.summary)}</p>
    ${ex.curatorial ? `<p class="cartel__curatorial">${esc(ex.curatorial)}</p>` : ""}
    ${stackHTML}
    ${challengesHTML}
    ${archHTML}
    ${commentsHTML}
    ${ex.frameName ? `<p class="cartel__fine">${esc(ex.frameName)}</p>` : ""}`;

  const footHTML = `
    ${links.join("")}
    ${!ex.reserved ? `<button class="btn btn--ghost btn--comment" type="button" data-act="comment">${icons.livre}${L("Commenter", "Comment")}</button>` : ""}`;

  return { bodyHTML, footHTML };
}

export function createInspectPanel({ onClose, onStep, onComment }) {
  const root = document.createElement("aside");
  root.className = "cartel";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-labelledby", "cartel-title");
  root.hidden = true;
  root.innerHTML = `
    <div class="cartel__scrim" data-act="close" aria-hidden="true"></div>
    <div class="cartel__sheet">
      <div class="cartel__handle" aria-hidden="true"></div>
      <div class="cartel__top">
        <nav class="cartel__nav" aria-label="${L("Navigation entre les œuvres", "Browse works")}">
          <button class="cartel__nav-btn" type="button" data-act="prev" aria-label="${L("Œuvre précédente", "Previous work")}">${icons.prev}</button>
          <span class="cartel__pos" data-pos></span>
          <button class="cartel__nav-btn" type="button" data-act="next" aria-label="${L("Œuvre suivante", "Next work")}">${icons.next}</button>
        </nav>
        <button class="cartel__close" type="button" data-act="close" aria-label="${L("Fermer le cartel (Échap)", "Close label (Esc)")}">${icons.close}<span>${L("Fermer", "Close")}</span></button>
      </div>
      <div class="cartel__body" data-body></div>
      <footer class="cartel__foot" data-foot></footer>
    </div>`;
  document.body.append(root);

  const bodyEl = root.querySelector("[data-body]");
  const footEl = root.querySelector("[data-foot]");
  const posEl = root.querySelector("[data-pos]");

  let current = null;
  let curPos = 1;
  let curTotal = 1;

  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "close") onClose();
    if (b.dataset.act === "prev") onStep(-1);
    if (b.dataset.act === "next") onStep(1);
    if (b.dataset.act === "comment" && current) onComment(current);
  });

  function render(ex, pos, total) {
    current = ex;
    curPos = pos;
    curTotal = total;
    const { bodyHTML, footHTML } = ex.gallery ? renderGalleryBody(ex) : renderProjectBody(ex);
    bodyEl.innerHTML = bodyHTML;
    footEl.innerHTML = footHTML;
    footEl.hidden = !footHTML.trim();
    posEl.textContent = `${pos} / ${total}`;
    bodyEl.scrollTop = 0;
  }

  return {
    open(ex, pos, total) {
      render(ex, pos, total);
      root.hidden = false;
      requestAnimationFrame(() => root.classList.add("is-open"));
      root.querySelector(".cartel__close").focus({ preventScroll: true });
    },
    refresh() {
      if (!current || root.hidden) return;
      const top = bodyEl.scrollTop;
      render(current, curPos, curTotal);
      bodyEl.scrollTop = top;
    },
    close() {
      if (root.hidden) return;
      root.classList.remove("is-open");
      setTimeout(() => { if (!root.classList.contains("is-open")) root.hidden = true; }, 320);
    },
    update() { /* Le cartel éditorial n'a pas besoin de recalcul par frame */ },
    get work() { return current; },
  };
}
