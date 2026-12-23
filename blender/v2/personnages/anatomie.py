"""Anatomie commune à tous les personnages : crâne et visage, yeux, paupières, sourcils, bouche, oreilles, mains."""
import numpy as np

import formes as f
from atelier import Piece, melanger
from formes import bouger, doux, ell, inter, libre, moins, rot, tube, unite, vec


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
    rb = r_bras or 0.115 * T
    corps.append(tube([o - a * bras, q(0.10, 0, 0)], [rb, 0.125 * T], n=3))
    paume_ = f.union(*corps, k=0.055 * T)
    bouts, formes = [], [paume_]
    for (x, y, z), L, (f1, f2, f3, e), g in zip(racines, longs, doigts, (1.0, 1.05, 1.0, 0.9)):
        d0 = a * np.cos(np.radians(e)) + l * np.sin(np.radians(e))
        pts, ang = [q(x, y, z)], 0.0
        for part, fl in zip((0.42, 0.32, 0.26), (f1, f2, f3)):
            ang += np.radians(fl)
            pts.append(pts[-1] + (d0 * np.cos(ang) + p * np.sin(ang)) * L * part * T)
        rr = r * g
        formes.append(f.union(*(tube(pts[i:i + 2], [rr * (1.06 - 0.06 * i), rr * (1.0 - 0.07 * i)], n=2) for i in range(3)), k=0.02 * T))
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
    return forme, dict(bouts=bouts, centre=q(0.28, 0, 0.1), a=a, l=l, p=p)


def peindre_main(infos, ongle=(1.0, 0.86, 0.8)):
    """Bouts des doigts et phalanges un peu plus rouges, ongles à peine plus clairs. Multiplie la teinte de peau."""
    def fn(v, n, c):
        rouge = np.zeros(len(v))
        for b, d, r in infos["bouts"]:
            rouge = np.maximum(rouge, np.exp(-((v - b) ** 2).sum(1) / (r * 2.0) ** 2))
        c = c * (1 - rouge[:, None] * np.array([0.0, 0.16, 0.18]))
        for b, d, r in infos["bouts"]:
            haut = unite(-infos["p"] - np.dot(-infos["p"], d) * d)
            o = v - (b + haut * r * 0.75)
            m = ((o @ d) / (r * 0.85)) ** 2 + ((o @ np.cross(d, haut)) / (r * 0.72)) ** 2
            m = doux(1.15, 0.85, m) * (n @ haut > 0.45)
            c = c * (1 - m[:, None]) + c * np.array(ongle) * 1.12 * m[:, None]
        return np.minimum(c, 1)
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


def globe(lat, nl, r, R):
    """Sphère dont le pôle est la pupille : l'iris reste rond même avec peu de triangles."""
    v = [np.array([0, -r, 0.0])]
    for a in np.radians(lat):
        for j in range(nl):
            b = 2 * np.pi * j / nl
            v.append(np.array([np.sin(a) * np.cos(b), -np.cos(a), np.sin(a) * np.sin(b)]) * r)
    t = [(0, 1 + j, 1 + (j + 1) % nl) for j in range(nl)]
    for i in range(len(lat) - 1):
        for j in range(nl):
            a0, a1 = 1 + i * nl + j, 1 + i * nl + (j + 1) % nl
            t += [(a0, a1 + nl, a1), (a0, a0 + nl, a1 + nl)]
    return np.array(v) @ R.T, np.array(t)


def yeux(ex, ey, ez, r, iris="#5A3A22", regard=(0, 0), t_iris=0.47, blanc="#F1ECE4", pupille=0.5, converge=3):
    """Les deux globes. `regard` : (vers sa gauche, vers le haut) en degrés. Iris, pupille et reflet sont peints."""
    P = []
    for s, nom in ((1, "G"), (-1, "D")):
        c = np.array([s * ex, ey, ez])
        R = R_regard((regard[0] - s * converge, regard[1]))
        o = dict(c=c, r=r, R=R, iris=iris, t_iris=t_iris, pupille=pupille, blanc=blanc, cote=s)
        ri = 27.5 * t_iris / 0.47
        v, t = globe(np.linspace(1.2, 112, 84), 96, r, R)
        x = Piece("oeil" + nom, v + c, t, teinte_oeil(o, v / r), "oeil", os="oeil" + nom, dense=2.4, tete=True)
        vb, tb = globe([ri * 0.5, ri, 48, 78, 110], 16, r, R)
        x.bas = (vb + c, tb)
        x.oeil = o
        P.append(x)
    return P


def R_regard(regard):
    return rot("z", regard[0]) @ rot("x", regard[1])


def teinte_oeil(o, D):
    """Couleur du globe pour des directions unitaires D (depuis le centre)."""
    d = D @ o["R"]                                                                   # repère du regard : -Y devant
    s = np.hypot(d[:, 0], d[:, 2])
    s = np.where(d[:, 1] < 0, s, 1.0)
    ri = np.sin(np.radians(27.5 * o["t_iris"] / 0.47))
    c = np.tile(f.lineaire(o["blanc"]), (len(D), 1))
    c = melanger(c, "#D9B7A8", doux(0.62, 1.0, s) * 0.55)                             # blanc rosé vers les coins
    ir = f.lineaire(o["iris"])
    haut = d[:, 2] / ri
    cour = ir[None] * (0.62 + 0.75 * doux(0.5, -0.9, haut))[:, None]                  # plus clair en bas, sous l'ombre de la paupière
    c = np.where((s < ri)[:, None], cour, c)
    c = melanger(c, ir * 0.22, doux(ri * 0.80, ri * 0.97, s) * (1 - doux(ri * 1.0, ri * 1.09, s)))
    c = melanger(c, "#0B0807", 1 - doux(ri * o["pupille"] * 0.94, ri * o["pupille"] * 1.06, s))
    e = np.hypot(d[:, 0] + ri * 0.36, d[:, 2] - ri * 0.42) / ri
    return melanger(c, "#FFFFFF", 1 - doux(0.20, 0.27, e))


def paupiere(cote, ex, ey, ez, r, bas=0.12, pente=0, epais=0.10, coin=0.0, dessous=False, ouverture=0.0):
    """
    Paupière du haut (ou du bas) : calotte posée sur le globe, coupée par un plan. `bas` : hauteur du bord, en part du rayon ;
    `pente` : degrés, positif quand le bord descend vers l'extérieur.
    """
    c = np.array([cote * ex, ey, ez])
    cal = moins(ell(c, r * (1 + epais)), ell(c, r * 1.012), k=0.0)
    n = np.array([np.sin(np.radians(pente)) * cote, 0.0, np.cos(np.radians(pente))])
    s = -1 if not dessous else 1
    bord = c + np.array([0, 0, bas * r])
    R = r * (1 + epais)

    def plan(P):
        o = P - vec(bord)
        x = (P[:, 0] - F0(c[0])) / R * cote
        # le bord suit un arc : il se ferme vers les coins de l'œil
        arc = (coin * x + ouverture * x * x) * r
        if not dessous:                                                                   # derrière le globe, la calotte descend : fermée, elle le couvre
            arc = arc + (bas + 0.40) * r * f.doux(-0.10, 0.35, (P[:, 1] - F0(c[1])) / r).astype(F0)
        return s * (o @ vec(n) + arc)

    g = inter(cal, libre(plan), k=0.055 * r)
    return g if not dessous else inter(g, libre(lambda P: P[:, 1] - F0(c[1] + r * 0.62)), k=0.0)


F0 = np.float32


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
