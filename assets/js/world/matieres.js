/**
 * Matières et lumière du musée.
 *
 * La lumière indirecte est cuite dans Blender (blender/v2/cuisson.py) en deux couches :
 *   jour    ce qui tombe des verrières et des fenêtres, en blanc neutre ;
 *   lampes  projecteurs, rampes, appliques et lustres.
 * Le site les mélange selon l'heure : éclairement = jour × teinte du ciel + lampes × allumage.
 * Seul le soleil est calculé en direct, avec ses ombres.
 *
 * Quatre façons de lire cette lumière, selon l'objet :
 *   mixte    bâtiment : atlas de la salle pour les grandes surfaces, sommets pour les détails ;
 *   carte    surfaces peintes par le site (panneaux, cartels, toiles) : atlas de la salle ;
 *   sommet   statues et végétation : valeur par sommet ;
 *   sonde    tout ce qui bouge : grille de sondes à hauteur de visiteur, six directions par point.
 */
import * as THREE from "three";
import { LITE, SOLEIL_DEDANS } from "../core/device.js";
import { insister } from "../core/reseau.js";

const DOSSIER = "assets/textures/v2/";
const LUMIERE = "assets/models/v2/";
export const SALLES = ["hall", "rouge", "expo", "boutique", "wc", "ext"];

const neutre = (r, g, b, a = 255) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.needsUpdate = true;
  return t;
};
const NOIR = neutre(0, 0, 0);

/** Réglages communs à toutes les matières : une seule écriture par image suffit à éclairer le musée. */
export const lumiere = {
  uJour: { value: new THREE.Vector3(0.8, 0.8, 0.8) },
  uLampes: { value: new THREE.Vector3(3, 3, 3) },
  uAllumage: { value: 1 },
  uSondesJour: { value: NOIR },
  uSondesLampes: { value: NOIR },
  uSondesCadre: { value: new THREE.Vector4(0, 0, 1, 1) },
  uSondesPas: { value: new THREE.Vector2(1, 1) },
  uToits: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, // emprise au sol des salles
  uVent: { value: new THREE.Vector2(0, 0) }, // x : temps ; y : courant d'air laissé par qui passe entre les rideaux
};

/** Glace des toilettes : la pièce vue de l'autre côté (miroir.js). Un plan (0, 0, 0, 1) ne correspond à aucune glace : reflet capturé. */
export const glace = {
  uReflet: { value: NOIR },
  uRefletVue: { value: new THREE.Matrix4() },
  uRefletPlan: { value: new THREE.Vector4(0, 0, 0, 1) },
};

/** Par salle : atlas de lumière, boîte de reflets et niveau moyen. */
export const salles = Object.fromEntries(SALLES.map((id) => [id, {
  id,
  materiaux: new Set(),
  uniforms: {
    uCarteJour: { value: NOIR },
    uCarteLampes: { value: NOIR },
    uBoiteMin: { value: new THREE.Vector3(-1, -1, -1) },
    uBoiteMax: { value: new THREE.Vector3(1, 1, 1) },
    uBoiteCentre: { value: new THREE.Vector3() },
    uNiveau: { value: 1 },
  },
}]));

/* ------------------------------------------------------------------------ */
/* Textures                                                                  */
/* ------------------------------------------------------------------------ */

const attente = [];
const demandees = new Set();
/** Avancement des images demandées ici : promesses à attendre avant l'ouverture. */
export const texturesPretes = () => Promise.all(attente);

/** Image décodée hors du fil principal quand le navigateur le permet. En cas d'échec, la teinte de repli reste. */
function texture(url, { srgb = false, repli = [200, 190, 175], repeter = false, aniso = 8, mip = true } = {}) {
  const t = new THREE.Texture();
  demandees.add(t);
  t.image = { data: new Uint8Array([...repli, 255]), width: 1, height: 1 };
  t.isDataTexture = true;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeter ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  const poser = (image, flip) => {
    t.dispose();
    t.isDataTexture = false;
    t.image = image;
    t.flipY = flip;
    t.anisotropy = LITE ? Math.min(4, aniso) : aniso;
    t.generateMipmaps = mip;
    t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.needsUpdate = true;
  };
  attente.push((async () => {
    const blob = await insister(async () => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url} : ${r.status}`);
      return r.blob();
    });
    try {
      poser(await createImageBitmap(blob, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }), false);
    } catch {
      const img = new Image();
      img.src = URL.createObjectURL(blob);
      await img.decode();
      URL.revokeObjectURL(img.src);
      poser(img, true);
    }
  })().catch((err) => console.warn("Texture de repli utilisée", err)));
  return t;
}

const catalogue = new Map();
/** Couleur et relief d'une matière du nuancier (un seul chargement, partagé entre les salles). */
function images(nom, plan) {
  if (catalogue.has(nom)) return catalogue.get(nom);
  const pas = 1 / (plan.lumiere.uv * plan.matieres[nom]);
  const c = texture(`${DOSSIER}${nom}_c.webp`, { srgb: true, repeter: true });
  c.repeat.setScalar(pas);
  let nr = null;
  if (!LITE) {
    nr = texture(`${DOSSIER}${nom}_nr.webp`, { repeter: true, repli: [128, 128, 150], aniso: 4 });
    nr.repeat.setScalar(pas);
  }
  const v = { c, nr };
  catalogue.set(nom, v);
  return v;
}

/** Même matière, mais pour une géométrie dont les UV sont en mètres (accrochage, mobilier fabriqué sur place). */
export function matiereEnMetres(nom, plan, options = {}) {
  const src = images(nom, plan);
  const metrer = (t) => {
    if (!t) return null;
    const k = t.clone();
    demandees.add(k);
    k.repeat.setScalar(1 / plan.matieres[nom]);
    attente.push(texturesUneFois().then(() => { k.image = t.image; k.isDataTexture = t.isDataTexture; k.flipY = t.flipY; k.generateMipmaps = t.generateMipmaps; k.minFilter = t.minFilter; k.needsUpdate = true; }));
    return k;
  };
  const m = new THREE.MeshStandardMaterial({ map: metrer(src.c), normalMap: metrer(src.nr), roughnessMap: null, ...REGLAGES[nom], ...options });
  m.roughnessMap = m.normalMap;
  return m;
}
const texturesUneFois = () => Promise.all([...attente]);

/**
 * À l'ouverture, la carte graphique a sa copie de chaque texture : les images décodées, gardées pour rien,
 * rendent leur mémoire. (Si le contexte graphique se perd, la visite reprend en rechargeant la page.)
 */
export function rendreImages(renderer, scene) {
  if (typeof ImageBitmap === "undefined") return;
  scene.traverse((o) => { for (const m of [o.material].flat()) for (const v of Object.values(m ?? {})) if (v?.isTexture) demandees.add(v); });
  const images = new Set();
  for (const t of demandees) {
    if (!(t.image instanceof ImageBitmap)) continue;
    renderer.initTexture(t);
    images.add(t.image);
  }
  images.forEach((i) => i.close());
  demandees.clear();
}

/* ------------------------------------------------------------------------ */
/* Shader                                                                    */
/* ------------------------------------------------------------------------ */

const VERTEX_TETE = /* glsl */ `
varying vec3 vMonde;
#if defined( L_MIXTE ) || defined( L_CARTE )
  #ifndef USE_UV1
    attribute vec2 uv1;
  #endif
  varying vec2 vCarte;
#endif
#if defined( L_MIXTE ) || defined( L_SOMMET )
  attribute vec4 _jour;
  attribute vec4 _lampe;
  varying vec4 vJour;
  varying vec3 vLampe;
#endif
#ifdef VIVANT
  varying vec3 vSpot;
#endif
#ifdef L_SONDE
  uniform sampler2D uSondesJour, uSondesLampes;
  uniform vec4 uSondesCadre;
  uniform vec2 uSondesPas;
  uniform vec3 uJour, uLampes;
  varying vec3 vCuite;
  vec3 face( sampler2D t, float k, vec2 q ) {
    vec3 c = texture2D( t, vec2( ( k + q.x ) / 6.0, q.y ) ).rgb;
    return c * c;
  }
  vec3 cube( sampler2D t, vec2 q, vec3 n ) {
    vec3 n2 = n * n;
    return n2.x * face( t, n.x > 0.0 ? 0.0 : 1.0, q ) + n2.y * face( t, n.y > 0.0 ? 2.0 : 3.0, q ) + n2.z * face( t, n.z > 0.0 ? 4.0 : 5.0, q );
  }
#endif
#ifdef TEINTE
  attribute vec4 _teinte;
  varying vec4 vTeinte;
#endif
#ifdef SOUPLE
  uniform vec2 uVent;
#endif
`;

/** Rideaux du passage vers la Salle Rouge : tenus par la tringle et l'embrasse, le bas reste libre. */
const DRAPE = /* glsl */ `
#ifdef SOUPLE
{
  vec3 m = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
  float ici = step( abs( m.z + 8.62 ), 0.4 ) * step( abs( m.x ), 2.2 );
  float libre = smoothstep( 4.4, 2.8, m.y ) * 0.45 + smoothstep( 1.15, 0.1, m.y );
  float tenu = 1.0 - exp( -pow( ( m.y - 1.25 ) / 0.5, 2.0 ) );
  float onde = sin( uVent.x * 0.9 + m.x * 1.7 + m.y * 1.3 ) * 0.011 + sin( uVent.x * 3.1 + m.x * 2.6 - m.y * 1.8 ) * 0.045 * uVent.y;
  transformed.z += ici * libre * tenu * onde / length( modelMatrix[ 2 ].xyz );
}
#endif
`;

const VERTEX_CORPS = /* glsl */ `
{
  vec4 pm = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    pm = instanceMatrix * pm;
  #endif
  vMonde = ( modelMatrix * pm ).xyz;
  #if defined( L_MIXTE ) || defined( L_CARTE )
    vCarte = uv1;
  #endif
  #if defined( L_MIXTE ) || defined( L_SOMMET )
    vJour = _jour;
    vLampe = _lampe.rgb;
  #endif
  #ifdef L_SONDE
    vec3 nm = normalize( ( vec4( transformedNormal, 0.0 ) * viewMatrix ).xyz );
    vec2 q = clamp( ( vMonde.xz - uSondesCadre.xy ) * uSondesCadre.zw, uSondesPas * 0.5, 1.0 - uSondesPas * 0.5 );
    vCuite = cube( uSondesJour, q, nm ) * uJour + cube( uSondesLampes, q, nm ) * uLampes;
    #ifdef VIVANT
      // un personnage se lit d'un coup d'œil : la lumière du côté opposé adoucit ses ombres, comme un réflecteur hors champ
      vCuite = vCuite * 1.18 + ( cube( uSondesJour, q, - nm ) * uJour + cube( uSondesLampes, q, - nm ) * uLampes ) * 0.17;
      vSpot = face( uSondesJour, 2.0, q ) * uJour + face( uSondesLampes, 2.0, q ) * uLampes;
    #endif
  #endif
  #ifdef TEINTE
    vTeinte = _teinte;
  #endif
}
`;

const FRAGMENT_TETE = /* glsl */ `
varying vec3 vMonde;
uniform vec3 uJour, uLampes;
uniform float uNiveau;
#if defined( L_MIXTE ) || defined( L_CARTE )
  uniform sampler2D uCarteJour, uCarteLampes;
  varying vec2 vCarte;
#endif
#if defined( L_MIXTE ) || defined( L_SOMMET )
  varying vec4 vJour;
  varying vec3 vLampe;
#endif
#ifdef L_SONDE
  varying vec3 vCuite;
#endif
#ifdef VIVANT
  varying vec3 vSpot;
#endif
#ifdef TEINTE
  varying vec4 vTeinte;
#endif
#ifdef ZONES
  uniform sampler2D uAllumee;
  uniform vec4 uZones[ 2 ];
#endif
#ifdef BOITE
  uniform vec3 uBoiteMin, uBoiteMax, uBoiteCentre;
#endif
#ifdef SOUS_TOIT
  uniform vec4 uToits[ 5 ];
  float pleinAir( vec3 p ) {
    for ( int i = 0; i < 5; i ++ ) if ( p.x > uToits[ i ].x && p.z > uToits[ i ].y && p.x < uToits[ i ].z && p.z < uToits[ i ].w ) return 0.0;
    return 1.0;
  }
#endif
#ifdef MIROIR
  uniform sampler2D uReflet;
  uniform mat4 uRefletVue;
  uniform vec4 uRefletPlan;
#endif

vec3 lumiereCuite() {
  #ifdef L_SONDE
    return vCuite;
  #else
    vec3 j = vec3( 0.0 ), l = vec3( 0.0 );
    #if defined( L_MIXTE ) || defined( L_CARTE )
      j = texture2D( uCarteJour, vCarte ).rgb;
      l = texture2D( uCarteLampes, vCarte ).rgb;
    #endif
    #ifdef L_MIXTE
      j = mix( j, vJour.rgb, vJour.a );
      l = mix( l, vLampe, vJour.a );
    #endif
    #ifdef L_SOMMET
      j = vJour.rgb;
      l = vLampe;
    #endif
    return j * j * uJour + l * l * uLampes;
  #endif
}
`;

const COULEUR = /* glsl */ `
#ifdef USE_MAP
  vec4 peinte = texture2D( map, vMapUv );
  #ifdef ZONES
    vec4 allumee = texture2D( uAllumee, vMapUv );
    vec2 grain = fwidth( vMapUv );
    for ( int i = 0; i < 2; i ++ ) {
      vec2 dans = clamp( ( vMapUv - uZones[ i ].xy ) / grain + 0.5, 0.0, 1.0 ) * clamp( ( uZones[ i ].zw - vMapUv ) / grain + 0.5, 0.0, 1.0 );
      peinte = mix( peinte, allumee, dans.x * dans.y );
    }
  #endif
  diffuseColor *= peinte;
  #ifdef FEUILLAGE
    // le sommet porte la couleur de l'essence (if, tilleul, chêne doré), la texture n'apporte que ses touffes
    vec3 touffes = diffuseColor.rgb / vec3( 0.0664, 0.139, 0.0474 );
    diffuseColor.rgb = pow( vTeinte.rgb, vec3( 2.2 ) ) * mix( vec3( dot( touffes, vec3( 0.3333 ) ) ), touffes, 0.4 );
  #elif defined( TEINTE )
    diffuseColor.rgb *= vTeinte.rgb * 1.9921875;
  #endif
#elif defined( TEINTE )
  diffuseColor.rgb *= pow( vTeinte.rgb, vec3( 2.2 ) );
#endif
`;

const RUGOSITE = /* glsl */ `
float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
  #ifdef NR
    roughnessFactor *= texture2D( roughnessMap, vRoughnessMapUv ).b;
  #else
    roughnessFactor *= texture2D( roughnessMap, vRoughnessMapUv ).g;
  #endif
#endif
#ifdef PAR_SOMMET
  float brut = floor( vTeinte.a * 255.0 + 0.5 );
  float estMetal = step( 127.5, brut );
  roughnessFactor = clamp( ( brut - 128.0 * estMetal ) / 127.0, 0.06, 1.0 );
#endif
`;

const METAL = /* glsl */ `
float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
  metalnessFactor *= texture2D( metalnessMap, vMetalnessMapUv ).b;
#endif
#ifdef PAR_SOMMET
  metalnessFactor = estMetal;
#endif
`;

const RELIEF = THREE.ShaderChunk.normal_fragment_maps.replace("mapN.xy *= normalScale;", /* glsl */ `
  #ifdef NR
    mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );
  #endif
  mapN.xy *= normalScale;`);

const INDIRECT = /* glsl */ `
#if defined( RE_IndirectDiffuse )
  vec3 cuite = lumiereCuite();
  #ifdef USE_NORMALMAP
    // la lumière cuite ne connaît pas le relief des textures : on la module selon l'inclinaison
    float pente = dot( normal - nonPerturbedNormal, normalize( ( viewMatrix * vec4( 0.32, 0.86, 0.24, 0.0 ) ).xyz ) );
    cuite *= clamp( 1.0 + 1.1 * pente, 0.35, 1.7 );
  #endif
  irradiance += cuite * PI;
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular ) && defined( ENVMAP_TYPE_PMREM )
  vec3 rv = reflect( - geometryViewDir, geometryNormal );
  rv = normalize( mix( rv, geometryNormal, pow4( material.roughness ) ) );
  rv = transformDirectionByInverseViewMatrix( rv, viewMatrix );
  #ifdef BOITE
    // reflets rattachés aux murs de la salle, et non à l'infini
    vec3 pb = clamp( vMonde, uBoiteMin + 0.02, uBoiteMax - 0.02 );
    vec3 plus = ( uBoiteMax - pb ) / rv, moins = ( uBoiteMin - pb ) / rv;
    vec3 sortie = max( plus, moins );
    rv = pb + rv * min( min( sortie.x, sortie.y ), sortie.z ) - uBoiteCentre;
  #endif
  float presence = clamp( dot( cuite, vec3( 0.333 ) ) / uNiveau, 0.12, 1.0 );
  radiance += textureLod( envMap, envMapRotation * rv, roughnessToMip( material.roughness ) ).rgb * envMapIntensity * mix( presence, 1.0, 0.25 );
  // un laiton patiné diffuse aussi la lumière qu'il reçoit : face à un coin sombre, il ne vire pas au noir
  radiance = max( radiance, cuite * metalnessFactor * smoothstep( 0.08, 0.4, material.roughness ) * 0.55 );
#endif
#ifdef VIVANT
  // reflet satiné de la verrière et des spots sur le haut des volumes (front, nez, pommettes) : c'est lui qui sculpte les peaux
  // foncées, et la lumière cuite, diffuse, n'en donne aucun. Il prend un peu de la couleur qu'il touche : une peau ne vire pas au gris
  vec3 versSpot = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz + geometryViewDir * 0.45 );
  vec3 chaud = mix( vec3( 1.0 ), diffuseColor.rgb / max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 0.004 ) ), 0.5 );
  reflectedLight.directSpecular += vSpot * chaud * ( PI * 0.95 * saturate( dot( geometryNormal, versSpot ) ) ) * BRDF_GGX( versSpot, geometryViewDir, geometryNormal, material );
#endif
`;

/** Tramage contre les bandes, à l'écran seulement : dans l'image encore linéaire d'un reflet, il ferait du grain dans les bruns. */
const TRAME = "#ifdef TONE_MAPPING\n#include <dithering_fragment>\n#endif";

const GLACE = /* glsl */ `
#ifdef MIROIR
  if ( abs( dot( vMonde, uRefletPlan.xyz ) + uRefletPlan.w ) < 0.004 ) {
    vec4 pr = uRefletVue * vec4( vMonde, 1.0 );
    outgoingLight = texture2D( uReflet, pr.xy / pr.w ).rgb * vec3( 0.9, 0.93, 0.91 );
  }
#endif
#include <opaque_fragment>
`;

/** Le soleil rasant une paroi y dessinait les mailles de sa carte d'ombre : il s'éteint en douceur aux angles très faibles. */
const SOLEIL = THREE.ShaderChunk.lights_fragment_begin.replace(
  "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap",
  "directLight.color *= smoothstep( 0.04, 0.3, dot( nonPerturbedNormal, directLight.direction ) );\n\t\tdirectLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap"
).replace("getDirectionalLightInfo( directionalLight, directLight );", /* glsl */ `getDirectionalLightInfo( directionalLight, directLight );
    #ifdef SOUS_TOIT
      directLight.color *= pleinAir( vMonde );
    #endif`
).replace("( NUM_DIR_LIGHTS > 0 )", "( NUM_DIR_LIGHTS > 0 ) && ! defined( DEDANS )");

/**
 * Branche une matière standard sur la lumière cuite.
 * mode : "mixte", "carte", "sommet" ou "sonde" ; salle : identifiant (atlas et boîte de reflets).
 * vivant : matière d'un personnage, dont les ombres sont adoucies pour qu'il se lise dans toutes les salles.
 */
export function eclairer(mat, { mode = "sonde", salle = null, teinte = false, parSommet = false, nr = false, souple = false, feuillage = false, miroir = false, vivant = false, zones = null } = {}) {
  const s = salles[salle] ?? salles.hall;
  const boite = Boolean(salle) && salle !== "ext";
  // au téléphone, le soleil s'arrête au seuil : ni lumière directe ni carte d'ombre à lire dans les salles
  const abri = SOLEIL_DEDANS || salle === "ext" ? null : salle ? "DEDANS" : "SOUS_TOIT";
  const defs = [`L_${mode.toUpperCase()}`, abri, teinte && "TEINTE", parSommet && "PAR_SOMMET", nr && "NR", boite && "BOITE", souple && "SOUPLE", feuillage && "FEUILLAGE", miroir && "MIROIR", vivant && "VIVANT", zones && "ZONES"].filter(Boolean);
  const tete = defs.map((d) => `#define ${d}\n`).join("") + (abri === "DEDANS" ? "#undef USE_SHADOWMAP\n" : "");
  mat.userData.cuite = { mode, salle, teinte, feuillage };
  if (salle) s.materiaux.add(mat);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, lumiere, s.uniforms, miroir && glace, zones);
    sh.vertexShader = tete + sh.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_TETE}`)
      .replace("#include <project_vertex>", `${souple ? DRAPE : ""}#include <project_vertex>\n${VERTEX_CORPS}`);
    sh.fragmentShader = tete + sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_TETE}`)
      .replace("#include <map_fragment>", COULEUR)
      .replace("#include <roughnessmap_fragment>", RUGOSITE)
      .replace("#include <metalnessmap_fragment>", METAL)
      .replace("#include <normal_fragment_maps>", RELIEF)
      .replace("#include <lights_fragment_begin>", SOLEIL)
      .replace("#include <lights_fragment_maps>", INDIRECT)
      .replace("#include <opaque_fragment>", GLACE)
      .replace("#include <dithering_fragment>", TRAME);
  };
  mat.customProgramCacheKey = () => `cuite|${defs.join("|")}`;
  return mat;
}

/* ------------------------------------------------------------------------ */
/* Nuancier                                                                  */
/* ------------------------------------------------------------------------ */

/** Finition de chaque matière texturée ; la rugosité multiplie celle de la carte de relief. */
const REGLAGES = {
  M_Marble: { roughness: 0.62, envMapIntensity: 1.15 },
  M_MarbleVein: { roughness: 0.7, envMapIntensity: 1.1 },
  M_Parquet: { roughness: 0.86, envMapIntensity: 1.0 },
  M_WoodFloor: { roughness: 0.92, envMapIntensity: 0.95 },
  M_TileFloor: { roughness: 0.8, envMapIntensity: 1.0 },
  M_Faience: { roughness: 0.8, envMapIntensity: 1.0 },
  M_Concrete: { roughness: 0.9, envMapIntensity: 0.9 },
  M_Gold: { metalness: 1, roughness: 1, envMapIntensity: 1.35 },
};

/** Matière du bâtiment pour une salle. */
export function matiereSalle(nom, salle, plan, mode = "mixte") {
  const base = { name: nom, dithering: true };
  let m;
  if (nom === "M_Divers") {
    m = new THREE.MeshStandardMaterial({ ...base });
    return eclairer(m, { mode, salle, teinte: true, parSommet: true });
  }
  if (nom === "M_Verre") {
    m = new THREE.MeshStandardMaterial({ ...base, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 });
    return eclairer(m, { mode, salle, teinte: true, parSommet: true });
  }
  if (nom === "M_Miroir") {
    m = new THREE.MeshStandardMaterial({ ...base, envMapIntensity: 1.3 });
    return eclairer(m, { mode, salle, teinte: true, parSommet: true, miroir: true });
  }
  if (nom === "M_Luminaire") return matiereLuminaire();
  const { c, nr } = images(nom, plan);
  m = new THREE.MeshStandardMaterial({ ...base, map: c, normalMap: nr, roughnessMap: nr, roughness: 1, ...REGLAGES[nom] });
  if (!nr) m.roughness = Math.min(1, (REGLAGES[nom]?.roughness ?? 1) * 0.62);
  if (nom === "M_Feuillage" || nom === "M_Grass") m.envMapIntensity = 0.25;
  if (nom === "M_Velvet" && salle === "rouge") m.side = THREE.DoubleSide; // les rideaux se voient des deux salles
  return eclairer(m, { mode, salle, teinte: true, nr: Boolean(nr), souple: nom === "M_Velvet" && salle === "rouge", feuillage: nom === "M_Feuillage" });
}

/** Laiton doré des petits objets posés par le site (balisage, moutons, cadres). */
export function laiton(options = {}) {
  return eclairer(new THREE.MeshStandardMaterial({ color: "#C9A24B", metalness: 1, roughness: 0.3, envMapIntensity: 1.35, ...options }), { mode: "sonde" });
}
/** Matière unie éclairée par les sondes : tout ce que le site ajoute au décor. */
export function mobile(options = {}) {
  return eclairer(new THREE.MeshStandardMaterial(options), { mode: "sonde" });
}

let luminaire = null;
/** Ampoules, globes, abat-jour et réglettes : leur éclat suit l'allumage du soir. */
function matiereLuminaire() {
  if (luminaire) return luminaire;
  luminaire = new THREE.ShaderMaterial({
    name: "M_Luminaire",
    uniforms: { uAllumage: lumiere.uAllumage },
    vertexShader: /* glsl */ `
      attribute vec4 _teinte; varying vec3 vC; varying float vF;
      void main() {
        vC = pow( _teinte.rgb, vec3( 2.2 ) );
        vec4 p = vec4( position, 1.0 );
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3( instanceMatrix ) * n;
        #endif
        vec4 mv = modelViewMatrix * p;
        vF = abs( dot( normalize( normalMatrix * n ), normalize( - mv.xyz ) ) );
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAllumage; varying vec3 vC; varying float vF;
      void main() {
        vec3 chaud = vC * vec3( 1.0, 0.84, 0.62 );
        gl_FragColor = vec4( mix( vC * 0.55, chaud * ( 1.1 + 2.2 * vF ), clamp( uAllumage, 0.0, 1.4 ) ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return luminaire;
}

/* ------------------------------------------------------------------------ */
/* Atlas et sondes                                                           */
/* ------------------------------------------------------------------------ */

export function chargerAtlas(plan) {
  for (const id of SALLES) {
    if (!plan.lumiere.salles[id]) continue;
    const u = salles[id].uniforms;
    const suffixe = LITE ? "_lite" : "";
    u.uCarteJour.value = texture(`${LUMIERE}${id}_jour${suffixe}.webp`, { repli: [120, 116, 110], mip: false });
    u.uCarteLampes.value = texture(`${LUMIERE}${id}_lampes${suffixe}.webp`, { repli: [70, 60, 48], mip: false });
    const r = plan.rooms.find((x) => x.id === id);
    if (!r) continue;
    lumiere.uToits.value[SALLES.indexOf(id)].set(...r.min, ...r.max);
    u.uBoiteMin.value.set(r.min[0], 0, r.min[1]);
    u.uBoiteMax.value.set(r.max[0], r.height, r.max[1]);
    u.uBoiteCentre.value.set((r.min[0] + r.max[0]) / 2, Math.min(2.2, r.height * 0.4), (r.min[1] + r.max[1]) / 2);
  }
}

/** Grille de sondes unique pour tout le musée, à partir des grilles de chaque salle. */
export function poserSondes(plan, octets) {
  const { sondes } = plan.lumiere;
  const X0 = -30, Z0 = -42, X1 = 26, Z1 = 32, PAS = 0.5;
  const W = Math.round((X1 - X0) / PAS), H = Math.round((Z1 - Z0) / PAS);
  const boites = Object.entries(sondes).map(([id, g]) => {
    const r = plan.rooms.find((x) => x.id === id);
    return { id, g, b: r ? [r.min[0], r.min[1], r.max[0], r.max[1]] : [g.x0 - g.dx, 8.2, g.x0 + g.dx * g.nx, 200] };
  });
  const jour = new Uint8Array(W * 6 * H * 4), lampes = new Uint8Array(W * 6 * H * 4);
  const lire = (g, couche, i, j, f, c) => octets[g[couche] + (j * g.nx + i) * 18 + f * 3 + c];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = X0 + (x + 0.5) * PAS, pz = Z0 + (y + 0.5) * PAS;
      let mieux = null, dist = Infinity;
      for (const s of boites) {
        const [a, b, c, d] = s.b;
        const e = Math.hypot(Math.max(a - px, 0, px - c), Math.max(b - pz, 0, pz - d));
        if (e < dist) { dist = e; mieux = s; }
      }
      const { g } = mieux;
      const fx = Math.min(g.nx - 1, Math.max(0, (px - g.x0) / g.dx)), fz = Math.min(g.nz - 1, Math.max(0, (pz - g.z0) / g.dz));
      const i0 = Math.min(g.nx - 2, Math.floor(fx)), j0 = Math.min(g.nz - 2, Math.floor(fz));
      const u = fx - i0, v = fz - j0;
      for (let f = 0; f < 6; f++) {
        const o = (y * W * 6 + f * W + x) * 4;
        for (let c = 0; c < 3; c++) {
          for (const [t, k] of [[jour, "jour"], [lampes, "lampes"]]) {
            t[o + c] = (lire(g, k, i0, j0, f, c) * (1 - u) + lire(g, k, i0 + 1, j0, f, c) * u) * (1 - v) + (lire(g, k, i0, j0 + 1, f, c) * (1 - u) + lire(g, k, i0 + 1, j0 + 1, f, c) * u) * v;
          }
        }
      }
    }
  }
  const tex = (d) => {
    const t = new THREE.DataTexture(d, W * 6, H);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  lumiere.uSondesJour.value = tex(jour);
  lumiere.uSondesLampes.value = tex(lampes);
  lumiere.uSondesCadre.value.set(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0));
  lumiere.uSondesPas.value.set(1 / W, 1 / H);

  // niveau moyen de chaque salle, pour doser les reflets et l'adaptation de l'œil
  for (const { id, g } of boites) {
    const m = { jour: 0, lampes: 0, teintes: {} };
    for (const k of ["jour", "lampes"]) {
      const n = g.nx * g.nz * 6;
      const c = [0, 0, 0];
      for (let i = 0; i < n * 3; i++) c[i % 3] += (octets[g[k] + i] / 255) ** 2 / n;
      m.teintes[k] = c;
      m[k] = (c[0] + c[1] + c[2]) / 3;
    }
    salles[id].moyenne = m;
  }
}

/** Part de la dominante que l'œil oublie en entrant. La Salle Rouge garde la sienne : c'est son caractère. */
const ACCOUTUMANCE = { hall: 0.62, expo: 0.5, boutique: 0.45, wc: 0.68, rouge: 0.16, ext: 0 };

/** Blanc perçu dans une salle : l'inverse adouci de la couleur moyenne de sa lumière. */
export function blancDe(salle, ciel, jour, allumage, dest) {
  const m = salles[salle]?.moyenne;
  if (!m) return dest.setRGB(1, 1, 1);
  const J = jour * plusFort.jour, L = allumage * plusFort.lampes;
  const c = [ciel.r, ciel.g, ciel.b].map((k, i) => m.teintes.jour[i] * k * J + m.teintes.lampes[i] * L);
  const g = Math.max(1e-4, c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722);
  const [r, v, b] = c.map((x) => (g / Math.max(x, g * 0.2)) ** (ACCOUTUMANCE[salle] ?? 0));
  const y = r * 0.2126 + v * 0.7152 + b * 0.0722; // la teinte change, pas la clarté
  return dest.setRGB(r / y, v / y, b / y);
}

/** Règle le mélange jour / lampes. `ciel` : couleur linéaire du ciel ; `jour`, `allumage` : 0 à 1 environ ; `blanc` : adaptation de l'œil (blancDe). */
export function reglerLumiere({ ciel, jour, allumage, blanc }) {
  const J = plusFort.jour, L = plusFort.lampes;
  lumiere.uJour.value.set(ciel.r * blanc.r, ciel.g * blanc.g, ciel.b * blanc.b).multiplyScalar(jour * J);
  lumiere.uLampes.value.set(blanc.r, blanc.g, blanc.b).multiplyScalar(allumage * L);
  lumiere.uAllumage.value = allumage;
  const cj = (ciel.r + ciel.g + ciel.b) / 3;
  for (const s of Object.values(salles)) {
    if (s.moyenne) s.uniforms.uNiveau.value = Math.max(0.02, s.moyenne.jour * jour * J * cj + s.moyenne.lampes * allumage * L);
  }
}
const plusFort = { jour: 1, lampes: 4 };
export function etalonner(plan) { Object.assign(plusFort, plan.lumiere.maxi); }

/** Couleurs portées par les sommets, dans le format que three.js sait lire seul ; `courbe` : elles sont codées comme une image. */
function couleurs(teinte, courbe) {
  const v = new Uint16Array(teinte.count * 3);
  for (let i = 0; i < teinte.count; i++) for (let c = 0; c < 3; c++) v[i * 3 + c] = 65535 * (courbe ? teinte.getComponent(i, c) ** 2.2 : teinte.getComponent(i, c));
  return new THREE.BufferAttribute(v, 3, true);
}

/** Vrai quand le musée se passe de sa lumière cuite. */
export let simple = false;

/**
 * Repli si la carte graphique refuse les shaders du musée : matières standard de three.js et une seule lumière d'ambiance.
 * Moins beau, mais toutes les salles restent visitables. Le soleil est coupé : sans les cartes cuites, rien ne l'arrête aux murs.
 */
export function simplifier(scene) {
  simple = true;
  const vus = new Set();
  scene.traverse((o) => {
    if (o.isDirectionalLight) o.layers.disableAll();
    for (const m of [o.material].flat()) {
      const c = m?.userData?.cuite;
      if (m?.userData?.sansCuisson) { if (!vus.has(m)) m.userData.sansCuisson(); vus.add(m); continue; }
      if (!c) continue;
      const t = c.teinte && o.geometry.getAttribute("_teinte");
      const image = Boolean(m.map) && !c.feuillage;
      if (t && !o.geometry.getAttribute("color")) o.geometry.setAttribute("color", couleurs(t, !image));
      if (vus.has(m)) continue;
      vus.add(m);
      m.onBeforeCompile = () => {};
      m.customProgramCacheKey = () => "simple";
      m.normalMap = m.roughnessMap = null;
      if (t) {
        m.vertexColors = true;
        if (image) m.color.multiplyScalar(1.9921875);
        else if (m.map) m.color.setRGB(1 / 0.0664, 1 / 0.139, 1 / 0.0474); // la texture n'apporte que les touffes
      }
      m.metalness = Math.min(m.metalness, 0.4);
      m.envMapIntensity *= 0.35;
      m.needsUpdate = true;
    }
  });
  scene.add(new THREE.HemisphereLight("#FFF6E8", "#A58C78", 2.1));
}
