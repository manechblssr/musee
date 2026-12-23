/**
 * Le jeu des personnages : postures dessinées dans Blender (blender/v2/personnages/postures.py) reliées par des ressorts, marche
 * sans glissade, regard, paupières, parole, et les petites manies de chaque rôle.
 *
 * Rien ici ne connaît le musée : world/visitors.js dit ce que chacun fait, ce module dit comment il le fait.
 */
import { mesures } from "./personnages.js";

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const borner = (x, a, b) => (x < a ? a : x > b ? b : x);
const doux = (a, b, x) => { const t = borner((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 0 → 1 → 0 : monte jusqu'à `a`, tient, redescend à partir de `b`. */
const passage = (p, a, b) => doux(0, a, p) * (1 - doux(b, 1, p));
const APPUI = 0.6; // part du cycle où le pied touche le sol

/** Part du regard confiée à la tête (tourner, lever), souplesse de ce qui pend au buste (`pan`) et à la tête (`meche`). */
const NATURE = {
  critique: { tourner: 0.6, lever: 0.25, pan: 0.45, meche: 0, tremble: 0.7 },
  touriste: { tourner: 0.8, lever: 0.7, pan: 0.8, meche: 0.7, tremble: 1.1 },
  retraite: { tourner: 0.7, lever: 0.5, pan: 0.7, meche: 0, tremble: 0.6 },
  etudiante: { tourner: 0.6, lever: 0.45, pan: 0.7, meche: 0.45, tremble: 1 },
  parent: { tourner: 0.6, lever: 0.35, pan: 0.35, meche: 0, tremble: 0.8 },
  enfant: { tourner: 0.85, lever: 0.85, pan: 0.15, meche: 0.3, tremble: 1.7 },
  createur: { tourner: 0.7, lever: 0.6, pan: 0.9, meche: 0.22, tremble: 1 },
};

/**
 * Manies, jouées de temps en temps, à l'arrêt : p va de 0 à 1, o donne le rang des os dans la pose q, a la force. Certaines demandent une
 * posture (`posture`) et un point à regarder (`vers` : lacet, tangage), tenus pendant les deux premiers tiers. `nom` : celui de
 * l'animation dans les scènes Blender.
 */
const MANIES = {
  // désapprouve, lentement, le menton haut
  critique: { nom: "désapprouve", duree: 2.6, jouer(q, o, p, a) {
    const e = passage(p, 0.2, 0.75) * a;
    q[o.tete + 1] += Math.sin(p * TAU * 2.5) * 8 * DEG * e;
    q[o.tete] -= 3 * DEG * e;
    q[o.sourcilG] -= 5 * DEG * e;
    q[o.sourcilD] -= 5 * DEG * e;
  } },
  // découvre quelque chose : se hisse, écarquille les yeux
  touriste: { nom: "découvre", duree: 1.9, jouer(q, o, p, a, m) {
    const e = passage(p, 0.18, 0.7) * a;
    q[o.sourcilG] -= 8 * DEG * e;
    q[o.sourcilD] -= 8 * DEG * e;
    q[o.torse] -= 5 * DEG * e;
    q[m.appuiG + 4] += 20 * DEG * e;
    q[m.appuiD + 4] += 20 * DEG * e;
    q[m.hanche + 1] += 0.030 * e;
  } },
  // approuve avec ferveur
  retraite: { nom: "approuve", duree: 3.2, jouer(q, o, p, a) {
    const e = passage(p, 0.12, 0.8) * a;
    q[o.tete] += (0.5 - 0.5 * Math.cos(p * TAU * 3)) * 9 * DEG * e;
    q[o.torse] += (0.5 - 0.5 * Math.cos(p * TAU * 3 - 0.6)) * 2 * DEG * e;
    q[o.sourcilG] -= 4 * DEG * e;
    q[o.sourcilD] -= 4 * DEG * e;
  } },
  // la musique du casque : la tête et le pied suivent
  etudiante: { nom: "musique", duree: 4.2, jouer(q, o, p, a, m) {
    const e = passage(p, 0.12, 0.85) * a, b = Math.max(0, Math.sin(p * TAU * 8));
    q[o.tete] += b * 6 * DEG * e;
    q[o.tete + 2] += Math.sin(p * TAU * 4) * 3 * DEG * e;
    q[m.appuiD + 4] -= b * 13 * DEG * e;
    q[o.bassin + 2] += Math.sin(p * TAU * 4) * 1.2 * DEG * e;
  } },
  parent: [
    // pique du nez, se rattrape
    { nom: "pique du nez", duree: 4.0, jouer(q, o, p, a) {
      const e = (doux(0.05, 0.62, p) - doux(0.66, 0.72, p)) * a, r = passage(borner((p - 0.66) / 0.34, 0, 1), 0.25, 0.4) * a;
      q[o.tete] += (17 * e - 7 * r) * DEG;
      q[o.torse] += (4 * e - 3 * r) * DEG;
      q[o.sourcilG] -= 9 * DEG * r;
      q[o.sourcilD] -= 9 * DEG * r;
      return e;
    } },
    // consulte sa montre : non, ce n'est pas encore l'heure de la sieste
    { nom: "montre", duree: 5.2, posture: "montre", vers: [0.30, 0.95], jouer(q, o, p, a) {
      const e = passage(p, 0.24, 0.78) * a, r = passage(borner((p - 0.34) / 0.42, 0, 1), 0.2, 0.75) * a;
      q[o.sourcilG + 2] -= 10 * DEG * e;
      q[o.sourcilD + 2] += 10 * DEG * e;
      q[o.tete + 1] += Math.sin((p - 0.34) * TAU * 4.6) * 6 * DEG * r;
      q[o.torse] += 4 * DEG * r;
      q[o.brasG + 2] -= 3 * DEG * r;
      q[o.brasD + 2] += 3 * DEG * r;
    } },
  ],
  // ne tient pas en place
  enfant: { nom: "trépigne", duree: 1.5, jouer(q, o, p, a, m) {
    const e = passage(p, 0.1, 0.9) * a, b = Math.abs(Math.sin(p * TAU * 1.5));
    q[m.hanche + 1] += (0.030 * b - 0.010 * (1 - b)) * e;
    q[m.appuiG + 2] += 0.022 * b * e;
    q[m.appuiD + 2] += 0.022 * b * e;
    q[m.appuiG + 4] += 14 * DEG * b * e;
    q[m.appuiD + 4] += 14 * DEG * b * e;
    q[o.brasG + 2] += 9 * DEG * b * e;
    q[o.brasD + 2] -= 9 * DEG * b * e;
    q[o.sourcilG] -= 6 * DEG * e;
    q[o.sourcilD] -= 6 * DEG * e;
  } },
  // fait claquer sa poinçonneuse
  createur: { nom: "poinçonne", duree: 1.6, jouer(q, o, p, a) {
    const e = passage(p, 0.15, 0.8) * a, b = Math.max(0, Math.sin(p * TAU * 2.5)) ** 2;
    q[o.avantD] -= (6 + 7 * b) * DEG * e;
    q[o.mainD + 1] += 16 * DEG * b * e;
    q[o.tete] += 5 * DEG * e;
    q[o.tete + 1] -= 9 * DEG * e;
    q[o.sourcilG] -= 5 * DEG * e;
  } },
};

/** Postures du registre → tableaux prêts à mélanger. */
function compiler(registre) {
  const m = mesures(registre.os);
  for (const c of Object.values(registre.corps)) {
    c.poses = {};
    for (const [nom, p] of Object.entries(c.postures)) {
      const v = (c.poses[nom] = new Float32Array(m.total));
      for (const [k, x] of Object.entries(p)) {
        if (k in m) x.forEach((a, i) => { v[m[k] + i] = i > 2 ? a * DEG : a; });
        else x.forEach((a, i) => { v[registre.os.indexOf(k) * 3 + i] = a * DEG; });
      }
    }
  }
  const o = Object.fromEntries(registre.os.map((n, i) => [n, i * 3]));
  return { m, o };
}

const vers = (c, a) => { for (let i = 0; i < c.length; i++) c[i] = a[i]; };
const meler = (c, a, k) => { for (let i = 0; i < c.length; i++) c[i] += (a[i] - c[i]) * k; };

export class Acteur {
  /**
   * @param {object} atelier   résultat de chargerPersonnages()
   * @param {object} personne  une entrée de atelier.personnes
   * @param {() => number} hasard  tirage propre à ce visiteur
   */
  constructor(atelier, personne, hasard) {
    const { m, o } = (atelier.jeu ??= compiler(atelier.registre));
    this.m = m;
    this.o = o;
    this.personne = personne;
    this.corps = personne.silhouette;
    this.allure = this.corps.allure;
    this.nature = NATURE[personne.corps] ?? NATURE.createur;
    this.manies = [MANIES[personne.corps]].flat();
    this.tour = Math.floor(hasard() * this.manies.length);
    this.manie = this.manies[this.tour];
    this.hasard = hasard;
    this.base = new Float32Array(m.total);   // posture atteinte par les ressorts
    this.elan = new Float32Array(m.total);
    this.cible = new Float32Array(m.total);
    this.pose = new Float32Array(m.total);   // posture + tout ce qui vit par-dessus
    this.os = new Float32Array(atelier.os.length * 12);
    this.dephase = hasard() * TAU;
    this.u = hasard();                       // avancée dans le cycle de marche, de 0 à 1
    this.marche = 0;
    this.pivot = 0;
    this.regard = { x: 0, y: 0 };
    this.saccade = { x: 0, y: 0, a: 0 };
    this.cil = { dans: 1 + hasard() * 4, t: 1 };
    this.tic = { dans: 3 + hasard() * 8, t: 1 };
    this.machoire = 0;
    this.pend = { px: 0, pz: 0, mx: 0, mz: 0, vpx: 0, vpz: 0, vmx: 0, vmz: 0 };
    this.lacet = 0;
    this.neuf = true;
    const { debout, marche } = this.corps.poses;
    if (marche[o.poche]) personne.ossature.ancrer(debout, marche);
  }

  /** Revenu à l'image après une absence : il prend sa posture tout de suite, sans transition. */
  reprendre() {
    this.neuf = true;
  }

  /** Avance d'un tour. `e` : { mode, vitesse, tourne, lacet, tangage, parle, temps, signature } ; angles en radians, vitesses au réel. */
  jouer(dt, t, e) {
    const { m, o, base, cible, pose, allure, nature, corps } = this;
    const P = corps.poses, f = this.dephase, L = this.personne.ossature.longueur;
    dt = Math.min(dt, 0.05);

    /* Posture voulue */
    const geste = e.mode === "observe" && this.tic.t < 0.66 && P[this.manie.posture] ? this.manie : null;
    let mot = 0;
    if (e.mode === "walk") vers(cible, P.marche);
    else if (e.mode === "talk") {
      const tt = e.temps;
      const vie = e.parle ? 1 : 0.18;
      // le débit : des mots, des silences courts
      mot = e.parle ? doux(0.22, 0.55, 0.5 + 0.32 * Math.sin(tt * 3.1 + f) + 0.28 * Math.sin(tt * 1.63 + f * 2)) : 0;
      vers(cible, P.debout);
      meler(cible, P.parle, vie);
      meler(cible, P.parle2, vie * doux(0.25, 0.75, 0.5 + 0.5 * Math.sin(tt * 1.75 + f + 0.9 * Math.sin(tt * 0.83))));
      meler(cible, P.salut, tt < 1.35 ? 1 - doux(0.95, 1.35, tt) : 0);
    } else vers(cible, geste ? P[geste.posture] : e.signature ? P.observe : P.debout);
    // les pieds se replacent l'un après l'autre
    const g = m.appuiG, d = m.appuiD;
    if (e.mode !== "walk" && this.marche < 0.2 && Math.hypot(base[g] - cible[g], base[g + 1] - cible[g + 1]) > 0.012) for (let i = 0; i < 5; i++) cible[d + i] = base[d + i];

    /* Ressorts : un peu de dépassement, pour la vie */
    if (this.neuf) {
      vers(base, cible);
      this.elan.fill(0);
      this.marche = e.mode === "walk" ? 1 : 0;
      this.pivot = 0;
      this.regard.x = e.tangage || 0;
      this.regard.y = e.lacet || 0;
      this.neuf = false;
    } else {
      const w = e.mode === "walk" ? 9.5 : e.mode === "talk" ? 10.5 : 6.5, z = 0.8;
      for (let i = 0; i < base.length; i++) {
        this.elan[i] += (w * w * (cible[i] - base[i]) - 2 * z * w * this.elan[i]) * dt;
        base[i] += this.elan[i] * dt;
      }
    }
    vers(pose, base);

    /* Marche : chaque pied tient le sol pendant 60 % du cycle, à la vitesse exacte du corps */
    const v = Math.abs(e.vitesse || 0), sens = e.vitesse < 0 ? -1 : 1;
    const va = e.mode === "walk" && v > 0.02 ? 1 : 0;
    this.marche += (va - this.marche) * (1 - Math.exp(-dt * (va ? 9 : 7)));
    const vire = borner(Math.abs(e.tourne || 0) / 1.6, 0, 1) * (1 - this.marche);
    this.pivot += (vire - this.pivot) * (1 - Math.exp(-dt * 10));
    const k = this.marche < 0.004 ? 0 : this.marche, pv = this.pivot < 0.02 ? 0 : this.pivot;
    if (k || pv) {
      const F = allure.foulee * L * borner(Math.sqrt(v / (0.62 * allure.vitesse)), 0.42, 1.3);
      this.u = (this.u + (APPUI * v * dt * va * sens) / (2 * F) + pv * dt * 1.5 + 1) % 1;
      const u = this.u, c1 = Math.cos(TAU * u), c2 = Math.cos(2 * TAU * u), cp = Math.cos(TAU * (u - 0.3));
      for (const [a, dec] of [[g, 0], [d, 0.5]]) {
        const x = (u + dec) % 1;
        let z, y = 0, r = 0;
        if (x < APPUI) {
          const s = x / APPUI;
          z = F * (1 - 2 * s);
          r = -14 * (1 - doux(0, 0.2, s)) + 26 * doux(0.68, 1, s);
        } else {
          const s = (x - APPUI) / (1 - APPUI);
          z = F * (2 * doux(0, 1, s) - 1);
          y = Math.sin(Math.PI * s) * allure.leve * L * 0.5;
          r = 26 - 40 * doux(0.05, 0.85, s);
        }
        const r1 = 1 - k;
        pose[a] *= r1;
        pose[a + 1] = pose[a + 1] * r1 + z * k;
        pose[a + 2] = pose[a + 2] * r1 + y * (k + pv * 0.7);
        pose[a + 3] = pose[a + 3] * r1 + (a === g ? 4 : -4) * DEG * k;
        pose[a + 4] = pose[a + 4] * r1 + r * DEG * k + (y > 0 ? 8 * DEG * pv : 0);
      }
      const chute = L - Math.sqrt(Math.max(0, L * L - F * F));
      pose[m.hanche] += 0.032 * L * cp * k;
      pose[m.hanche + 1] -= (0.5 + 0.5 * c2) * (chute * 0.72 + allure.rebond * L) * k + 0.008 * L * (k + pv);
      pose[o.bassin + 1] -= allure.lacet * DEG * c1 * k;
      pose[o.bassin + 2] += allure.roulis * DEG * cp * (k + pv * 0.6);
      pose[o.torse] += 1.3 * DEG * c2 * k;
      pose[o.torse + 1] += (allure.lacet + allure.buste) * DEG * c1 * k;
      pose[o.torse + 2] -= allure.roulis * 0.95 * DEG * cp * (k + pv * 0.6);
      pose[o.tete] += allure.tete * DEG * Math.cos(2 * TAU * u + 0.9) * k;
      pose[o.tete + 1] -= allure.buste * 0.9 * DEG * c1 * k;
      pose[o.tete + 2] += allure.roulis * 0.25 * DEG * cp * k;
      const [bg, bd] = allure.balance;
      pose[o.brasG] += bg * DEG * c1 * k;
      pose[o.brasD] -= bd * DEG * c1 * k;
      pose[o.avantG] -= bg * 0.42 * DEG * (0.5 - 0.5 * c1) * k;
      pose[o.avantD] -= bd * 0.42 * DEG * (0.5 + 0.5 * c1) * k;
      pose[o.mainG] += bg * 0.3 * DEG * Math.cos(TAU * u - 0.8) * k;
      pose[o.mainD] -= bd * 0.3 * DEG * Math.cos(TAU * u - 0.8) * k;
    }
    // un pied qui se replace se soulève au lieu de glisser
    for (const a of [g, d]) pose[a + 2] += Math.min(0.028, Math.hypot(this.elan[a], this.elan[a + 1]) * 0.11) * (1 - k);

    /* À l'arrêt : le poids passe d'une jambe à l'autre, la poitrine respire */
    const r = 1 - k, n = nature.tremble;
    const s1 = Math.sin(t * 0.47 + f), s2 = Math.sin(t * 0.31 + f * 1.7), souffle = Math.sin(t * 1.65 + f);
    pose[m.hanche] += 0.013 * L * s1 * n * r;
    pose[o.bassin + 2] += 0.9 * DEG * s1 * n * r;
    pose[o.torse + 2] -= 1.3 * DEG * s1 * n * r;
    pose[o.torse] -= 0.8 * DEG * souffle;
    pose[o.torse + 1] += 1.6 * DEG * s2 * n * r;
    pose[o.tete] += 0.6 * DEG * souffle + 0.9 * DEG * s2 * n;
    pose[o.tete + 2] += 1.2 * DEG * Math.sin(t * 0.39 + f * 2.3) * n;
    pose[o.brasG + 2] += 0.7 * DEG * souffle;
    pose[o.brasD + 2] -= 0.7 * DEG * souffle;

    /* Manie du rôle */
    let somme = 0;
    const tic = this.tic;
    if (tic.t < 1) {
      tic.t = Math.min(1, tic.t + dt / this.manie.duree);
      somme = this.manie.jouer(pose, o, tic.t, tic.force *= e.mode === "observe" ? 1 : Math.exp(-dt * 8), m) || 0;
    } else if (e.mode === "observe" && (tic.dans -= dt) < 0) {
      this.manie = this.manies[++this.tour % this.manies.length];
      tic.t = 0;
      tic.force = 1;
      tic.dans = 6 + this.hasard() * 11;
    }

    /* Parole : la mâchoire suit les syllabes, les sourcils et la tête appuient les mots */
    if (e.mode === "talk") {
      const tt = e.temps;
      const syllabe = Math.max(0, Math.sin(tt * 19.5 + f)) * (0.55 + 0.45 * Math.sin(tt * 7.3 + f));
      this.machoire += (mot * (1.2 + 8.6 * syllabe) - this.machoire) * (1 - Math.exp(-dt * 26));
      const appuye = mot * Math.max(0, Math.sin(tt * 2.9 + f * 1.3));
      pose[o.sourcilG] -= (5 * appuye + 4 * passage(borner(tt / 1.1, 0, 1), 0.25, 0.6)) * DEG;
      pose[o.sourcilD] -= (4 * appuye + 4 * passage(borner(tt / 1.1, 0, 1), 0.25, 0.6)) * DEG;
      pose[o.tete] += (3.2 * Math.sin(tt * 5.1 + f) * mot + 2 * appuye) * DEG;
      pose[o.tete + 2] += 2.4 * Math.sin(tt * 1.3 + f) * mot * DEG;
      pose[o.torse] += 1.4 * Math.sin(tt * 2.6 + f) * mot * DEG;
      if (allure.balance[1] > 5) pose[o.avantD] += 5 * Math.sin(tt * 5.1 + f + 0.5) * mot * DEG;
      if (allure.balance[0] > 5) pose[o.avantG] += 5 * Math.sin(tt * 5.1 + f + 0.9) * mot * DEG;
      if (tt < 1.35) pose[(allure.balance[0] > 5 && allure.balance[1] < 13 ? o.avantG : o.avantD) + 2] += allure.balance[0] || allure.balance[1] ? 11 * Math.sin(tt * 13) * (1 - doux(0.85, 1.3, tt)) * DEG : 0;
    } else this.machoire *= Math.exp(-dt * 14);
    pose[o.machoire] += this.machoire * DEG;

    /* Regard : la tête fait une part du chemin, les yeux le reste */
    const vif = 1 - Math.exp(-dt * (e.mode === "talk" ? 9 : 4.5));
    const [ly, lx] = geste?.vers ?? [e.lacet || 0, e.tangage || 0];
    this.regard.y += (ly - this.regard.y) * vif;
    this.regard.x += (lx - this.regard.x) * vif;
    const sa = this.saccade;
    if ((sa.a -= dt) < 0) {
      sa.a = 0.5 + this.hasard() * (e.mode === "talk" ? 2.4 : 1.7);
      const large = e.mode === "talk" ? 3 : 9;
      sa.y = (this.hasard() - 0.5) * 2 * large * DEG;
      sa.x = (this.hasard() - 0.55) * large * DEG;
    }
    let mx = this.regard.x - (pose[o.bassin] + pose[o.torse] + pose[o.tete]);
    let my = this.regard.y - (pose[o.bassin + 1] + pose[o.torse + 1] + pose[o.tete + 1]);
    const cadre = Math.abs(base[o.pan]) > 0.35 ? 0 : 1; // l'appareil photo est devant l'œil : la tête reste derrière lui
    const libre = cadre ? 1 : 0.15;
    const tx = borner(mx * nature.lever * libre, -26 * DEG, 24 * DEG), ty = borner(my * nature.tourner * libre, -48 * DEG, 48 * DEG);
    pose[o.tete] += tx;
    pose[o.tete + 1] += ty;
    mx = borner(mx - tx + sa.x, -13 * DEG, 17 * DEG);
    my = borner(my - ty + sa.y, -24 * DEG, 24 * DEG);
    pose[o.oeilG] += mx;
    pose[o.oeilD] += mx;
    pose[o.oeilG + 1] += my;
    pose[o.oeilD + 1] += my;

    /* Paupières : elles suivent les yeux et clignent */
    const cil = this.cil;
    if (cil.t < 1) cil.t = Math.min(1, cil.t + dt / 0.21);
    else if ((cil.dans -= dt) < 0) {
      cil.t = 0;
      cil.dans = this.hasard() < 0.16 ? 0.12 : 1.8 + this.hasard() * 4.2;
    }
    const ferme = Math.max(cil.t < 0.34 ? cil.t / 0.34 : 1 - doux(0.34, 1, cil.t), somme);
    const [cg, cd] = this.personne.cils;
    pose[o.paupiereG] = ((1 - ferme) * borner(mx * 0.6, -5 * DEG, cg * 0.4 * DEG)) + ferme * cg * DEG;
    pose[o.paupiereD] = ((1 - ferme) * borner(mx * 0.6, -5 * DEG, cd * 0.4 * DEG)) + ferme * cd * DEG;

    /* Ce qui pend reste vertical et traîne derrière le mouvement */
    const b = this.pend, bx = pose[o.bassin] + pose[o.torse], bz = pose[o.bassin + 2] + pose[o.torse + 2];
    const tourne = borner((pose[o.tete + 1] - this.lacet) / Math.max(dt, 1e-3), -4, 4);
    this.lacet = pose[o.tete + 1];
    const ressort = (c, x, vx, w, z) => { b[vx] += (w * w * (c - b[x]) - 2 * z * w * b[vx]) * dt; b[x] = borner(b[x] + b[vx] * dt, -0.5, 0.5); };
    ressort((-bx * 0.8 - Math.cos(2 * TAU * this.u + 0.6) * 0.07 * k) * nature.pan * cadre, "px", "vpx", 8, 0.28);
    ressort((-bz * 0.8 - (e.tourne || 0) * 0.05 + Math.cos(TAU * this.u) * 0.05 * k) * nature.pan * cadre, "pz", "vpz", 7, 0.25);
    ressort((-(bx + pose[o.tete]) * 0.6 - Math.cos(2 * TAU * this.u + 0.2) * 0.09 * k) * nature.meche, "mx", "vmx", 9, 0.25);
    ressort((-(bz + pose[o.tete + 2]) * 0.6 - tourne * 0.09) * nature.meche, "mz", "vmz", 8, 0.24);
    pose[o.pan] += b.px;
    pose[o.pan + 2] += b.pz;
    pose[o.meche] += b.mx;
    pose[o.meche + 2] += b.mz;

    this.personne.ossature.calculer(pose, this.os);
  }

  /** Point du corps au repos (repère du personnage) → sa place dans la pose du moment, porté par l'os `nom`. */
  point(nom, x, y, z, out) {
    const i = this.o[nom] * 4, M = this.os;
    return out.set(M[i] * x + M[i + 1] * y + M[i + 2] * z + M[i + 3], M[i + 4] * x + M[i + 5] * y + M[i + 6] * z + M[i + 7], M[i + 8] * x + M[i + 9] * y + M[i + 10] * z + M[i + 11]);
  }
}
