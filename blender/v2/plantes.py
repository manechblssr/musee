"""
Feuillages de la version 2.

Les pots, la terre, les galets et les troncs d'origine restent en place. Les feuilles sont refaites une à une :
découpées, pliées sur leur nervure, courbées par leur poids. Chaque feuille a deux peaux, l'une pour le dessus,
l'autre pour le revers, car le site ne dessine que les faces tournées vers le visiteur.

- monstera   cœur fendu en doigts, nervures claires, long pétiole ;
- fougère    crosses arquées portant leurs folioles par paires ;
- pothos     lianes qui passent le bord du pot, feuilles en cœur alternées ;
- olivier    rameaux grêles, petites feuilles étroites à revers argenté.

Mesures en mètres, repère Blender.
"""
import math
import random

import bmesh
import bpy
from mathutils import Vector

import common
from commun import SALLES

common.BASE_COLORS.update({
    "M_MonsteraJeune": ("#46743F", 0.40, 0.0),
    "M_Nervure": ("#86A468", 0.50, 0.0),
    "M_Olivier": ("#62794F", 0.50, 0.0),
    "M_OlivierRevers": ("#A2AF92", 0.70, 0.0),
})

FEUILLES = {"M_MonsteraLeaf", "M_Leaf", "M_Leaf2", "M_TrailingLeaf"}
OR = math.pi * (3 - math.sqrt(5))      # angle d'or : deux feuilles ne se superposent jamais
Z = Vector((0, 0, 1))


class Nappe:
    """Surface mince : des points partagés, des faces, puis deux peaux aux normales lissées."""

    def __init__(self):
        self.p, self.f = [], []

    def pt(self, v):
        self.p.append(Vector(v))
        return len(self.p) - 1

    def face(self, *i):
        i = [k for n, k in enumerate(i) if k != i[n - 1]]
        if len(i) > 2:
            self.f.append(i)

    def poser(self, m, dessus, revers=None, ep=0.0008):
        n = [Vector() for _ in self.p]
        for f in self.f:
            q = [self.p[i] for i in f]
            a = (q[1] - q[0]).cross(q[2] - q[0])
            if len(q) == 4:
                a += (q[2] - q[0]).cross(q[3] - q[0])
            for i in f:
                n[i] += a
        n = [v.normalized() if v.length > 1e-12 else Z for v in n]
        for sens, mat in ((1, dessus), (-1, revers or dessus)):
            vs = [m.bm.verts.new(p + q * ep * sens) for p, q in zip(self.p, n)]
            faces = [m.bm.faces.new([vs[i] for i in (f if sens > 0 else f[::-1])]) for f in self.f]
            m._tag_faces(faces, mat, smooth=True)


class Limbe:
    """Repère d'une feuille : la nervure part de `base`, dans l'azimut `az`, avec la pente `pente` ; elle retombe de `chute` radians."""

    def __init__(self, base, az, pente, chute, L, roulis=0.0):
        self.o, self.L, self.a0, self.k = Vector(base), L, pente, chute
        self.h = Vector((math.cos(az), math.sin(az), 0))
        self.s = Vector((-math.sin(az), math.cos(az), 0))
        self.r = roulis

    def __call__(self, s, t, h=0.0):
        """(s, t, h) en proportion de la longueur : travers, le long de la nervure, au-dessus du plan."""
        a0, k = self.a0, self.k or 1e-6
        a = a0 - k * t
        c = self.h * ((math.sin(a0) - math.sin(a)) / k) + Z * ((math.cos(a) - math.cos(a0)) / k)
        n = Z * math.cos(a) - self.h * math.sin(a)
        cr, sr = math.cos(self.r), math.sin(self.r)
        return self.o + (c + self.s * (s * cr - h * sr) + n * (h * cr + s * sr)) * self.L


def _courbe(points, u):
    """Catmull-Rom sur une liste (u, x, y)."""
    for i in range(len(points) - 1):
        if u <= points[i + 1][0] or i == len(points) - 2:
            break
    p = [points[max(0, min(len(points) - 1, i + d))] for d in (-1, 0, 1, 2)]
    t = min(1, max(0, (u - p[1][0]) / (p[2][0] - p[1][0])))
    return tuple(0.5 * (2 * p[1][j] + (p[2][j] - p[0][j]) * t + (2 * p[0][j] - 5 * p[1][j] + 4 * p[2][j] - p[3][j]) * t * t
                        + (3 * p[1][j] - p[0][j] - 3 * p[2][j] + p[3][j]) * t ** 3) for j in (1, 2))


# --- Monstera ------------------------------------------------------------------------------------

BORD = [(0.0, 0.03, -0.02), (0.08, 0.17, -0.14), (0.18, 0.33, -0.13), (0.30, 0.45, 0.0), (0.44, 0.50, 0.19),
        (0.58, 0.475, 0.39), (0.72, 0.385, 0.60), (0.86, 0.225, 0.81), (1.0, 0.0, 1.02)]
DOIGTS_BORD = [0.0, 0.21, 0.37, 0.52, 0.66, 0.80, 1.0]
DOIGTS_NERVURE = [0.0, 0.05, 0.17, 0.32, 0.48, 0.65, 1.0]


def feuille_monstera(m, limbe, mat, jeune=False):
    n = Nappe()
    rangs = (0.0, 0.30, 0.52, 0.76, 1.0)
    colonnes = (0.0, 1 / 3, 2 / 3, 1.0)
    partages = {}
    fente = 0.16 if jeune else 0.36

    def point(cote, i, v, r):
        x, y = _courbe(BORD, DOIGTS_BORD[i] + (DOIGTS_BORD[i + 1] - DOIGTS_BORD[i]) * v)
        t0 = DOIGTS_NERVURE[i] + (DOIGTS_NERVURE[i + 1] - DOIGTS_NERVURE[i]) * v
        arc = 0.05 * math.sin(math.pi * r)      # les nervures filent vers la pointe
        s, t = x * r, t0 + (y - t0) * r + arc * (1 - t0)
        h = 0.30 * s - 0.72 * s * s + 0.030 * (1 - (2 * v - 1) ** 2) * min(1, r * 1.6)
        return cote * s, t, h

    for cote in (-1, 1):
        for i in range(6):
            grille = []
            for r in rangs:
                g = max(0.0, (r - 0.42) / 0.58)
                ligne = []
                for v in colonnes:
                    bout = i == 5 and v == 1.0
                    # le doigt s'amincit vers le bord et s'arrondit ; à la pointe de la feuille, les deux moitiés restent jointes
                    serre = 0 if i == 5 and v > 0.5 else fente * g ** 0.7
                    w = 0.5 + (v - 0.5) * (1 - serre)
                    if i == 0 and v < 0.5:
                        w = v
                    rr = r * (1 - (0.0 if bout else 0.13 * (2 * v - 1) ** 2 * g))
                    if r == 0.0:
                        cle = ("n", round(DOIGTS_NERVURE[i] + (DOIGTS_NERVURE[i + 1] - DOIGTS_NERVURE[i]) * v, 4))
                    elif g == 0.0 and v in (0.0, 1.0):
                        cle = (cote, i + int(v), r)
                    elif bout:
                        cle = ("n", 1.0)
                    else:
                        cle = None
                    if cle in partages and cle:
                        ligne.append(partages[cle])
                        continue
                    k = n.pt(limbe(*point(cote, i, w, rr)))
                    if cle:
                        partages[cle] = k
                    ligne.append(k)
                grille.append(ligne)
            for a, c in zip(grille, grille[1:]):
                for j in range(3):
                    q = (a[j], c[j], c[j + 1], a[j + 1])
                    n.face(*(q if cote > 0 else q[::-1]))
    n.poser(m, mat)
    # nervures : une baguette au centre, un filet clair au milieu de chaque doigt
    m.add_tube("M_Nervure", [limbe(0, t, 0.006) for t in (-0.01, 0.2, 0.45, 0.72, 0.97)], [limbe.L * k for k in (0.011, 0.010, 0.008, 0.005, 0.002)], seg=5)
    faces = []
    for cote in (-1, 1):
        for i in range(5):
            prec = None
            for r in (0.02, 0.45, 0.86):
                l = 0.008 * (1 - 0.75 * r)
                s, t, h = point(cote, i, 0.5, r)
                a, c = m.bm.verts.new(limbe(s, t - l, h + 0.006)), m.bm.verts.new(limbe(s, t + l, h + 0.006))
                if prec:
                    q = (prec[0], a, c, prec[1])
                    faces.append(m.bm.faces.new(q if cote > 0 else q[::-1]))
                prec = (a, c)
    m._tag_faces(faces, "M_Nervure", smooth=True)


def monstera(m, centre, sol, haut, boite, graine):
    rnd = random.Random(graine)
    n = 12
    for j in range(n):
        q = j / (n - 1)                                   # 0 : vieille feuille basse et large ; 1 : jeune, au cœur, dressée
        L = (0.44 - 0.15 * q) * rnd.uniform(0.94, 1.06)
        az = graine + j * OR
        z = sol + (haut - sol) * (0.30 + 0.62 * q ** 0.85) + rnd.uniform(-0.03, 0.03)
        portee = 0.42 - 0.26 * q
        pente, chute = math.radians(4 - 24 * (1 - q)), math.radians(62 - 20 * q)
        for _ in range(16):                               # une feuille ne traverse pas le mur
            d = Vector((math.cos(az), math.sin(az), 0))
            p = Vector((centre[0], centre[1], 0)) + d * (portee + L * 0.86)
            if boite[0] < p.x < boite[2] and boite[1] < p.y < boite[3]:
                break
            az += 0.22
            portee = max(0.12, portee - 0.02)
        pied = Vector((centre[0], centre[1], sol - 0.02)) + d * 0.05 * (1 - q) + Vector((rnd.uniform(-0.03, 0.03), rnd.uniform(-0.03, 0.03), 0))
        bout = Vector((centre[0], centre[1], z)) + d * portee
        tige = [pied, pied + Z * (z - sol) * 0.38 + d * portee * 0.10, pied + Z * (z - sol) * 0.72 + d * portee * 0.36,
                bout - d * 0.05 + Z * 0.005, bout]
        m.add_tube("M_Leaf", _lisser(tige, 9), [0.011 - 0.0006 * i for i in range(9)], seg=6)
        feuille_monstera(m, Limbe(bout, az, pente, chute, L, rnd.uniform(-0.16, 0.16)), "M_MonsteraJeune" if q > 0.72 else "M_MonsteraLeaf", jeune=q > 0.85)


def _lisser(pts, n):
    pts = [Vector(p) for p in pts]
    l = [(i / (len(pts) - 1), p.x, p.y) for i, p in enumerate(pts)]
    v = [(i / (len(pts) - 1), p.z, 0) for i, p in enumerate(pts)]
    return [Vector((*_courbe(l, i / (n - 1)), _courbe(v, i / (n - 1))[0])) for i in range(n)]


# --- Pothos --------------------------------------------------------------------------------------

def feuille_simple(m, limbe, profil, mat, revers=None, pli=0.3, dessin=None):
    """`profil` : (t, demi-largeur, recul du bord) du pétiole à la pointe."""
    n = Nappe()
    lignes = []
    for t, w, rec in profil:
        c = n.pt(limbe(0, t, 0))
        lignes.append((c, c, c) if w == 0 else (n.pt(limbe(w, t - rec, pli * w)), c, n.pt(limbe(-w, t - rec, pli * w))))
    for a, b in zip(lignes, lignes[1:]):
        n.face(a[0], b[0], b[1], a[1])
        n.face(a[1], b[1], b[2], a[2])
    n.poser(m, mat, revers, ep=0.0005)


COEUR = [(0.0, 0.30, 0.10), (0.20, 0.44, 0.05), (0.48, 0.38, 0.02), (0.76, 0.19, 0.0), (1.0, 0.0, 0.0)]


def pothos(m, centre, sol, rayon, bas, graine, k=1.0):
    """Lianes : elles montent du terreau, passent le bord et pendent ; plus bas, les feuilles rapetissent."""
    rnd = random.Random(graine)
    c = Vector((centre[0], centre[1], 0))
    for i in range(13):
        az = graine + i * 2 * math.pi / 13 + rnd.uniform(-0.12, 0.12)
        d, t = Vector((math.cos(az), math.sin(az), 0)), Vector((-math.sin(az), math.cos(az), 0))
        long = (sol - bas) * rnd.uniform(0.42, 1.0)
        pts = [c + d * rayon * 0.30 + Z * (sol - 0.01), c + d * rayon * 0.70 + Z * (sol + 0.055 * k),
               c + d * (rayon + 0.012) + Z * (sol + 0.045 * k), c + d * (rayon + 0.040 * k) + Z * (sol - 0.05 * k)]
        ondule = rnd.uniform(0.6, 1.5)
        for q in range(1, 7):
            e = q / 6
            pts.append(c + d * (rayon + 0.040 * k + 0.018 * math.sin(e * 5 + i)) + t * 0.022 * ondule * math.sin(e * 6.3 + i * 1.7) + Z * (sol - 0.05 * k - long * e))
        axe = _lisser(pts, 22)
        m.add_tube("M_TrailingLeaf", axe, [0.0032 * k * (1 - 0.6 * j / 21) for j in range(22)], seg=4)
        parcouru, prochain, cote = 0.0, 0.05 * k, 1
        for a, b in zip(axe[2:], axe[3:]):
            parcouru += (b - a).length
            if parcouru < prochain:
                continue
            prochain = parcouru + 0.052 * k
            cote = -cote
            e = min(1, max(0, (sol - b.z) / max(0.01, sol - bas)))
            L = (0.098 - 0.045 * e) * k * rnd.uniform(0.88, 1.12)
            dir_ = az + cote * rnd.uniform(0.55, 0.95)
            v = Vector((math.cos(dir_), math.sin(dir_), 0))
            pet = b + v * 0.020 * k + Z * 0.012 * k
            m.add_tube("M_TrailingLeaf", [b, pet], 0.0014 * k, seg=3, cap=False)
            feuille_simple(m, Limbe(pet, dir_, math.radians(rnd.uniform(-42, -18)), math.radians(38), L, rnd.uniform(-0.3, 0.3)), COEUR,
                           "M_Leaf2" if rnd.random() < 0.28 else "M_TrailingLeaf")
    for i in range(24):                                   # la couronne, sur le pot
        az, q = graine + i * OR, math.sqrt((i + 0.5) / 24)
        d = Vector((math.cos(az), math.sin(az), 0))
        p = c + d * rayon * 0.62 * q + Z * (sol - 0.005)
        pet = p + d * 0.05 * k * q + Z * (0.115 - 0.055 * q) * k * rnd.uniform(0.85, 1.15)
        m.add_tube("M_TrailingLeaf", [p, (p + pet) / 2 + Z * 0.008, pet], 0.0018 * k, seg=4, cap=False)
        feuille_simple(m, Limbe(pet, az + rnd.uniform(-0.3, 0.3), math.radians(26 - 30 * q), math.radians(48), 0.115 * k * rnd.uniform(0.86, 1.14), rnd.uniform(-0.25, 0.25)),
                       COEUR, "M_Leaf2" if rnd.random() < 0.3 else "M_TrailingLeaf")


# --- Fougère -------------------------------------------------------------------------------------

def fougere(m, centre, sol, rayon, boite, graine, k=1.0):
    rnd = random.Random(graine)
    n = 25
    for i in range(n):
        q = i / (n - 1)                                   # 0 : couronne basse ; 1 : jeunes crosses du cœur
        L = (0.60 - 0.20 * q) * k * rnd.uniform(0.9, 1.08)
        az = graine + i * OR
        for _ in range(16):
            p = Vector((centre[0] + math.cos(az) * L * 0.86, centre[1] + math.sin(az) * L * 0.86))
            if boite[0] < p.x < boite[2] and boite[1] < p.y < boite[3]:
                break
            az += 0.23
            L *= 0.975
        pied = Vector((centre[0] + math.cos(az) * rayon * 0.28 * (1 - q), centre[1] + math.sin(az) * rayon * 0.28 * (1 - q), sol - 0.01))
        f = Limbe(pied, az, math.radians(46 + 34 * q), math.radians(112 - 22 * q), L, rnd.uniform(-0.12, 0.12))
        mat = "M_Leaf2" if q > 0.62 else "M_Leaf"
        m.add_tube(mat, [f(0, t) for t in (0, 0.16, 0.34, 0.54, 0.76, 1.0)], [0.0036 * k, 0.0032 * k, 0.0028 * k, 0.0022 * k, 0.0015 * k, 0.0006 * k], seg=4, cap=False)
        paires = 17
        nappe = Nappe()
        for j in range(paires):
            t = 0.13 + 0.85 * j / (paires - 1)
            l = 0.150 * min(1, (t / 0.30) ** 0.8) * (1 - t) ** 0.55 + 0.012
            for cote in (-1, 1):
                b0, b1 = nappe.pt(f(0, t - 0.011)), nappe.pt(f(0, t + 0.013))
                a0, a1 = nappe.pt(f(cote * l * 0.42, t - 0.006, -l * 0.02)), nappe.pt(f(cote * l * 0.42, t + 0.034, -l * 0.02))
                c = nappe.pt(f(cote * l, t + 0.05, -l * 0.30))
                for q4 in ((b0, a0, a1, b1), (a0, c, a1)):
                    nappe.face(*(q4 if cote > 0 else q4[::-1]))
        nappe.poser(m, mat, ep=0.0005)


# --- Olivier -------------------------------------------------------------------------------------

def _bois(ob):
    """Axes du bois d'origine, lus dans les anneaux des tubes : (centres et rayons du tronc, centres des branches)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.transform(ob.matrix_world)
    bois = [i for i, mt in enumerate(ob.data.materials) if mt.name == "M_WoodDark"]
    reste, tubes = {f for f in bm.faces if f.material_index in bois}, []
    while reste:
        pile, il = [reste.pop()], set()
        while pile:
            f = pile.pop()
            il.update(f.verts)
            for e in f.edges:
                for g in e.link_faces:
                    if g in reste:
                        reste.discard(g)
                        pile.append(g)
        q = [v.co.copy() for v in sorted(il, key=lambda v: v.index)]
        n = 8 if len(q) == 48 else 6                      # tronc : 6 anneaux de 8 points ; branche : 3 anneaux de 6
        tubes.append([(sum(q[i:i + n], Vector()) / n, (q[i] - sum(q[i:i + n], Vector()) / n).length) for i in range(0, len(q), n)])
    bm.free()
    tubes.sort(key=lambda t: min(c.z for c, _ in t))
    return tubes[0], [[c for c, _ in t] for t in tubes[1:]]


def olivier(m, ob, graine):
    rnd = random.Random(graine)
    tronc, branches = _bois(ob)
    # le même arbre, sans cassures : le fil des anneaux d'origine, lissé, l'écorce à peine noueuse
    fil, n = _lisser([c for c, _ in tronc], 19), 18
    r0, r1 = tronc[0][1], tronc[-1][1]
    m.add_tube("M_WoodDark", fil, [(r0 + (r1 - r0) * i / n) * (1 + 0.38 * math.exp(-i / 1.3) + 0.055 * math.sin(i * 2.3 + graine)) for i in range(n + 1)], seg=11)
    axes = []
    for c in branches:
        p = min(fil, key=lambda q: (q - c[0]).length)
        c = _lisser([p, c[0].lerp(c[1], 0.35), c[1], c[2]], 9)
        m.add_tube("M_WoodDark", c, [0.0175 - 0.0013 * i for i in range(9)], seg=8)
        axes.append(c)
    coeur = sum((c[-1] for c in axes), Vector()) / len(axes)
    for c in axes:
        d = (c[-1] - c[0]).normalized()
        for i in range(11):
            t = 0.30 + 0.72 * i / 10
            u = min(1, t) * 8
            p = c[min(7, int(u))].lerp(c[min(7, int(u)) + 1], u - min(7, int(u)))
            dehors = p - coeur
            dehors.z *= 0.6
            hasard = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0.25, 0.8))).normalized()
            v = (d * (0.9 if i == 10 else 0.45) + hasard * 0.75 + dehors.normalized() * 0.45 + Z * 0.15).normalized()
            L = rnd.uniform(0.17, 0.30)
            pts = [p, p + v * L * 0.34 + Z * 0.008, p + v * L * 0.68 + Z * 0.006, p + v * L - Z * 0.012]
            m.add_tube("M_WoodDark", pts, [0.0034, 0.0027, 0.0019, 0.0009], seg=4, cap=False)
            nb = int(L / 0.021)
            lat = v.cross(Z)
            lat = lat.normalized() if lat.length > 0.05 else Vector((1, 0, 0))
            for j in range(nb):
                e = (j + 1) / nb
                q = p + v * L * (0.12 + 0.88 * e) + Z * (0.010 * math.sin(e * 3.0) - 0.012 * e)
                tour = j * math.pi / 2 + graine            # feuilles opposées, en croix d'une paire à l'autre
                for sg in (-1, 1):
                    w = (lat * math.cos(tour) + v.cross(lat) * math.sin(tour)) * sg
                    f = (v * 0.75 + w * 0.8 + Vector((rnd.uniform(-.2, .2), rnd.uniform(-.2, .2), rnd.uniform(-.1, .2)))).normalized()
                    feuille = Limbe(q, math.atan2(f.y, f.x), math.asin(max(-0.98, min(0.98, f.z))), 0.25, rnd.uniform(0.050, 0.072), rnd.uniform(-0.9, 0.9))
                    limbe = Nappe()
                    k = [limbe.pt(feuille(s, t)) for s, t in ((0, 0), (0.115, 0.32), (0.095, 0.70), (0, 1), (-0.095, 0.70), (-0.115, 0.32))]
                    limbe.face(k[0], k[1], k[5])
                    limbe.face(k[1], k[2], k[4], k[5])
                    limbe.face(k[2], k[3], k[4])
                    limbe.poser(m, "M_Olivier", "M_OlivierRevers", ep=0.0004)


# --- Ensemble ------------------------------------------------------------------------------------

def _terreau(ob):
    """Centre, niveau et rayon de la terre du pot."""
    i = [k for k, mt in enumerate(ob.data.materials) if mt.name == "M_Soil"][0]
    vs = [ob.matrix_world @ ob.data.vertices[v].co for f in ob.data.polygons if f.material_index == i for v in f.vertices]
    x, y = [v.x for v in vs], [v.y for v in vs]
    return ((min(x) + max(x)) / 2, (min(y) + max(y)) / 2), max(v.z for v in vs) - 0.03, (max(x) - min(x)) / 2


def tout():
    pots = [o for o in bpy.data.objects if o.name.startswith("Plant_") and o.type == "MESH"]
    n0 = n1 = 0
    for g, ob in enumerate(sorted(pots, key=lambda o: o.name)):
        espece = ob.name.split("_")[1]
        centre, sol, rayon = _terreau(ob)
        vieilles = [ob.matrix_world @ ob.data.vertices[v].co for f in ob.data.polygons if ob.data.materials[f.material_index].name in FEUILLES for v in f.vertices]
        haut, bas = max(v.z for v in vieilles), min(v.z for v in vieilles)
        s = next((r for r in SALLES.values() if r["x"][0] < centre[0] < r["x"][1] and r["y"][0] < centre[1] < r["y"][1]), None)
        boite = (s["x"][0] + 0.07, s["y"][0] + 0.07, s["x"][1] - 0.07, s["y"][1] - 0.07)
        m = common.MeshBuilder(ob.name.replace("Plant_", "Feuillage_"), "04_Vegetation_Props")
        if espece == "Monstera":
            monstera(m, centre, sol, haut, boite, 0.7 + g)
        elif espece == "Fern":
            fougere(m, centre, sol, rayon, boite, 0.4 + g, k=rayon / 0.27)
        elif espece == "Trailing":
            pothos(m, centre, sol, rayon + 0.035 * rayon / 0.24, max(bas, sol - 1.05), 0.2 + g, k=0.62 if rayon < 0.16 else 1.0)
        elif espece == "Olive":
            olivier(m, ob, 3 + g)
        bm = bmesh.new()                                  # les anciennes feuilles s'en vont, le reste ne bouge pas
        bm.from_mesh(ob.data)
        vieux = FEUILLES | ({"M_WoodDark"} if espece == "Olive" else set())
        mortes = [f for f in bm.faces if ob.data.materials[f.material_index].name in vieux]
        n0 += sum(len(f.verts) - 2 for f in mortes)
        bmesh.ops.delete(bm, geom=mortes, context="FACES")
        bm.to_mesh(ob.data)
        bm.free()
        f = m.build(remove_doubles=False)
        n1 += sum(len(p.vertices) - 2 for p in f.data.polygons)
    print(f"plantes : {len(pots)}, triangles de feuillage {n0} -> {n1}")
