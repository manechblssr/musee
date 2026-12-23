"""
Maillages légers faits à la main. L'allègement automatique tient bien les gros volumes, mais il met en éclats ce qui est fin et long
(lacets, sourcils) et fait onduler ce qui doit rester net (semelles). Ces pièces-là reçoivent un maillage régulier, bâti sur les
mêmes courbes que leur sculpture : le relief y est ensuite cuit comme sur les autres.
"""
import numpy as np

import formes as f


def joindre(*m):
    """Plusieurs maillages en un seul."""
    k = np.cumsum([0] + [len(v) for v, _ in m])
    return np.concatenate([v for v, _ in m]), np.concatenate([t + d for (_, t), d in zip(m, k)])


def miroir(m):
    """Le maillage et son reflet de l'autre côté du corps."""
    v, t = m
    return joindre(m, (v * [-1, 1, 1], t[:, ::-1]))


def dehors(v, t):
    """Faces tournées vers l'extérieur."""
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    return v, (t if np.einsum("ij,ij->", np.cross(b - a, c - a), a - v.mean(0)) > 0 else t[:, ::-1])


def anneaux(R, bouts=(None, None)):
    """Coud des anneaux de même taille (n, m, 3) ; `bouts` : pointe qui ferme chaque extrémité."""
    n, m = R.shape[:2]
    v = [R.reshape(-1, 3)]
    j = np.arange(m)
    k = (j + 1) % m
    t = []
    for i in range(n - 1):
        a, b = i * m, (i + 1) * m
        # la diagonale la plus courte : pas de pli dans les virages
        d = np.linalg.norm(R[i, j] - R[i + 1, k], axis=1) <= np.linalg.norm(R[i, k] - R[i + 1, j], axis=1)
        t.append(np.where(d[:, None], np.stack([a + j, a + k, b + k], 1), np.stack([a + j, a + k, b + j], 1)))
        t.append(np.where(d[:, None], np.stack([a + j, b + k, b + j], 1), np.stack([a + k, b + k, b + j], 1)))
    q = n * m
    for p, i, sens in ((bouts[0], 0, 1), (bouts[1], (n - 1) * m, -1)):
        if p is not None:
            v.append(np.asarray(p, float)[None])
            t.append(np.stack([np.full(m, q), i + k, i + j], 1)[:, ::sens])
            q += 1
    return dehors(np.concatenate(v), np.concatenate(t))


def tuyau(pts, r, n, m=6, haut=(0, 0, 1), torsion=0.0, calotte=1, maigre=0.0):
    """
    Le boudin de `formes.tube` en `n` anneaux de `m` côtés, répartis selon la longueur et la courbure, bouts arrondis par `calotte`
    anneaux de plus. `maigre` : épaisseur retirée, quand des sillons creusent la sculpture.
    """
    c, T, U, V, rr = f.cadre(pts, r, haut, torsion)
    rr = np.maximum(rr - maigre, 1e-4)
    d = np.linalg.norm(np.diff(c, axis=0), axis=1)
    tour = np.arccos(np.clip(np.einsum("ij,ij->i", T[:-1], T[1:]), -1, 1))
    s = np.concatenate([[0], np.cumsum(d / d.sum() + 0.45 * tour / max(tour.sum(), 0.6))])
    g = np.interp(np.linspace(0, s[-1], n), s, np.arange(len(c)))
    lire = lambda x: np.stack([np.interp(g, np.arange(len(c)), x[:, i]) for i in range(x.shape[1])], 1)
    C, T, U, V, R = map(lire, (c, T, U, V, rr))
    a = 2 * np.pi * (np.arange(m) + 0.5) / m
    plein = np.sqrt(2 * np.pi / (m * np.sin(2 * np.pi / m)))                             # même aire que la section ronde
    tour_ = np.cos(a)[None, :, None] * U[:, None] * R[:, None, :1] + np.sin(a)[None, :, None] * V[:, None] * R[:, None, 1:]
    corps = C[:, None] + tour_ * plein
    av, ap = [], []
    for i in range(calotte):
        x = np.pi / 2 * (i + 1) / (calotte + 1)
        for l, e, sens in ((av, 0, -1), (ap, -1, 1)):
            l.append(C[e] + T[e] * sens * R[e].min() * np.sin(x) + tour_[e] * plein * np.cos(x))
    G = np.concatenate([np.array(av[::-1]).reshape(-1, m, 3), corps, np.array(ap).reshape(-1, m, 3)])
    return anneaux(G, (C[0] - T[0] * R[0].min(), C[-1] + T[-1] * R[-1].min()))


def plie(pts, z0, z1, e):
    """Feuille pliée debout : `pts` = (x, y) de chaque pli, de z0 à z1, épaisse de `e`."""
    p = np.asarray(pts, float)
    d = np.gradient(p, axis=0)
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    n *= e / 2 / np.linalg.norm(n, axis=1, keepdims=True)
    c = lambda q, z: np.concatenate([q, np.full((len(q), 1), z)], 1)
    G = np.stack([c(p + n, z0), c(p + n, z1), c(p - n, z1), c(p - n, z0)], 1)
    return anneaux(G, (G[0].mean(0), G[-1].mean(0)))


def pastille(p, n, r, e, m=10):
    """Bouton rond : tranche, chanfrein et cuvette. Pas de dos, le tissu le cache."""
    n = np.asarray(n, float) / np.linalg.norm(n)
    u = np.cross(n, (0.0, 0.0, 1.0) if abs(n[2]) < 0.9 else (1.0, 0.0, 0.0))
    u /= np.linalg.norm(u)
    a = 2 * np.pi * np.arange(m)[:, None] / m
    d = np.cos(a) * u + np.sin(a) * np.cross(n, u)
    return anneaux(np.array([p + n * h + d * x for x, h in ((r, -0.6 * e), (r, 0.5 * e), (0.84 * r, e))]), (None, p + n * (e - 0.04 * r)))


def tour(centre, profil, m=16):
    """Volume tourné autour d'un axe vertical : `profil` = (rayon, hauteur) de bas en haut. Ouvert aux deux bouts."""
    a = 2 * np.pi * (np.arange(m) + 0.5) / m
    return anneaux(np.array([np.stack([centre[0] + r * np.cos(a), centre[1] + r * np.sin(a), np.full(m, z)], 1) for r, z in profil]))


def galette(forme, centre, u, v, bas, haut, m=26, bords=((0.0055, 0.0), (0.0012, 0.20), (0.0, 0.52), (0.0012, 0.86), (0.0060, 1.0), (0.030, 0.98)), coeur=0.45):
    """
    Volume plat posé à l'horizontale (une semelle). Son contour est lu sur la sculpture `forme` à mi-hauteur, dans `m` directions
    autour de `centre` ; `u`, `v` : demi-axes ; `bas(P)`, `haut(P)` : hauteur des faces. `bords` : (retrait, hauteur) de chaque anneau ;
    un dernier, réduit à `coeur` autour du centre, porte le dessus jusque sous la chaussure, même là où le bout est en retrait.
    """
    a = 2 * np.pi * np.arange(m) / m
    d = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v
    lo, hi = np.full(m, 0.05), np.full(m, 2.4)
    for _ in range(26):
        r = (lo + hi) / 2
        P = (centre + d * r[:, None]).astype(f.F)
        P[:, 2] = (bas(P) + haut(P)) / 2
        dans = f.evaluer(forme, P) < 0
        lo, hi = np.where(dans, r, lo), np.where(dans, hi, r)
    P = centre + d * lo[:, None]
    # vers l'intérieur, dans le plan
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    n = np.stack([-t[:, 1], t[:, 0], np.zeros(m)], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    n *= np.sign(np.einsum("ij,ij->i", n, centre - P))[:, None]
    G = []
    for retrait, h in bords:
        q = P + n * retrait
        b, s = bas(q.astype(f.F)), haut(q.astype(f.F))
        q[:, 2] = b + (s - b) * h
        G.append(q)
    q = centre + (P - centre) * coeur
    q[:, 2] = G[-1][:, 2]
    G.append(q)
    c = np.array(centre, float)[None]
    c[0, 2] = bas(c.astype(f.F))[0]
    return anneaux(np.array(G), (c[0], None))
