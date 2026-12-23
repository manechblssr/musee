/**
 * Photographie les dix-neuf personnages sur le présentoir du billet d'entrée : un visage et une silhouette entière par personne,
 * dans assets/img/visiteurs. À relancer quand un personnage change.
 *
 *   npm i --ignore-scripts playwright-core        (pilote le Chrome déjà installé, ne télécharge rien)
 *   python -m http.server 5173                    (à la racine du dépôt)
 *   node blender/v2/outils/portraits.mjs [http://127.0.0.1:5173] [personne …]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const req = createRequire(pathToFileURL(process.env.OUTILS_NODE ? `${process.env.OUTILS_NODE}/x.js` : import.meta.url));
const { chromium } = req("playwright-core");
const racine = new URL("../../../", import.meta.url);
const args = process.argv.slice(2);
const base = args[0]?.startsWith("http") ? args.shift() : "http://127.0.0.1:5173";
const sortie = process.env.SORTIE ? pathToFileURL(`${process.env.SORTIE}/`) : new URL("assets/img/visiteurs/", racine);
mkdirSync(sortie, { recursive: true });

// une page vide du même site, avec sa table des modules
const importmap = readFileSync(new URL("index.html", racine), "utf8").match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
const navigateur = await chromium.launch({ channel: process.env.CANAL || "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await navigateur.newPage({ viewport: { width: 900, height: 900 } });
page.on("pageerror", (e) => { console.error(e.message); process.exitCode = 1; });
await page.route("**/portraits", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><base href="/">${importmap}<body></body>` }));
await page.goto(`${base}/portraits`);

const images = await page.evaluate(async (choix) => {
  const { creerPresentoir, PIED } = await import("/assets/js/ui/presentoir.js");
  const { chargerPersonnages, creerTroupe } = await import("/assets/js/world/personnages.js");
  const { Acteur } = await import("/assets/js/world/jeu.js");
  const { rng } = await import("/assets/js/core/textures.js");
  const THREE = await import("three");
  const atelier = await chargerPersonnages();
  const VISAGE = { l: 144, h: 144, sur: 5 }, CORPS = { l: 240, h: 408, sur: 3 };
  const toile = document.createElement("canvas");
  const p = creerPresentoir(toile, { largeur: 720, hauteur: 720, dpr: 1, garder: true });

  /** Réduit de moitié en moitié : contours nets, sans escaliers. */
  function reduire(l, h) {
    let src = toile, w = toile.width, k = toile.height;
    while (w > l * 2) {
      const c = new OffscreenCanvas(w >> 1, k >> 1);
      c.getContext("2d").drawImage(src, 0, 0, w >> 1, k >> 1);
      [src, w, k] = [c, w >> 1, k >> 1];
    }
    const c = document.createElement("canvas");
    c.width = l; c.height = h;
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(src, 0, 0, l, h);
    return c.toDataURL("image/webp", 0.86);
  }

  const resultat = [];
  for (const q of atelier.personnes) {
    if (choix.length && !choix.includes(q.id)) continue;
    const troupe = creerTroupe(atelier, p.plateau, { places: 1, sondes: false });
    const acteur = new Acteur(atelier, q, rng(q.indice + 11));
    await Promise.all([atelier.kit(q.corps).promesse, atelier.kit(q.id).promesse]);
    const poser = (lacet, visage) => {
      p.plateau.rotation.y = lacet;
      acteur.jouer(0, 0.9, { mode: "observe", temps: 0 });
      // une seconde et demie pour que la tête se tourne, puis on attend la fin d'un éventuel battement de paupières
      for (let i = 0; i < 90 || (acteur.cil.t < 1 && i < 130); i++) acteur.jouer(1 / 60, 0.9 + i / 60, { mode: "observe", lacet: -lacet * (visage ? 0.75 : 1), tangage: 0 });
      troupe.commencer();
      troupe.poser(q, new THREE.Matrix4(), acteur.os, true);
      troupe.finir();
    };
    poser(-0.42, false);
    p.taille(CORPS.l * CORPS.sur, CORPS.h * CORPS.sur);
    p.cadrer(PIED);
    p.dessiner();
    const pied = reduire(CORPS.l, CORPS.h);

    poser(-0.42, true);
    p.plateau.updateMatrixWorld(true);
    const o = q.articulations.oeilG;
    const milieu = acteur.point("tete", 0, o[1], o[2] * 0.3, new THREE.Vector3()).applyMatrix4(p.plateau.matrixWorld);
    p.taille(VISAGE.l * VISAGE.sur, VISAGE.h * VISAGE.sur);
    p.socle.visible = false;
    // le cadre s'élargit pour un chapeau ou un chignon, les yeux restent près du milieu
    const dessus = q.haut - o[1];
    const champ = Math.min(0.84, Math.max(0.62, dessus * 1.85));
    const place = Math.max(-0.08, Math.min(0.03, 0.47 - dessus / champ));
    p.cadrer({ champ, vise: milieu.y - place * champ, x: milieu.x, plongee: 0.03 });
    p.dessiner();
    p.socle.visible = true;
    resultat.push([q.id, reduire(VISAGE.l, VISAGE.h), pied]);
    troupe.dispose();
  }
  return resultat;
}, args);

let total = 0;
for (const [id, visage, pied] of images) {
  for (const [nom, url] of [[id, visage], [`${id}-pied`, pied]]) {
    const octets = Buffer.from(url.split(",")[1], "base64");
    writeFileSync(new URL(`${nom}.webp`, sortie), octets);
    total += octets.length;
  }
}
console.log(`${images.length} personnages photographiés, ${Math.round(total / 1024)} Ko`);
await navigateur.close();
