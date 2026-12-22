"""
Aménagements de la version 2, posés sur l'architecture existante.

Chaque salle reçoit ce qui lui manquait à l'audit :
- Hall        frise bordeaux et or sous la corniche, tapis d'axe, portières de la Salle Rouge ;
- Salle Rouge rampes de laiton au-dessus des trois œuvres, cordons devant SmartLine et Biblio B1, vitrines des projets ;
- Exposition  table-vitrine d'atelier au centre, chevalet et tabouret dans l'angle ;
- Boutique    guéridon de souvenirs, bac à affiches, meuble bas, tapis ;
- Toilettes   soubassement lisse (la faïence est une matière, plus 25 000 triangles de carreaux), affiche et plaque
              fléchée entre les deux portes ;
- Jardin      arbres et buissons redessinés en volumes pleins, lisses, à l'échelle du bâtiment.

Mesures en mètres, repère Blender. Les encombrements au sol sont rendus dans le repère du site.
"""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

import common
import geometrie
import plantes
from commun import SALLES, b, ilots
from vitrines import table_vitrine, vitrines_rouge

BC = common.BASE_COLORS
BC.update({
    "M_Tapis": ("#6B1E2E", 0.95, 0.0),
    "M_Passementerie": ("#C2974A", 0.80, 0.0),
    "M_Frise": ("#6B1E2E", 0.62, 0.0),
    "M_Papier": ("#F4ECDC", 0.90, 0.0),
    "M_Laiton": ("#C9A24B", 0.28, 1.0),
    "M_Reglette": ("#FFE9C4", 0.30, 0.0),
    "M_Feuillage": ("#4E7244", 0.90, 0.0),
    "M_FeuillageOr": ("#B0803A", 0.90, 0.0),
    "M_Tronc": ("#5A4433", 0.92, 0.0),
    "M_Faience": ("#F4EEE2", 0.18, 0.0),
})

colliders = []


def encombrement(x0, y0, x1, y1):
    """Ajoute une emprise au sol (repère Blender) à la liste des obstacles du site."""
    colliders.append([round(x0, 3), round(-y1, 3), round(x1, 3), round(-y0, 3)])


def MB(nom, coll):
    return common.MeshBuilder(nom, coll)


# --- Hall --------------------------------------------------------------------------------------

def frise_hall():
    m = MB("Hall_Frise_Bordeaux", "01_Architecture")
    z0, z1 = 6.02, 6.36
    for f, (a, c) in {
        "N": ((-8, 8), (8, 8)), "S": ((-8, -8), (8, -8)),
        "E": ((8, -8), (8, 8)), "W": ((-8, -8), (-8, 8)),
    }.items():
        n = -common.FACING[f] if f in "NSEW" else None
        n = {"N": Vector((0, -1, 0)), "S": Vector((0, 1, 0)), "E": Vector((-1, 0, 0)), "W": Vector((1, 0, 0))}[f]
        p0, p1 = Vector((*a, 0)), Vector((*c, 0))
        m.add_extruded_profile("M_Frise", p0, p1, n, [(0, z0), (0.022, z0), (0.022, z1), (0, z1)], cap_ends=False)
        for z in (z0 - 0.035, z1):
            m.add_extruded_profile("M_Laiton", p0, p1, n, [(0, z), (0.034, z), (0.042, z + 0.017), (0.034, z + 0.035), (0, z + 0.035)], cap_ends=False, smooth=True)
        # rosaces d'or, au pas de 0,8 m, entre les colonnes
        d = (p1 - p0).normalized()
        L = (p1 - p0).length
        k = round((L - 0.8) / 0.8)
        for i in range(k + 1):
            c0 = p0 + d * (0.4 + i * (L - 0.8) / k) + Vector((0, 0, (z0 + z1) / 2)) + n * 0.022
            m.add_cylinder("M_Laiton", c0, c0 + n * 0.012, 0.062, 0.05, seg=14)
            m.add_sphere("M_Laiton", c0 + n * 0.014, 0.022, sub=1)
    return m.build()


def tapis(nom, x0, y0, x1, y1, coll="04_Vegetation_Props"):
    m = MB(nom, coll)
    m.add_beveled_box("M_Tapis", (x0, y0, 0.012), (x1, y1, 0.024), bevel=0.005, segments=1)
    for e, w in ((0.10, 0.045), (0.19, 0.014)):
        X0, Y0, X1, Y1 = x0 + e, y0 + e, x1 - e, y1 - e
        z = (0.0235, 0.0262)
        for r in ((X0, Y0, X1, Y0 + w), (X0, Y1 - w, X1, Y1), (X0, Y0 + w, X0 + w, Y1 - w), (X1 - w, Y0 + w, X1, Y1 - w)):
            m.add_beveled_box("M_Passementerie", (r[0], r[1], z[0]), (r[2], r[3], z[1]), bevel=0.0006, segments=1)
    return m


def tapis_hall():
    tapis("Hall_Tapis_Entree", -1.15, -7.62, 1.15, -4.30).build()
    tapis("Hall_Tapis_SalleRouge", -1.15, 4.30, 1.15, 7.92).build()


def portieres():
    """Rideaux de velours retenus par une embrasse, dans l'épaisseur du passage vers la Salle Rouge."""
    m = MB("Hall_Portieres_SalleRouge", "04_Vegetation_Props")
    H, y = 4.50, 8.62
    for s in (-1, 1):
        cols, rows = 46, 26
        grille = []
        for r in range(rows + 1):
            z = H * r / rows
            t = z / H
            # largeur du drapé : resserré à l'embrasse (1,25 m), ample en haut et au sol
            serre = math.exp(-((z - 1.25) / 0.62) ** 2)
            larg = 0.78 + 0.22 * t - 0.60 * serre
            ligne = []
            for c in range(cols + 1):
                u = c / cols
                pli = math.sin(u * math.pi * 11 + 0.5 * math.sin(z * 1.4)) * (0.055 - 0.03 * serre)
                pli += 0.018 * math.sin(u * math.pi * 23 + z * 2.1)
                x = s * (2.02 - u * larg * (0.98 - 0.05 * math.sin(z * 2.0)))
                ligne.append(m.bm.verts.new((x, y + pli + 0.05 * (1 - t) * (u - 0.5), z + 0.012)))
            grille.append(ligne)
        faces = []
        for r in range(rows):
            for c in range(cols):
                q = [grille[r][c], grille[r][c + 1], grille[r + 1][c + 1], grille[r + 1][c]]
                faces.append(m.bm.faces.new(q if s < 0 else list(reversed(q))))
        m._tag_faces(faces, "M_Velvet", smooth=True)
        # embrasse et gland
        pts = []
        for i in range(25):
            a = 2 * math.pi * i / 24
            pts.append((s * (1.84 + 0.20 * math.cos(a)), y + 0.115 * math.sin(a), 1.24 + 0.05 * math.cos(a)))
        m.add_tube("M_Passementerie", pts, 0.021, seg=8, cap=False)
        gx = s * 1.68
        m.add_tube("M_Passementerie", [(gx, y - 0.1, 1.20), (gx, y - 0.12, 1.02)], 0.012, seg=6)
        m.add_lathe("M_Passementerie", (gx, y - 0.12, 0.76), [(0.045, 0), (0.05, 0.08), (0.034, 0.18), (0.012, 0.22), (0.03, 0.25), (0.012, 0.29)], seg=12)
        encombrement(min(s * 2.02, s * 1.62), y - 0.12, max(s * 2.02, s * 1.62), y + 0.12)
    # tringle et bagues
    m.add_cylinder("M_Laiton", (-2.05, y, H + 0.045), (2.05, y, H + 0.045), 0.024, seg=12)
    for s in (-1, 1):
        for i in range(9):
            x = s * (1.98 - i * 0.115)
            m.add_torus("M_Laiton", (x, y, H + 0.04), 0.034, 0.006, axis=(1, 0, 0), seg=12, rseg=6)
    ob = m.build(remove_doubles=False)
    return ob


# --- Salle Rouge ---------------------------------------------------------------------------------

rampes = []


def rampe(m, centre, normale, largeur, saillie=0.46, watts=34, visee=1.4):
    """Rampe de tableau : deux bras courbes et une réglette, lumière tournée vers la toile, `visee` mètres plus bas.
    `watts` : puissance par mètre de réglette."""
    n = Vector(normale).normalized()
    u = Vector((0, 0, 1))
    r = u.cross(n)
    c = Vector(centre)
    for s in (-0.32, 0.32):
        p = c + r * (s * largeur)
        pts = [p + n * 0.02, p + n * 0.05 + u * 0.12, p + n * 0.20 + u * 0.24, p + n * (saillie - 0.06) + u * 0.20, p + n * saillie + u * 0.10]
        m.add_tube("M_Laiton", pts, 0.011, seg=8)
        m.add_cylinder("M_Laiton", p, p + n * 0.02, 0.045, seg=16)
    # réflecteur : demi-tube ouvert vers le mur
    a0 = c + n * saillie + u * 0.085 - r * largeur / 2
    faces = []
    for rayon, sens in ((0.055, 1), (0.052, -1)):  # peau extérieure et peau intérieure
        rings = []
        for k in (0, 1):
            base = a0 + r * (largeur * k)
            rings.append([m.bm.verts.new(base + (n * math.cos(a) + u * math.sin(a)) * rayon) for a in (math.radians(-60 + 20 * i) for i in range(11))])
        for i in range(10):
            q = (rings[0][i], rings[1][i], rings[1][i + 1], rings[0][i + 1])
            faces.append(m.bm.faces.new(q if sens > 0 else q[::-1]))
    m._tag_faces(faces, "M_Laiton", smooth=True)
    for k in (0, 1):
        p = a0 + r * (largeur * k)
        m.add_cylinder("M_Laiton", p - r * 0.004, p + r * 0.004, 0.056, seg=18)
    ax = a0 + (-n * 0.012 - u * 0.004)
    m.add_cylinder("M_Reglette", ax + r * 0.03, ax + r * (largeur - 0.03), 0.013, seg=10)
    rampes.append(dict(pos=c + n * (saillie - 0.02) + u * 0.06, vers=c - u * visee, largeur=largeur - 0.08, normale=n, watts=watts))


def rampes_rouge():
    m = MB("Rouge_Rampes_Tableaux", "02_Oeuvres")
    rampe(m, (0, 40.36, 5.56), (0, -1, 0), 3.4, 0.62)
    rampe(m, (-5.94, 18.4, 4.74), (1, 0, 0), 1.1)
    rampe(m, (5.94, 18.4, 4.26), (-1, 0, 0), 1.9)
    return m.build(remove_doubles=False)


def potelet(m, x, y):
    m.add_lathe("M_Gold", (x, y, 0), [
        (0.155, 0), (0.160, 0.010), (0.150, 0.022), (0.085, 0.040), (0.040, 0.062), (0.021, 0.095), (0.0185, 0.45),
        (0.0185, 0.86), (0.030, 0.875), (0.030, 0.915), (0.020, 0.925), (0.024, 0.945), (0.036, 0.965), (0.036, 0.985), (0.018, 1.004), (0.002, 1.008),
    ], seg=20, cap_top=False)


def corde(m, a, c, creux=0.17):
    a, c = Vector((*a, 0.895)), Vector((*c, 0.895))
    pts = [a.lerp(c, t / 14) - Vector((0, 0, creux * (1 - (2 * t / 14 - 1) ** 2))) for t in range(15)]
    m.add_tube("M_Velvet", pts, 0.0165, seg=9)
    for p, q in ((pts[0], pts[1]), (pts[-1], pts[-2])):
        d = (q - p).normalized()
        m.add_cylinder("M_Gold", p + d * 0.01, p + d * 0.07, 0.019, seg=10)


def cordons_rouge():
    m = MB("Rouge_Cordons_Smartline_Biblio", "04_Vegetation_Props")
    for s, demi in ((-1, 1.15), (1, 1.95)):
        x = s * 4.86
        ys = [18.4 - demi, 18.4 + demi] if demi < 1.5 else [18.4 - demi, 18.4, 18.4 + demi]
        for y in ys:
            potelet(m, x, y)
        for y0, y1 in zip(ys, ys[1:]):
            corde(m, (x, y0), (x, y1))
        encombrement(x - 0.12, ys[0] - 0.12, x + 0.12, ys[-1] + 0.12)
    return m.build(remove_doubles=False)


# --- Exposition ----------------------------------------------------------------------------------

def crayon(m, p, ang, long=0.175, mat="M_WoodLight", r=0.0038):
    d = Vector((math.cos(ang), math.sin(ang), 0))
    a = Vector(p)
    m.add_cylinder(mat, a, a + d * long, r, seg=6, smooth=False)
    m.add_cylinder("M_Papier", a + d * long, a + d * (long + 0.016), r, 0.0012, seg=6)
    m.add_cylinder("M_Rubber", a + d * (long + 0.016), a + d * (long + 0.021), 0.0013, 0.0003, seg=6)


CARNET = (16.40, 1.02)   # milieu de la reliure du carnet ouvert
PAGE = (0.222, 0.304)    # largeur et hauteur d'une page


def page_carnet(cote, s, n=9):
    """Profil d'une page du carnet ouvert, de la reliure à la tranche : (y, z) ; s = plan d'exposition."""
    return [(CARNET[1] + cote * t * PAGE[0], s + 0.014 + 0.020 * math.sin(math.pi * min(1, t * 1.25)) * (1 - t))
            for t in (i / n for i in range(n + 1))]


def vitrine_atelier():
    """Table-vitrine : le carnet, les crayons et les couleurs qui ont servi aux œuvres accrochées autour."""
    x0, x1, y0, y1 = 15.86, 16.94, -0.35, 2.35
    m, g = MB("Expo_Vitrine_Atelier", "02_Oeuvres"), MB("Expo_Vitrine_Atelier_Verre", "02_Oeuvres")
    s = table_vitrine(m, g, x0, x1, y0, y1, 0.86, 1.16)  # plan d'exposition
    # carnet ouvert : le site pose un dessin sur chaque page (exporter.pages_carnet)
    cx, cy = CARNET
    m.add_beveled_box("M_Leather", (cx - 0.165, cy - 0.235, s), (cx + 0.165, cy + 0.235, s + 0.008), bevel=0.002, segments=1)
    for sy in (-1, 1):
        prev = None
        faces = []
        for y, z in page_carnet(sy, s):
            v = [m.bm.verts.new((cx - PAGE[1] / 2, y, z)), m.bm.verts.new((cx + PAGE[1] / 2, y, z))]
            if prev:
                q = [prev[0], prev[1], v[1], v[0]]
                faces.append(m.bm.faces.new(q if sy > 0 else list(reversed(q))))
            prev = v
        m._tag_faces(faces, "M_Papier", smooth=True)
    rnd = random.Random(12)
    for i, (mat, y) in enumerate((("M_WoodLight", 0.46), ("M_BookA", 0.50), ("M_BookB", 0.53), ("M_Rubber", 0.565), ("M_BookC", 0.60), ("M_BookE", 0.635))):
        crayon(m, (16.26 + rnd.uniform(-0.01, 0.01), y, s + 0.004), rnd.uniform(-0.06, 0.06), 0.15 + 0.03 * rnd.random(), mat)
    # pinceaux dans un pot de grès, couché de chiffon, godets
    m.add_lathe("M_CeramicCream", (16.62, 0.12, s), [(0.040, 0), (0.046, 0.01), (0.044, 0.09), (0.048, 0.10), (0.042, 0.10), (0.038, 0.012)], seg=20, cap_top=False)
    for i in range(6):
        a = i * 1.05
        base = Vector((16.62 + 0.02 * math.cos(a), 0.12 + 0.02 * math.sin(a), s + 0.02))
        tip = base + Vector((0.035 * math.cos(a), 0.035 * math.sin(a), 0.165))
        m.add_cylinder("M_WoodLight" if i % 2 else "M_BookA", base, tip, 0.0032, 0.0026, seg=6)
        m.add_cylinder("M_Laiton", tip, tip + (tip - base).normalized() * 0.018, 0.0036, seg=6)
    for i, mat in enumerate(("M_BookA", "M_BookB", "M_BookC", "M_BookD", "M_Papier", "M_Rubber")):
        gx, gy = 16.10 + 0.075 * (i % 3), 0.02 + 0.075 * (i // 3)
        m.add_lathe("M_CeramicCream", (gx, gy, s), [(0.030, 0), (0.033, 0.014), (0.029, 0.014), (0.026, 0.008)], seg=16, cap_top=False)
        m.add_cylinder(mat, (gx, gy, s + 0.004), (gx, gy, s + 0.0105), 0.026, seg=16)
    # gomme, taille-crayon, règle
    m.add_beveled_box("M_Papier", (16.55, 0.74, s), (16.60, 0.765, s + 0.014), bevel=0.003)
    m.add_beveled_box("M_Laiton", (16.07, 1.42, s), (16.095, 1.72, s + 0.003), bevel=0.001, segments=1)
    m.build(remove_doubles=False)
    g.build(remove_doubles=False)
    # feuille posée à plat, tournée vers l'entrée : habillée sur le site par un vrai dessin de la galerie
    q = Matrix.Rotation(0.10, 3, "Z")
    common.make_dyn_quad("CARNET_1", "02_Oeuvres", (16.42, 1.80, s + 0.0035), 0.42, 0.56, q @ Vector((0, 1, 0)), q @ Vector((-1, 0, 0)))
    encombrement(x0, y0, x1, y1)


def chevalet():
    m = MB("Expo_Chevalet_Tabouret", "02_Oeuvres")
    c = Vector((22.55, -2.95, 0))
    yaw = math.radians(142)  # tourné vers l'entrée
    F = Vector((math.cos(yaw), math.sin(yaw), 0))
    R = Vector((0, 0, 1)).cross(F)
    U = Vector((0, 0, 1))
    tilt = 0.17
    haut = c - F * 0.36 + U * 1.98
    for s in (-1, 1):
        a = c + R * s * 0.36 + F * 0.06
        d = haut + R * s * 0.05
        ax = (d - a).normalized()
        m.add_oriented_box("M_WoodLight", (a + d) / 2, R, ax.cross(R), ax, 0.034, 0.022, (d - a).length, bevel=0.004)
    pied = c - F * 0.82
    ax = (haut - pied).normalized()
    m.add_oriented_box("M_WoodLight", (haut + pied) / 2, R, ax.cross(R), ax, 0.034, 0.022, (haut - pied).length, bevel=0.004)
    T = (U * math.cos(tilt) - F * math.sin(tilt)).normalized()
    N = (F * math.cos(tilt) + U * math.sin(tilt)).normalized()
    o = c + F * 0.035 + U * 0.74
    m.add_oriented_box("M_WoodLight", o + N * 0.035, R, N, T, 0.80, 0.075, 0.028, bevel=0.005)
    m.add_oriented_box("M_WoodLight", o + T * 0.99, R, N, T, 0.16, 0.05, 0.03, bevel=0.005)
    m.add_oriented_box("M_WoodLight", c + U * 0.42 - F * 0.02, R, F, U, 0.60, 0.022, 0.040, bevel=0.004)
    # planche à dessin, le dernier dessin de la galerie par-dessus
    W, H = 0.68, 0.90
    m.add_oriented_box("M_WoodLight", o + T * (0.016 + H / 2) + N * 0.026, R, N, T, W, 0.026, H, bevel=0.004)
    common.make_dyn_quad("CHEVALET_toile", "02_Oeuvres", o + T * (0.016 + H / 2) + N * 0.0402, W - 0.008, H - 0.008, R, T)
    # tabouret de peintre et palette
    t = Vector((21.72, -2.42, 0))
    m.add_lathe("M_WoodDark", (t.x, t.y, 0.56), [(0.165, 0), (0.172, 0.012), (0.165, 0.030), (0.10, 0.034)], seg=28)
    for i in range(4):
        a = math.radians(45 + 90 * i)
        p = Vector((t.x + 0.10 * math.cos(a), t.y + 0.10 * math.sin(a), 0.565))
        q = Vector((t.x + 0.20 * math.cos(a), t.y + 0.20 * math.sin(a), 0))
        m.add_cylinder("M_WoodDark", q, p, 0.013, 0.016, seg=10)
    m.add_torus("M_WoodDark", (t.x, t.y, 0.20), 0.165, 0.009, seg=24, rseg=8)
    pal = m.add_cylinder("M_WoodLight", (t.x, t.y, 0.595), (t.x, t.y, 0.601), 0.135, seg=28)
    for i, mat in enumerate(("M_BookA", "M_BookB", "M_BookC", "M_BookD", "M_BookE", "M_Papier")):
        a = 0.6 + i * 0.62
        m.add_sphere(mat, (t.x + 0.095 * math.cos(a), t.y + 0.095 * math.sin(a), 0.602), 0.016, sub=1, scale=(1.1, 0.9, 0.45))
    m.build(remove_doubles=False)
    encombrement(22.05, -3.55, 23.25, -2.45)
    encombrement(21.52, -2.62, 21.92, -2.22)


# --- Boutique ------------------------------------------------------------------------------------

def livre(m, x, y, z, w, d, h, mat, ang=0.0):
    c = Vector((x, y, z + h / 2))
    X = Vector((math.cos(ang), math.sin(ang), 0))
    Y = Vector((-math.sin(ang), math.cos(ang), 0))
    U = Vector((0, 0, 1))
    m.add_oriented_box("M_Papier", c + X * 0.003, X, Y, U, w - 0.008, d - 0.010, h - 0.008, bevel=0.001)
    for s in (-1, 1):
        m.add_oriented_box(mat, c + U * s * (h / 2 - 0.002), X, Y, U, w, d, 0.004, bevel=0.001)
    m.add_oriented_box(mat, c - X * (w / 2 - 0.002), X, Y, U, 0.004, d, h, bevel=0.001)


def livre_presente(m, c, U, mat, motif):
    """Livre debout sur son chevalet : deux plats, un dos, les pages, et un décor doré sur le premier plat."""
    X = Vector((1, 0, 0))
    N = X.cross(U)                                          # vers le visiteur
    w, h, e = 0.22, 0.30, 0.026
    m.add_oriented_box("M_Papier", c + X * 0.002, X, N, U, w - 0.012, e - 0.006, h - 0.012, bevel=0.0006)
    for s in (-1, 1):
        m.add_oriented_box(mat, c + N * s * (e / 2 - 0.0015), X, N, U, w, 0.003, h, bevel=0.0010)
    m.add_oriented_box(mat, c - X * (w / 2 - 0.0015), X, N, U, 0.003, e, h, bevel=0.0010)
    o = c + N * (e / 2)

    def fer(x, y, la, ha, tour=0.0):
        q = Matrix.Rotation(tour, 3, N)
        m.add_oriented_box("M_Laiton", o + X * x + U * y, q @ X, N, q @ U, la, 0.0012, ha, bevel=0.0002)
    for r, l in ((0.013, 0.0022), (0.019, 0.0008)):
        for s in (-1, 1):
            fer(0, s * (h / 2 - r), w - 2 * r, l)
            fer(s * (w / 2 - r), 0, l, h - 2 * r)
    for sx in (-1, 1):
        for sy in (-1, 1):
            fer(sx * (w / 2 - 0.030), sy * (h / 2 - 0.030), 0.009, 0.009, math.pi / 4)
    fer(0, 0.075, 0.105, 0.0030)
    fer(0, 0.064, 0.070, 0.0016)
    if motif == 0:                                          # rosace
        for k in range(8):
            a = k * math.pi / 4
            fer(0.024 * math.cos(a), -0.030 + 0.024 * math.sin(a), 0.026, 0.0052, a)
        m.add_cylinder("M_Laiton", o - U * 0.030, o - U * 0.030 + N * 0.0016, 0.0085, seg=14)
    elif motif == 1:                                        # losanges emboîtés
        for r in (0.062, 0.044, 0.024):
            for k in range(4):
                a = math.pi / 4 + k * math.pi / 2
                fer(r / 2 * math.cos(a), -0.030 + r / 2 * math.sin(a), 0.0022, r, a)
    else:                                                   # portique : le fronton du musée
        for x in (-0.036, -0.012, 0.012, 0.036):
            fer(x, -0.040, 0.0055, 0.046)
        fer(0, -0.066, 0.092, 0.0050)
        fer(0, -0.014, 0.092, 0.0045)
        for s in (-1, 1):
            fer(s * 0.0225, 0.0005, 0.0490, 0.0030, -s * 0.42)


def boutique():
    rnd = random.Random(7)
    # guéridon à deux plateaux, bustes-souvenirs et tasses
    m = MB("Boutique_Gueridon_Souvenirs", "04_Vegetation_Props")
    cx, cy = -11.55, 2.85
    m.add_lathe("M_WoodDark", (cx, cy, 0), [(0.36, 0), (0.37, 0.02), (0.30, 0.05), (0.08, 0.09), (0.05, 0.16), (0.045, 0.62), (0.07, 0.68), (0.30, 0.71), (0.64, 0.715), (0.655, 0.735), (0.64, 0.755), (0.02, 0.756)], seg=40)
    m.add_lathe("M_Laiton", (cx, cy, 0.756), [(0.028, 0), (0.018, 0.02), (0.014, 0.24), (0.024, 0.26)], seg=16)
    m.add_lathe("M_WoodDark", (cx, cy, 1.012), [(0.30, 0), (0.315, 0.012), (0.30, 0.024), (0.01, 0.025)], seg=36)

    def mini_buste(p, k=1.0, mat="M_Plinth"):
        m.add_beveled_box("M_WoodDark", (p[0] - 0.030 * k, p[1] - 0.030 * k, p[2]), (p[0] + 0.030 * k, p[1] + 0.030 * k, p[2] + 0.028 * k), bevel=0.003)
        m.add_lathe(mat, (p[0], p[1], p[2] + 0.028 * k), [(0.018 * k, 0), (0.014 * k, 0.012 * k), (0.030 * k, 0.026 * k), (0.046 * k, 0.050 * k), (0.040 * k, 0.066 * k), (0.016 * k, 0.076 * k), (0.015 * k, 0.090 * k)], seg=14, scale=(1.0, 0.72))
        m.add_sphere(mat, (p[0], p[1], p[2] + 0.140 * k), 0.026 * k, sub=2, scale=(0.86, 0.98, 1.22))

    for i in range(5):
        a = i * 2 * math.pi / 5 + 0.3
        mini_buste((cx + 0.20 * math.cos(a), cy + 0.20 * math.sin(a), 1.037), 1.15)
    mini_buste((cx, cy, 1.037), 1.7, "M_Bronze")
    for i in range(9):
        a = i * 2 * math.pi / 9
        p = (cx + 0.46 * math.cos(a), cy + 0.46 * math.sin(a), 0.756)
        mat = ("M_CeramicCream", "M_CeramicGlaze", "M_Lacquer")[i % 3]
        m.add_lathe(mat, p, [(0.034, 0), (0.040, 0.006), (0.041, 0.088), (0.043, 0.092), (0.037, 0.092), (0.035, 0.010)], seg=18, cap_top=False)
        m.add_torus(mat, (p[0] + 0.052 * math.cos(a), p[1] + 0.052 * math.sin(a), 0.802), 0.024, 0.0055, axis=(-math.sin(a), math.cos(a), 0), seg=14, rseg=6)
    m.build(remove_doubles=False)
    encombrement(cx - 0.62, cy - 0.62, cx + 0.62, cy + 0.62)

    # bac à affiches
    m = MB("Boutique_Bac_Affiches", "04_Vegetation_Props")
    x0, x1, y0, y1 = -22.75, -20.65, 7.02, 7.74
    for x in (x0, x1 - 0.05):
        for y in (y0, y1 - 0.05):
            m.add_beveled_box("M_WoodDark", (x, y, 0), (x + 0.05, y + 0.05, 0.86), bevel=0.006)
    m.add_beveled_box("M_WoodLight", (x0 + 0.02, y0 + 0.02, 0.36), (x1 - 0.02, y1 - 0.02, 0.39), bevel=0.003)
    for y in (y0 + 0.012, y1 - 0.032):
        m.add_beveled_box("M_WoodLight", (x0 + 0.05, y, 0.36), (x1 - 0.05, y + 0.02, 0.74), bevel=0.004)
    for x in (x0 + 0.012, (x0 + x1) / 2 - 0.01, x1 - 0.032):
        m.add_beveled_box("M_WoodLight", (x, y0 + 0.03, 0.36), (x + 0.02, y1 - 0.03, 0.74), bevel=0.004)
    teintes = ["M_Papier", "M_BookA", "M_Papier", "M_BookB", "M_Brochure", "M_BookC", "M_Papier", "M_BookE", "M_BookD"]
    for k in range(2):
        bx = x0 + 0.10 + k * (x1 - x0) / 2
        for i in range(13):
            y = y0 + 0.09 + i * 0.042
            h = rnd.uniform(0.62, 0.78)
            w = rnd.uniform(0.62, 0.82)
            dx = rnd.uniform(0, 0.86 - w)
            U = Vector((0, 0.26, 1)).normalized()
            X = Vector((1, 0, 0))
            if i == 0:                                      # la première de chaque casier se voit en entier : le site y peint une affiche
                w, h, dx = 0.62, 0.80, 0.12
                c = Vector((bx + dx + w / 2, y + 0.07, 0.40 + h / 2))
                common.make_dyn_quad(f"AFFICHE_{k + 1}", "04_Vegetation_Props", c + X.cross(U) * 0.0032, w, h, X, U)
            m.add_oriented_box("M_Papier" if i == 0 else teintes[(i + 4 * k) % 9], (bx + dx + w / 2, y + 0.07, 0.40 + h / 2), X, U.cross(X), U, w, 0.005, h, bevel=0.0008)
    m.build(remove_doubles=False)
    encombrement(x0, y0, x1, y1 + 0.26)

    # meuble bas sous la fenêtre : livres, boîtes, sacs pliés
    m = MB("Boutique_Meuble_Bas", "04_Vegetation_Props")
    x0, x1, y0, y1, h = -13.75, -9.15, 7.50, 7.97, 0.92
    m.add_beveled_box("M_WoodDark", (x0 + 0.03, y0 + 0.04, 0), (x1 - 0.03, y1, 0.09), bevel=0.004)
    m.add_beveled_box("M_WoodDark", (x0 - 0.02, y0 - 0.02, h - 0.045), (x1 + 0.02, y1, h), bevel=0.012)
    n = 5
    for i in range(n + 1):
        x = x0 + (x1 - x0 - 0.03) * i / n
        m.add_beveled_box("M_WoodDark", (x, y0, 0.09), (x + 0.03, y1, h - 0.045), bevel=0.003, segments=1)
    for z in (0.09, 0.47):
        m.add_beveled_box("M_WoodDark", (x0, y0 + 0.01, z), (x1, y1, z + 0.025), bevel=0.003, segments=1)
    m.add_beveled_box("M_WoodLight", (x0, y1 - 0.02, 0.09), (x1, y1, h - 0.05), bevel=0.002, segments=1)
    mats = ["M_BookA", "M_BookB", "M_BookC", "M_BookD", "M_BookE", "M_BookF", "M_Papier"]
    for i in range(n):
        a0 = x0 + (x1 - x0 - 0.03) * i / n + 0.05
        a1 = x0 + (x1 - x0 - 0.03) * (i + 1) / n - 0.02
        for z in (0.115, 0.495):
            x = a0
            pile = rnd.random() < 0.4
            if pile:
                for t in range(2):
                    zz = z
                    for _ in range(rnd.randint(4, 7)):
                        e = rnd.uniform(0.028, 0.045)
                        livre(m, a0 + 0.20 + t * 0.38, y0 + 0.20, zz, 0.27, 0.21, e, rnd.choice(mats), rnd.uniform(-0.06, 0.06) + math.pi / 2)
                        zz += e
            else:
                while x < a1 - 0.05:
                    e = rnd.uniform(0.020, 0.046)
                    hh = rnd.uniform(0.21, 0.31)
                    m.add_beveled_box(rnd.choice(mats), (x, y0 + 0.05, z), (x + e, y0 + 0.05 + rnd.uniform(0.16, 0.21), z + hh), bevel=0.003, segments=1)
                    x += e + 0.0015
    # sur le plateau : trois livres présentés, une plante grasse, une lampe
    for i, mat in enumerate(("M_BookA", "M_BookC", "M_BookB")):
        c = Vector((-13.1 + i * 0.52, 7.74, h + 0.155))
        U = Vector((0, 0.30, 1)).normalized()
        livre_presente(m, c, U, mat, i)
        m.add_oriented_box("M_Laiton", c + Vector((0, 0.065, -0.05)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)), 0.03, 0.006, 0.20, bevel=0.001)
    lx = -9.75
    m.add_lathe("M_Laiton", (lx, 7.72, h), [(0.085, 0), (0.088, 0.012), (0.03, 0.03), (0.010, 0.05), (0.009, 0.30), (0.02, 0.31)], seg=20)
    m.add_lathe("M_Shade", (lx, 7.72, h + 0.29), [(0.155, 0), (0.095, 0.20)], seg=28, cap_bot=False, cap_top=False)
    m.add_sphere("M_Bulb", (lx, 7.72, h + 0.36), 0.032, sub=2)
    m.build(remove_doubles=False)
    encombrement(x0, y0 - 0.05, x1, y1)

    t = tapis("Boutique_Tapis_Table", -15.15, -1.05, -11.65, 1.85)
    t.build()


# --- Reprises de l'existant ------------------------------------------------------------------------

def doubler_coques():
    """Abat-jour, coupoles des suspensions et rouleaux n'avaient qu'une peau : vus de l'autre côté, ils disparaissaient."""
    nb = 0
    for o in bpy.data.objects:
        if o.type != "MESH" or o.name.startswith(("Ext_", "Statue")):
            continue
        noms = [mt.name if mt else "" for mt in o.data.materials]
        cibles = {i for i, n in enumerate(noms) if n in ("M_Shade", "M_ToiletPaper") or (n == "M_Gold" and o.name == "Props_Boutique_Furniture")}
        if not cibles:
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        coques = [f for il in ilots(bm, lambda f: f.material_index in cibles) for f in il if any(e.is_boundary for g in il for e in g.edges)]
        if coques:
            nor = {v: v.normal.copy() for f in coques for v in f.verts}
            res = bmesh.ops.duplicate(bm, geom=[*coques, *nor])
            neuves = [x for x in res["geom"] if isinstance(x, bmesh.types.BMFace)]
            for v, n in nor.items():
                res["vert_map"][v].co -= n * 0.0009
            bmesh.ops.reverse_faces(bm, faces=neuves)
            nb += len(neuves)
            bm.to_mesh(o.data)
            o.data.update()
        bm.free()
    print("coques doublées :", nb, "faces")


def ecriteaux_vides():
    """Trois écriteaux sans texte flanquaient les passages du Hall, dont un à cheval sur le cadre du panneau de
    présentation. Les enseignes posées au-dessus des portes nomment déjà les salles."""
    ob = bpy.data.objects["Props_Hall_Furniture_Signage"]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    lieux = [Vector((x, y, 1.62)) for x, y in ((-2.55, 7.96), (7.96, 2.55), (-7.96, -2.55))]
    pieces = [il for il in ilots(bm, lambda f: True) if any(all((v.co - c).length < 0.3 for f in il for v in f.verts) for c in lieux)]
    assert len(pieces) == 12, len(pieces)       # cadre, jonc, carton et barrette, trois fois
    bmesh.ops.delete(bm, geom=[f for il in pieces for f in il], context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    print("écriteaux vides retirés :", len(pieces) // 4)


def parquet_rouge():
    """Le point de Hongrie s'arrêtait en dents de scie aux deux bouts de la Grande Salle : on reprend les premières et
    dernières lames de chaque travée, puis on prolonge le motif, coupé net au ras du filet de laiton."""
    ob = bpy.data.objects["Arch_Rouge_Floor_Parquet"]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    mi = [mt.name for mt in ob.data.materials].index("M_Parquet")
    y0, y1, pas = 9.0125, 39.7875, 0.27
    travees = {}
    for il in ilots(bm, lambda f: f.material_index == mi):
        xs, ys = [v.co.x for f in il for v in f.verts], [v.co.y for f in il for v in f.verts]
        if min(xs) > -5.385 and max(xs) < 5.385 and max(xs) - min(xs) < 0.9 and min(ys) > 9.0 and max(ys) < 39.8:
            travees.setdefault(round(min(xs), 2), []).append((min(ys), max(ys), il))
    m = MB("Rouge_Parquet_Raccords", "01_Architecture")
    rnd = random.Random(31)
    mortes, nb = [], 0
    for lames in travees.values():
        lames.sort(key=lambda t: t[0])
        bon = lames[len(lames) // 2][2]                     # une lame entière sert de gabarit
        dessus = max(bon, key=lambda f: f.calc_center_median().z)
        haut = [(v.co.x, v.co.y) for v in dessus.verts]
        xa, xb = min(p[0] for p in haut) - 0.004, max(p[0] for p in haut) + 0.004
        g, d = sorted(p[1] for p in haut if p[0] < (xa + xb) / 2), sorted(p[1] for p in haut if p[0] > (xa + xb) / 2)
        gab = [(xa, g[0]), (xb, d[0]), (xb, d[1]), (xa, g[1])]
        ybas = min(p[1] for p in gab)
        coupees = [t for t in lames if t[0] < y0 + 0.03 or t[1] > y1 - 0.03]
        mortes += [f for t in coupees for f in t[2]]
        reste = sorted(t[0] for t in lames if t not in coupees)
        k0, k1 = round((reste[0] - ybas) / pas), round((reste[-1] - ybas) / pas)
        for k in [*range(k0 - 4, k0), *range(k1 + 1, k1 + 5)]:
            p = [(x, y + k * pas) for x, y in gab]
            for lim, s in ((y0, 1), (y1, -1)):              # coupe droite
                q = []
                for a, c in zip(p, p[1:] + p[:1]):
                    da, dc = (a[1] - lim) * s, (c[1] - lim) * s
                    if da >= 0:
                        q.append(a)
                    if da * dc < 0:
                        t = da / (da - dc)
                        q.append((a[0] + (c[0] - a[0]) * t, lim))
                p = q
            aire = abs(sum(a[0] * c[1] - c[0] * a[1] for a, c in zip(p, p[1:] + p[:1]))) / 2 if len(p) > 2 else 0
            if aire > 0.0004:
                m.add_tile_top("M_Parquet", p, -0.007, 0.0, 0.004, var=(rnd.uniform(.15, .85), rnd.uniform(.15, .85), rnd.uniform(.2, .85), 1.0))
                nb += 1
    bmesh.ops.delete(bm, geom=mortes, context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    for x in (-5.40, 5.40):                                 # joints ouverts aux angles de la bordure
        for a, c in ((8.402, 8.984), (39.816, 40.398)):
            m.add_beveled_box("M_WoodDark", (x - 0.018, a, -0.007), (x + 0.018, c, 0.0), bevel=0.0003)
    m.build(remove_doubles=False)
    print("parquet :", nb, "lames reprises ou ajoutées,", len(travees), "travées")


# --- Toilettes -----------------------------------------------------------------------------------

def faience_wc():
    """Les carreaux modélisés un à un (0,60 × 0,30 m, aspect parpaing) laissent la place à des panneaux
    lisses portant la matière M_Faience : même emprise, même frise, lecture de vraie faïence."""
    ob = bpy.data.objects["Arch_WC_Walls_Tiles"]
    me = ob.data
    noms = [s.material.name if s.material else "" for s in ob.material_slots]
    cible = {i for i, n in enumerate(noms) if n in ("M_Tile", "M_TileAccent")}
    bm = bmesh.new()
    bm.from_mesh(me)
    # garde la grande face avant de chaque carreau, étendue jusqu'au joint
    a_oter, plans = [], {}
    for f in bm.faces:
        if f.material_index not in cible:
            continue
        n = f.normal
        axe = max(range(3), key=lambda i: abs(n[i]))
        if abs(n[axe]) > 0.999 and axe != 2 and f.calc_area() > 0.004:
            co = [v.co for v in f.verts]
            t = 1 - axe
            cle = (axe, 1 if n[axe] > 0 else -1, round(co[0][axe], 2))
            plans.setdefault(cle, []).append((min(c[t] for c in co), max(c[t] for c in co), min(c.z for c in co), max(c.z for c in co)))
        a_oter.append(f)
    bmesh.ops.delete(bm, geom=a_oter, context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    m = MB("WC_Faience", "03_Toilettes")
    nb = 0
    for (axe, sg, pos), rects in plans.items():
        z0, z1 = min(r[2] for r in rects), max(r[3] for r in rects)
        ivs = sorted((r[0], r[1]) for r in rects)
        segs = []
        for a, c in ivs:
            if segs and a <= segs[-1][1] + 0.03:
                segs[-1][1] = max(segs[-1][1], c)
            else:
                segs.append([a, c])
        for a, c in segs:
            pts = [(a, z0), (c, z0), (c, z1), (a, z1)]
            vs = [m.bm.verts.new((pos, p, z) if axe == 0 else (p, pos, z)) for p, z in pts]
            f = m.bm.faces.new(vs)
            f.normal_update()
            if f.normal[axe] * sg < 0:
                f.normal_flip()
            m._tag_faces([f], "M_Faience")
            nb += 1
    m.build(remove_doubles=False)
    print("faience :", nb, "panneaux, z", {(round(min(r[2] for r in v), 2), round(max(r[3] for r in v), 2)) for v in plans.values()})


def encadrer(m, mat, c, R, U, N, w, h, profil):
    """Cadre coupé d'onglet autour d'un rectangle w × h. Profil : points (écart au bord, épaisseur), du dedans au dehors."""
    coins = [[m.bm.verts.new(c + R * (s * (w / 2 + e)) + U * (t * (h / 2 + e)) + N * p) for e, p in profil] for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    m._tag_faces([m.bm.faces.new((a[i], a[i + 1], b_[i + 1], b_[i])) for a, b_ in zip(coins, coins[1:] + coins[:1]) for i in range(len(profil) - 1)], mat)


def vestibule_wc():
    """On entrait face à un mur nu, et les plaques posées au-dessus des portes sont trop hautes pour être lues du seuil.
    Une affiche encadrée, sous sa rampe, arrête le regard ; une plaque émaillée, sous la frise, donne le chemin."""
    x, R, U, N = -21.1, Vector((-1, 0, 0)), Vector((0, 0, 1)), Vector((0, 1, 0))      # à mi-distance des deux portes
    m = MB("WC_Affiche_Vestibule", "03_Toilettes")
    mur, w, h, cadre, bas = -9.30, 1.44, 0.96, 0.045, 1.60
    c = Vector((x, mur, bas + cadre + h / 2))
    encadrer(m, "M_Laiton", c, R, U, N, w, h, [(-0.008, 0.012), (-0.008, 0.018), (-0.005, 0.021), (0, 0.021)])     # jonc au bord de l'image
    encadrer(m, "M_WoodDark", c, R, U, N, w, h, [(0, 0.012), (0, 0.029), (0.005, 0.034), (cadre - 0.006, 0.034), (cadre, 0.028), (cadre, 0)])
    common.make_dyn_quad("AFFICHE_vestibule", "03_Toilettes", c + N * 0.012, w, h, R, U)
    rampe(m, (x, mur, bas + 2 * cadre + h + 0.055), N, 0.84, 0.30, watts=6.5, visee=0.75)
    m.build(remove_doubles=False)

    m = MB("WC_Plaque_Sens", "03_Toilettes")
    mur, w, h = -9.28, 1.53, 0.24
    c = Vector((x, mur, 1.25))
    m.add_beveled_box("M_Frise", (x - w / 2, mur, c.z - h / 2), (x + w / 2, mur + 0.008, c.z + h / 2), bevel=0.003)
    for s in (-1, 1):
        for t in (-1, 1):
            vis = c + R * (s * (w / 2 - 0.024)) + U * (t * (h / 2 - 0.024))
            m.add_cylinder("M_Laiton", vis + N * 0.008, vis + N * 0.0112, 0.0065, seg=12)
    common.make_dyn_quad("PLAQUE_wc_sens", "03_Toilettes", c + N * 0.0094, w - 0.010, h - 0.010, R, U)
    m.build(remove_doubles=False)


# --- Jardin --------------------------------------------------------------------------------------

def _canopee(m, lobes, mat, graine, sub=3, bosses=0.13):
    """Feuillage plein : union de lobes, relief en grosses touffes, normales lisses."""
    for i, (c, r, e) in enumerate(lobes):
        res = bmesh.ops.create_icosphere(m.bm, subdivisions=sub, radius=1.0)
        for v in res["verts"]:
            d = v.co.normalized()
            k = noise.noise(d * 2.1 + Vector((graine, i * 3.7, 0))) * bosses + noise.noise(d * 5.2 + Vector((i, graine, 2))) * bosses * 0.55
            v.co = Vector(c) + Vector((d.x * r * e[0], d.y * r * e[1], d.z * r * e[2])) * (1 + k)
        fs = list({f for v in res["verts"] for f in v.link_faces})
        m._tag_faces(fs, mat, smooth=True)


def _tronc(m, h, r, incl=0.0, branches=()):
    pts = [(incl * t * t, 0.04 * math.sin(t * 5), h * t) for t in [i / 5 for i in range(6)]]
    m.add_tube("M_Tronc", pts, [r * (1.55 if i == 0 else 1.0 - 0.09 * i) for i in range(6)], seg=9, cap=False)
    for a, z, l in branches:
        p = Vector((0, 0, h * z))
        m.add_tube("M_Tronc", [p, p + Vector((math.cos(a) * l * .5, math.sin(a) * l * .5, l * .5)), p + Vector((math.cos(a) * l, math.sin(a) * l, l * .9))], [r * .5, r * .4, r * .28], seg=7, cap=False)


def _remplacer(prefixe, modeles):
    """Donne aux arbres existants (mêmes emplacements, même hauteur) un nouveau maillage partagé."""
    obs = sorted((o for o in bpy.data.objects if o.name.startswith(prefixe)), key=lambda o: o.name)
    for i, o in enumerate(obs):
        bb = [Vector(c) for c in o.bound_box]
        s = o.matrix_world.to_scale()
        h = (max(v.z for v in bb) - min(v.z for v in bb)) * s.z
        zmin = min((o.matrix_world @ v).z for v in bb)
        src = modeles[i % len(modeles)]
        o.data = src.data
        o.scale = [h / src["hauteur"]] * 3
        o.rotation_euler = (0, 0, (i * 2.39996) % 6.283)
        o.location.z = zmin
    return len(obs)


def _modele(nom, faire):
    m = MB(nom, "00_Exterieur_Environnement")
    faire(m)
    ob = m.build(remove_doubles=False)
    ob["hauteur"] = max(v.co.z for v in ob.data.vertices)
    return ob


def jardin():
    def boule(m):       # tilleul taillé en boule
        _tronc(m, 1.9, 0.10)
        _canopee(m, [((0, 0, 3.0), 1.45, (1, 1, 0.94))], "M_Feuillage", 1, sub=3, bosses=0.07)

    def cone(m):        # if taillé en cône, pied en jardinière
        _tronc(m, 0.5, 0.11)
        seg, rows = 26, 14
        rings = []
        for r in range(rows + 1):
            t = r / rows
            rad = 1.05 * (1 - t) ** 0.86 + 0.02
            ring = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                k = 1 + 0.07 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, t * 6)))
                ring.append(m.bm.verts.new((math.cos(a) * rad * k, math.sin(a) * rad * k, 0.35 + 3.5 * t)))
            rings.append(ring)
        fs = [m.bm.faces.new((rings[r][i], rings[r][(i + 1) % seg], rings[r + 1][(i + 1) % seg], rings[r + 1][i])) for r in range(rows) for i in range(seg)]
        fs.append(m.bm.faces.new(list(reversed(rings[0]))))
        fs.append(m.bm.faces.new(rings[-1]))
        m._tag_faces(fs, "M_Feuillage", smooth=True)

    def chene(m, graine=3, mat="M_Feuillage"):
        rnd = random.Random(graine)
        _tronc(m, 2.6, 0.24, 0.12, [(0.5, 0.62, 1.2), (2.7, 0.7, 1.1), (4.4, 0.78, 1.0)])
        lobes = [((0.1, 0, 4.4), 1.75, (1.12, 1.12, 0.86))]
        for i in range(6):
            a = i * 1.047 + rnd.uniform(-.3, .3)
            lobes.append(((math.cos(a) * 1.35, math.sin(a) * 1.35, 3.6 + rnd.uniform(-.2, .75)), rnd.uniform(0.95, 1.3), (1, 1, 0.82)))
        lobes.append(((0.2, -0.1, 5.6), 1.05, (1, 1, 0.8)))
        _canopee(m, lobes, mat, graine, sub=2, bosses=0.12)

    def cypres(m):
        _tronc(m, 0.6, 0.12)
        _canopee(m, [((0, 0, 3.4), 1.0, (0.62, 0.62, 3.1))], "M_Feuillage", 5, sub=3, bosses=0.10)

    M = [_modele("Modele_Arbre_Boule", boule), _modele("Modele_Arbre_Cone", cone), _modele("Modele_Arbre_Chene_A", chene),
         _modele("Modele_Arbre_Chene_B", lambda m: chene(m, 11)), _modele("Modele_Arbre_Cypres", cypres),
         _modele("Modele_Arbre_Dore", lambda m: chene(m, 8, "M_FeuillageOr"))]
    n = _remplacer("Ext_Tree_Border", [M[1], M[0]]) + _remplacer("Ext_Tree_Oak", [M[2], M[3]]) + _remplacer("Ext_Tree_Cypress", [M[4]])
    n += _remplacer("Ext_Tree_Golden", [M[5]]) + _remplacer("Ext_Tree_Hill", [M[3], M[2], M[5], M[2]])
    for ob in M:
        bpy.data.objects.remove(ob)
    n += buissons()
    return n


def buissons():
    """Buissons des jardinières, haies et massifs : chaque bloc à facettes devient un volume taillé, lisse."""
    vert = {"M_CanopyDeep", "M_CanopyWarm", "M_CanopyGold", "M_Hedge"}
    vus, nb = set(), 0
    for o in list(bpy.data.objects):
        if o.type != "MESH" or not o.name.startswith(("Ext_Hedge", "Ext_Flowers", "Ext_Planter", "Ext_Park")) or o.data.name in vus:
            continue
        me = o.data
        vus.add(me.name)
        noms = [s.material.name if s.material else "" for s in o.material_slots]
        if o.name.startswith("Ext_Park"):
            for p in me.polygons:
                p.use_smooth = True
            continue
        bm = bmesh.new()
        bm.from_mesh(me)
        blocs = []
        for comp in ilots(bm, lambda f: noms[f.material_index] in vert):
            vs = {v for f in comp for v in f.verts}
            mn = Vector([min(v.co[i] for v in vs) for i in range(3)])
            mx = Vector([max(v.co[i] for v in vs) for i in range(3)])
            blocs.append((mn, mx, comp[0].material_index, comp))
        bmesh.ops.delete(bm, geom=[f for *_, c in blocs for f in c], context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        for i, (mn, mx, mi, _) in enumerate(blocs):
            c, e = (mn + mx) / 2, (mx - mn) / 2
            haie = max(e.x, e.y) > 2.2 * min(e.x, e.y)
            petit = max(e) < 0.16
            res = bmesh.ops.create_icosphere(bm, subdivisions=1 if petit else 3, radius=1.0)
            for v in res["verts"]:
                d = v.co.normalized()
                if haie:  # haie : boîte aux angles ronds plutôt qu'œuf
                    m = max(abs(d.x), abs(d.y), abs(d.z))
                    d = Vector([math.copysign(min(1, abs(x) / m) ** 0.55, x) for x in d]) * 0.98
                k = 1 + 0.10 * noise.noise(d * 2.4 + Vector((i, 0, 0))) + 0.05 * noise.noise(d * 6 + Vector((0, i, 0)))
                v.co = c + Vector((d.x * e.x, d.y * e.y, d.z * e.z)) * k
            for f in {f for v in res["verts"] for f in v.link_faces}:
                f.material_index = mi
                f.smooth = True
            nb += 1
        bm.to_mesh(me)
        bm.free()
    return nb


# --- Rangement par salle -------------------------------------------------------------------------

def jointoyer(retrait=0.0135):
    """Les murs et les plafonds sont montés en caisses chanfreinées : chaque raccord autour d'une baie laissait
    une rainure. On ramène les faces planes jusqu'à l'arête vive, et on retire les chanfreins."""
    murs = {"M_Stone", "M_RedWall", "M_DarkWall", "M_ShopWall", "M_Plaster"}
    n = 0
    for o in bpy.context.scene.objects:
        if o.type != "MESH" or not (o.name.endswith("_Walls_Trim") or "Ceiling" in o.name or o.name == "Arch_WC_Walls_Tiles"):
            continue
        noms = [s.material.name if s.material else "" for s in o.material_slots]
        bm = bmesh.new()
        bm.from_mesh(o.data)
        uvl = bm.loops.layers.uv.active
        faces = [f for f in bm.faces if noms[min(f.material_index, len(noms) - 1)] in murs]
        axe = lambda f: next((i for i in range(3) if abs(f.normal[i]) > 0.9999), None)
        grandes = [f for f in faces if axe(f) is not None and f.calc_area() > 0.04]
        plans = [sorted({round(f.verts[0].co[i], 4) for f in grandes if axe(f) == i}) for i in range(3)]
        if not grandes or not all(plans):
            bm.free()
            continue
        g = set(grandes)
        uvs = []
        for f in grandes:                    # gradient des UV, pour prolonger la matière jusqu'à l'arête
            L = f.loops
            a, b1, c = L[0], L[1], L[len(L) - 1]
            uvs.append((f, a.vert.co.copy(), b1.vert.co - a.vert.co, c.vert.co - a.vert.co, *(x[uvl].uv.copy() for x in (a, b1, c))))
        ens = set(faces)
        for v in {v for f in grandes for v in f.verts} | {v for f in faces if f.calc_area() < 0.04 for v in f.verts}:
            if any(f not in ens for f in v.link_faces):
                continue
            for i in range(3):
                q = min(plans[i], key=lambda c: abs(c - v.co[i]))
                if abs(q - v.co[i]) < retrait:
                    v.co[i] = q
        for f, o0, e1, e2, u0, u1, u2 in uvs:
            f.smooth = False
            G = Matrix(((e1.dot(e1), e1.dot(e2)), (e1.dot(e2), e2.dot(e2)))).inverted()
            for l in f.loops:
                q = l.vert.co - o0
                s_, t_ = G @ Vector((q.dot(e1), q.dot(e2)))
                l[uvl].uv = u0 + (u1 - u0) * s_ + (u2 - u0) * t_
        mortes = [f for f in faces if f not in g and f.calc_area() < 2e-6]
        n += len(mortes)
        bmesh.ops.delete(bm, geom=mortes, context="FACES")
        bm.to_mesh(o.data)
        o.data.update()
        bm.free()
    return n


# --- Faces qui manquaient --------------------------------------------------------------------------

def _pan(m, mat, *pts):
    """Panneau plein, vu du côté où ses points tournent dans le sens direct."""
    m._tag_faces([m.bm.faces.new([m.bm.verts.new(p) for p in pts])], mat)


def flancs_pavillon():
    """Le Hall avance de deux mètres devant les ailes : ses flancs n'avaient pas de face extérieure, et l'on voyait
    au travers depuis les fenêtres de la Boutique. Enduit, soubassement et bandeau prolongent ceux de l'aile."""
    m = MB("Ext_Pavillon_Flancs", "01_Architecture")
    y0, y1 = -8.31, -5.93
    for s in (1, -1):
        def flanc(mat, x, za, zb, ya=y0):
            pts = [(s * x, ya, za), (s * x, y1, za), (s * x, y1, zb), (s * x, ya, zb)]
            _pan(m, mat, *(pts if s > 0 else pts[::-1]))

        def plat(mat, xa, xb, z, haut):
            pts = [(s * xa, y0, z), (s * xb, y0, z), (s * xb, y1, z), (s * xa, y1, z)]
            _pan(m, mat, *(pts if (s > 0) == haut else pts[::-1]))

        flanc("M_FacadePlaster", 8.20, 1.13, 4.90, -8.20)
        flanc("M_FacadePlaster", 8.20, 4.90, 7.01, -8.20)
        flanc("M_FacadeStoneBase", 8.25, -0.09, 1.02)
        flanc("M_Molding", 8.29, 1.02, 1.14)
        plat("M_Molding", 8.19, 8.29, 1.14, True)
        plat("M_Molding", 8.24, 8.29, 1.02, False)
        for xb, za, zb, mat in ((8.25, -0.09, 1.02, "M_FacadeStoneBase"), (8.29, 1.02, 1.14, "M_Molding")):   # retours vers la façade
            pts = [(s * 8.18, y0, za), (s * xb, y0, za), (s * xb, y0, zb), (s * 8.18, y0, zb)]
            _pan(m, mat, *(pts if s > 0 else pts[::-1]))
    m.build(remove_doubles=False)


def pilastres_aile_est():
    """Trois pilastres traversaient les fenêtres de l'aile est : ils portent maintenant le bandeau, sous chaque baie."""
    me = bpy.data.objects["Ext_Building_Shell_Roofs"].data
    M = np.array(bpy.data.objects["Ext_Building_Shell_Roofs"].matrix_world)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    monde = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    moulure = np.zeros(len(monde), bool)
    for f in me.polygons:
        if me.materials[f.material_index].name == "M_Molding":
            moulure[list(f.vertices)] = True
    neuf, _ = geometrie.ranger_pilastres(monde, moulure)
    me.vertices.foreach_set("co", ((neuf - M[:3, 3]) @ np.linalg.inv(M[:3, :3]).T).ravel())
    me.update()
    return int((np.abs(neuf - monde).max(1) > 1e-6).sum())


def pancarte_comptoir():
    """La pancarte du comptoir n'était qu'une image : vue de derrière, il n'en restait que le pied. Un panneau de bois
    la porte, deux équerres la tiennent au pied de laiton."""
    m = MB("Boutique_Pancarte_Comptoir", "04_Vegetation_Props")
    bas, haut = Vector((-18.074, 0, 1.088)), Vector((-18.210, 0, 1.632))
    pente = (haut - bas).normalized()
    n = Vector((pente.z, 0, -pente.x))                       # vers le visiteur
    a, d = bas - pente * 0.022, haut + pente * 0.010
    centre = (a + d) / 2 - n * 0.0085
    m.add_oriented_box("M_WoodDark", (centre.x, 1.0, centre.z), (0, 1, 0), pente, n, 0.92, (d - a).length, 0.014, bevel=0.003)
    dos = lambda t: a + (d - a) * t - n * 0.0150              # noqa: E731
    for y in (0.72, 1.28):
        prof = [dos(0.03), dos(0.62), Vector((-18.235, 0, 1.115)), Vector((-18.235, 0, 1.066))]
        for e, sens in ((0.007, 1), (-0.007, -1)):
            pts = [(q.x, y + e, q.z) for q in prof]
            _pan(m, "M_WoodDark", *pts[::-sens])
        for q, r in zip(prof, prof[1:] + prof[:1]):
            _pan(m, "M_WoodDark", (q.x, y + 0.007, q.z), (r.x, y + 0.007, r.z), (r.x, y - 0.007, r.z), (q.x, y - 0.007, q.z))
    m.build(remove_doubles=False)


def ranger_par_salle():
    """Une collection par salle, en plus des collections par métier : chaque objet se retrouve par le lieu."""
    cols = {k: common.get_coll(n) for k, n in {
        "hall": "10_Salle_Hall", "rouge": "11_Grande_Salle_Rouge", "expo": "12_Salle_Exposition",
        "boutique": "13_Boutique", "wc": "14_Toilettes", "ext": "20_Parvis_Jardin"}.items()}
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        c = sum(bb, Vector()) / 8
        cible = "ext"
        if not o.name.startswith(("Ext_", "FACADE_", "Statue_Ext", "Statue_Facade")):
            for k, r in SALLES.items():
                if r["x"][0] - 0.45 <= c.x <= r["x"][1] + 0.45 and r["y"][0] - 0.45 <= c.y <= r["y"][1] + 0.45:
                    cible = k
                    break
        if o.name not in cols[cible].objects:
            cols[cible].objects.link(o)


def tout():
    colliders.clear()
    rampes.clear()
    frise_hall()
    tapis_hall()
    portieres()
    rampes_rouge()
    cordons_rouge()
    vitrines_rouge()
    ecriteaux_vides()
    parquet_rouge()
    vitrine_atelier()
    chevalet()
    boutique()
    faience_wc()
    vestibule_wc()
    doubler_coques()
    plantes.tout()
    print("arbres remplacés :", jardin())
    print("chanfreins de raccord retirés :", jointoyer())
    flancs_pavillon()
    print("pilastres rangés sous les fenêtres :", pilastres_aile_est(), "sommets")
    pancarte_comptoir()
    ranger_par_salle()
    return colliders, rampes
