/**
 * Le fil des étoffes. Une texture de personnage compte un à deux millimètres par pixel : de quoi peindre une couture, pas de quoi
 * tisser un jean. Huit petits carreaux répétés s'en chargent (pores, sergé, toile, feutre, maille, velours côtelé, molleton, grain de
 * cuir), fabriqués ici au chargement : rien à télécharger.
 *
 * Chaque pièce porte dans le modèle un numéro de trame (blender/v2/personnages/etoffe.py, `TRAMES`, même ordre qu'ici). Le carreau
 * se projette sur les trois faces du vêtement dans sa pose de repos : il ne glisse donc pas quand le personnage bouge, et il ne dépend
 * pas du dépliage. De loin, il s'éteint de lui-même dans les réductions de la texture.
 */
import * as THREE from "three";
import { LITE } from "../core/device.js";

/** couche, largeur du carreau (m), relief (m), contraste, duvet au contour, rugosité ajoutée — dans l'ordre de `TRAMES`. */
const REGLAGES = [
  [0, 1, 0, 0, 0, 0],
  [0, 0.036, 0.00010, 0.1, 0, 0], //        peau
  [1, 0.036, 0.00046, 0.62, 0.16, 0], //    jean
  [2, 0.044, 0.00046, 0.32, 0.12, 0], //    toile
  [3, 0.072, 0.00060, 0.5, 0.55, 0.04], //  drap
  [4, 0.066, 0.00150, 0.4, 0.4, 0.03], //   maille
  [5, 0.060, 0.00130, 0.46, 0.6, 0], //     velours
  [6, 0.046, 0.00055, 0.38, 0.42, 0.03], // molleton
  [7, 0.062, 0.00038, 0.22, 0, 0], //       cuir
  [2, 0.022, 0.00016, 0.2, 0.06, 0], //     popeline
  [1, 0.025, 0.00026, 0.3, 0.18, 0], //     serge
  [3, 0.050, 0.00010, 0.14, 0, 0], //       papier
];

/* ------------------------------------------------------------------------ */
/* Fabrication des carreaux                                                  */
/* ------------------------------------------------------------------------ */

/** Hasard reproductible : les mêmes fils à chaque visite. */
const de = (graine) => () => {
  graine = (graine + 0x6d2b79f5) | 0;
  let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;

/** Bruit doux qui se raccorde d'un carreau à l'autre, de 0 à 1, sur une grille de `nx` × `ny`. */
function nappe(nx, ny, graine) {
  const h = de(graine), g = Float32Array.from({ length: nx * ny }, h);
  return (u, v) => {
    const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y);
    const a = lisse(0, 1, x - i), b = lisse(0, 1, y - j);
    const p = (k, l) => g[mod(j + l, ny) * nx + mod(i + k, nx)];
    return (p(0, 0) * (1 - a) + p(1, 0) * a) * (1 - b) + (p(0, 1) * (1 - a) + p(1, 1) * a) * b;
  };
}

/** Cellules irrégulières : distances au plus proche germe et au suivant. */
function cellules(n, graine, desordre = 0.85) {
  const h = de(graine), g = Float32Array.from({ length: n * n * 2 }, () => 0.5 + (h() - 0.5) * desordre);
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
    let a = 9, b = 9;
    for (let l = -1; l < 2; l++) for (let k = -1; k < 2; k++) {
      const q = (mod(j + l, n) * n + mod(i + k, n)) * 2;
      const d = Math.hypot(i + k + g[q] - x, j + l + g[q + 1] - y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return [a, b];
  };
}

/** Fibres courtes jetées en tous sens, qui se chevauchent : le feutre d'un drap de laine. */
function fibres(N, nombre, longueur, graine) {
  const h = de(graine), haut = new Float32Array(N * N).fill(0.3), ton = new Float32Array(N * N).fill(0.5);
  for (let f = 0; f < nombre; f++) {
    let x = h() * N, y = h() * N, a = h() * 6.2832;
    const courbe = (h() - 0.5) * 0.16, z = 0.35 + 0.65 * h(), t = h(), L = longueur * (0.6 + 0.8 * h());
    for (let s = 0; s < L; s++) {
      const fin = Math.sin((Math.PI * (s + 0.5)) / L), i = Math.floor(x), j = Math.floor(y);
      for (let l = 0; l < 2; l++) for (let k = 0; k < 2; k++) {
        const w = fin * (1 - Math.abs(x - i - k)) * (1 - Math.abs(y - j - l)), q = mod(j + l, N) * N + mod(i + k, N);
        haut[q] += (z - haut[q]) * w;
        ton[q] += (t - ton[q]) * w * 0.8;
      }
      x += Math.cos(a); y += Math.sin(a); a += courbe;
    }
  }
  return (u, v) => { const q = Math.floor(v * N) * N + Math.floor(u * N); return [haut[q], ton[q]]; };
}

/** Armure d'un tissage : `dessus(i, j)` dit si le fil de chaîne passe devant ; chaque fil a son épaisseur et sa teinte. */
function tissage(n, dessus, trame, graine) {
  const h = de(graine), ci = Float32Array.from({ length: n }, h), cj = Float32Array.from({ length: n }, h), cx = nappe(n * 2, 9, graine + 1);
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    const chaine = dessus(i, j);
    // le fil du dessus bombe en travers et plonge à ses deux bouts, là où il repasse dessous
    const [t, l] = chaine ? [a, b] : [b, a];
    const avant = chaine ? dessus(i, mod(j - 1, n)) : !dessus(mod(i - 1, n), j), apres = chaine ? dessus(i, mod(j + 1, n)) : !dessus(mod(i + 1, n), j);
    const rond = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), pli = (avant ? 1 : lisse(-0.1, 0.42, l)) * (apres ? 1 : lisse(1.1, 0.58, l));
    const haut = 0.18 + 0.82 * rond * (0.35 + 0.65 * pli);
    const nuance = ((chaine ? ci[i] : cj[j]) - 0.5) * 0.30 + (cx(u, v) - 0.5) * 0.14;
    return [haut, (chaine ? 0.42 : trame) + nuance + (haut - 0.7) * 0.34];
  };
}

function carreaux(N) {
  const pores = cellules(22, 3), marbre = nappe(7, 7, 4);
  const poil = nappe(96, 14, 21), touffe = nappe(26, 9, 22), rang = nappe(8, 1, 23);
  const peluche = fibres(N, N * 7, N / 11, 31), feutre = fibres(N, N * 9, N / 7, 32);
  const grain = cellules(17, 41), rides = nappe(9, 9, 42);
  const fil = nappe(120, 40, 51);
  return [
    (u, v) => { const [a] = pores(u, v); return [lisse(0.04, 0.34, a), 0.5 + (marbre(u, v) - 0.5) * 0.5 - 0.22 * lisse(0.24, 0.06, a)]; },
    tissage(16, (i, j) => mod(i + j, 4) !== 0, 0.86, 11),
    tissage(16, (i, j) => (i + j) % 2 === 0, 0.56, 12),
    (u, v) => feutre(u, v),
    (u, v) => {
      // jersey : chaque maille est un V, une jambe de part et d'autre du milieu de la colonne
      const x = u * 8, a = Math.abs((x - Math.floor(x)) * 2 - 1), y = v * 11 - a * 0.95, p = y - Math.floor(y);
      const jambe = Math.sqrt(Math.max(0, 1 - ((a - 0.5) / 0.5) ** 2)), brin = Math.sqrt(Math.max(0, 1 - (2 * p - 1) ** 2));
      const h = jambe ** 0.7 * (0.25 + 0.75 * brin);
      return [h, 0.30 + 0.34 * h + (fil(u, v) - 0.5) * 0.22];
    },
    (u, v) => {
      const x = u * 8, a = (x - Math.floor(x)) * 2 - 1, cote = Math.max(0, 1 - Math.abs(a) ** 2.6) ** 0.6;
      const t = touffe(u, v), p = poil(u, v);
      return [cote * (0.86 + 0.14 * t), 0.20 + 0.40 * cote + (t - 0.5) * 0.18 + (p - 0.5) * 0.16 + (rang(u, 0) - 0.5) * 0.06];
    },
    (u, v) => {
      const [h, t] = peluche(u, v), x = u * 20, a = Math.abs((x - Math.floor(x)) * 2 - 1);
      return [h * 0.75 + 0.25 * a, 0.5 + (t - 0.5) * 0.7 + (a - 0.5) * 0.12];
    },
    (u, v) => {
      const du = (rides(u, v) - 0.5) * 0.06, [a, b] = grain(mod(u + du, 1), mod(v - du, 1)), bord = lisse(0.02, 0.36, b - a);
      return [bord * (1 - 0.35 * a), 0.36 + 0.2 * bord + (marbre(v, u) - 0.5) * 0.22];
    },
  ].map((dessin) => {
    const haut = new Float32Array(N * N), ton = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) [haut[j * N + i], ton[j * N + i]] = dessin((i + 0.5) / N, (j + 0.5) / N);
    return [haut, ton];
  });
}

let pretes = null;

/** Texture en couches et réglages, à brancher sur une matière. Fabriquée une seule fois. */
export function trames() {
  if (pretes) return pretes;
  const N = LITE ? 128 : 256, C = carreaux(N), donnees = new Uint8Array(N * N * 4 * C.length);
  const forces = C.map(([haut, ton], c) => {
    const lire = (i, j) => haut[mod(j, N) * N + mod(i, N)];
    const g = new Float32Array(N * N * 2);
    let somme = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const q = (j * N + i) * 2;
      g[q] = ((lire(i + 1, j) - lire(i - 1, j)) * N) / 2;
      g[q + 1] = ((lire(i, j + 1) - lire(i, j - 1)) * N) / 2;
      somme += g[q] ** 2 + g[q + 1] ** 2;
    }
    const plein = 3.2 * Math.sqrt(somme / (2 * N * N)); // au-delà, une pente est écrêtée
    let moyen = 0;
    for (const t of ton) moyen += t / ton.length;
    for (let k = 0; k < N * N; k++) {
      const o = (c * N * N + k) * 4;
      donnees[o] = 127.5 + 127.5 * Math.max(-1, Math.min(1, g[k * 2] / plein)) + 0.5;
      donnees[o + 1] = 127.5 + 127.5 * Math.max(-1, Math.min(1, g[k * 2 + 1] / plein)) + 0.5;
      donnees[o + 2] = 255 * Math.max(0, Math.min(1, ton[k] - moyen + 0.5)) + 0.5; // de loin, l'étoffe garde sa couleur
      donnees[o + 3] = 255 * haut[k] + 0.5;
    }
    return plein;
  });
  const t = new THREE.DataArrayTexture(donnees, N, N, C.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = LITE ? 2 : 6;
  t.needsUpdate = true;
  pretes = {
    uTrames: { value: t },
    uTrameA: { value: REGLAGES.map(([couche, large, relief, ton]) => new THREE.Vector4(couche, 1 / large, (relief / large) * forces[couche], ton)) },
    uTrameB: { value: REGLAGES.map(([, , , , duvet, mat]) => new THREE.Vector2(duvet, mat)) },
  };
  return pretes;
}

/* ------------------------------------------------------------------------ */
/* Lecture                                                                   */
/* ------------------------------------------------------------------------ */

export const TRAME_TETE = /* glsl */ `
uniform mediump sampler2DArray uTrames;
uniform vec4 uTrameA[ ${REGLAGES.length} ];
uniform vec2 uTrameB[ ${REGLAGES.length} ];
varying vec3 vRepos;
varying vec3 vReposN;
float duvet = 0.0;
float chairVue = 0.0;
`;

/** À poser après la normale et avant la lumière. Demande `vFait` (métal ou numéro de trame en y). */
export const TRAME_CORPS = /* glsl */ `
{
  vec3 rx = dFdx( vRepos ), ry = dFdy( vRepos );
  int nt = vFait.y > 0.97 ? 0 : int( vFait.y * 31.875 + 0.5 );
  chairVue = nt == 1 ? 1.0 : 0.0;
  if ( nt > 0 && nt < ${REGLAGES.length} ) {
    vec4 ta = uTrameA[ nt ];
    duvet = uTrameB[ nt ].x;
    roughnessFactor = min( roughnessFactor + uTrameB[ nt ].y, 1.0 );
    if ( dot( vViewPosition, vViewPosition ) < 120.0 ) {
      vec3 faces = pow( abs( normalize( vReposN ) ), vec3( 6.0 ) );
      faces /= faces.x + faces.y + faces.z;
      vec3 q = vRepos * ta.y, qx = rx * ta.y, qy = ry * ta.y, pente = vec3( 0.0 );
      float ton = 0.0;
      if ( faces.x > 0.04 ) {
        vec4 s = textureGrad( uTrames, vec3( q.zy, ta.x ), qx.zy, qy.zy );
        pente.zy += ( s.rg * 2.0 - 1.0 ) * faces.x;
        ton += ( s.b - 0.5 ) * faces.x;
      }
      if ( faces.y > 0.04 ) {
        vec4 s = textureGrad( uTrames, vec3( q.xz, ta.x ), qx.xz, qy.xz );
        pente.xz += ( s.rg * 2.0 - 1.0 ) * faces.y;
        ton += ( s.b - 0.5 ) * faces.y;
      }
      if ( faces.z > 0.04 ) {
        vec4 s = textureGrad( uTrames, vec3( q.xy, ta.x ), qx.xy, qy.xy );
        pente.xy += ( s.rg * 2.0 - 1.0 ) * faces.z;
        ton += ( s.b - 0.5 ) * faces.z;
      }
      // la hauteur du fil se lit dans la pose de repos ; ses pentes suivent l'étoffe à l'écran, où que les os l'aient portée
      vec2 dh = vec2( dot( pente, rx ), dot( pente, ry ) ) * ta.z;
      vec3 sx = - dFdx( vViewPosition ), sy = - dFdy( vViewPosition );
      vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
      float det = dot( sx, r1 );
      vec3 fil = abs( det ) * normal - sign( det ) * ( dh.x * r1 + dh.y * r2 );
      if ( dot( fil, fil ) > 1e-20 ) normal = normalize( fil );
      diffuseColor.rgb = diffuseColor.rgb * ( 1.0 + 2.0 * ton * ta.w ) + max( ton, 0.0 ) * ta.w * 0.035;
    }
  }
}
`;

/** Après la lumière : le duvet d'une étoffe accroche le jour à son contour, et la peau rosit là où l'ombre commence. */
export const TRAME_LUMIERE = /* glsl */ `
if ( duvet > 0.0 || chairVue > 0.0 ) {
  float biaisT = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
  if ( duvet > 0.0 ) {
    vec3 recu = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
    reflectedLight.indirectDiffuse += mix( recu, vec3( dot( recu, vec3( 0.30, 0.55, 0.15 ) ) ), 0.35 ) * duvet * biaisT * biaisT * 0.9;
  } else {
    float jourT = smoothstep( -0.35, 0.55, dot( geometryNormal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz + geometryViewDir * 0.6 ) ) );
    vec3 sang = mix( vec3( 1.10, 0.95, 0.90 ), vec3( 1.0 ), jourT );
    reflectedLight.directDiffuse *= sang;
    reflectedLight.indirectDiffuse *= sang;
  }
}
`;
