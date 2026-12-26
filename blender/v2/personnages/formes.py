"""
Modelage des personnages : des volumes simples (ellipsoïdes, tubes, boîtes, lofts) fondus les uns dans les autres comme de
la pâte, puis changés en maillage. Chaque forme est une distance signée : négative dedans, positive dehors.

Repère : mètres, le personnage regarde vers -Y, sa gauche est en +X, le sol en z = 0.
"""
import hashlib
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np

F = np.float32
LOIN = 10.0
CACHE = os.environ.get("PERSO_CACHE")
_fils = ThreadPoolExecutor(os.cpu_count())


def vec(*a):
    return np.asarray(a[0] if len(a) == 1 else a, F)


def unite(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) + 1e-12)


def rot(axe, degres):
    """Matrice de rotation autour de « x », « y », « z » ou d'un vecteur."""
    a = unite({"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}.get(axe, axe) if isinstance(axe, str) else axe)
    t = np.radians(degres)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def repere(z, haut=(0, 0, 1)):
    """Base orthonormée (colonnes x, y, z) dont l'axe z suit `z` et dont y est au plus près de `haut`."""
    z = unite(z)
    y = np.asarray(haut, float) - np.dot(haut, z) * z
    if np.linalg.norm(y) < 1e-6:
        y = np.cross(z, (1, 0, 0))
    y = unite(y)
    return np.stack([np.cross(y, z), y, z], 1)


def fondre(a, b, k):
    """Union douce : `k` est la largeur du raccord."""
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def doux(a, b, x):
    """Passage lissé de 0 à 1 quand x va de a à b."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Forme:
    """f(P) : distance signée. c, r : sphère qui contient la surface ; ailleurs, on se contente d'une minoration."""

    __slots__ = ("f", "c", "r")

    def __init__(self, f, c=None, r=None):
        self.f, self.c, self.r = f, None if c is None else vec(c), r

    def __call__(self, P):
        return self.f(P)

    def pres(self, P, marge):
        """(distance, masque) : calcul exact près de la forme, minoration par la sphère au loin."""
        if self.r is None:
            return self.f(P), None
        o = P - self.c
        d = np.sqrt(np.einsum("ij,ij->i", o, o)) - F(self.r)
        m = d < marge
        n = int(m.sum())
        if n == len(P):
            return self.f(P), None
        if n:
            d[m] = self.f(P[m])
        return d, m


def _sphere(formes, plus=0.0):
    if any(g.r is None for g in formes):
        return None, None
    lo = np.min([g.c - g.r for g in formes], 0)
    hi = np.max([g.c + g.r for g in formes], 0)
    c = (lo + hi) / 2
    return c, float(max(np.linalg.norm(g.c - c) + g.r for g in formes)) + plus


def union(*formes, k=0.0):
    formes = [g for g in formes if g is not None]
    if len(formes) == 1:
        return formes[0]

    def f(P):
        d = None
        for g in formes:
            x, _ = g.pres(P, 0.03 + k)
            d = x if d is None else fondre(d, x, k)
        return d

    return Forme(f, *_sphere(formes, k / 6))


def moins(a, *trous, k=0.0):
    def f(P):
        d = a(P)
        for g in trous:
            x, m = g.pres(P, 0.03 + k)
            if m is None:
                d = -fondre(-d, x, k)
            elif m.any():
                d[m] = -fondre(-d[m], x[m], k)
        return d

    return Forme(f, a.c, a.r)


def inter(a, *autres, k=0.0):
    def f(P):
        d = a(P)
        for g in autres:
            d = -fondre(-d, -g(P), k)
        return d

    return Forme(f, a.c, a.r)


def miroir(a):
    """La forme et son symétrique gauche-droite."""
    if a.r is None:
        c, r = None, None
    else:
        c, r = vec(0, a.c[1], a.c[2]), a.r + abs(float(a.c[0]))

    def f(P):
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        return a.pres(Q, 0.05)[0]

    return Forme(f, c, r)


def bouger(a, d=(0, 0, 0), R=None, e=1.0, pivot=(0, 0, 0)):
    """Échelle e puis rotation R autour du pivot, puis déplacement d."""
    R = np.eye(3) if R is None else np.asarray(R, float)
    Rf, p, dd = R.astype(F), vec(pivot), vec(d)

    def f(P):
        return a(((P - dd - p) @ Rf) / F(e) + p) * F(e)

    if a.r is None:
        return Forme(f)
    return Forme(f, R @ ((a.c - p) * e) + p + dd, a.r * e)


def relief(a, fn, plus=0.01):
    """Gonfle (valeur positive) ou creuse la surface de `fn(P)` mètres. Les coutures (`creux`) sont d'abord plaquées sur elle."""
    fn = fn.sur(a) if hasattr(fn, "sur") else fn

    def f(P):
        d = a(P)
        m = np.abs(d) < 0.03
        if m.any():
            d[m] -= fn(P[m]).astype(F)
        return d

    return Forme(f, a.c, None if a.r is None else a.r + plus)


def gonfler(a, e):
    return Forme(lambda P: a(P) - F(e), a.c, None if a.r is None else a.r + max(e, 0))


def coque(a, e):
    """Paroi d'épaisseur e, posée vers l'intérieur de la surface."""
    return Forme(lambda P: np.abs(a(P) + F(e / 2)) - F(e / 2), a.c, a.r)


def libre(fn, c=None, r=None):
    return Forme(lambda P: np.asarray(fn(P), F), c, r)


# --- volumes ----------------------------------------------------------------

def ell(c, r, R=None):
    c, r = vec(c), vec(r if np.ndim(r) else (r, r, r))
    Rf = None if R is None else np.asarray(R, F)

    def f(P):
        q = P - c
        if Rf is not None:
            q = q @ Rf
        a = q / r
        k0 = np.sqrt(np.einsum("ij,ij->i", a, a))
        b = a / r
        k1 = np.sqrt(np.einsum("ij,ij->i", b, b))
        return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min()).astype(F)

    return Forme(f, c, float(r.max()))


def boite(c, demi, R=None, rond=0.004):
    c, h = vec(c), vec(demi) - F(rond)
    Rf = None if R is None else np.asarray(R, F)

    def f(P):
        q = P - c
        if Rf is not None:
            q = q @ Rf
        q = np.abs(q) - h
        ext = np.maximum(q, 0)
        return np.sqrt(np.einsum("ij,ij->i", ext, ext)) + np.minimum(q.max(1), 0) - F(rond)

    return Forme(f, c, float(np.linalg.norm(h)) + rond)


def cylindre(a, b, ra, rb=None, rond=0.004):
    a, b = vec(a), vec(b)
    rb = ra if rb is None else rb
    ax = b - a
    L = float(np.linalg.norm(ax))
    u = ax / L

    def f(P):
        q = P - a
        t = q @ u
        rad = np.sqrt(np.maximum(np.einsum("ij,ij->i", q, q) - t * t, 0))
        r = ra + (rb - ra) * np.clip(t / L, 0, 1)
        dx, dy = rad - (r - rond), np.abs(t - L / 2) - (L / 2 - rond)
        return np.minimum(np.maximum(dx, dy), 0) + np.sqrt(np.maximum(dx, 0) ** 2 + np.maximum(dy, 0) ** 2) - F(rond)

    return Forme(f, (a + b) / 2, float(np.hypot(L / 2, max(ra, rb))))


def tore(c, grand, petit, axe=(0, 0, 1), haut=None):
    """`grand` : rayon, ou (rayon x, rayon y) pour un anneau ovale ; `petit` : rayon du boudin, ou (radial, axial)."""
    c = vec(c)
    R = repere(axe, haut if haut is not None else ((0, 1, 0) if abs(unite(axe)[1]) < 0.9 else (0, 0, 1))).astype(F)
    g = vec(grand if np.ndim(grand) else (grand, grand))
    p = vec(petit if np.ndim(petit) else (petit, petit))

    def f(P):
        q = (P - c) @ R
        h = np.sqrt((q[:, 0] / g[0]) ** 2 + (q[:, 1] / g[1]) ** 2) + 1e-9
        # distance radiale à l'ovale, mesurée le long du rayon
        rad = np.sqrt(q[:, 0] ** 2 + q[:, 1] ** 2)
        dr = rad - rad / h
        k0 = np.sqrt((dr / p[0]) ** 2 + (q[:, 2] / p[1]) ** 2)
        k1 = np.sqrt((dr / p[0] ** 2) ** 2 + (q[:, 2] / p[1] ** 2) ** 2) + 1e-9
        return (k0 * (k0 - 1) / k1).astype(F)

    return Forme(f, c, float(g.max() + p.max()))


def demi_espace(point, normale):
    """Tout ce qui est derrière le plan (du côté opposé à la normale)."""
    n, p = vec(unite(normale)), vec(point)
    return Forme(lambda P: (P - p) @ n)


def courbe(pts, n):
    """Catmull-Rom : n points régulièrement répartis en paramètre, pour des positions ou des rayons."""
    p = np.asarray(pts, float)
    if p.ndim == 1:
        p = p[:, None]
    m = len(p)
    if m == 2:
        t = np.linspace(0, 1, n)[:, None]
        return p[0] * (1 - t) + p[1] * t
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, m - 1, n)
    i = np.minimum(t.astype(int), m - 2)
    u = (t - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)


def _axe(pts, n, M=161):
    """Courbe échantillonnée finement, et n points grossiers pour chercher le plus proche."""
    c = courbe(pts, M)
    i = np.linspace(0, M - 1, n).round().astype(int)
    return c, i


def _proche(P, c, idx, r=None, tours=2):
    """Paramètre (en échantillons fins) du point de la courbe le plus proche, affiné `tours` fois sur la courbe lisse."""
    best = np.full(len(P), F(1e9))
    g = np.zeros(len(P), F)
    for i0, i1 in zip(idx[:-1], idx[1:]):
        a, ab = c[i0], c[i1] - c[i0]
        ap = P - a
        t = np.clip(ap @ ab / F(ab @ ab + 1e-12), 0, 1)
        o = ap - t[:, None] * ab
        d = np.sqrt(np.einsum("ij,ij->i", o, o))
        if r is not None:
            d = d - (r[i0] + (r[i1] - r[i0]) * t)
        m = d < best
        best = np.where(m, d, best)
        g = np.where(m, i0 + t * (i1 - i0), g)
    M = len(c)
    for _ in range(tours):
        i = np.minimum(g.astype(np.int32), M - 2)
        u = (g - i)[:, None]
        q = c[i] * (1 - u) + c[i + 1] * u
        t = c[i + 1] - c[i]
        pas = np.einsum("ij,ij->i", P - q, t) / (np.einsum("ij,ij->i", t, t) + 1e-12)
        g = np.clip(g + np.clip(pas, -6, 6), 0, M - 1).astype(F)
    return g


def _lire(tab, g):
    i = np.minimum(g.astype(np.int32), len(tab) - 2)
    u = (g - i)[:, None].astype(F)
    return tab[i] * (1 - u) + tab[i + 1] * u


def cadre(pts, r, haut=(0, 0, 1), torsion=0.0, c=None):
    """Le long d'une courbe : points, tangentes, directions de la largeur et de l'épaisseur, demi-axes de la section."""
    c = _axe(pts, 3)[0] if c is None else c
    M = len(c)
    r = np.asarray(r, float)
    if r.ndim == 0:
        r = np.full(len(pts), float(r))
    if r.ndim == 1:
        r = np.stack([r, r], 1)
    rr = np.maximum(courbe(r, M), 1e-4)
    T = np.gradient(c, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    hauts = np.asarray(haut, float)
    if hauts.ndim == 1:
        # transport le long de la courbe, pour que la section ne se retourne pas
        v = hauts - hauts @ T[0] * T[0]
        v = unite(v if np.linalg.norm(v) > 1e-5 else np.cross(T[0], (1, 0.3, 0.2)))
        VV = [v]
        for i in range(1, M):
            v = VV[-1] - VV[-1] @ T[i] * T[i]
            VV.append(unite(v))
        VV = np.array(VV)
    else:
        VV = courbe(hauts, M)
        VV -= np.einsum("ij,ij->i", VV, T)[:, None] * T
        VV /= np.linalg.norm(VV, axis=1, keepdims=True) + 1e-12
    if np.any(torsion):
        a = np.radians(np.linspace(0, 1, M) * torsion)[:, None]
        VV = VV * np.cos(a) + np.cross(T, VV) * np.sin(a)
    return c, T, np.cross(VV, T), VV, rr


def tube(pts, r, n=None, haut=(0, 0, 1), torsion=0.0, sillons=None, bout=None, motif=None, tours=None):
    """
    Boudin le long d'une courbe. `r` : un rayon par point, ou des couples (largeur, épaisseur) pour une section aplatie, la
    largeur étant perpendiculaire à `haut`. `sillons` = (nombre, profondeur) : cannelures dans le sens de la longueur.
    `motif(s, a)` : creux en mètres selon la longueur parcourue et l'angle autour de l'axe (tresses, torsades).
    `bout` : longueur des bouts arrondis, ou un couple (début, fin) ; sans lui, celle du plus petit rayon.
    `tours` : affinages du point de l'axe le plus proche. Un volume plus large que long en demande davantage, sinon il se fend.
    """
    n = n or max(3, (len(pts) - 1) * 4 + 1)
    tours = tours or (2 if bout is None else 10)
    c, idx = _axe(pts, n)
    M = len(c)
    c, T, UU, VV, rr = cadre(pts, r, haut, torsion, c)
    rond = bool(np.allclose(rr[:, 0], rr[:, 1])) and sillons is None and motif is None
    parcours = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]).astype(F)
    tab = np.concatenate([c, UU, VV, T, rr], 1).astype(F)
    c32, rm = c.astype(F), rr.mean(1).astype(F)

    def f(P):
        g = _proche(P, c32, idx, rm, tours)
        q = _lire(tab, g)
        o = P - q[:, :3]
        if rond:
            return (np.sqrt(np.einsum("ij,ij->i", o, o)) - q[:, 12]).astype(F)
        u, v, w = (np.einsum("ij,ij->i", o, q[:, j:j + 3]) for j in (3, 6, 9))
        ru, rv = q[:, 12], q[:, 13]
        rw = np.minimum(ru, rv) if bout is None else np.where(w < 0, F(bout[0]), F(bout[1])) if isinstance(bout, tuple) else F(bout)
        x, y, z = u / ru, v / rv, w / rw
        k0 = np.sqrt(x * x + y * y + z * z)
        k1 = np.sqrt((x / ru) ** 2 + (y / rv) ** 2 + (z / rw) ** 2) + 1e-9
        d = k0 * (k0 - 1) / k1
        if sillons:
            nb, prof = sillons[:2]
            lon = g / (M - 1)
            fin = np.clip(np.minimum(lon / 0.10, (1 - lon) / 0.25), 0, 1) if len(sillons) < 3 else 1
            d = d + F(prof) * fin * (0.5 - 0.5 * np.cos(np.arctan2(y, x) * nb)) ** 0.7
        if motif:
            d = d + motif(np.interp(g, np.arange(M), parcours), np.arctan2(y, x))
        return d.astype(F)

    lo, hi = c.min(0), c.max(0)
    m = (lo + hi) / 2
    return Forme(f, m, float((np.linalg.norm(c - m, axis=1) + rr.max(1)).max()))


COUTURES = []                                                                          # celles du corps en cours de modelage (voir produire.modeler)


def ourlet(centre, axe, retrait=0.014, portee=0.15):
    """Bord d'une manche ou d'une jambe : le fil en fera le tour à `retrait` mètres. `axe` : vers le dehors."""
    a = np.asarray(axe, float)
    COUTURES.append(("bord", np.asarray(centre, float), a / np.linalg.norm(a), retrait, portee))


def creux(pts, larg, prof, fin=(0.2, 0.2), n=None):
    """
    Pli de peau ou couture : creuse la surface le long d'une ligne (à donner à `relief`, qui la plaque sur la surface : un tracé
    approximatif suffit). Profondeur négative : bourrelet.
    """
    c, idx = _axe(pts, n or max(3, (len(pts) - 1) * 4 + 1))
    c32, M = c.astype(F), len(c)
    lo, hi = c.min(0) - 3.2 * larg, c.max(0) + 3.2 * larg

    def fn(P):
        r = np.zeros(len(P), F)
        m = np.all((P > lo) & (P < hi), 1)
        if m.any():
            Q = P[m]
            g = _proche(Q, c32, idx)
            o = Q - _lire(c32, g)
            t = g / (M - 1)
            e = np.exp(-np.einsum("ij,ij->i", o, o) / F(larg * larg))
            if fin:
                e = e * np.clip(t / max(fin[0], 1e-6), 0, 1) * np.clip((1 - t) / max(fin[1], 1e-6), 0, 1)
            r[m] = -F(prof) * e
        return r

    def sur(a):
        q = endroit(a, coller(a, courbe(pts, 33), pas=12))
        if prof > 0 and larg <= 0.006:                                                 # une couture : la cuisson y passera le fil (etoffe.piquer)
            COUTURES.append(("pli", np.asarray(q, float), larg))
        return creux(q, larg, prof, fin, n or max(17, (len(pts) - 1) * 4 + 1))

    fn.sur = sur
    return fn


def somme(*fns):
    def fn(P):
        return sum((g(P) for g in fns), np.zeros(len(P), F))

    fn.sur = lambda a: somme(*(g.sur(a) if hasattr(g, "sur") else g for g in fns))
    return fn


def coller(forme, pts, h=0.0, pas=8):
    """Plaque une ligne de points sur la surface d'une forme, puis l'en écarte de h (un nombre, ou un par point)."""
    P = np.asarray(pts, F).copy()
    for _ in range(pas):
        g = gradient(forme, P)
        P -= g.astype(F) * forme(P)[:, None]
    return P + gradient(forme, P) * np.reshape(h, (-1, 1))


def endroit(forme, P, mince=0.03):
    """Des points tombés sur l'envers d'une étoffe (tournés vers l'axe du corps) la traversent, si elle fait moins de `mince` mètres."""
    P = P.astype(F)
    g = gradient(forme, P).astype(F)
    k = np.flatnonzero(g[:, 0] * P[:, 0] + g[:, 1] * P[:, 1] < 0)
    if not len(k):
        return P
    s, vu = np.full(len(k), F(0.0015)), np.zeros(len(k), bool)
    for _ in range(60):
        d = forme(P[k] - g[k] * s[:, None])
        vu |= d >= -1e-4
        s = np.where(vu, s, s + np.maximum(-d * F(0.7), F(1e-4)))
    m = vu & (s < mince)
    P[k[m]] -= g[k[m]] * s[m][:, None]
    return P


def loft(sections, expo=2.0, rond=0.01, ferme=(True, True)):
    """
    Volume vertical par sections (z, cx, cy, rx, ry avant, ry arrière). Entre deux sections, la forme passe en douceur ;
    `expo` > 2 rend le contour plus carré.
    """
    from scipy.interpolate import PchipInterpolator
    s = np.asarray(sorted(sections), float)
    z = np.linspace(s[0, 0], s[-1, 0], 240)
    tab = np.stack([PchipInterpolator(s[:, 0], s[:, j])(z) for j in range(1, 6)], 1)
    pente = np.sqrt(1 + np.gradient(tab[:, 2], z) ** 2)
    z0, z1 = s[0, 0], s[-1, 0]

    def f(P):
        cx, cy, rx, ra, rb, pe = (np.interp(P[:, 2], z, col).astype(F) for col in (*tab.T, pente))
        x, y = P[:, 0] - cx, P[:, 1] - cy
        ry = np.where(y < 0, ra, rb)
        a, b = np.abs(x) / rx, np.abs(y) / ry
        if expo == 2.0:
            k0 = np.sqrt(a * a + b * b)
            k1 = np.sqrt((a / rx) ** 2 + (b / ry) ** 2) + 1e-6
            d = k0 * (k0 - 1) / k1
        else:
            k0 = (a ** expo + b ** expo) ** (1 / expo)
            d = (k0 - 1) * np.sqrt(x * x + y * y) / np.maximum(k0, 1e-3)
            d = np.where(k0 < 0.2, -0.8 * np.minimum(rx, ry), d)
        d = d / pe
        bas = (z0 - P[:, 2]) if ferme[0] else F(-LOIN)
        haut = (P[:, 2] - z1) if ferme[1] else F(-LOIN)
        cap = np.maximum(bas, haut)
        return -fondre(-d, -cap, rond * 2).astype(F)

    c = vec((s[:, 1].min() + s[:, 1].max()) / 2, (s[:, 2].min() + s[:, 2].max()) / 2, (z0 + z1) / 2)
    ray = np.linalg.norm([max(s[:, 3].max(), 1e-3) + np.ptp(s[:, 1]) / 2, s[:, 4:6].max() + np.ptp(s[:, 2]) / 2, (z1 - z0) / 2])
    return Forme(f, c, float(ray))


def rides(centre, axe, portee, ampleur, pas, sens=None, net=1.6):
    """Plis de tissu : ondulations de période `pas` le long de `axe`, qui s'éteignent à `portee` du centre."""
    c, a = vec(centre), vec(unite(axe))
    s = None if sens is None else vec(unite(sens))

    def fn(P):
        o = P - c
        t = o @ a
        e = np.exp(-np.einsum("ij,ij->i", o, o) / F(portee ** 2))
        if s is not None:
            e = e * doux(-0.35, 0.6, (o @ s) / (np.sqrt(np.einsum("ij,ij->i", o, o)) + 1e-6))
        q = 0.5 + 0.5 * np.cos(2 * np.pi * t / pas + 2.1 * np.sin(t / pas * 1.7 + o[:, 0] * 9))
        return F(ampleur) * e * (q ** net - 0.35)

    return fn


def entoile(bord, *plis):
    """Des plis qui s'éteignent à l'approche d'un bord (`bord(P)` : mètres qui en séparent) : un devant de veste reste droit."""
    fn = somme(*plis)
    return lambda P: fn(P) * doux(0.006, 0.034, bord(P)).astype(F)


# --- maillage ---------------------------------------------------------------

def evaluer(f, P, bloc=120000):
    if len(P) <= bloc:
        return f(P)
    return np.concatenate(list(_fils.map(f, np.array_split(P, len(P) // bloc + 1))))


def mailler(f, pas, bornes=None, marge=0.012, nom=None):
    """Maillage de la surface, mailles de `pas` mètres. Le calcul fin ne porte que sur les blocs traversés par la surface."""
    from skimage.measure import marching_cubes
    if bornes is None:
        bornes = (f.c - f.r - marge, f.c + f.r + marge)
    lo, hi = np.asarray(bornes[0], float), np.asarray(bornes[1], float)
    cle = None
    if CACHE and nom:
        rng = np.random.default_rng(7)
        S = (lo + (hi - lo) * rng.random((30000, 3))).astype(F)
        cle = os.path.join(CACHE, f"{nom}_{hashlib.sha1(np.round(evaluer(f, S), 6).tobytes() + repr((pas, lo.tolist(), hi.tolist())).encode()).hexdigest()[:12]}.npz")
        if os.path.exists(cle):
            # le tirage peut manquer une retouche de quelques millimètres : on revérifie la surface gardée, sommet par sommet
            z = np.load(cle)
            if "d" in z and np.abs(evaluer(f, z["v"].astype(F)) - z["d"]).max() < 2e-6:
                return z["v"], z["t"]
    B = 8
    nb = np.maximum(np.ceil((hi - lo) / (pas * B)).astype(int), 1)
    dim = nb * B + 1
    g = np.stack(np.meshgrid(*(np.arange(k) for k in nb), indexing="ij"), -1).reshape(-1, 3)
    d = evaluer(f, (lo + (g + 0.5) * B * pas).astype(F))
    vif = np.abs(d) < B * pas * 0.87 * 1.45 + pas
    vol = np.repeat(np.repeat(np.repeat(np.where(d < 0, F(-3 * pas), F(3 * pas)).reshape(nb), B, 0), B, 1), B, 2)
    vol = np.pad(vol, ((0, 1),) * 3, mode="edge")
    k = np.arange(B + 1)
    loc = np.stack(np.meshgrid(k, k, k, indexing="ij"), -1).reshape(-1, 3)
    gv = g[vif]
    for part in np.array_split(gv, max(1, len(gv) // 600)):
        idx = (part[:, None] * B + loc[None]).reshape(-1, 3)
        vol[idx[:, 0], idx[:, 1], idx[:, 2]] = evaluer(f, (lo + idx * pas).astype(F))
    vol[0], vol[-1], vol[:, 0], vol[:, -1], vol[:, :, 0], vol[:, :, -1] = (np.maximum(x, F(1e-5)) for x in (vol[0], vol[-1], vol[:, 0], vol[:, -1], vol[:, :, 0], vol[:, :, -1]))
    v, t, _, _ = marching_cubes(vol, 0.0, spacing=(pas,) * 3, allow_degenerate=False)
    v = v + lo
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    if np.einsum("ij,ij->", np.cross(b - a, c - a), a) < 0:            # volume signé : normales vers l'extérieur
        t = t[:, ::-1]
    if cle:
        os.makedirs(CACHE, exist_ok=True)
        np.savez(cle, v=v, t=t, d=evaluer(f, v.astype(F)))
    return v, t


def normales(v, t):
    n = np.zeros_like(v)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for i in range(3):
        np.add.at(n, t[:, i], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def poser(f, x, z, y0=-0.6, y1=0.4):
    """Point de la surface vu de face en (x, z), et sa normale."""
    p = np.array([[x, y0, z]], F)
    for _ in range(90):
        d = float(f(p)[0])
        if abs(d) < 2e-4 or p[0, 1] > y1:
            break
        p[0, 1] += max(d * 0.8, 2e-4)
    return p[0].astype(float), gradient(f, p)[0]


def gradient(f, P, h=8e-4):
    g = np.stack([f((P + vec(e) * F(h)).astype(F)) - f((P - vec(e) * F(h)).astype(F)) for e in np.eye(3)], 1)
    return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)


def lineaire(h):
    """« #RRGGBB » en couleur linéaire."""
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
