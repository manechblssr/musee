"""
La main de la matière : tout ce qui empêche une surface de sortir lisse de la cuisson.

Deux échelles se partagent le travail. Ici, au pixel de la texture (un à deux millimètres) : le sens des mèches, l'usure des
arêtes, les surpiqûres, les nuances de la peau. Plus fin que cela, la texture ne suffit plus : le fil d'un jean ou la maille d'un pull
sont tissés par le site lui-même (assets/js/world/trames.js), qui lit dans le modèle le numéro de trame de chaque pièce.
"""
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

import formes as f
from atelier import melanger
from formes import doux

# numéro écrit dans le modèle ; le site range ses trames dans le même ordre
TRAMES = {None: 0, "peau": 1, "jean": 2, "toile": 3, "drap": 4, "maille": 5, "velours": 6, "molleton": 7, "cuir": 8, "popeline": 9, "serge": 10, "papier": 11}
PAR_FINITION = {"peau": "peau", "tissu": "toile", "laine": "maille", "cuir": "cuir", "papier": "papier"}
POILS = ("cheveux", "barbe", "bouc", "moustache", "queue", "locks", "couettes", "sourcil")

# de combien une arête frottée s'éclaircit, et la teinte vers laquelle elle va (en part de sa propre couleur)
USURE = {"jean": 0.62, "cuir": 0.42, "toile": 0.26, "velours": 0.30, "drap": 0.14, "serge": 0.22, "molleton": 0.16, "maille": 0.12, "popeline": 0.12, "papier": 0.30}
# fil des surpiqûres : une couleur franche, ou un facteur appliqué à l'étoffe
FIL = {"jean": "#D9A25C", "toile": 0.58, "drap": 0.55, "velours": 0.60, "serge": 0.55, "molleton": 0.66, "cuir": 1.9, "popeline": 0.70}
DOUBLE = ("jean", "toile")


def poil(p):
    return p.finition in ("cheveux", "laine") and p.nom.startswith(POILS)


def trame(p):
    """Nom de la trame d'une pièce : la sienne si elle en a une, sinon celle de sa finition. Poils, métal et plastique n'en ont pas."""
    if p.trame is not None:
        return p.trame or None
    return None if poil(p) else PAR_FINITION.get(p.finition)


def numero(p):
    return TRAMES[trame(p)]


# --- bruit ------------------------------------------------------------------

_H = np.random.default_rng(20).standard_normal((48, 48, 48)).astype(np.float32)


def bruit(P, pas):
    """Bruit lisse, le même à chaque cuisson : taches de `pas` mètres, d'écart-type voisin de 0.5."""
    q = (np.asarray(P, np.float32) / pas).T
    return ndi.map_coordinates(_H, q, order=1, mode="grid-wrap", prefilter=False)


# --- forme lue sur la sculpture ---------------------------------------------

def courbure(v, n, kd, k=20):
    """Pour chaque sommet : courbure moyenne en 1/mètre, positive sur une arête, négative dans un creux."""
    c = np.zeros(len(v))
    for q in np.array_split(np.arange(len(v)), max(1, len(v) // 40000)):
        d, i = kd.query(v[q], k=k, workers=-1)
        c[q] = -2 * np.einsum("ijk,ik->i", v[i[:, 1:]] - v[q][:, None], n[q]) / ((d[:, 1:] ** 2).sum(1) + 1e-12)
    return c


def sens(v, n, kd, k=28, tours=3):
    """
    Sens des mèches : là où la sculpture porte des sillons, la direction dans laquelle la surface tourne le moins. Un axe n'a pas de
    signe : on lisse donc des tenseurs, pas des flèches.
    """
    a = np.where(np.abs(n[:, 2:]) < 0.9, [[0.0, 0, 1]], [[1.0, 0, 0]])
    e1 = np.cross(n, a)
    e1 /= np.linalg.norm(e1, axis=1, keepdims=True) + 1e-9                             # un sommet replié n'a pas de normale : ses voisins décideront pour lui
    e2 = np.cross(n, e1)
    _, I = kd.query(v, k=k, workers=-1)
    T = np.zeros((len(v), 6), np.float32)
    ij = ((0, 0), (1, 1), (2, 2), (0, 1), (0, 2), (1, 2))
    for q in np.array_split(np.arange(len(v)), max(1, len(v) // 40000)):
        i = I[q, 1:]
        dp, dn = v[i] - v[q][:, None], n[i] - n[q][:, None]
        E = np.stack([e1[q], e2[q]], 1)
        A, B = np.einsum("ijk,ilk->ijl", dp, E), np.einsum("ijk,ilk->ijl", dn, E)
        G = np.einsum("ijk,ijl->ikl", A, A) + 1e-12 * np.eye(2)
        S = np.linalg.solve(G, np.einsum("ijk,ijl->ikl", A, B))
        S = (S + S.transpose(0, 2, 1)) / 2
        w, u = np.linalg.eigh(S)
        w = np.abs(w)
        j = w.argmin(1)
        t = np.einsum("ij,ijk->ik", u[np.arange(len(q)), :, j], E)
        force = (w.max(1) - w.min(1)) / (w.max(1) + 30.0)
        T[q] = np.stack([t[:, a_] * t[:, b_] for a_, b_ in ij], 1) * force[:, None]
    for _ in range(tours):
        T = np.concatenate([T[I[q]].mean(1) for q in np.array_split(np.arange(len(v)), max(1, len(v) // 40000))])
    M = np.zeros((len(v), 3, 3))
    for c, (a_, b_) in enumerate(ij):
        M[:, a_, b_] = M[:, b_, a_] = T[:, c]
    t = np.linalg.eigh(M)[1][:, :, 2]
    t -= n * np.einsum("ij,ij->i", t, n)[:, None]
    return t / (np.linalg.norm(t, axis=1, keepdims=True) + 1e-9)


# --- cheveux ----------------------------------------------------------------

def _brin(P, t, cote, pas, long, m=9):
    """Bruit étiré le long de `t` : des filets de `pas` mètres de large, longs de `long`. `cote` décale le tout en travers."""
    r = np.zeros(len(P), np.float32)
    Q = P + cote
    for u in np.linspace(-1, 1, m):
        r += bruit(Q + t * u * long, pas)
    return r


def cheveux(x, n, t, c, clair=0.20, court=False):
    """Des fibres qui suivent la mèche : la couleur varie d'un filet à l'autre, et la normale ondule en travers. Renvoie (couleur, normale)."""
    b = np.cross(n, t)
    h = 0.0011
    fin, fg, fd = (_brin(x, t, b * e, 0.0025, 0.010 if court else 0.018) for e in (0.0, h, -h))
    gros, gg, gd = (_brin(x, t, b * e, 0.0074, 0.044) for e in (0.0, 2 * h, -2 * h))
    sf, sg = fin.std() + 1e-6, gros.std() + 1e-6
    fin, gros = np.clip(fin / sf, -2.4, 2.4), np.clip(gros / sg, -2.4, 2.4) * (0.0 if court else 1.0)     # un sourcil n'a pas la place d'une mèche : il se tacherait
    ton = np.exp(clair * (0.55 * fin + 0.44 * gros))
    c = c * ton[:, None]
    # les filets clairs tirent vers le chaud, les sombres vers le froid
    c = c * (1 + 0.03 * gros[:, None] * np.array([1.0, 0.1, -0.9]))
    pente = 0.10 * (fg - fd) / sf + (0.0 if court else 0.15) * (gg - gd) / sg
    m = n - b * pente[:, None]
    return np.clip(c, 0, 1), m / np.linalg.norm(m, axis=1, keepdims=True)


# --- peau -------------------------------------------------------------------

def peau(x, c):
    """Une peau n'est jamais d'une seule teinte : marbrures larges et pâles, puis un grain plus serré."""
    large, serre = bruit(x, 0.026), bruit(x + 0.31, 0.0075)
    c = c * (1 + 0.022 * large[:, None] * np.array([0.5, -1.0, -1.1]))
    return np.clip(c * (1 + 0.026 * serre)[:, None], 0, 1)


# --- étoffes et cuirs -------------------------------------------------------

def etoffe(nom, x, n, c, arete, j=None, bas=False):
    """
    Une étoffe portée : elle passe aux arêtes, fonce dans les creux, se nuance d'un endroit à l'autre. `arete` : courbure en 1/mètre ;
    `bas` : un pantalon, qui blanchit aux genoux.
    """
    k = USURE.get(nom, 0.12)
    large, serre = bruit(x, 0.055), bruit(x + 0.17, 0.013)
    ton = 1 + 0.045 * large + 0.028 * serre
    frotte = doux(38, 170, arete) * (0.72 + 0.35 * serre)
    if bas and j is not None:                                                        # le jean s'use là où l'on s'agenouille et où l'on s'assoit
        for g in ("jambeG", "jambeD"):
            d = np.linalg.norm((x - j[g]) * [1.25, 1, 0.80], axis=1)
            frotte = np.maximum(frotte, doux(0.120, 0.030, d) * doux(0.05, -0.75, n[:, 1]) * (0.62 + 0.40 * large))
        h = (j["cuisseG"] + j["jambeG"]) / 2
        d = np.linalg.norm((x * [np.sign(1.0), 1, 1] - np.stack([np.where(x[:, 0] >= 0, h[0], -h[0]), np.full(len(x), h[1]), np.full(len(x), h[2])], 1)) * [1.4, 1, 0.55], axis=1)
        frotte = np.maximum(frotte, 0.70 * doux(0.125, 0.030, d) * doux(0.05, -0.80, n[:, 1]) * (0.62 + 0.40 * large))
    m = np.clip(frotte * k, 0, 0.75)[:, None]
    gris = c.mean(1, keepdims=True)
    passe = np.clip((c * 0.80 + gris * 0.20) * 1.75 + 0.035, 0, 1)
    c = c * ton[:, None]
    c = c * (1 - m) + passe * m
    return np.clip(c * (1 - 0.22 * doux(-30, -150, arete))[:, None], 0, 1)


def _points(d, s, pas, trait, large):
    """Masque d'un pointillé : `d` distance à la ligne du fil, `s` abscisse le long."""
    a = np.abs((s / pas) % 1.0 - 0.5) * pas                                           # 0 au milieu du point
    return doux(large, large * 0.45, np.abs(d)) * doux(trait / 2 + 0.0009, trait / 2 - 0.0007, a)


def piquer(nom, p, x, n, c, lignes):
    """
    Surpiqûres. `lignes` : soit une couture plaquée sur l'étoffe (points, largeur du pli), soit un ourlet (centre, axe, distance au
    bord) dont le fil fait le tour.
    """
    fil = FIL.get(nom)
    if fil is None or not lignes:
        return c
    base = np.asarray(p.base if p.base is not None else c.mean(0), float)
    teinte = f.lineaire(fil) if isinstance(fil, str) else np.clip(base * fil + (0.02 if fil > 1 else 0), 0, 1)
    if not isinstance(fil, str) and base.mean() < 0.06:                              # sur une étoffe sombre, un fil plus sombre ne se verrait pas
        teinte = np.clip(base * 2.1 + 0.03, 0, 1)
    pas, trait, large = 0.0125, 0.0082, 0.0019
    m = np.zeros(len(x))
    for l in lignes:
        if l[0] == "pli":
            q, larg = l[1], l[2]
            L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
            s = np.arange(0, L[-1], 0.0006)
            c_ = np.stack([np.interp(s, L, q[:, i]) for i in range(3)], 1)
            T = np.gradient(c_, axis=0)
            T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
            pres = np.flatnonzero(np.all((x > c_.min(0) - 0.02) & (x < c_.max(0) + 0.02), 1))
            if not len(pres):
                continue
            d, i = cKDTree(c_).query(x[pres], distance_upper_bound=0.02)
            ok = np.isfinite(d)
            pres, i = pres[ok], i[ok]
            o = x[pres] - c_[i]
            cote = np.cross(T[i], n[pres])
            cote /= np.linalg.norm(cote, axis=1, keepdims=True) + 1e-9
            w, haut = np.einsum("ij,ij->i", o, cote), np.abs(np.einsum("ij,ij->i", o, n[pres]))
            bout = doux(0.0, 0.010, s[i]) * doux(L[-1], L[-1] - 0.010, s[i])
            for e in ((larg + 0.0042, -larg - 0.0042) if nom in DOUBLE else (larg + 0.0042,)):
                m[pres] = np.maximum(m[pres], _points(w - e, s[i], pas, trait, large) * doux(0.008, 0.004, haut) * bout)
        else:
            _, o, axe, e, portee = l
            q = x - o
            z = q @ axe
            # la jambe d'à côté finit à la même hauteur : chaque ourlet ne coud que son côté du corps
            pres = np.flatnonzero((np.abs(z + e) < 0.012) & (np.einsum("ij,ij->i", q, q) < portee * portee) & (x[:, 0] * o[0] >= 0))
            if not len(pres):
                continue
            r = q[pres] - z[pres][:, None] * axe
            a = np.cross(axe, [0.0, 0, 1] if abs(axe[2]) < 0.9 else [1.0, 0, 0])
            a /= np.linalg.norm(a)
            ang = np.arctan2(r @ np.cross(axe, a), r @ a)
            tour = 2 * np.pi * float(np.median(np.linalg.norm(r, axis=1)))
            nb = max(6, round(tour / pas))
            m[pres] = np.maximum(m[pres], _points(z[pres] + e, (ang / (2 * np.pi)) * nb * pas, pas, trait, large))
    return melanger(c * (1 - 0.18 * m)[:, None], teinte, m * 0.88)


def proches(p, lignes, tol=0.006):
    """Parmi les coutures d'un corps, celles qui courent sur cette pièce."""
    r = []
    kd = None
    for l in lignes:
        if l[0] == "pli":
            kd = kd or cKDTree(p.v)
            if np.median(kd.query(l[1])[0]) < tol:
                r.append(l)
        else:
            q = p.v - l[1]
            z = q @ l[2]
            m = np.einsum("ij,ij->i", q, q) < l[4] ** 2
            if m.any() and z[m].max() < 0.006 and z[m].max() > -0.006:               # la pièce s'arrête bien à cet ourlet
                r.append(l)
    return r
