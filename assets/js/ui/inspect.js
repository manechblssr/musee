/**
 * Examen d'une œuvre : zoom centré sur le tableau et étiquettes d'information
 * suspendues autour du cadre (reprise des bulles périphériques de la version 2D).
 * Chaque étiquette est ancrée à un point du cadre, reliée à lui par un fil doré et
 * se déplie au survol, au focus clavier ou au toucher. Le curseur fait glisser
 * la caméra : l'étiquette qu'on approche du centre s'éclaire (mise au point).
 */
import { L, LANG } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { comments, formatDate } from "../data/comments.js";
import { mediumLine } from "../data/collection.js";

import { escapeHTML as esc } from "../core/security.js";
import { creatorBadge } from "./badge.js";

/* fx, fy : ancre relative au cadre ; side : côté où pend l'étiquette ; depth : parallaxe */
const LAYOUT = [
  { key: "cartel", fx: -0.06, fy: 0.0, side: "left", depth: 1.1 },
  { key: "genese", fx: -0.06, fy: 0.45, side: "left", depth: 0.94 },
  { key: "defis", fx: -0.06, fy: 0.9, side: "left", depth: 1.04 },
  { key: "technique", fx: 1.06, fy: 0.0, side: "right", depth: 1.06 },
  { key: "architecture", fx: 1.06, fy: 0.45, side: "right", depth: 0.92 },
  { key: "liens", fx: 1.06, fy: 0.9, side: "right", depth: 1.02 },
  { key: "commentaires", fx: 0.5, fy: 1.07, side: "bottom", depth: 1.0 },
];

/** Cartel d'un dessin ou d'une peinture de la galerie (accrochage du Salon). */
function gallerySections(ex) {
  const w = ex.work;
  const painting = w.kind === "peinture";
  const genre = painting ? L("Peinture", "Painting") : L("Dessin", "Drawing");
  const d = w.date ? new Date(`${w.date}T12:00:00`) : null;
  const date = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(LANG === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null;
  const ratio = w.w && w.h ? (w.w > w.h * 1.05 ? L("Format paysage", "Landscape format") : w.h > w.w * 1.05 ? L("Format portrait", "Portrait format") : L("Format carré", "Square format")) : null;
  return {
    cartel: {
      title: w.title,
      lead: [genre, w.material].filter(Boolean).join(", "),
      body: `${date ? `<p class="tag__note">${L("Réalisé le", "Made on")} ${esc(date)}</p>` : ""}
        <p class="tag__fine">${L("Manech Blossier, accrochage du Salon, salle d'exposition", "Manech Blossier, Salon hang, exhibition room")}</p>`,
    },
    technique: {
      title: L("Technique", "Technique"),
      lead: w.material || genre,
      body: `<dl class="tag__stack">
        <div><dt>${L("Genre", "Genre")}</dt><dd>${esc(genre)}</dd></div>
        ${w.material ? `<div><dt>${L("Technique", "Medium")}</dt><dd>${esc(w.material)}</dd></div>` : ""}
        ${date ? `<div><dt>${L("Date", "Date")}</dt><dd>${esc(date)}</dd></div>` : ""}
        ${ratio ? `<div><dt>${L("Format", "Format")}</dt><dd>${esc(ratio)}</dd></div>` : ""}
      </dl>`,
    },
    liens: {
      title: L("Voir l'œuvre", "See the work"),
      lead: L("Sa page sur la galerie en ligne", "Its page in the online gallery"),
      body: `<div class="tag__links"><a class="btn btn--primary" href="${esc(w.url)}" target="_blank" rel="noopener">${icons.external}${L("Voir sur la galerie", "View in the gallery")}</a></div>`,
    },
  };
}

function sections(ex) {
  if (ex.gallery) return gallerySections(ex);
  const list = comments.forWork(ex.id);
  const links = [];
  if (ex.links.demo) links.push(`<a class="btn btn--primary" href="${esc(ex.links.demo)}" target="_blank" rel="noopener">${icons.external}${esc(ex.links.demoLabel ?? L("Voir la démo", "See the demo"))}</a>`);
  if (ex.links.source) links.push(`<a class="btn btn--ghost" href="${esc(ex.links.source)}" target="_blank" rel="noopener">${icons.code}${L("Dessin sous-jacent (code source)", "Underdrawing (source code)")}</a>`);
  for (const l of ex.links.extra ?? []) links.push(`<a class="btn btn--ghost" href="${esc(l.href)}" target="_blank" rel="noopener">${icons[l.icon] ?? icons.external}${esc(l.label)}</a>`);
  return {
    cartel: {
      title: ex.title,
      lead: `${ex.year}. ${mediumLine(ex)}`,
      body: `<p class="tag__badge badge badge--${esc(ex.status)}"><span class="badge__dot"></span>${esc(ex.statusLabel)}</p>
        <p class="tag__note">${esc(ex.summary)}</p><p class="tag__fine">${L("Inventaire n°", "Inventory no.")} ${esc(ex.numeral)}, ${esc(ex.frameName.toLowerCase())}</p>`,
    },
    genese: { title: L("L'esquisse", "The sketch"), lead: ex.curatorial.split(/(?<=[.!?])\s/)[0], body: `<p class="tag__text">${esc(ex.curatorial)}</p>` },
    defis: ex.challenges.length && {
      title: L("Repentirs", "Pentimenti"),
      lead: L(`${ex.challenges.length} problèmes repris et résolus`, `${ex.challenges.length} problems reworked and solved`),
      body: `<ol class="tag__list">${ex.challenges.map((c) => `<li>${esc(c)}</li>`).join("")}</ol>`,
    },
    technique: ex.stack.length && {
      title: L("La palette", "The palette"),
      lead: ex.stack.map((s) => s.name).slice(0, 3).join(", "),
      body: `<dl class="tag__stack">${ex.stack.map((s) => `<div><dt>${esc(s.name)}</dt><dd>${esc(s.role)}</dd></div>`).join("")}</dl>`,
    },
    architecture: ex.architecture.length && {
      title: L("Composition", "Composition"),
      lead: L(`En ${ex.architecture.length} plans : `, `In ${ex.architecture.length} planes: `) + ex.architecture.map((l) => l.layer).join(", "),
      body: `<div class="tag__arch">${ex.architecture.map((l) => `<p><b>${esc(l.layer)}</b>${l.items.map(esc).join(", ")}</p>`).join("")}</div>
        ${ex.graph ? `<p class="tag__fine">${L("Croquis préparatoire (graphe de code) :", "Preparatory drawing (code graph):")} ${ex.graph.nodes} ${L("nœuds", "nodes")}, ${ex.graph.edges} ${L("liens", "edges")}</p>` : ""}`,
    },
    liens: (links.length || ex.links.demoLabel) && {
      title: L("Voir l'œuvre", "See the work"),
      lead: links.length ? [ex.links.demo && L("Site", "Site"), ex.links.source && L("dépôt", "repository"), ...(ex.links.extra ?? []).map((l) => l.icon === "instagram" ? "Instagram" : l.label)].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase()) : ex.links.demoLabel,
      body: links.length ? `<div class="tag__links">${links.join("")}</div>` : `<p class="tag__text">${esc(ex.links.demoLabel)}</p>`,
    },
    commentaires: !ex.reserved && {
      title: list.length ? L(`${L("Commentaires", "Comments")} (${list.length})`, `Comments (${list.length})`) : L("Commentaires", "Comments"),
      lead: list.length ? L("Leurs auteurs flânent devant l'œuvre", "Their authors stroll in front of the work") : L("Aucun pour l'instant", "None yet"),
      body: `${list.length ? `<ul class="tag__comments">${list.slice(-3).reverse().map((c) => `<li><q>${esc(c.text)}</q><span>${esc(c.name)}${creatorBadge(c)}, ${formatDate(c.date)}</span></li>`).join("")}</ul>` : `<p class="tag__text">${L("Votre commentaire fera entrer un visiteur, qui viendra se promener devant l'œuvre.", "Your comment brings a visitor in, who will come and stroll in front of the work.")}</p>`}
        <button class="btn btn--primary tag__cta" type="button" data-act="comment">${icons.livre}${L("Commenter cette œuvre", "Comment on this work")}</button>`,
    },
  };
}

export function createInspectPanel({ onClose, onStep, onComment }) {
  const root = document.createElement("section");
  root.className = "inspect";
  root.setAttribute("aria-label", L("Examen de l'œuvre", "Examining the work"));
  root.hidden = true;
  root.innerHTML = `
    <svg class="inspect__threads" aria-hidden="true"></svg>
    <div class="inspect__tags"></div>
    <nav class="inspect__bar" aria-label="${L("Navigation entre les œuvres", "Browse the works")}">
      <button class="plaque-btn" data-act="prev" aria-label="${L("Œuvre précédente", "Previous work")}">${icons.prev}</button>
      <p class="inspect__where"><span data-title></span><span data-pos></span></p>
      <button class="plaque-btn" data-act="next" aria-label="${L("Œuvre suivante", "Next work")}">${icons.next}</button>
      <button class="plaque-btn plaque-btn--close" data-act="close" aria-label="${L("Revenir à la visite (Échap)", "Back to the visit (Esc)")}">${icons.close}<span>${L("Revenir", "Back")}</span></button>
    </nav>`;
  document.body.append(root);
  const tagsEl = root.querySelector(".inspect__tags");
  const threads = root.querySelector(".inspect__threads");
  let nodes = [];
  let current = null;
  let shownAt = 0;

  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b) {
      if (b.dataset.act === "close") onClose();
      if (b.dataset.act === "prev") onStep(-1);
      if (b.dataset.act === "next") onStep(1);
      if (b.dataset.act === "comment") onComment(current);
      return;
    }
    // au toucher : une étiquette se déplie, les autres se replient
    const tag = e.target.closest(".tag");
    if (tag && matchMedia("(hover: none)").matches) {
      nodes.forEach((n) => n.el.classList.toggle("is-open", n.el === tag && !tag.classList.contains("is-open")));
    }
  });

  // survol, focus clavier ou toucher : l'étiquette visée prend la valeur cible 1
  const hot = (el, v) => { const n = nodes.find((x) => x.el === el); if (n) n.hover = v; };
  tagsEl.addEventListener("pointerover", (e) => { const t = e.target.closest(".tag"); if (t && e.pointerType === "mouse") hot(t, true); });
  // la sortie se juge à la position du curseur (et non à l'événement) : l'étiquette grandit
  // sous le curseur, elle ne doit pas se refermer parce que son bord a bougé
  const cursor = { x: -1, y: -1 };
  addEventListener("pointermove", (e) => { cursor.x = e.clientX; cursor.y = e.clientY; }, { passive: true });
  tagsEl.addEventListener("focusin", (e) => { const t = e.target.closest(".tag"); if (t) t.dataset.focus = "1"; });
  tagsEl.addEventListener("focusout", (e) => { const t = e.target.closest(".tag"); if (t && !t.contains(e.relatedTarget)) delete t.dataset.focus; });
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let lastFrame = performance.now();

  const sizes = new ResizeObserver(() => nodes.forEach((n) => ((n.w = n.el.offsetWidth), (n.h = n.el.offsetHeight))));

  function render(ex, pos, total) {
    current = ex;
    const data = sections(ex);
    const layout = LAYOUT.filter((l) => data[l.key]);
    tagsEl.innerHTML = layout
      .map((l, i) => {
        const d = data[l.key];
        return `<article class="tag tag--${l.side}" tabindex="0" style="--sway-dur:${(5.6 + i * 0.6).toFixed(1)}s;--sway-delay:${(-i * 1.1).toFixed(1)}s" aria-label="${esc(d.title)}">
          <div class="tag__sway"><div class="tag__card">
            <span class="tag__eyelet" aria-hidden="true"></span>
            <h3 class="tag__title">${esc(d.title)}</h3>
            <p class="tag__lead">${esc(d.lead)}</p>
            <div class="tag__body">${d.body}</div>
          </div></div>
        </article>`;
      })
      .join("");
    threads.innerHTML = layout.map(() => `<path/><circle r="2.5"/>`).join("");
    const paths = threads.querySelectorAll("path");
    const dots = threads.querySelectorAll("circle");
    sizes.disconnect();
    nodes = [...tagsEl.children].map((el, i) => {
      sizes.observe(el);
      return { el, path: paths[i], dot: dots[i], cfg: layout[i], w: el.offsetWidth, h: el.offsetHeight, hover: false, z: 0 };
    });
    root.querySelector("[data-title]").textContent = ex.title;
    root.querySelector("[data-pos]").textContent = L(`${pos} sur ${total}`, `${pos} of ${total}`);
    shownAt = performance.now();
  }

  const GAP = 12;
  const TOP = 76;
  /** Taille réellement occupée à l'écran (la carte grandit de 7 % quand elle est zoomée). */
  const boxOf = (n) => ({ w: n.w * (1 + 0.07 * n.z), h: n.h * (1 + 0.07 * n.z) });

  /**
   * Placement sans chevauchement :
   * 1. chaque colonne (gauche, droite) est empilée ; une étiquette zoomée sert de point fixe
   *    et ses voisines s'écartent au-dessus et au-dessous d'elle au lieu d'être recouvertes ;
   * 2. une colonne qui déborde en bas remonte, sans jamais repasser sous le bandeau du haut ;
   * 3. l'étiquette du bas (commentaires) évite les deux colonnes : décalée vers le centre libre,
   *    sinon descendue sous la plus basse.
   */
  function layoutTags(rect, pan, narrow) {
    const bottomLimit = innerHeight - 96;
    const placed = nodes.map((n) => {
      const { fx, fy, side, depth } = n.cfg;
      const ax = rect.x + rect.w * fx + pan.x * (depth - 1) * 1.4;
      const ay = rect.y + rect.h * fy + pan.y * (depth - 1) * 1.4;
      const { w, h } = boxOf(n);
      let x = side === "left" ? ax - w : side === "right" ? ax : ax - w / 2;
      const y = side === "bottom" ? ay : ay - (fy > 0.3 ? n.h * (fy > 0.7 ? 1 : 0.5) : 0);
      x = Math.max(GAP, Math.min(innerWidth - w - GAP, x));
      return { x, y, w, h };
    });
    // seule l'étiquette survolée (ou ciblée au clavier) est fixe ; celle qui se rétracte se laisse pousser
    const locked = (i) => !narrow && nodes[i].goal === 1 && nodes[i].lock;
    // une étiquette zoomée reste à sa place : bord d'attache et hauteur figés dès le début du zoom
    nodes.forEach((n, i) => {
      if (!locked(i)) return;
      const p = placed[i];
      // si elle déborde sous la barre de navigation, elle remonte en douceur, sans quitter le curseur
      const fit = Math.max(TOP, bottomLimit - p.h, cursor.y - p.h + 32);
      if (fit < n.lock.y) n.lock.y += (fit - n.lock.y) * 0.2;
      p.y = n.lock.y;
      p.x = n.cfg.side === "left" ? n.lock.right - p.w : n.cfg.side === "right" ? n.lock.x : n.lock.cx - p.w / 2;
    });
    for (const side of ["left", "right"]) {
      const col = nodes.map((n, i) => i).filter((i) => nodes[i].cfg.side === side);
      if (!col.length) continue;
      const pin = col.find((i) => locked(i));
      if (pin !== undefined) {
        placed[pin].y = nodes[pin].lock.y;
        const k = col.indexOf(pin);
        for (let j = k + 1; j < col.length; j++) {
          const p = placed[col[j]], q = placed[col[j - 1]];
          p.y = Math.max(p.y, q.y + q.h + GAP);
        }
        for (let j = k - 1; j >= 0; j--) {
          const p = placed[col[j]], q = placed[col[j + 1]];
          p.y = Math.min(p.y, q.y - GAP - p.h);
        }
      } else {
        let prev = -Infinity;
        for (const i of col) {
          placed[i].y = Math.max(placed[i].y, prev + GAP, TOP);
          prev = placed[i].y + placed[i].h;
        }
        let floor = bottomLimit;
        for (let j = col.length - 1; j >= 0; j--) {
          const p = placed[col[j]];
          p.y = Math.min(p.y, floor - p.h);
          floor = p.y - GAP;
        }
        // trop haut pour tenir : on repart du bandeau, quitte à déborder en bas plutôt qu'à se recouvrir
        prev = -Infinity;
        for (const i of col) {
          placed[i].y = Math.max(placed[i].y, prev + GAP, TOP);
          prev = placed[i].y + placed[i].h;
        }
      }
    }
    // étiquette du bas : jamais sur une colonne
    nodes.forEach((n, i) => {
      if (n.cfg.side !== "bottom") return;
      const p = placed[i];
      if (locked(i)) {
        p.y = n.lock.y;
        p.x = n.lock.cx - p.w / 2;
        return;
      }
      p.y = Math.max(p.y, TOP);
      const others = placed.filter((q, j) => j !== i && nodes[j].cfg.side !== "bottom");
      // abscisse libre la plus proche de l'ancre, à une hauteur donnée (ou null)
      const freeX = (y) => {
        const blocks = others.filter((q) => q.y < y + p.h + GAP && q.y + q.h + GAP > y).map((q) => [q.x - p.w - GAP, q.x + q.w + GAP]);
        const lo = GAP, hi = innerWidth - p.w - GAP;
        const inside = (x) => blocks.some(([b0, b1]) => x > b0 + 0.5 && x < b1 - 0.5);
        const cands = [p.x, ...blocks.flat()].map((x) => Math.max(lo, Math.min(hi, x))).filter((x) => !inside(x));
        if (!cands.length) return null;
        return cands.reduce((best, x) => (Math.abs(x - p.x) < Math.abs(best - p.x) ? x : best));
      };
      let x = freeX(p.y);
      if (x === null) {
        // aucune place à cette hauteur : sous la plus basse des étiquettes qui la gênent, sans passer sous la barre du bas
        const below = Math.max(...others.filter((q) => q.x < p.x + p.w + GAP && q.x + q.w + GAP > p.x).map((q) => q.y + q.h + GAP), p.y);
        p.y = Math.min(below, Math.max(TOP, bottomLimit - p.h));
        x = freeX(p.y);
        if (x === null) p.y = below;
      }
      if (x !== null) p.x = x;
    });
    // étiquette du bas zoomée (donc fixe) : ce sont les colonnes qui remontent pour la dégager
    nodes.forEach((n, i) => {
      if (n.cfg.side !== "bottom" || !locked(i)) return;
      const b = placed[i];
      for (const side of ["left", "right"]) {
        const col = nodes.map((m, j) => j).filter((j) => nodes[j].cfg.side === side && !locked(j));
        let ceil = Infinity;
        for (let k = col.length - 1; k >= 0; k--) {
          const q = placed[col[k]];
          const across = q.x < b.x + b.w + GAP && q.x + q.w + GAP > b.x;
          if (across && q.y + q.h + GAP > b.y) q.y = b.y - GAP - q.h;
          if (q.y + q.h + GAP > ceil) q.y = ceil - GAP - q.h;
          ceil = q.y;
        }
      }
    });
    // mémorise la place d'une étiquette qui commence à zoomer : elle grandira sur place
    nodes.forEach((n, i) => {
      if (n.goal === 1 && !narrow) {
        if (!n.lock) n.lock = { y: placed[i].y, x: placed[i].x, right: placed[i].x + placed[i].w, cx: placed[i].x + placed[i].w / 2 };
      } else {
        n.lock = null;
      }
    });
    return placed;
  }

  /**
   * Place les étiquettes autour du cadre projeté à l'écran.
   * @param rect cadre de l'œuvre à l'écran {x, y, w, h} ; pan : glissement courant {x, y} en px
   */
  function update(rect, pan) {
    if (root.hidden || !rect) return;
    const narrow = innerWidth < 760;
    root.classList.toggle("is-narrow", narrow);
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    const age = (now - shownAt) / 1000;
    // zoom progressif : montée amortie au survol (≈ 0,35 s), descente un peu plus lente (≈ 0,5 s)
    for (const n of nodes) {
      if (n.hover) {
        const r = n.el.getBoundingClientRect();
        if (cursor.x < r.left - 12 || cursor.x > r.right + 12 || cursor.y < r.top - 12 || cursor.y > r.bottom + 12) n.hover = false;
      }
      const goal = n.hover || n.el.dataset.focus || n.el.classList.contains("is-open") ? 1 : 0;
      n.goal = goal;
      const rate = goal > n.z ? 9 : 6;
      n.z = reducedMotion.matches ? goal : n.z + (goal - n.z) * (1 - Math.exp(-dt * rate));
      if (Math.abs(goal - n.z) < 0.002) n.z = goal;
      n.el.style.setProperty("--z", n.z.toFixed(3));
      n.el.style.setProperty("--zi", n.z > 0.01 ? "1" : "0");
      n.el.classList.toggle("is-hot", goal === 1);
      n.el.classList.toggle("is-zoomed", n.z > 0.97);
    }
    // tailles lues après la mise à jour de --z : une étiquette qui grandit pousse ses voisines dès cette image
    if (!narrow) for (const n of nodes) if (n.z > 0 || n.lock) { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; }
    const vx = innerWidth / 2;
    const vy = innerHeight / 2;
    const placed = layoutTags(rect, pan, narrow);
    nodes.forEach((n, i) => {
      const o = Math.max(0, Math.min(1, (age - 0.55 - i * 0.07) / 0.3));
      n.el.style.opacity = o.toFixed(3);
      n.el.classList.toggle("is-live", o > 0.6);
      if (narrow) {
        n.el.style.transform = "";
        n.path.style.opacity = n.dot.style.opacity = 0;
        return;
      }
      const { fx, fy, side } = n.cfg;
      const { x, y } = placed[i];
      const cx = x + n.w / 2;
      const cy = y + n.h / 2;
      const d = Math.hypot((cx - vx) / (innerWidth * 0.42), (cy - vy) / (innerHeight * 0.42));
      const t = Math.max(0, Math.min(1, (d - 0.25) / 0.85));
      const focus = 1 - t * t * (3 - 2 * t);
      n.el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + (1 - o) * 10).toFixed(1)}px, 0)`;
      n.el.style.setProperty("--focus", focus.toFixed(3));
      // fil : du bord du cadre jusqu'à l'œillet de l'étiquette, légèrement fléchi
      const ex = rect.x + rect.w * Math.max(0, Math.min(1, fx));
      const ey = rect.y + rect.h * Math.max(0, Math.min(1, fy));
      const tx = side === "left" ? x + n.w - 14 : side === "right" ? x + 14 : x + n.w / 2;
      const ty = side === "bottom" ? y + 10 : y + 14;
      const mx = (ex + tx) / 2;
      const my = Math.max(ey, ty) + 18;
      n.path.setAttribute("d", `M${ex.toFixed(1)},${ey.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}`);
      n.path.style.opacity = (o * (0.35 + 0.65 * focus)).toFixed(3);
      n.dot.setAttribute("cx", ex.toFixed(1));
      n.dot.setAttribute("cy", ey.toFixed(1));
      n.dot.style.opacity = (o * 0.9).toFixed(3);
    });
  }

  return {
    open(ex, pos, total) {
      render(ex, pos, total);
      root.hidden = false;
      requestAnimationFrame(() => root.classList.add("is-open"));
      root.querySelector("[data-act=close]").focus({ preventScroll: true });
    },
    /** Rafraîchit le contenu (nouveau commentaire) sans relancer l'animation d'entrée. */
    refresh() {
      if (!current || root.hidden) return;
      render(current, ...root.querySelector("[data-pos]").textContent.split(" sur ").map(Number));
      shownAt = performance.now() - 5000; // déjà en place : pas de nouvelle entrée en scène
    },
    close() {
      root.classList.remove("is-open");
      sizes.disconnect();
      setTimeout(() => { if (!root.classList.contains("is-open")) root.hidden = true; }, 320);
    },
    update,
    get work() { return current; },
  };
}
