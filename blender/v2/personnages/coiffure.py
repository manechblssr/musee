"""Cheveux et poils sculptés en masses : calottes, mèches cannelées, barbes ; lunettes."""
import numpy as np

import formes as f
from formes import coller, coque, doux, ell, inter, libre, moins, tube, union


def lisiere(centre, points):
    """
    Lisière des cheveux : pour chaque azimut (0 devant, 180 derrière), la hauteur au-dessus de laquelle ils poussent. Les points
    valent pour les deux côtés, sauf s'ils sont donnés de -180 à 180 (positif vers la gauche du personnage).
    """
    a = np.asarray(sorted(points), float)
    if a[0, 0] >= 0:
        a = np.vstack([np.stack([-a[::-1, 0], a[::-1, 1]], 1), a])
        a = a[np.unique(a[:, 0], return_index=True)[1]]
    c = np.asarray(centre, float)

    def z(P):
        phi = np.degrees(np.arctan2(P[:, 0] - c[0], -(P[:, 1] - c[1])))
        return np.interp(phi, a[:, 0], a[:, 1])

    return z


def calotte(volume, z_lisiere, epais=0.0, k=0.012):
    """Masse de cheveux : le volume (déjà gonflé) au-dessus de la lisière."""
    return inter(f.gonfler(volume, epais) if epais else volume, libre(lambda P: (z_lisiere(P) - P[:, 2]) * 0.75), k=k)


def meche(pts, larg, epais=None, sillons=(7, 0.0035), torsion=0.0, haut=(0, 0, 1), n=None):
    """Mèche : plus large que haute, effilée aux deux bouts, cannelée comme un coup d'ébauchoir."""
    larg = list(larg)
    ep = [w * 0.62 for w in larg] if epais is None else ([w * epais for w in larg] if np.ndim(epais) == 0 else list(epais))
    return tube(pts, list(zip(larg, ep)), n=n or max(9, len(pts) * 4), haut=haut, sillons=sillons, torsion=torsion)


def meche_sur(volume, pts, larg, h=0.0, epais=0.5, sillons=(7, 0.003), torsion=0.0, libres=0):
    """Mèche plaquée sur un volume ; les `libres` derniers points s'en détachent (pointes rebelles)."""
    p = np.asarray(pts, float)
    k = len(p) - libres
    q = np.vstack([coller(volume, p[:k], h), p[k:]]) if k else p
    hauts = f.gradient(volume, q.astype(f.F))
    return tube(q, [(w, w * epais) for w in larg], n=max(9, len(q) * 4), haut=hauts, sillons=sillons, torsion=torsion)


def tresse(pts, r, pas=0.026, prof=0.30, haut=(0, 0, 1), n=None, bout=None):
    """Tresse épaisse : chevrons bombés qui se répondent de part et d'autre de l'axe."""
    r = np.asarray(r, float)
    r = np.full(len(pts), float(r)) if r.ndim == 0 else r
    m = float(r.max())

    def chevrons(s, a):
        c = np.cos(a)
        t = s / pas + 0.25 * np.sign(c) - 0.22 * np.abs(np.sin(a))
        return m * prof * (np.abs(np.cos(np.pi * t)) ** 1.6 * 0.75 + 0.55 * np.exp(-(c / 0.22) ** 2))

    return tube(pts, [(x * 1.06, x) for x in r], haut=haut, n=n, motif=chevrons, bout=bout)


def tresse_sur(volume, pts, r, h=0.0, pas=0.026, prof=0.30, libres=0, bout=None):
    """Tresse collée au crâne ; les `libres` derniers points pendent."""
    p = np.asarray(pts, float)
    k = len(p) - libres
    q = np.vstack([coller(volume, p[:k], h), p[k:]]) if k else p
    return tresse(q, r, pas, prof, haut=f.gradient(volume, q.astype(f.F)), bout=bout, n=max(9, len(q) * 5))


def peigne(nb, prof, centre=(0, 0), z0=None, z1=None):
    """Coups de peigne verticaux, irréguliers, répartis autour de la tête ; s'éteignent de z1 à z0 (vers le sommet)."""
    def fn(P):
        a = np.arctan2(P[:, 0] - centre[0], -(P[:, 1] - centre[1]))
        d = f.F(prof) * (np.abs(np.sin(a * nb / 2 + 0.9 * np.sin(a * 5 + 1) + 0.5 * np.sin(a * 11))) ** 0.6 - 0.62)
        return d if z0 is None else d * (1 - doux(z1, z0, P[:, 2])).astype(f.F)
    return fn


def toison(peau, z_haut, z_bas, epais, k=0.008, sauf=None, grain=0.0012, pas=0.012):
    """Barbe : la peau épaissie entre deux lignes données par azimut, avec un léger peigné vertical."""
    c = libre(lambda P: np.maximum(P[:, 2] - z_haut(P), z_bas(P) - P[:, 2]) * 0.8)
    b = inter(f.gonfler(peau, epais), c, k=k)
    if sauf is not None:
        b = moins(b, sauf, k=0.004)

    def poil(P):
        a = np.arctan2(P[:, 0], -P[:, 1]) * 0.12
        return grain * np.sin(a / pas * 6.28 + 2.2 * np.sin(P[:, 2] * 70)) * np.sin(P[:, 2] / pas * 1.3 + a * 40)

    return f.relief(b, poil) if grain else b


def _hasard(q):
    """Trois nombres pseudo-aléatoires par case entière."""
    n = q[:, 0] * 127.1 + q[:, 1] * 311.7 + q[:, 2] * 74.7
    return np.stack([np.sin(n + k) * 43758.5453 % 1.0 for k in (0.0, 1.7, 3.1)], 1).astype(f.F)


def _boucles(P, taille):
    """Distance au carré à la boucle la plus proche, et un tirage au hasard propre à cette boucle."""
    q = np.asarray(P, f.F) / f.F(taille)
    i = np.floor(q)
    u = q - i
    d, k = np.full(len(P), f.F(9)), np.zeros(len(P), f.F)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                o = np.array([a, b, c], f.F)
                h = _hasard(i + o)
                x = o + h - u
                e = np.einsum("ij,ij->i", x, x)
                m = e < d
                d[m], k[m] = e[m], h[m, 1]
    return d, k


def bouclettes(taille=0.009, prof=0.0022):
    """Grain des cheveux crépus : petites boules serrées, réparties au hasard."""
    return lambda P: f.F(prof) * (1.0 - 1.9 * np.minimum(_boucles(P, taille)[0], 1.0))


def ras(peau, z_lisiere, epais=0.006, k=0.006, grain=None):
    """Cheveux courts : une coque qui suit le crâne au-dessus de la lisière."""
    g = calotte(peau, z_lisiere, epais, k)
    return f.relief(g, grain) if grain else g


def degrade(z_lisiere, haut, couleur, force=0.92):
    """Dégradé rasé peint sur la peau, de la lisière jusqu'à `haut` mètres au-dessus."""
    from atelier import melanger

    def fn(v, n, c):
        d = v[:, 2] - z_lisiere(v)
        t = doux(-0.004, haut, d)
        return melanger(c, couleur, t * force)

    return fn


def sel(couleur, taille, part=0.5, force=0.9):
    """Poivre et sel : une partie des boucles vire à `couleur`."""
    from atelier import melanger

    def fn(v, n, c):
        d, h = _boucles(v, taille)
        return melanger(c, couleur, doux(0.62, 0.22, d) * (0.25 + 0.75 * (h < part)) * force)

    return fn


def demi_lunes(y, z, ecart=0.062, larg=0.046, haut=0.036, r=0.0026, oreilles=(0.170, 0.030, 1.560), pente=0.0):
    """Lunettes demi-lunes à fine monture d'acier, posées bas sur le nez."""
    G = []
    for s in (1, -1):
        c = np.array([s * ecart, y, z])
        a = np.linspace(0, np.pi, 9)
        arc = [c + [np.cos(t) * larg, 0.010 * abs(np.cos(t)) ** 2, -np.sin(t) * haut] for t in a]
        G.append(tube(arc, r))
        G.append(tube([arc[0], c + [larg * 0.5, 0.002, 0.004], c + [0, 0, 0.0055], c + [-larg * 0.5, 0.002, 0.004], arc[-1]], r))
        e = c + [s * larg, 0.010, 0.0]
        G.append(tube([e, [s * (abs(e[0]) + 0.020), y + 0.040, z + 0.004], [s * (oreilles[0] * 0.98), (y + oreilles[1]) / 2, (z + oreilles[2]) / 2 + 0.004], [s * oreilles[0], oreilles[1], oreilles[2]]], r * 0.95))
        G.append(ell(e, (0.0044, 0.0044, 0.0044)))
    G.append(tube([(-(ecart - larg), y + 0.010, z), (-0.008, y - 0.006, z + 0.011), (0.008, y - 0.006, z + 0.011), (ecart - larg, y + 0.010, z)], r))
    return union(*G, k=0.001)


def monture(centres, demi, epais, R, rond=0.016, prof=0.006, pont_z=0.012, branches=None, r_br=0.0045, h_br=0.007):
    """Monture de lunettes : deux cercles rectangulaires arrondis, un pont, deux branches jusqu'aux oreilles."""
    formes = []
    for c in centres:
        c = np.asarray(c, float)

        def cadre(P, c=c):
            q = (P - f.vec(c)) @ np.asarray(R, f.F)
            x, y = np.abs(q[:, 0]) - (demi[0] - rond), np.abs(q[:, 2]) - (demi[1] - rond)
            d2 = np.sqrt(np.maximum(x, 0) ** 2 + np.maximum(y, 0) ** 2) + np.minimum(np.maximum(x, y), 0) - rond
            a, b = np.abs(d2) - (epais - 0.0018), np.abs(q[:, 1]) - (prof - 0.0018)
            return np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2) + np.minimum(np.maximum(a, b), 0) - 0.0018

        formes.append(libre(cadre, c, float(np.hypot(*demi)) + epais + prof))
    a, b = (np.asarray(c, float) for c in centres)
    u = np.asarray(R)[:, 0] * (1 if b[0] > a[0] else -1)
    h = np.asarray(R)[:, 2]
    formes.append(tube([a + u * demi[0] + h * pont_z, (a + b) / 2 + h * (pont_z + 0.006) - np.asarray(R)[:, 1] * 0.003, b - u * demi[0] + h * pont_z], [(epais * 1.1, prof)] * 3, n=9, haut=np.asarray(R)[:, 1]))
    for pts in branches or []:
        formes.append(tube(pts, [(h_br, r_br)] * len(pts), haut=(1, 0, 0)))
    return union(*formes, k=0.004)


def ecaille(v, n, c):
    """Écaille de tortue : taches brun foncé fondues dans l'ambre."""
    p = v * 62
    b = np.sin(p[:, 0] * 1.7 + 1.3 * np.sin(p[:, 2] * 1.1)) + np.sin(p[:, 2] * 2.1 + 1.7 * np.sin(p[:, 0] * 0.9 + p[:, 1])) + np.sin(p[:, 1] * 1.6 + p[:, 0])
    m = doux(-0.2, 1.1, b)[:, None]
    return f.lineaire("#8A4A1E") * (1 - m) + f.lineaire("#2A140A") * m
