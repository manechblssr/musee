/**
 * English version of the static page (start screen, page metadata).
 * The text version is generated from the shared content sources (ui/texte.js).
 * Authored HTML only (no visitor input): applied once at start-up when the visitor chose English.
 */
import { LANG } from "../core/i18n.js";


export function applyStaticEnglish() {
  if (LANG !== "en") return;
  document.title = "Manech, web & mobile development — The museum";
  document.querySelector('meta[name="description"]')?.setAttribute("content",
    "Portfolio of Manech, web and mobile developer, designed as a 3D museum visited in the first person: entrance hall, Great Red Gallery of projects, drawing and painting gallery and a shop to get in touch.");
  const set = (sel, text) => { const el = document.querySelector(sel); if (el) el.textContent = text; };
  set(".skip-link", "Go to the text version");
  set(".start__kicker", "Portfolio · 3D Museum");
  set(".start__role", "AI student · Web & mobile development");
  set('.start__text[href="#texte"]', "Text version");
  set(".start__portal", "Back to manech.fun");
  const how = document.querySelector(".start__how");
  if (how) {
    how.textContent = "WASD / ZQSD to walk · Mouse to look · Click to examine. ";
    const t = document.createElement("span");
    t.className = "touch-only";
    t.textContent = "On mobile: left thumb to walk, swipe to look.";
    how.append(t);
  }
  set("noscript .noscript", "The 3D visit needs JavaScript. The text version above remains readable.");
}
