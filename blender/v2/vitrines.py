"""
Les deux vitrines de la Salle Rouge et la table de l'Exposition : cages de verre et de laiton, objets posés dedans.

- Ouest, devant SmartLine   deux plaques de route (terre-plein centré, puis déplacé) et le prototype en contreplaqué,
                            d'après la photo du projet (assets/projets/smartline.jpg) ;
- Est, devant Biblio B1     le cahier, les manuels et les copies que la bibliothèque de la promo rassemble.

Mesures en mètres. Chaque table a son repère : `a` vers la droite du visiteur, `c` vers lui, `z` en haut.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

import common

common.BASE_COLORS.update({
    "M_Flocage": ("#7E8F42", 1.0, 0.0),
    "M_Bruyere": ("#7A4A3A", 0.95, 0.0),
    "M_Bitume": ("#26262B", 0.92, 0.0),
    "M_Cellules": ("#171A24", 0.18, 0.0),
    "M_Circuit": ("#2F5B46", 0.55, 0.0),
    "M_Encre": ("#26305A", 0.85, 0.0),
    "M_Contreplaque": ("#C99B6B", 0.62, 0.0),
    "M_AutoBleue": ("#3E5C86", 0.35, 0.0),
    "M_AutoOcre": ("#D08A3C", 0.35, 0.0),
    "M_AutoRouge": ("#A33A3A", 0.35, 0.0),
    "M_AutoBlanche": ("#EDE6D8", 0.35, 0.0),
})
Z = Vector((0, 0, 1))


def table_vitrine(m, g, x0, x1, y0, y1, zt, zh, metal="M_Laiton"):
    """Table à cage de verre : pieds tournés, ceinture, fond de velours. Renvoie le niveau du velours."""
    for x in (x0 + 0.07, x1 - 0.07):
        for y in (y0 + 0.07, y1 - 0.07):
            m.add_lathe("M_WoodDark", (x, y, 0), [(0.026, 0), (0.030, 0.04), (0.020, 0.10), (0.032, 0.55), (0.040, 0.70), (0.040, zt - 0.09)], seg=14)
    for a, c in (((x0 + 0.05, y0 + 0.05), (x1 - 0.05, y0 + 0.09)), ((x0 + 0.05, y1 - 0.09), (x1 - 0.05, y1 - 0.05)),
                 ((x0 + 0.05, y0 + 0.09), (x0 + 0.09, y1 - 0.09)), ((x1 - 0.09, y0 + 0.09), (x1 - 0.05, y1 - 0.09))):
        m.add_beveled_box("M_WoodDark", (*a, zt - 0.11), (*c, zt), bevel=0.004)
    m.add_beveled_box("M_WoodDark", (x0, y0, zt - 0.02), (x1, y1, zt + 0.035), bevel=0.012)
    m.add_beveled_box("M_Velvet", (x0 + 0.04, y0 + 0.04, zt + 0.03), (x1 - 0.04, y1 - 0.04, zt + 0.042), bevel=0.003, segments=1)
    zc = zt + 0.035
    for x in (x0 + 0.012, x1 - 0.012):
        for y in (y0 + 0.012, y1 - 0.012):
            m.add_beveled_box(metal, (x - 0.010, y - 0.010, zc), (x + 0.010, y + 0.010, zh), bevel=0.003, segments=1)
    for z in (zc + 0.006, zh):
        for y in (y0 + 0.012, y1 - 0.012):
            m.add_beveled_box(metal, (x0 + 0.02, y - 0.009, z - 0.009), (x1 - 0.02, y + 0.009, z + 0.009), bevel=0.003, segments=1)
        for x in (x0 + 0.012, x1 - 0.012):
            m.add_beveled_box(metal, (x - 0.009, y0 + 0.02, z - 0.009), (x + 0.009, y1 - 0.02, z + 0.009), bevel=0.003, segments=1)
    e = 0.012
    g.add_beveled_box("M_Glass", (x0 + e, y0 + e, zh - 0.003), (x1 - e, y1 - e, zh + 0.003), bevel=0.0005, segments=1)
    for a, c in (((x0 + e, y0 + e), (x1 - e, y0 + e + 0.004)), ((x0 + e, y1 - e - 0.004), (x1 - e, y1 - e)),
                 ((x0 + e, y0 + e), (x0 + e + 0.004, y1 - e)), ((x1 - e - 0.004, y0 + e), (x1 - e, y1 - e))):
        g.add_beveled_box("M_Glass", (*a, zc), (*c, zh), bevel=0.0003, segments=1)
    return zt + 0.043


class Repere:
    """Petit repère posé sur le velours. `tour` fait pivoter l'objet sur lui-même (radians)."""

    def __init__(self, o, vers, tour=0.0):
        q = Matrix.Rotation(tour, 3, "Z")
        self.o, self.c = Vector(o), q @ Vector(vers)
        self.a = Z.cross(self.c)

    def __call__(self, a, c, z=0.0):
        return self.o + self.a * a + self.c * c + Z * z

    def sous(self, a, c, z=0.0, tour=0.0):
        return Repere(self(a, c, z), self.c, tour)

    def boite(self, m, mat, a, c, z, la, lc, lz, bevel=0.0006, pente=0.0):
        """Pavé centré en (a, c), posé à la hauteur z ; `pente` relève son bord arrière."""
        q = Matrix.Rotation(pente, 3, self.a)
        x, y, h = self.a, q @ -self.c, q @ Z
        m.add_oriented_box(mat, self(a, c, z) + h * lz / 2, x, y, h, la, lc, lz, bevel=bevel)

    def plat(self, m, mat, pts):
        """Polygone mince tourné vers le haut : `pts` en (a, c, z), dans n'importe quel sens."""
        f = m.bm.faces.new([m.bm.verts.new(self(*p)) for p in pts])
        f.normal_update()
        if f.normal.z < 0:
            f.normal_flip()
        m._tag_faces([f], mat)

    def trait(self, m, mat, a0, c0, a1, c1, z, l):
        d = Vector((a1 - a0, c1 - c0)).normalized() * l / 2
        self.plat(m, mat, [(a0 - d.y, c0 + d.x, z), (a1 - d.y, c1 + d.x, z), (a1 + d.y, c1 - d.x, z), (a0 + d.y, c0 - d.x, z)])


# --- SmartLine -----------------------------------------------------------------------------------

def _touffe(m, c, r, e, mat, graine, sub=1):
    res = bmesh.ops.create_icosphere(m.bm, subdivisions=sub, radius=1.0)
    for v in res["verts"]:
        d = v.co.normalized()
        k = 1 + 0.55 * noise.noise(d * 2.3 + Vector((graine, 0, 0)))
        v.co = c + Vector((d.x * e[0], d.y * e[1], d.z * e[2])) * r * k
    m._tag_faces(list({f for v in res["verts"] for f in v.link_faces}), mat, smooth=True)


def _arbre(m, R, a, c, z, h, graine):
    m.add_cylinder("M_Tronc", R(a, c, z), R(a, c, z + h * 0.42), 0.0021, 0.0014, seg=5)
    _touffe(m, R(a, c, z + h * 0.62), h * 0.36, (0.62, 0.62, 1.05), "M_Leaf" if graine % 3 else "M_Leaf2", graine)


def _prairie(m, R, a0, a1, c0, c1, z0, z, graine):
    """Tapis floqué : un quadrillage à peine bosselé, fermé sur ses bords."""
    na, nc = max(2, round((a1 - a0) / 0.012)), round((c1 - c0) / 0.012)
    g = [[m.bm.verts.new(R(a0 + (a1 - a0) * i / na, c0 + (c1 - c0) * j / nc,
                           z + (0.0034 * noise.noise(Vector((i * 0.9 + graine, j * 0.9, 0))) if 0 < i < na and 0 < j < nc else 0.0)))
          for j in range(nc + 1)] for i in range(na + 1)]
    fs = [m.bm.faces.new((g[i][j], g[i][j + 1], g[i + 1][j + 1], g[i + 1][j])) for i in range(na) for j in range(nc)]
    tour = [g[i][0] for i in range(na + 1)] + [g[na][j] for j in range(1, nc + 1)] + [g[i][nc] for i in range(na - 1, -1, -1)] + [g[0][j] for j in range(nc - 1, 0, -1)]
    bas = [m.bm.verts.new(v.co - Z * (z - z0)) for v in tour]
    cotes = [m.bm.faces.new((tour[i], tour[i - 1], bas[i - 1], bas[i])) for i in range(len(tour))]
    centre = R((a0 + a1) / 2, (c0 + c1) / 2, z0)
    for lot, dehors in ((fs, lambda f: f.normal.z), (cotes, lambda f: f.normal.dot(f.calc_center_median() - centre))):
        for f in lot:
            f.normal_update()
            if dehors(f) < 0:
                f.normal_flip()
    m._tag_faces(fs, "M_Flocage", smooth=False)
    m._tag_faces(cotes, "M_Flocage")


def _solaire(m, R, a, c, z, la, lc, pente, lignes=(6, 4)):
    """Panneau solaire : cadre clair, cellules sombres, fines pistes."""
    R.boite(m, "M_Papier", a, c, z, la, lc, 0.005, bevel=0.001, pente=pente)
    q = Matrix.Rotation(pente, 3, R.a)
    x, y, h = R.a, q @ -R.c, q @ Z
    o = R(a, c, z) + h * 0.0052
    b = 0.0045 if la > 0.1 else 0.002
    u, v = la / 2 - b, lc / 2 - b
    def plaque(mat, a0, a1, c0, c1, e):
        f = m.bm.faces.new([m.bm.verts.new(o + x * p + y * s + h * e) for p, s in ((a0, c0), (a1, c0), (a1, c1), (a0, c1))])
        m._tag_faces([f], mat)
    plaque("M_Cellules", -u, u, -v, v, 0.0002)
    e = 0.0007 if la > 0.1 else 0.0005
    for i in range(1, lignes[0]):
        p = -u + 2 * u * i / lignes[0]
        plaque("M_Chrome", p - e / 2, p + e / 2, -v, v, 0.0005)
    for i in range(1, lignes[1]):
        p = -v + 2 * v * i / lignes[1]
        plaque("M_Chrome", -u, u, p - e / 2, p + e / 2, 0.0005)


def _voiture(m, R, a, c, z, mat, sens=1):
    r = R.sous(a, c, z, 0.0 if sens > 0 else math.pi)
    r.boite(m, mat, 0, 0, 0.0028, 0.0185, 0.043, 0.0068, bevel=0.0020)
    r.boite(m, "M_Cellules", 0, 0.002, 0.0092, 0.0158, 0.0235, 0.0052, bevel=0.0017)
    r.boite(m, mat, 0, 0.002, 0.0140, 0.0138, 0.0165, 0.0010, bevel=0.0003)
    for x in (-0.0088, 0.0088):
        for y in (-0.0135, 0.0135):
            m.add_cylinder("M_Rubber", r(x - 0.0014, y, 0.0040), r(x + 0.0014, y, 0.0040), 0.0040, seg=8)


def plaque_route(m, R, deplace, graine):
    """Une plaque de démonstration : quatre voies, un terre-plein de blocs motorisés, des prés de part et d'autre."""
    rnd = random.Random(graine)
    A, C, l = 0.18, 0.21, 0.078
    R.boite(m, "M_Contreplaque", 0, 0, 0, 2 * A, 2 * C, 0.007, bevel=0.0008)
    R.boite(m, "M_Bitume", 0, 0, 0.007, 2 * l, 2 * C, 0.004, bevel=0.0004)
    zr, zp = 0.0114, 0.0128
    na, nc = 10, 26                                          # chaussée quadrillée : l'ombre des voitures s'y lit
    for i in range(na):
        for j in range(nc):
            a0, a1, c0, c1 = (-l + 2 * l * i / na, -l + 2 * l * (i + 1) / na, -C + 2 * C * j / nc, -C + 2 * C * (j + 1) / nc)
            R.plat(m, "M_Bitume", [(a0, c0, 0.0111), (a1, c0, 0.0111), (a1, c1, 0.0111), (a0, c1, 0.0111)])
    for s in (-1, 1):
        a0, a1 = sorted((s * l, s * A))
        _prairie(m, R, a0, a1, -C, C, 0.007, zp, graine + s)
        R.trait(m, "M_Papier", s * (l - 0.005), -C, s * (l - 0.005), C, zr, 0.0014)
        R.boite(m, "M_Papier", s * (l + 0.003), 0, 0.011, 0.0022, 2 * C - 0.01, 0.0095, bevel=0.0005)
    tp = 0.0365 if deplace else 0.0                         # le terre-plein glisse vers le sens le moins chargé
    voies = [-0.0365, 0.0] if deplace else [-0.0365, 0.0365]
    for a in voies:
        for i in range(11):
            c = -C + 0.012 + i * 0.0385
            R.trait(m, "M_Papier", a, c, a, c + 0.017, zr, 0.0018)
    for i in range(12):
        c = -C + 0.0185 + i * 0.0348
        R.boite(m, "M_Papier" if i % 2 else "M_AutoRouge", tp, c, 0.011, 0.0100, 0.0300, 0.0085, bevel=0.0012)
        R.plat(m, "M_Cellules", [(tp - 0.0036, c - 0.0115, 0.0198), (tp + 0.0036, c - 0.0115, 0.0198), (tp + 0.0036, c + 0.0115, 0.0198), (tp - 0.0036, c + 0.0115, 0.0198)])
    teintes = ["M_AutoBleue", "M_AutoOcre", "M_AutoRouge", "M_AutoBlanche"]
    if deplace:                                             # trois voies dans le sens chargé : la file se dilue
        autos = [(-0.054, -0.15, 1), (-0.018, -0.06, 1), (-0.054, 0.03, 1), (0.018, 0.10, 1), (-0.018, 0.165, 1), (0.018, -0.125, 1), (0.058, 0.05, -1)]
    else:                                                   # deux voies : bouchon à gauche, une voiture seule à droite
        autos = [(-0.054, -0.165, 1), (-0.054, -0.105, 1), (-0.054, -0.048, 1), (-0.054, 0.012, 1), (-0.019, -0.140, 1), (-0.019, -0.078, 1), (-0.019, -0.018, 1), (0.054, 0.09, -1)]
    for i, (a, c, s) in enumerate(autos):
        _voiture(m, R, a, c, 0.0112, teintes[(i + graine) % 4], s)
    places = []
    for i in range(200):
        a, c = rnd.choice((-1, 1)) * rnd.uniform(l + 0.018, A - 0.012), rnd.uniform(-C + 0.014, C - 0.014)
        if all((a - x) ** 2 + (c - y) ** 2 > 0.030 ** 2 for x, y in places):
            places.append((a, c))
        if len(places) == 19:
            break
    for i, (a, c) in enumerate(places):
        if i in (0, 1):
            m.add_cylinder("M_Chrome", R(a, c, zp - 0.002), R(a, c, zp + 0.012), 0.0014, seg=5)
            _solaire(m, R, a, c, zp + 0.010, 0.030, 0.021, 0.5, (4, 3))
        elif i < 12:
            _arbre(m, R, a, c, zp - 0.001, rnd.uniform(0.036, 0.056), graine * 20 + i)
        else:
            _touffe(m, R(a, c, zp + 0.002), rnd.uniform(0.006, 0.009), (1, 1, 0.75), "M_Bruyere" if i % 2 else "M_Leaf2", graine * 20 + i)


def prototype(m, R):
    """Le bloc motorisé : caisse de contreplaqué à pans coupés, équerres blanches, électronique à nu, panneau solaire."""
    P, D, e = 0.24, 0.12, 0.008                             # demi-largeur 0,20 ; profondeur 0,24
    prof = [(-0.20, 0.0), (0.20, 0.0), (0.20, 0.108), (0.132, 0.182), (-0.132, 0.182), (-0.20, 0.108)]
    for i in range(6):
        (a0, z0), (a1, z1) = prof[i], prof[(i + 1) % 6]
        d = Vector((a1 - a0, z1 - z0))
        n = Vector((d.y, -d.x)).normalized()                # vers l'extérieur
        mi = Vector(((a0 + a1) / 2, (z0 + z1) / 2)) - n * e / 2
        x = (R.a * d.x + Z * d.y).normalized()
        h = R.a * n.x + Z * n.y
        m.add_oriented_box("M_Contreplaque", R(mi.x, 0, mi.y), x, h.cross(x), h, d.length - 0.001, 2 * D, e, bevel=0.0008)
        m.add_oriented_box("M_Rubber", R(mi.x, D, mi.y), x, h.cross(x), h, d.length + 0.002, 0.004, e + 0.003, bevel=0.0006)
    # fond
    k = 0.985
    for c, sens in ((-D + 0.001, 1), (-D + 0.007, -1)):
        f = m.bm.faces.new([m.bm.verts.new(R(a * k, c, 0.001 + z * k)) for a, z in prof])
        f.normal_update()
        if f.normal.dot(R.c) * sens > 0:
            f.normal_flip()
        m._tag_faces([f], "M_Contreplaque")
    # équerres blanches vissées aux quatre angles, devant et derrière
    for i in (2, 3, 4, 5):
        for j in (i - 1, i):
            (a0, z0), (a1, z1) = prof[j], prof[(j + 1) % 6]
            d = Vector((a1 - a0, z1 - z0)).normalized()
            n = Vector((d.y, -d.x))
            s = Vector(prof[i]) + d * (0.019 if j == i else -0.019) + n * 0.0012
            x, h = (R.a * d.x + Z * d.y).normalized(), R.a * n.x + Z * n.y
            for c in (-D + 0.018, D - 0.018):
                m.add_oriented_box("M_Papier", R(s.x, c, s.y), x, h.cross(x), h, 0.040, 0.034, 0.0026, bevel=0.0010)
                v = R(s.x, c, s.y) + h * 0.0012
                m.add_cylinder("M_Rubber", v, v + h * 0.0008, 0.0022, seg=8)
    # intérieur : étagère, cartes, capteurs à ultrasons, moteur, fils
    R.boite(m, "M_Contreplaque", 0, -0.02, 0.055, 0.376, 0.17, 0.006, bevel=0.0006)
    R.boite(m, "M_Circuit", -0.03, -0.03, 0.064, 0.105, 0.070, 0.0022, bevel=0.0004)
    R.boite(m, "M_Circuit", 0.075, -0.05, 0.064, 0.055, 0.045, 0.0022, bevel=0.0004)
    for a, c, la, lc, h in ((-0.055, -0.035, 0.018, 0.018, 0.005), (-0.015, -0.04, 0.026, 0.012, 0.007), (0.004, -0.015, 0.010, 0.022, 0.009), (0.075, -0.05, 0.020, 0.020, 0.012), (-0.062, -0.008, 0.012, 0.010, 0.008)):
        R.boite(m, "M_Rubber", a, c, 0.0662, la, lc, h, bevel=0.0006)
    for a in (-0.115, 0.115):
        R.boite(m, "M_Encre", a, 0.068, 0.060, 0.046, 0.0026, 0.020, bevel=0.0004)
        for s in (-0.0125, 0.0125):
            m.add_cylinder("M_Chrome", R(a + s, 0.069, 0.071), R(a + s, 0.080, 0.071), 0.0082, seg=14)
            m.add_cylinder("M_Rubber", R(a + s, 0.0795, 0.071), R(a + s, 0.0803, 0.071), 0.0066, seg=14)
    for a in (-0.12, 0.12):
        m.add_cylinder("M_Chrome", R(a - 0.030, 0.02, 0.030), R(a + 0.030, 0.02, 0.030), 0.015, seg=16)
        m.add_cylinder("M_Rubber", R(a + 0.030, 0.02, 0.030), R(a + 0.042, 0.02, 0.030), 0.019, seg=16)
    rnd = random.Random(4)
    for i in range(16):
        mat = ("M_AutoRouge", "M_Papier", "M_AutoOcre", "M_AutoBleue", "M_Rubber", "M_Leaf")[i % 6]
        p = R(rnd.uniform(-0.075, 0.02), rnd.uniform(-0.05, 0.0), 0.070)
        q = R(rnd.choice((-0.115, 0.115, 0.08, -0.15, 0.15)) + rnd.uniform(-0.012, 0.012), rnd.uniform(-0.05, 0.055), 0.068)
        h = rnd.uniform(0.024, 0.075)
        g = R.c * rnd.uniform(-0.01, 0.035)
        pts = [p, p.lerp(q, 0.12) + Z * h * 0.75 + g * 0.4, p.lerp(q, 0.42) + Z * h + g, p.lerp(q, 0.78) + Z * h * 0.7 + g * 0.6, q]
        fil = [_spline(pts, t / 10) for t in range(11)]
        m.add_tube(mat, fil, 0.0011, seg=4, cap=False)
    # panneau solaire posé sur le toit, incliné vers le visiteur
    for s in (-0.06, 0.06):
        R.boite(m, "M_Papier", s, -0.045, 0.182, 0.012, 0.010, 0.026, bevel=0.001)
    _solaire(m, R, 0, 0.010, 0.197, 0.250, 0.165, 0.20, (10, 6))


def _spline(p, u):
    n = len(p) - 1
    i = min(int(u * n), n - 1)
    t = u * n - i
    a, b, c, d = (p[max(0, min(n, i + k))] for k in (-1, 0, 1, 2))
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


# --- Biblio B1 -----------------------------------------------------------------------------------

def livre_ferme(m, R, a, c, z, la, lc, h, mat, tour=0.0, dore=False):
    """Livre à plat : deux plats, un dos, la tranche des pages ; `dore` ajoute un filet sur le plat."""
    r = R.sous(a, c, z, tour)
    r.boite(m, "M_Papier", 0.002, 0, 0.0022, la - 0.010, lc - 0.010, h - 0.0044, bevel=0.0006)
    for q in (0, h - 0.0026):
        r.boite(m, mat, 0, 0, q, la, lc, 0.0026, bevel=0.0008)
    r.boite(m, mat, -la / 2 + 0.0014, 0, 0.001, 0.0028, lc, h - 0.002, bevel=0.0010)
    if dore:
        for s in (-1, 1):
            r.boite(m, "M_Laiton", 0, s * (lc / 2 - 0.016), h, la - 0.030, 0.0016, 0.0005, bevel=0.0001)
            r.boite(m, "M_Laiton", s * (la / 2 - 0.016), 0, h, 0.0016, lc - 0.0304, 0.0005, bevel=0.0001)
    return z + h


def cahier_ouvert(m, R, graine=5):
    rnd = random.Random(graine)
    L, C, n = 0.176, 0.122, 12                             # une page : largeur, demi-hauteur
    R.boite(m, "M_BookA", 0, 0, 0, 2 * L + 0.012, 2 * C + 0.012, 0.004, bevel=0.0010)
    def haut(t):
        return 0.0055 + 0.0165 * math.sin(math.pi * min(1, 0.06 + t * 1.15)) * (1 - 0.75 * t) + 0.0015
    for s in (-1, 1):
        dessus = [[m.bm.verts.new(R(s * L * i / n, c, haut(i / n))) for c in (-C, C)] for i in range(n + 1)]
        bas = [[m.bm.verts.new(R(s * L * i / n, c, 0.004)) for c in (-C, C)] for i in range(n + 1)]
        fs = []
        for i in range(n):
            f = m.bm.faces.new((dessus[i][0], dessus[i][1], dessus[i + 1][1], dessus[i + 1][0]))
            f.normal_update()
            if f.normal.z < 0:
                f.normal_flip()
            fs.append(f)
        m._tag_faces(fs, "M_Papier", smooth=True)
        bords = [(dessus[n][0], dessus[n][1], bas[n][1], bas[n][0])] + [(dessus[i][k], dessus[i + 1][k], bas[i + 1][k], bas[i][k]) for i in range(n) for k in (0, 1)]
        for q in bords:
            f = m.bm.faces.new([m.bm.verts.new(v.co) for v in q])
            f.normal_update()
            if f.normal.dot(f.calc_center_median() - R(s * L / 2, 0, 0.004)) < 0:
                f.normal_flip()
            m._tag_faces([f], "M_Papier")

        def trait(mat, a0, c0, a1, c1, l):
            t0, t1 = abs(a0) / L, abs(a1) / L
            d = Vector((a1 - a0, c1 - c0)).normalized() * l / 2
            R.plat(m, mat, [(a0 - d.y, c0 + d.x, haut(t0) + 0.0007), (a1 - d.y, c1 + d.x, haut(t1) + 0.0007),
                            (a1 + d.y, c1 - d.x, haut(t1) + 0.0007), (a0 + d.y, c0 - d.x, haut(t0) + 0.0007)])
        g0 = -L + 0.030 if s < 0 else 0.032               # marge
        trait("M_AutoRouge", g0 - 0.006, -C + 0.004, g0 - 0.0058, C - 0.004, 0.0008)
        fin = -0.016 if s < 0 else L - 0.012
        rangs = range(17) if s < 0 else [0, 1, 2, 3, 4, 13, 14, 15, 16]
        for i in rangs:
            c = -C + 0.016 + i * 0.0126
            if i == 0:
                trait("M_AutoRouge", g0, c, g0 + 0.062, c, 0.0042)
                continue
            a = g0 + (0.012 if i in (1, 6, 12) else 0)
            stop = fin - rnd.uniform(0, 0.05)
            while a < stop:
                l = rnd.uniform(0.006, 0.021)
                trait("M_Encre", a, c + rnd.uniform(-.0004, .0004), min(a + l, fin), c + rnd.uniform(-.0004, .0004), rnd.uniform(0.0020, 0.0030))
                a += l + 0.0042
        if s > 0:                                          # une courbe et ses axes
            o_a, o_c = g0 + 0.014, 0.038
            trait("M_Encre", o_a, o_c, o_a + 0.105, o_c, 0.0011)
            trait("M_Encre", o_a, o_c + 0.004, o_a, o_c - 0.082, 0.0011)
            f = lambda x: o_c - 0.070 * math.exp(-((x - 0.050) / 0.022) ** 2) - 0.004
            for i in range(18):
                x0, x1 = 0.004 + i * 0.0054, 0.004 + (i + 1) * 0.0054
                trait("M_AutoRouge", o_a + x0, f(x0), o_a + x1, f(x1), 0.0015)


def copies(m, R):
    """Trois feuilles en éventail, une calculatrice, une règle et deux crayons."""
    rnd = random.Random(9)
    for k, (a, c, t) in enumerate(((0.012, -0.020, 0.24), (0.0, -0.012, 0.09), (-0.008, 0.0, -0.05))):
        r = R.sous(a, c, 0.0004 + k * 0.0011, t)
        r.boite(m, "M_Papier", 0, 0, 0, 0.150, 0.212, 0.0008, bevel=0.0001)
    z = 0.0012
    for i in range(15):
        a = -0.052
        c = -0.088 + i * 0.0118
        if i == 0:
            r.trait(m, "M_AutoRouge", 0.030, c, 0.062, c, z, 0.0070)
            r.trait(m, "M_Encre", a, c, a + 0.045, c, z, 0.0040)
            continue
        stop = 0.062 - rnd.uniform(0, 0.045)
        while a < stop:
            l = rnd.uniform(0.006, 0.020)
            r.trait(m, "M_Encre", a, c, min(a + l, 0.064), c, z, rnd.uniform(0.0018, 0.0028))
            a += l + 0.004
    k = R.sous(0.128, 0.006, 0, -0.16)
    k.boite(m, "M_Rubber", 0, 0, 0, 0.078, 0.165, 0.013, bevel=0.0035)
    k.boite(m, "M_Flocage", 0, -0.052, 0.0128, 0.060, 0.034, 0.0008, bevel=0.0003)
    for i in range(5):
        for j in range(6):
            k.boite(m, "M_AutoOcre" if (i, j) == (4, 5) else "M_Papier" if j > 1 else "M_Chrome", -0.026 + i * 0.013, -0.018 + j * 0.0155, 0.0125, 0.0092, 0.0088, 0.0024, bevel=0.0007)


def vitrines_rouge():
    """Remplace les deux vitrines à couvercle opaque de la Salle Rouge ; mêmes emprises au sol."""
    ob = bpy.data.objects["Props_Boutique_Furniture"]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    q = ob.matrix_world
    mortes = []
    for f in bm.faces:
        c = q @ f.calc_center_median()
        if 3.0 < abs(c.x) < 4.0 and 11.6 < c.y < 13.2 and c.z < 1.4:
            mortes.append(f)
    bmesh.ops.delete(bm, geom=mortes, context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    m, g = common.MeshBuilder("Rouge_Vitrines_Projets", "02_Oeuvres"), common.MeshBuilder("Rouge_Vitrines_Projets_Verre", "02_Oeuvres")
    for s in (-1, 1):
        x0, x1 = sorted((s * 3.16, s * 3.84))
        z = table_vitrine(m, g, x0, x1, 11.74, 13.06, 0.85, 1.19, "M_Gold")
        R = Repere((s * 3.5, 12.40, z), (-s, 0, 0))
        if s < 0:
            plaque_route(m, R.sous(-0.42, -0.068), False, 1)
            plaque_route(m, R.sous(-0.035, -0.068), True, 2)
            prototype(m, R.sous(0.385, -0.085, 0, 0.14))
        else:
            w = 0
            for la, lc, h, mat, t in ((0.200, 0.262, 0.030, "M_BookC", 0.03), (0.190, 0.250, 0.022, "M_BookB", -0.05), (0.176, 0.240, 0.034, "M_BookA", 0.06), (0.150, 0.212, 0.012, "M_BookE", -0.12)):
                w = livre_ferme(m, R, -0.460, -0.085, w, la, lc, h, mat, t, dore=mat != "M_BookE")
            cahier_ouvert(m, R.sous(-0.075, -0.080, 0, 0.03))
            copies(m, R.sous(0.335, -0.075, 0, -0.04))
            for a, t, mat in ((0.0, 1.50, "M_WoodLight"), (0.022, 1.66, "M_BookB")):
                r = R.sous(0.180 + a, -0.16, 0.0042, 0)
                p0, p1 = r(0, 0), r(math.cos(t) * 0.15, math.sin(t) * 0.15)
                d = (p1 - p0).normalized()
                m.add_cylinder(mat, p0, p1, 0.0038, seg=6, smooth=False)
                m.add_cylinder("M_Papier", p1, p1 + d * 0.015, 0.0038, 0.0012, seg=6)
                m.add_cylinder("M_Rubber", p1 + d * 0.015, p1 + d * 0.020, 0.0013, 0.0003, seg=6)
        # pupitre et notice, sous les objets
        lw, lh, p = 0.40, 0.118, math.radians(28)
        nz = Z * math.cos(p) + R.c * math.sin(p)
        U = nz.cross(R.a)
        c0 = R(0, 0.222, 0.030)
        m.add_oriented_box("M_WoodDark", c0 - nz * 0.004, R.a, U, nz, lw + 0.016, lh + 0.016, 0.008, bevel=0.0015)
        m.add_oriented_box("M_WoodDark", R(0, 0.180, 0.022), R.a, -R.c, Z, lw - 0.03, 0.012, 0.044, bevel=0.001)
        common.make_dyn_quad("NOTICE_smartline" if s < 0 else "NOTICE_biblio", "02_Oeuvres", c0 + nz * 0.0008, lw, lh, R.a, U)
    m.build(remove_doubles=False)
    g.build(remove_doubles=False)
