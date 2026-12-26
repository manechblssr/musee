"""
Les têtes : un même gabarit de crâne et de visage, réglé pour chaque personne. Toutes sont modelées dans le même repère : tête
droite, yeux vers z = 1.59, pivot du cou en PIVOT ; chaque corps les met ensuite à son échelle.
"""
import numpy as np
from scipy.spatial import cKDTree

import formes as f
import leger
import regard
from anatomie import levres, oreille
from atelier import melanger, sculpter
from formes import creux, doux, ell, inter, libre, loft, miroir, moins, poser, somme, tube, union

PIVOT = np.array([0, 0.035, 1.37])


def ligne(peau, pts, avance=0.0):
    """Pose sur le visage une ligne donnée de face par ses points (x, z)."""
    r = []
    for x, z in pts:
        p, n = poser(peau, x, z)
        r.append(p + n * avance)
    return np.array(r)


def visage(g):
    """
    Peau de la tête et du cou. `g` décrit la personne ; cotes en mètres. Renvoie (forme, repères) : les yeux, les paupières,
    les sourcils et les poils viennent s'y poser.
    """
    crane = ell(*g["crane"])
    face = loft(g["face"], expo=g.get("carrure", 2.15), rond=g.get("rond", 0.02))
    plus = [ell(*v[:3]) for v in g.get("volumes", [])]
    plus = [miroir(x) if abs(x.c[0]) > 1e-4 else x for x in plus]
    corps = union(crane, face, *plus, k=g.get("k", 0.045))
    corps = lisse = regard.envelopper(corps, g)
    # nez
    nez = [tube([p for p, _ in g["arete"]], [r for _, r in g["arete"]])]
    nez += [miroir(ell(c, r)) if abs(c[0]) > 1e-4 else ell(c, r) for c, r in g["nez"]]
    corps = union(corps, union(*nez, k=g.get("k_nez", 0.016)), k=g.get("k_pose_nez", 0.022))
    if g.get("narines"):
        corps = moins(corps, *[miroir(ell(c, r)) for c, r in g["narines"]], k=0.005)
    # bouche : la ligne est posée sur le visage, puis les lèvres et la fente la suivent
    b = g["bouche"]
    p = ligne(lisse, b["pts"], 0.0) if b.get("pts") else None
    if b.get("haut"):
        q = p + np.array([0, b.get("retrait", 0.004), 0])
        corps = union(corps, union(*levres(q, b["haut"], b["bas"], b.get("ouvert", 0.0), b.get("avance", 0.0)), k=0.003), k=b.get("k", 0.012))
    if b.get("pts") and b.get("fente", 0.0016):
        # vraie fente, plus haute au fond : la mâchoire s'ouvre sans étirer les lèvres
        o = np.argsort(p[:, 0])
        L = f.courbe(p[o], 41)
        x0, x1 = L[0, 0], L[-1, 0]
        droit = 1 / np.sqrt(1 + np.gradient(L[:, 2], L[:, 0]) ** 2)                   # un sourire monte : la fente garde sa largeur, mesurée en travers

        def fente(P):
            x = P[:, 0]
            z, y = np.interp(x, L[:, 0], L[:, 2]), np.interp(x, L[:, 0], L[:, 1])
            t = np.clip((x - x0) / (x1 - x0), 0, 1)
            fond = 0.006 + 0.016 * np.clip(1 - np.abs(2 * t - 1) ** 2.5, 0, 1)
            h = b.get("fente", 0.0018) * (0.30 + 0.70 * np.clip(1 - np.abs(2 * t - 1) ** 3, 0, 1)) + 0.0020 * doux(0.000, 0.010, P[:, 1] - y)      # elle s'éteint aux commissures
            return np.maximum(np.maximum(np.abs(P[:, 2] - z) * np.interp(x, L[:, 0], droit) - h, P[:, 1] - y - fond), np.maximum(x0 + 0.0015 - x, x - x1 + 0.0015))

        corps = moins(corps, libre(fente, (0, L[:, 1].mean(), L[:, 2].mean()), (x1 - x0) / 2 + 0.03), k=0.0012)
        p = L                                                                         # la mâchoire et le fard suivent la même courbe que la fente
    if b.get("rire"):
        p, corps = rire(g, b["rire"], lisse, corps)
    o = g["oreille"]
    if o:
        corps = union(corps, miroir(oreille(o[0], o[1], **(o[2] if len(o) > 2 else {}))), k=0.008)
    if g.get("cou"):
        corps = union(corps, tube(g["cou"][0], g["cou"][1]), k=g.get("k_cou", 0.03))
    plis = []
    for x, z_pts, larg, prof in ((0, *pl) for pl in g.get("plis", [])):
        for s in (1, -1):
            plis.append(creux(ligne(lisse, [(s * a, z) for a, z in z_pts]), larg, prof))
    for z_pts, larg, prof in g.get("rides", []):
        plis.append(creux(ligne(lisse, z_pts), larg, prof))
    if g.get("relief"):
        plis.append(g["relief"])
    if plis:
        corps = f.relief(corps, somme(*plis))
    return regard.percer(corps, g), dict(lisse=lisse, bouche=p)


def contour_du_rire(haut, bas, n=33):
    """
    Les deux bords d'une bouche ouverte, vus de face : des courbes, pas des segments, qui se rejoignent en un coin arrondi.
    """
    h, b = (f.courbe(np.array(sorted(l), float), 129) for l in (haut, bas))
    x0, x1 = max(h[0, 0], b[0, 0]), min(h[-1, 0], b[-1, 0])
    x = (x0 + x1) / 2 - (x1 - x0) / 2 * np.cos(np.linspace(0, np.pi, n))                # plus serré vers les coins, où la courbe tourne
    zh, zb = (np.interp(x, np.maximum.accumulate(l[:, 0]), l[:, 1]) for l in (h, b))
    t = np.abs(2 * (x - x0) / (x1 - x0) - 1)
    mi = (zh + zb) / 2
    e = np.maximum(1 - t ** 9, 0) ** 0.5                                                             # la hauteur s'annule en rond au coin, au lieu d'y tomber à pic
    zh, zb = mi + (zh - mi) * e, mi + (zb - mi) * e
    return np.stack([x, zh], 1), np.stack([x, zb], 1)


def rire(g, r, lisse, corps):
    """
    Bouche ouverte : `haut` et `bas` sont les bords des lèvres vus de face, du coin droit au coin gauche. Creuse la bouche et pose les
    lèvres ; les dents et la langue sont des pièces à part (voir `dents`).
    """
    ph, pb = contour_du_rire(r["haut"], r["bas"])
    ph, pb = ligne(lisse, ph), ligne(lisse, pb)
    x0, x1 = min(ph[0, 0], ph[-1, 0]), max(ph[0, 0], ph[-1, 0])
    xm = max(abs(x0), abs(x1))
    prof = r.get("prof", 0.036)

    def cavite(P):
        x = P[:, 0]
        zh, zb = np.interp(x, ph[:, 0], ph[:, 2]), np.interp(x, pb[:, 0], pb[:, 2])
        y0 = np.interp(x, ph[:, 0], (ph[:, 1] + np.interp(ph[:, 0], pb[:, 0], pb[:, 1])) / 2)
        return np.maximum(np.maximum(np.maximum(P[:, 2] - zh, zb - P[:, 2]) * 0.85, np.maximum(x - x1, x0 - x)), P[:, 1] - y0 - prof)

    corps = moins(corps, libre(cavite, (0, ph[:, 1].min(), (ph[:, 2].max() + pb[:, 2].min()) / 2), xm + prof), k=0.004)
    f_ = 0.35 + 0.65 * np.clip(1 - np.abs(2 * (ph[:, 0] - x0) / (x1 - x0) - 1) ** 2.5, 0, 1)
    h, l = r.get("levres", (0.006, 0.008))
    corps = union(corps, union(tube(ph + [0, 0.002, h * 0.45], h * f_), tube(pb + [0, 0.002, -l * 0.45], l * f_), k=0.004), k=g["bouche"].get("k", 0.010))
    g["_rire"] = (ph, pb)
    return (ph + pb) / 2 if len(ph) == len(pb) else ph, corps


# largeur et hauteur de chaque dent, du milieu vers le fond : incisive centrale, latérale, canine, prémolaires
DENTS_HAUT = ((1.00, 1.00), (0.80, 0.88), (0.86, 0.97), (0.78, 0.84), (0.80, 0.80), (1.10, 0.76), (1.10, 0.72))
DENTS_BAS = ((0.62, 1.00), (0.68, 0.98), (0.78, 1.04), (0.80, 0.92), (0.82, 0.88), (1.10, 0.84), (1.10, 0.80))


def dents(g, haut=0.013, recul=0.007, trou=None, bas=None, langue="#C4605C", large=0.0125, garde=None, milieu=None):
    """
    Rangée de dents du haut (et du bas), posée derrière la lèvre, et la langue. `large` : largeur d'une incisive centrale ; `trou` :
    (x, largeur) d'une dent manquante ; `garde` : nombre de dents de chaque côté (le reste n'a pas poussé) ; `milieu` : abscisse où elles commencent.
    """
    ph, pb = (l[np.argsort(l[:, 0])] for l in g["_rire"])
    x0, x1 = ph[0, 0], ph[-1, 0]
    xm = (x0 + x1) / 2 if milieu is None else milieu

    def dent(x, table):
        """Pour une abscisse : sa place dans la dent (-1 à 1), la demi-largeur et la hauteur de celle-ci, son rang."""
        b = np.cumsum([0.0] + [l * large for l, _ in table])
        a = np.abs(x - xm)
        i = np.clip(np.searchsorted(b, a, side="right") - 1, 0, len(table) - 1)
        w = (b[i + 1] - b[i]) / 2
        return np.clip((a - b[i]) / w - 1, -1, 1), w, np.array([h for _, h in table])[i], i

    def rangee(ligne_, sens, h, table):
        def d(P):
            z = np.interp(P[:, 0], ligne_[:, 0], ligne_[:, 2])
            u, w, k, i = dent(P[:, 0], table)
            # l'arcade recule vers les coins, chaque dent bombe, son bord s'arrondit
            y = np.interp(P[:, 0], ligne_[:, 0], ligne_[:, 1]) + recul + 0.9 * (P[:, 0] - xm) ** 2 / max(x1 - x0, 1e-3) + 0.0016 * u * u
            t = (P[:, 2] - z) * sens
            e = np.maximum(np.abs(P[:, 1] - y - 0.004) - 0.004, np.maximum(-t - 0.006, t - h * k + 0.0016 * np.abs(u) ** 3))
            e = e + 0.0013 * np.exp(-((1 - np.abs(u)) * w / 0.0008) ** 2)
            e = np.maximum(e, np.maximum(x0 + 0.003 - P[:, 0], P[:, 0] - x1 + 0.003))
            if garde:
                e = np.maximum(e, np.abs(P[:, 0] - xm) - sum(l for l, _ in table[:garde]) * large + 0.0008)
            if trou:
                e = np.maximum(e, trou[1] / 2 - np.abs(P[:, 0] - trou[0]))
            return e * 0.75
        return libre(d, ((x0 + x1) / 2, ligne_[:, 1].mean() + 0.01, ligne_[:, 2].mean()), (x1 - x0) / 2 + 0.03)

    def email(ligne_, sens, h, table):
        """Ivoire : plus chaud vers la gencive, ombré entre les dents et vers le fond de la bouche."""
        def fn(v, n, c):
            u, w, k, i = dent(v[:, 0], table)
            t = (v[:, 2] - np.interp(v[:, 0], ligne_[:, 0], ligne_[:, 2])) * sens
            c = melanger(c, "#D9B79A", doux(h * 0.55, -0.002, t) * 0.45)
            c = melanger(c, "#8C5F4C", np.exp(-((1 - np.abs(u)) * w / 0.0010) ** 2) * 0.42)
            return c * (1 - 0.42 * doux(0.30, 1.0, np.abs(v[:, 0] - xm) / ((x1 - x0) / 2)))[:, None]
        fn.rugueux = lambda v, n: np.full(len(v), 0.26)
        return fn

    P = [sculpter("dents", rangee(ph, -1, haut, DENTS_HAUT), 0.0010, "#EFE6D6", "plastique", budget=230, dense=1.4, tete=True, peindre=email(ph, -1, haut, DENTS_HAUT))]
    if bas:
        P.append(sculpter("dentsbas", rangee(pb, 1, bas, DENTS_BAS), 0.0010, "#E6DBC9", "plastique", os="machoire", budget=120, dense=1.2, tete=True, peindre=email(pb, 1, bas, DENTS_BAS)))
    c = pb[len(pb) // 2]
    P.append(sculpter("langue", inter(ell(c + [0, 0.024, 0.0005], ((x1 - x0) * 0.30, 0.022, 0.0095)), libre(lambda V: np.interp(V[:, 0], pb[:, 0], pb[:, 2]) - 0.004 - V[:, 2])), 0.0016, langue, "peau", os="machoire", budget=60, tete=True))
    return P


def poids_visage(g, rep, cou=(1.345, 1.265)):
    """La mâchoire ouvre la lèvre du bas et le menton ; le bas du cou reste au buste, mais pas le menton, qui descend parfois plus bas que lui."""
    b = rep["bouche"]
    o = np.argsort(b[:, 0])
    demi = float(np.abs(b[:, 0]).max())
    menton = g["face"][0][0]
    large = g.get("large_machoire", 0.115)
    axe, rayon = np.array(g["cou"][0], float), np.array(g["cou"][1], float)

    def w(v):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
        zm = np.interp(v[:, 0], b[o, 0], b[o, 2])
        flou = 0.0012 + 0.030 * doux(demi * 0.82, demi * 1.5, x)
        s = doux(flou, -flou, z - zm)
        a = doux(large, large * 0.42, x) * doux(0.03, -0.05, y) * doux(menton - 0.075, menton - 0.010, z)
        m = s * a
        pres = np.hypot(x, y - np.interp(z, axe[:, 2], axe[:, 1])) / np.interp(z, axe[:, 2], rayon)
        t = doux(cou[0], cou[1], z) * doux(1.9, 1.15, pres)
        return {"tete": (1 - m) * (1 - t), "machoire": m * (1 - t), "torse": t}

    return w


def traits(g, rep):
    """Où garder des triangles sur le visage : lèvres et coins de la bouche, narines, bord des paupières."""
    from scipy.spatial import cKDTree
    L = [rep["bouche"]] if "_rire" not in g else list(g["_rire"])
    levres_ = cKDTree(np.concatenate([f.courbe(np.asarray(l)[np.argsort(np.asarray(l)[:, 0])], 61) for l in L]))
    coins = cKDTree(np.array([l[i] for l in (np.asarray(l)[np.argsort(np.asarray(l)[:, 0])] for l in L) for i in (0, -1)]))
    yeux_ = regard.garder(g)

    def w(v):
        r = 0.75 * np.exp(-(levres_.query(v)[0] / 0.011) ** 2)
        r = np.maximum(r, np.exp(-(coins.query(v)[0] / 0.013) ** 2))
        for c, _ in g.get("narines") or ():
            for s in (1, -1):
                r = np.maximum(r, 0.5 * np.exp(-(((v - np.array(c) * [s, 1, 1]) ** 2).sum(1)) / 0.009 ** 2))
        return np.maximum(r, yeux_(v))

    return w


def articulations(g, pieces, pivot_machoire=None):
    """Pivots propres à la tête : yeux, paupières, sourcils, mâchoire, mèche."""
    ex, ey, ez, er = g["oeil"]
    j = dict(oeilG=(ex, ey, ez), oeilD=(-ex, ey, ez), paupiereG=(ex, ey, ez), paupiereD=(-ex, ey, ez), machoire=pivot_machoire or (0, 0.030, ez - 0.115))
    for p in pieces:
        if p.nom.startswith("sourcil"):
            j[p.nom] = p.v.mean(0) * [1, 0, 1] + [0, 0.02, 0]                           # au cœur du crâne : tourner le fait glisser sur le front
    if "meche" in g:
        j["meche"] = g["meche"]
    return {k: np.asarray(v, float) for k, v in j.items()}


def fermeture(g):
    """Degrés à faire tourner à chaque paupière du haut (gauche, droite) pour fermer l'œil."""
    return [round(o.fermeture(), 1) for o in regard.ouvertures(g)]


def paupieres_haut(g, peau, sss):
    return regard.paupieres(g, peau, sss, rougir)


def rougir(c, m, sss):
    """Le sang affleure : la peau tire vers sa teinte profonde."""
    t = f.lineaire(sss)
    m = np.clip(np.asarray(m, float), 0, 1)[:, None]
    return c * (1 - m) + c * (t / t.max()) * m


def tache(v, centre, r):
    return np.exp(-(((v - np.asarray(centre)) / np.asarray(r)) ** 2).sum(1))


def carnation(g, reperes, sss, levre=None, force=1.0, plus=None):
    """Joues, bout du nez, oreilles, lèvres et contour des yeux ; `plus(v, n, c)` ajoute les détails propres à la personne."""
    ex, ey, ez, er = g["oeil"]
    nz = g["nez"][0]
    ox, oy, oz = g["oreille"][0] if g["oreille"] else (0.15, 0.04, 1.5)
    ot = g["oreille"][1] if g["oreille"] else 0.01
    joue = g.get("joue", (ex * 1.42, ey - 0.02, ez - er * 1.75))
    rj = g.get("rj", (0.046, 0.05, 0.036))
    fard = g.get("fard_joue", 0.18)
    b = reperes["bouche"]
    ordre = np.argsort(b[:, 0])
    ouverte = g.get("_rire")
    cerne = g.get("cerne")
    O = regard.ouvertures(g)

    def peindre(v, n, c):
        x, y, z = v.T
        sombre = c * 0.10 + 0.004
        for o in O:
            _, _, b_, rho, u, _ = o.ecarts(v)
            b_ = b_ / o.r
            devant = y < o.c[1]
            if cerne:                                                                 # nuits courtes : l'ombre part du coin du nez et s'éteint vers la tempe
                larg = o.s * (x - o.c[0]) / o.r                                       # à plat : l'abscisse de l'œil se tasse au flanc du nez
                bande = doux(0.02, 0.12, b_) * doux(cerne[2], cerne[2] * 0.35, b_) * np.interp(larg, [o.nez[0] - 0.20, o.nez[0] + 0.05, o.nez[0] + 0.40, o.tempe[0]], [0.0, 0.7, 1.0, 0.1]) * doux(0.10, -0.12, (z - o.c[2]) / o.r)
                c = melanger(c, cerne[0], bande * devant * (rho < 1.8) * cerne[1])
            c = rougir(c, 0.35 * doux(1.085, 1.030, rho) * (b_ > -0.03) * (b_ < 0.10) * devant, sss)          # le bord de la paupière du bas, à peine rosé
            # les cils du bas : à peine une ombre œil ouvert, la ligne où les deux paupières se rejoignent œil fermé
            cils = np.exp(-((b_ - 0.030) / 0.032) ** 2) * doux(1.045, 1.085, rho) * doux(1.22, 1.16, rho) * doux(o.nez[0] + 0.05, o.nez[0] + 0.40, u)
            c = melanger(c, sombre, cils * devant * 0.55)
        m = tache(v, nz[0], (0.036, 0.040, 0.032)) * g.get("fard_nez", 0.26)
        for s in (1, -1):
            m = m + tache(v, (s * joue[0], joue[1], joue[2]), rj) * fard
            m = m + tache(v, (s * (ox + ot * 0.3), oy, oz), (ot * 0.7, ot * 1.1, ot * 1.1)) * 0.36
        c = rougir(c, np.clip(m * force, 0, 0.75), sss)
        if ouverte:
            ph, pb = (l[np.argsort(l[:, 0])] for l in ouverte)
            zh, zl = np.interp(x, ph[:, 0], ph[:, 2]), np.interp(x, pb[:, 0], pb[:, 2])
            ys = np.interp(x, ph[:, 0], ph[:, 1])
            larg = (x > ph[0, 0]) & (x < ph[-1, 0])
            h_, l_ = g["bouche"]["rire"].get("levres", (0.006, 0.008))
            milieu, demi = (ph[0, 0] + ph[-1, 0]) / 2, (ph[-1, 0] - ph[0, 0]) / 2
            f_ = 0.35 + 0.65 * np.clip(1 - np.abs((x - milieu) / demi) ** 2.5, 0, 1)
            lv = np.maximum(doux(1.5, 1.1, np.abs(z - zh - h_ * 0.45) / (h_ * f_)), doux(1.5, 1.1, np.abs(z - zl + l_ * 0.45) / (l_ * f_))) * larg * (y < ys + 0.016)
            c = melanger(c, levre, lv * g["bouche"].get("fard", 0.62)) if levre else rougir(c, lv * 0.45, sss)
            c = melanger(c, "#7A2E2A", doux(0.004, 0.010, y - ys) * (z < zh + 0.004) * (z > zl - 0.004) * larg * (y < ys + 0.05))
            return plus(v, n, c) if plus else c
        zb = np.interp(x, b[ordre, 0], b[ordre, 2])
        yb = np.interp(x, b[ordre, 0], b[ordre, 1])
        milieu, demi = (b[ordre[-1], 0] + b[ordre[0], 0]) / 2, (b[ordre[-1], 0] - b[ordre[0], 0]) / 2                  # une bouche de travers n'est pas centrée
        fin = np.clip(1 - np.abs((x - milieu) / demi) ** 3, 0, 1) * (np.abs(x - milieu) < demi)
        k = g["bouche"]
        hh = np.where(z > zb, k.get("haut", 0.004) * 1.75 + k.get("ouvert", 0), k.get("bas", 0.006) * 1.75 + k.get("ouvert", 0)) * (0.35 + 0.65 * fin)
        lev = doux(1.12, 0.82, np.abs(z - zb) / np.maximum(hh, 1e-4)) * (fin > 0) * (y < yb + 0.012)
        c = melanger(c, levre or c, lev * g["bouche"].get("fard", 0.62)) if levre else rougir(c, lev * 0.4, sss)
        # l'intérieur de la bouche
        c = melanger(c, "#6E2A28", doux(0.004, 0.011, y - yb) * (np.abs(z - zb) < 0.0045 + k.get("ouvert", 0)) * (np.abs(x - milieu) < demi * 0.97) * (y < yb + 0.04))
        return plus(v, n, c) if plus else c

    peindre.rugueux = satin(g, reperes)
    return peindre


def satin(g, reperes):
    """Rugosité de la peau : mate sur les joues, la mâchoire et le cou, satinée là où le sébum affleure (front, nez, pommettes), plus lisse sur les lèvres."""
    ex, ey, ez, er = g["oeil"]
    nz = g["nez"][0]
    if g.get("_rire"):
        L = [(l[np.argsort(l[:, 0])], h) for l, h in zip(g["_rire"], g["bouche"]["rire"].get("levres", (0.006, 0.008)))]
    else:
        b = np.asarray(reperes["bouche"])
        L = [(b[np.argsort(b[:, 0])], max(g["bouche"].get("haut", 0.004), g["bouche"].get("bas", 0.006)) * 1.5 + g["bouche"].get("ouvert", 0))]

    def fn(v, n):
        x, y, z = v.T
        r = np.full(len(v), 0.62)
        zones = [((0, ey, ez + er * 1.75), (0.070, 0.09, 0.036), 0.45), ((0, ey, ez + er * 0.2), (0.020, 0.07, 0.040), 0.47), (nz[0], (0.030, 0.034, 0.024), 0.42)]
        zones += [((s * ex * 1.32, ey, ez - er * 1.25), (0.034, 0.055, 0.022), 0.45) for s in (1, -1)]
        for c, t, lisse in zones:
            r = r + (lisse - r) * tache(v, c, t)
        for l, h in L:
            dans = (x > l[0, 0]) & (x < l[-1, 0]) & (y < np.interp(x, l[:, 0], l[:, 1]) + 0.012)
            r = r + (0.39 - r) * doux(1.4, 0.8, np.abs(z - np.interp(x, l[:, 0], l[:, 2])) / h) * dans
        return r

    return fn


def bosse(centre, rayons, h):
    """Chair poussée d'un seul côté : gonfle la peau de `h` mètres autour d'un point."""
    c, r = f.vec(centre), f.vec(rayons)
    return lambda P: f.F(h) * np.exp(-(((P - c) / r) ** 2).sum(1))


def plis_du_bas(g, s, *plis):
    """Plis sous l'œil, parallèles à son bord : (distance, x0, x1, courbure, largeur, profondeur), en rayons de globe puis en mètres."""
    o = regard.Ouverture(g, s)
    return [(o.suivre("bas", d, x0, x1, courbure=c), larg, prof) for d, x0, x1, c, larg, prof in plis]


def plis_peints(g, sss, force=0.5):
    """Le fond des plis de `g["rides"]`, plus rouge et plus sombre que la peau : sous une lumière de face, le creux seul ne se lit pas."""
    L = [(f.courbe(np.array(pts), 41), larg, min(prof / 0.0042, 1.0)) for pts, larg, prof in g["rides"] if prof > 0]      # un pli léger se peint légèrement

    def fn(v, n, c):
        dev, m = np.flatnonzero(v[:, 1] < -0.03), np.zeros(len(v))
        for q, larg, creuse in L:
            d, i = cKDTree(q).query(v[dev][:, [0, 2]])
            m[dev] = np.maximum(m[dev], creuse * np.exp(-(d / (larg * 0.55)) ** 2) * np.clip(np.minimum(i, 40 - i) / 12, 0, 1))
        return rougir(c, m * force, sss) * (1 - 0.35 * force * m)[:, None]

    return fn


def deux_levres(c, v, ligne, haut, bas, hauteurs, force=0.85, sous=None):
    """Lèvre du haut et lèvre du bas de deux teintes, fondues dans la peau. `ligne` : la fente ; `sous` : le bord de la lèvre du bas quand la bouche est ouverte."""
    x, y, z = v.T
    for l, teinte, h, sens in ((ligne, haut, hauteurs[0], 1), (ligne if sous is None else sous, bas, hauteurs[1], -1)):
        l = np.asarray(l)[np.argsort(np.asarray(l)[:, 0])]
        t = np.clip((x - l[0, 0]) / (l[-1, 0] - l[0, 0]), 0, 1)
        fin = np.clip(1 - np.abs(2 * t - 1) ** 3, 0, 1)
        d = (z - np.interp(x, l[:, 0], l[:, 2])) * sens
        m = doux(1.25, 0.70, d / (h * (0.30 + 0.70 * fin))) * (d > -0.003) * (fin > 0) * (y < np.interp(x, l[:, 0], l[:, 1]) + 0.012)
        c = melanger(c, teinte, m * force)
    return c


def effiler(pts, larg, n=13):
    """Un sourcil naît étroit près du nez, s'épaissit au premier tiers et finit en pointe vers la tempe."""
    t = np.linspace(0, 1, n)
    env = np.interp(t, [0, 0.08, 0.26, 0.66, 0.88, 1], [0.42, 0.74, 1.0, 0.90, 0.52, 0.20])
    return f.courbe(np.array(pts), n), np.maximum(f.courbe(np.array(larg), n)[:, 0] * env, 0.0013)


def poils(sens, pas=0.0066, prof=0.0010):
    """Creux obliques entre les poils : ils montent vers la tempe, jamais tout à fait réguliers."""
    def fn(s, a):
        p = 2 * np.pi * (s / pas - sens * 2.3 * np.cos(a) + 0.10 * np.sin(s * 410) + 0.12 * np.sin(s * 173 + 3 * np.cos(a)))
        return prof * (0.5 - 0.5 * np.cos(p)) ** 0.8 * (0.75 + 0.25 * np.sin(s * 260))
    return fn


def sourcils(peau, pts, larg, couleur, epais=0.62, avance=0.004, sillons=None, D=None):
    """Les deux sourcils, posés à plat sur l'arcade ; `D` : points propres au sourcil droit (en x positif) pour une mimique, ou (points, largeurs)."""
    P, gauche = [], (pts, larg)
    droite = gauche if D is None else D if isinstance(D, tuple) else (D, larg)
    base = f.lineaire(couleur)
    for s, nom, (pts, larg) in ((1, "G", gauche), (-1, "D", droite)):
        pts, larg = effiler(pts, larg)
        L = ligne(peau, [(s * x, z) for x, z in pts], min(avance, 0.004) * 0.6)
        q = [(w, max(w * epais * 0.62, 0.0011)) for w in larg]
        axe = cKDTree(L)

        def peindre(v, n, c, axe=axe):                                                  # la peau se devine au bord, entre les poils
            m = np.clip(n[:, 1] * -1.0, 0, 1)
            return c * (0.78 + 0.34 * m)[:, None] + base * 0.10 * doux(0.35, 0.95, n[:, 2])[:, None]

        P.append(sculpter("sourcil" + nom, tube(L, q, n=21, haut=(0, -1, 0.15), motif=poils(s)), 0.0011, couleur, "cheveux", os="sourcil" + nom, tete=True, peindre=peindre,
                          bas=leger.tuyau(L, q, 12, 9, haut=(0, -1, 0.15), maigre=0.0005),
                          loin=leger.tuyau(L, q, 5, 5, haut=(0, -1, 0.15), calotte=0)))
    return P
