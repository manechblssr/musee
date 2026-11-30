/**
 * English version of the static page (start screen, text version, page metadata).
 * Authored HTML only (no visitor input): applied once at start-up when the visitor chose English.
 */
import { LANG } from "../core/i18n.js";

const TEXT_VERSION = `
    <header>
      <p class="mono">Text version of the museum</p>
      <h2>Manech, web &amp; mobile development</h2>
      <p>I build applications that start from an everyday need: finding a book in a local bookshop, freeing up a lane at rush hour, giving a class one place for all its lessons. I develop with TypeScript, from the interface to the server.</p>
    </header>
    <section aria-labelledby="t-projets">
      <h3 id="t-projets">Great Red Gallery: main projects</h3>
      <article>
        <h4>Où est mon livre ? (2026), the large painting at the end of the gallery</h4>
        <p>Search for a book, see which bookshops near you have it, on the shelf or to order, and reserve it. Expo, React Native, TypeScript, Zod, TanStack Query, Supabase.</p>
        <p><a href="https://manechblssr.github.io/ou-est-mon-livre-site/">Site</a> · <a href="https://github.com/manechblssr/ou-est-mon-livre">Source code</a></p>
      </article>
      <article>
        <h4>SmartLine (2024–2026)</h4>
        <p>Motorised, connected central reservations that move with the traffic to open an extra lane. Finalist of the Engineering Sciences Olympiad. Arduino Mega, ultrasonic sensors, AI camera, solar power.</p>
        <p><a href="https://manechblssr.github.io/SmartLine/">Site</a> · <a href="https://www.instagram.com/smartline.fr">Instagram</a></p>
      </article>
      <article>
        <h4>Biblio B1 (2026)</h4>
        <p>The B1 class's study library: lessons, runnable exercises with automatic checking, questions and answers, homework. Next.js, TypeScript, Supabase, WebAssembly.</p>
        <p><a href="https://biblio-b1.github.io/biblio-b1/">Site</a> · <a href="https://github.com/Biblio-B1/biblio-b1">Source code</a></p>
      </article>
    </section>
    <section aria-labelledby="t-annexes">
      <h3 id="t-annexes">Exhibition room: gallery of drawings and paintings</h3>
      <p>Drawings in pencil and charcoal and oil and acrylic paintings, hung as at the Paris Salon; the selection changes with every visit. <a href="https://galerie.manech.fun/">See the gallery</a></p>
    </section>
    <section aria-labelledby="t-contact">
      <h3 id="t-contact">Museum shop: contact</h3>
      <ul>
        <li>Email: <a href="mailto:manechb29@gmail.com">manechb29@gmail.com</a></li>
        <li>GitHub: <a href="https://github.com/manechblssr">manechblssr</a></li>
        <li>Instagram (SmartLine): <a href="https://www.instagram.com/smartline.fr">smartline.fr</a></li>
        <li>LinkedIn and the Où est mon livre ? app: coming soon.</li>
      </ul>
    </section>`;

export function applyStaticEnglish() {
  if (LANG !== "en") return;
  document.title = "Manech, web & mobile development — The museum";
  document.querySelector('meta[name="description"]')?.setAttribute("content",
    "Portfolio of Manech, web and mobile developer, designed as a 3D museum visited in the first person: entrance hall, Great Red Gallery of projects, drawing and painting gallery and a shop to get in touch.");
  const set = (sel, text) => { const el = document.querySelector(sel); if (el) el.textContent = text; };
  set(".skip-link", "Go to the text version");
  set(".start__kicker", "Portfolio, a museum in three dimensions");
  set(".start__role", "AI student");
  set('.start__text[href="#texte"]', "Prefer the text version");
  set(".start__portal", "Back to the manech.fun home page");
  const how = document.querySelector(".start__how");
  if (how) {
    how.textContent = "Z Q S D or W A S D to walk, mouse to look around, click to examine. ";
    const t = document.createElement("span");
    t.className = "touch-only";
    t.textContent = "On a touch screen: left thumb to walk, swipe to look.";
    how.append(t);
  }
  const main = document.querySelector("main.texte");
  if (main) main.innerHTML = TEXT_VERSION;
  set("noscript .noscript", "The 3D visit needs JavaScript. The text version above remains readable.");
}
