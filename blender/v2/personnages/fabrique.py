"""
Du modelage au jeu : chaque pièce est allégée, dépliée dans un atlas commun à son lot (un corps ou une tête), puis la sculpture
fine y est cuite : couleur avec occlusion teintée, relief et rugosité. La peinture est recalculée au pixel, pas aux sommets.
"""
import math
import os

import bpy
import numpy as np
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

import etoffe
import formes as f
from atelier import maille, rugosite
from corps import OS
from pose import B2S, matrices, poids


# ombre propre de chaque finition : la peau rougit dans ses creux au lieu de griser
CREUX = {"peau": (0.50, 0.92, 1.02), "tissu": (0.86, 0.90, 0.90), "laine": (0.86, 0.92, 0.92), "cheveux": (0.85, 0.92, 0.95)}
FOND = {"peau": 0.14, "cheveux": 0.26, "laine": 0.16}                                 # l'ombre la plus dense de chaque matière
# ce que l'œil suit sur une silhouette (contour du visage, manches, doigts, sourcils) garde plus de triangles que le reste
FIN = {"peau": 1.35, "main": 1.5, "manche": 1.5, "sourcil": 1.6, "pantalon": 1.2, "salopette": 1.2, "sweat": 1.3}
SSS = "#DF8271"


def alleger(v, t, budget, garder=None, force=1e-3):
    """Réduction par effondrement d'arêtes. `garder` : par sommet, de 0 à 1, combien l'endroit mérite qu'on y laisse des triangles."""
    if len(t) <= budget:
        return v, t
    o = maille("_red", v, t)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = budget / len(t)
    m.use_collapse_triangulate = True
    if garder is not None:
        g = o.vertex_groups.new(name="g")
        q = np.round((1 - np.clip(garder, 0, 1)) * 20).astype(int)
        for k in np.unique(q):
            g.add(np.flatnonzero(q == k).tolist(), k / 20, "REPLACE")
        m.vertex_group = "g"
        m.vertex_group_factor = force
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    nv = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", nv)
    me.calc_loop_triangles()
    nt = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", nt)
    e.to_mesh_clear()
    d = o.data
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(d)
    return nettoyer(nv.reshape(-1, 3).astype(float), nt.reshape(-1, 3))


def nettoyer(v, t):
    """Sans triangle plat ni doublon, sans sommet orphelin."""
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    _, i = np.unique(np.sort(t, 1), axis=0, return_index=True)
    t = t[np.sort(i)]
    t = t[aires(v, t) > 1e-10]
    u, inv = np.unique(t, return_inverse=True)
    return v[u], inv.reshape(-1, 3)


def pre_alleger(v, t, cible=60000):
    """Deux passes : la première en grille, rapide, quand le modelage est très dense."""
    return alleger(v, t, cible) if len(t) > cible * 1.5 else (v, t)


def aires(v, t):
    return np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) / 2


def voisins(t):
    """Paires de triangles qui partagent une arête, avec les deux sommets de l'arête."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    q = np.tile(np.arange(len(t)), 3)
    e = np.sort(e, 1)
    o = np.lexsort((e[:, 1], e[:, 0]))
    e, q = e[o], q[o]
    m = np.all(e[1:] == e[:-1], 1)
    return np.stack([q[:-1][m], q[1:][m]], 1), e[:-1][m]


def cacher(k, solidaires, rayons=40, loin=0.9, garde=2, autour=0.004, coins=False):
    """
    Retire de la pièce `k` les triangles qu'aucun regard n'atteint : crâne sous les cheveux, envers des tissus enfouis. `solidaires` :
    pour chaque pose à essayer, les maillages (sommets posés, triangles) du groupe. Une surface vue dans une seule pose est gardée :
    l'intérieur d'une emmanchure se découvre quand le bras passe dans le dos. Autour de ce qui se voit, `autour` mètres restent aussi : le
    bord reculera un peu à l'allègement, et un regard rasant ne doit pas passer dessous. `coins` : regarde aussi près des sommets, pour
    les mailles larges.
    """
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    v, t = solidaires[0][k]
    i = np.arange(rayons) + 0.5
    z = 1 - i / rayons * 0.96
    r, ph = np.sqrt(1 - z * z), i * np.pi * (1 + 5 ** 0.5)
    H = np.stack([r * np.cos(ph), r * np.sin(ph), z], 1)[np.argsort(-np.abs(np.sin(i * 12.9898)))]
    vu = np.zeros(len(t), bool)
    ou = [(1 / 3, 1 / 3, 1 / 3)] + ([(0.8, 0.1, 0.1), (0.1, 0.8, 0.1), (0.1, 0.1, 0.8)] if coins else [])
    for groupe in solidaires:
        dec = np.cumsum([0] + [len(x[0]) for x in groupe])
        arbre = BVHTree.FromPolygons(np.concatenate([x[0] for x in groupe]).tolist(), np.concatenate([x[1] + d for x, d in zip(groupe, dec)]).tolist())
        w = groupe[k][0]
        n = np.cross(w[t[:, 1]] - w[t[:, 0]], w[t[:, 2]] - w[t[:, 0]])
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-15
        x = np.cross(n, np.where(np.abs(n[:, 2:]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]]))
        x /= np.linalg.norm(x, axis=1, keepdims=True) + 1e-15
        y = np.cross(n, x)
        for b in ou:
            c = (w[t] * np.array(b)[None, :, None]).sum(1) + n * 0.0012
            for q in np.flatnonzero(~vu):
                o = Vector(c[q])
                for d in (H @ np.stack([x[q], y[q], n[q]])).tolist():
                    if arbre.ray_cast(o, d, loin)[0] is None:
                        vu[q] = True
                        break
    pr, _ = voisins(t)
    for _ in range(garde):
        g = vu.copy()
        g[pr[vu[pr[:, 0]], 1]] = True
        g[pr[vu[pr[:, 1]], 0]] = True
        vu = g
    if vu.any() and autour:
        c = v[t].mean(1)
        vu |= cKDTree(c[vu]).query(c, workers=-1)[0] < autour
    return nettoyer(v, t[vu]) if vu.any() else (v, t)


def rentrer(v, t, ecran, creux=0.0035, portee=0.020):
    """Sous les cheveux ou la barbe, la peau s'enfonce un peu : allégée, elle ne perce plus la coiffure."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    arbre = BVHTree.FromPolygons(ecran[0].tolist(), ecran[1].tolist())
    n = f.normales(v, t)
    r = v.copy()
    for i in range(len(v)):
        o = Vector(v[i] - n[i] * 0.0005)
        p, q, _, d = arbre.ray_cast(o, Vector(n[i]), portee)
        if p is not None and q @ Vector(n[i]) > 0:                                  # on ressort de la coiffure : le point est dessous
            r[i] -= n[i] * min(creux, d + 0.0015) if d < 0.0010 else n[i] * creux
    return r


def pose_de(v, os, j, M):
    """Sommets de la pièce dans la pose `M` (voir pose.matrices), repère de Blender."""
    class Q:
        pass
    Q.v, Q.os = v, os
    noms, W = poids(Q, j)
    x = np.concatenate([v @ B2S.T, np.ones((len(v), 1))], 1)
    return sum(W[:, i:i + 1] * (x @ M[o][:3].T) for i, o in enumerate(noms)) @ B2S


def couper(t, e, milieu):
    """Coupe les arêtes `e` (paires de sommets triées) au sommet `milieu` donné pour chacune ; les triangles voisins suivent."""
    m = {(int(a), int(b)): int(k) for (a, b), k in zip(e, milieu)}
    r = []
    for a, b, c in t.tolist():
        q = [m.get((min(x, y), max(x, y))) for x, y in ((a, b), (b, c), (c, a))]
        n = sum(x is not None for x in q)
        if n == 0:
            r.append((a, b, c))
        elif n == 3:
            r += [(a, q[0], q[2]), (q[0], b, q[1]), (q[2], q[1], c), (q[0], q[1], q[2])]
        else:
            while q[0] is None or (n == 2 and q[1] is None):                          # l'arête coupée d'abord, puis sa voisine
                a, b, c, q = b, c, a, q[1:] + q[:1]
            r += [(a, q[0], c), (q[0], b, c)] if n == 1 else [(q[0], b, q[1]), (a, q[0], q[1]), (a, q[1], c)]
    return np.array(r, dtype=t.dtype)


def affiner(v, t, dense, os, j, poses, seuil=0.0014, tours=3, plus=0.45):
    """
    Arrondit ce que l'allègement a laissé anguleux : une mèche facettée, une manche où un grand triangle fait une corde droite dès que
    le bras se plie. Les arêtes dont le milieu s'écarte de plus de `seuil` mètres de la surface sculptée, au modelage ou dans l'une des
    `poses`, sont coupées et ce milieu ramené sur la sculpture, sans dépasser `plus` triangles supplémentaires (en proportion).
    """
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    arbre = BVHTree.FromPolygons(dense[0].tolist(), dense[1].tolist())
    limite = int(len(t) * (1 + plus))
    for _ in range(tours):
        e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
        n = f.normales(v, t)
        c, ne = v[e].mean(1), n[e].sum(1)
        ne /= np.linalg.norm(ne, axis=1, keepdims=True) + 1e-12
        s, bon = c.copy(), np.zeros(len(e), bool)
        for i in range(len(e)):
            p, q, _, d = arbre.find_nearest(Vector(c[i]), 0.02)
            if p is not None and q @ Vector(ne[i]) > 0.4:                            # pas l'envers d'une étoffe mince
                s[i], bon[i] = p, True
        faute = np.abs(np.einsum("ij,ij->i", s - c, ne))
        for M in poses:
            w, x = pose_de(v, os, j, M), pose_de(s, os, j, M)
            nw = f.normales(w, t)[e].sum(1)
            nw /= np.linalg.norm(nw, axis=1, keepdims=True) + 1e-12
            faute = np.maximum(faute, np.abs(np.einsum("ij,ij->i", x - w[e].mean(1), nw)))
        k = np.flatnonzero(bon & (faute > seuil))
        k = k[np.argsort(-faute[k])][:max(0, (limite - len(t)) // 2)]
        while len(k):
            v2 = np.concatenate([v, s[k]])
            t2 = couper(t, e[k], np.arange(len(k)) + len(v))
            # un milieu qui retourne un triangle reste où il était
            g = np.cross(v2[t2[:, 1]] - v2[t2[:, 0]], v2[t2[:, 2]] - v2[t2[:, 0]])
            m = f.normales(v, t)
            m2 = np.concatenate([m, ne[k]])
            mal = np.unique(t2[np.einsum("ij,ij->i", g, m2[t2].sum(1)) <= 0])
            mal = mal[mal >= len(v)] - len(v)
            if not len(mal):
                v, t = v2, t2
                break
            k = np.delete(k, mal)
        if not len(k):
            break
    return v, t


def deplisser(v, t, dense, repere, tours=6, bord=0.05, marge=0.0015):
    """
    Rouvre les plis que l'allègement a laissés : une face qui tourne le dos à la sculpture sort noire et se fait de l'ombre à elle-même.
    Selon ce qui l'ouvre le mieux : son arête bascule avec la face voisine, deux de ses sommets se rejoignent, ou l'un d'eux va au
    milieu de ses voisins, posé sur la sculpture. Rien ne se fait qui déplacerait la surface de plus de `marge` mètres : un coin vif n'est
    pas un pli. `dense` : (sommets, triangles) sculptés ; `repere` : (arbre, normales) de ses sommets.
    """
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    kd, dn = repere
    arbre = None
    v, F = v.copy(), [tuple(x) for x in t.tolist()]
    autour = [set() for _ in range(len(v))]
    for i, f in enumerate(F):
        for s in f:
            autour[s].add(i)

    def mal(q, ou=None):
        """Surface repliée des faces `q` (triplets), un sommet pouvant être essayé ailleurs : ou = {sommet: point}."""
        q = np.array(q)
        x = v[q]
        if ou:
            for s, p in ou.items():
                x[q == s] = p
        g = np.cross(x[:, 1] - x[:, 0], x[:, 2] - x[:, 0])
        a = np.linalg.norm(g, axis=1)
        r = N[q].sum(1)
        r /= np.linalg.norm(r, axis=1, keepdims=True) + 1e-12
        return float(np.maximum(bord * a - np.einsum("ij,ij->i", g, r), 0).sum())

    def fidele(avant, q, ou=None):
        """Ce que montraient les faces `avant`, plis mis à part, reste-t-il à portée des faces `q` qui les remplacent ?"""
        y = v[np.array([f for f in avant if mal([f]) <= 0] or avant)]
        y = np.concatenate([y.reshape(-1, 3), y.mean(1), ((y + y[:, [1, 2, 0]]) / 2).reshape(-1, 3)])
        x = v[np.array(q)]
        if ou:
            for s, p in ou.items():
                x[np.array(q) == s] = p
        b = BVHTree.FromPolygons(x.reshape(-1, 3).tolist(), np.arange(len(q) * 3).reshape(-1, 3).tolist())
        return all((b.find_nearest(Vector(c))[3] or 0) <= marge for c in y)

    def poser(p, n):
        c, m, _, _ = arbre.find_nearest(Vector(p), 0.03)
        return np.array(c) if c is not None and m @ Vector(n) > 0.2 else None

    for _ in range(tours):
        T = np.array([f for f in F if f])
        # normale de la sculpture à chaque sommet ; celle du maillage allégé choisit seulement la face d'une étoffe mince
        n0 = np.zeros_like(v)
        g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]])
        for k in range(3):
            np.add.at(n0, T[:, k], g)
        n0 /= np.linalg.norm(n0, axis=1, keepdims=True) + 1e-15
        k = kd.query(v, k=24)[1]
        w = np.clip(np.einsum("ijk,ik->ij", dn[k], n0), 0, 1) ** 2 + 1e-6
        N = (dn[k] * w[..., None]).sum(1)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        ids = [i for i, f in enumerate(F) if f]
        a = np.linalg.norm(g, axis=1)
        r = N[T].sum(1)
        r /= np.linalg.norm(r, axis=1, keepdims=True) + 1e-12
        faute = bord * a - np.einsum("ij,ij->i", g, r)
        q = np.flatnonzero((faute > 0) & (a > 1e-9))
        if not len(q):
            break
        arbre = arbre or BVHTree.FromPolygons(dense[0].tolist(), dense[1].tolist())
        fait = 0
        for i in (ids[x] for x in q[np.argsort(-faute[q])]):
            f = F[i]
            if not f or mal([f]) <= 0:
                continue
            essais = []
            for m in range(3):
                a_, b_, c_ = f[m], f[(m + 1) % 3], f[(m + 2) % 3]
                cote = [j for j in autour[a_] & autour[b_] if j != i]
                bout = len(cote) != 1
                # l'arête bascule
                if not bout:
                    j = cote[0]
                    d_ = next(s for s in F[j] if s not in (a_, b_))
                    if d_ != c_ and not autour[c_] & autour[d_]:
                        n2 = [(c_, a_, d_), (d_, b_, c_)]
                        essais.append((mal(n2) - mal([f, F[j]]), "bascule", (i, j), n2, ([f, F[j]], n2)))
                # deux sommets se rejoignent, sans pincer la surface
                va, vb = ({s for j in autour[x] for s in F[j]} - {x} for x in (a_, b_))
                if not bout and len(va & vb) == 2:
                    lies = autour[a_] | autour[b_]
                    morts = autour[a_] & autour[b_]
                    reste = [tuple(a_ if s == b_ else s for s in F[j]) for j in lies - morts]
                    libre = [all(len(autour[x] & autour[s]) == 2 for s in vs) for x, vs in ((a_, va), (b_, vb))]
                    if not any(libre):
                        continue
                    p = v[b_] if not libre[1] else v[a_] if not libre[0] else poser((v[a_] + v[b_]) / 2, N[a_] + N[b_])
                    if p is not None and len(reste):
                        essais.append((mal(reste, {a_: p}) - mal([F[j] for j in lies]), "joint", (a_, b_), p, ([F[j] for j in lies], reste, {a_: p})))
                # un sommet revient au milieu de ses voisins
                if all(len(autour[a_] & autour[s]) == 2 for s in va):
                    m_ = v[sorted(va)].mean(0)
                    for part in (1.0, 0.5):
                        p = poser(v[a_] + (m_ - v[a_]) * part, N[a_])
                        if p is not None:
                            q_ = [F[j] for j in autour[a_]]
                            essais.append((mal(q_, {a_: p}) - mal(q_), "place", a_, p, (q_, q_, {a_: p})))
            seuil = -0.5 * mal([f])
            bon = next((e for e in sorted(essais, key=lambda e: e[0]) if e[0] <= seuil and fidele(*e[4])), None)
            if not bon:
                continue
            _, quoi, x, y, _ = bon
            fait += 1
            if quoi == "bascule":
                for j, n in zip(x, y):
                    for s in F[j]:
                        autour[s].discard(j)
                    F[j] = n
                for j in x:
                    for s in F[j]:
                        autour[s].add(j)
            elif quoi == "joint":
                a_, b_ = x
                for j in autour[a_] & autour[b_]:
                    for s in F[j]:
                        if s not in x:
                            autour[s].discard(j)
                    F[j] = None
                for j in list(autour[b_]):
                    if F[j]:
                        F[j] = tuple(a_ if s == b_ else s for s in F[j])
                        autour[a_].add(j)
                autour[a_] = {j for j in autour[a_] if F[j]}
                autour[b_] = set()
                v[a_] = y
            else:
                v[x] = y
        if not fait:
            break
    return v, np.array([f for f in F if f], dtype=t.dtype)


def cartes(v, t, seuil=78, kmax=60):
    """
    Partage la pièce en grands îlots dont chaque face reste à moins de `seuil` degrés de la direction moyenne. Une pièce peut réunir des
    dizaines de morceaux séparés (les boucles d'une chevelure) : chacun est découpé pour lui-même, sinon ses deux faces se superposent.
    """
    import heapq
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    ar = np.linalg.norm(n, axis=1)
    n = n / (ar[:, None] + 1e-15)
    pr, _ = voisins(t)
    adj = [[] for _ in range(len(t))]
    for a, b in pr:
        adj[a].append(b)
        adj[b].append(a)
    co = math.cos(math.radians(seuil))
    nb, morceau = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(len(t), len(t))), directed=False)
    aire_m = np.bincount(morceau, ar, nb)
    ordre = np.lexsort((-ar, morceau))
    germes = [int(g) for g in ordre[np.unique(morceau[ordre], return_index=True)[1]]]      # la plus grande face de chaque morceau
    axes = [n[g] for g in germes]

    def pousser(germes, axes):
        lab = np.full(len(t), -1)
        tas = [(0.0, g, k) for k, g in enumerate(germes)]
        heapq.heapify(tas)
        while tas:
            _, i, k = heapq.heappop(tas)
            if lab[i] >= 0:
                continue
            lab[i] = k
            for h in adj[i]:
                if lab[h] < 0:
                    heapq.heappush(tas, (float(1 - n[h] @ axes[k]), h, k))
        return lab

    lab = None
    while True:
        for _ in range(2):
            lab = pousser(germes, axes)
            for k in range(len(germes)):
                m = lab == k
                if m.any():
                    x = (n[m] * ar[m, None]).sum(0)
                    axes[k] = x / (np.linalg.norm(x) + 1e-15)
                    germes[k] = int(np.flatnonzero(m)[np.argmax((n[m] @ axes[k]) * np.sqrt(ar[m]))])
        # une graine de plus par morceau, sur sa face la plus mal orientée
        dev = np.einsum("ij,ij->i", n, np.array(axes)[lab])
        mauvais = (dev < co) & (ar > 0)
        trop = np.bincount(morceau[mauvais], ar[mauvais], nb) >= 0.004 * aire_m
        plus = []
        for c in np.flatnonzero(trop & (np.bincount(morceau[germes], minlength=nb) <= kmax) & (aire_m > 0)):
            q = np.flatnonzero(mauvais & (morceau == c))
            if len(q):
                plus.append(int(q[np.argmax((co - dev[q]) * np.sqrt(ar[q]))]))
        if not plus:
            break
        germes += plus
        axes += [n[g] for g in plus]
    # les miettes rejoignent leur voisine la mieux orientée
    for _ in range(3):
        aire = np.bincount(lab, ar, len(germes))
        for k in np.argsort(aire):
            m = lab == k
            if not m.any() or (aire[k] > 0.012 * ar.sum() and m.sum() > 5):
                continue
            x = pr[(lab[pr[:, 0]] == k) != (lab[pr[:, 1]] == k)]
            o = np.unique(np.where(lab[x[:, 0]] == k, lab[x[:, 1]], lab[x[:, 0]]))
            if not len(o):
                continue
            moy = (n[m] * ar[m, None]).sum(0)
            pire = [(n[m] @ axes[h]).min() for h in o]
            h = o[int(np.argmax([moy @ axes[h] / (np.linalg.norm(moy) + 1e-15) + (0.5 if p > 0.08 else -0.5) for h, p in zip(o, pire)]))]
            if (n[m] @ axes[h]).min() > 0.0:
                lab[m] = h
                aire = np.bincount(lab, ar, len(germes))
    return lab, np.array(axes), n


def signe(q):
    """Deux fois l'aire de chaque triangle à plat, négative s'il est retourné."""
    return (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])


def replis(u, L, grille=2048):
    """
    Autour d'une fente (les lèvres), un îlot mis à plat retombe un peu sur lui-même : deux morceaux de surface liraient les mêmes
    pixels. Renvoie les triangles à écarter pour que chaque pixel n'ait plus qu'un maître ; les plus grands restent.
    """
    s = np.abs(signe(u))
    p = u / (math.sqrt(s.sum() / 2 / 0.48) / grille)
    s = signe(p)
    mal = np.zeros(len(u), bool)
    for l in np.unique(L):
        m = np.flatnonzero(L == l)
        o = np.floor(p[m].min((0, 1)))
        large, haut = (np.ceil(p[m].max((0, 1))) - o).astype(int) + 1
        pris = np.zeros((haut, large), bool)
        for i in m[np.argsort(-np.abs(s[m]))]:
            if abs(s[i]) < 1e-9:
                continue
            a, b, c = p[i] - o
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            w1 = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / s[i]
            w2 = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / s[i]
            q = (w1 > 1e-3) & (w2 > 1e-3) & (w1 + w2 < 0.999)
            y, x = Y[q], X[q]
            if pris[y, x].any():
                mal[i] = True
            else:
                pris[y, x] = True
    return mal


def deplier(lots, marge):
    """lots : [(v, t, densité, uv fournis ou None)]. Renvoie les uv par coin (n, 3, 2), origine en haut à gauche, dans un carré unité."""
    V, T, L, AX, k, kl = [], [], [], [], 0, 0
    for v, t, _, fourni in lots:
        lab, ax, _ = cartes(v, t) if fourni is None else (np.zeros(len(t), int), np.array([[0, -1.0, 0]]), None)
        V.append(v)
        T.append(t + k)
        L.append(lab + kl)
        AX.append(ax)
        k += len(v)
        kl += len(ax)
    V, T, L, AX = map(np.concatenate, (V, T, L, AX))
    piece = np.repeat(np.arange(len(lots)), [len(x[1]) for x in lots])

    def aplatir(T, L, AX):
        x = np.cross(AX, np.where(np.abs(AX[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]]))
        x /= np.linalg.norm(x, axis=1, keepdims=True)
        y = np.cross(AX, x)
        return np.stack([np.einsum("ijk,ik->ij", V[T], x[L]), np.einsum("ijk,ik->ij", V[T], y[L])], -1)

    # projection à plat de chaque îlot : valable partout, elle sert de départ et de secours
    plat = aplatir(T, L, AX)
    libre = np.array([x[3] is not None for x in lots])
    for i in np.flatnonzero(libre):
        plat[piece == i] = lots[i][3]
    o = maille("_uv", V, T)
    me = o.data
    assert len(me.polygons) == len(T)
    li = np.empty(len(T) * 3, np.int32)
    me.loops.foreach_get("vertex_index", li)
    assert np.array_equal(li.reshape(-1, 3), T), "ordre des coins"
    me.uv_layers.new(name="UV").data.foreach_set("uv", (plat + L[:, None, None] * [[[1.5, 0]]]).astype(np.float32).ravel())
    ev = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", ev)
    cle = {tuple(e): i for i, e in enumerate(np.sort(ev.reshape(-1, 2), 1).tolist())}
    pr, ar = voisins(T)
    cout = np.zeros(len(me.edges), bool)
    for (a, b), e in zip(pr, ar.tolist()):
        if L[a] != L[b]:
            cout[cle[tuple(e)]] = True
    me.attributes.new("seam", "BOOLEAN", "EDGE") if "seam" not in me.attributes else None
    for e, c in zip(me.edges, cout):
        e.use_seam = bool(c)
    vl = bpy.context.view_layer
    vl.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", fill_holes=True, correct_aspect=False, margin_method="SCALED", margin=0.0, no_flip=True, iterations=30, use_weights=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    u = np.empty(len(T) * 6, np.float32)
    me.uv_layers.active.data.foreach_get("uv", u)
    u = u.reshape(-1, 3, 2).astype(float)

    s, a3 = signe(u), aires(V, T)

    def ranger(l):
        """Même échelle partout, multipliée par la densité voulue ; un îlot par case."""
        m = L == l
        k = math.sqrt(a3[m].sum() / (np.abs(signe(u[m])).sum() + 1e-15)) * lots[piece[m][0]][2]
        u[m] = (u[m] - u[m].reshape(-1, 2).mean(0)) * k + [l % 24 * 3.0, l // 24 * 3.0]

    for l in np.unique(L):
        m = L == l
        etir = np.abs(s[m]) / (a3[m] + 1e-15)
        etir = etir / (np.median(etir) + 1e-15)
        if libre[piece[m][0]] or (s[m] <= 0).any() or (etir > 12).mean() > 0.02 or not np.isfinite(etir).all():
            u[m] = plat[m]
        ranger(l)
    for _ in range(3):
        # un triangle pincé jusqu'à ne plus couvrir de pixel lirait le relief de son voisin : il est redéplié comme un repli
        pince = np.abs(signe(u)) < 0.15 * a3 * np.array([x[2] for x in lots])[piece] ** 2
        mal = (replis(u, L) | pince) & ~libre[piece]
        if not mal.any():
            break
        lab, ax, _ = cartes(V, T[mal], 40)
        u[mal] = aplatir(T[mal], lab, ax)
        neufs = lab + L.max() + 1
        L[mal] = neufs
        for l in np.unique(neufs):
            ranger(l)
    me.uv_layers.active.data.foreach_set("uv", u.astype(np.float32).ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, rotate_method="ANY", scale=True, margin_method="FRACTION", margin=marge, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    u = np.empty(len(T) * 6, np.float32)
    me.uv_layers.active.data.foreach_get("uv", u)
    u = u.reshape(-1, 3, 2).astype(float)
    u[..., 1] = 1 - u[..., 1]
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    return u, len(np.unique(L))


def azimutale(o, v):
    """Carte d'un œil centrée sur la pupille : l'iris reste d'un seul tenant, le blanc se resserre vers l'arrière."""
    d = (v - o["c"]) @ o["R"]
    th = np.arccos(np.clip(-d[:, 1] / np.linalg.norm(d, axis=1), -1, 1))
    r = np.interp(th, [0, 0.55, 0.75, 3.2], [0, 0.72, 0.86, 2.0]) * o["r"]                     # l'iris prend un tiers de pixels en plus
    h = np.hypot(d[:, 0], d[:, 2]) + 1e-12
    return np.stack([d[:, 0] / h * r, d[:, 2] / h * r], 1)


def tracer(uv, N):
    """Triangle et coordonnées barycentriques de chaque pixel couvert."""
    qui = np.full((N, N), -1, np.int32)
    ba = np.zeros((N, N, 3), np.float32)
    p = uv * N - 0.5
    lo = np.floor(p.min(1) - 0.5).astype(int).clip(0, N - 1)
    hi = np.ceil(p.max(1) + 0.5).astype(int).clip(0, N - 1)
    a, b, c = p[:, 0], p[:, 1], p[:, 2]
    det = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    for i in np.argsort(-np.abs(det)):
        if abs(det[i]) < 1e-9:
            continue
        x, y = np.arange(lo[i, 0], hi[i, 0] + 1), np.arange(lo[i, 1], hi[i, 1] + 1)
        X, Y = np.meshgrid(x, y)
        w1 = ((X - a[i, 0]) * (c[i, 1] - a[i, 1]) - (Y - a[i, 1]) * (c[i, 0] - a[i, 0])) / det[i]
        w2 = ((b[i, 0] - a[i, 0]) * (Y - a[i, 1]) - (b[i, 1] - a[i, 1]) * (X - a[i, 0])) / det[i]
        w0 = 1 - w1 - w2
        m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if m.any():
            Yi, Xi = Y[m], X[m]
            qui[Yi, Xi] = i
            ba[Yi, Xi] = np.stack([w0[m], w1[m], w2[m]], 1)
    # une écharde plus fine qu'un pixel n'en touche aucun centre : elle prend les pixels libres sur son chemin
    for i in np.setdiff1d(np.arange(len(uv)), qui):
        k = np.linspace(0, 1, int(np.ceil(np.ptp(p[i], 0).max())) + 2)[:, None]
        e = np.eye(3)
        W = np.concatenate([np.full((1, 3), 1 / 3)] + [e[x] * (1 - k) + e[(x + 1) % 3] * k for x in range(3)])
        x, y = np.rint(W @ p[i]).astype(int).clip(0, N - 1).T
        m = qui[y, x] < 0
        qui[y[m], x[m]] = i
        ba[y[m], x[m]] = W[m]
    return qui, ba


def normales_coins(v, t, dense, angle):
    """Normales par coin : lissées sur la sculpture, ou à facettes au-delà de `angle`."""
    if angle >= 180:
        kd, dn = dense
        d, k = kd.query(v, k=24)
        n0 = f.normales(v, t)
        w = np.clip(np.einsum("ijk,ik->ij", dn[k], n0), 0, 1) ** 2 + 1e-6
        n = (dn[k] * w[..., None]).sum(1) + n0 * 1e-3
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        return n[t]
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    ar = np.linalg.norm(fn, axis=1, keepdims=True)
    un = fn / (ar + 1e-12)
    par = [[] for _ in range(len(v))]
    for i, tr in enumerate(t):
        for s in tr:
            par[s].append(i)
    co = math.cos(math.radians(angle))
    r = np.empty((len(t), 3, 3))
    for i, tr in enumerate(t):
        for j, s in enumerate(tr):
            q = [k for k in par[s] if un[k] @ un[i] > co]
            m = (un[q] * ar[q]).sum(0)
            r[i, j] = m / (np.linalg.norm(m) + 1e-12)
    return r


def devant(v, t, n, bord=0.1):
    """
    Normales par coin, ramenées du bon côté de leur face. Dans un pli très fin ou au bord d'une feuille, la normale lissée peut regarder
    derrière la face, qui sort alors noire ; seuls ces coins-là tournent, d'autant plus qu'ils étaient à l'envers.
    """
    g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    a = np.linalg.norm(g, axis=1)[:, None, None]
    g = g[:, None] / (a + 1e-15)
    k = (n * g).sum(2, keepdims=True)
    c = bord + (bord - k) * 0.6
    cote = n - g * k
    cote /= np.linalg.norm(cote, axis=2, keepdims=True) + 1e-12
    r = np.where((k < bord) & (a > 1e-12), g * c + cote * np.sqrt(np.maximum(1 - c * c, 0)), n)
    return r / np.linalg.norm(r, axis=2, keepdims=True)


def calculateur():
    """Processeur, ou carte graphique si PERSO_GPU=1."""
    if os.environ.get("PERSO_GPU") != "1":
        return "CPU"
    bpy.ops.preferences.addon_enable(module="cycles")
    p = bpy.context.preferences.addons["cycles"].preferences
    for genre in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            p.compute_device_type = genre
        except TypeError:                                         # absent de cette version de Blender
            continue
        p.get_devices()
        for d in p.devices:
            d.use = d.type == genre
        if any(d.use for d in p.devices):
            return "GPU"
    raise RuntimeError("PERSO_GPU=1 : Cycles ne trouve aucune carte graphique utilisable")


def occlusion(lots, autres=(), ech=72, portee=0.30):
    """
    Occlusion ambiante de chaque sommet des sculptures `lots` ((sommets, triangles), ...), avec le reste du personnage autour. Prise sur
    les volumes d'origine : le maillage allégé se recoupe par endroits et y laisserait des taches.
    """
    sc = bpy.data.scenes.new("Occlusion")
    if bpy.context.window:
        prec, bpy.context.window.scene = bpy.context.window.scene, sc
    sc.render.engine = "CYCLES"
    sc.cycles.device = calculateur()
    sc.cycles.samples = ech
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.light_settings.distance = portee
    d = np.cumsum([0] + [len(v) for v, _ in lots])
    obs = [maille("_ao", np.concatenate([v for v, _ in lots]), np.concatenate([t + k for (_, t), k in zip(lots, d)]))]
    obs += [maille(f"_oc{i}", v, t) for i, (v, t) in enumerate(autres)]
    for o in obs:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        sc.collection.objects.link(o)
    o, me = obs[0], obs[0].data
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    m = bpy.data.materials.new("ao")
    me.materials.clear()
    me.materials.append(m)
    c = me.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = c
    sc.render.bake.target = "VERTEX_COLORS"
    vl = sc.view_layers[0]
    with bpy.context.temp_override(scene=sc, view_layer=vl, active_object=o, object=o, selected_objects=[o], selected_editable_objects=[o]):
        vl.objects.active = o
        o.select_set(True)
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    a = np.empty(len(me.vertices) * 4, np.float32)
    me.color_attributes["ao"].data.foreach_get("color", a)
    a = a.reshape(-1, 4)[:, 0].astype(float)
    for x in obs:
        q = x.data
        bpy.data.objects.remove(x)
        bpy.data.meshes.remove(q)
    bpy.data.materials.remove(m)
    if bpy.context.window:
        bpy.context.window.scene = prec
    bpy.data.scenes.remove(sc)
    bpy.data.worlds.remove(w)
    return [lisser(a[i:j], t) for i, j, (_, t) in zip(d, d[1:], lots)]


def lisser(a, t, tours=3):
    """Moyenne avec les sommets voisins : ôte le grain du calcul et adoucit les plis trop fins pour la texture."""
    i, j = np.concatenate([t[:, 0], t[:, 1], t[:, 2]]), np.concatenate([t[:, 1], t[:, 2], t[:, 0]])
    M = coo_matrix((np.ones(len(i) * 2), (np.concatenate([i, j]), np.concatenate([j, i]))), shape=(len(a), len(a))).tocsr()
    n = np.maximum(np.asarray(M.sum(1)).ravel(), 1)
    for _ in range(tours):
        a = 0.5 * a + 0.5 * (M @ a) / n
    return a


def combler(img, ok, tours=24):
    """Étale les bords des îlots dans le vide : ni filtrage ni compression n'y ramènent du noir."""
    d, (iy, ix) = ndi.distance_transform_edt(~ok, return_indices=True)
    r = img[iy, ix]
    loin = d > tours
    if loin.any():
        r[loin] = img[ok].mean(0)
    return r


def reduire(img, ok, k):
    """Image `k` fois plus petite : moyenne des seuls pixels couverts."""
    N = len(ok) // k
    n = ok.reshape(N, k, N, k).sum((1, 3))
    s = (img * ok[..., None]).reshape(N, k, N, k, 3).sum((1, 3))
    return s / np.maximum(n, 1)[..., None], n > 0


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def fabriquer(pieces, j, taille=1024, taille_nr=None, facteur=1.0, autres=(), sss=SSS, marge=0.0035, poses=(), ombres=()):
    """
    Lot complet : {v, t, n, uv, os, poids, fait, couleur, nr}. Les coordonnées restent dans le repère de Blender ; `fait` porte par
    sommet (part de peau du personnage, métal ou numéro de trame, rugosité, reflet de l'œil). `poses` : angles des poses où une surface pourrait se découvrir ; `ombres` :
    (angles, part) de celles où mesurer l'occlusion, en plus de la pose de modelage. `autres` : (sommets, triangles, os) de ce qui
    entoure le lot.
    """
    lots, denses, moyens = [], [], []
    for p in pieces:
        denses.append((cKDTree(p.v), f.normales(p.v, p.t)))
        moyens.append(nettoyer(*(p.bas or pre_alleger(p.v, p.t, max(16000, int(p.budget * 7))))))
    # surfaces enfouies : seules les pièces solidaires (même groupe d'os) se cachent mutuellement
    groupes = {}
    for i, p in enumerate(pieces):
        if p.cache:
            groupes.setdefault(p.cache, []).append(i)
    poser = {}
    for c, q in groupes.items():
        poser[c] = [[moyens[i] for i in q]] + [[(pose_de(moyens[i][0], pieces[i].os, j, M), moyens[i][1]) for i in q] for M in (matrices(j, a) for a in poses)]
    coiffes = [i for i, p in enumerate(pieces) if p.nom in ("cheveux", "barbe")]
    for i, p in enumerate(pieces):
        v, t = moyens[i]
        if p.bas is None:
            if p.cache:
                v, t = cacher(groupes[p.cache].index(i), poser[p.cache], autour=0.010 if p.nom == "peau" else 0.05 if p.nom.startswith(("manche", "plastron")) else 0.004)
            fin = next((x for n, x in FIN.items() if p.nom.startswith(n)), 1.0)
            v, t = alleger(v, t, max(12, int(p.budget * facteur * fin)), p.garder(v) if p.garder else None)
            v, t = affiner(v, t, (p.v, p.t), p.os, j, [matrices(j, a) for a, part in ombres if part == 1] if callable(p.os) else [])
            if not p.oeil:
                v, t = deplisser(v, t, (p.v, p.t), denses[i], marge=0.003 if p.finition == "cheveux" else 0.0015)
            if p.nom == "peau" and coiffes:
                d = np.cumsum([0] + [len(moyens[k][0]) for k in coiffes])
                v = rentrer(v, t, (np.concatenate([moyens[k][0] for k in coiffes]), np.concatenate([moyens[k][1] + e for k, e in zip(coiffes, d)])))
        elif p.cache:
            v, t = cacher(groupes[p.cache].index(i), poser[p.cache], garde=1, autour=0.020 if p.nom == "semelles" else 0.006, coins=True)
        lots.append((v, t, math.sqrt(p.dense), azimutale(p.oeil, v)[t] if p.oeil else None))
    uv, nb = deplier(lots, marge)
    V = np.concatenate([x[0] for x in lots])
    dec = np.cumsum([0] + [len(x[0]) for x in lots])
    T = np.concatenate([x[1] + d for x, d in zip(lots, dec)])
    piece = np.repeat(np.arange(len(lots)), [len(x[1]) for x in lots])
    Nc = devant(V, T, np.concatenate([normales_coins(x[0], x[1], d, p.angle) for x, d, p in zip(lots, denses, pieces)]))

    # tout se calcule sur une grille deux fois plus fine, puis se réduit : les bords peints restent nets sans marches d'escalier
    N = taille * 2
    qui, ba = tracer(uv, N)
    ok = qui >= 0
    q, b = qui[ok], ba[ok].astype(float)
    P = np.einsum("ij,ijk->ik", b, V[T[q]])
    Nl = np.einsum("ij,ijk->ik", b, Nc[q])
    Nl /= np.linalg.norm(Nl, axis=1, keepdims=True) + 1e-12
    Nf = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    Nf /= np.linalg.norm(Nf, axis=1, keepdims=True) + 1e-15
    # l'ombre propre est prise dans plusieurs poses et la plus claire l'emporte : une aisselle cachée au modelage ne sort pas noire. Les
    # gestes n'y comptent que pour leur part : le dessous d'un bras levé s'éclaircit sans perdre toute son ombre au repos. Une monture de
    # lunettes n'en fait pas : trop fine, elle laisserait une tache sur le nez
    porte = [i for i, p in enumerate(pieces) if p.nom != "lunettes"]
    ombre = {i: np.ones(len(p.v)) for i, p in enumerate(pieces)}
    ombre.update(zip(porte, occlusion([(pieces[i].v, pieces[i].t) for i in porte], [x[:2] for x in autres])))
    for a, part in ombres:
        M = matrices(j, a)
        o = occlusion([(pose_de(pieces[i].v, pieces[i].os, j, M), pieces[i].t) for i in porte], [(pose_de(v, os_, j, M), t) for v, t, os_ in autres])
        ombre.update((i, np.maximum(ombre[i], x * part)) for i, x in zip(porte, o))
    for i, p in enumerate(pieces):                                                       # une paupière se mesure ouverte, à moitié rentrée : fermée, elle sortirait rouge sombre
        if p.nom.startswith("paupiere"):
            ombre[i] = np.maximum(ombre[i], 0.74)
    ao = np.zeros(len(q))
    coul, nd, rug = np.zeros((len(q), 3)), np.zeros((len(q), 3)), np.zeros(len(q))
    for i, (p, (kd, dn)) in enumerate(zip(pieces, denses)):
        m = piece[q] == i
        if not m.any():
            continue
        d, k = kd.query(P[m], k=12, workers=-1)
        pas = max(1e-4, float(np.median(d[:, 1])) * 0.9)
        # la face compte autant que la normale lissée : au bord d'une lèvre, celle-ci regarde à moitié dans la bouche et y prendrait sa couleur
        w = np.exp(-(d - d[:, :1]) ** 2 / (2 * pas * pas)) * (np.clip(np.einsum("ijk,ik->ij", dn[k], Nl[m]), 0, 1) ** 2 * np.clip(np.einsum("ijk,ik->ij", dn[k], Nf[q[m]]) + 0.1, 0, 1) ** 2 + 1e-5)
        w /= w.sum(1, keepdims=True)
        ao[m] = (ombre[i][k] * w).sum(1)
        n = (dn[k] * w[..., None]).sum(1)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        if p.angle < 180:
            n = Nl[m]
        # la peinture se lit au point de la surface sculptée le plus proche du pixel
        s = (p.v[k] * w[..., None]).sum(1)
        x = P[m] + n * np.einsum("ij,ij->i", s - P[m], n)[:, None]
        base = np.tile(p.base, (len(x), 1)) if getattr(p, "base", None) is not None else p.couleur[k[:, 0]]
        if p.oeil:
            from regard import teinte_oeil
            o = P[m] - p.oeil["c"]
            coul[m] = teinte_oeil(p.oeil, o / np.linalg.norm(o, axis=1, keepdims=True))
        elif p.peindre:
            coul[m] = p.peindre(x, n, base)
        else:
            coul[m] = base
        nd[m] = n
        rug[m] = rugosite(p, x, n, ao[m])
        # la matière prend le dessus sur l'aplat : fibres, usure, fil
        nom = etoffe.trame(p)
        if etoffe.poil(p) and p.finition == "cheveux":
            t = etoffe.sens(p.v, dn, kd)[k]
            t = t * np.sign(np.einsum("ijk,ik->ij", t, t[:, 0]))[..., None]
            t = (t * w[..., None]).sum(1)
            t -= n * np.einsum("ij,ij->i", t, n)[:, None]
            t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
            coul[m], nd[m] = etoffe.cheveux(x, n, t, coul[m], court=p.nom.startswith("sourcil"))
        elif p.finition == "peau":
            coul[m] = etoffe.peau(x, coul[m])
        elif nom or etoffe.poil(p):
            arete = (etoffe.courbure(p.v, dn, kd)[k] * w).sum(1)
            c = etoffe.etoffe(nom or "laine", x, n, coul[m], arete, j, p.nom in ("pantalon", "salopette") and nom == "jean")
            coul[m] = etoffe.piquer(nom, p, x, n, c, p.piqures)
    # occlusion, teintée selon la matière
    ao = np.maximum(ao, np.array([FOND.get(p.finition, 0.10) for p in pieces])[piece[q]])
    ex = np.array([CREUX.get(p.finition, (0.9, 0.9, 0.9)) for p in pieces])[piece[q]]
    force = np.array([0.55 if p.finition == "oeil" else 1.0 for p in pieces])[piece[q]]
    clair = coul * ao[:, None] ** (ex * force[:, None] * 0.70)                            # la foule, vue de loin, garde des creux plus légers
    coul = coul * ao[:, None] ** (ex * force[:, None])
    C = np.zeros((N, N, 3))
    C[ok] = np.clip(coul, 0, 1)
    C, okc = reduire(C, ok, 2)
    C = combler(C, okc)
    # relief dans le repère que le shader reconstruit à partir des uv
    A, B_, Cc = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    e1, e2 = (B_ - A)[q], (Cc - A)[q]
    d1, d2 = (uv[:, 1] - uv[:, 0])[q], (uv[:, 2] - uv[:, 0])[q]
    c1, c2 = np.cross(e2, Nl), np.cross(Nl, e1)
    Tt = c1 * d1[:, :1] + c2 * d2[:, :1]
    Bt = c1 * d1[:, 1:] + c2 * d2[:, 1:]
    s = 1 / np.sqrt(np.maximum(np.maximum((Tt * Tt).sum(1), (Bt * Bt).sum(1)), 1e-30))
    M = np.stack([Tt * s[:, None], Bt * s[:, None], Nl], 2)
    det = np.abs(np.linalg.det(M))
    mn = np.zeros((len(q), 3))
    bon = det > 0.05
    mn[bon] = np.linalg.solve(M[bon], nd[bon][..., None])[..., 0]
    mn[~bon] = (0, 0, 1)
    mn /= np.linalg.norm(mn, axis=1, keepdims=True) + 1e-12
    mn[:, 2] = np.maximum(mn[:, 2], 0.25)
    mn /= np.linalg.norm(mn, axis=1, keepdims=True)

    def carte():
        R = np.zeros((N, N, 3))
        R[ok] = np.stack([mn[:, 0] * 0.5 + 0.5, mn[:, 1] * 0.5 + 0.5, rug], 1)
        return combler(*reduire(R, ok, N // (taille_nr or taille)))

    # la carte réduite est relue comme le fera le site : un triangle où elle s'éloigne plus de la sculpture que la surface lisse perd son relief
    R = carte()
    y, x = np.nonzero(ok)
    ici = (np.stack([y, x]) + 0.5) * len(R) / N - 0.5
    for _ in range(2):
        m = np.stack([ndi.map_coordinates(R[..., c], ici, order=1, mode="nearest") for c in (0, 1)], 1) * 2 - 1
        lu = np.einsum("ijk,ik->ij", M, np.column_stack([m, np.sqrt(np.maximum(0, 1 - (m * m).sum(1)))]))
        lu /= np.linalg.norm(lu, axis=1, keepdims=True) + 1e-12
        avec, sans = (np.bincount(q, 1 - np.clip((k * nd).sum(1), -1, 1), len(T)) for k in (lu, Nl))
        garde = np.clip(2.5 * (1 - np.sqrt(avec / (sans + 1e-9))), 0, 1)[q]
        mn = mn * garde[:, None] + np.array([0, 0, 1.0]) * (1 - garde[:, None])
        mn /= np.linalg.norm(mn, axis=1, keepdims=True)
        R = carte()
    # sommets uniques (position, normale, uv, pièce)
    oss, wts, fait = [], [], []
    for (v, t, _, _), p in zip(lots, pieces):
        class Q:
            pass
        Q.v, Q.os = v, p.os
        noms, W = poids(Q, j)
        W4 = np.zeros((len(v), 4))
        O4 = np.zeros((len(v), 4), int)
        ordre = np.argsort(-W, 1)[:, :4]
        for c in range(min(4, W.shape[1])):
            W4[:, c] = W[np.arange(len(v)), ordre[:, c]]
            O4[:, c] = np.array([OS.index(n) for n in noms])[ordre[:, c]]
        O4[W4 < 1e-3] = 0
        W4[W4 < 1e-3] = 0
        oss.append(O4)
        wts.append(W4 / W4.sum(1, keepdims=True))
        F_ = np.tile([1.0 if p.chair else 0.0, 1.0 if p.finition == "metal" else etoffe.numero(p) * 8 / 255, 0.0, p.oeil["reflet"] if p.oeil else 0.0], (len(v), 1))
        F_[:, 2] = rugosite(p, v, f.normales(v, t))
        fait.append(F_)
    return dict(V=V, T=T, Nc=Nc, uv=uv, os=np.concatenate(oss), poids=np.concatenate(wts), fait=np.concatenate(fait), piece=piece, couleur=srgb(C), nr=R, ok=okc,
                noms=[p.nom for p in pieces], ilots=nb, texels=(P, Nl, srgb(np.clip(clair, 0, 1)), piece[q], rug), lots=lots, denses=denses)


def sommets(l):
    """Coins → sommets uniques, prêts à écrire."""
    T = l["T"]
    i = T.ravel()
    q = np.concatenate([i[:, None], np.round(l["Nc"].reshape(-1, 3) * 127), np.round(l["uv"].reshape(-1, 2) * 65535)], 1).astype(np.int64)
    _, pre, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    return dict(v=l["V"][i[pre]], n=l["Nc"].reshape(-1, 3)[pre], uv=l["uv"].reshape(-1, 2)[pre], os=l["os"][i[pre]], poids=l["poids"][i[pre]], fait=l["fait"][i[pre]], t=inv.reshape(-1, 3), src=i[pre])


def lointain(l, pieces, cible, j, sauf=(), fixes=None):
    """
    Version pour la foule : chaque pièce réduite encore, ses couleurs cuites ramenées aux sommets. `cible` triangles en tout, partagés
    selon la surface des pièces, avec une prime aux petites pour qu'elles gardent une forme ; `fixes` : part imposée à certaines pièces.
    """
    fixes = fixes or {}
    from regard import globe, teinte_oeil
    P, Nl, C, qp, rug = l["texels"]
    V, N, K, R, O, W, F_, T, dec = [], [], [], [], [], [], [], [], 0
    moins_que = dict(chaussures=300, lunettes=280)                                        # en dessous, une basket s'effondre, une monture se coupe
    vues = [i for i, p in enumerate(pieces) if not (p.nom in sauf or p.nom.startswith(tuple(sauf) or ("\0",)))]
    part = {i: aires(*l["lots"][i][:2]).sum() ** 0.60 for i in vues if not pieces[i].oeil and pieces[i].nom not in fixes and pieces[i].loin is None}
    tot = sum(part.values())
    cible -= sum(fixes.get(pieces[i].nom, 0) for i in vues)
    for i in vues:
        p = pieces[i]
        m = qp == i
        if p.oeil:
            o = p.oeil
            ri, q = o["ri"], o["pupille"]
            # les anneaux suivent la peinture, donnée en part de la largeur de l'iris et non de son angle : la pupille reste nette
            a = lambda u: float(np.degrees(np.arcsin(u * np.sin(np.radians(ri)))))
            v, t = globe([a(q - 0.06), a(q + 0.05), a((q + 1.05) / 2), a(0.955), a(1.04), 66, 100], 10, o["r"], o["R"])
            c = srgb(teinte_oeil(o, v / o["r"]) * 0.92)
            n = v / o["r"]
            v = v + o["c"]
        else:
            v, t = l["lots"][i][0], l["lots"][i][1]
            if p.loin is not None:
                v, t = p.loin
            else:
                v, t = alleger(v, t, int(np.clip(fixes.get(p.nom) or max(moins_que.get(p.nom, 0), cible * part[i] / tot), 20, len(t) * 0.8)))
            kd, dn = l["denses"][i]
            n = np.empty((len(v), 3))
            n[t.ravel()] = normales_coins(v, t, (kd, dn), 180).reshape(-1, 3)
            e = np.sqrt(max(aires(v, t).mean(), 1e-9))
            pas = max(1, m.sum() // 40000)
            a, b, c0 = P[m][::pas], Nl[m][::pas], C[m][::pas]
            d, k = cKDTree(a).query(v, k=min(48, len(a)), workers=-1)
            w = np.exp(-(d / (0.55 * e)) ** 2) * (np.clip(np.einsum("ijk,ik->ij", b[k], n), 0, 1) + 1e-3) + 1e-9
            c = ((c0[k] ** 2.2 * w[..., None]).sum(1) / w.sum(1)[:, None]) ** (1 / 2.2)
            n = (b[k] * w[..., None]).sum(1)                                              # les côtes d'un tricot ne tiennent pas dans si peu de sommets
            n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12

        class Q:
            pass
        Q.v, Q.os = v, p.os
        noms, ww = poids(Q, j)
        ordre = np.argsort(-ww, 1)[:, :4]
        o4, w4 = np.zeros((len(v), 4), int), np.zeros((len(v), 4))
        for q in range(min(4, ww.shape[1])):
            w4[:, q] = ww[np.arange(len(v)), ordre[:, q]]
            o4[:, q] = np.array([OS.index(x) for x in noms])[ordre[:, q]]
        w4[w4 < 0.02] = 0
        o4[w4 == 0] = 0
        V.append(v)
        N.append(n)
        K.append(c)
        R.append(rugosite(p, v, n))
        O.append(o4)
        W.append(w4 / w4.sum(1, keepdims=True))
        F_.append(np.tile([1.0 if p.chair else 0.0, 1.0 if p.finition == "metal" else 0.0], (len(v), 1)))
        T.append(t + dec)
        dec += len(v)
    V, N, K, R, O, W, F_, T = map(np.concatenate, (V, N, K, R, O, W, F_, T))
    return dict(v=V, n=N, couleur=K, rug=R, os=O, poids=W, fait=F_, t=T)
