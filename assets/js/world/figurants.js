/**
 * Figurants : des personnages du musée s'y promènent, pour que les salles ne restent pas vides tant que les commentaires n'ont amené
 * personne. Un par rôle ; l'interprète est tiré au sort, parmi ceux que l'on ne voit pas déjà au musée.
 *
 * Chacun va d'un arrêt à l'autre (une œuvre, un panneau, le livre d'or…), le plus souvent dans sa salle, parfois à pied jusqu'à une
 * autre. Dans la Grande Salle Rouge, un visiteur amené par un commentaire prend la place d'un figurant. Personne n'apparaît ni ne
 * disparaît sous les yeux du visiteur.
 *
 * Ce module décide qui est là et où il va. La marche, les gestes et la parole sont ceux de tous les visiteurs (world/visitors.js) ; ce
 * que disent les figurants est dans data/figurants.js.
 */
import * as THREE from "three";
import { coder, PERSONNES, PUBLICS } from "../data/distribution.js";

/** Nombre de figurants dans un musée sans commentaire. À 0, les salles n'ont plus que leurs commentateurs. */
const EFFECTIF = 6;
/** Où ils sont quand on entre : le premier dans le Hall, face à la porte, le deuxième plus loin, dans l'axe de la Salle Rouge. */
const DEPART = [["hall", "PANEL_profil", "PANEL_demarche"], ["rouge", "smartline", "biblio-b1"], ["expo"], ["boutique"], ["rouge"], ["expo"]];
/** Au moins, au plus, dans chaque salle. Personne dans les toilettes. */
const PLACES = { hall: [1, 2], rouge: [1, 3], expo: [1, 3], boutique: [1, 2] };
/** Chances de passer dans une autre salle après un arrêt. */
const AILLEURS = 0.3;

/**
 * Ce qui mérite un arrêt, en plus des œuvres et des statues : [nom, distance, écart sur le côté, attrait].
 * L'écart laisse la vue et la place à qui vient lire. Une chose sans nom est un coin du décor : [x, y, z, côté où l'on se tient].
 */
const PANNEAU = [[1.5, 2.6], [0.9, 2], 2];
const CHOSES = {
  hall: [["PANEL_profil", ...PANNEAU], ["PANEL_demarche", ...PANNEAU], ["PANEL_parcours", ...PANNEAU], ["PANEL_visite", ...PANNEAU]],
  rouge: [["NOTICE_smartline", [0.5, 1.1], [0, 0.6], 2], ["NOTICE_biblio", [0.5, 1.1], [0, 0.6], 2]],
  expo: [["PANEL_expo", [1.6, 2.8], [0.6, 2.2], 2], ["CARNET_1", [0.9, 1.5], [0, 0.5], 3], ["CHEVALET_toile", [1, 1.7], [0.2, 0.8], 3]],
  boutique: [
    ["GUESTBOOK_page", [0.7, 1.2], [0.5, 1], 3], ["DESK_contact", [0.9, 1.5], [0.7, 1.5], 2],
    ["AFFICHE_1", [0.8, 1.4], [0, 0.5], 1.5], ["AFFICHE_2", [0.8, 1.4], [0, 0.5], 1.5], ["SOCIAL_linkedin", [1.3, 2.4], [0, 1.4], 1],
    [[-13.4, 0.85, -0.4, 0, 1], [1, 1.4], [0, 0.8], 1.5], [[-11.55, 0.8, -2.85, 1, 0], [1, 1.4], [0, 0.5], 1],
  ],
};

const entre = ([a, b], k) => a + (b - a) * k;

/**
 * @param {{ world, nav, visiteurs, vues: Set<string>, oeuvres: object[], reserves: {x:number,z:number,r:number}[], enVisite: () => boolean,
 *           arrivee: (npc) => void, depart: (npc) => void }} o
 *   oeuvres : l'accrochage de la Salle 3 ; vues : salles à l'écran ; reserves : places à laisser libres (seuils, arrêts de la visite
 *   guidée) ; enVisite : faux tant que le visiteur n'est pas entré ; arrivee, depart : quelqu'un entre au musée ou le quitte.
 */
export function creerFigurants({ world, nav, visiteurs, vues, oeuvres, reserves, enVisite, arrivee, depart }) {
  const { plan, dyn } = world;
  const salles = new Map(plan.rooms.map((r) => [r.id, r]));
  const hasard = Math.random;
  const calme = matchMedia("(prefers-reduced-motion: reduce)"); // alors ils restent à leur place
  const figurants = [];
  let commentateurs = 0;

  /* Où s'arrêter ----------------------------------------------------------- */
  const arrets = [];
  const libres = [...reserves];
  /** `vers` : du côté où l'on se tient, à plat. */
  const arret = (salle, nom, regard, vers, [pres, cote, attrait], reste) => {
    const l = Math.hypot(vers.x, vers.z);
    arrets.push({ salle, nom, regard, dx: vers.x / l, dz: vers.z / l, pres, cote, attrait, ...reste });
  };
  for (const a of plan.art) arret(a.room, a.id, new THREE.Vector3(...a.center), new THREE.Vector3(...a.normal), [[1.8, 3.2], [a.width * 0.3 + 0.6, a.width * 0.3 + 1.6], 3], { oeuvre: a.id });
  for (const o of oeuvres) {
    const recul = 0.9 + o.center[1] * 0.45; // les plus hautes se regardent de plus loin
    arret("expo", o.id, new THREE.Vector3(...o.center), new THREE.Vector3(...o.normal), [[recul, recul + 0.9], [0, 0.6], 1], { oeuvre: o.id });
  }
  for (const s of plan.statues) {
    const salle = [...salles.values()].find((r) => PLACES[r.id] && s.pos[0] > r.min[0] && s.pos[0] < r.max[0] && s.pos[2] > r.min[1] && s.pos[2] < r.max[1]);
    if (!salle) continue;
    arret(salle.id, s.model, new THREE.Vector3(s.pos[0], s.pos[1] + s.height * 0.8, s.pos[2]), { x: Math.sin(s.yaw), z: Math.cos(s.yaw) }, [[1.4, 2.4], [0.2, 0.9], s.height > 1 ? 1.5 : 0.5]);
    libres.push({ x: s.pos[0], z: s.pos[2], r: 1.35 }); // ni derrière le cordon, ni contre le socle
  }
  for (const [salle, liste] of Object.entries(CHOSES)) for (const [quoi, ...place] of liste) {
    if (Array.isArray(quoi)) { arret(salle, "decor", new THREE.Vector3(...quoi), { x: quoi[3], z: quoi[4] }, place); continue; }
    const objet = dyn.get(quoi), f = objet?.userData.frame;
    if (!f) continue;
    // ce qui est posé à plat se lit depuis le bas de sa page
    arret(salle, quoi, f.center, Math.abs(f.normal.y) < 0.6 ? f.normal : f.V.clone().negate(), place, { objet });
  }

  /** Une place libre devant cet arrêt, ou null. */
  function place(a, npc) {
    const { min, max } = salles.get(a.salle);
    for (let i = 0; i < 24; i++) {
      const d = entre(a.pres, hasard()), s = entre(a.cote, hasard()) * (hasard() < 0.5 ? -1 : 1);
      const x = a.regard.x + a.dx * d + a.dz * s, z = a.regard.z + a.dz * d - a.dx * s;
      if (x < min[0] + 0.5 || x > max[0] - 0.5 || z < min[1] + 0.5 || z > max[1] - 0.5) continue;
      if (!nav.walkable(x, z) || !visiteurs.libre(x, z, npc) || libres.some((r) => Math.hypot(r.x - x, r.z - z) < r.r)) continue;
      return { x, z };
    }
    return null;
  }

  /* Où aller --------------------------------------------------------------- */
  /** Ceux qui sont dans cette salle ou s'y rendent ; `deja` : seulement ceux qui y sont et y restent. */
  const dans = (salle, deja = false) => figurants.filter((n) => n.figurant.salle === salle && (!deja || n.salle === salle)).length;
  const auPlus = (salle) => PLACES[salle][1] - (salle === "rouge" ? commentateurs : 0);
  const auMoins = (salle) => (salle === "rouge" && commentateurs ? 0 : PLACES[salle][0]);

  function salleSuivante(ici) {
    const trop = dans(ici) > auPlus(ici);
    if (!trop && (dans(ici, true) <= auMoins(ici) || hasard() > AILLEURS)) return ici; // la salle ne se vide jamais
    const ouvertes = Object.keys(PLACES).filter((s) => s !== ici && dans(s) < auPlus(s));
    return ouvertes[Math.floor(hasard() * ouvertes.length)] ?? ici;
  }

  /** Un arrêt de cette salle et la place où s'y tenir : du nouveau, plutôt près de lui, où personne d'autre ne va. */
  function arretDans(salle, npc, noms = []) {
    const pris = new Set([...figurants.map((n) => n.figurant.arret), ...(npc?.figurant.vus ?? [])]);
    let choix = arrets.filter((a) => a.salle === salle && !pris.has(a) && (!noms.length || noms.includes(a.nom)));
    while (choix.length) {
      const poids = choix.map((a) => a.attrait / (1 + (npc ? Math.hypot(a.regard.x - npc.x, a.regard.z - npc.z) / 4 : 0)));
      let k = hasard() * poids.reduce((s, p) => s + p, 0), i = 0;
      while (i < choix.length - 1 && (k -= poids[i]) > 0) i++;
      const p = place(choix[i], npc);
      if (p) return { ...p, arret: choix[i] };
      choix = choix.filter((_, j) => j !== i);
    }
    return null;
  }

  /** Destination suivante, demandée par world/visitors.js ; null : il reste où il est. */
  function choisir(npc) {
    if (!enVisite() || calme.matches) return null;
    const f = npc.figurant;
    const but = arretDans(salleSuivante(f.salle), npc);
    if (!but) return null;
    f.arret = but.arret;
    f.salle = but.arret.salle;
    f.vus = [...f.vus, but.arret].slice(-4);
    return { x: but.x, z: but.z, regard: but.arret.regard, duree: 12 + hasard() * 18 };
  }

  /* Qui est là ------------------------------------------------------------- */
  /** Un interprète dont personne ne tient le rôle parmi eux ; si possible, un visage que l'on ne croise pas déjà. */
  function interpreteLibre() {
    const roles = new Set(figurants.map((n) => PERSONNES[n.personne.indice].role)), visages = new Set(visiteurs.npcs.map((n) => n.personne.indice));
    const possibles = PERSONNES.filter((p) => p.indice < PUBLICS && !roles.has(p.role));
    const nouveaux = possibles.filter((p) => !visages.has(p.indice));
    const choix = nouveaux.length ? nouveaux : possibles;
    return choix[Math.floor(hasard() * choix.length)]?.indice;
  }
  function faireEntrer(salle, noms) {
    const but = arretDans(salle, null, noms), indice = interpreteLibre();
    if (!but || indice === undefined) return;
    const { regard } = but.arret;
    const npc = visiteurs.entrer(coder(indice, Math.floor(hasard() * 2048)), {
      id: `figurant-${indice}`, nom: PERSONNES[indice].nom, x: but.x, z: but.z, yaw: Math.atan2(regard.x - but.x, regard.z - but.z), regard, choisir,
      duree: 3 + hasard() * 14, figurant: { salle, arret: but.arret, vus: [but.arret], paroles: {} },
    });
    if (!npc) return;
    figurants.push(npc);
    arrivee(npc);
  }
  function faireSortir(npc) {
    figurants.splice(figurants.indexOf(npc), 1);
    visiteurs.remove(npc.id);
    depart(npc);
  }

  /** Autant de figurants que de places laissées par les commentateurs ; les allées et venues se font hors de vue, et sans vider une salle. */
  function ajuster() {
    const aLAbri = (salle) => !enVisite() || !vues.has(salle);
    const enTrop = figurants.length - (EFFECTIF - Math.min(commentateurs, DEPART.filter(([s]) => s === "rouge").length));
    if (enTrop > 0) {
      const partant = figurants.filter((n) => !n.shown && n !== visiteurs.talking && aLAbri(n.salle) && dans(n.figurant.salle) > auMoins(n.figurant.salle))
        .sort((a, b) => (b.salle === "rouge") - (a.salle === "rouge"))[0];
      if (partant) faireSortir(partant);
    } else if (enTrop < 0) {
      const salle = Object.keys(PLACES).filter((s) => aLAbri(s) && dans(s) < auPlus(s)).sort((a, b) => dans(a) - dans(b))[0];
      if (salle) faireEntrer(salle);
    }
    return enTrop;
  }

  if (visiteurs.figure) for (const [salle, ...noms] of DEPART.slice(0, EFFECTIF)) faireEntrer(salle, noms);

  let horloge = 0;
  return {
    arrets,
    figurants,
    /** Combien de visiteurs les commentaires ont amenés. */
    laisserPlace(n) {
      commentateurs = n;
      if (visiteurs.figure && !enVisite()) for (let i = 0; i < EFFECTIF && ajuster(); i++);
    },
    update(dt) {
      if (!visiteurs.figure || (horloge -= dt) > 0) return;
      horloge = 0.5;
      ajuster();
    },
  };
}
