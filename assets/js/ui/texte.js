/**
 * Version texte du musée : le même contenu que la visite 3D, salle par salle, dans la langue choisie.
 * Rien n'est écrit ici : tout vient des sources uniques (data/musee.js, profile.js, collection.js,
 * rooms.js, galerie.json, et l'API pour les commentaires et le livre d'or). Ce module ne fait que la
 * mise en page. Tout texte venu des visiteurs est échappé.
 *
 * Affichage : par-dessus la visite (lien « Préférer la version texte », #texte, ou sans WebGL).
 * La navigation interne garde la page ouverte : les ancres des salles (#t-…) l'affichent aussi.
 */
import { L, LANG } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { escapeHTML as esc } from "../core/security.js";
import { museum, galleryStats, galleryWorkUrl, GALERIE_URL, PORTAIL_URL } from "../data/musee.js";
import { profile } from "../data/profile.js";
import { exhibitsInRoom, mediumLine } from "../data/collection.js";
import { rooms, roomOrder } from "../data/rooms.js";
import { comments, formatDate } from "../data/comments.js";
import { guestbook } from "../data/guestbook.js";
import { creatorBadge } from "./badge.js";

const ROMAN = ["I", "II", "III", "IV", "V"];
const STATUS = { ok: "ok", warn: "warn", err: "err", award: "award" };
const link = (href, label, cls = "") => (href ? `<a class="${cls}" href="${esc(href)}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ""}>${esc(label)}</a>` : `<span class="tx-soon">${esc(label)} · ${L("bientôt", "coming soon")}</span>`);

function roomHead(id, kicker, lead = "") {
  const r = rooms[id];
  return `<header class="tx-room__head">
      <p class="tx-kicker"><span class="tx-num">${esc(r.key)}</span>${esc(kicker)}</p>
      <h3 class="tx-room__title" id="t-${id}-titre">${esc(r.name)}</h3>
      <p class="tx-room__sub">${esc(r.subtitle)}</p>
      ${lead ? `<p class="tx-lead">${esc(lead)}</p>` : ""}
    </header>`;
}

function hall() {
  const h = museum.hall;
  return `<section class="tx-room" id="t-hall" aria-labelledby="t-hall-titre">
    ${roomHead("hall", h.kicker)}
    <div class="tx-block">
      <h4>${esc(h.curator)}</h4>
      <p class="tx-name">${esc(profile.name)} <span>${esc(profile.role)}</span></p>
      <p>${esc(profile.intro)}</p>
      <p class="tx-meta">${esc(profile.location)}</p>
    </div>
    <div class="tx-block">
      <h4>${esc(h.approach)}</h4>
      <ol class="tx-roman">${profile.approach.map((a, i) => `<li><span class="tx-roman__n" aria-hidden="true">${ROMAN[i]}</span><div><h5>${esc(a.title)}</h5><p>${esc(a.text)}</p></div></li>`).join("")}</ol>
    </div>
    <div class="tx-block">
      <h4>${esc(h.journey)}</h4>
      <ol class="tx-timeline">${profile.timeline.map((b) => `<li><p class="tx-tense">${esc(b.tense)}</p><ul>${b.items.map((it) => `<li>${esc(it.text)}</li>`).join("")}</ul></li>`).join("")}</ol>
    </div>
    <div class="tx-block tx-block--two">
      <div>
        <h4>${esc(h.orientationTitle)}</h4>
        <ul class="tx-orient">${h.orientation.map(([angle, id, how]) => `<li><span class="tx-fleche tx-fleche--${angle}">${icons.arrowLeft}</span><a href="#t-${id}">${esc(rooms[id].name)}</a><span class="tx-meta">${esc(how)}</span></li>`).join("")}</ul>
      </div>
      <div>
        <h4>${esc(h.guide)}</h4>
        <dl class="tx-keys">${h.controls.map(([k, v]) => `<div><dt><kbd>${esc(k)}</kbd></dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      </div>
    </div>
  </section>`;
}

function cartel(ex) {
  const list = comments.forWork(ex.id);
  const extra = ex.links.extra ?? [];
  return `<article class="tx-cartel" id="t-oeuvre-${esc(ex.id)}" aria-labelledby="t-oeuvre-${esc(ex.id)}-titre">
    <header class="tx-cartel__head">
      <span class="tx-cartel__num" aria-hidden="true">${esc(ex.numeral)}</span>
      <div>
        <h4 id="t-oeuvre-${esc(ex.id)}-titre">${esc(ex.title)} <span class="tx-year">${esc(ex.year)}</span></h4>
        <p class="tx-medium">${esc(mediumLine(ex))}</p>
        <p class="tx-status tx-status--${STATUS[ex.status] ?? "ok"}">${STATUS[ex.status] === "award" ? icons.etoile : ""}${esc(ex.statusLabel)}</p>
      </div>
    </header>
    <p class="tx-summary">${esc(ex.summary)}</p>
    <div class="tx-note"><h5>${L("Note du conservateur", "Curator's note")}</h5><p>${esc(ex.curatorial)}</p></div>
    ${ex.challenges?.length ? `<div><h5>${L("Repentirs", "Pentimenti")}</h5><ul class="tx-list">${ex.challenges.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></div>` : ""}
    <div class="tx-cols">
      ${ex.stack?.length ? `<div><h5>${L("La palette", "The palette")}</h5><dl class="tx-stack">${ex.stack.map((s) => `<div><dt>${esc(s.name)}</dt><dd>${esc(s.role)}</dd></div>`).join("")}</dl></div>` : ""}
      ${ex.architecture?.length ? `<div><h5>${L("Composition", "Composition")}</h5><dl class="tx-stack">${ex.architecture.map((a) => `<div><dt>${esc(a.layer)}</dt><dd>${a.items.map(esc).join(" · ")}</dd></div>`).join("")}</dl></div>` : ""}
    </div>
    <p class="tx-meta">${esc(ex.frameName ?? "")}${ex.graph ? ` · ${L("Graphe de code :", "Code graph:")} ${ex.graph.nodes} ${L("nœuds", "nodes")}, ${ex.graph.edges} ${L("liens", "edges")}` : ""}</p>
    <p class="tx-links">${[
      ex.links.demo ? link(ex.links.demo, ex.links.demoLabel || L("Voir le site", "See the site"), "tx-btn") : "",
      ex.links.source ? link(ex.links.source, L("Code source", "Source code"), "tx-btn tx-btn--ghost") : "",
      ...extra.map((e) => link(e.href, e.label, "tx-btn tx-btn--ghost")),
    ].join("")}</p>
    <div class="tx-comments" data-comments="${esc(ex.id)}">${commentsHTML(list)}</div>
  </article>`;
}

function commentsHTML(list) {
  const head = `<h5>${L("Commentaires des visiteurs", "Visitors' comments")} <span class="tx-count">${list.length}</span></h5>`;
  if (!list.length) return `${head}<p class="tx-meta">${L("Aucun pour l'instant. On commente depuis la visite 3D, devant l'œuvre.", "None yet. Comments are left from the 3D visit, in front of the work.")}</p>`;
  return `${head}<ul class="tx-quotes">${list.slice().reverse().map((c) => `<li><q>${esc(c.text)}</q><span>${esc(c.name)}${creatorBadge(c)}, ${esc(formatDate(c.date))}</span>${c.reply ? `<p class="tx-reply"><b>${L("Réponse de Manech", "Manech's reply")}</b> ${esc(c.reply)}</p>` : ""}</li>`).join("")}</ul>`;
}

function rouge() {
  const r = museum.rouge;
  return `<section class="tx-room tx-room--rouge" id="t-rouge" aria-labelledby="t-rouge-titre">
    ${roomHead("rouge", r.kicker, r.lead)}
    <p class="tx-meta">${esc(r.comments)}</p>
    ${exhibitsInRoom("rouge").filter((ex) => !ex.reserved).map(cartel).join("")}
  </section>`;
}

function expo() {
  const e = museum.expo;
  return `<section class="tx-room" id="t-expo" aria-labelledby="t-expo-titre">
    ${roomHead("expo", e.kicker)}
    <div class="tx-block"><h4>${esc(e.title)}</h4><p>${esc(e.text)}</p></div>
    <div data-galerie><p class="tx-meta">${L("Chargement de la galerie…", "Loading the gallery…")}</p></div>
    <p class="tx-links">${link(GALERIE_URL, L("Visiter la galerie en ligne", "Visit the online gallery"), "tx-btn")}</p>
  </section>`;
}

function galerieHTML(catalog) {
  const s = galleryStats(catalog);
  const e = museum.expo;
  const stats = `<ul class="tx-figures">${e.totem(s).map(([n, what, how]) => `<li><strong>${n ? esc(n) : icons.reset}</strong><span>${esc(what)}</span><span class="tx-meta">${esc(how)}</span></li>`).join("")}</ul>`;
  const groups = ["dessin", "peinture"].map((kind) => {
    const works = catalog.filter((w) => w.kind === kind).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (!works.length) return "";
    return `<h4>${esc(e.kinds[kind])} <span class="tx-count">${works.length}</span></h4>
      <ul class="tx-works">${works.map((w) => `<li><a href="${esc(galleryWorkUrl(w))}" target="_blank" rel="noopener">
        <img src="assets/galerie/${esc(w.slug)}.webp" alt="" loading="lazy" decoding="async" width="${Number(w.w) || 4}" height="${Number(w.h) || 3}">
        <span class="tx-work__title">${esc(w.title)}</span>
        <span class="tx-meta">${esc(w.material ?? "")}${w.date ? ` · ${esc(formatDate(w.date))}` : ""}</span></a></li>`).join("")}</ul>`;
  }).join("");
  return stats + groups;
}

function boutique() {
  const b = museum.boutique;
  const a = profile.availability;
  return `<section class="tx-room" id="t-boutique" aria-labelledby="t-boutique-titre">
    ${roomHead("boutique", b.kicker)}
    <div class="tx-block">
      <h4>${esc(b.title)}</h4>
      <p class="tx-status tx-status--${STATUS[a.status] ?? "ok"}">${esc(a.label)}</p>
      <p class="tx-meta">${esc(a.detail)}</p>
      <dl class="tx-stack">${b.rows.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join("")}</dl>
    </div>
    <div class="tx-block">
      <h4>${esc(b.cards)}</h4>
      <ul class="tx-contacts">${profile.contacts.map((c) => `<li><span class="tx-meta">${esc(c.label)}</span>${link(c.href, c.value)}</li>`).join("")}</ul>
    </div>
    <div class="tx-block" id="t-livre">
      <h4>${esc(b.guestbook)}</h4>
      <p class="tx-meta">${esc(b.guestbookLead)} ${L("On signe depuis la visite 3D, au pupitre de la boutique.", "Signing is done from the 3D visit, at the lectern in the shop.")}</p>
      <div data-livre>${livreHTML()}</div>
    </div>
  </section>`;
}

function livreHTML() {
  const entries = guestbook.list();
  if (!entries.length) return `<p class="tx-meta">${L("Personne n'a encore signé.", "Nobody has signed yet.")}</p>`;
  return `<ul class="tx-quotes tx-quotes--book">${entries.slice().reverse().map((e) => `<li><q>${esc(e.text)}</q><span>${esc(e.name)}${creatorBadge(e)}, ${esc(e.date)}</span>${e.reply ? `<p class="tx-reply"><b>${L("Réponse de Manech", "Manech's reply")}</b> ${esc(e.reply)}</p>` : ""}</li>`).join("")}</ul>`;
}

function wc() {
  const w = museum.wc;
  return `<section class="tx-room tx-room--small" id="t-wc" aria-labelledby="t-wc-titre">
    ${roomHead("wc", w.kicker)}
    <ul class="tx-plain">${[w.men, w.women].map(([t, d]) => `<li><strong>${esc(t)}</strong> · ${esc(d)}</li>`).join("")}
      <li>${L("Affiche du vestibule", "Poster in the vestibule")} · <a href="${esc(galleryWorkUrl({ kind: "peinture", slug: w.affiche.oeuvre }))}" target="_blank" rel="noopener">${esc(w.affiche.titre)}</a>, ${esc(w.affiche.note)}</li></ul>
  </section>`;
}

export function renderTexte() {
  const main = document.querySelector("main.texte");
  if (!main) return null;
  const other = LANG === "en" ? "fr" : "en";
  main.innerHTML = `
    <div class="tx-page">
      <nav class="tx-nav" aria-label="${L("Salles du musée", "Museum rooms")}">
        <p class="tx-nav__brand">${esc(museum.name)}</p>
        <ol>${roomOrder.map((id) => `<li><a href="#t-${id}"><span class="tx-num">${esc(rooms[id].key)}</span>${esc(rooms[id].name)}</a></li>`).join("")}
          <li><a href="#t-livre"><span class="tx-num">${icons.plume}</span>${esc(museum.boutique.guestbook)}</a></li></ol>
        <p class="tx-nav__actions">
          <a class="tx-btn" href="#" data-close-texte>${L("Revenir à la visite 3D", "Back to the 3D visit")}</a>
          <button class="tx-btn tx-btn--ghost" type="button" data-lang="${other}" lang="${other}">${other === "en" ? "English" : "Français"}</button>
        </p>
      </nav>
      <div class="tx-body">
        <header class="tx-head">
          <p class="tx-kicker">${L("Version texte", "Text version")} · ${esc(museum.tagline)}</p>
          <h2>${esc(profile.fullName)}</h2>
          <p class="tx-role">${esc(profile.role)}</p>
          <p class="tx-meta">${L("Tout le contenu du musée 3D, salle par salle.", "All the content of the 3D museum, room by room.")}</p>
        </header>
        ${hall()}${rouge()}${expo()}${boutique()}${wc()}
        <footer class="tx-foot">
          <p>${link(PORTAIL_URL, "manech.fun")} · ${link(GALERIE_URL, "galerie.manech.fun")} · ${link("https://github.com/manechblssr", "GitHub")}</p>
        </footer>
      </div>
    </div>`;

  // la galerie vient de galerie.json (même fichier que l'accrochage 3D)
  fetch("assets/galerie/galerie.json")
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => [])
    .then((catalog) => { main.querySelector("[data-galerie]").innerHTML = Array.isArray(catalog) && catalog.length ? galerieHTML(catalog) : ""; });

  // commentaires et livre d'or publiés par les autres visiteurs : mis à jour avec la visite
  const refreshComments = () => main.querySelectorAll("[data-comments]").forEach((el) => (el.innerHTML = commentsHTML(comments.forWork(el.dataset.comments))));
  comments.subscribe(refreshComments);
  guestbook.subscribe(() => { main.querySelector("[data-livre]").innerHTML = livreHTML(); });

  main.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-texte]")) {
      e.preventDefault();
      history.replaceState(null, "", location.pathname + location.search);
      showTexte(false);
    }
    const lang = e.target.closest("[data-lang]");
    if (lang) {
      // même page, autre langue, version texte toujours ouverte
      try { localStorage.setItem("musee:langue", lang.dataset.lang); } catch { /* ?lang= suffit */ }
      const url = new URL(location.href);
      url.searchParams.set("lang", lang.dataset.lang);
      url.hash = "texte";
      location.replace(url.toString());
    }
  });
  // refermée, elle reste lue par les lecteurs d'écran mais sort du parcours de la touche Tab : le focus ne se perd
  // plus sur des liens invisibles
  const racine = document.documentElement;
  const tabulation = () => {
    const ouverte = racine.classList.contains("show-texte") || racine.classList.contains("no-webgl");
    main.querySelectorAll("a[href], button, input, summary").forEach((el) => { ouverte ? el.removeAttribute("tabindex") : el.setAttribute("tabindex", "-1"); });
  };
  new MutationObserver(tabulation).observe(racine, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(tabulation).observe(main, { childList: true, subtree: true });
  tabulation();
  const sync = () => showTexte(/^#(texte|t-)/.test(location.hash));
  addEventListener("hashchange", sync);
  sync();
  return main;
}

/** Ouvre ou ferme la version texte par-dessus la visite (la page garde sa place). */
export function showTexte(on) {
  document.documentElement.classList.toggle("show-texte", on);
  const main = document.querySelector("main.texte");
  if (on && main && location.hash.startsWith("#t-")) {
    requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" }));
  }
}
