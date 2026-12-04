/**
 * Examen d'une œuvre : zoom centré sur le tableau et étiquettes d'information
 * suspendues autour du cadre par des fils dorés.
 * - Chaque étiquette pivote et grandit autour de son œillet : le fil doré reste
 *   mathématiquement accroché au centre exact de l'œillet en permanence.
 * - Déploiement fluide à hauteur mesurée (zéro reflow de largeur, zéro saut de ligne)
 *   et déplacement amorti des étiquettes voisines sans aucun chevauchement.
 */
import { L, LANG } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { comments, formatDate } from "../data/comments.js";
import { mediumLine } from "../data/collection.js";

import { escapeHTML as esc } from "../core/security.js";
import { creatorBadge } from "./badge.js";

/* fx, fy : ancre relative au cadre ; side : côté où pend l'étiquette ; depth : parallaxe */
const LAYOUT = [
  { key: "cartel", fx: -0.06, fy: 0.06, side: "left", depth: 1.08 },
  { key: "genese", fx: -0.06, fy: 0.48, side: "left", depth: 0.96 },
  { key: "defis", fx: -0.06, fy: 0.88, side: "left", depth: 1.04 },
  { key: "technique", fx: 1.06, fy: 0.06, side: "right", depth: 1.06 },
  { key: "architecture", fx: 1.06, fy: 0.48, side: "right", depth: 0.94 },
  { key: "liens", fx: 1.06, fy: 0.88, side: "right", depth: 1.02 },
  { key: "commentaires", fx: 0.5, fy: 1.05, side: "bottom", depth: 1.0 },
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
      body: `<p class="tag__badge badge badge--${esc(ex.status)}">${ex.status === "award" ? `<span class="badge__star" aria-hidden="true">✦</span>` : `<span class="badge__dot"></span>`}${esc(ex.statusLabel)}</p>
        <p class="tag__note">${esc(ex.summary)}</p>`,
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
      title: list.length ? L(`Commentaires (${list.length})`, `Comments (${list.length})`) : L("Commentaires", "Comments"),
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
  let curPos = 1;
  let curTotal = 1;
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

  // Une seule étiquette survolée à la fois : élimine tout combat entre deux étiquettes voisines
  const setHover = (el) => {
    for (const n of nodes) n.hover = n.el === el;
  };
  tagsEl.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const t = e.target.closest(".tag");
    if (t) setHover(t);
  });
  const cursor = { x: -999, y: -999 };
  addEventListener("pointermove", (e) => { cursor.x = e.clientX; cursor.y = e.clientY; }, { passive: true });
  tagsEl.addEventListener("focusin", (e) => {
    const t = e.target.closest(".tag");
    if (!t) return;
    for (const n of nodes) {
      if (n.el === t) n.el.dataset.focus = "1";
      else delete n.el.dataset.focus;
    }
  });
  tagsEl.addEventListener("focusout", (e) => {
    const t = e.target.closest(".tag");
    if (t && !t.contains(e.relatedTarget)) delete t.dataset.focus;
  });
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let lastFrame = performance.now();

  /** Mesure une fois la taille repliée + la hauteur naturelle réelle du contenu déplié (zéro reflow par image). */
  function measureNodes() {
    const availCol = Math.max(180, innerHeight - TOP - 94);
    for (const n of nodes) {
      const prevZ = n.el.style.getPropertyValue("--z");
      n.el.style.setProperty("--z", "0");
      n.w = n.el.offsetWidth || 240;
      n.baseH = n.el.offsetHeight || 72;
      n.el.style.setProperty("--z", prevZ || "0");
    }
    // Budget maximal pour qu'une étiquette dépliée laisse toujours ses 2 voisines tenir dans l'écran
    for (const n of nodes) {
      const siblingsH = nodes
        .filter((m) => m !== n && m.cfg.side === n.cfg.side)
        .reduce((sum, m) => sum + m.baseH + GAP, 0);
      const maxBody = Math.max(120, Math.min(Math.round(innerHeight * 0.40), availCol - n.baseH - siblingsH - 12));
      const natural = n.bodyInner ? Math.ceil(n.bodyInner.scrollHeight) + 10 : 0;
      n.bodyH = Math.min(natural, maxBody);
      n.el.style.setProperty("--bh", `${n.bodyH}px`);
    }
  }
  addEventListener("resize", () => { if (!root.hidden && nodes.length) measureNodes(); }, { passive: true });

  function render(ex, pos, total) {
    current = ex;
    curPos = pos;
    curTotal = total;
    const data = sections(ex);
    const layout = LAYOUT.filter((l) => data[l.key]);
    tagsEl.innerHTML = layout
      .map((l, i) => {
        const d = data[l.key];
        return `<article class="tag tag--${l.side}" tabindex="0" style="--sway-dur:${(6.0 + i * 0.55).toFixed(1)}s;--sway-delay:${(-i * 1.1).toFixed(1)}s" aria-label="${esc(d.title)}">
          <div class="tag__sway"><div class="tag__card">
            <span class="tag__eyelet" aria-hidden="true"></span>
            <h3 class="tag__title">${esc(d.title)}</h3>
            <p class="tag__lead">${esc(d.lead)}</p>
            <div class="tag__body"><div class="tag__body-inner">${d.body}</div></div>
          </div></div>
        </article>`;
      })
      .join("");
    threads.innerHTML = layout.map(() => `<path class="inspect__thread-bg"/><path class="inspect__thread"/><circle r="3"/>`).join("");
    const bgs = threads.querySelectorAll(".inspect__thread-bg");
    const paths = threads.querySelectorAll(".inspect__thread");
    const dots = threads.querySelectorAll("circle");
    nodes = [...tagsEl.children].map((el, i) => ({
      el,
      bodyInner: el.querySelector(".tag__body-inner"),
      bgPath: bgs[i],
      path: paths[i],
      dot: dots[i],
      cfg: layout[i],
      w: 272,
      baseH: 74,
      bodyH: 140,
      hover: false,
      z: 0,
      goal: 0,
      lock: null,
      sx: 0,
      sy: 0,
      init: false,
    }));
    measureNodes();
    root.querySelector("[data-title]").textContent = ex.title;
    root.querySelector("[data-pos]").textContent = L(`${pos} sur ${total}`, `${pos} of ${total}`);
    shownAt = performance.now();
  }

  const GAP = 12;
  const TOP = 48;
  /** Hauteur et largeur visuelles exactes au facteur de déploiement n.z (0 → 1), sans reflow DOM. */
  const boxOf = (n) => {
    const scale = 1 + 0.04 * n.z;
    const h = n.baseH + n.bodyH * n.z;
    return { w: n.w * scale, h: h * scale, rawH: h };
  };

  /**
   * Placement sans chevauchement :
   * 1. Les colonnes gauche et droite encadrent le tableau en laissant les fils dorés bien visibles.
   * 2. Chaque colonne reste toujours entièrement comprise dans [TOP, bottomLimit], même quand un bloc se déplie.
   * 3. Le bloc du bas (Commentaires) se centre sous le tableau sans jamais toucher les colonnes latérales.
   */
  function layoutTags(rect, pan, narrow) {
    const bottomLimit = innerHeight - 86;
    const threadGap = Math.max(26, Math.min(54, innerWidth * 0.04));
    const placed = nodes.map((n) => {
      const { fx, fy, side, depth } = n.cfg;
      const ax = rect.x + rect.w * fx + pan.x * (depth - 1) * 0.9;
      const ay = rect.y + rect.h * fy + pan.y * (depth - 1) * 0.9;
      const { w, h, rawH } = boxOf(n);
      let x;
      if (side === "left") {
        x = Math.min(ax - w, rect.x - w - threadGap);
      } else if (side === "right") {
        x = Math.max(ax, rect.x + rect.w + threadGap);
      } else {
        x = rect.x + rect.w * 0.5 - w * 0.5;
      }
      const y = side === "bottom" ? Math.max(rect.y + rect.h + 22, ay) : ay - (fy > 0.3 ? rawH * (fy > 0.7 ? 0.85 : 0.45) : 0);
      x = Math.max(GAP, Math.min(innerWidth - w - GAP, x));
      return { x, y, w, h };
    });

    const locked = (i) => !narrow && nodes[i].goal === 1 && nodes[i].lock;
    nodes.forEach((n, i) => {
      if (!locked(i)) return;
      const p = placed[i];
      p.y = n.lock.y;
      p.x = n.lock.x;
    });

    for (const side of ["left", "right"]) {
      const col = nodes.map((_, i) => i).filter((i) => nodes[i].cfg.side === side);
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
      }
      // Toujours maintenir toute la colonne dans [TOP, bottomLimit] : jamais sur la barre du bas !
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
      prev = -Infinity;
      for (const i of col) {
        placed[i].y = Math.max(placed[i].y, prev + GAP, TOP);
        prev = placed[i].y + placed[i].h;
      }
    }

    // Étiquette du bas (Commentaires) : centrée sous le tableau, et remonte les colonnes si elle les frôle
    nodes.forEach((n, i) => {
      if (n.cfg.side !== "bottom") return;
      const p = placed[i];
      p.x = Math.max(GAP, Math.min(innerWidth - p.w - GAP, rect.x + rect.w * 0.5 - p.w * 0.5));
      p.y = Math.max(TOP, Math.min(p.y, bottomLimit - p.h));
      for (const side of ["left", "right"]) {
        const col = nodes.map((_, j) => j).filter((j) => nodes[j].cfg.side === side);
        let ceil = Infinity;
        for (let k = col.length - 1; k >= 0; k--) {
          const q = placed[col[k]];
          const across = q.x < p.x + p.w + GAP && q.x + q.w + GAP > p.x;
          if (across && q.y + q.h + GAP > p.y) q.y = Math.max(TOP, p.y - GAP - q.h);
          if (q.y + q.h + GAP > ceil) q.y = Math.max(TOP, ceil - GAP - q.h);
          ceil = q.y;
        }
      }
    });

    nodes.forEach((n, i) => {
      if (n.goal === 1 && !narrow) {
        if (!n.lock) n.lock = { x: n.init ? n.sx : placed[i].x, y: n.init ? n.sy : placed[i].y };
      } else {
        n.lock = null;
      }
    });
    return placed;
  }

  /**
   * Place les étiquettes et trace leurs fils dorés à 60 ips avec amortissement continu.
   * @param rect cadre de l'œuvre à l'écran {x, y, w, h} ; pan : glissement courant {x, y} en px
   */
  function update(rect, pan) {
    if (root.hidden || !rect) return;
    const narrow = innerWidth < 760;
    root.classList.toggle("is-narrow", narrow);
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    const age = (now - shownAt) / 1000;

    // Vérifie si le curseur a quitté la boîte visuelle de l'étiquette active (marge confortable 14px)
    for (const n of nodes) {
      if (n.hover && !narrow) {
        const b = boxOf(n);
        const pad = 14;
        if (cursor.x < n.sx - pad || cursor.x > n.sx + b.w + pad || cursor.y < n.sy - pad || cursor.y > n.sy + b.h + pad) {
          n.hover = false;
        }
      }
      const goal = n.hover || n.el.dataset.focus || n.el.classList.contains("is-open") ? 1 : 0;
      n.goal = goal;
      const rate = goal > n.z ? 11 : 8;
      n.z = reducedMotion.matches ? goal : n.z + (goal - n.z) * (1 - Math.exp(-dt * rate));
      if (Math.abs(goal - n.z) < 0.0015) n.z = goal;
      n.el.style.setProperty("--z", n.z.toFixed(4));
      n.el.style.setProperty("--zi", n.z > 0.01 ? "1" : "0");
      n.el.classList.toggle("is-hot", goal === 1);
      n.el.classList.toggle("is-zoomed", n.z > 0.96);
    }

    const vx = innerWidth / 2;
    const vy = innerHeight / 2;
    const placed = layoutTags(rect, pan, narrow);
    const posEase = reducedMotion.matches ? 1 : 1 - Math.exp(-dt * 15);

    nodes.forEach((n, i) => {
      const rawO = Math.max(0, Math.min(1, (age - 0.35 - i * 0.055) / 0.28));
      const o = rawO * rawO * (3 - 2 * rawO); // smoothstep d'entrée
      n.el.style.opacity = o.toFixed(3);
      n.el.classList.toggle("is-live", o > 0.55);
      if (narrow) {
        n.el.style.transform = "";
        n.path.style.opacity = n.bgPath.style.opacity = n.dot.style.opacity = 0;
        return;
      }

      const target = placed[i];
      if (!n.init) {
        n.sx = target.x;
        n.sy = target.y;
        n.init = true;
      } else {
        n.sx += (target.x - n.sx) * posEase;
        n.sy += (target.y - n.sy) * posEase;
      }

      const { fx, fy, side } = n.cfg;
      const lift = (1 - o) * 10;
      const x = n.sx;
      const y = n.sy + lift;
      const cx = x + n.w * 0.5;
      const cy = y + n.baseH * 0.5;
      const distC = Math.hypot((cx - vx) / (innerWidth * 0.44), (cy - vy) / (innerHeight * 0.44));
      const t = Math.max(0, Math.min(1, (distC - 0.25) / 0.85));
      const focus = 1 - t * t * (3 - 2 * t);

      n.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      n.el.style.setProperty("--focus", focus.toFixed(3));

      // Centre exact de l'œillet (pivot de balancement ET de zoom -> 0 décalage !)
      const ex = Math.max(8, Math.min(innerWidth - 8, rect.x + rect.w * Math.max(0, Math.min(1, fx))));
      const ey = Math.max(8, Math.min(innerHeight - 8, rect.y + rect.h * Math.max(0, Math.min(1, fy))));
      const tx = side === "left" ? x + n.w - 14.5 : side === "right" ? x + 14.5 : x + n.w * 0.5;
      const ty = side === "bottom" ? y + 10.5 : y + 12.5;
      const mx = (ex + tx) * 0.5;
      const sag = Math.min(26, 10 + Math.hypot(tx - ex, ty - ey) * 0.06);
      const my = Math.max(ey, ty) + sag;
      const dStr = `M${ex.toFixed(1)},${ey.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}`;
      n.bgPath.setAttribute("d", dStr);
      n.path.setAttribute("d", dStr);
      const lineOp = (o * (0.48 + 0.52 * Math.max(focus, n.z))).toFixed(3);
      n.bgPath.style.opacity = (o * 0.35).toFixed(3);
      n.path.style.opacity = lineOp;
      n.dot.setAttribute("cx", ex.toFixed(1));
      n.dot.setAttribute("cy", ey.toFixed(1));
      n.dot.style.opacity = (o * 0.95).toFixed(3);
    });
  }

  return {
    open(ex, pos, total) {
      root.hidden = false;
      render(ex, pos, total);
      requestAnimationFrame(() => root.classList.add("is-open"));
      root.querySelector("[data-act=close]").focus({ preventScroll: true });
    },
    /** Rafraîchit le contenu (nouveau commentaire) sans relancer l'animation d'entrée. */
    refresh() {
      if (!current || root.hidden) return;
      render(current, curPos, curTotal);
      shownAt = performance.now() - 5000;
    },
    close() {
      root.classList.remove("is-open");
      setTimeout(() => { if (!root.classList.contains("is-open")) root.hidden = true; }, 320);
    },
    update,
    get work() { return current; },
  };
}
