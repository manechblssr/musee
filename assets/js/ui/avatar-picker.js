/**
 * Sélecteur de personnage : aperçu 3D qui tourne, quatre portraits dans la tenue courante,
 * « Autre tenue ». Utilisé à l'entrée du musée (ui/entrance.js).
 * L'aperçu est un petit rendu three.js séparé, dessiné seulement tant que le sélecteur est affiché ;
 * libéré (contexte WebGL rendu) par destroy() une fois dans le musée.
 */
import * as THREE from "three";
import { L } from "../core/i18n.js";

export const MODEL_NAMES = [
  L("Randonneur à casquette", "Hiker in a cap"),
  L("Étudiante à queue-de-cheval", "Student with a ponytail"),
  L("Monsieur au béret", "Gentleman in a beret"),
  L("Doudoune et bonnet", "Puffer jacket and beanie"),
  L("Costume bleu ardoise", "Slate-blue suit"), // personnage du créateur, jamais proposé dans le sélecteur
];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

/**
 * @param {HTMLElement} host  conteneur (le balisage est créé dedans)
 * @param {{ model:number, seed:number, modelCount?:number, randomSeed:()=>number, onChange?:(v)=>void }} opts
 */
export function createAvatarPicker(host, { model, seed, modelCount = 4, randomSeed, onChange }) {
  const value = { model, seed };
  host.classList.add("avatar");
  host.innerHTML = `
    <div class="avatar__stage">
      <canvas class="avatar__preview" data-preview aria-hidden="true"></canvas>
      <button class="btn btn--ghost avatar__reroll" type="button" data-reroll>${L("Autre tenue", "Another outfit")}</button>
    </div>
    <div class="avatar__choices" role="radiogroup" aria-label="${L("Personnage", "Character")}">
      ${Array.from({ length: modelCount }, (_, i) => `
        <label class="avatar__choice">
          <input type="radio" name="avatar-model" value="${i}">
          <span class="avatar__thumb"><img alt="" data-thumb="${i}" width="72" height="96"></span>
          <span class="avatar__name">${MODEL_NAMES[i] ?? L(`Visiteur ${i + 1}`, `Visitor ${i + 1}`)}</span>
        </label>`).join("")}
    </div>`;

  let figure = null;
  let view = null;
  let raf = 0;
  let last = 0;
  let alive = true;

  function ensureView() {
    if (view || !figure) return view;
    const canvas = host.querySelector("[data-preview]");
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
    view = { renderer, scene, camera, holder, current: null };
    const w = canvas.clientWidth || 150;
    const h = canvas.clientHeight || 200;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    return view;
  }
  function show(i) {
    if (view.current) {
      view.holder.remove(view.current);
      view.current.userData.dispose?.();
    }
    view.current = figure(value.seed, i);
    view.holder.add(view.current);
  }
  const draw = () => view.renderer.render(view.scene, view.camera);
  function paintThumbs() {
    const saved = view.holder.rotation.y;
    view.holder.rotation.y = -0.45;
    for (let i = 0; i < modelCount; i++) {
      show(i);
      draw();
      host.querySelector(`[data-thumb="${i}"]`).src = view.renderer.domElement.toDataURL("image/png");
    }
    view.holder.rotation.y = saved;
    show(value.model);
    draw();
  }
  function select(i) {
    value.model = i;
    host.querySelectorAll("input[name=avatar-model]").forEach((r) => (r.checked = Number(r.value) === i));
    if (view) { show(i); draw(); }
    onChange?.({ ...value });
  }
  function spin(now) {
    if (!alive || !view) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    view.holder.rotation.y += dt * 0.7;
    draw();
    raf = requestAnimationFrame(spin);
  }

  host.addEventListener("change", (e) => {
    if (e.target.name === "avatar-model") select(Number(e.target.value));
  });
  host.querySelector("[data-reroll]").addEventListener("click", () => {
    value.seed = randomSeed();
    if (view) paintThumbs();
    onChange?.({ ...value });
  });
  select(value.model);

  return {
    get value() { return { ...value }; },
    /** Branche la fabrique de personnages (dès que les modèles sont chargés) et lance l'aperçu. */
    attach(fn) {
      figure = fn;
      if (!ensureView()) return;
      paintThumbs();
      host.classList.add("is-ready");
      cancelAnimationFrame(raf);
      if (!reduced.matches) raf = requestAnimationFrame(spin);
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      if (view) {
        view.current?.userData.dispose?.();
        view.renderer.dispose();
        view.renderer.forceContextLoss();
        view = null;
      }
    },
  };
}
