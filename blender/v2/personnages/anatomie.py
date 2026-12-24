"""Anatomie commune à tous les personnages : mains, oreilles, sourcils, lèvres. Les yeux sont dans regard.py."""
import numpy as np

import formes as f
from formes import bouger, creux, doux, ell, moins, rot, tube, unite


# --- mains ------------------------------------------------------------------

DETENTE = [(12, 22, 16, 7), (16, 26, 18, 2), (20, 30, 20, -3), (26, 34, 22, -9)]


def main(poignet, avant, paume, pouce_cote, T=0.2, doigts=DETENTE, pouce=((0.55, 0.62, 0.30), (0.86, 0.12, 0.28)), gros=1.0, bras=0.05, r_bras=None):
    """
    Main de longueur T. `avant` : du poignet vers les doigts ; `paume` : direction où regarde la paume ; `pouce_cote` : côté du
    pouce. Un doigt = (flexion de chaque phalange, écart), en degrés, de l'index à l'auriculaire. `pouce` : direction des deux
    phalanges en (avant, vers le pouce, vers la paume).
    """
    a = unite(avant)
    p = np.asarray(paume, float) - np.dot(paume, a) * a
    p = unite(p)
    l = np.cross(a, p)
    if np.dot(l, pouce_cote) < 0:
        l = -l
    o = np.asarray(poignet, float)

    def q(x, y, z):
        return o + (a * x + l * y + p * z) * T

    r = 0.074 * gros * T
    racines = [(0.44, 0.150, 0.0), (0.475, 0.050, -0.012), (0.455, -0.052, -0.008), (0.40, -0.146, 0.008)]
    longs = [0.42, 0.47, 0.43, 0.34]
    corps = [ell(q(0.25, 0.0, 0.0), (0.27 * T, 0.205 * T, 0.105 * T), np.stack([a, l, p], 1)),
             ell(q(0.17, 0.115, 0.055), (0.17 * T, 0.095 * T, 0.09 * T), np.stack([a, l, p], 1))]
    for (x, y, z), g in zip(racines, (1.12, 1.16, 1.12, 1.02)):
        corps.append(tube([q(0.12, y * 0.55, 0.0), q(x, y, z)], [0.085 * T, r * g], n=3))
    # le poignet s'évase en douceur vers la main : pas d'étranglement au ras de la manche
    rb = r_bras or 0.115 * T
    corps.append(tube([o - a * bras, q(0.02, 0, 0), q(0.16, 0, 0)], [rb * 1.04, max(rb, 0.122 * T), 0.140 * T], n=5))
    paume_ = f.union(*corps, k=0.055 * T)
    # têtes des métacarpiens : la rangée de bosses au dos de la main
    paume_ = f.union(paume_, *(ell(q(x - 0.020, y, z - r / T * 0.62), (0.060 * T, 0.042 * T, 0.034 * T), np.stack([a, l, p], 1)) for x, y, z in racines), k=0.030 * T)
    bouts, formes = [], [paume_]
    for (x, y, z), L, (f1, f2, f3, e), g in zip(racines, longs, doigts, (1.0, 1.05, 1.0, 0.9)):
        d0 = a * np.cos(np.radians(e)) + l * np.sin(np.radians(e))
        pts, ang = [q(x, y, z)], 0.0
        for part, fl in zip((0.42, 0.32, 0.26), (f1, f2, f3)):
            ang += np.radians(fl)
            pts.append(pts[-1] + (d0 * np.cos(ang) + p * np.sin(ang)) * L * part * T)
        rr = r * g
        # chaque phalange se resserre en son milieu et s'élargit à l'articulation
        formes.append(f.union(*(tube([pts[i], (pts[i] * 0.55 + pts[i + 1] * 0.45), pts[i + 1]], [rr * (1.09 - 0.06 * i), rr * (0.93 - 0.05 * i), rr * (1.03 - 0.075 * i)], n=5) for i in range(3)), k=0.014 * T))
        bouts.append((pts[-1], unite(pts[-1] - pts[-2]), rr * 0.86))
    b0 = q(0.13, 0.13, 0.05)
    d1, d2 = (unite(a * v[0] + l * v[1] + p * v[2]) for v in pouce)
    b1 = b0 + d1 * 0.22 * T
    b2 = b1 + d2 * 0.20 * T
    b3 = b2 + unite(d2 + (d2 - d1) * 0.5) * 0.13 * T
    formes.append(f.union(tube([b0, b1], [0.105 * T, r * 1.1], n=2), tube([b1, b2], [r * 1.12, r * 1.1], n=2), tube([b2, b3], [r * 1.1, r * 0.98], n=2), k=0.03 * T))
    bouts.append((b3, unite(b3 - b2), r * 0.98))
    # doigts entre eux : raccord court ; doigts et paume : raccord plus souple
    d = f.union(*formes[1:5], k=0.012 * T)
    forme = f.union(f.union(paume_, d, k=0.05 * T), formes[5], k=0.045 * T)
    # au dos, les creux entre les tendons ; dans la paume, les deux grandes lignes
    dos = [creux([q(0.17, (ya + yb) * 0.33, -0.11), q(0.30, (ya + yb) * 0.44, -0.105), q(0.43, (ya + yb) / 2, -0.075)], 0.026 * T, 0.013 * T, (0.45, 0.10))
           for (_, ya, _), (_, yb, _) in zip(racines, racines[1:])]
    dans = [creux([q(0.42, -0.16, 0.085), q(0.36, -0.02, 0.105), q(0.40, 0.12, 0.085)], 0.011 * T, 0.0065 * T, (0.3, 0.3)),
            creux([q(0.34, 0.16, 0.085), q(0.26, 0.03, 0.115), q(0.10, 0.015, 0.100)], 0.011 * T, 0.0065 * T, (0.2, 0.4))]
    infos = dict(bouts=bouts, centre=q(0.28, 0, 0.1), a=a, l=l, p=p)

    def ongles(P):
        h = np.zeros(len(P), f.F)
        for m, haut in _ongles(infos, P):
            h += (0.0008 * doux(1.02, 0.80, m) - 0.0009 * np.exp(-((m - 1.18) / 0.16) ** 2)) * haut
        return h

    return f.relief(forme, f.somme(*dos, *dans, ongles)), infos


def _ongles(infos, P):
    """Pour chaque ongle : distance réduite au centre (1 au bord) et part de la surface tournée vers le dos de la main."""
    for b, d, r in infos["bouts"]:
        haut = unite(-infos["p"] - np.dot(-infos["p"], d) * d)
        o = np.asarray(P, float) - (b + haut * r * 0.75)
        yield (((o @ d) / (r * 0.80)) ** 2 + ((o @ np.cross(d, haut)) / (r * 0.66)) ** 2).astype(f.F), (doux(-0.55 * r, -0.10 * r, o @ haut) * doux(1.7 * r, 1.4 * r, np.linalg.norm(o, axis=1))).astype(f.F)


def peindre_main(infos, ongle=(1.0, 0.86, 0.8)):
    """Bouts des doigts et phalanges un peu plus rouges, ongles plus clairs, cernés d'un trait et bordés de blanc. Multiplie la teinte de peau."""
    def fn(v, n, c):
        rouge = np.zeros(len(v))
        for b, d, r in infos["bouts"]:
            rouge = np.maximum(rouge, np.exp(-((v - b) ** 2).sum(1) / (r * 2.0) ** 2))
        c = c * (1 - rouge[:, None] * np.array([0.0, 0.16, 0.18]))
        for (b, d, r), (m, haut) in zip(infos["bouts"], _ongles(infos, v)):
            c = c * (1 - 0.17 * np.exp(-((m - 1.16) / 0.20) ** 2) * haut)[:, None]
            m = doux(1.08, 0.90, m) * haut
            libre = doux(0.50, 0.62, ((v - b) @ d) / (r * 0.80))
            teinte = np.array(ongle) * 1.20 * (1 - libre[:, None]) + np.array([1.34, 1.28, 1.20]) * libre[:, None]
            c = c * (1 - m[:, None]) + c * teinte * m[:, None]
        return np.minimum(c, 1)

    def satin(v, n):
        r = np.full(len(v), 0.60)
        for m, haut in _ongles(infos, v):
            r = r + (0.34 - r) * doux(1.10, 0.90, m) * haut
        return r

    fn.rugueux = satin
    return fn


# --- visage -----------------------------------------------------------------

def oreille(c, t, ouvert=28, bas=0.0, epais=0.3):
    """Oreille gauche (en +X) de demi-hauteur t : pavillon, conque creusée, lobe, tragus."""
    c = np.asarray(c, float)
    R = rot("z", -ouvert) @ rot("x", -10 + bas) @ rot("y", 8)
    pav = f.union(ell((0, 0, 0.10 * t), (epais * t, 0.70 * t, 0.86 * t)), ell((-0.03 * t, -0.16 * t, -0.62 * t), (epais * 0.85 * t, 0.36 * t, 0.36 * t)), k=0.25 * t)
    creux = f.union(ell((0.30 * t, -0.10 * t, 0.12 * t), (0.30 * t, 0.46 * t, 0.62 * t)), ell((0.24 * t, -0.24 * t, -0.18 * t), (0.34 * t, 0.26 * t, 0.30 * t)), k=0.1 * t)
    pli = tube([(0.13 * t, 0.30 * t, 0.44 * t), (0.16 * t, 0.16 * t, 0.10 * t), (0.15 * t, 0.10 * t, -0.24 * t)], [0.07 * t, 0.10 * t, 0.07 * t])
    trag = ell((0.10 * t, -0.52 * t, -0.10 * t), (0.17 * t, 0.17 * t, 0.22 * t))
    attache = ell((-0.32 * t, -0.18 * t, 0), (0.42 * t, 0.46 * t, 0.62 * t))
    g = f.union(moins(pav, creux, k=0.12 * t), pli, trag, attache, k=0.14 * t)
    return bouger(g, c, R)


def sourcil(pts, largeurs, epais=0.4, avance=(0, -1, 0.15), sillons=(6, 0.0016)):
    """Sourcil sculpté : barre épaisse et effilée posée sur l'arcade."""
    return tube(pts, [(w, w * epais) for w in largeurs], n=15, haut=avance, sillons=sillons)


def levres(pts, haut, bas, ouvert=0.0, avance=0.0):
    """Lèvres le long d'une courbe. `haut`, `bas` : rayons au centre. Renvoie (volume, fente)."""
    p = np.asarray(pts, float)
    k = len(p)
    u = np.linspace(-1, 1, k)
    prof = np.clip(1 - np.abs(u) ** 2.2, 0.0, 1)
    dh = np.stack([np.zeros(k), -avance * prof, (haut * 0.72 + ouvert * prof)], 1)
    db = np.stack([np.zeros(k), -avance * prof * 0.7, -(bas * 0.72 + ouvert * prof)], 1)
    return tube(p + dh, haut * (0.25 + 0.75 * prof)), tube(p + db, bas * (0.25 + 0.75 * prof))


def rougir(v, c, taches):
    """Afflux de sang : (centre, rayon, force, teinte)."""
    for centre, r, force, teinte in taches:
        m = np.exp(-(((v - np.asarray(centre)) / np.asarray(r)) ** 2).sum(1)) * force
        c = c * (1 - m[:, None]) + c * (f.lineaire(teinte) / f.lineaire(teinte).max()) * m[:, None]
    return c
