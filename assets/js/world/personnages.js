/**
 * Personnages du musée : dix-huit visiteurs (six silhouettes, trois personnes par silhouette) et Manech.
 *
 * Un personnage = un corps + une tête, modelés et cuits par blender/v2/personnages. Tous partagent le même squelette ; la carte
 * graphique plie la peau, et chaque corps ou tête n'est envoyé qu'une fois, quel que soit le nombre de visiteurs qui le portent :
 * les os de tout le monde tiennent dans une seule texture, une ligne par visiteur.
 *
 * Deux finesses : « foule » (un seul petit fichier, couleurs aux sommets) pour la file d'attente, les silhouettes lointaines et
 * l'attente du reste ; « près » (textures cuites, relief) chargée à la demande, quand quelqu'un approche.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../../vendor/meshoptimizer/meshopt_decoder_reference.js";
import { eclairer, lumiere, simple } from "./matieres.js";
import { TRAME_CORPS, TRAME_LUMIERE, TRAME_TETE, trames } from "./trames.js";
import { LITE } from "../core/device.js";
import { insister } from "../core/reseau.js";

const DOSSIER = "assets/models/personnages/";
MeshoptDecoder.supported = true;
MeshoptDecoder.ready ??= Promise.resolve();
const lecteur = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/* ------------------------------------------------------------------------ */
/* Squelette                                                                 */
/* ------------------------------------------------------------------------ */

const BOUT = { brasG: "avantG", avantG: "mainG", brasD: "avantD", avantD: "mainD" };
const RACINE = { mainG: "avantG", mainD: "avantD" };
const V = (p) => new THREE.Vector3(...p);

/** Une pose tient dans un tableau : trois angles (radians) par os, puis « hanche » (3 mètres) et les deux appuis (5 chacun). */
export function mesures(os) {
  const n = os.length * 3;
  return { hanche: n, appuiG: n + 3, appuiD: n + 8, total: n + 13 };
}

/** Axes d'un segment, en colonnes : y remonte vers `haut`, z regarde vers `vers`. */
function axes(haut, bas, vers) {
  const y = haut.clone().sub(bas).normalize();
  const x = new THREE.Vector3().crossVectors(y, vers).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return [x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z];
}

const S = new Float64Array(9); // axes du segment posé, en lignes

/** Écrit à l'os `i` la rotation qui amène le segment au repos (axes `R`, articulation `p`) de h vers b, genou tourné vers v. */
function segment(dest, i, R, p, hx, hy, hz, bx, by, bz, vx, vy, vz) {
  let l = 1 / Math.hypot(hx - bx, hy - by, hz - bz);
  const yx = (hx - bx) * l, yy = (hy - by) * l, yz = (hz - bz) * l;
  let xx = yy * vz - yz * vy, xy = yz * vx - yx * vz, xz = yx * vy - yy * vx;
  l = 1 / Math.hypot(xx, xy, xz);
  xx *= l; xy *= l; xz *= l;
  S[0] = xx; S[1] = yx; S[2] = xy * yz - xz * yy;
  S[3] = xy; S[4] = yy; S[5] = xz * yx - xx * yz;
  S[6] = xz; S[7] = yz; S[8] = xx * yy - xy * yx;
  for (let n = 0, o = i * 12; n < 9; n += 3, o += 4) {
    const a = S[n] * R[0] + S[n + 1] * R[3] + S[n + 2] * R[6];
    const b = S[n] * R[1] + S[n + 1] * R[4] + S[n + 2] * R[7];
    const c = S[n] * R[2] + S[n + 1] * R[5] + S[n + 2] * R[8];
    dest[o] = a; dest[o + 1] = b; dest[o + 2] = c;
    dest[o + 3] = (n === 0 ? hx : n === 3 ? hy : hz) - (a * p.x + b * p.y + c * p.z);
  }
}

/** Cuisse, jambe et pied : le pied se pose là où la pose le demande, le genou suit. Même calcul que blender/v2/personnages/pose.py. */
function poserJambe(j, pose, dest) {
  const k = j.appui, { h, p, a, b } = j;
  const lacet = pose[k + 3], tangage = pose[k + 4];
  const hx = dest[0] * h.x + dest[1] * h.y + dest[2] * h.z + dest[3];
  const hy = dest[4] * h.x + dest[5] * h.y + dest[6] * h.z + dest[7];
  const hz = dest[8] * h.x + dest[9] * h.y + dest[10] * h.z + dest[11];
  const cl = Math.cos(lacet), sl = Math.sin(lacet), ct = Math.cos(tangage), st = Math.sin(tangage);
  // talon levé : le pied pivote sur l'avant de la semelle ; pointe levée : sur le talon
  const qy = -p.y, qz = tangage > 0 ? 0.09 : -0.05;
  let ax = p.x + pose[k], ay = p.y + pose[k + 2] + qy - (ct * qy - st * qz), az = p.z + pose[k + 1] + qz - (st * qy + ct * qz);
  let ux = ax - hx, uy = ay - hy, uz = az - hz;
  let D = Math.hypot(ux, uy, uz);
  ux /= D; uy /= D; uz /= D;
  D = Math.min(D, (a + b) * 0.9995);
  ax = hx + ux * D; ay = hy + uy * D; az = hz + uz * D;
  const c = (a * a + D * D - b * b) / (2 * a * D), s = Math.sqrt(Math.max(0, 1 - c * c));
  const f = sl * ux + cl * uz;
  let vx = sl - f * ux, vy = -f * uy, vz = cl - f * uz;
  const l = 1 / Math.hypot(vx, vy, vz);
  vx *= l; vy *= l; vz *= l;
  const gx = hx + a * (ux * c + vx * s), gy = hy + a * (uy * c + vy * s), gz = hz + a * (uz * c + vz * s);
  segment(dest, j.cuisse, j.Rc, h, hx, hy, hz, gx, gy, gz, vx, vy, vz);
  segment(dest, j.jambe, j.Rj, j.g, gx, gy, gz, ax, ay, az, vx, vy, vz);
  const o = j.pied * 12;
  dest[o] = cl; dest[o + 1] = sl * st; dest[o + 2] = sl * ct;
  dest[o + 4] = 0; dest[o + 5] = ct; dest[o + 6] = -st;
  dest[o + 8] = -sl; dest[o + 9] = cl * st; dest[o + 10] = cl * ct;
  dest[o + 3] = ax - (cl * p.x + sl * st * p.y + sl * ct * p.z);
  dest[o + 7] = ay - (ct * p.y - st * p.z);
  dest[o + 11] = az - (-sl * p.x + cl * st * p.y + cl * ct * p.z);
}

const Q = new Float64Array(9);

const [BRAS, AVANT, MAIN, JEAN, DANS] = Array.from({ length: 5 }, () => new THREE.Matrix4());
const [EPAULE, COUDE, POIGNET, PLI, BUT, AXE, COTE] = Array.from({ length: 7 }, () => new THREE.Vector3());
const [TOUR, TOUR2] = [new THREE.Quaternion(), new THREE.Quaternion()];
const lire = (d, i, M) => { const o = i * 12; return M.set(d[o], d[o + 1], d[o + 2], d[o + 3], d[o + 4], d[o + 5], d[o + 6], d[o + 7], d[o + 8], d[o + 9], d[o + 10], d[o + 11], 0, 0, 0, 1); };
const ecrire = (d, i, M) => { for (let n = 0; n < 3; n++) for (let m = 0; m < 4; m++) d[i * 12 + n * 4 + m] = M.elements[n + m * 4]; };
/** Tourne un os posé de `r`, et mène son articulation de `de` à `vers`. */
function porter(M, r, de, vers) {
  const { x, y, z } = de;
  M.premultiply(JEAN.makeTranslation(-x, -y, -z)).premultiply(JEAN.makeRotationFromQuaternion(r)).premultiply(JEAN.makeTranslation(vers.x, vers.y, vers.z));
}

/** Os d'une personne : positions au repos, axes propres des bras (y remonte le long de l'os, x plie), jambes. */
class Ossature {
  constructor(noms, parents, positions) {
    this.noms = noms;
    this.parents = parents;
    this.positions = positions;
    const m = (this.m = mesures(noms));
    this.jambes = ["G", "D"].map((c) => {
      const h = V(positions[`cuisse${c}`]), g = V(positions[`jambe${c}`]), p = V(positions[`pied${c}`]), z = V([0, 0, 1]);
      return {
        cuisse: noms.indexOf(`cuisse${c}`), jambe: noms.indexOf(`jambe${c}`), pied: noms.indexOf(`pied${c}`), appui: m[`appui${c}`],
        h, g, p, a: h.distanceTo(g), b: g.distanceTo(p), Rc: axes(h, g, z), Rj: axes(g, p, z),
      };
    });
    this.longueur = positions.cuisseG[1] - positions.piedG[1]; // de la jambe : les foulées s'y mesurent
    const jambe = new Set(this.jambes.flatMap((j) => [j.cuisse, j.jambe, j.pied]));
    const libres = noms.map((_, i) => i).filter((i) => !jambe.has(i));
    this.suite = libres.filter((i) => !jambe.has(parents[i]));
    this.portes = libres.filter((i) => jambe.has(parents[i])); // par une jambe : la poche du jean
    this.p = new Float32Array(noms.length * 3);
    this.base = noms.map((n, i) => {
      this.p.set(positions[n] ?? positions.tete, i * 3);
      const autre = BOUT[n] ?? RACINE[n];
      if (!autre) return null;
      const y = V(positions[n]).sub(V(positions[autre])).multiplyScalar(BOUT[n] ? 1 : -1).normalize();
      const x = V([1, 0, 0]).addScaledVector(y, -y.x).normalize();
      const z = new THREE.Vector3().crossVectors(x, y);
      return [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z];
    });
  }

  /** Pose → lignes 3×4 des matrices de peau, écrites dans `dest`. Les pieds restent où la pose les veut, quoi que fasse le bassin. */
  calculer(pose, dest) {
    this.tourner(this.suite, pose, dest);
    for (const j of this.jambes) poserJambe(j, pose, dest);
    if (this.ancre) this.tenir(pose, dest);
    this.tourner(this.portes, pose, dest);
  }

  /**
   * Une main dans la poche y reste : elle suit la jambe, et le coude absorbe ce que fait le buste.
   * `dedans` : posture où la main est dans la poche ; `dehors` : posture où l'étoffe est replaquée sur la cuisse.
   */
  ancrer(dedans, dehors) {
    if (this.ancre) return;
    const [os, bras, avant, main, bassin] = ["poche", "brasG", "avantG", "mainG", "bassin"].map((n) => this.noms.indexOf(n));
    const d = new Float32Array(this.noms.length * 12), p = this.positions, [b, a, m] = [V(p.brasG), V(p.avantG), V(p.mainG)];
    this.calculer(dedans, d);
    this.ancre = { os: os * 3, bras, avant, main, bassin, plaquee: dehors.slice(os * 3, os * 3 + 3), b, a, m, haut: b.distanceTo(a), bas: a.distanceTo(m) };
    this.ancre.prise = this.jean(d).clone().invert().multiply(lire(d, main, MAIN));
  }

  /** L'étoffe autour de la poche : un peu du bassin, surtout de la cuisse (poids donnés par blender/v2/personnages/parent.py). */
  jean(d) {
    const e = lire(d, this.ancre.bassin, DANS).elements, f = lire(d, this.jambes[0].cuisse, JEAN).elements;
    for (let i = 0; i < 16; i++) f[i] = f[i] * 0.7 + e[i] * 0.3;
    return JEAN;
  }

  tenir(pose, dest) {
    const { os, bras, avant, main, plaquee, prise, b, a, m, haut, bas } = this.ancre;
    // la main sort d'abord, l'étoffe se referme ensuite
    const sortie = Math.min(1, Math.max(0, pose[os] / plaquee[0]));
    const part = 1 - THREE.MathUtils.smoothstep(sortie, 0.15, 0.7), ferme = THREE.MathUtils.smoothstep(sortie, 0.35, 1);
    for (let i = 0; i < 3; i++) pose[os + i] = plaquee[i] * ferme;
    if (!part) return;
    lire(dest, bras, BRAS); lire(dest, avant, AVANT); lire(dest, main, MAIN);
    EPAULE.copy(b).applyMatrix4(BRAS); COUDE.copy(a).applyMatrix4(AVANT); POIGNET.copy(m).applyMatrix4(MAIN);
    DANS.multiplyMatrices(this.jean(dest), prise);
    BUT.copy(m).applyMatrix4(DANS).lerp(POIGNET, 1 - part);
    // le coude garde son côté ; le bras et l'avant-bras tournent du strict nécessaire
    AXE.subVectors(BUT, EPAULE);
    const D = Math.min(AXE.length(), (haut + bas) * 0.999), c = (haut * haut + D * D - bas * bas) / (2 * haut * D);
    AXE.normalize();
    COTE.subVectors(COUDE, EPAULE).addScaledVector(AXE, -COTE.dot(AXE)).normalize();
    PLI.copy(EPAULE).addScaledVector(AXE, haut * c).addScaledVector(COTE, haut * Math.sqrt(Math.max(0, 1 - c * c)));
    BUT.copy(EPAULE).addScaledVector(AXE, D);
    TOUR.setFromRotationMatrix(MAIN).slerp(TOUR2.setFromRotationMatrix(DANS), part);
    MAIN.makeRotationFromQuaternion(TOUR).setPosition(COTE.copy(m).applyQuaternion(TOUR).negate().add(BUT));
    porter(AVANT, TOUR.setFromUnitVectors(AXE.subVectors(POIGNET, COUDE).normalize(), COTE.subVectors(BUT, PLI).normalize()), COUDE, PLI);
    porter(BRAS, TOUR.setFromUnitVectors(AXE.subVectors(COUDE, EPAULE).normalize(), COTE.subVectors(PLI, EPAULE).normalize()), EPAULE, EPAULE);
    ecrire(dest, bras, BRAS); ecrire(dest, avant, AVANT); ecrire(dest, main, MAIN);
  }

  tourner(suite, pose, dest) {
    for (const i of suite) {
      const o = i * 12, k = i * 3, q = this.parents[i] * 12;
      const px = this.p[k], py = this.p[k + 1], pz = this.p[k + 2];
      const ax = pose[k], ay = pose[k + 1], az = pose[k + 2];
      if (q >= 0 && ax === 0 && ay === 0 && az === 0) {
        for (let n = 0; n < 12; n++) dest[o + n] = dest[q + n];
        continue;
      }
      const a = Math.cos(ax), b = Math.sin(ax), c = Math.cos(ay), d = Math.sin(ay), e = Math.cos(az), f = Math.sin(az);
      Q[0] = c * e; Q[1] = -c * f; Q[2] = d;
      Q[3] = a * f + b * e * d; Q[4] = a * e - b * f * d; Q[5] = -b * c;
      Q[6] = b * f - a * e * d; Q[7] = b * e + a * f * d; Q[8] = a * c;
      const B = this.base[i];
      if (B) {
        // B · R · Bᵀ : la rotation se dit dans les axes du bras
        for (let n = 0; n < 9; n += 3) for (let m = 0; m < 3; m++) S[n + m] = B[n] * Q[m] + B[n + 1] * Q[m + 3] + B[n + 2] * Q[m + 6];
        for (let n = 0; n < 9; n += 3) for (let m = 0; m < 3; m++) Q[n + m] = S[n] * B[m * 3] + S[n + 1] * B[m * 3 + 1] + S[n + 2] * B[m * 3 + 2];
      }
      const tx = px - (Q[0] * px + Q[1] * py + Q[2] * pz), ty = py - (Q[3] * px + Q[4] * py + Q[5] * pz), tz = pz - (Q[6] * px + Q[7] * py + Q[8] * pz);
      if (q < 0) {
        const h = this.m.hanche;
        dest[o] = Q[0]; dest[o + 1] = Q[1]; dest[o + 2] = Q[2]; dest[o + 3] = tx + pose[h];
        dest[o + 4] = Q[3]; dest[o + 5] = Q[4]; dest[o + 6] = Q[5]; dest[o + 7] = ty + pose[h + 1];
        dest[o + 8] = Q[6]; dest[o + 9] = Q[7]; dest[o + 10] = Q[8]; dest[o + 11] = tz + pose[h + 2];
        continue;
      }
      for (let n = 0; n < 12; n += 4) {
        const u = dest[q + n], v = dest[q + n + 1], w = dest[q + n + 2];
        dest[o + n] = u * Q[0] + v * Q[3] + w * Q[6];
        dest[o + n + 1] = u * Q[1] + v * Q[4] + w * Q[7];
        dest[o + n + 2] = u * Q[2] + v * Q[5] + w * Q[8];
        dest[o + n + 3] = u * tx + v * ty + w * tz + dest[q + n + 3];
      }
    }
  }
}

/* ------------------------------------------------------------------------ */
/* Matières                                                                  */
/* ------------------------------------------------------------------------ */

const SOMMET_TETE = /* glsl */ `
attribute vec4 _os;
attribute vec4 _poids;
attribute float aRang;
uniform highp sampler2D uOs;
#ifdef SOUFFLE
  uniform float uSouffle;
#endif
#ifdef TEINTE_LIBRE
  attribute vec4 _teinte;
  varying vec4 vTeinte;
#endif
#ifdef PRES
  attribute vec4 _fait;
  attribute vec3 aPeau;
  varying vec3 vPeau;
  varying vec4 vFait;
  #ifdef TISSEE
    varying vec3 vRepos;
    varying vec3 vReposN;
  #endif
#endif
vec4 ligneOs( int k ) {
  int r = int( aRang + 0.5 );
  ivec4 c = ivec4( _os + 0.5 ) * 3 + k;
  return texelFetch( uOs, ivec2( c.x, r ), 0 ) * _poids.x + texelFetch( uOs, ivec2( c.y, r ), 0 ) * _poids.y
    + texelFetch( uOs, ivec2( c.z, r ), 0 ) * _poids.z + texelFetch( uOs, ivec2( c.w, r ), 0 ) * _poids.w;
}
`;
const SOMMET_NORMALE = /* glsl */ `
#include <beginnormal_vertex>
#ifdef TISSEE
  vRepos = position;
  vReposN = normal;
#endif
vec4 os0 = ligneOs( 0 ), os1 = ligneOs( 1 ), os2 = ligneOs( 2 );
objectNormal = vec3( dot( os0.xyz, objectNormal ), dot( os1.xyz, objectNormal ), dot( os2.xyz, objectNormal ) );
`;
const SOMMET_POSITION = /* glsl */ `
#include <begin_vertex>
transformed = vec3( dot( os0, vec4( transformed, 1.0 ) ), dot( os1, vec4( transformed, 1.0 ) ), dot( os2, vec4( transformed, 1.0 ) ) );
#ifdef SOUFFLE
  float ph = aRang * 2.399;
  transformed.xz += vec2( sin( uSouffle * 0.83 + ph ), sin( uSouffle * 0.57 + ph * 1.7 ) ) * 0.007 * transformed.y * transformed.y;
#endif
#ifdef TEINTE_LIBRE
  vTeinte = _teinte;
#endif
#ifdef PRES
  vPeau = aPeau;
  vFait = _fait;
#endif
`;

/** Hors du musée, la foule lit elle-même sa couleur, sa rugosité et son métal (même codage que matieres.js). */
function lireTeinte(sh) {
  sh.vertexShader = `#define TEINTE_LIBRE\n${sh.vertexShader}`;
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec4 vTeinte;")
    .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= pow( vTeinte.rgb, vec3( 2.2 ) );\nfloat codeR = floor( vTeinte.a * 255.0 + 0.5 );\nfloat estMetal = step( 128.0, codeR );")
    .replace("#include <metalnessmap_fragment>", "float metalnessFactor = estMetal;")
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor = max( ( codeR - 128.0 * estMetal ) / 127.0, 0.06 );");
}

/** Hors du musée (aperçu du billet), les mêmes cartes de relief se lisent sans la lumière cuite. */
function lireRelief(sh) {
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\n  roughnessFactor *= texture2D( roughnessMap, vRoughnessMapUv ).b;\n#endif")
    .replace("#include <normal_fragment_maps>", THREE.ShaderChunk.normal_fragment_maps.replace("mapN.xy *= normalScale;", "mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );\n  mapN.xy *= normalScale;"));
}

/**
 * L'éclat des yeux : un rond franc du côté de la lumière, et un petit rappel en face, comme sur un œil dessiné. Aucun point blanc
 * n'est peint sur l'iris : on le pose ici, tel que la cornée le renvoie, penché vers le nord du musée pour tout le monde. Il ne suit donc
 * ni la tête ni le regard, il glisse sur l'œil quand on tourne autour, et il baisse avec le jour. `vFait.w` dit où il se pose, juste
 * sous la paupière de chacun.
 */
const REFLET = /* glsl */ `
#include <lights_fragment_end>
float grainOeil = length( fwidth( geometryNormal ) );
if ( vFait.w > 0.03 ) {
  vec3 vue = inverseTransformDirection( geometryViewDir, viewMatrix );
  vec2 face = normalize( vue.xz + 1e-4 );
  // de côté, jamais au milieu de la pupille : un éclat centré fait un regard vide
  vec2 travers = vec2( - face.y, face.x );
  float nord = dot( travers, vec2( 0.32, 0.95 ) );
  vec2 cap = normalize( face + travers * 0.30 * nord / sqrt( nord * nord + 0.05 ) );
  float pente = vFait.w * 1.0472;
  vec3 centre = reflect( - vue, vec3( cap.x * cos( pente ), sin( pente ), cap.y * cos( pente ) ) );
  vec3 rayon = reflect( - vue, inverseTransformDirection( geometryNormal, viewMatrix ) );
  vec3 cote = normalize( vec3( - centre.z, 0.0, centre.x ) );
  float loin = dot( rayon, centre );
  vec2 q = vec2( dot( rayon, cote ), dot( rayon, cross( centre, cote ) ) ) / max( loin, 0.05 );
  float flou = grainOeil * 2.0;
  float eclat = smoothstep( 0.06 + flou, - 0.06 - flou, length( q / vec2( 1.0, 1.12 ) ) - 0.255 ) * step( 0.05, loin );
  // le rappel : plus petit, plus pâle, de l'autre côté de la pupille
  vec3 oppose = reflect( - vue, vec3( ( 2.0 * face - cap ).x, - 0.42, ( 2.0 * face - cap ).y ) * 0.92 );
  eclat = max( eclat, 0.34 * smoothstep( 0.05 + flou, - 0.05 - flou, distance( rayon, normalize( oppose ) ) - 0.12 ) );
  vec3 ciel = LUMIERE_OEIL;
  eclat *= 0.90;
  // les autres reflets de la salle, nets sur une surface aussi polie, mettaient des carreaux gris dans l'iris
  reflectedLight.indirectSpecular *= 0.22 * ( 1.0 - eclat );
  reflectedLight.directDiffuse *= 1.0 - eclat;
  reflectedLight.indirectDiffuse *= 1.0 - eclat;
  reflectedLight.directSpecular = ciel * eclat;
}
`;

/** Ajoute à une matière le pli des os et, de près, la couleur de peau de la personne. */
function habiller(mat, os, { pres, sondes, souffle = null, tissee = pres }) {
  if (simple) sondes = tissee = false;
  // si la carte graphique refuse la lumière cuite (matieres.js, simplifier), le personnage garde ses os et ses couleurs, sans le fil des étoffes
  mat.userData.sansCuisson = () => { habiller(mat, os, { pres, sondes: false, souffle, tissee: false }); mat.needsUpdate = true; };
  if (sondes) eclairer(mat, { mode: "sonde", vivant: true, ...(pres ? { nr: Boolean(mat.normalMap) } : { teinte: true, parSommet: true }) });
  const avant = sondes ? mat.onBeforeCompile : null;
  const cle = sondes ? mat.customProgramCacheKey() : "libre";
  mat.onBeforeCompile = (sh, r) => {
    if (avant) avant(sh, r);
    else if (pres) lireRelief(sh);
    else lireTeinte(sh);
    sh.uniforms.uOs = os;
    if (souffle) sh.uniforms.uSouffle = souffle;
    if (tissee) Object.assign(sh.uniforms, trames());
    sh.vertexShader = (pres ? "#define PRES\n" : "") + (tissee ? "#define TISSEE\n" : "") + (souffle ? "#define SOUFFLE\n" : "") + sh.vertexShader
      .replace("#include <common>", `#include <common>\n${SOMMET_TETE}`)
      .replace("#include <beginnormal_vertex>", SOMMET_NORMALE)
      .replace("#include <begin_vertex>", SOMMET_POSITION);
    if (pres) {
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vPeau;\nvarying vec4 vFait;${tissee ? TRAME_TETE : ""}`)
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix( vec3( 1.0 ), vPeau, vFait.x );")
        .replace("#include <normal_fragment_begin>", `metalnessFactor = step( 0.97, vFait.y );\n${mat.roughnessMap ? "" : "roughnessFactor = max( vFait.z, 0.08 );\n"}#include <normal_fragment_begin>`)
        .replace("#include <emissivemap_fragment>", `${tissee ? TRAME_CORPS : ""}#include <emissivemap_fragment>`)
        .replace("#include <lights_fragment_end>", (tissee ? REFLET.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>${TRAME_LUMIERE}`) : REFLET).replace("LUMIERE_OEIL", sondes ? "vSpot * 1.15 + 0.10" : "vec3( 0.95 )"));
    }
  };
  mat.customProgramCacheKey = () => `personnage|${cle}|${pres ? "pres" : "foule"}|${mat.roughnessMap ? "nr" : ""}|${tissee ? "tissee" : ""}|${souffle ? "souffle" : ""}`;
  return mat;
}

/** Positions entières du fichier → mètres ; les autres attributs restent compacts. */
function geometrie(mesh) {
  const g = mesh.geometry;
  mesh.updateWorldMatrix(true, false);
  const a = g.attributes.position;
  const v = new Float32Array(a.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) p.fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld).toArray(v, i * 3);
  g.setAttribute("position", new THREE.BufferAttribute(v, 3));
  return g;
}

async function image(url, srgb) {
  const blob = await insister(async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url} : ${r.status}`);
    return r.blob();
  });
  const t = new THREE.Texture();
  try {
    t.image = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  } catch {
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    await img.decode();
    URL.revokeObjectURL(img.src);
    t.image = img;
  }
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = LITE ? 2 : 4;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------------ */
/* Chargement                                                                */
/* ------------------------------------------------------------------------ */

/** Attributs réunis d'un corps et d'une tête « foule » ; la peau du corps prend la teinte de la personne. */
function reunir(corps, tete, peau) {
  const g = new THREE.BufferGeometry();
  const n = corps.attributes.position.count;
  const total = n + tete.attributes.position.count;
  for (const nom of ["position", "normal", "_os", "_poids", "_teinte"]) {
    const a = corps.attributes[nom], b = tete.attributes[nom];
    const k = a.itemSize;
    const v = new a.array.constructor(total * k);
    const lire = (s, i, c) => s.array[(s.isInterleavedBufferAttribute ? s.data.stride * i + s.offset : i * k) + c];
    for (let i = 0; i < total; i++) for (let c = 0; c < k; c++) v[i * k + c] = i < n ? lire(a, i, c) : lire(b, i - n, c);
    g.setAttribute(nom, new THREE.BufferAttribute(v, k, a.normalized));
  }
  const t = g.attributes._teinte.array;
  const chair = corps.attributes._fait;
  const vers = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
  const de = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  for (let i = 0; i < n; i++) {
    if (chair.getX(i) < 0.5) continue;
    [peau.r, peau.g, peau.b].forEach((c, k) => { t[i * 4 + k] = Math.round(vers(de(t[i * 4 + k] / 255) * c) * 255); });
  }
  const index = new Uint16Array(corps.index.count + tete.index.count);
  index.set(corps.index.array);
  for (let i = 0; i < tete.index.count; i++) index[corps.index.count + i] = tete.index.array[i] + n;
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

/** Même géométrie, autres instances : les attributs lourds restent partagés. */
function partager(g) {
  const c = new THREE.BufferGeometry();
  c.setIndex(g.index);
  for (const [n, a] of Object.entries(g.attributes)) c.setAttribute(n, a);
  c.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
  return c;
}

/** Charge les silhouettes de la foule et le registre ; les versions détaillées arrivent ensuite, à la demande. */
export async function chargerPersonnages() {
  // le registre est revérifié à chaque visite et date les autres fichiers : une forme gardée en cache ne reçoit pas la texture d'une autre version
  const registre = await insister(() => fetch(`${DOSSIER}personnages.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`personnages.json : ${r.status}`)))));
  const fichier = (nom) => `${DOSSIER}${nom}?v=${registre.version}`;
  if (!simple) trames(); // tissées pendant le chargement, pas à l'approche du premier visiteur
  const foule = await insister(() => lecteur().loadAsync(fichier("foule.glb")));
  const basses = new Map();
  foule.scene.updateMatrixWorld(true);
  foule.scene.traverse((o) => o.isMesh && basses.set(o.name, geometrie(o)));

  const personnes = registre.personnes.map((p, i) => {
    const peau = new THREE.Color(p.peau);
    const tete = basses.get(p.id);
    tete.computeBoundingBox();
    return { ...p, indice: i, teint: peau, ossature: new Ossature(registre.os, registre.parents, p.articulations), silhouette: registre.corps[p.corps], large: Math.min(0.3, tete.boundingBox.max.x), geo: reunir(basses.get(p.corps), tete, peau) };
  });

  /* Versions détaillées : deux téléchargements à la fois, les plus proches d'abord */
  const kits = new Map();
  const attente = [];
  let enCours = 0;
  const suivant = () => {
    while (enCours < 2 && attente.length) {
      attente.sort((a, b) => a.rang - b.rang);
      const k = attente.shift();
      enCours++;
      k.charger().then((r) => { Object.assign(k, r, { pret: true }); k.dire(true); }, (err) => { console.warn(`Personnage « ${k.nom} » : version détaillée indisponible`, err); k.dire(false); })
        .finally(() => { enCours--; suivant(); });
    }
  };
  function kit(nom, rang = 5) {
    let k = kits.get(nom);
    if (k) { k.rang = Math.min(k.rang, rang); return k; }
    k = { nom, rang, pret: false };
    k.promesse = new Promise((r) => { k.dire = r; });
    k.charger = async () => {
      const [g, couleur, relief] = await Promise.all([
        insister(() => lecteur().loadAsync(fichier(`${nom}.glb`))),
        image(fichier(`${nom}${LITE ? "_leger" : ""}.webp`), true),
        LITE ? null : image(fichier(`${nom}_relief.webp`), false),
      ]);
      let mesh = null;
      g.scene.traverse((o) => { if (o.isMesh) mesh = o; });
      return { geo: geometrie(mesh), couleur, relief };
    };
    kits.set(nom, k);
    attente.push(k);
    queueMicrotask(suivant);
    return k;
  }

  return { registre, personnes, kit, os: registre.os };
}

/* ------------------------------------------------------------------------ */
/* Vapeur d'un café                                                          */
/* ------------------------------------------------------------------------ */

const VAPEUR = {
  vertexShader: /* glsl */ `
attribute vec4 aOu; // le couvercle, puis de quoi décaler les volutes
varying vec3 vP;
void main() {
  vP = vec3( uv.x * 2.0 - 1.0, uv.y, aOu.w );
  vec4 p = modelViewMatrix * vec4( aOu.xyz + vec3( 0.0, position.y, 0.0 ), 1.0 );
  p.x += position.x;
  gl_Position = projectionMatrix * p;
}`,
  fragmentShader: /* glsl */ `
uniform float uTemps;
varying vec3 vP;
float volute( float x, float y, float f ) {
  float axe = y * ( 0.46 * sin( y * 6.4 - uTemps * 1.2 + f ) + 0.15 * sin( y * 13.0 - uTemps * 2.0 + f * 2.7 ) );
  float d = ( x - axe ) / mix( 0.08, 0.24, y );
  return exp( - d * d ) * smoothstep( 0.0, 0.12, y ) * pow( max( 1.0 - y, 0.0 ), 1.3 );
}
void main() {
  float a = volute( vP.x - 0.10, vP.y, vP.z ) + 0.7 * volute( vP.x + 0.16, vP.y * 1.3, vP.z + 2.4 );
  gl_FragColor = vec4( vec3( 0.90, 0.87, 0.83 ), min( a, 1.0 ) * 0.5 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};

/** Deux volutes au-dessus d'un gobelet : une surface par personne, toujours tournée vers l'appareil. */
function creerVapeur(parent, places) {
  const [LARGE, HAUT] = [0.14, 0.3];
  const plan = new THREE.PlaneGeometry(LARGE, HAUT).translate(0, HAUT / 2, 0);
  const g = new THREE.InstancedBufferGeometry().copy(plan);
  const ou = new THREE.InstancedBufferAttribute(new Float32Array(places * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("aOu", ou);
  const mat = new THREE.ShaderMaterial({ ...VAPEUR, uniforms: { uTemps: { value: 0 } }, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = "vapeur";
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  parent.add(mesh);
  let n = 0;
  return {
    commencer() { n = 0; },
    poser(p, graine) { ou.setXYZW(n++, p.x, p.y, p.z, graine); },
    finir() {
      g.instanceCount = n;
      mesh.visible = n > 0;
      if (!n) return;
      ou.needsUpdate = true;
      mat.uniforms.uTemps.value = (performance.now() / 1000) % 3600;
    },
    dispose() { parent.remove(mesh); g.dispose(); mat.dispose(); },
  };
}

/* ------------------------------------------------------------------------ */
/* Verres de lunettes                                                        */
/* ------------------------------------------------------------------------ */

const VERRES = {
  vertexShader: /* glsl */ `
attribute vec4 aCentre; // milieu du verre, puis sa carrure : 2 pour un rond, davantage pour un rectangle
attribute vec4 aLarge; // demi-largeur, puis 1 pour une demi-lune
attribute vec3 aHaut; // demi-hauteur
varying vec3 vMonde, vNormale, vCiel;
#ifdef SONDES
  uniform sampler2D uSondesJour, uSondesLampes;
  uniform vec4 uSondesCadre;
  uniform vec2 uSondesPas;
  uniform vec3 uJour, uLampes;
#endif
void main() {
  float t = mix( position.x * 6.2831853, 3.1415927 * ( 1.0 + position.x ), aLarge.w );
  vec2 q = vec2( cos( t ), sin( t ) );
  q = sign( q ) * pow( abs( q ) + 1e-5, vec2( 2.0 / aCentre.w ) ) * position.y;
  q.y -= 0.30 * ( 1.0 - position.y ) * aLarge.w;
  vec3 devant = normalize( cross( aLarge.xyz, aHaut ) );
  vec3 p = aCentre.xyz + aLarge.xyz * q.x + aHaut * q.y + devant * 0.0022 * ( 1.0 - position.y * position.y );
  vec4 m = modelMatrix * vec4( p, 1.0 );
  vMonde = m.xyz;
  // un verre bombé renvoie plus de salle qu'une vitre plate : la normale s'ouvre vers les bords
  vNormale = mat3( modelMatrix ) * ( devant + normalize( aLarge.xyz ) * q.x * 0.22 + normalize( aHaut ) * q.y * 0.22 );
  #ifdef SONDES
    vec2 s = clamp( ( m.xz - uSondesCadre.xy ) * uSondesCadre.zw, uSondesPas * 0.5, 1.0 - uSondesPas * 0.5 );
    s.x = ( 2.0 + s.x ) / 6.0;
    vec3 j = texture2D( uSondesJour, s ).rgb, l = texture2D( uSondesLampes, s ).rgb;
    vCiel = j * j * uJour + l * l * uLampes;
  #else
    vCiel = vec3( 0.75 );
  #endif
  gl_Position = projectionMatrix * viewMatrix * m;
}`,
  fragmentShader: /* glsl */ `
varying vec3 vMonde, vNormale, vCiel;
void main() {
  vec3 vue = normalize( cameraPosition - vMonde );
  vec3 n = normalize( vNormale );
  n *= sign( dot( n, vue ) + 1e-4 );
  float biais = 1.0 - clamp( dot( n, vue ), 0.0, 1.0 );
  // la salle, sombre à hauteur d'homme, et la verrière au-dessus
  float haut = smoothstep( 0.10, 0.75, reflect( - vue, n ).y );
  float part = 0.045 + 0.10 * haut + 0.60 * pow( biais, 4.0 );
  gl_FragColor = vec4( vCiel * mix( 0.35, 1.15, haut ) + 0.02, part );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};

/** Tous les verres du groupe en un seul dessin ; seules les personnes vues de près en portent. */
function creerVerres(parent, places, sondes) {
  const TOUR = 32, v = [], index = [];
  for (const k of [0.62, 1]) for (let i = 0; i <= TOUR; i++) v.push(i / TOUR, k, 0);
  v.push(0, 0, 0);
  for (let i = 0; i < TOUR; i++) {
    const a = i + TOUR + 1;
    index.push(i, a, a + 1, i, a + 1, i + 1, 2 * TOUR + 2, i, i + 1);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(index);
  const champ = (nom, k) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(places * 2 * k), k).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(nom, a);
    return a;
  };
  const centre = champ("aCentre", 4), large = champ("aLarge", 4), haut = champ("aHaut", 3);
  const mat = new THREE.ShaderMaterial({ ...VERRES, defines: sondes ? { SONDES: "" } : {}, uniforms: sondes ? { ...lumiere } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = "verres";
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  parent.add(mesh);
  const p = new THREE.Vector3(), m3 = new THREE.Matrix3();
  let n = 0;
  return {
    commencer() { n = 0; },
    /** `peau` : les os calculés de la personne ; `os` : où y commence celui de la tête. */
    poser(verres, peau, os, matrice) {
      m3.setFromMatrix4(matrice);
      const tourner = (v, i, w) => {
        const x = v[i], y = v[i + 1], z = v[i + 2];
        const ligne = (k) => peau[os + k] * x + peau[os + k + 1] * y + peau[os + k + 2] * z + w * peau[os + k + 3];
        return p.set(ligne(0), ligne(4), ligne(8));
      };
      for (const v of verres) {
        if (n >= places * 2) return;
        tourner(v, 0, 1).applyMatrix4(matrice);
        centre.setXYZW(n, p.x, p.y, p.z, v[9]);
        tourner(v, 3, 0).applyMatrix3(m3);
        large.setXYZW(n, p.x, p.y, p.z, v[10]);
        tourner(v, 6, 0).applyMatrix3(m3);
        haut.setXYZ(n++, p.x, p.y, p.z);
      }
    },
    finir() {
      g.instanceCount = n;
      mesh.visible = n > 0;
      if (n) centre.needsUpdate = large.needsUpdate = haut.needsUpdate = true;
    },
    dispose() { parent.remove(mesh); g.dispose(); mat.dispose(); },
  };
}

/* ------------------------------------------------------------------------ */
/* Troupe : un groupe de personnages dessinés ensemble                       */
/* ------------------------------------------------------------------------ */

/**
 * @param {object} atelier   résultat de chargerPersonnages()
 * @param {THREE.Object3D} parent
 * @param {{ places:number, sondes?:boolean, halo?:number, souffle?:boolean, renderer?:THREE.WebGLRenderer }} options  sondes : lumière
 *   cuite du musée ; halo : lueur propre, la nuit ; souffle : poses figées, bercées par la carte graphique (la file d'attente) ;
 *   renderer : celui du musée, pour lui confier les textures dès qu'elles servent
 */
export function creerTroupe(atelier, parent, { places, sondes = true, halo = 0, souffle = false, renderer = null }) {
  const large = atelier.os.length * 3;
  const donnees = new Float32Array(large * places * 4);
  const tex = new THREE.DataTexture(donnees, large, places, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  const os = { value: tex };
  const uSouffle = souffle ? { value: 0 } : null;
  const lots = new Map();
  const matieres = []; // versions détaillées, une par corps ou tête
  const reglages = { envMapIntensity: 0.55, ...(halo ? { emissive: new THREE.Color("#2B1B17"), emissiveIntensity: halo } : {}) };
  const matFoule = habiller(new THREE.MeshStandardMaterial({ ...reglages, vertexColors: false }), os, { pres: false, sondes, souffle: uSouffle });
  const tasse = atelier.os.indexOf("mainD") * 12, couvercle = new THREE.Vector3();
  const osTete = atelier.os.indexOf("tete") * 12;
  let vapeur = null, verres = null; // tant que personne ne tient de café ou ne porte de lunettes, rien n'est créé
  let rang = 0;
  const confiees = new Set(); // textures dont la carte graphique a sa copie
  let envois = 0;

  function lot(cle, geo, mat, peau) {
    let l = lots.get(cle);
    if (!l) {
      const g = partager(geo);
      const r = new THREE.InstancedBufferAttribute(new Float32Array(places), 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("aRang", r);
      let p = null;
      if (peau) {
        p = new THREE.InstancedBufferAttribute(new Float32Array(places * 3), 3).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute("aPeau", p);
      }
      const im = new THREE.InstancedMesh(g, mat, places);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.receiveShadow = true;
      im.count = 0;
      im.name = `personnage-${cle}`;
      parent.add(im);
      l = { im, r, p, n: 0 };
      lots.set(cle, l);
    }
    return l;
  }
  function poserDans(l, matrice, teint) {
    const i = l.n++;
    matrice.toArray(l.im.instanceMatrix.array, i * 16);
    l.r.array[i] = rang;
    if (l.p) teint.toArray(l.p.array, i * 3);
  }
  /**
   * Vrai quand un corps ou une tête peut se dessiner. Ses textures partent à la carte graphique une par image : celles de tout un
   * groupe, envoyées ensemble, arrêteraient l'animation. L'image décodée ne sert ensuite plus qu'à l'aperçu du billet.
   */
  function accueillir(k) {
    if (!k.pret) return false;
    for (const t of [k.couleur, k.relief]) {
      if (!t || !renderer || confiees.has(t)) continue;
      if (envois++) return false;
      renderer.initTexture(t);
      confiees.add(t);
      if (atelier.billetRendu) t.image.close?.();
    }
    return true;
  }
  function matiere(k) {
    k.mats ??= new Map();
    let m = k.mats.get(os);
    if (!m) {
      m = habiller(new THREE.MeshStandardMaterial({ ...reglages, map: k.couleur, normalMap: k.relief, roughnessMap: k.relief, roughness: 1, metalness: 0 }), os, { pres: true, sondes });
      k.mats.set(os, m);
      matieres.push([k, m]);
    }
    return m;
  }

  return {
    places,
    lots,
    commencer() {
      rang = envois = 0;
      vapeur?.commencer();
      verres?.commencer();
      for (const l of lots.values()) l.n = 0;
    },
    /** Ajoute un visiteur à l'image : `matrice` le place dans la salle, `peau` contient les os calculés. */
    poser(personne, matrice, peau, pres = false, priorite = 5) {
      if (rang >= places) return false;
      donnees.set(peau, rang * large * 4);
      let fin = false;
      if (pres) {
        const c = atelier.kit(personne.corps, priorite), t = atelier.kit(personne.id, priorite);
        if (accueillir(c) && accueillir(t)) {
          poserDans(lot(`${personne.corps}`, c.geo, matiere(c), true), matrice, personne.teint);
          poserDans(lot(`${personne.id}`, t.geo, matiere(t), true), matrice, personne.teint);
          fin = true;
          const v = personne.silhouette.vapeur;
          if (v) {
            const ligne = (k) => peau[tasse + k] * v[0] + peau[tasse + k + 1] * v[1] + peau[tasse + k + 2] * v[2] + peau[tasse + k + 3];
            vapeur ??= creerVapeur(parent, places);
            vapeur.poser(couvercle.set(ligne(0), ligne(4), ligne(8)).applyMatrix4(matrice), personne.indice * 1.7);
          }
          if (personne.verres) (verres ??= creerVerres(parent, places, sondes && !simple)).poser(personne.verres, peau, osTete, matrice);
        }
      }
      if (!fin) poserDans(lot(`foule-${personne.id}`, personne.geo, matFoule, false), matrice, null);
      rang++;
      return true;
    },
    finir() {
      for (const l of lots.values()) {
        l.im.count = l.n;
        l.im.visible = l.n > 0;
        if (!l.n) continue;
        l.im.instanceMatrix.needsUpdate = true;
        l.r.needsUpdate = true;
        if (l.p) l.p.needsUpdate = true;
      }
      if (rang) tex.needsUpdate = true;
      vapeur?.finir();
      verres?.finir();
    },
    get rang() { return rang; },
    /** Demande la version détaillée de quelqu'un avant d'en avoir besoin. */
    annoncer(personne, priorite) {
      atelier.kit(personne.corps, priorite);
      atelier.kit(personne.id, priorite);
    },
    /** Pareil, et confie ses textures à la carte graphique, une par appel. */
    preparer(personne) {
      envois = 0;
      return accueillir(atelier.kit(personne.corps, 20)) && accueillir(atelier.kit(personne.id, 20));
    },
    /**
     * Prépare les matières avec le reste du musée : compilées au premier visiteur rencontré, elles arrêteraient l'image.
     * Les formes données ici ne se dessinent jamais.
     */
    prechauffer() {
      const pixel = (espace) => {
        const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
        t.colorSpace = espace;
        t.needsUpdate = true;
        return t;
      };
      for (const mat of [matFoule, matiere({ couleur: pixel(THREE.SRGBColorSpace), relief: LITE ? null : pixel(THREE.NoColorSpace) })]) {
        const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(), mat, 1);
        im.receiveShadow = true;
        im.visible = false;
        im.name = "personnage-preparation";
        parent.add(im);
      }
      vapeur ??= creerVapeur(parent, places);
      vapeur.finir();
      (verres ??= creerVerres(parent, places, sondes && !simple)).finir();
    },
    vivre: uSouffle && ((t) => { uSouffle.value = t; }),
    dispose() {
      for (const l of lots.values()) { parent.remove(l.im); l.im.dispose(); }
      lots.clear();
      vapeur?.dispose();
      verres?.dispose();
      for (const [k, m] of matieres.splice(0)) { k.mats.delete(os); m.dispose(); }
      tex.dispose();
      matFoule.dispose();
    },
  };
}

/** Tampon des os d'une personne : douze nombres par os. */
export const tamponOs = (atelier) => new Float32Array(atelier.os.length * 12);
