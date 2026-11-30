/**
 * Fenêtre « Commenter cette œuvre ». On choisit d'abord son visiteur (un des quatre personnages,
 * tenue tirée au sort, aperçu 3D qui tourne), puis on écrit. Le commentaire est publié pour tous
 * (data/comments.js) et le visiteur choisi entre dans la salle et se promène devant l'œuvre.
 *
 * Aperçu : petit rendu three.js séparé, dessiné seulement quand la fenêtre est ouverte
 * (quelques centaines de triangles : sans effet sur les 60 images par seconde du musée).
 */
import * as THREE from "three";
import { L } from "../core/i18n.js";
import { icons } from "../core/icons.js";
import { comments, formatDate } from "../data/comments.js";

import { escapeHTML as esc, cleanName, cleanText, honeypotHTML, looksLikeLink, spamGuard } from "../core/security.js";

const AVATAR_KEY = "musee:mon-visiteur";
const MODEL_NAMES = [
  L("Randonneur à casquette", "Hiker in a cap"),
  L("Étudiante à queue-de-cheval", "Student with a ponytail"),
  L("Monsieur au béret", "Gentleman in a beret"),
  L("Doudoune et bonnet", "Puffer jacket and beanie"),
];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1;

function loadAvatar(count) {
  try {
    const v = JSON.parse(localStorage.getItem(AVATAR_KEY) ?? "null");
    if (v && Number.isInteger(v.model) && v.model >= 0 && v.model < count) return { model: v.model, seed: Number(v.seed) >>> 0 || randomSeed() };
  } catch { /* rien de mémorisé */ }
  return { model: Math.floor(Math.random() * count), seed: randomSeed() };
}
const saveAvatar = (a) => { try { localStorage.setItem(AVATAR_KEY, JSON.stringify(a)); } catch { /* stockage indisponible */ } };

export function createCommentDialog({ onClose, onPosted, onRemoved, figure, modelCount = 4 }) {
  const el = document.createElement("div");
  el.className = "modal modal--comment";
  el.hidden = true;
  const choices = Array.from({ length: modelCount }, (_, i) => `
    <label class="avatar__choice">
      <input type="radio" name="model" value="${i}">
      <span class="avatar__thumb"><img alt="" data-thumb="${i}" width="72" height="96"></span>
      <span class="avatar__name">${MODEL_NAMES[i] ?? L(`Visiteur ${i + 1}`, `Visitor ${i + 1}`)}</span>
    </label>`).join("");
  el.innerHTML = `
    <div class="modal__scrim" data-close></div>
    <section class="modal__card" role="dialog" aria-modal="true" aria-labelledby="comment-title">
      <button class="icon-btn modal__close" data-close aria-label="${L("Fermer (Échap)", "Close (Esc)")}">${icons.close}</button>
      <h2 class="modal__title" id="comment-title"></h2>
      <p class="modal__lead">${comments.online
        ? L("Choisissez votre visiteur, puis écrivez : il entre dans la salle, se promène devant l'œuvre et répète votre commentaire à qui l'aborde. Commentaire et visiteur sont visibles par tous.", "Choose your visitor, then write: they walk into the room, stroll in front of the work and repeat your comment to anyone who approaches. Comment and visitor are visible to everyone.")
        : L("Choisissez votre visiteur, puis écrivez : il entre dans la salle, se promène devant l'œuvre et répète votre commentaire à qui l'aborde.", "Choose your visitor, then write: they walk into the room, stroll in front of the work and repeat your comment to anyone who approaches.")}</p>
      <form class="book-form" novalidate>
        ${honeypotHTML}
        <fieldset class="avatar">
          <legend>${L("Votre visiteur", "Your visitor")}</legend>
          <div class="avatar__stage">
            <canvas class="avatar__preview" data-preview aria-hidden="true"></canvas>
            <button class="btn btn--ghost avatar__reroll" type="button" data-reroll>${L("Autre tenue", "Another outfit")}</button>
          </div>
          <div class="avatar__choices" role="radiogroup" aria-label="${L("Personnage", "Character")}">${choices}</div>
        </fieldset>
        <div class="field"><label for="cm-name">${L("Votre prénom ou pseudonyme", "Your first name or nickname")}</label><input id="cm-name" name="name" maxlength="40" autocomplete="nickname" required><p class="field__error" aria-live="polite"></p></div>
        <div class="field"><label for="cm-text">${L("Votre commentaire", "Your comment")}</label><textarea id="cm-text" name="text" rows="3" maxlength="280" required></textarea><p class="field__hint"><span data-count>0</span> ${L("sur 280 caractères", "of 280 characters")}</p><p class="field__error" aria-live="polite"></p></div>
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
  let avatar = loadAvatar(modelCount);

  /* Aperçu 3D du visiteur choisi ------------------------------------------- */
  let view = null;
  function ensureView() {
    if (view || !figure) return view;
    const canvas = el.querySelector("[data-preview]");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight("#FFF6E8", "#6B1E2E", 1.5));
    const key = new THREE.DirectionalLight("#FFE6C2", 2.4);
    key.position.set(1.6, 3, 2.6);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#C9A24B", 1.2);
    rim.position.set(-2, 2, -2);
    scene.add(rim);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.08, 40), new THREE.MeshStandardMaterial({ color: "#2B1B17", roughness: 0.55, metalness: 0.1 }));
    plinth.position.y = -0.04;
    scene.add(plinth);
    const camera = new THREE.PerspectiveCamera(28, 3 / 4, 0.1, 20);
    camera.position.set(0, 1.05, 4.6);
    camera.lookAt(0, 0.92, 0);
    const holder = new THREE.Group();
    holder.rotation.y = -0.45;
    scene.add(holder);
    view = { renderer, scene, camera, holder, current: null, raf: 0, last: 0 };
    return view;
  }
  function sizeView() {
    const c = view.renderer.domElement;
    const w = c.clientWidth || 150;
    const h = c.clientHeight || 200;
    view.renderer.setSize(w, h, false);
    view.camera.aspect = w / h;
    view.camera.updateProjectionMatrix();
  }
  function show(model) {
    if (view.current) {
      view.holder.remove(view.current);
      view.current.userData.dispose?.();
    }
    view.current = figure(avatar.seed, model);
    view.holder.add(view.current);
  }
  /** Vignettes des quatre personnages dans la tenue courante (rendues une fois par tenue). */
  function paintThumbs() {
    const saved = view.holder.rotation.y;
    view.holder.rotation.y = -0.45;
    for (let i = 0; i < modelCount; i++) {
      show(i);
      view.renderer.render(view.scene, view.camera);
      el.querySelector(`[data-thumb="${i}"]`).src = view.renderer.domElement.toDataURL("image/png");
    }
    view.holder.rotation.y = saved;
    show(avatar.model);
    view.renderer.render(view.scene, view.camera);
  }
  function selectModel(i, { focus = false } = {}) {
    avatar.model = i;
    saveAvatar(avatar);
    form.querySelectorAll("input[name=model]").forEach((r) => (r.checked = Number(r.value) === i));
    if (focus) form.querySelector(`input[name=model][value="${i}"]`)?.focus();
    if (view) {
      show(i);
      view.renderer.render(view.scene, view.camera);
    }
  }
  function spin(now) {
    if (!view || el.hidden) return;
    const dt = Math.min(0.05, (now - (view.last || now)) / 1000);
    view.last = now;
    view.holder.rotation.y += dt * 0.7;
    view.renderer.render(view.scene, view.camera);
    view.raf = requestAnimationFrame(spin);
  }
  function startView() {
    if (!ensureView()) return;
    sizeView();
    paintThumbs();
    selectModel(avatar.model);
    cancelAnimationFrame(view.raf);
    view.last = 0;
    if (!reduced.matches) view.raf = requestAnimationFrame(spin);
  }

  form.addEventListener("change", (e) => {
    if (e.target.name === "model") selectModel(Number(e.target.value));
  });
  el.querySelector("[data-reroll]").addEventListener("click", () => {
    avatar.seed = randomSeed();
    saveAvatar(avatar);
    if (view) paintThumbs();
  });

  /* Liste des commentaires ------------------------------------------------- */
  const paintList = () => {
    list.innerHTML = comments
      .forWork(work.id)
      .slice()
      .reverse()
      .map((c) => `<li><q>${esc(c.text)}</q><span class="book-list__by">${esc(c.name)}, ${formatDate(c.date)}</span>${comments.isMine(c.id) ? `<button class="book-list__del" type="button" data-del="${esc(c.id)}">${L("Retirer", "Remove")}</button>` : ""}</li>`)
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

  const setError = (k, msg) => {
    const field = form.elements[k].closest(".field");
    field.classList.toggle("is-invalid", Boolean(msg));
    field.querySelector(".field__error").textContent = msg;
    form.elements[k].setAttribute("aria-invalid", String(Boolean(msg)));
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitBtn.disabled) return;
    const name = cleanName(form.elements.name.value);
    const text = cleanText(form.elements.text.value, 280);
    const errs = {
      name: name.length >= 2 ? "" : L("Indiquez un prénom ou un pseudonyme (2 caractères minimum).", "Enter a first name or nickname (at least 2 characters)."),
      text: text.length < 4 ? L("Écrivez au moins quelques mots.", "Write at least a few words.") : looksLikeLink(text) ? L("Les liens ne sont pas acceptés dans les commentaires.", "Links are not allowed in comments.") : "",
    };
    for (const [k, msg] of Object.entries(errs)) setError(k, msg);
    if (errs.name || errs.text) {
      form.querySelector("[aria-invalid=true]")?.focus();
      return;
    }
    const refused = guard.check(form);
    if (refused) return setError("text", refused);
    submitBtn.disabled = true;
    submitBtn.setAttribute("aria-busy", "true");
    try {
      const { entry, shared } = await comments.add({
        work: work.id, name, text, model: avatar.model, seed: avatar.seed,
        elapsed: guard.elapsed(), site: form.elements.site?.value ?? "",
      });
      form.elements.text.value = "";
      count.textContent = "0";
      paintList();
      onPosted(entry, work, shared);
      // le prochain visiteur aura une autre tenue (même personnage, modifiable)
      avatar.seed = randomSeed();
      saveAvatar(avatar);
      if (view) paintThumbs();
    } catch (err) {
      setError("text", err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.removeAttribute("aria-busy");
    }
  });

  const close = () => {
    if (el.hidden) return;
    el.classList.remove("is-open");
    if (view) cancelAnimationFrame(view.raf);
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
      requestAnimationFrame(() => {
        el.classList.add("is-open");
        startView();
      });
      (form.elements.name.value ? form.elements.text : form.elements.name).focus({ preventScroll: true });
    },
    /** Rafraîchit la liste si la fenêtre est ouverte (nouveaux commentaires publiés par d'autres). */
    refresh() { if (!el.hidden && work) paintList(); },
    close,
    get isOpen() { return !el.hidden; },
  };
}
