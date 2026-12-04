/**
 * Versionne les scripts et feuilles de style avant une mise en ligne (node tools/version.mjs).
 * GitHub Pages laisse les navigateurs garder chaque fichier 10 minutes : sans version, un visiteur
 * peut voir l'ancienne interface juste après une mise à jour. Ce script :
 * - calcule l'empreinte (contenu) de chaque module de assets/js et de chaque CSS ;
 * - écrit la table d'imports d'index.html : chaque module pointe vers « fichier.js?v=empreinte »,
 *   donc seuls les fichiers modifiés sont retéléchargés ;
 * - versionne le script d'entrée et les feuilles de style ;
 * - recalcule l'empreinte SHA-256 de la table d'imports dans la CSP (index.html et _headers).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const at = (...p) => join(root, ...p);
const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 10);
const posix = (p) => p.split(sep).join("/");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".js")) out.push(p);
  }
  return out;
}

const modules = [
  ...walk(at("assets", "js")),
  ...(existsSync(at("src")) ? walk(at("src")) : []),
].sort();
const imports = {
  three: "./assets/vendor/three/three.module.js",
  "three/addons/": "./assets/vendor/three/addons/",
};
for (const f of modules) {
  const rel = posix(relative(root, f));
  if (rel === "assets/js/main.js") continue; // chargé par la balise <script>, versionnée plus bas
  imports[`./${rel}`] = `./${rel}?v=${hash(f)}`;
}

const indent = (s, n) => s.split("\n").map((l, i) => (i ? " ".repeat(n) + l : l)).join("\n");
const mapText = `\n    ${indent(JSON.stringify({ imports }, null, 2), 4)}\n  `;

let html = readFileSync(at("index.html"), "utf8");
html = html.replace(/(<script type="importmap">)[\s\S]*?(<\/script>)/, `$1${mapText}$2`);
html = html.replace(/(<script type="module" src="assets\/js\/main\.js)(\?v=[0-9a-f]+)?(")/, `$1?v=${hash(at("assets", "js", "main.js"))}$3`);
html = html.replace(/(<link rel="stylesheet" href="assets\/css\/)([a-z-]+\.css)(\?v=[0-9a-f]+)?(")/g, (_, a, file, __, d) => `${a}${file}?v=${hash(at("assets", "css", file))}${d}`);

const csp = `sha256-${createHash("sha256").update(mapText, "utf8").digest("base64")}`;
html = html.replace(/sha256-[A-Za-z0-9+/=]+/, csp);
writeFileSync(at("index.html"), html);

const headers = readFileSync(at("_headers"), "utf8").replace(/sha256-[A-Za-z0-9+/=]+/, csp);
writeFileSync(at("_headers"), headers);

console.log(`${Object.keys(imports).length - 2} modules versionnés, CSP ${csp}`);
