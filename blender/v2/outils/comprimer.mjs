/**
 * Compresse un GLB quantifié avec EXT_meshopt_compression (meshoptimizer, MIT).
 * Réordonne les triangles pour le cache du GPU, puis encode chaque flux.
 *
 *   npm i --ignore-scripts meshoptimizer@1.3.0
 *   node blender/v2/outils/comprimer.mjs entree.glb sortie.glb
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const req = createRequire(pathToFileURL(process.env.OUTILS_NODE ? `${process.env.OUTILS_NODE}/x.js` : import.meta.url));
const { MeshoptEncoder } = await import(pathToFileURL(req.resolve("meshoptimizer")));
await MeshoptEncoder.ready;

const [, , entree, sortie] = process.argv;
const b = readFileSync(entree);
const jl = b.readUInt32LE(12);
const j = JSON.parse(b.subarray(20, 20 + jl).toString("utf8"));
const bin = b.subarray(28 + jl);
const vue = (k) => {
  const v = j.bufferViews[k];
  return new Uint8Array(bin.buffer, bin.byteOffset + v.byteOffset, v.byteLength).slice();
};

const morceaux = [];
let taille = 0;
let brut = 0;
const poser = (u8) => {
  const o = taille;
  const p = Buffer.alloc(Math.ceil(u8.length / 4) * 4);
  p.set(u8);
  morceaux.push(p);
  taille += p.length;
  return o;
};
const vues = [];
const ajouter = (enc, count, stride, mode, target) => {
  const byteLength = count * stride;
  const v = {
    buffer: 1, byteOffset: brut, byteLength, target,
    ...(mode === "ATTRIBUTES" ? { byteStride: stride } : {}),
    extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: poser(enc), byteLength: enc.length, byteStride: stride, mode, count } },
  };
  brut += Math.ceil(byteLength / 4) * 4;
  vues.push(v);
  return vues.length - 1;
};

for (const m of j.meshes) {
  for (const p of m.primitives) {
    const ia = j.accessors[p.indices];
    let idx = new Uint32Array(vue(ia.bufferView).buffer);
    const nv = j.accessors[p.attributes.POSITION].count;
    const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
    // reorderMesh a déjà réécrit les indices : il reste à déplacer les sommets
    for (const cle of Object.keys(p.attributes)) {
      const a = j.accessors[p.attributes[cle]];
      const v = j.bufferViews[a.bufferView];
      const src = vue(a.bufferView);
      const st = v.byteStride;
      const dst = new Uint8Array(unique * st);
      for (let i = 0; i < nv; i++) if (remap[i] !== 0xffffffff) dst.set(src.subarray(i * st, i * st + st), remap[i] * st);
      a.count = unique;
      a.bufferView = ajouter(MeshoptEncoder.encodeVertexBuffer(dst, unique, st), unique, st, "ATTRIBUTES", 34962);
    }
    const court = unique <= 65535;
    const t = court ? new Uint16Array(idx) : idx;
    ia.componentType = court ? 5123 : 5125;
    ia.bufferView = ajouter(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(t.buffer), t.length, court ? 2 : 4), t.length, court ? 2 : 4, "TRIANGLES", 34963);
  }
}
j.bufferViews = vues;
j.buffers = [{ byteLength: taille }, { byteLength: brut, extensions: { EXT_meshopt_compression: { fallback: true } } }];
for (const l of ["extensionsUsed", "extensionsRequired"]) j[l] = [...new Set([...(j[l] ?? []), "EXT_meshopt_compression"])];
let js = Buffer.from(JSON.stringify(j));
js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const tete = Buffer.alloc(20);
tete.writeUInt32LE(0x46546c67, 0);
tete.writeUInt32LE(2, 4);
tete.writeUInt32LE(28 + js.length + taille, 8);
tete.writeUInt32LE(js.length, 12);
tete.writeUInt32LE(0x4e4f534a, 16);
const tb = Buffer.alloc(8);
tb.writeUInt32LE(taille, 0);
tb.writeUInt32LE(0x004e4942, 4);
// sous Windows, un antivirus ou un serveur local retient parfois le fichier un instant
for (let essai = 1; ; essai++) {
  try {
    writeFileSync(sortie, Buffer.concat([tete, js, tb, ...morceaux]));
    break;
  } catch (e) {
    if (essai === 12) throw e;
    await new Promise((r) => setTimeout(r, 300));
  }
}
console.log(`${(b.length / 1e6).toFixed(1)} Mo → ${((28 + js.length + taille) / 1e6).toFixed(2)} Mo, ${j.meshes.length} maillages`);
