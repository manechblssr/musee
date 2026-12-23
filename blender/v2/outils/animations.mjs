/**
 * Relève le jeu des personnages (assets/js/world/jeu.js) image par image, pour les fichiers Blender : marche en boucle, attente en
 * boucle, posture propre au rôle, parole, manies. Écrit blender/v2/cache/personnages/animations.json, que lit personnages/scenes.py.
 *
 *   npm i --ignore-scripts playwright-core
 *   python -m http.server 5173                    (à la racine du dépôt)
 *   node blender/v2/outils/animations.mjs [http://127.0.0.1:5173]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const req = createRequire(pathToFileURL(process.env.OUTILS_NODE ? `${process.env.OUTILS_NODE}/x.js` : import.meta.url));
const { chromium } = req("playwright-core");
const racine = new URL("../../../", import.meta.url);
const base = process.argv[2] ?? "http://127.0.0.1:5173";
const importmap = readFileSync(new URL("index.html", racine), "utf8").match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
const navigateur = await chromium.launch({ channel: process.env.CANAL || "chrome" });
const page = await navigateur.newPage();
page.on("pageerror", (e) => { console.error(e.message); process.exitCode = 1; });
await page.route("**/animations", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><base href="/">${importmap}<body></body>` }));
await page.goto(`${base}/animations`);

const clips = await page.evaluate(async () => {
  const { chargerPersonnages } = await import("/assets/js/world/personnages.js");
  const { Acteur } = await import("/assets/js/world/jeu.js");
  const { rng } = await import("/assets/js/core/textures.js");
  const atelier = await chargerPersonnages();
  const IPS = 30, SOUS = 4;
  const texte = (a) => { const o = new Uint8Array(a.buffer); let s = ""; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return btoa(s); };
  const r = { ips: IPS, os: atelier.os, corps: {} };
  for (const q of atelier.personnes) {
    if (r.corps[q.corps]) continue;
    const taille = atelier.os.length * 12, a = q.silhouette.allure, v = 0.65 * a.vitesse;
    const F = a.foulee * q.ossature.longueur * Math.min(1.3, Math.max(0.42, Math.sqrt(v / (0.62 * a.vitesse))));
    const cycle = Math.max(8, Math.round(((2 * F) / (0.6 * v)) * IPS));
    /** `images` instantanés ; en boucle, la fin se fond dans le début. */
    const clip = (images, mode, { boucle = false, avant = 0, pas = 1 / IPS, manie = null, yeuxCalmes = false } = {}) => {
      const acteur = new Acteur(atelier, q, rng(q.indice + 11));
      acteur.tic.dans = Infinity; // les manies ont leur propre animation
      if (yeuxCalmes) { acteur.cil.dans = Infinity; Object.assign(acteur.saccade, { a: Infinity, x: 0, y: 0 }); } // un clignement reviendrait à chaque pas
      const fondu = boucle ? Math.min(12, images >> 1) : 0;
      const n = images + fondu, os = new Float32Array(n * taille);
      let t = 0;
      const avancer = (i) => { for (let k = 0; k < SOUS; k++) { acteur.jouer(pas / SOUS, t, mode(i, t)); t += pas / SOUS; } };
      for (let i = 0; i < avant; i++) avancer(-1);
      if (manie) { acteur.manie = manie; acteur.tic.t = 0; acteur.tic.force = 1; }
      for (let i = 0; i < n; i++) { avancer(i); os.set(acteur.os, i * taille); }
      for (let i = 0; i < fondu; i++) {
        const x = (i + 1) / (fondu + 1), k = x * x * (3 - 2 * x);
        for (let j = 0; j < taille; j++) os[i * taille + j] = os[(i + images) * taille + j] * (1 - k) + os[i * taille + j] * k;
      }
      return { images, boucle, os: texte(os.slice(0, images * taille)) };
    };
    r.corps[q.corps] = {
      marche: { ...clip(cycle, () => ({ mode: "walk", vitesse: v }), { boucle: true, avant: 120, pas: (2 * F) / (0.6 * v) / cycle, yeuxCalmes: true }), avance: 2 * F / 0.6 },
      attente: clip(240, () => ({ mode: "observe" }), { boucle: true, avant: 30 }),
      posture: clip(180, (i) => ({ mode: "observe", signature: i > 18 && i < 138 }), { avant: 30 }),
      parole: clip(210, (i, t) => ({ mode: "talk", temps: t, parle: t < 6 })),
    };
    for (const manie of new Acteur(atelier, q, rng(1)).manies) r.corps[q.corps][manie.nom] = clip(Math.ceil(manie.duree * IPS) + 15, () => ({ mode: "observe" }), { avant: 30, manie });
  }
  return r;
});
mkdirSync(new URL("blender/v2/cache/personnages/", racine), { recursive: true });
writeFileSync(new URL("blender/v2/cache/personnages/animations.json", racine), JSON.stringify(clips));
console.log(Object.entries(clips.corps).map(([n, c]) => `${n} : ${Object.entries(c).map(([k, x]) => `${k} ${x.images}`).join(", ")}`).join("\n"));
await navigateur.close();
