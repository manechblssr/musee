"""
Les têtes : un même gabarit de crâne et de visage, réglé pour chaque personne. Toutes sont modelées dans le même repère : tête
droite, yeux vers z = 1.59, pivot du cou en PIVOT ; chaque corps les met ensuite à son échelle.
"""
import numpy as np

import formes as f
import leger
from anatomie import levres, oreille, paupiere, sourcil, yeux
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
    ex, ey, ez, er = g["oeil"]
    orb = g.get("orbite", 1.0)
    corps = moins(corps, miroir(ell((ex * 1.02, ey - er * 0.62, ez + er * 0.05), (er * 1.10 * orb, er * 0.92, er * 1.0 * orb))), k=er * 0.6)
    lisse = corps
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
            h = b.get("fente", 0.0018) + 0.0020 * doux(0.000, 0.010, P[:, 1] - y)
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
    corps = union(corps, *paupieres_bas(g), k=g.get("k_paupiere", 0.006))
    return corps, dict(lisse=lisse, bouche=p)


def rire(g, r, lisse, corps):
    """
    Bouche ouverte : `haut` et `bas` sont les bords des lèvres vus de face, du coin droit au coin gauche. Creuse la bouche et pose les
    lèvres ; les dents et la langue sont des pièces à part (voir `dents`).
    """
    ph, pb = ligne(lisse, r["haut"]), ligne(lisse, r["bas"])
    x0, x1 = min(ph[0, 0], ph[-1, 0]), max(ph[0, 0], ph[-1, 0])
    xm = max(abs(x0), abs(x1))
    prof = r.get("prof", 0.036)

    def cavite(P):
        x = P[:, 0]
        zh, zb = np.interp(x, ph[:, 0], ph[:, 2]), np.interp(x, pb[:, 0], pb[:, 2])
        y0 = np.interp(x, ph[:, 0], (ph[:, 1] + np.interp(ph[:, 0], pb[:, 0], pb[:, 1])) / 2)
        return np.maximum(np.maximum(np.maximum(P[:, 2] - zh, zb - P[:, 2]) * 0.85, np.maximum(x - x1, x0 - x)), P[:, 1] - y0 - prof)

    corps = moins(corps, libre(cavite, (0, ph[:, 1].min(), (ph[:, 2].max() + pb[:, 2].min()) / 2), xm + prof), k=0.004)
    n = len(ph)
    f_ = 0.35 + 0.65 * np.clip(1 - np.abs(np.linspace(-1, 1, n)) ** 2.5, 0, 1)
    h, l = r.get("levres", (0.006, 0.008))
    corps = union(corps, union(tube(ph + [0, 0.002, h * 0.45], h * f_), tube(pb + [0, 0.002, -l * 0.45], l * f_), k=0.004), k=g["bouche"].get("k", 0.010))
    g["_rire"] = (ph, pb)
    return (ph + pb) / 2 if len(ph) == len(pb) else ph, corps


def dents(g, haut=0.013, recul=0.007, trou=None, bas=None, langue="#C4605C"):
    """Rangée de dents du haut (et du bas), posée derrière la lèvre ; `trou` : (x, largeur) d'une dent manquante. Et la langue."""
    ph, pb = g["_rire"]
    x0, x1 = ph[0, 0], ph[-1, 0]

    def rangee(ligne_, sens, h):
        def d(P):
            z = np.interp(P[:, 0], ligne_[:, 0], ligne_[:, 2])
            y = np.interp(P[:, 0], ligne_[:, 0], ligne_[:, 1]) + recul
            t = (P[:, 2] - z) * sens
            fente = 0.0012 * np.exp(-((((P[:, 0] + 0.006) % 0.012) - 0.006) / 0.0011) ** 2)
            e = np.maximum(np.abs(P[:, 1] - y - 0.004) - 0.004, np.maximum(-t - 0.006, t - h)) + fente
            e = np.maximum(e, np.maximum(x0 + 0.003 - P[:, 0], P[:, 0] - x1 + 0.003))
            if trou:
                e = np.maximum(e, trou[1] / 2 - np.abs(P[:, 0] - trou[0]))
            return e * 0.8
        return libre(d, ((x0 + x1) / 2, ligne_[:, 1].mean(), ligne_[:, 2].mean()), (x1 - x0) / 2 + 0.03)

    P = [sculpter("dents", rangee(ph, -1, haut), 0.0012, "#F3ECE0", "cuir", budget=130, dense=1.0, tete=True)]
    if bas:
        P.append(sculpter("dentsbas", rangee(pb, 1, bas), 0.0012, "#EDE5D8", "cuir", os="machoire", budget=70, tete=True))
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
    ex, ey, ez, er = g["oeil"]

    def w(v):
        r = 0.75 * np.exp(-(levres_.query(v)[0] / 0.011) ** 2)
        r = np.maximum(r, np.exp(-(coins.query(v)[0] / 0.013) ** 2))
        for c, _ in g.get("narines") or ():
            for s in (1, -1):
                r = np.maximum(r, 0.5 * np.exp(-(((v - np.array(c) * [s, 1, 1]) ** 2).sum(1)) / 0.009 ** 2))
        for s in (1, -1):
            d = np.sqrt(((v - [s * ex, ey, ez]) ** 2).sum(1)) / er
            r = np.maximum(r, 0.45 * np.exp(-((d - 1.06) / 0.10) ** 2) * (v[:, 1] < ey))
        return r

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
    b = dict(dict(bas=-0.55), **g.get("bas", {}))["bas"]
    r = []
    for x in ({}, g.get("hautD", {})):
        h = {**dict(bas=0.2), **g.get("haut", {}), **x}["bas"]
        r.append(round(float(np.degrees(np.arcsin(h) - np.arcsin(b))) + 5, 1))
    return r


def paupieres_bas(g):
    ex, ey, ez, er = g["oeil"]
    k = dict(bas=-0.55, pente=-4, epais=0.09)
    k.update(g.get("bas", {}))
    return [paupiere(s, ex, ey, ez, er, dessous=True, **k) for s in (1, -1)]


def paupieres_haut(g, peau, sss):
    """Une pièce par paupière du haut : elle cligne."""
    ex, ey, ez, er = g["oeil"]
    P = []
    for s, nom in ((1, "G"), (-1, "D")):
        k = dict(bas=0.2, pente=4, epais=0.12)
        k.update(g.get("haut", {}))
        if s < 0:
            k.update(g.get("hautD", {}))

        def peindre(v, n, c, s=s, k=k):
            bord = np.exp(-((v[:, 2] - (ez + k["bas"] * er)) / (0.22 * er)) ** 2)
            c = rougir(c, bord * 0.22 + 0.20, sss)
            if g.get("cils"):                                                         # trait de cils au ras de la paupière
                x = (v[:, 0] - s * ex) / er * s
                ligne_ = ez + (k["bas"] - np.sin(np.radians(k["pente"])) * x - k.get("coin", 0) * x - k.get("ouverture", 0) * x * x) * er
                c = melanger(c, g["cils"][0], np.maximum(doux(g["cils"][1], g["cils"][1] * 0.45, (v[:, 2] - ligne_) / er), doux(1.00, 1.06, x) * (len(g["cils"]) > 2)) * 0.94)
            return c

        forme = paupiere(s, ex, ey, ez, er, **k)
        if g.get("cils") and len(g["cils"]) > 2:                                      # le trait file au coin de l'œil
            zc = ez + (k["bas"] - np.sin(np.radians(k["pente"])) * 0.9 - k.get("ouverture", 0) * 0.81) * er
            L = g["cils"][2]
            forme = union(forme, tube([(s * (ex + er * 0.80), ey - er * 0.62, zc - er * 0.02), (s * (ex + er * 1.02), ey - er * 0.42, zc + er * 0.04), (s * (ex + er * (1.02 + L)), ey - er * 0.22, zc + er * (0.10 + L * 0.7))], [0.0046, 0.0042, 0.0012]), k=0.002)
        P.append(sculpter("paupiere" + nom, forme, 0.0014, peau, "peau", os="paupiere" + nom, peindre=peindre, budget=180, dense=1.3, tete=True))
    return P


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
    b = reperes["bouche"]
    ordre = np.argsort(b[:, 0])

    ouverte = g.get("_rire")
    valise = g.get("valise")

    def peindre(v, n, c):
        x, y, z = v.T
        if valise:                                                                    # nuits courtes : ombre sous les yeux
            for s in (1, -1):
                c = melanger(c, valise[0], tache(v, (s * ex * 1.02, ey - er * 0.8, ez - er * 1.02), (er * 0.95, er * 0.9, er * 0.42)) * valise[1])
        m = tache(v, nz[0], (0.030, 0.030, 0.026)) * 0.34
        for s in (1, -1):
            m = m + tache(v, (s * joue[0], joue[1], joue[2]), rj) * 0.34
            m = m + tache(v, (s * (ox + ot * 0.3), oy, oz), (ot * 0.7, ot * 1.1, ot * 1.1)) * 0.36
            d = np.sqrt((((v - [s * ex, ey, ez]) / (er * 1.12)) ** 2).sum(1))
            m = m + np.exp(-((d - 1) / 0.16) ** 2) * (z < ez) * (y < ey) * g.get("cerne", 0.24)
        c = rougir(c, np.clip(m * force, 0, 0.75), sss)
        if ouverte:
            ph, pb = ouverte
            zh, zl = np.interp(x, ph[:, 0], ph[:, 2]), np.interp(x, pb[:, 0], pb[:, 2])
            ys = np.interp(x, ph[:, 0], ph[:, 1])
            larg = (x > ph[0, 0]) & (x < ph[-1, 0])
            h_, l_ = g["bouche"]["rire"].get("levres", (0.006, 0.008))
            f_ = 0.35 + 0.65 * np.clip(1 - np.abs(x / ph[-1, 0]) ** 2.5, 0, 1)
            lv = np.maximum(doux(1.5, 1.1, np.abs(z - zh - h_ * 0.45) / (h_ * f_)), doux(1.5, 1.1, np.abs(z - zl + l_ * 0.45) / (l_ * f_))) * larg * (y < ys + 0.016)
            c = melanger(c, levre, lv * g["bouche"].get("fard", 0.62)) if levre else rougir(c, lv * 0.45, sss)
            c = melanger(c, "#4A1519", doux(0.004, 0.010, y - ys) * (z < zh + 0.004) * (z > zl - 0.004) * larg * (y < ys + 0.05))
            return plus(v, n, c) if plus else c
        zb = np.interp(x, b[ordre, 0], b[ordre, 2])
        yb = np.interp(x, b[ordre, 0], b[ordre, 1])
        demi = b[ordre[-1], 0]
        fin = np.clip(1 - np.abs(x / demi) ** 3, 0, 1) * (np.abs(x) < demi)
        k = g["bouche"]
        hh = np.where(z > zb, k.get("haut", 0.004) * 1.75 + k.get("ouvert", 0), k.get("bas", 0.006) * 1.75 + k.get("ouvert", 0)) * (0.35 + 0.65 * fin)
        lev = doux(1.12, 0.82, np.abs(z - zb) / np.maximum(hh, 1e-4)) * (fin > 0) * (y < yb + 0.012)
        c = melanger(c, levre or c, lev * g["bouche"].get("fard", 0.62)) if levre else rougir(c, lev * 0.4, sss)
        # l'intérieur de la bouche
        c = melanger(c, "#5A1A1C", doux(0.004, 0.011, y - yb) * (np.abs(z - zb) < 0.0045 + k.get("ouvert", 0)) * (np.abs(x) < demi * 0.97) * (y < yb + 0.04))
        return plus(v, n, c) if plus else c

    return peindre


def sourcils(peau, pts, larg, couleur, epais=0.62, avance=0.006, sillons=(7, 0.0016), D=None):
    """Les deux sourcils, posés sur l'arcade ; `D` : points propres au sourcil droit (en x positif) pour une mimique."""
    P = []
    for s, nom in ((1, "G"), (-1, "D")):
        L = ligne(peau, [(s * x, z) for x, z in (pts if s > 0 or D is None else D)], avance)
        P.append(sculpter("sourcil" + nom, sourcil(L, larg, epais, sillons=sillons), 0.0013, couleur, "cheveux", os="sourcil" + nom, tete=True,
                          bas=leger.tuyau(L, [(w, w * epais) for w in larg], 10, 9, haut=(0, -1, 0.15), maigre=sillons[1] * 0.45),
                          loin=leger.tuyau(L, [(w, w * epais) for w in larg], 5, 5, haut=(0, -1, 0.15), calotte=0)))
    return P
