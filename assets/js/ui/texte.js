/**
 * Version texte du musée : le même contenu que la visite 3D, salle par salle, dans la langue choisie.
 * Ce module ne fait que la mise en page. Les contenus viennent des sources communes au musée 3D (data/musee.js,
 * profile.js, projects.js, collection.js, rooms.js, galerie.json, et l'API pour les commentaires et le livre d'or) ;
 * data/texte.js ajoute la phrase d'ouverture, les encres et les projets hors les murs. Tout texte venu des visiteurs
 * est échappé.
 *
 * Affichage : par-dessus la visite (lien « Version texte », #texte, ou sans WebGL). Les ancres des salles (#t-…)
 * l'affichent aussi. Tant qu'elle est ouverte, le clavier lui appartient et la 3D ne dessine plus (main.js).
 */
import { L, LANG } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { escapeHTML as esc } from "../core/security.js";
import { museum, galleryStats, galleryWorkUrl, GALERIE_URL, PORTAIL_URL } from "../data/musee.js";
import { profile } from "../data/profile.js";
import { exhibits, exhibitsInRoom, mediumLine } from "../data/collection.js";
import { rooms, roomOrder } from "../data/rooms.js";
import { comments, formatDate } from "../data/comments.js";
import { guestbook } from "../data/guestbook.js";
import { accroche, ENCRES, encreDe, enPlus, etats, horsMurs, legende, peindre, phrase, PLAN, propos } from "../data/texte.js";
import { creatorBadge } from "./badge.js";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const accrochees = exhibitsInRoom("rouge").filter((ex) => !ex.reserved);
/** Œuvres hors les murs : leur numéro continue celui des œuvres accrochées, sans jamais en prendre un. */
const dehors = horsMurs.map((o, i) => ({ ...o, numeral: ROMAN[exhibits.length + i] ?? "" }));
const mail = profile.contacts.find((c) => c.id === "mail");

const lien = (href, label, cls = "") => `<a${cls ? ` class="${cls}"` : ""} href="${esc(href)}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ""}>${esc(label)}</a>`;
/** Espace insécable avant les signes doubles : « livre ? » ne se coupe pas. */
const lie = (t) => String(t).replace(/ ([?!:;])/g, "\u00a0$1");
/** Finition de lecture sur ce qui vient d'être affiché : apostrophes courbes, nombres liés à leur unité. */
const soigne = (t) => t.replace(/(?<=[\p{L}\d])'(?=\p{L})/gu, "\u2019").replace(/(\d) (h|ans)\b/g, "$1\u00a0$2").replace(/« /g, "«\u00a0").replace(/ »/g, "\u00a0»");
function soigner(el) {
  const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (it.nextNode()) { const n = it.currentNode; const t = soigne(n.data); if (t !== n.data) n.data = t; }
}
/** Lettres encrées : le texte reste du texte, l'encre est posée par la feuille de style. */
const encre = (t, k, cls = "") => `<span class="enc enc--${k} ${cls}" data-t="${esc(lie(t))}">${esc(lie(t))}</span>`;
const materiau = (w) => String(w.material ?? "").replace(/(\d)\s*x\s*(\d)/g, "$1 × $2").replace(/(\d)cm/g, "$1 cm");
const nombre = (n) => Number(n).toLocaleString(LANG === "en" ? "en-GB" : "fr-FR");
const mois = (iso, long = false) => new Date(iso).toLocaleDateString(LANG === "en" ? "en-GB" : "fr-FR", { month: long ? "long" : "short", year: "numeric" });

/* Salle 1 : le Hall -------------------------------------------------------- */
function phraseHTML(total) {
  return esc(phrase).replace(/\[([\w-]+)\|([^\]]+)\]([.,]?)/g, (_, id, mots, point) => {
    const ex = accrochees.find((o) => o.id === id);
    const hors = dehors.find((o) => o.id === id);
    const k = ex ? encreDe(ex.status) : hors ? hors.encre : "n";
    const num = ex?.numeral ?? hors?.numeral ?? `<span data-total>${total ?? ""}</span>`;
    const m = mots.split(" ");
    const fin = m.pop();
    return `<a href="#t-${ex || hors ? `oeuvre-${id}` : "expo"}">${m.map((x) => encre(x, k)).join(" ")} <span class="tx-nb">${encre(fin, k)}<sup${point ? ' class="tx-sur"' : ""}>${num}</sup></span></a>${point}`;
  });
}

function plan() {
  const salles = roomOrder.map((id) => {
    const [x, y, w, h] = PLAN.salles[id];
    return `<a href="#t-${id}" data-plan="${id}" tabindex="-1"><rect x="${x}" y="${y}" width="${w}" height="${h}"/><text x="${x + w / 2}" y="${y + h / 2 + 2.2}">${esc(rooms[id].key)}</text></a>`;
  }).join("");
  return `<svg class="tx-plan" viewBox="${PLAN.boite}" aria-hidden="true">${salles}<path d="${PLAN.murs}"/></svg>`;
}

function hall() {
  const h = museum.hall;
  return `<section class="tx-salle" id="t-hall" data-salle="hall" aria-labelledby="t-phrase">
    <div class="tx-hall">
      <h2 class="tx-phrase" id="t-phrase">${phraseHTML()}</h2>
      <div class="tx-bas tx-grille">
        <p class="tx-accroche" lang="en">${esc(accroche)}</p>
        <p class="tx-propos">${esc(propos[0])} <a href="#" data-close-texte>${esc(propos[1])}</a>${esc(lie(propos[2]))}</p>
        <nav aria-label="${L("Salles du musée", "Museum rooms")}">
          <ul class="tx-salles">${roomOrder.map((id) => `<li><a href="#t-${id}" data-liste="${id}">${esc(rooms[id].key)}. ${esc(rooms[id].name)}</a></li>`).join("")}</ul>
          ${plan()}
        </nav>
      </div>
    </div>
    <div class="tx-conservateur tx-grille">
      <div class="tx-intro">
        <h3>${esc(h.curator)}</h3>
        <p class="tx-l">${esc(profile.intro)}</p>
        <p class="tx-g">${esc(profile.role)}, ${esc(profile.location)}</p>
      </div>
      <div class="tx-demarche">
        <h3>${esc(h.approach)}</h3>
        ${profile.approach.map((a) => `<h4>${esc(a.title)}</h4><p>${esc(a.text)}</p>`).join("")}
      </div>
      <div class="tx-parcours">
        <h3>${esc(h.journey)}</h3>
        <div class="tx-temps">${profile.timeline.map((b) => `<div><h4>${esc(b.tense)}</h4><ul>${b.items.map((it) => `<li>${esc(lie(it.text))}</li>`).join("")}</ul></div>`).join("")}</div>
      </div>
      <details class="tx-details">
        <summary>${L("Guide de la visite en 3D", "Guide to the 3D visit")}</summary>
        <div class="tx-cols">
          <dl class="tx-dl">${h.controls.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
          <div><p class="tx-ct">${esc(h.orientationTitle)}</p><dl class="tx-dl">${h.orientation.map(([, id, how]) => `<div><dt>${esc(rooms[id].name)}</dt><dd>${esc(how)}</dd></div>`).join("")}</dl><p class="tx-g tx-suite">${esc(museum.rouge.comments)}</p></div>
        </div>
      </details>
    </div>
  </section>`;
}

/* Enseigne d'une salle, comme au-dessus des portes du musée ---------------- */
function enseigne(id) {
  const r = rooms[id];
  return `<div class="tx-enseigne"><div><h3 id="t-${id}-titre">${esc(r.name)}</h3><p>${L("Salle", "Room")} ${esc(r.key)}, ${esc(r.subtitle.charAt(0).toLowerCase() + r.subtitle.slice(1))}</p></div></div>`;
}

/* Salle 2 : les projets ---------------------------------------------------- */
function commentsHTML(list) {
  const titre = L("Commentaires des visiteurs", "Visitors' comments");
  if (!list.length) return `<p class="tx-g">${titre} : ${L("aucun pour l'instant. On commente depuis la visite 3D, devant l'œuvre.", "none yet. Comments are left from the 3D visit, in front of the work.")}</p>`.replace(" : ", LANG === "en" ? ": " : "\u00a0: ");
  return `<h5>${titre}</h5><ul class="tx-mots">${list.slice().reverse().map((c) => motHTML(c, formatDate(c.date))).join("")}</ul>`;
}
const motHTML = (c, date) => `<li><q>${esc(c.text)}</q><span class="tx-g">${esc(c.name)}${creatorBadge(c)}, ${esc(date)}</span>${c.reply ? `<p class="tx-reponse"><b>${L("Réponse de Manech", "Manech's reply")}</b> ${esc(c.reply)}</p>` : ""}</li>`;

function dos(ex) {
  const col = (titre, contenu) => (contenu ? `<div><h5>${titre}</h5>${contenu}</div>` : "");
  const dl = (rows) => (rows?.length ? `<dl class="tx-dl">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>` : "");
  return `<details class="tx-details">
    <summary>${L("Au dos du tableau : comment c'est fait", "Back of the canvas: how it's made")}</summary>
    <div class="tx-cols tx-cols--3">
      ${col(L("Repentirs", "Pentimenti"), ex.challenges?.length ? `<ul class="tx-liste">${ex.challenges.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : "")}
      ${col(L("La palette", "The palette"), dl(ex.stack?.map((s) => [s.name, s.role])))}
      ${col("Composition", dl(ex.architecture?.map((a) => [a.layer, a.items.join(", ")])))}
    </div>
    <p class="tx-g">${esc(ex.frameName ?? "")}${ex.graph ? `. ${L("Graphe de code :", "Code graph:")} ${nombre(ex.graph.nodes)} ${L("nœuds", "nodes")}, ${nombre(ex.graph.edges)} ${L("liens", "edges")}` : ""}.</p>
  </details>`;
}

/** Une œuvre : son titre encré sur toute la largeur, ce que c'est, son cartel. */
function oeuvre({ id, numeral, title, year = "", encre: k, summary, cartel, suite = "", href = "" }) {
  const t = `<span class="tx-titre" data-ajuste="${esc(lie(title))}" data-encre="${k}">${encre(title, k, "pose")}</span>`;
  return `<article class="tx-p" id="t-oeuvre-${esc(id)}" aria-labelledby="t-oeuvre-${esc(id)}-titre">
    <a class="tx-n" href="#t-hall" aria-label="${esc(L(`Œuvre ${numeral}, retour à la phrase`, `Work ${numeral}, back to the sentence`))}">${esc(numeral)}</a>
    <h4 id="t-oeuvre-${esc(id)}-titre">${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${t}</a>` : t}</h4>
    <div class="tx-grille">
      <div class="tx-dit"><p class="tx-l">${esc(lie(summary))}</p>${suite}</div>
      <div class="tx-cartel"><p class="tx-ct">${esc(lie(title))}${year ? ` <span class="tx-g">${esc(year)}</span>` : ""}</p>${cartel}</div>
    </div>
  </article>`;
}

function rouge() {
  const liens = (ex) => [
    ex.links.demo && lien(ex.links.demo, ex.links.demoLabel || L("Voir le site", "See the site")),
    ex.links.source && lien(ex.links.source, L("Code source", "Source code")),
    ...(ex.links.extra ?? []).map((e) => e.href && lien(e.href, e.label)),
  ].filter(Boolean).map((a) => `<li>${a}</li>`).join("");
  return `<section class="tx-salle" id="t-rouge" data-salle="rouge" aria-labelledby="t-rouge-titre">
    ${enseigne("rouge")}
    <div class="tx-legende tx-grille">
      <p class="tx-l">${esc(legende)}</p>
      <ul>${Object.entries(ENCRES).map(([k, [nom, sens]]) => `<li>${encre(nom, k)}${esc(sens)}</li>`).join("")}</ul>
    </div>
    ${accrochees.map((ex) => oeuvre({
      id: ex.id, numeral: ex.numeral, title: ex.title, year: ex.year, encre: encreDe(ex.status), summary: ex.summary, href: ex.links.demo,
      cartel: `<p class="tx-g">${esc(mediumLine(ex))}</p>
        <p class="tx-statut">${esc(ex.statusLabel)}</p>
        ${(etats[ex.id] ?? []).map((t) => `<p>${esc(t)}</p>`).join("")}
        <ul class="tx-liens">${liens(ex)}</ul>`,
      suite: `<p class="tx-note">${esc(ex.curatorial)}</p>${dos(ex)}<div data-comments="${esc(ex.id)}">${commentsHTML(comments.forWork(ex.id))}</div>`,
    })).join("")}
    <div class="tx-hors"><h4 id="t-hors-titre">${L("Hors les murs", "Off the walls")}</h4><p>${L("Pas encore accrochés, ou trop grands pour l'être.", "Not hung yet, or too big to be.")}</p></div>
    ${dehors.map((o) => oeuvre({
      ...o,
      cartel: `<p class="tx-g">${esc(lie(o.medium))}</p><p>${esc(o.etat)}</p><p>${esc(lie(o.accrochage))}</p>
        ${o.visite ? `<ul class="tx-liens"><li><a href="#" data-close-texte>${L("Entrer dans le musée en 3D", "Enter the museum in 3D")}</a></li></ul>` : ""}`,
    })).join("")}
  </section>`;
}

/* Salle 3 : dessins et peintures ------------------------------------------- */
function expo() {
  return `<section class="tx-salle" id="t-expo" data-salle="expo" aria-labelledby="t-expo-titre">
    ${enseigne("expo")}
    <div data-galerie><p class="tx-attente">${L("Chargement de la galerie…", "Loading the gallery…")} ${lien(GALERIE_URL, "galerie.manech.fun")}</p></div>
  </section>`;
}

const cartelOeuvre = (w) => [w.title, materiau(w), w.date ? mois(w.date, true) : ""].map(soigne);

function galerieHTML(oeuvres) {
  const s = galleryStats(oeuvres);
  const e = museum.expo;
  const [titre, matiere, date] = cartelOeuvre(oeuvres[0]);
  let avant = "";
  const mur = oeuvres.map((w, i) => {
    const m = w.date ? mois(w.date) : "";
    const label = m && m !== avant ? `<span class="tx-mois">${esc(m)}</span> ` : "";
    const suivant = oeuvres[i + 1];
    const fin = !suivant || mois(suivant.date) !== m;
    avant = m;
    return `<li${fin ? ' class="fin"' : ""}>${label}<a class="${w.kind === "peinture" ? "pe" : "de"}" lang="fr" data-i="${i}" href="${esc(galleryWorkUrl(w))}" target="_blank" rel="noopener">${esc(lie(w.title))}</a></li>`;
  }).join(" ");
  return `<div class="tx-expo tx-grille">
    <a class="tx-total" href="#t-hall" aria-label="${esc(L(`${s.total} œuvres, retour à la phrase`, `${s.total} works, back to the sentence`))}">${s.total}</a>
    <div class="tx-peindre"><p class="tx-l">${esc(lie(peindre(s)))}</p><p>${esc(e.text)}</p><p>${lien(GALERIE_URL, L("Tout voir sur galerie.manech.fun", "See everything on galerie.manech.fun"))}</p></div>
    <p class="tx-cle"><b>${L("En gras, les peintures.", "Paintings in bold.")}</b> <i>${L("En maigre, les dessins.", "Drawings in regular.")}</i> ${L("Chaque titre ouvre l'œuvre dans la galerie.", "Each title opens the work in the gallery.")} <span class="tx-aide">${L("Au clavier, les flèches passent d'un titre à l'autre.", "On the keyboard, the arrows move from title to title.")}</span></p>
    <ul class="tx-mur" aria-label="${esc(L("Les œuvres, de la plus récente à la première", "The works, from the latest to the first"))}">${mur}</ul>
    <figure class="tx-vue" aria-hidden="true"><div class="tx-cadre"><img alt="" decoding="async" loading="lazy" src="assets/galerie/${esc(oeuvres[0].slug)}.webp" width="${Number(oeuvres[0].w) || 4}" height="${Number(oeuvres[0].h) || 3}"></div>
      <figcaption class="tx-cartel"><p class="tx-ct">${esc(titre)}</p><p class="tx-g">${esc(matiere)}</p><p>${esc(date)}</p></figcaption></figure>
  </div>`;
}

/* Salle 4 : contact et livre d'or ------------------------------------------ */
function livreHTML() {
  const entries = guestbook.list();
  if (!entries.length) return `<p class="tx-g">${L("Personne n'a encore signé.", "Nobody has signed yet.")}</p>`;
  return `<ul class="tx-mots">${entries.slice().reverse().map((e) => motHTML(e, e.date)).join("")}</ul>`;
}

function boutique() {
  const b = museum.boutique;
  const a = profile.availability;
  const cartes = [
    { href: GALERIE_URL, value: "galerie.manech.fun", label: L("Dessin et peinture", "Drawing and painting") },
    ...profile.contacts.filter((c) => c.id !== "mail" && !c.future).map((c) => ({ ...c, label: c.href ? c.label : `${c.label}, ${L("bientôt", "coming soon")}` })),
    ...enPlus,
    { href: PORTAIL_URL, value: "manech.fun", label: L("Le portail", "The portal") },
  ];
  return `<section class="tx-salle" id="t-boutique" data-salle="boutique" aria-labelledby="t-boutique-titre">
    ${enseigne("boutique")}
    <div class="tx-boutique">
      <p class="tx-mail">${lien(mail.href, mail.value)}<button type="button" data-copier hidden>${L("Copier l'adresse", "Copy the address")}</button></p>
      <p class="tx-l">${esc(a.label)}. <span class="tx-g">${esc(a.detail)}</span></p>
      <span class="sr-only" role="status" data-dit></span>
      <ul class="tx-cartes tx-grille">${cartes.map((c) => `<li>${c.href ? lien(c.href, c.value) : `<b>${esc(c.value)}</b>`}<span>${esc(c.label)}</span></li>`).join("")}</ul>
      <div class="tx-livre tx-grille" id="t-livre">
        <div><h4>${esc(b.guestbook)}</h4><p>${esc(b.guestbookLead)}</p><p class="tx-g">${L("On signe depuis la visite 3D, au pupitre de la boutique.", "Signing is done from the 3D visit, at the lectern in the shop.")}</p></div>
        <div data-livre>${livreHTML()}</div>
      </div>
      <details class="tx-details"><summary>${L("Dans la boutique en 3D", "In the 3D shop")}</summary><dl class="tx-dl">${b.rows.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join("")}</dl></details>
    </div>
  </section>`;
}

function wc() {
  const w = museum.wc;
  return `<section class="tx-salle" id="t-wc" data-salle="wc" aria-labelledby="t-wc-titre">
    ${enseigne("wc")}
    <ul class="tx-wc tx-grille">${[w.men, w.women].map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join("")}
      <li>${lien(galleryWorkUrl({ kind: "peinture", slug: w.affiche.oeuvre }), w.affiche.titre)}<span>${esc(w.affiche.note)}, ${L("à l'affiche du vestibule", "on the poster in the vestibule")}</span></li></ul>
  </section>`;
}

/* Page --------------------------------------------------------------------- */
export function renderTexte() {
  const main = document.querySelector("main.texte");
  if (!main) return null;
  const racine = document.documentElement;
  const other = LANG === "en" ? "fr" : "en";
  main.innerHTML = `
    <div class="tx-page">
      <header class="tx-barre">
        <div class="tx-gauche"><a class="tx-nom" href="#t-hall">Manech<span> Blossier</span></a>
          <p class="tx-billet" aria-hidden="true"><b>${esc(rooms.hall.key)}</b><span>${esc(rooms.hall.name)}</span></p></div>
        <nav aria-label="${L("Principal", "Main")}"><ul>
          <li class="tx-large"><a href="#t-rouge">${L("Projets", "Projects")}</a></li><li class="tx-large"><a href="#t-expo">${L("Galerie", "Gallery")}</a></li><li class="tx-large"><a href="#t-boutique">Contact</a></li>
          <li><button type="button" data-lang="${other}" lang="${other}">${other === "en" ? "English" : "Français"}</button></li>
          <li class="tx-3d"><a href="#" data-close-texte aria-label="${L("Visite 3D, revenir au musée", "3D visit, back to the museum")}">${L("Visite 3D", "3D visit")}</a></li></ul></nav>
      </header>
      ${hall()}${rouge()}${expo()}${boutique()}${wc()}
    </div>`;
  soigner(main);
  const page = main.querySelector(".tx-page");
  const $$ = (s) => [...main.querySelectorAll(s)];

  /* La galerie vient de galerie.json (même fichier que l'accrochage 3D). Le mur : une seule tabulation, puis les
     flèches ; le cartel et l'image suivent le titre. */
  let actif = null;
  fetch("assets/galerie/galerie.json")
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => [])
    .then((catalog) => {
      if (!Array.isArray(catalog) || !catalog.length) {
        main.querySelector(".tx-attente").innerHTML = `${L("La liste des œuvres ne s’est pas chargée. Elles sont toutes sur", "The list of works did not load. They are all on")} ${lien(GALERIE_URL, "galerie.manech.fun")}.`;
        return;
      }
      const oeuvres = catalog.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const g = main.querySelector("[data-galerie]");
      g.innerHTML = galerieHTML(oeuvres);
      soigner(g);
      main.querySelector("[data-total]").textContent = oeuvres.length;
      const mur = main.querySelector(".tx-mur");
      const titres = [...mur.querySelectorAll("a")];
      const image = main.querySelector(".tx-vue img");
      const lignes = [...main.querySelectorAll(".tx-vue p")];
      actif = titres[0];
      const montrer = (a) => {
        const w = oeuvres[Number(a.dataset.i)];
        image.width = Number(w.w) || 4;
        image.height = Number(w.h) || 3;
        image.src = `assets/galerie/${w.slug}.webp`;
        cartelOeuvre(w).forEach((t, i) => (lignes[i].textContent = t));
      };
      mur.addEventListener("mouseover", (e) => { const a = e.target.closest("a"); if (a) montrer(a); });
      mur.addEventListener("focusin", (e) => { const a = e.target.closest("a"); if (a) { actif = a; tabulation(); montrer(a); } });
      mur.addEventListener("keydown", (e) => {
        const i = titres.indexOf(e.target.closest("a"));
        if (i < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
        const j = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: titres.length - 1 }[e.key];
        if (j === undefined) return;
        e.preventDefault();
        titres[Math.max(0, Math.min(titres.length - 1, j))].focus();
      });
      tabulation();
    });

  // commentaires et livre d'or publiés par les autres visiteurs : mis à jour avec la visite
  comments.subscribe(() => $$("[data-comments]").forEach((el) => { el.innerHTML = commentsHTML(comments.forWork(el.dataset.comments)); soigner(el); }));
  guestbook.subscribe(() => { const el = main.querySelector("[data-livre]"); el.innerHTML = livreHTML(); soigner(el); });

  const fermer = () => {
    // sans 3D possible, il n'y a pas de visite où revenir : on relance la page
    if (racine.classList.contains("no-webgl")) return location.assign(location.pathname + location.search);
    // changer l'adresse ne suffit pas : :target resterait sur la page, qui ne se fermerait pas
    if (location.hash) location.replace("#");
    history.replaceState(null, "", location.pathname + location.search);
    showTexte(false);
  };
  main.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-texte]")) {
      e.preventDefault();
      fermer();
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
  // ouverte, la page garde ses touches : les flèches la font défiler au lieu de faire marcher le visiteur derrière elle
  main.addEventListener("keydown", (e) => {
    if (!racine.classList.contains("show-texte") && !racine.classList.contains("no-webgl")) return;
    e.stopPropagation();
    if (e.key === "Escape" && racine.classList.contains("show-texte") && !racine.classList.contains("no-webgl")) fermer();
  });

  const copier = main.querySelector("[data-copier]");
  if (navigator.clipboard) {
    copier.hidden = false;
    const repos = copier.textContent;
    copier.addEventListener("click", () => navigator.clipboard.writeText(mail.value)
      .then(() => L("Adresse copiée", "Address copied"), () => L("Copie refusée par le navigateur", "The browser refused to copy"))
      .then((dit) => { copier.textContent = main.querySelector("[data-dit]").textContent = dit; setTimeout(() => (copier.textContent = repos), 2400); }));
  }

  // le plan et la liste des salles se répondent
  $$("[data-plan]").forEach((a) => ["mouseenter", "mouseleave"].forEach((t, i) => a.addEventListener(t, () => main.querySelector(`[data-liste="${a.dataset.plan}"]`).classList.toggle("on", !i))));

  // refermée, elle reste lue par les lecteurs d'écran mais sort du parcours de la touche Tab ; ouverte, c'est le reste
  // de la page (visite, billet, commandes) qui en sort : le focus ne se perd jamais sur des liens invisibles
  const estOuverte = () => racine.classList.contains("show-texte") || racine.classList.contains("no-webgl");
  function tabulation() {
    const ouverte = estOuverte();
    $$("a[href], button, input, summary").forEach((el) => {
      if (!ouverte || el.dataset.plan || (el.dataset.i && el !== actif)) el.setAttribute("tabindex", "-1");
      else el.removeAttribute("tabindex");
    });
  }
  function voisins() {
    const ouverte = estOuverte();
    for (const el of document.body.children) {
      if (el === main || /^(SCRIPT|NOSCRIPT)$/.test(el.tagName)) continue;
      if (ouverte && !el.inert) { el.inert = true; el.dataset.sousTexte = ""; }
      else if (!ouverte && "sousTexte" in el.dataset) { el.inert = false; delete el.dataset.sousTexte; }
    }
  }
  let prete = false;
  new MutationObserver(() => { tabulation(); voisins(); if (estOuverte() && !prete) { prete = true; preparer(main, page); } }).observe(racine, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(voisins).observe(document.body, { childList: true });
  new MutationObserver(tabulation).observe(main, { childList: true, subtree: true });
  tabulation();
  const sync = () => showTexte(/^#(texte|t-)/.test(location.hash));
  addEventListener("hashchange", sync);
  sync();
  return main;
}

/** À la première ouverture seulement : titres ajustés à la largeur, encre posée au défilement, billet de salle. */
async function preparer(main, page) {
  // l'encre se pose une fois, quand le titre arrive à l'écran
  page.classList.add("tx-encre");
  const pose = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("vu"); pose.unobserve(e.target); } }), { root: main, rootMargin: "0px 0px -18% 0px" });
  main.querySelectorAll(".tx-p h4").forEach((h) => pose.observe(h));
  const num = main.querySelector(".tx-billet b");
  const nom = main.querySelector(".tx-billet span");
  let ici = "hall";
  const dire = (id) => { num.textContent = rooms[id].key; nom.textContent = soigne(rooms[id].name); };
  const salle = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) dire(ici = e.target.dataset.salle); }), { root: main, rootMargin: "-45% 0px -54% 0px" });
  // la dernière salle est trop courte pour atteindre le milieu de l'écran : on y est quand on la voit entière
  new IntersectionObserver((es) => dire(es.at(-1).intersectionRatio > .9 ? "wc" : ici), { root: main, threshold: .9 }).observe(main.querySelector(".tx-wc"));
  main.querySelectorAll("[data-salle]").forEach((s) => salle.observe(s));

  // chaque titre occupe exactement la grille : on mesure son encre, pas sa boîte
  try { await document.fonts.load('900 200px "Playfair Texte"'); } catch { /* police de secours */ }
  const c = document.createElement("canvas").getContext("2d");
  c.font = '900 200px "Playfair Texte", Georgia, serif';
  if ("letterSpacing" in c) c.letterSpacing = "-1.2px";
  const mesure = (t) => { const m = c.measureText(t); return { l: (m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 200, g: -m.actualBoundingBoxLeft / 200 }; };
  main.querySelectorAll("[data-ajuste]").forEach((el) => {
    const t = el.dataset.ajuste;
    const m = mesure(t);
    el.style.setProperty("--c", (91.6 / m.l).toFixed(2));
    el.style.setProperty("--g", m.g.toFixed(3));
    // titre long : deux lignes équilibrées sur un écran étroit
    const mots = t.split(" ");
    if (m.l > 6 && mots.length > 1) {
      const coupes = mots.slice(1).map((_, i) => [mots.slice(0, i + 1).join(" "), mots.slice(i + 1).join(" ")]);
      const [a, b] = coupes.sort((x, y) => Math.max(mesure(x[0]).l, mesure(x[1]).l) - Math.max(mesure(y[0]).l, mesure(y[1]).l))[0];
      el.style.setProperty("--cm", (90.8 / Math.max(mesure(a).l, mesure(b).l)).toFixed(2));
      el.innerHTML = [a, b].map((x) => `<span class="tx-l2">${encre(x, el.dataset.encre, "pose")}</span>`).join(" ");
    }
  });
}

/** Ouvre ou ferme la version texte par-dessus la visite (la page garde sa place). */
export function showTexte(on) {
  const avant = document.documentElement.classList.contains("show-texte");
  document.documentElement.classList.toggle("show-texte", on);
  const main = document.querySelector("main.texte");
  if (!on || !main) return;
  if (!avant) main.focus({ preventScroll: true });
  if (location.hash.startsWith("#t-")) {
    requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" }));
  }
}
