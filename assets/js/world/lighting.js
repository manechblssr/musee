/**
 * Lumières visibles du musée.
 * L'éclairement vient de la cuisson (matieres.js) ; ce module dessine ce que l'œil voit de la source :
 * - halos des projecteurs, rampes, appliques et lustres : des panneaux face caméra, un seul appel de rendu ;
 * - faisceaux doux au-dessus des œuvres : un seul maillage ;
 * - poussière fine en suspension, qui ne s'allume que dans un rayon de soleil ;
 * - allumage du soir : chaque luminaire suit la consigne à son rythme, comme un régisseur qui fait le tour.
 */
import * as THREE from "three";
import { glowTexture } from "../core/textures.js";

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export function createLighting(renderer, scene, plan, { quality }) {
  const glow = glowTexture();

  /* Halos --------------------------------------------------------------------- */
  const sources = [
    ...plan.spots.map((s) => ({ p: v3(s.pos), sens: v3(s.target).sub(v3(s.pos)).normalize(), taille: 0.34, base: 0.32, soir: 0.4, rythme: 1.4, scintille: 0 })),
    ...plan.fixtures.map((f, i) => ({
      p: v3(f.pos),
      taille: f.kind === "lustre" ? 1.3 + f.radius * 0.8 : f.kind === "suspension" ? 1.0 : 0.72,
      base: 0.1, soir: 0.62, rythme: 0.6 + ((i * 7) % 5) * 0.28, scintille: f.kind === "lustre" ? 1 : 0,
    })),
  ];
  const N = sources.length;
  const halosGeo = new THREE.InstancedBufferGeometry();
  halosGeo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  halosGeo.setIndex([0, 1, 2, 0, 2, 3]);
  halosGeo.instanceCount = N;
  const eclat = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
  halosGeo.setAttribute("aCentre", new THREE.InstancedBufferAttribute(new Float32Array(sources.flatMap((s) => [s.p.x, s.p.y, s.p.z, s.taille])), 4));
  halosGeo.setAttribute("aSens", new THREE.InstancedBufferAttribute(new Float32Array(sources.flatMap((s) => (s.sens ? s.sens.toArray() : [0, 0, 0]))), 3));
  halosGeo.setAttribute("aEclat", eclat);
  const halosMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uMap: { value: glow }, uCouleur: { value: new THREE.Color("#FFDCAA") } },
    vertexShader: /* glsl */ `
      attribute vec4 aCentre; attribute vec3 aSens; attribute float aEclat; varying vec2 vQ; varying float vE;
      void main() {
        vQ = position.xy * 0.5 + 0.5;
        vec4 mv = viewMatrix * vec4( aCentre.xyz, 1.0 );
        float d = length( mv.xyz );
        // avancé vers l'œil : le halo ne se coupe pas net sur le mur qui porte l'applique
        mv.xyz *= max( 0.2, 1.0 - 0.45 * aCentre.w / max( d, 0.1 ) );
        mv.xy += position.xy * aCentre.w * 0.5;
        vE = aEclat * smoothstep( 0.5, 2.5, d );
        // un projecteur n'éblouit que de face ; de dos ou de côté, on ne voit que son fût
        if ( dot( aSens, aSens ) > 0.5 ) vE *= smoothstep( 0.35, 0.85, dot( aSens, normalize( cameraPosition - aCentre.xyz ) ) );
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uCouleur; varying vec2 vQ; varying float vE;
      void main() { gl_FragColor = vec4( uCouleur * texture2D( uMap, vQ ).a * vE, 1.0 ); }`,
  });
  const halos = new THREE.Mesh(halosGeo, halosMat);
  halos.frustumCulled = false;
  halos.renderOrder = 5;
  halos.name = "HALOS";

  /* Faisceaux ------------------------------------------------------------------ */
  const pos = [], nor = [], ax = [], idx = [];
  for (const s of plan.spots) {
    if (/^(panel-|map|socials|guestbook|counter)/.test(s.id)) continue;
    const p = v3(s.pos), dir = v3(s.target).sub(p);
    const len = dir.length() * 0.86;
    dir.normalize();
    const u = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), w = dir.clone().cross(u);
    const r1 = Math.tan(s.angle) * len * 0.72, r0 = 0.045, M = 24, o = pos.length / 3;
    for (let i = 0; i <= M; i++) {
      const a = (i / M) * Math.PI * 2;
      const n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
      for (const [t, r] of [[0, r0], [1, r1]]) {
        const q = p.clone().addScaledVector(dir, t * len).addScaledVector(n, r);
        pos.push(q.x, q.y, q.z);
        nor.push(n.x, n.y, n.z);
        ax.push(t);
      }
      if (i < M) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2, o + i * 2 + 3, o + i * 2 + 2);
    }
  }
  const faisceauxGeo = new THREE.BufferGeometry();
  faisceauxGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  faisceauxGeo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  faisceauxGeo.setAttribute("aT", new THREE.Float32BufferAttribute(ax, 1));
  faisceauxGeo.setIndex(idx);
  const faisceauxMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCouleur: { value: new THREE.Color("#FFE2B8") }, uForce: { value: 0.05 } },
    vertexShader: /* glsl */ `
      attribute float aT; varying float vT; varying vec3 vN, vV; varying float vD;
      void main() {
        vT = aT; vN = normal;
        vec4 wp = modelMatrix * vec4( position, 1.0 );
        vV = cameraPosition - wp.xyz;
        vD = length( vV );
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCouleur; uniform float uForce; varying float vT; varying vec3 vN, vV; varying float vD;
      void main() {
        // épaisseur traversée : pleine au centre du cône, nulle sur sa silhouette, donc aucun bord visible
        float bord = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 2.6 );
        float chute = pow( 1.0 - vT, 1.7 ) * smoothstep( 0.0, 0.05, vT );
        gl_FragColor = vec4( uCouleur * uForce * bord * chute * smoothstep( 0.6, 3.0, vD ), 1.0 );
      }`,
  });
  const faisceaux = new THREE.Mesh(faisceauxGeo, faisceauxMat);
  faisceaux.renderOrder = 3;
  faisceaux.name = "FAISCEAUX";

  /* Poussière ------------------------------------------------------------------ */
  // chaque grain remonte le long du rayon jusqu'au plafond : s'il sort par une verrière, il s'allume
  const zones = ["hall", "rouge"].map((id) => plan.rooms.find((r) => r.id === id)).filter(Boolean);
  const verrieres = (plan.openings ?? []).filter((o) => o.kind === "verriere").slice(0, 2).map((o) => {
    const xs = o.poly.map((p) => p[0]), zs = o.poly.map((p) => p[2]);
    return { rect: new THREE.Vector4(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)), y: o.poly[0][1] };
  });
  while (verrieres.length < 2) verrieres.push({ rect: new THREE.Vector4(), y: 0 });
  const GRAINS = Math.round(quality.dust * 3);
  const gp = new Float32Array(GRAINS * 3), gs = new Float32Array(GRAINS);
  const vol = zones.map((r) => (r.max[0] - r.min[0]) * (r.max[1] - r.min[1]) * r.height);
  const somme = vol.reduce((a, b) => a + b, 0);
  for (let i = 0; i < GRAINS; i++) {
    const r = Math.random() * somme < vol[0] ? zones[0] : zones[1] ?? zones[0];
    gp[i * 3] = THREE.MathUtils.lerp(r.min[0] + 0.4, r.max[0] - 0.4, Math.random());
    gp[i * 3 + 1] = 0.3 + Math.random() * (r.height - 0.6);
    gp[i * 3 + 2] = THREE.MathUtils.lerp(r.min[1] + 0.4, r.max[1] - 0.4, Math.random());
    gs[i] = Math.random() * 100;
  }
  const poussiereGeo = new THREE.BufferGeometry();
  poussiereGeo.setAttribute("position", new THREE.BufferAttribute(gp, 3));
  poussiereGeo.setAttribute("seed", new THREE.BufferAttribute(gs, 1));
  const poussiereMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uScale: { value: renderer.getPixelRatio() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: 0 }, uSunColor: { value: new THREE.Color("#FFE8C8") },
      uSky0: { value: verrieres[0].rect }, uSkyY0: { value: verrieres[0].y }, uSky1: { value: verrieres[1].rect }, uSkyY1: { value: verrieres[1].y },
    },
    vertexShader: /* glsl */ `
      attribute float seed; uniform float uTime, uScale, uSun, uSkyY0, uSkyY1; uniform vec3 uSunDir; uniform vec4 uSky0, uSky1; varying float vA;
      float lit( vec3 p, vec4 r, float y ) {
        if ( uSunDir.y < 0.05 || r.z <= r.x ) return 0.0;
        vec3 q = p + uSunDir * ( ( y - p.y ) / uSunDir.y );
        vec2 e = min( q.xz - r.xy, r.zw - q.xz );
        return smoothstep( 0.0, 0.5, min( e.x, e.y ) );
      }
      void main() {
        vec3 p = position;
        p.x += sin( uTime * 0.11 + seed ) * 0.35;
        p.y += sin( uTime * 0.07 + seed * 1.7 ) * 0.25;
        p.z += cos( uTime * 0.09 + seed * 0.6 ) * 0.35;
        float l = uSun * max( lit( p, uSky0, uSkyY0 ), lit( p, uSky1, uSkyY1 ) );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        float taille = 5.0 * uScale / max( 0.6, - mv.z ) * ( 0.7 + 0.6 * fract( seed * 7.3 ) );
        gl_PointSize = max( 1.0, taille );
        vA = l * ( 0.35 + 0.65 * sin( uTime * 0.6 + seed * 3.0 ) * sin( uTime * 0.6 + seed * 3.0 ) ) * min( 1.0, taille ) * 0.55;
        gl_Position = l > 0.01 ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 );
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor; varying float vA;
      void main() {
        float d = length( gl_PointCoord - 0.5 );
        gl_FragColor = vec4( uSunColor * vA * smoothstep( 0.5, 0.1, d ), 1.0 );
      }`,
  });
  const poussiere = new THREE.Points(poussiereGeo, poussiereMat);
  poussiere.frustumCulled = false;
  poussiere.name = "POUSSIERE";

  scene.add(halos, faisceaux);
  if (GRAINS) scene.add(poussiere);

  let nuit = 0;
  let allume = 0;
  const lit = new Float32Array(N);
  return {
    update(dt, time) {
      allume += (nuit - allume) * (1 - Math.exp(-dt * 0.9));
      for (let i = 0; i < N; i++) {
        const s = sources[i];
        lit[i] += (nuit - lit[i]) * (1 - Math.exp(-dt * s.rythme));
        const f = s.scintille ? 0.95 + 0.05 * Math.sin(time * 9 + i * 1.7) * Math.sin(time * 5.3 + i * 3.1) : 1;
        eclat.array[i] = (s.base + s.soir * lit[i]) * f;
      }
      eclat.needsUpdate = true;
      faisceauxMat.uniforms.uForce.value = 0.045 + 0.05 * allume;
      poussiereMat.uniforms.uTime.value = time;
    },
    /** Consigne d'éclairage intérieur : 0 en plein jour, 1 la nuit. */
    setNight(v) { nuit = v; },
    /** Allumage lissé, 0 à 1 : sert aussi à doser la couche « lampes » de la lumière cuite. */
    get allumage() { return allume; },
    /** Prend la consigne sans transition (ouverture, capture). */
    poser() { allume = nuit; lit.fill(nuit); },
    /** Effets additifs à masquer pendant la capture des reflets. */
    effects: [halos, faisceaux, poussiere],
    setPixelRatio: (r) => (poussiereMat.uniforms.uScale.value = r),
    /** Soleil courant (direction vers le soleil, force 0..1) : allume la poussière dans les rayons. */
    setSun(dir, strength, color) {
      poussiereMat.uniforms.uSunDir.value.copy(dir);
      poussiereMat.uniforms.uSun.value = strength;
      if (color) poussiereMat.uniforms.uSunColor.value.copy(color);
    },
  };
}
