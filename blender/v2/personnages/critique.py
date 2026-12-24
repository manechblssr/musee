"""Archétype 1 : le critique d'art. Manteau bordeaux, écharpe ocre, menton levé, doigts pincés devant la toile."""
import numpy as np

import formes as f
import leger
from anatomie import main, peindre_main
from atelier import melanger, sculpter
from coiffure import bouclettes, branches, calotte, degrade, ecaille, lisiere, meche, meche_sur, monture, ras, toison, verres
from corps import bouton, cotes, cotes_tour, entrejambe, jambes, manche, poids_bras, poids_jambes, poids_jupe, poids_pan, poids_poignet, squelette, sur
from formes import boite, coque, creux, demi_espace, doux, ell, inter, libre, loft, miroir, moins, rides, rot, somme, tore, tube, union, unite
from regard import Ouverture, yeux
from tetes import bosse, carnation, paupieres_haut, plis_du_bas, plis_peints, poids_visage, sourcils, traits, visage

GABARIT = dict(
    crane=((0, 0.024, 1.672), (0.140, 0.168, 0.150)),
    face=[(1.306, 0, -0.100, 0.030, 0.026, 0.050), (1.330, 0, -0.096, 0.055, 0.046, 0.080), (1.370, 0, -0.082, 0.078, 0.062, 0.112),
          (1.430, 0, -0.060, 0.102, 0.083, 0.130), (1.500, 0, -0.034, 0.124, 0.104, 0.150), (1.580, 0, -0.014, 0.137, 0.118, 0.160),
          (1.680, 0, 0.000, 0.138, 0.134, 0.160), (1.760, 0, 0.010, 0.112, 0.112, 0.140)],
    oeil=(0.065, -0.090, 1.590, 0.051),
    oreille=((0.150, 0.050, 1.488), 0.064),
    cou=([(0, 0.038, 1.20), (0, 0.039, 1.30), (0, 0.035, 1.42)], [0.056, 0.058, 0.068]),
)


def appuis(g, h=0.0030):
    """La chair où le coin des paupières vient s'enfoncer quand les yeux se ferment : trop mince, il la percerait."""
    B = []
    for s in (1, -1):
        o = Ouverture(g, s)
        x, a = o.tempe[0] + 0.01, np.radians(o.fermeture() - 2)
        l = np.sqrt(1 - x * x)
        B.append(bosse(o.c + 1.09 * o.r * np.array([s * x, -l * np.cos(a), -l * np.sin(a)]), (0.017, 0.022, 0.014), h))
    return somme(*B)


def tete_henri():
    peau, sss = "#ECC2AA", "#DF8271"
    g = dict(GABARIT)
    g["volumes"] = [((0.080, -0.088, 1.525), (0.036, 0.030, 0.040)), ((0, -0.118, 1.345), (0.032, 0.024, 0.030)), ((0.060, -0.100, 1.655), (0.050, 0.026, 0.020))]
    g["arete"] = [((0, -0.112, 1.635), 0.013), ((0, -0.146, 1.592), 0.0150), ((0, -0.178, 1.548), 0.0160), ((0, -0.196, 1.512), 0.0190)]
    g["nez"] = [((0, -0.200, 1.504), (0.0230, 0.0215, 0.0200)), ((0.0215, -0.168, 1.500), (0.0155, 0.0215, 0.0150))]
    g["narines"] = [((0.0125, -0.184, 1.4840), (0.0062, 0.0105, 0.0060))]
    # il a jugé avant d'entrer : paupière tirée comme un store, œil petit et bas, poche en hamac
    g["regard"] = dict(nez=(-0.82, -0.08), tempe=(0.88, -0.03), haut=[(-0.58, 0.01), (0.0, 0.05), (0.60, 0.05)], bas=[(-0.46, -0.40), (0.10, -0.62), (0.60, -0.42)],
                       pli=(0.08, 0.36, 0.26), chair=(0.22, 0.14), fond=0.38, epais=0.078,
                       D=dict(haut=[(-0.58, -0.01), (0.0, 0.01), (0.60, -0.01)], pli=(0.06, 0.15, 0.02), bas=[(-0.46, -0.36), (0.06, -0.50), (0.60, -0.33)], tempe=(0.88, -0.08), fond=0.30))
    g["cerne"] = ("#A9736B", 0.30, 0.55)
    g["fard_joue"] = 0.04
    g["bouche"] = dict(pts=[(-0.045, 1.411), (-0.026, 1.4215), (-0.002, 1.4235), (0.024, 1.4185), (0.045, 1.398)], haut=0.0048, bas=0.0128, fard=0.55)
    g["rides"] = [([(0.040, 1.502), (0.057, 1.466), (0.066, 1.424), (0.062, 1.390)], 0.0060, 0.0052), ([(-0.041, 1.498), (-0.056, 1.468), (-0.061, 1.436)], 0.0055, 0.0036),
                  ([(0.016, 1.727), (0.046, 1.742), (0.082, 1.744), (0.108, 1.728)], 0.0052, 0.0046), ([(-0.030, 1.744), (0.020, 1.757), (0.070, 1.762)], 0.0048, 0.0030)]
    g["rides"] += plis_du_bas(g, 1, (0.15, -0.50, 0.62, 0.07, 0.0080, -0.0034), (0.34, -0.72, 0.74, 0.18, 0.0050, 0.0066))
    g["relief"] = appuis(g)
    g["rides"] += plis_du_bas(g, -1, (0.20, -0.70, 0.40, 0.08, 0.0044, 0.0028), (0.46, -0.60, 0.10, 0.06, 0.0044, 0.0020))
    nue, rep = visage(g)
    plisse = plis_peints(g, sss, 0.55)

    def plus(v, n, c):
        x, y, z = v.T
        c = plisse(v, n, c)
        phi = np.abs(np.degrees(np.arctan2(x, -(y - 0.02))))
        haut = np.interp(phi, [0, 20, 40, 70, 90, 100, 120], [1.40, 1.405, 1.425, 1.47, 1.53, 1.56, 1.50])
        ombre = doux(0.016, -0.010, z - haut) * doux(128, 104, phi) * doux(0.20, 0.10, y)
        moust = np.exp(-((z - 1.450 + 0.35 * np.abs(x)) / 0.010) ** 2) * doux(0.060, 0.034, np.abs(x)) * doux(0.003, 0.010, np.abs(x)) * (y < -0.09)
        return melanger(c, "#8E6A5A", np.clip(ombre * 0.40 + moust * 0.32, 0, 0.6))

    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#B9675B", plus=plus), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#7E8D96", t_iris=0.35, pupille=0.44, vers=(-2, -3))
    P += paupieres_haut(g, peau, sss)
    chev, argent = "#6E5D52", "#A9A6A6"
    P += sourcils(rep["lisse"], [(0.027, 1.664), (0.050, 1.684), (0.074, 1.708), (0.083, 1.713), (0.090, 1.704), (0.116, 1.662)], [0.0090, 0.0120, 0.0145, 0.0140, 0.0125, 0.0045], chev,
                  D=[(0.024, 1.656), (0.045, 1.659), (0.066, 1.662), (0.084, 1.664), (0.100, 1.663), (0.121, 1.656)])

    def gris(v, n, c):
        x, y, z = v.T
        m = doux(1.72, 1.62, z + 0.10 * np.maximum(0, -y)) * doux(0.07, 0.11, np.abs(x))
        return melanger(c, argent, m * 0.9)

    # tempes argentées lissées vers l'arrière, haute vague roulée sur le dessus
    zl = lisiere((0, 0.02, 0), [(0, 1.772), (35, 1.760), (52, 1.722), (62, 1.650), (74, 1.590), (92, 1.560), (108, 1.515), (135, 1.440), (180, 1.425)])
    base = calotte(ell((0, 0.030, 1.672), (0.151, 0.181, 0.158)), zl)
    vague = union(ell((0, -0.052, 1.828), (0.120, 0.090, 0.088)), ell((0, 0.045, 1.820), (0.130, 0.115, 0.092)), ell((0, 0.125, 1.750), (0.124, 0.078, 0.105)), k=0.05)
    M = [vague]
    for i, x0 in enumerate(np.linspace(-0.118, 0.118, 9)):
        e, b = 0.010 * np.sin(i * 2.1), abs(x0) / 0.118
        M.append(meche_sur(vague, [(x0 * 0.92, -0.118 + 0.035 * b, 1.768 - 0.012 * b), (x0 * 1.02, -0.150 + 0.05 * b, 1.828 + e - 0.02 * b), (x0 + 0.012, -0.090, 1.920 + e - 0.05 * b), (x0 + 0.020, 0.010, 1.935 - 0.05 * b),
                                   (x0 + 0.014, 0.105, 1.890 - 0.05 * b), (x0, 0.180, 1.790 - 0.02 * b), (x0 * 0.92, 0.200, 1.690)],
                           [0.011, 0.022, 0.024, 0.023, 0.022, 0.019, 0.006], h=0.002, epais=0.62, sillons=(6, 0.0028)))
    cote = ell((0, 0.034, 1.665), (0.156, 0.186, 0.160))
    for s in (1, -1):
        for y0, z0, z1, dz, w, li in ((-0.064, 1.722, 1.690, 0.0, 0.030, 0), (-0.056, 1.668, 1.628, 0.0, 0.031, 0), (-0.020, 1.612, 1.566, 0.034, 0.030, 1), (0.030, 1.556, 1.510, 0.040, 0.026, 1)):
            fin = [(s * 0.055, 0.215, z1 - 0.006)] if not li else [(s * 0.100, 0.236, z1 + dz * 0.35), (s * 0.104, 0.262, z1 + dz * 1.4)]
            M.append(meche_sur(cote, [(s * 0.13, y0, z0), (s * 0.15, y0 + 0.055, z0 - 0.002), (s * 0.145, 0.10 + y0 * 0.3, (z0 + z1) / 2 - 0.004), (s * 0.110, 0.182, z1)] + fin,
                               [w * 0.35, w, w * 1.08, w * 0.95] + ([w * 0.2] if not li else [w * 0.62, w * 0.08]), h=0.001, epais=0.5, sillons=(6, 0.0026), libres=2 if li else 0))
    P.append(sculpter("cheveux", union(base, union(*M, k=0.006), k=0.010), 0.0024, chev, "cheveux", peindre=gris, budget=2600, tete=True))
    # barbiche en pointe, collier court le long de la mâchoire
    lev = tube(rep["bouche"], [0.012, 0.017, 0.019, 0.017, 0.012])
    collier = toison(rep["lisse"], lisiere((0, 0.02, 0), [(0, 1.392), (22, 1.394), (36, 1.400), (60, 1.430), (84, 1.490), (97, 1.560), (112, 1.555), (180, 1.4)]),
                     lisiere((0, 0.02, 0), [(0, 1.2), (60, 1.25), (92, 1.42), (112, 1.53), (180, 1.5)]), 0.0050, sauf=lev)
    b = union(meche([(0, -0.140, 1.388), (0, -0.158, 1.345), (0, -0.152, 1.298), (0.005, -0.132, 1.258)], [0.020, 0.040, 0.030, 0.005], epais=0.85, haut=(0, -1, 0), sillons=(11, 0.0032)),
              miroir(meche([(0.030, -0.132, 1.385), (0.046, -0.124, 1.345), (0.034, -0.120, 1.292)], [0.010, 0.024, 0.004], haut=(0.5, -1, 0))), k=0.010)
    P.append(sculpter("barbe", union(collier, b, k=0.012), 0.0018, chev, "cheveux", os=poids_visage(g, rep), budget=700, tete=True))
    P += lunettes(rep["lisse"], g, bas=0.002, demi=(0.054, 0.053))
    return P, g


def levres_foncees(g, rep, dessus, dessous):
    """Lèvres d'une peau foncée : celle du haut plus sombre que la peau, celle du bas à peine plus rosée ; peintes jusqu'à leur pied, sans liseré."""
    b, k = rep["bouche"], g["bouche"]
    b = b[np.argsort(b[:, 0])]

    def fn(v, c):
        x, y, z = v.T
        t = (x - b[0, 0]) / (b[-1, 0] - b[0, 0]) * 2 - 1
        fin = 0.35 + 0.65 * np.clip(1 - np.abs(t) ** 3, 0, 1)
        dz, ici = z - np.interp(x, b[:, 0], b[:, 2]), (np.abs(t) < 1) * (y < np.interp(x, b[:, 0], b[:, 1]) + 0.004)
        c = melanger(c, dessus, doux(1.25, 0.95, dz / (k["haut"] * 1.75 * fin)) * (dz > 0) * ici * 0.85)
        return melanger(c, dessous, doux(1.25, 0.95, -dz / (k["bas"] * 1.75 * fin)) * (dz <= 0) * ici * 0.85)

    return fn


def tete_samuel():
    peau, sss, chev = "#6B3F28", "#8E3C26", "#1F1B1D"
    g = dict(GABARIT)
    g["face"] = [(1.312, 0, -0.098, 0.034, 0.030, 0.050), (1.336, 0, -0.094, 0.060, 0.048, 0.080), (1.376, 0, -0.080, 0.084, 0.064, 0.112), (1.430, 0, -0.058, 0.104, 0.084, 0.130),
                 (1.500, 0, -0.034, 0.122, 0.104, 0.150), (1.580, 0, -0.014, 0.137, 0.118, 0.160), (1.680, 0, 0.000, 0.138, 0.134, 0.160), (1.760, 0, 0.010, 0.112, 0.112, 0.140)]
    g["volumes"] = [((0.094, -0.082, 1.528), (0.034, 0.034, 0.026)), ((0, -0.116, 1.350), (0.034, 0.026, 0.030)), ((0.060, -0.100, 1.655), (0.052, 0.028, 0.020))]
    g["arete"] = [((0, -0.112, 1.635), 0.0145), ((0, -0.140, 1.592), 0.0155), ((0, -0.162, 1.552), 0.0175), ((0, -0.176, 1.520), 0.0220)]
    g["nez"] = [((0, -0.180, 1.512), (0.0270, 0.0225, 0.0205)), ((0.0290, -0.156, 1.506), (0.0190, 0.0225, 0.0165))]
    g["narines"] = [((0.0170, -0.170, 1.4905), (0.0080, 0.0105, 0.0060))]
    # il vérifie : l'œil est long, serré des deux côtés sur un grand iris ambré
    g["regard"] = dict(nez=(-0.88, -0.10), tempe=(0.90, 0.08), haut=[(-0.52, 0.24), (-0.05, 0.36), (0.50, 0.29)], bas=[(-0.46, -0.24), (0.10, -0.27), (0.62, -0.13)],
                       pli=(0.03, 0.13, 0.11), chair=(0.23, 0.15), fond=0.28, epais=0.078, D=dict(pli=(0.03, 0.10, 0.08), bas=[(-0.46, -0.25), (0.10, -0.30), (0.62, -0.17)]))
    g["fard_joue"] = 0.06
    g["bouche"] = dict(pts=[(-0.052, 1.415), (-0.030, 1.4215), (-0.009, 1.4195), (0.012, 1.4210), (0.034, 1.4270), (0.052, 1.4235)], haut=0.0135, bas=0.0170, fard=0.55, avance=0.004, k=0.010, retrait=0.006)
    g["rides"] = [([(0.045, 1.498), (0.063, 1.466), (0.070, 1.432)], 0.0062, 0.0040), ([(-0.045, 1.496), (-0.062, 1.460), (-0.069, 1.412)], 0.0065, 0.0046),
                  ([(0.0130, 1.632), (0.0112, 1.648), (0.0135, 1.666)], 0.0060, 0.0022), ([(-0.0120, 1.634), (-0.0105, 1.646), (-0.0118, 1.658)], 0.0060, 0.0014)]
    g["relief"] = appuis(g)
    g["rides"] += plis_du_bas(g, 1, (0.16, -0.45, 0.62, 0.03, 0.0052, 0.0022)) + plis_du_bas(g, -1, (0.18, -0.45, 0.50, 0.03, 0.0052, 0.0018))
    nue, rep = visage(g)
    zl = lisiere((0, 0.02, 0), [(0, 1.752), (38, 1.744), (52, 1.720), (60, 1.660), (72, 1.610), (88, 1.590), (104, 1.545), (135, 1.480), (180, 1.455)])
    fondu = degrade(zl, 0.078, chev, 1.0)
    plisse = plis_peints(g, sss, 0.40)
    haute = levres_foncees(g, rep, "#43231A", "#653528")

    def plus(v, n, c):
        x, y, z = v.T
        phi = np.abs(np.degrees(np.arctan2(x, -(y - 0.02))))
        c = plisse(v, n, c)
        ombre = doux(0.012, -0.008, z - np.interp(phi, [0, 25, 45, 75, 95, 110], [1.40, 1.405, 1.425, 1.49, 1.555, 1.50])) * doux(122, 100, phi) * doux(0.16, 0.08, y)
        c = melanger(c, chev, ombre * 0.30)
        tour = np.hypot(x / 0.074, (z - 1.4205) / 0.040)                               # la barbe commence au ras des lèvres
        c = melanger(c, chev, doux(1.25, 1.0, tour) * (y < -0.10) * 0.55)
        return fondu(v, n, haute(v, c))

    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#6B3F28", plus=plus), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#7A4A22", t_iris=0.53, pupille=0.42, vers=(-2, 0), blanc="#EBE0CE", lueur=0.35)
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.022, 1.646), (0.052, 1.6495), (0.086, 1.653), (0.119, 1.656)], [0.0122, 0.0128, 0.0128, 0.0116], chev, D=[(0.020, 1.643), (0.052, 1.6435), (0.086, 1.644), (0.119, 1.644)], epais=0.58, avance=0.0055, sillons=(7, 0.0009))
    # coupe haute, vivante : elle s'évase à peine, penche vers l'arrière, et son sommet bombé garde des creux de boucles
    bloc = union(f.loft([(1.600, 0, 0.026, 0.132, 0.118, 0.162), (1.700, 0, 0.026, 0.139, 0.131, 0.168), (1.760, 0, 0.027, 0.143, 0.140, 0.173), (1.835, 0, 0.033, 0.147, 0.146, 0.180), (1.895, 0, 0.038, 0.140, 0.140, 0.174)], expo=2.35, rond=0.034),
                 ell((-0.030, -0.030, 1.880), (0.098, 0.096, 0.072)), ell((0.046, 0.030, 1.886), (0.092, 0.110, 0.074)), ell((-0.034, 0.105, 1.868), (0.092, 0.088, 0.070)), k=0.040)
    ondule = lambda P: 0.0042 * np.sin(P[:, 0] * 41 + 1.3 * np.sin(P[:, 1] * 33)) * np.sin(P[:, 1] * 37 + 1.1 * np.sin(P[:, 2] * 45)) * doux(1.700, 1.800, P[:, 2])
    coif = union(ras(rep["lisse"], lisiere((0, 0.02, 0), [(0, 1.758), (40, 1.748), (55, 1.722), (75, 1.690), (110, 1.660), (180, 1.640)]), 0.006), inter(bloc, libre(lambda P: (lisiere((0, 0.02, 0), [(0, 1.752), (42, 1.744), (56, 1.720), (75, 1.690), (110, 1.655), (180, 1.635)])(P) - P[:, 2]) * 0.8), k=0.010), k=0.006)
    P.append(sculpter("cheveux", f.relief(coif, somme(ondule, bouclettes(0.0250, 0.0034), bouclettes(0.0110, 0.0022))), 0.0024, chev, "laine", budget=1700, tete=True))
    # bouc géométrique, relié aux pattes par un trait fin
    lev = tube(rep["bouche"], [0.018, 0.024, 0.026, 0.024, 0.018])
    phi = lambda pts: lisiere((0, 0.02, 0), pts)
    tour = toison(rep["lisse"], phi([(0, 1.463), (14, 1.462), (24, 1.440), (31, 1.400), (40, 1.392), (60, 1.404), (80, 1.462), (91, 1.525), (99, 1.553), (110, 1.545), (180, 1.4)]),
                  phi([(0, 1.2), (30, 1.2), (44, 1.330), (62, 1.366), (80, 1.430), (90, 1.495), (99, 1.532), (112, 1.56), (180, 1.7)]), 0.0050, k=0.004, sauf=lev, grain=0.0)
    pointe = ell((0, -0.128, 1.338), (0.046, 0.030, 0.034))
    P.append(sculpter("barbe", f.relief(union(tour, pointe, k=0.014), bouclettes(0.0095, 0.0012)), 0.0018, chev, "laine", os=poids_visage(g, rep), budget=620, tete=True))
    P += lunettes(rep["lisse"], g, demi=(0.055, 0.050), ecart=0.076)
    return P, g


def tete_kenji():
    peau, sss, chev = "#E2BE9A", "#CB7A59", "#1C2029"
    g = dict(GABARIT, oeil=(0.0675, -0.090, 1.590, 0.050))
    g["face"] = [(1.300, 0, -0.100, 0.026, 0.024, 0.050), (1.326, 0, -0.098, 0.050, 0.042, 0.080), (1.370, 0, -0.084, 0.076, 0.060, 0.112), (1.430, 0, -0.060, 0.102, 0.084, 0.130),
                 (1.500, 0, -0.034, 0.122, 0.104, 0.150), (1.580, 0, -0.014, 0.134, 0.118, 0.160), (1.680, 0, 0.000, 0.136, 0.134, 0.160), (1.760, 0, 0.010, 0.112, 0.112, 0.140)]
    g["volumes"] = [((0.078, -0.090, 1.520), (0.038, 0.032, 0.038)), ((0, -0.116, 1.342), (0.028, 0.022, 0.030))]
    g["arete"] = [((0, -0.112, 1.628), 0.0105), ((0, -0.132, 1.590), 0.0120), ((0, -0.154, 1.550), 0.0135), ((0, -0.172, 1.520), 0.0160)]
    g["nez"] = [((0, -0.176, 1.513), (0.0190, 0.0180, 0.0165)), ((0.0175, -0.154, 1.509), (0.0125, 0.0180, 0.0125))]
    g["narines"] = [((0.0100, -0.166, 1.4970), (0.0050, 0.0085, 0.0045))]
    # une blague qu'il garde pour lui : tout se passe du côté gauche, la commissure pousse la joue, la joue pousse l'œil
    g["regard"] = dict(nez=(-0.76, -0.13), tempe=(0.81, 0.05), haut=[(-0.50, 0.12), (-0.24, 0.23), (0.34, 0.19)], bas=[(-0.44, -0.32), (0.06, -0.33), (0.54, -0.17)],
                       pli=(0.0, 0.0, 0.0), epais=0.078, chair=(0.20, 0.16), fond=0.0, D=dict(bas=[(-0.44, -0.38), (0.12, -0.47), (0.60, -0.31)], tempe=(0.86, 0.04)))
    g["fard_joue"] = 0.05
    g["bouche"] = dict(pts=[(-0.054, 1.4250), (-0.030, 1.4232), (0.002, 1.4185), (0.032, 1.4265), (0.058, 1.4500)], haut=0.0055, bas=0.0088, fard=0.45, avance=0.001)
    g["rides"] = [([(0.060, 1.478), (0.074, 1.456), (0.071, 1.430)], 0.0056, 0.0044)] + plis_du_bas(g, 1, (0.15, -0.40, 0.66, 0.02, 0.0060, -0.0016), (0.29, -0.34, 0.74, 0.04, 0.0044, 0.0024))
    g["relief"] = somme(bosse((0.082, -0.112, 1.510), (0.030, 0.040, 0.026), 0.0060), appuis(g))
    nue, rep = visage(g)
    zl = lisiere((0, 0.02, 0), [(0, 1.752), (40, 1.742), (54, 1.710), (62, 1.650), (74, 1.600), (92, 1.580), (108, 1.535), (135, 1.470), (180, 1.445)])
    rase, plisse = degrade(zl, 0.130, chev, 0.95), plis_peints(g, sss, 0.40)

    def plus(v, n, c):                                                                    # un grain de beauté au-dessus de la commissure qui sourit
        return melanger(rase(v, n, plisse(v, n, c)), "#5A3526", doux(0.0034, 0.0022, np.hypot(v[:, 0] - 0.040, v[:, 2] - 1.4500)) * (v[:, 1] < -0.08) * 0.85)

    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#C98468", plus=plus), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#6B4B39", t_iris=0.43, pupille=0.45, vers=(-2, 1), lueur=0.65)
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.040, 1.689), (0.062, 1.702), (0.086, 1.710), (0.108, 1.708)], [0.0082, 0.0082, 0.0064, 0.0030], chev, D=[(0.036, 1.658), (0.058, 1.661), (0.082, 1.661), (0.102, 1.658)], epais=0.55, avance=0.004)
    # nuque rasée ; grande lame lisse partie de la raie gauche, qui balaie le front et tombe en pointes devant l'œil droit
    casque = union(ell((-0.010, 0.020, 1.742), (0.156, 0.178, 0.124)), ell((-0.050, -0.040, 1.780), (0.120, 0.130, 0.090)), k=0.05)
    dessous = lisiere((0, 0.02, 0), [(-180, 1.660), (-140, 1.665), (-110, 1.680), (-85, 1.700), (-60, 1.720), (-30, 1.752), (0, 1.768), (30, 1.778), (52, 1.770), (75, 1.735), (110, 1.700), (150, 1.668), (180, 1.660)])
    masse = calotte(casque, dessous, k=0.010)
    M = [masse]
    # les mèches partent serrées, se chevauchent, puis rentrent vers la joue ; une fine s'échappe devant l'œil
    lames = [((0.100, 0.030, 1.822), (0.045, -0.070, 1.866), (-0.032, -0.143, 1.824), (-0.094, -0.180, 1.742), (-0.132, -0.196, 1.654), (-0.142, -0.194, 1.576), (-0.128, -0.186, 1.520), 0.040),
             ((0.095, 0.060, 1.830), (0.036, -0.045, 1.882), (-0.056, -0.122, 1.844), (-0.126, -0.164, 1.760), (-0.164, -0.182, 1.668), (-0.174, -0.178, 1.592), (-0.162, -0.170, 1.545), 0.040),
             ((0.070, 0.100, 1.834), (0.006, 0.005, 1.890), (-0.090, -0.080, 1.852), (-0.155, -0.128, 1.774), (-0.190, -0.148, 1.690), (-0.199, -0.144, 1.622), (-0.188, -0.136, 1.576), 0.040),
             ((0.030, 0.130, 1.824), (-0.044, 0.050, 1.876), (-0.124, -0.025, 1.836), (-0.174, -0.070, 1.768), (-0.199, -0.096, 1.700), (-0.204, -0.098, 1.646), (-0.196, -0.094, 1.606), 0.038),
             ((0.072, -0.030, 1.846), (0.018, -0.118, 1.846), (-0.034, -0.166, 1.784), (-0.068, -0.186, 1.704), (-0.086, -0.194, 1.640), (-0.089, -0.193, 1.596), (-0.081, -0.190, 1.566), 0.017)]
    for i, (*pts, w) in enumerate(lames):
        M.append(meche(list(pts), [w * 0.5, w, w * 1.12, w * 1.02, w * 0.78, w * 0.44, w * 0.06], epais=0.46, haut=(-0.5, -0.5, 0.7), sillons=(9 + i % 2 * 2, 0.0018)))
    for x0, y0, x1, y1, z1 in ((0.080, 0.080, 0.130, 0.140, 1.700), (0.040, 0.110, 0.070, 0.190, 1.690), (-0.010, 0.120, 0.0, 0.205, 1.688), (-0.060, 0.110, -0.075, 0.190, 1.690), (-0.100, 0.080, -0.135, 0.130, 1.700)):
        M.append(meche_sur(casque, [(x0, y0, 1.860), ((x0 + x1) / 2, (y0 + y1) / 2 + 0.02, 1.820), (x1, y1, 1.760), (x1 * 0.98, y1 * 0.98, z1)], [0.016, 0.036, 0.036, 0.012], h=0.001, epais=0.4, sillons=(8, 0.0018)))
    P.append(sculpter("cheveux", union(*M, k=0.012), 0.0024, chev, "cheveux", budget=2200, tete=True))
    P += lunettes(rep["lisse"], g, bas=0.040, demi=(0.053, 0.027))
    return P, g


def lunettes(peau, g, bas=0.0, demi=(0.054, 0.050), ecart=0.074):
    """Monture d'écaille : le pont repose sur l'arête du nez, les branches suivent la tempe et passent sur l'oreille. `bas` : de combien elle a glissé."""
    R = rot("x", 10)
    z, pont = 1.580 - bas, 0.014 if bas < 0.02 else 0.010
    nez = union(peau, tube([p for p, _ in g["arete"]], [r for _, r in g["arete"]]), k=0.022)
    y = f.poser(nez, 0, z + pont + 0.006)[0][1] - 0.0006
    c = [np.array([s * ecart, y, z]) for s in (-1, 1)]
    br = branches(peau, (ecart + demi[0], y + 0.002, z + demi[1] * 0.42), g["oreille"])
    G = monture(c, demi, 0.0056, R, rond=min(0.018, demi[1] * 0.55), prof=0.0066, pont_z=pont, branches=br, r_br=0.0040, h_br=0.0078)
    return [sculpter("lunettes", G, 0.0015, "#5A2E14", "plastique", peindre=ecaille, budget=900, dense=0.8, tete=True),
            verres([(p, R[:, 0] * (demi[0] - 0.003), R[:, 2] * (demi[1] - 0.003), 5.0, False) for p in c])]


# --- corps ------------------------------------------------------------------

ECHELLE = 1.0
SANS_FOULE = ("bouton", "mors", "pages")
ENCRE, BORDEAUX, OCRE, ARDOISE = "#221B22", "#6E2438", "#D9A63A", "#3E4A56"


def corps():
    j = squelette(bassin=0.82, taille=0.93, cou=(0, 0.015, 1.432), epaule=(0.148, 0.012, 1.222), hanche=(0.062, 0.0, 0.79), genou=(0.068, -0.012, 0.47), cheville=(0.070, 0.012, 0.10), bras=0.285, avant=0.255)
    P = []
    S = [(1.312, 0, 0.018, 0.058, 0.052, 0.056), (1.272, 0, 0.014, 0.112, 0.068, 0.074), (1.222, 0, 0.010, 0.150, 0.088, 0.090), (1.12, 0, 0.004, 0.150, 0.106, 0.098), (1.00, 0, 0.0, 0.134, 0.104, 0.090),
         (0.90, 0, 0.0, 0.124, 0.100, 0.088), (0.80, 0, 0.0, 0.138, 0.110, 0.104), (0.65, 0, 0.004, 0.160, 0.126, 0.128), (0.50, 0, 0.010, 0.178, 0.138, 0.152), (0.34, 0, 0.018, 0.194, 0.148, 0.176)]
    plein = loft(S, expo=2.25, rond=0.012)
    ouvre = lambda z: np.interp(z, [0.34, 0.40, 0.50, 0.60, 0.70, 0.76, 0.80], [146, 122, 88, 58, 30, 12, 0])
    fente = lambda z: np.interp(z, [0.34, 0.60, 0.70, 0.72], [7, 3.5, 1.5, 0])

    def basques(P):
        phi = np.degrees(np.arctan2(P[:, 0], -(P[:, 1] - 0.006)))
        r = np.sqrt(P[:, 0] ** 2 + (P[:, 1] - 0.006) ** 2)
        a = np.abs(phi)
        d1 = np.where(P[:, 2] < 0.80, (a - ouvre(P[:, 2])) * 0.01745 * r, 0.05 + P[:, 2] - 0.80)
        d2 = np.where(P[:, 2] < 0.72, (180 - a - fente(P[:, 2])) * 0.01745 * r, 0.05 + P[:, 2] - 0.72)
        return np.minimum(d1, d2) * 0.7

    dedans = inter(f.gonfler(plein, -0.011), demi_espace((0, 0, 0.815), (0, 0, 1)), k=0.01)
    dedans = union(dedans, boite((0, 0.02, 0.33), (0.3, 0.3, 0.02)))
    manteau = moins(moins(plein, dedans, k=0.004), libre(basques), k=0.007)
    bord = [creux([(-0.034, -0.12, 1.24), (-0.036, -0.12, 1.05), (-0.036, -0.12, 0.90), (-0.022, -0.12, 0.79)], 0.0045, 0.0045, fin=None),
            creux([(0, 0.12, 1.27), (0, 0.10, 1.0), (0, 0.10, 0.85), (0, 0.13, 0.70)], 0.0035, 0.0030, fin=None),
            miroir_creux([(0.075, 0.12, 1.24), (0.085, 0.10, 1.05), (0.088, 0.095, 0.90), (0.105, 0.125, 0.72)], 0.003, 0.0022),
            rides((0.10, -0.06, 0.90), (0.35, 0, 1), 0.07, 0.0045, 0.030), rides((-0.10, -0.06, 0.90), (-0.35, 0, 1), 0.07, 0.0045, 0.030),
            rides((0.13, -0.05, 1.14), (0.9, 0, 0.6), 0.055, 0.0040, 0.028), rides((-0.13, -0.05, 1.14), (-0.9, 0, 0.6), 0.055, 0.0040, 0.028),
            rides((0, 0.10, 0.92), (0, 0, 1), 0.07, 0.0035, 0.032)]
    manteau = f.relief(manteau, somme(*bord))

    def doublure(v, n, c):
        o = v[:, :2] - [0, 0.006]
        dd = (n[:, :2] * o).sum(1) / (np.linalg.norm(o, axis=1) + 1e-9)
        return melanger(c, "#3B1420", doux(-0.1, -0.5, dd) * (v[:, 2] < 0.80) * 0.85)

    P.append(sculpter("manteau", manteau, 0.0036, BORDEAUX, "laine", peindre=doublure, budget=3000, os=poids_jupe(j, 0.62)))
    # col montant à pointes, resserré sur la nuque, qui se détend en un pli vers le haut
    col = loft([(1.262, 0, 0.016, 0.082, 0.074, 0.076), (1.312, 0, 0.016, 0.090, 0.088, 0.083), (1.352, 0, 0.018, 0.100, 0.105, 0.093), (1.392, 0, 0.019, 0.115, 0.126, 0.104), (1.43, 0, 0.020, 0.121, 0.138, 0.108)], rond=0.004)
    col = f.relief(coque(col, 0.0085), somme(rides((0.085, 0.03, 1.335), (0.3, 0.4, 1), 0.050, 0.0035, 0.026), rides((-0.085, 0.03, 1.335), (-0.3, 0.4, 1), 0.050, 0.0035, 0.026)))

    def pointes(P):
        phi = np.abs(np.degrees(np.arctan2(P[:, 0], -(P[:, 1] - 0.016))))
        haut = np.interp(phi, [0, 18, 34, 60, 100, 180], [1.36, 1.392, 1.408, 1.386, 1.378, 1.388])
        v = np.interp(P[:, 2], [1.26, 1.30, 1.40], [2, 10, 21])
        return -np.minimum((haut - P[:, 2]) * 0.9, (phi - v) * 0.01745 * 0.09)

    P.append(sculpter("col", inter(col, libre(pointes), k=0.0055), 0.0024, BORDEAUX, "laine", os="torse", budget=520))
    roule = f.relief(tube([(0, 0.016, 1.24), (0, 0.018, 1.30), (0, 0.021, 1.362)], [0.0665, 0.0660, 0.0680], n=5), cotes_tour(46, 0.0022, (0, 0.02)))
    P.append(sculpter("roule", inter(roule, demi_espace((0, 0.03, 1.352), (0, -0.12, 1)), k=0.008), 0.0026, "#2B343D", "laine", os="torse", budget=240, dense=0.7))
    for i, z in enumerate((1.090, 0.985, 0.880)):
        p, n = sur(manteau, 0.006, z)
        P.append(sculpter(f"bouton{i}", bouton(p, n, 0.0125), 0.0011, "#3A1420", "plastique", os="torse" if i < 2 else "bassin", dense=0.7, bas=leger.pastille(p, n, 0.0125, 0.0042, 12)))
    for c in "GD":
        m = manche(j, c, [0.062, 0.056, 0.050, 0.047, 0.049])
        u2 = unite(j["main" + c] - j["avant" + c])
        w = j["main" + c]
        m = union(m, inter(tube([w - u2 * 0.060, w + u2 * 0.004], [0.0505, 0.0530], n=3), demi_espace(w, u2), demi_espace(w - u2 * 0.056, -u2), k=0.004), k=0.002)
        m = moins(m, tube([w - u2 * 0.010, w + u2 * 0.05], [0.041, 0.044], n=3), k=0.004)
        P.append(sculpter("manche" + c, m, 0.0028, BORDEAUX, "laine", os=poids_bras(j, c), budget=950))
    # écharpe : deux tours souples, un long pan frangé dans le dos, depuis l'épaule gauche
    maille = cotes((0, 0, 1), 0.0085, 0.0011)
    t1 = tube([(0.02, -0.112, 1.232), (0.095, -0.060, 1.268), (0.118, 0.030, 1.290), (0.055, 0.108, 1.300), (-0.045, 0.108, 1.298), (-0.115, 0.032, 1.282), (-0.096, -0.058, 1.256), (-0.02, -0.110, 1.222), (0.05, -0.104, 1.212)],
              [(0.040, 0.021)] * 9, haut=[(0.1, -1, 0.5), (0.8, -0.6, 0.5), (1, 0.1, 0.5), (0.5, 0.9, 0.5), (-0.5, 0.9, 0.5), (-1, 0.1, 0.5), (-0.8, -0.6, 0.5), (-0.1, -1, 0.4), (0.4, -1, 0.3)], n=33, sillons=(7, 0.0055, 0))
    t2 = tube([(-0.075, -0.082, 1.208), (0.0, -0.118, 1.192), (0.078, -0.092, 1.222), (0.128, -0.018, 1.262), (0.118, 0.060, 1.278), (0.090, 0.104, 1.262)],
              [(0.020, 0.012), (0.042, 0.020), (0.044, 0.021), (0.046, 0.020), (0.046, 0.018), (0.044, 0.014)], haut=[(-0.5, -1, 0.2), (0, -1, 0.3), (0.6, -0.8, 0.5), (1, -0.1, 0.7), (0.7, 0.6, 0.7), (0.4, 1, 0.3)], n=25, sillons=(7, 0.0050, 0))
    tours = union(t1, t2, k=0.006)
    # le nœud, un peu à gauche, et le bout court qui en tombe devant
    noeud = tube([(0.018, -0.136, 1.226), (0.030, -0.156, 1.206), (0.040, -0.156, 1.180), (0.040, -0.134, 1.164)], [(0.026, 0.011), (0.031, 0.013), (0.030, 0.013), (0.024, 0.010)], haut=[(0, -0.5, 1), (0, -1, 0.4), (0, -1, -0.3), (0, -0.7, -1)], n=17, sillons=(6, 0.0040, 0))
    devant = tube([(0.036, -0.138, 1.182), (0.046, -0.137, 1.135), (0.053, -0.124, 1.065), (0.057, -0.116, 0.985), (0.060, -0.114, 0.930)], [(0.022, 0.012), (0.031, 0.0100), (0.037, 0.0088), (0.040, 0.0085), (0.041, 0.0085)], haut=(0.12, -1, 0), n=25, bout=0.005)
    devant = f.relief(devant, somme(cotes((1, 0, 0), 0.0105, 0.0014, centre=(0.05, 0, 0)), rides((0.05, -0.13, 1.06), (0.35, 0, 1), 0.10, 0.0032, 0.050)))
    franges = union(*[tube([(0.060 + dx, -0.114, 0.932), (0.060 + dx * 1.03, -0.116 - 0.002 * np.sin(dx * 300), 0.912), (0.060 + dx * 1.07 + 0.002 * np.sin(dx * 500), -0.117, 0.888)], [0.0040, 0.0044, 0.0025]) for dx in np.linspace(-0.036, 0.036, 9)], k=0.002)
    tours = union(tours, noeud, ell((0.030, -0.134, 1.194), (0.030, 0.024, 0.030)), union(devant, franges, k=0.004), k=0.005)
    pan = tube([(0.092, 0.070, 1.284), (0.094, 0.118, 1.235), (0.098, 0.128, 1.10), (0.104, 0.130, 0.92), (0.110, 0.152, 0.74), (0.116, 0.182, 0.56), (0.118, 0.196, 0.47)],
               [(0.040, 0.014), (0.045, 0.012), (0.047, 0.0095), (0.048, 0.009), (0.050, 0.009), (0.051, 0.009), (0.051, 0.009)], haut=[(0, 0.5, 1), (0, 1, 0.5), (0, 1, 0), (0, 1, 0), (0, 1, 0), (0, 1, 0.05), (0, 1, 0.05)], n=31, bout=0.006)
    pan = f.relief(pan, somme(cotes((1, 0, 0), 0.0105, 0.0016, centre=(0.1, 0, 0)), rides((0.10, 0.12, 0.95), (0.3, 0, 1), 0.12, 0.004, 0.07)))
    fr = union(*[tube([(0.118 + dx, 0.196, 0.472), (0.118 + dx * 1.03, 0.199 + 0.003 * np.sin(dx * 300), 0.448), (0.118 + dx * 1.06 + 0.002 * np.sin(dx * 500), 0.202, 0.420)], [0.0042, 0.0046, 0.0026]) for dx in np.linspace(-0.045, 0.045, 11)], k=0.002)

    def laine(v, n, c):
        return c * (0.94 + 0.10 * np.sin(v[:, 2] * 900 + 2 * np.sin(v[:, 0] * 500)) ** 2)[:, None]

    P.append(sculpter("echarpe", f.relief(tours, maille), 0.0026, OCRE, "laine", os="torse", budget=1650, peindre=laine))
    P.append(sculpter("pan", union(pan, fr, k=0.004), 0.0024, OCRE, "laine", os=poids_pan(1.27, 1.12), budget=760, peindre=laine))
    # pantalon fuselé, chevilles nues, mocassins pointus vernis
    pant = jambes(j, [0.060, 0.064, 0.048, 0.041, 0.037], bas=0.150, taille=[(0.84, 0, 0, 0.106, 0.084, 0.078), (0.80, 0, 0, 0.110, 0.084, 0.084), (0.76, 0, 0, 0.100, 0.074, 0.080), (0.725, 0, 0, 0.060, 0.045, 0.055)], pli=0.0022)
    P.append(sculpter("pantalon", pant, 0.0034, ARDOISE, "tissu", os=poids_jambes(j, entre=entrejambe(pant, j)), budget=1300, bornes=((-0.20, -0.16, 0.13), (0.20, 0.16, 0.86))))
    # chevilles nues : malléoles (celle du dedans plus haute), tendon d'Achille détaché derrière
    chev = tube([(0.070, 0.012, 0.19), (0.070, 0.013, 0.135), (0.070, 0.014, 0.105), (0.070, 0.006, 0.05)], [0.0275, 0.0235, 0.0245, 0.034])
    chev = union(chev, ell((0.0935, 0.014, 0.110), (0.0085, 0.0110, 0.0120)), ell((0.0475, 0.009, 0.116), (0.0085, 0.0115, 0.0125)), tube([(0.070, 0.036, 0.180), (0.070, 0.0365, 0.130), (0.070, 0.040, 0.085)], [0.0095, 0.0075, 0.0105]), k=0.010)
    chev = miroir(chev)
    P.append(sculpter("chevilles", chev, 0.0028, "#FFFFFF", "peau", os=poids_jambes(j), budget=220, chair=True))
    P += mocassins(j)
    # mains : la droite pince une idée, la gauche serre le catalogue
    P += mains(j)
    P += catalogue(j)
    for p in P:
        p.cache = "corps" if p.nom in ("manteau", "col", "roule", "echarpe", "pantalon") else None
    return P, j


def miroir_creux(pts, larg, prof):
    a = creux(pts, larg, prof, fin=None)
    b = creux([(-x, y, z) for x, y, z in pts], larg, prof, fin=None)
    return somme(a, b)


def mocassins(j):
    x = j["piedG"][0]
    d = 0.018                                                                            # pointes un peu ouvertes
    haut = tube([(x, 0.066, 0.046), (x, 0.030, 0.050), (x + d * 0.3, -0.045, 0.044), (x + d * 0.7, -0.112, 0.034), (x + d * 1.0, -0.166, 0.027), (x + d * 1.25, -0.206, 0.025), (x + d * 1.36, -0.224, 0.024)],
                [(0.034, 0.040), (0.040, 0.044), (0.045, 0.038), (0.047, 0.029), (0.0375, 0.0195), (0.0225, 0.0140), (0.0125, 0.0105)], n=29)
    ouv = union(tube([(x, 0.075, 0.115), (x, 0.030, 0.100), (x + d * 0.2, -0.040, 0.086)], [(0.034, 0.030), (0.036, 0.034), (0.026, 0.020)], n=11), k=0)
    corps_ = moins(haut, ouv, k=0.004)
    plat = tube([(x + d * 0.3, -0.040, 0.077), (x + d * 0.55, -0.090, 0.062), (x + d * 0.75, -0.118, 0.053)], [(0.030, 0.006), (0.034, 0.007), (0.030, 0.005)], n=11)
    bride = tube([(x + d * 0.45 - 0.046, -0.072, 0.040), (x + d * 0.45 - 0.030, -0.074, 0.066), (x + d * 0.45, -0.075, 0.075), (x + d * 0.45 + 0.030, -0.074, 0.066), (x + d * 0.45 + 0.046, -0.072, 0.040)], [(0.011, 0.0035)] * 5, haut=(0, 0, 1), n=13)
    corps_ = union(corps_, plat, bride, k=0.004)
    corps_ = inter(corps_, demi_espace((0, 0, 0.012), (0, 0, -1)), k=0.002)
    sem = inter(f.gonfler(haut, 0.0035), demi_espace((0, 0, 0.014), (0, 0, 1)), demi_espace((0, 0, 0.004), (0, 0, -1)), k=0.002)
    sem = inter(sem, libre(lambda P: np.where(P[:, 1] > -0.02, -0.05, 0.004 - P[:, 2])), k=0)
    talon = inter(f.gonfler(haut, 0.0025), demi_espace((0, 0, 0.022), (0, 0, 1)), demi_espace((0, 0, 0.0), (0, 0, -1)), demi_espace((0, 0.012, 0), (0, -1, 0)), k=0.003)
    # le mors épouse la bride : ses trois points sont ramenés sur le cuir, ses anneaux couchés dans le sens de la pente
    q = f.coller(corps_, [(x + d * 0.45 + a, -0.075, 0.080) for a in (-0.021, 0, 0.021)], 0.0017)
    g = f.gradient(corps_, q.astype(f.F))
    mors = union(tube(q, 0.0024, n=7), *(tore(q[i], 0.0064, 0.0020, g[i]) for i in (0, 2)), k=0.001)
    w = lambda v: {"piedG": (v[:, 0] > 0) * 1.0, "piedD": (v[:, 0] <= 0) * 1.0}
    return [sculpter("chaussures", miroir(union(corps_, k=0)), 0.0022, "#17151A", "vernis", os=w, budget=1100, bornes=((-0.16, -0.28, -0.002), (0.16, 0.13, 0.12))),
            sculpter("semelles", miroir(union(sem, talon, k=0.003)), 0.0022, "#0E0C0E", "cuir", os=w, budget=420, bornes=((-0.16, -0.28, -0.006), (0.16, 0.13, 0.04)), dense=0.6),
            sculpter("mors", miroir(mors), 0.0010, "#D8B45A", "metal", os=w, budget=260, dense=0.5, bornes=((-0.13, -0.10, 0.06), (0.13, -0.05, 0.10)))]


# la main gauche entoure le dos du catalogue : les doigts passent devant et reviennent sur l'autre plat, le pouce reste à plat dessus
PRISE = [(34, 58, 30, 5), (36, 58, 30, 1), (38, 58, 30, -3), (42, 58, 30, -8)], ((0.62, 0.78, 0.10), (0.95, 0.30, 0.06))


# place du catalogue dans la main gauche : décalage (mètres), puis rotations en degrés
LIVRE = (-0.0282, -0.0674, -0.0051, 0.31, 2.59, -4.77)


def mains(j):
    P = []
    for c, s in (("G", 1), ("D", -1)):
        w = j["main" + c]
        u = unite(w - j["avant" + c])
        dedans = np.array([-s, 0.0, 0.0])
        haut = np.array([0, -0.4, 1.0])
        if c == "D":
            d, po = [(48, 46, 34, 6), (14, 18, 12, 2), (10, 14, 10, -8), (6, 10, 8, -20)], ((0.62, 0.62, 0.46), (0.86, -0.18, 0.44))
        else:
            d, po = PRISE
        g, info = main(w + u * 0.012, u, dedans, haut, T=0.198, doigts=d, pouce=po, gros=1.06, r_bras=0.031)
        P.append(sculpter("main" + c, g, 0.0021, "#FFFFFF", "peau", os=poids_poignet(j, c), budget=900, dense=1.1, chair=True, peindre=peindre_main(info)))
    return P


def catalogue(j):
    """Catalogue d'exposition à couverture grise, serré sous le bras gauche."""
    w, u = j["mainG"], unite(j["mainG"] - j["avantG"])
    # repère de la main : vers les doigts, vers le dehors, vers le haut. La place du livre est calculée pour qu'il touche la paume et le
    # bout des doigts sans entrer ni dans la main ni dans la manche
    p = unite(np.array([1.0, 0, 0]) - u[0] * u)
    l = np.cross(p, u) * np.sign(np.cross(p, u)[2])
    R = np.stack([u, p, l], 1) @ rot("y", LIVRE[5]) @ rot("x", LIVRE[4]) @ rot("z", LIVRE[3])
    c = w + np.stack([u, p, l], 1) @ np.array(LIVRE[:3])
    e, n, h = R.T
    demi, plat = (0.106, 0.142), 0.0115                                                   # demi-largeur, demi-hauteur, demi-épaisseur des pages
    bloc = boite(c, (demi[0], plat, demi[1]), R, rond=0.002)
    couv = union(*(boite(c + n * s * (plat + 0.0020), (demi[0] + 0.005, 0.0026, demi[1] + 0.005), R, rond=0.0016) for s in (1, -1)), boite(c + e * (demi[0] + 0.003), (0.0030, plat + 0.0040, demi[1] + 0.005), R, rond=0.0022), k=0.0015)

    def titre(v, nn, col):
        o = (v - c) @ R
        x, z, ext = o[:, 0], o[:, 2], np.abs(nn @ n) > 0.7
        cadre = (np.abs(x) < 0.074) & (np.abs(z - 0.030) < 0.078)
        col = melanger(col, "#6E2438", (cadre & ext) * 1.0)
        col = melanger(col, "#D9A63A", ((x - 0.018) ** 2 + (z - 0.052) ** 2 < 0.026 ** 2) * ext * 1.0)
        ligne_ = ((np.abs(x) < 0.074) & (np.abs(z + 0.080) < 0.0060)) | ((x < 0.074) & (x > -0.020) & (np.abs(z + 0.100) < 0.0036))
        return melanger(col, "#4A4650", (ligne_ & ext) * 1.0)

    return [sculpter("pages", bloc, 0.0026, "#E8DFCB", "papier", os="mainG", budget=60, angle=40, dense=0.8, peindre=lambda v, nn, col: col * (0.90 + 0.10 * np.sin((v - c) @ n * 2600))[:, None]),
            sculpter("couverture", couv, 0.0022, "#B9B6AE", "papier", os="mainG", budget=200, angle=40, peindre=titre)]


PEAUX = {"tete_henri": "#ECC2AA", "tete_samuel": "#6B3F28", "tete_kenji": "#E2BE9A"}
