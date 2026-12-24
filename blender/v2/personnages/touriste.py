"""Archétype 2 : la touriste enthousiaste. Bob kaki, coupe-vent turquoise, sac de randonnée démesuré, reflex en bandoulière."""
import numpy as np

import formes as f
import leger
from anatomie import main, peindre_main
from atelier import melanger, sculpter
from coiffure import calotte, lisiere, meche, meche_sur, peigne, tresse, tresse_sur
from corps import basket, chaussettes, entrejambe, jambes, manche, poids_bras, poids_jambes, poids_poignet, poids_tronc, sous, squelette, sur
from formes import boite, bouger, coller, coque, courbe, creux, cylindre, demi_espace, doux, ell, inter, libre, loft, miroir, moins, rides, rot, somme, tore, tube, union, unite
from regard import yeux
from tetes import bosse, carnation, dents, paupieres_haut, plis_du_bas, plis_peints, poids_visage, sourcils, traits, visage

GABARIT = dict(
    crane=((0, 0.020, 1.665), (0.180, 0.180, 0.150)),
    face=[(1.372, 0, -0.070, 0.045, 0.042, 0.060), (1.395, 0, -0.064, 0.100, 0.074, 0.100), (1.430, 0, -0.050, 0.156, 0.106, 0.130), (1.480, 0, -0.030, 0.192, 0.132, 0.150),
          (1.540, 0, -0.016, 0.198, 0.139, 0.160), (1.610, 0, -0.006, 0.188, 0.140, 0.165), (1.690, 0, 0.000, 0.172, 0.142, 0.165), (1.760, 0, 0.010, 0.130, 0.120, 0.140)],
    volumes=[((0.115, -0.096, 1.494), (0.069, 0.053, 0.051)), ((0, -0.106, 1.405), (0.040, 0.030, 0.026))],
    oeil=(0.078, -0.103, 1.590, 0.048),
    oreille=((0.202, 0.040, 1.535), 0.056),
    cou=([(0, 0.055, 1.24), (0, 0.045, 1.32), (0, 0.035, 1.42)], [0.066, 0.064, 0.072]),
    arete=[((0, -0.140, 1.602), 0.0105), ((0, -0.156, 1.572), 0.0125), ((0, -0.172, 1.548), 0.0150)],
    nez=[((0, -0.182, 1.541), (0.0215, 0.0190, 0.0180)), ((0.0180, -0.164, 1.534), (0.0125, 0.0155, 0.0120))],
    narines=[((0.0092, -0.178, 1.5245), (0.0046, 0.0070, 0.0042))],
    joue=(0.112, -0.120, 1.508), rj=(0.044, 0.05, 0.034), large_machoire=0.14,
)
TOILE = "#7D7452"


def bob(tourne, peau, coiffe=None):
    """Bob de toile : calotte à panneaux cousus, large bord souple surpiqué. Le cordon suit la tempe, la joue et la mâchoire (`peau`), par-dessus les cheveux si `coiffe` est donnée."""
    c = np.array([0, 0.014, 1.705])
    R = rot("z", tourne) @ rot("x", -7)
    cal = loft([(1.690, 0, 0.014, 0.214, 0.200, 0.208), (1.735, 0, 0.014, 0.208, 0.196, 0.204), (1.800, 0, 0.016, 0.194, 0.184, 0.192), (1.862, 0, 0.018, 0.174, 0.166, 0.172), (1.892, 0, 0.018, 0.160, 0.153, 0.160)], expo=2.1, rond=0.034)

    def polaire(P):
        x, y = P[:, 0] - c[0], P[:, 1] - c[1]
        return np.sqrt(x * x + y * y), np.arctan2(x, -y)

    def nappe(P):
        r, a = polaire(P)
        r1 = 0.306 + 0.010 * np.sin(2 * a + 0.6)
        t = np.clip((r - 0.185) / (r1 - 0.185), 0, 1.3)
        return r, r1, 1.712 - 0.070 * t ** 1.10 + (0.011 * np.sin(3 * a + 0.9) + 0.007 * np.sin(5 * a + 2.0)) * t * t - 0.016 * t * np.sin(a) ** 2

    def bord(P):
        r, r1, z = nappe(P)
        e = 0.0042 + 0.0024 * np.exp(-((r - r1 + 0.006) / 0.006) ** 2)
        return np.maximum(np.maximum(np.abs(P[:, 2] - z) * 0.84 - e, (r - r1) * 0.95), 0.182 - r)

    def coutures(P):
        r, a = polaire(P)
        d = np.zeros(len(P), f.F)
        for k in (0.222, 0.240, 0.258, 0.276, 0.293):
            d -= f.F(0.0016) * np.exp(-((r - k) / 0.0020) ** 2) * (P[:, 2] < 1.725)
        haut = P[:, 2] > 1.73
        d -= f.F(0.0042) * np.exp(-((P[:, 2] - 1.744) / 0.0042) ** 2) * (r > 0.12)
        d -= f.F(0.0030) * np.exp(-((r - 0.150) / 0.0030) ** 2) * (P[:, 2] > 1.86)
        for b in (0.62, -0.62, 2.45, -2.45):
            d -= f.F(0.0032) * np.exp(-(np.angle(np.exp(1j * (a - b))) * r / 0.0030) ** 2) * haut * (P[:, 2] < 1.885)
        return d + f.F(0.0030) * np.sin(a * 6 + P[:, 2] * 40) * np.sin(P[:, 2] * 55 + 2 * a) * haut

    g = union(cal, libre(bord, c, 0.33), k=0.012)
    porter = lambda x: bouger(x, (0, 0, 0.030), R=R, pivot=c)
    g = porter(f.relief(g, coutures))
    P = [sculpter("chapeau", g, 0.0030, TOILE, "tissu", budget=1500, tete=True, peindre=lambda v, n, k: k * (0.97 + 0.05 * np.sin(v[:, 2] * 1500) * np.sin(v[:, 0] * 1500))[:, None])]
    cord = []
    for s in (1, -1):
        q = courbe([(s * 0.204, -0.012, 1.735), (s * 0.202, -0.026, 1.650), (s * 0.199, -0.040, 1.560), (s * 0.186, -0.054, 1.475), (s * 0.142, -0.068, 1.408), (s * 0.072, -0.080, 1.376), (s * 0.004, -0.086, 1.366)], 27)
        p = coller(peau, q, 0.0032)
        if coiffe is not None:
            p += (coller(coiffe, q, 0.0075) - p) * doux(1.545, 1.600, q[:, 2:3])
        cord.append(tube(p, 0.0036, n=41))
    x, y, z = p[-1] - [0, 0, 0.003]
    nœud = union(ell((x, y, z), (0.0105, 0.0100, 0.0095)), tube([(x, y - 0.002, z - 0.004), (x + 0.003, y - 0.010, z - 0.022), (x - 0.002, y - 0.012, z - 0.042)], [0.0034, 0.0034, 0.0050]))
    dessus = porter(libre(lambda P: nappe(P)[2] - P[:, 2], c, 0.33))                       # le cordon s'arrête dans l'épaisseur du bord
    P.append(sculpter("cordon", moins(union(*cord, nœud, k=0.003), dessus), 0.0017, "#55502F", "tissu", budget=230, dense=0.5, tete=True))
    return P


def taches_de_rousseur(graine, nb, zones, r=(0.0020, 0.0040), couleur="#B4592F", force=0.66):
    """Taches de rousseur semées sur les joues et le nez, vues de face."""
    h = np.random.default_rng(graine)
    pts = []
    for x, z, dx, dz, k in zones:
        for a, d, rr, q in zip(h.uniform(0, 6.283, int(nb * k)), np.sqrt(h.uniform(0, 1, int(nb * k))), h.uniform(*r, int(nb * k)), h.uniform(0.55, 1, int(nb * k))):
            p = (x + dx * d * np.cos(a), z + dz * d * np.sin(a), rr, q)
            if all(np.hypot(p[0] - o[0], p[1] - o[1]) > 1.5 * (rr + o[2]) for o in pts):       # jamais collées : une tache reste ronde
                pts.append(p)

    def fn(v, n, c):
        m = np.zeros(len(v))
        dev = np.flatnonzero(v[:, 1] < -0.05)
        for x, z, rr, q in pts:
            d2 = (v[dev, 0] - x) ** 2 + (v[dev, 2] - z) ** 2
            m[dev] = np.maximum(m[dev], q * doux(1.25, 0.65, np.sqrt(d2) / rr) * doux(-0.35, -0.62, n[dev, 1]))        # au flanc du nez, une tache projetée deviendrait une traînée
        return melanger(c, couleur, m * force)

    return fn


def tete_claire():
    peau, sss, chev = "#F2C9B2", "#E48573", "#C46834"
    g = dict(GABARIT)
    # elle cadre : l'œil droit se plisse un peu plus que le gauche, tout le visage remonte du même côté
    g["regard"] = dict(nez=(-0.74, -0.11), tempe=(0.81, 0.02), haut=[(-0.48, 0.32), (-0.08, 0.475), (0.44, 0.375)], bas=[(-0.44, -0.34), (0.08, -0.420), (0.56, -0.28)],
                       pli=(0.02, 0.08, 0.06), chair=(0.20, 0.13), fond=0.0,
                       D=dict(nez=(-0.80, -0.08), tempe=(0.86, 0.02), haut=[(-0.46, 0.265), (-0.04, 0.375), (0.46, 0.275)], bas=[(-0.44, -0.27), (0.04, -0.315), (0.56, -0.17)], pli=(0.02, 0.10, 0.00), chair=(0.23, 0.15)))
    g["fard_joue"], g["fard_nez"] = 0.10, 0.13
    g["bouche"] = dict(pts=[(-0.082, 1.513), (-0.066, 1.4905), (-0.036, 1.4735), (0.002, 1.4695), (0.034, 1.4745), (0.058, 1.4790)], haut=0.0046, bas=0.0086, fard=0.50, avance=0.001)
    g["rides"] = plis_du_bas(g, -1, (0.13, -0.50, 0.60, 0.02, 0.0062, -0.0020), (0.25, -0.52, 0.66, 0.04, 0.0050, 0.0062), (0.47, -0.16, 0.74, 0.05, 0.0050, 0.0050))
    g["relief"] = somme(bosse((-0.112, -0.128, 1.520), (0.036, 0.045, 0.026), 0.0075), bosse((-0.094, -0.135, 1.511), (0.0065, 0.050, 0.010), -0.0060))
    nue, rep = visage(g)
    taches, plisse = taches_de_rousseur(4, 90, [(0.098, 1.530, 0.052, 0.022, 0.42), (-0.100, 1.528, 0.052, 0.024, 0.46), (0, 1.562, 0.013, 0.018, 0.10)]), plis_peints(g, sss, 0.45)
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#D0705F", force=1.15, plus=lambda v, n, c: taches(v, n, plisse(v, n, c))),
                  budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#74743A", t_iris=0.42, pupille=0.42, vers=(-1, 0), lueur=0.45, blanc="#E4DBCE", D=dict(blanc="#EAE3D8"))
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.038, 1.655), (0.056, 1.668), (0.080, 1.672), (0.102, 1.662)], [0.0072, 0.0098, 0.0088, 0.0048], "#A24F24", avance=0.004,
                  D=[(0.040, 1.632), (0.062, 1.639), (0.088, 1.642), (0.108, 1.639)])
    # mèches rabattues sous le bob, grosse queue de cheval bouclée sur l'épaule droite
    tetec = union(ell((0, 0.022, 1.665), (0.198, 0.194, 0.158)), ell((0, 0.030, 1.540), (0.210, 0.182, 0.150)), k=0.03)
    base = calotte(tetec, lisiere((0, 0.02, 0), [(0, 1.722), (36, 1.712), (54, 1.665), (66, 1.600), (78, 1.560), (92, 1.590), (108, 1.500), (135, 1.440), (180, 1.425)]))
    M = [base]
    for s, dec in ((1, 0.0), (-1, 0.012)):
        for x0, z0, x1, z1, x2, z2, w in ((0.012, 1.752, 0.085, 1.722 - dec, 0.158, 1.655, 0.030), (0.050, 1.748, 0.130, 1.708, 0.186, 1.620, 0.030), (0.100, 1.735, 0.168, 1.680, 0.204, 1.570, 0.026)):
            M.append(meche_sur(tetec, [(s * x0, -0.170, z0), (s * x1, -0.120, z1), (s * x2, -0.055, z2), (s * (x2 + 0.006), -0.040, z2 - 0.075)], [w * 0.6, w, w * 0.85, w * 0.12], h=0.003, epais=0.45, sillons=(6, 0.0022), libres=1))
    P.append(sculpter("cheveux", union(*M, k=0.006), 0.0024, chev, "cheveux", budget=1100, tete=True, peindre=lambda v, n, c: melanger(c, "#E08A45", doux(-0.02, -0.12, v[:, 1]) * 0.35)))
    axe = np.array([(-0.120, 0.172, 1.545), (-0.176, 0.190, 1.560), (-0.235, 0.170, 1.500), (-0.258, 0.130, 1.410), (-0.236, 0.098, 1.325)])
    Q = []
    for i in range(7):
        a = i * 6.283 / 7
        d = np.array([[np.cos(a + k * 0.9) * q * 0.9, np.sin(a + k * 0.9) * q * 0.75, np.sin(a + k * 0.9) * q * 0.45] for k, q in enumerate((0.010, 0.032, 0.046, 0.040, 0.018))])
        Q.append(meche(axe + d, [0.016, 0.030, 0.034, 0.028, 0.006], epais=0.75, haut=(0.3, -1, 0.3), sillons=(6, 0.0030), torsion=0.0))
    for a, b in (((-0.252, 0.100, 1.345), 1), ((-0.214, 0.120, 1.325), -1)):
        x, y, z = a
        Q.append(meche([(x, y, z + 0.04), (x - 0.010 * b, y - 0.02, z), (x + 0.004 * b, y - 0.036, z - 0.026), (x + 0.022 * b, y - 0.026, z - 0.020)], [0.016, 0.020, 0.014, 0.003], epais=0.7, haut=(0, -1, 0.4)))
    P.append(sculpter("queue", union(*Q, k=0.006), 0.0026, chev, "cheveux", os="meche", budget=1200, tete=True, peindre=lambda v, n, c: melanger(c, "#E59A52", doux(0.16, 0.07, v[:, 1]) * 0.40)))
    P.append(sculpter("elastique", tore((-0.140, 0.180, 1.553), 0.021, 0.0095, (0.95, -0.28, -0.12)), 0.0020, "#2CA6A8", "laine", os="meche", budget=130, dense=0.6, tete=True))
    P += bob(-6, rep["lisse"], tetec)
    g["meche"] = (-0.120, 0.172, 1.550)
    return P, g


def tete_mei():
    peau, sss, chev = "#E8C9A8", "#CE8265", "#2A201E"
    g = dict(GABARIT)
    g["volumes"] = [((0.108, -0.092, 1.500), (0.062, 0.050, 0.048)), ((0, -0.104, 1.402), (0.040, 0.030, 0.026))]
    g["arete"] = [((0, -0.138, 1.590), 0.0090), ((0, -0.152, 1.566), 0.0110), ((0, -0.164, 1.546), 0.0135)]
    g["nez"] = [((0, -0.172, 1.540), (0.0190, 0.0165, 0.0160)), ((0.0160, -0.158, 1.534), (0.0115, 0.0140, 0.0110))]
    g["narines"] = [((0.0084, -0.168, 1.5260), (0.0042, 0.0062, 0.0038))]
    # ravie de tout, sans bruit : yeux écartés, coussinet sous la paupière, sourcils perdus sous la frange
    g["regard"] = dict(nez=(-0.73, -0.12), tempe=(0.75, 0.06), haut=[(-0.50, 0.255), (0.0, 0.400), (0.48, 0.320)], bas=[(-0.46, -0.31), (0.06, -0.385), (0.55, -0.255)],
                       pli=(0.0, 0.04, 0.09), chair=(0.20, 0.15), fond=0.0, bord=0.55, D=dict(pli=(0.0, 0.03, 0.07), bas=[(-0.46, -0.30), (0.06, -0.365), (0.55, -0.240)]))
    g["fard_joue"] = 0.10
    g["bouche"] = dict(pts=[(-0.050, 1.489), (-0.034, 1.4775), (-0.012, 1.4735), (0.006, 1.4755), (0.028, 1.4740), (0.053, 1.499)], haut=0.0052, bas=0.0070, fard=0.38, avance=0.001)
    g["rides"], g["relief"] = [], bosse((0.065, -0.145, 1.499), (0.0075, 0.050, 0.0085), -0.0065)                    # une seule fossette
    for s in (1, -1):
        g["rides"] += plis_du_bas(g, s, (0.14, -0.50, 0.58, 0.02, 0.0080, -0.0022), (0.31, -0.46, 0.58, 0.05, 0.0060, 0.0020))
    g["oreille"] = None
    nue, rep = visage(g)
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#C96F5C", force=1.1, plus=plis_peints(g, sss, 0.24)), budget=2500, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#6A482C", t_iris=0.40, pupille=0.46, vers=(-1, 0), lueur=0.45, blanc="#E9E1D3")
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.054, 1.640), (0.076, 1.6495), (0.102, 1.643)], [0.0044, 0.0062, 0.0034], chev, avance=0.003, D=[(0.054, 1.636), (0.076, 1.6445), (0.102, 1.639)])
    # carré rond à frange droite
    vol = union(ell((0, 0.018, 1.632), (0.212, 0.202, 0.172)), ell((0, 0.030, 1.500), (0.236, 0.212, 0.105)), k=0.10)
    fen = boite((0, -0.230, 1.500), (0.164, 0.190, 0.182), rond=0.056)
    car = moins(vol, fen, k=0.016)
    car = inter(car, libre(lambda P: 1.424 + 0.020 * doux(0.02, 0.20, P[:, 1]) - 0.012 * doux(-0.02, -0.12, P[:, 1]) - P[:, 2]), k=0.020)
    car = moins(car, ell((0, 0.020, 1.425), (0.165, 0.150, 0.060)), k=0.02)
    car = f.relief(car, somme(peigne(58, 0.0040, (0, 0.02), 1.84, 1.76), creux([(0.160, -0.16, 1.70), (0.176, -0.14, 1.60), (0.180, -0.11, 1.48)], 0.004, 0.004)))
    # mèches de contour : elles encadrent la joue, allègent la frange et dépassent un peu de la ligne du bas
    M = [meche_sur(vol, [(s * x0, -0.165, 1.735), (s * x1, -0.128, 1.640), (s * x2, -0.104, 1.530), (s * (x2 - 0.006), -0.098, z)], [w * 0.5, w, w, w * 0.18], h=0.002, epais=0.40, sillons=(6, 0.0022))
         for s in (1, -1) for x0, x1, x2, z, w in ((0.150, 0.176, 0.196, 1.424 + 0.010 * s, 0.022), (0.166, 0.194, 0.214, 1.408 - 0.006 * s, 0.025))]
    M += [meche_sur(vol, [(x * 0.90, -0.17, 1.790), (x, -0.185, 1.735), (x * 1.03 + dx, -0.183, 1.672 + dz)], [0.012, 0.0165, 0.0070], h=0.0015, epais=0.40, sillons=(5, 0.0018)) for x, dx, dz in zip(np.linspace(-0.140, 0.140, 14), (0.002, 0.004, 0.001, 0.005, 0.002, 0.003, 0.001, 0.004, 0.002, 0.000, 0.003, 0.001, -0.001, 0.000), (0.006, 0.001, 0.004, -0.002, 0.003, -0.003, 0.002, 0.004, -0.003, 0.003, -0.001, 0.004, 0.000, 0.006))]
    M += [meche_sur(vol, [(np.sin(a) * 0.23, 0.03 - np.cos(a) * 0.21, 1.600), (np.sin(a) * 0.236, 0.03 - np.cos(a) * 0.212, 1.500), (np.sin(a + 0.05) * 0.236, 0.03 - np.cos(a + 0.05) * 0.212, 1.420 - 0.012 * (i % 3))], [0.012, 0.024, 0.004], h=0.001, epais=0.34, sillons=(5, 0.0022)) for i, a in enumerate(np.radians(np.linspace(92, 268, 9)))]
    P.append(sculpter("cheveux", union(car, *M, k=0.005), 0.0026, chev, "cheveux", budget=2300, tete=True,
                      peindre=lambda v, n, c: melanger(c, "#4A2F28", doux(1.50, 1.60, v[:, 2]) * doux(1.70, 1.62, v[:, 2]) * 0.45)))
    P += bob(6, rep["lisse"])
    return P, g


def levres_foncees(g, dessus, dessous):
    """Lèvres d'une peau foncée : celle du haut plus sombre que la peau, celle du bas à peine plus rosée, sans liseré."""
    ph, pb = (p[np.argsort(p[:, 0])] for p in g["_rire"])
    h, l = g["bouche"]["rire"]["levres"]
    milieu, demi = (ph[0, 0] + ph[-1, 0]) / 2, (ph[-1, 0] - ph[0, 0]) / 2

    def fn(v, n, c):
        x, y, z = v.T
        fin = 0.20 + 0.80 * np.clip(1 - np.abs((x - milieu) / demi) ** 2.5, 0, 1)
        ici = (x > ph[0, 0]) * (x < ph[-1, 0]) * (y < np.interp(x, ph[:, 0], ph[:, 1]) + 0.005)
        dh, db = z - np.interp(x, ph[:, 0], ph[:, 2]) - h * 0.45, z - np.interp(x, pb[:, 0], pb[:, 2]) + l * 0.45
        c = melanger(c, dessus, doux(1.75, 1.35, np.abs(dh) / (h * fin)) * ici * 0.85)
        return melanger(c, dessous, doux(1.75, 1.35, np.abs(db) / (l * fin)) * (dh < -h) * ici * 0.85)

    return fn


def tete_aicha():
    peau, sss, chev = "#5B3522", "#873723", "#1C1717"
    g = dict(GABARIT)
    g["face"] = [(1.366, 0, -0.076, 0.040, 0.040, 0.058), (1.390, 0, -0.070, 0.086, 0.068, 0.095), (1.430, 0, -0.054, 0.140, 0.104, 0.130), (1.480, 0, -0.032, 0.180, 0.132, 0.150),
                 (1.540, 0, -0.016, 0.194, 0.140, 0.160), (1.610, 0, -0.006, 0.190, 0.142, 0.165), (1.690, 0, 0.000, 0.178, 0.146, 0.165), (1.760, 0, 0.010, 0.138, 0.126, 0.140)]
    g["volumes"] = [((0.108, -0.092, 1.516), (0.058, 0.050, 0.042)), ((0, -0.112, 1.398), (0.036, 0.030, 0.026))]
    g["arete"] = [((0, -0.136, 1.606), 0.0140), ((0, -0.154, 1.574), 0.0150), ((0, -0.170, 1.550), 0.0170)]
    g["nez"] = [((0, -0.180, 1.543), (0.0250, 0.0195, 0.0185)), ((0.0230, -0.162, 1.537), (0.0160, 0.0180, 0.0140))]
    g["narines"] = [((0.0130, -0.175, 1.5250), (0.0060, 0.0080, 0.0046))]
    g["bouche"] = dict(rire=dict(haut=[(-0.068, 1.501), (-0.040, 1.4915), (0, 1.4865), (0.042, 1.4920), (0.071, 1.507)], bas=[(-0.068, 1.499), (-0.045, 1.459), (-0.003, 1.440), (0.045, 1.459), (0.071, 1.505)], levres=(0.0070, 0.0095), prof=0.040), fard=0.66)
    # elle rit des yeux : la joue remonte la paupière du bas, l'œil devient un croissant qui file vers la tempe, le droit plus plissé
    g["regard"] = dict(nez=(-0.80, -0.17), tempe=(0.90, -0.10), haut=[(-0.54, 0.20), (-0.12, 0.43), (0.38, 0.33), (0.68, 0.13)], bas=[(-0.50, -0.30), (0.0, -0.29), (0.46, -0.20)],
                       pli=(0.03, 0.13, 0.08), chair=(0.22, 0.16), fond=0.0, bord=0.22,
                       D=dict(haut=[(-0.54, 0.14), (-0.12, 0.33), (0.38, 0.25), (0.68, 0.08)], bas=[(-0.50, -0.26), (0.0, -0.22), (0.46, -0.13)], pli=(0.03, 0.10, 0.04)))
    g["k_pose_nez"] = 0.032
    g["fard_joue"] = 0.08
    g["rides"] = [([(0.046, 1.538), (0.070, 1.526), (0.086, 1.507), (0.088, 1.484)], 0.0075, 0.0036), ([(-0.045, 1.535), (-0.067, 1.521), (-0.081, 1.502), (-0.082, 1.482)], 0.0075, 0.0030)]
    for s in (1, -1):
        g["rides"] += plis_du_bas(g, s, (0.24, -0.40, 0.66, 0.05, 0.0056, 0.0048))
    g["relief"] = somme(bosse((0.112, -0.122, 1.532), (0.044, 0.050, 0.030), 0.0058), bosse((-0.110, -0.122, 1.533), (0.044, 0.050, 0.030), 0.0064))
    g["oreille"] = ((0.196, 0.040, 1.535), 0.054)
    nue, rep = visage(g)
    plisse, levres = plis_peints(g, sss, 0.40), levres_foncees(g, "#452619", "#693528")
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, peau, force=0.9, plus=lambda v, n, c: levres(v, n, plisse(v, n, c))), budget=2700, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += dents(g, haut=0.0150, recul=0.006, langue="#A8483F", large=0.0172)
    P += yeux(g, iris="#875428", t_iris=0.52, pupille=0.42, vers=(-1, 0), blanc="#E3D6C0", lueur=0.32)
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.032, 1.714), (0.062, 1.721), (0.102, 1.712), (0.144, 1.676)], [0.0070, 0.0096, 0.0086, 0.0030], chev, avance=0.004, D=[(0.032, 1.708), (0.062, 1.713), (0.102, 1.703), (0.144, 1.669)])
    crane = ell((0, 0.022, 1.668), (0.190, 0.190, 0.158))
    zl = lisiere((0, 0.02, 0), [(0, 1.764), (35, 1.752), (58, 1.706), (72, 1.640), (88, 1.592), (104, 1.545), (135, 1.480), (180, 1.465)])
    T = [calotte(crane, zl, k=0.006)]
    # rangs collés, tirés vers le chignon du sommet
    for i, a in enumerate(np.linspace(-92, 92, 11)):
        an = np.radians(a)
        d = np.array([np.sin(an), -np.cos(an)])
        z0 = float(zl(np.array([[d[0] * 0.18, 0.02 + d[1] * 0.18, 1.7]]))[0]) + 0.006
        T.append(tresse_sur(crane, [(d[0] * 0.18, 0.02 + d[1] * 0.18, z0), (d[0] * 0.140, 0.024 + d[1] * 0.135, max(1.775, z0 + 0.05)), (d[0] * 0.075, 0.040 + d[1] * 0.070, 1.830), (d[0] * 0.020, 0.062, 1.846)], [0.0060, 0.0190, 0.0200, 0.0150], h=[-0.003, 0.004, 0.004, 0.004], pas=0.027, prof=0.34))
    for i in range(5):                                                                    # rangs de l'arrière, tirés vers le haut
        an = np.radians(112 + i * 34)
        d = np.array([np.sin(an), -np.cos(an)])
        z0 = 1.50 if 1 <= i <= 3 else 1.545
        T.append(tresse_sur(crane, [(d[0] * 0.18, 0.02 + d[1] * 0.18, z0), (d[0] * 0.17, 0.02 + d[1] * 0.175, 1.640), (d[0] * 0.110, 0.030 + d[1] * 0.110, 1.790), (d[0] * 0.030, 0.062 + d[1] * 0.02, 1.844)], [0.0100, 0.0230, 0.0220, 0.0160], h=0.003, pas=0.028, prof=0.34))
    # chignon : une tresse enroulée
    sp = [(0.050 * (1 - 0.10 * k) * np.cos(k * 1.05 + 2.2), 0.064 + 0.048 * (1 - 0.10 * k) * np.sin(k * 1.05 + 2.2), 1.852 + 0.0098 * k) for k in range(9)]
    T += [tresse(sp, [0.025, 0.029, 0.029, 0.029, 0.028, 0.026, 0.024, 0.020, 0.012], pas=0.034, prof=0.30), ell((0, 0.064, 1.872), (0.036, 0.036, 0.032))]
    P.append(sculpter("cheveux", union(*T, k=0.003), 0.0023, chev, "laine", budget=3000, tete=True, dense=0.9))
    # longues tresses : elles tombent de leur propre poids le long du crâne ; une de chaque côté passe devant l'oreille, les autres derrière,
    # et la créole a le champ libre entre les deux
    H, B, O = [], [], []
    longues = [((-0.045, 0.072, 1.866), (-0.120, 0.052, 1.878), (-0.202, 0.004, 1.790), (-0.226, -0.056, 1.655), (-0.212, -0.090, 1.505), 0.0195), ((-0.040, 0.095, 1.858), (-0.118, 0.110, 1.856), (-0.204, 0.112, 1.750), (-0.232, 0.102, 1.590), (-0.226, 0.096, 1.425), 0.0210),
               ((-0.034, 0.100, 1.850), (-0.106, 0.142, 1.842), (-0.176, 0.168, 1.730), (-0.200, 0.166, 1.560), (-0.196, 0.152, 1.385), 0.0200), ((-0.026, 0.108, 1.850), (-0.078, 0.176, 1.828), (-0.128, 0.216, 1.705), (-0.146, 0.216, 1.540), (-0.146, 0.194, 1.365), 0.0215),
               ((0.040, 0.070, 1.862), (0.118, 0.046, 1.850), (0.198, -0.006, 1.745), (0.222, -0.062, 1.600), (0.208, -0.092, 1.462), 0.0190), ((0.036, 0.095, 1.852), (0.116, 0.112, 1.838), (0.202, 0.112, 1.715), (0.228, 0.102, 1.555), (0.222, 0.096, 1.390), 0.0205),
               ((-0.008, 0.112, 1.850), (-0.030, 0.196, 1.810), (-0.056, 0.234, 1.690), (-0.066, 0.234, 1.530), (-0.068, 0.208, 1.385), 0.0205), ((0.014, 0.112, 1.850), (0.044, 0.196, 1.812), (0.060, 0.234, 1.690), (0.064, 0.234, 1.530), (0.062, 0.208, 1.400), 0.0210), ((0.026, 0.106, 1.850), (0.096, 0.166, 1.826), (0.146, 0.204, 1.705), (0.164, 0.200, 1.540), (0.162, 0.174, 1.375), 0.0205)]
    for i, (*pts, r) in enumerate(longues):
        r *= 1.24
        H.append(tresse(pts, [r * 0.8, r, r, r * 0.96, r * 0.62], pas=0.034, prof=0.32, haut=[(0, 0, 1), (0, -0.3, 1), (np.sign(pts[2][0]) * 1.0, 0.4, 0.3), (np.sign(pts[3][0]) * 1.0, 0.4, 0), (np.sign(pts[4][0]) * 1.0, 0.4, 0)]))
        c = f.courbe(pts, 60)
        for k, (q, ep, oo) in enumerate(((59, 0.98, i % 2), (54, 1.02, (i + 1) % 2), (30 + 3 * (i % 3), 1.14, i % 2))):
            d = unite(c[min(q + 1, 59)] - c[max(q - 2, 0)])
            (O if oo else B).append(cylindre(c[q] - d * 0.0105, c[q] + d * 0.0105, r * ep * (0.95 if k else 0.80), rond=0.0050))
    P.append(sculpter("tresses", union(*H, k=0.002), 0.0024, chev, "laine", os="meche", budget=2300, tete=True, dense=0.8))
    P.append(sculpter("perles", union(*B), 0.0022, "#EE6A50", "plastique", os="meche", budget=520, tete=True, dense=0.6))
    P.append(sculpter("perlesor", union(*O), 0.0022, "#D9A441", "metal", os="meche", budget=520, tete=True, dense=0.6))
    P.append(sculpter("creoles", miroir(tore((0.200, 0.022, 1.452), 0.034, 0.0092, (0.85, 0.5, 0))), 0.0019, "#E0A92E", "metal", budget=300, tete=True, dense=0.7))
    g["meche"] = (0, 0.080, 1.860)
    return P, g


# --- corps ------------------------------------------------------------------

ECHELLE = 1.20
SANS_FOULE = ("cordon", "audio_ecran")
TURQUOISE, CORAIL, GRIS, JAUNE = "#249FA3", "#F2664F", "#77796F", "#EBB12E"


def corps():
    j = squelette(bassin=0.535, taille=0.61, cou=(0, -0.004, 0.930), epaule=(0.148, 0.018, 0.812), hanche=(0.098, 0.0, 0.50), genou=(0.120, -0.012, 0.325), cheville=(0.130, 0.018, 0.178), bras=0.200, avant=0.185, ecart=30, flexion=46, devant=10)
    j["pan"] = np.array([0, -0.030, 0.900])
    P = []
    S = [(0.935, 0, 0.004, 0.096, 0.084, 0.088), (0.885, 0, 0.006, 0.150, 0.118, 0.116), (0.815, 0, 0.004, 0.192, 0.150, 0.136), (0.715, 0, 0.000, 0.212, 0.176, 0.150), (0.615, 0, -0.004, 0.228, 0.196, 0.160),
         (0.545, 0, -0.004, 0.236, 0.202, 0.166), (0.500, 0, -0.002, 0.226, 0.192, 0.160), (0.468, 0, 0.0, 0.214, 0.180, 0.152)]
    plein = loft(S, expo=2.2, rond=0.012)
    ouvre = lambda z: np.interp(z, [0.46, 0.55, 0.68, 0.80, 0.90, 0.95], [27, 22, 15, 9, 6, 8])

    def fente(P):
        a = np.abs(np.degrees(np.arctan2(P[:, 0], -P[:, 1])))
        r = np.sqrt(P[:, 0] ** 2 + P[:, 1] ** 2)
        return (a - ouvre(P[:, 2])) * 0.01745 * r * 0.85

    dedans = inter(f.gonfler(plein, -0.013), demi_espace((0, 0, 0.492), (0, 0, -1)))
    veste = moins(moins(plein, dedans, k=0.004), libre(fente), k=0.008)
    veste = f.relief(veste, somme(lambda P: f.F(0.0018) * np.sin(np.arctan2(P[:, 0], -P[:, 1]) * 34) * (doux(0.515, 0.496, P[:, 2]) * doux(0.474, 0.484, P[:, 2])).astype(f.F),
                                  creux([(0.108, -0.168, 0.512), (0.190, -0.110, 0.512), (0.228, 0.0, 0.512), (0.12, 0.148, 0.512), (-0.12, 0.148, 0.512), (-0.228, 0.0, 0.512), (-0.190, -0.110, 0.512), (-0.108, -0.168, 0.512)], 0.005, 0.0045, fin=(0.04, 0.04)),
                                  creux([(0.10, -0.20, 0.655), (0.165, -0.14, 0.585)], 0.0035, 0.0045), creux([(-0.10, -0.20, 0.655), (-0.165, -0.14, 0.585)], 0.0035, 0.0045),
                                  rides((0.13, -0.12, 0.56), (0.25, 0, 1), 0.085, 0.0065, 0.040), rides((-0.13, -0.12, 0.56), (-0.25, 0, 1), 0.085, 0.0065, 0.040), rides((0.15, -0.08, 0.76), (0.9, 0, 0.5), 0.07, 0.0050, 0.034), rides((-0.15, -0.08, 0.76), (-0.9, 0, 0.5), 0.07, 0.0050, 0.034)))

    def zip_(v, n, c):
        a = np.abs(np.degrees(np.arctan2(v[:, 0], -v[:, 1])))
        r = np.sqrt(v[:, 0] ** 2 + v[:, 1] ** 2)
        d = (a - ouvre(v[:, 2])) * 0.01745 * r
        return melanger(melanger(c, "#166E74", doux(0.017, 0.013, d) * (v[:, 1] < 0) * 0.75), "#C9CDCB", doux(0.0052, 0.0036, d) * (v[:, 1] < 0) * (v[:, 2] > 0.49) * 0.8)

    P.append(sculpter("veste", veste, 0.0038, TURQUOISE, "tissu", os=poids_tronc(j), budget=2100, peindre=zip_))
    tour_col = loft([(0.875, 0, 0.004, 0.122, 0.104, 0.106), (0.925, 0, 0.004, 0.120, 0.106, 0.108), (0.968, 0, 0.004, 0.134, 0.120, 0.122)], rond=0.004)
    col = coque(tour_col, 0.013)
    ov = libre(lambda P: (np.abs(np.degrees(np.arctan2(P[:, 0], -P[:, 1]))) - np.interp(P[:, 2], [0.87, 0.97], [8, 24])) * 0.01745 * 0.11)
    haut = libre(lambda P: P[:, 2] - 0.962 + 0.030 * doux(-0.02, -0.12, P[:, 1]))
    P.append(sculpter("col", inter(moins(col, ov, k=0.004), haut, k=0.006), 0.0030, TURQUOISE, "tissu", os="torse", budget=480))
    P.append(sculpter("tricot", inter(f.gonfler(plein, -0.017), demi_espace((0, -0.03, 0), (0, 1, 0)), libre(lambda P: np.abs(P[:, 0]) - 0.13)), 0.0045, "#E8DCC6", "tissu", os=poids_tronc(j), budget=420, dense=0.7,
                      peindre=lambda v, n, c: melanger(c, "#CDBFA6", (np.abs(v[:, 2] - 0.868) < 0.005) * 0.6)))
    for c in "GD":
        m = manche(j, c, [0.082, 0.088, 0.084, 0.078, 0.060], plis=1.5)
        w = j["main" + c]
        u2 = unite(w - j["avant" + c])
        poignet = tube([w - u2 * 0.034, w + u2 * 0.004], [0.050, 0.050], n=3)

        def fronces(P, u2=u2, w=w):
            q = (P - f.vec(w)) - ((P - f.vec(w)) @ f.vec(u2))[:, None] * f.vec(u2)
            b = f.repere(u2)
            return f.F(0.0030) * np.cos(np.arctan2(q @ f.vec(b[:, 0]), q @ f.vec(b[:, 1])) * 22)

        poignet = inter(f.relief(poignet, fronces), demi_espace(w + u2 * 0.002, u2), demi_espace(w - u2 * 0.032, -u2), k=0.004)
        m = union(inter(m, demi_espace(w - u2 * 0.026, u2), k=0.022), poignet, k=0.004)
        P.append(sculpter("manche" + c, moins(m, tube([w - u2 * 0.008, w + u2 * 0.05], [0.040, 0.042], n=3), k=0.003), 0.0034, TURQUOISE, "tissu", os=poids_bras(j, c), budget=950))
    # short à revers
    sh = jambes(j, [0.120, 0.112, 0.104, 0.100, 0.100], bas=0.352, taille=[(0.60, 0, 0, 0.198, 0.160, 0.146), (0.55, 0, 0, 0.208, 0.168, 0.156), (0.50, 0, 0, 0.204, 0.160, 0.156), (0.455, 0, 0, 0.150, 0.110, 0.120)], k=0.05, plis=0.8)
    rev = inter(f.gonfler(sh, 0.0065), demi_espace((0, 0, 0.390), (0, 0, 1)), demi_espace((0, 0, 0.350), (0, 0, -1)), k=0.004)
    sh = f.relief(union(sh, rev, k=0.002), somme(creux([(0.0, -0.2, 0.56), (0, -0.2, 0.44)], 0.004, 0.004), creux([(0.205, -0.02, 0.56), (0.222, -0.02, 0.40)], 0.0035, 0.0032), creux([(-0.205, -0.02, 0.56), (-0.222, -0.02, 0.40)], 0.0035, 0.0032)))
    sh = sous(sh, plein, 0.480, 0.018)
    P.append(sculpter("short", sh, 0.0038, CORAIL, "tissu", os=poids_jambes(j, entre=entrejambe(sh, j)), budget=1150))
    mollet = [(0.121, 0.0, 0.41), (0.1255, 0.007, 0.345), (0.129, 0.015, 0.285)], [0.070, 0.0625, 0.050]
    P.append(sculpter("mollets", miroir(tube(*mollet)), 0.0034, "#FFFFFF", "peau", os=poids_jambes(j), chair=True, bas=leger.miroir(leger.tuyau(*mollet, 5, 16, calotte=0))))
    P.append(chaussettes(j, 0.066, 0.316, 0.110))

    def tige(o, n, c):
        x, y, z = o.T
        c = melanger(c, TURQUOISE, np.maximum.reduce([doux(0.86, 0.88, y + 0.10 * np.abs(x)) * (z < 0.62), doux(0.955, 0.985, z) * (y < 0.42), (np.abs(z - 0.52 - 0.45 * (0.42 - y)) < 0.050) * (y > 0.14) * (y < 0.60) * (np.abs(x) > 0.3)]) * 1.0)
        c = melanger(c, "#A9AAA4", (np.abs(z - 0.30 - 0.1 * y) < 0.045) * (y > 0.18) * (y < 0.84) * (z > 0.24) * 0.85)
        c = melanger(c, CORAIL, np.maximum((y < 0.055) * (np.abs(x) < 0.42) * (z > 0.42) * (z < 0.86), ((y - 0.44) ** 2 / 0.004 + (z - 1.10) ** 2 / 0.010 < 1) * (np.abs(x) < 0.26)) * 1.0)
        c = melanger(c, CORAIL, ((y > 0.40) & (y < 0.52) & (z < 0.235) & (z > 0.10) & (np.abs(x) > 0.5)) * 1.0)
        return melanger(c, TURQUOISE, ((y > 0.05) & (y < 0.20) & (z < 0.235) & (z > 0.12)) * 1.0)

    P += basket(j, 0.385, 0.172, 0.190, sem=0.046, ouvre=13, couleurs=("#E6DECF", "#E6DECF", "#5E6061"), peindre=tige, lacets="#8E918C", rangs=5, budget=1700, gros=1.06, onde=0.10, crans=0.006)
    P += sac(j, plein)
    P += audioguide(j, plein)
    P += reflex(j, union(plein, tour_col, k=0.012))
    P += mains(j)
    for p in P:
        p.cache = "corps" if p.nom in ("veste", "col", "tricot", "mancheG", "mancheD", "short", "sac", "bretelles") else p.cache
    return P, j


def sac(j, dos):
    """Sac de randonnée : corps, rabat, poches de côté, gourde, carte en accordéon, bretelles posées sur le coupe-vent."""
    P = []
    K = loft([(0.525, 0, 0.252, 0.150, 0.092, 0.092), (0.595, 0, 0.258, 0.182, 0.112, 0.120), (0.780, 0, 0.276, 0.190, 0.122, 0.132), (0.940, 0, 0.300, 0.180, 0.120, 0.120), (1.060, 0, 0.322, 0.160, 0.104, 0.100)], expo=3.0, rond=0.030)
    rab = boite((0, 0.340, 1.118), (0.182, 0.124, 0.076), rot("x", -8), rond=0.066)
    poche = boite((0, 0.402, 0.740), (0.112, 0.040, 0.115), rot("x", -5), rond=0.034)
    cotes_ = miroir(boite((0.206, 0.268, 0.650), (0.050, 0.080, 0.092), rond=0.036))
    cr = somme(creux([(0.165, 0.40, 0.60), (0.150, 0.405, 0.80), (0.140, 0.405, 1.00)], 0.004, 0.004), creux([(-0.165, 0.40, 0.60), (-0.150, 0.405, 0.80), (-0.140, 0.405, 1.00)], 0.004, 0.004), rides((0, 0.35, 0.62), (0, 0, 1), 0.10, 0.005, 0.040))
    corps_ = f.relief(union(K, poche, k=0.010), cr)

    def bandes(v, n, c):
        x, y, z = v.T
        c = melanger(c, TURQUOISE, (np.abs(x) > 0.128) * (z > 0.70) * (y > 0.20) * 0.95)
        c = melanger(c, "#5A5C54", doux(0.585, 0.570, z))
        pp = (np.abs(x) < 0.118) & (y > 0.405)
        c = melanger(c, "#8F938A", pp * (z > 0.795) * 1.0)
        return melanger(c, CORAIL, ((np.abs(np.abs(x) - 0.090) < 0.011) & (y > 0.40) & (z < 0.80)) * 1.0)

    P.append(sculpter("sac", corps_, 0.0046, GRIS, "tissu", os="torse", budget=1100, peindre=bandes, dense=0.8))

    def rabat(v, n, c):
        x, y, z = v.T
        c = melanger(c, TURQUOISE, doux(0.108, 0.112, np.abs(x)))
        c = melanger(c, GRIS, (np.abs(np.abs(x) - 0.148) < 0.007) * 1.0)
        return melanger(c, "#4C4E47", (np.abs(z - 1.068) < 0.0045) * 0.8)

    P.append(sculpter("rabat", f.relief(rab, rides((0, 0.40, 1.08), (0, 0, 1), 0.09, 0.004, 0.036)), 0.0046, "#83867B", "tissu", os="torse", budget=480, peindre=rabat, dense=0.8))
    haut = demi_espace((0, 0, 0.722), (0, -0.10, 1))
    pq = moins(inter(cotes_, haut, k=0.006), miroir(boite((0.208, 0.268, 0.740), (0.038, 0.066, 0.050), rond=0.028)), k=0.004)
    P.append(sculpter("poches", pq, 0.0036, "#6A6C64", "tissu", os="torse", budget=520, dense=0.7, peindre=lambda v, n, c: melanger(c, "#46483F", doux(0.700, 0.706, v[:, 2]))))
    # sangles et boucles du dos
    sang = []
    for s in (1, -1):
        sang.append(tube([(s * 0.066, 0.452, 1.075), (s * 0.066, 0.452, 0.98), (s * 0.066, 0.449, 0.90), (s * 0.066, 0.447, 0.835)], [(0.0135, 0.0042)] * 4, haut=(0, 1, 0)))
    P.append(sculpter("sangles", union(*sang), 0.0026, "#4B4740", "tissu", os="torse", budget=130, dense=0.6))
    bo = [boite((s * 0.066, 0.456, 0.900), (0.019, 0.0070, 0.0135), rond=0.004) for s in (1, -1)] + [boite((0, 0.4495, 0.690), (0.030, 0.004, 0.010), rond=0.003)]
    P.append(sculpter("boucles", union(*bo), 0.0024, "#2B2B2A", "plastique", os="torse", budget=130, dense=0.5))
    # gourde bleue à droite, natte corail roulée à gauche
    g = union(cylindre((-0.208, 0.268, 0.60), (-0.208, 0.268, 0.800), 0.0385, rond=0.012), cylindre((-0.208, 0.268, 0.80), (-0.208, 0.268, 0.822), 0.022, rond=0.004), k=0.018)
    P.append(sculpter("gourde", g, 0.0030, "#1F5FB8", "vernis", os="torse", budget=220, dense=0.7, peindre=lambda v, n, c: melanger(c, "#D9DEE2", ((np.abs(v[:, 2] - 0.752) < 0.0035) | ((np.abs(v[:, 2] - 0.735) < 0.006) & (v[:, 0] < -0.226))) * 0.9)))
    bch = union(cylindre((-0.208, 0.268, 0.818), (-0.208, 0.268, 0.846), 0.0235, rond=0.005), tore((-0.208, 0.268, 0.856), 0.013, 0.0042, (1, 0, 0)), k=0.003)
    P.append(sculpter("bouchon", bch, 0.0024, "#C9CDD0", "metal", os="torse", budget=170, dense=0.6))
    natte = cylindre((0.208, 0.268, 0.615), (0.208, 0.268, 0.905), 0.040, rond=0.010)
    spire = lambda P: f.F(-0.0030) * (np.abs(np.sin(np.sqrt((P[:, 0] - 0.208) ** 2 + (P[:, 1] - 0.268) ** 2) * 340)) < 0.35) * (P[:, 2] > 0.895)
    P.append(sculpter("natte", f.relief(natte, spire), 0.0030, CORAIL, "tissu", os="torse", budget=240, dense=0.7, peindre=lambda v, n, c: melanger(c, "#3C3A36", (np.abs(v[:, 2] - 0.845) < 0.009) * 1.0)))
    # carte dépliée en accordéon, glissée derrière le rabat : inclinée vers l'arrière, elle laisse passer le bord du bob
    R0 = rot("y", 20) @ rot("x", -17)
    o = np.array([-0.118, 0.392, 1.160])
    plis = np.array([(-0.0960 + 0.0320 * i, 0.0118 * (-1) ** i * (0.82, 1.10, 0.95, 1.18, 0.90, 1.05, 0.80)[i]) for i in range(7)])
    vol = []
    for a, b in zip(plis, plis[1:]):
        t = np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0]))
        vol.append(boite((*(a + b) / 2, 0.068), (np.linalg.norm(b - a) / 2 + 0.0004, 0.0016, 0.088), rot("z", t), rond=0.0012))
    vol = union(*vol, k=0.0030)
    # un papier souvent replié : il ploie vers l'arrière et gondole en haut
    ploie = lambda x, z: 1.35 * np.maximum(z - 0.010, 0) ** 2 + 0.0042 * np.sin(x * 34 + 1) * np.clip(z / 0.12, 0, 1.3)

    def papier(P):
        q = (P - f.vec(o)) @ np.asarray(R0, f.F)
        q[:, 1] -= ploie(q[:, 0], q[:, 2]).astype(f.F)
        q[:, 2] -= (0.0040 * np.sin(q[:, 0] * 48)).astype(f.F)
        return vol(q) * 0.92

    pl, pt = leger.plie(plis, -0.020, 0.156, 0.0032)
    pl[:, 1] += ploie(pl[:, 0], pl[:, 2])
    P.append(sculpter("carte", libre(papier, o + R0 @ np.array([0, 0.012, 0.068]), 0.150), 0.0017, "#EFE3B4", "papier", os="torse", bas=(o + pl @ R0.T, pt), angle=40, dense=0.9,
                      peindre=lambda v, n, c: plan(((v - o) @ R0)[:, 0], ((v - o) @ R0)[:, 2], c)))
    # bretelles : du haut du sac, sur l'épaule, sous le bras
    br = []
    for s in (1, -1):
        pts = coller(dos, [(s * 0.086, 0.110, 0.905), (s * 0.104, 0.020, 0.925), (s * 0.118, -0.090, 0.860), (s * 0.150, -0.130, 0.760), (s * 0.196, -0.080, 0.660), (s * 0.210, 0.030, 0.600), (s * 0.165, 0.110, 0.580)], 0.007)
        pts = np.vstack([[s * 0.080, 0.205, 0.915], pts, [s * 0.140, 0.185, 0.575]])
        hs = f.gradient(dos, pts.astype(f.F))
        br.append(tube(pts, [(0.026, 0.0085)] * 5 + [(0.018, 0.006), (0.013, 0.0045), (0.013, 0.0045), (0.013, 0.0045)], haut=hs, n=33))
    P.append(sculpter("bretelles", union(*br), 0.0030, "#5C584C", "tissu", os="torse", budget=640, dense=0.8, peindre=lambda v, n, c: c * (0.92 + 0.10 * np.sin(v[:, 2] * 700))[:, None]))
    return P


def plan(x, z, c):
    """Carte routière : terres, eau, routes."""
    a = np.sin(x * 60 + 2 * np.sin(z * 45)) + np.sin(z * 52 + 1.5 * np.sin(x * 38 + 1))
    c = melanger(c, "#BFD9B0", doux(0.4, 0.7, a) * 0.9)
    c = melanger(c, "#9CCBD6", doux(-0.7, -1.0, a) * 0.95)
    r1, r2 = np.abs(z - 0.07 - 0.02 * np.sin(x * 50)), np.abs(x * 0.8 + z * 0.5 - 0.03 - 0.01 * np.sin(z * 90))
    return melanger(melanger(c, "#F2A33C", doux(0.0036, 0.0022, r1)), "#E4573F", doux(0.0028, 0.0016, r2))


def audioguide(j, ventre):
    """Audioguide rouge du musée, au bout de son cordon."""
    p, n = sur(ventre, -0.072, 0.600)
    c = p + n * 0.017
    R = np.stack([unite(np.cross(n, (0, 0, 1))) * -1, n * -1, unite(np.cross(unite(np.cross(n, (0, 0, 1))), n))], 1)
    R = R @ rot("y", 7)
    bo = boite(c, (0.030, 0.0135, 0.050), R, rond=0.011)

    def face(v, nn, col):
        o = (v - c) @ R
        av = o[:, 1] < -0.009
        col = melanger(col, "#2A2E33", (av & (np.abs(o[:, 0]) < 0.020) & (np.abs(o[:, 2] - 0.018) < 0.017)) * 1.0)
        col = melanger(col, "#86C7C2", (av & (np.abs(o[:, 0]) < 0.0165) & (np.abs(o[:, 2] - 0.018) < 0.0135)) * 0.55)
        g = np.zeros(len(v))
        for a in (-0.013, 0, 0.013):
            for b in (-0.010, -0.021, -0.032):
                g = np.maximum(g, ((o[:, 0] - a) ** 2 + (o[:, 2] - b) ** 2 < 0.0040 ** 2) * 1.0)
        return melanger(col, "#7E1512", g * av)

    # il sort du col et descend sur la veste : assez de points pour ne jamais passer dessous
    cordon = []
    for s in (1, -1):
        q = coller(ventre, courbe([(s * 0.066, -0.080, 0.952), (s * 0.068, -0.140, 0.880), (-0.022 + s * 0.052, -0.18, 0.765), (-0.070 + s * 0.012, -0.19, 0.665)], 14), 0.0045)
        cordon.append(np.vstack([q, [c + R[:, 2] * 0.050]]))
    return [sculpter("audioguide", bo, 0.0020, "#C62A24", "plastique", os=poids_tronc(j), budget=170, peindre=face, dense=1.3), sculpter("cordon", union(*(tube(q, 0.0034) for q in cordon)), 0.0018, "#2B2A2C", "tissu", os=poids_tronc(j), dense=0.4, bas=leger.joindre(*(leger.tuyau(q, 0.0034, 13, 4) for q in cordon)))]


LEVE = 50                                                                                 # degrés dont l'appareil pend quand elle ne cadre pas


def reflex(j, cou):
    """Gros reflex noir et argent ; modelé levé, puis laissé pendre au bout de sa sangle jaune. `cou` : la veste et son col, que la sangle contourne."""
    piv = j["pan"]
    R = rot("x", LEVE)
    q = lambda *a: piv + R @ (np.array(a, float) - piv)
    c = np.array([0.0, -0.325, 0.959])
    b = boite(c, (0.092, 0.034, 0.060), rond=0.013)
    b = union(b, boite(c + [-0.076, -0.018, -0.004], (0.022, 0.040, 0.052), rond=0.018), k=0.014)                       # poignée
    b = union(b, boite(c + [0.004, -0.006, 0.070], (0.036, 0.034, 0.026), rot("x", 0), rond=0.012), k=0.012)            # prisme
    b = union(b, cylindre(c + [-0.066, -0.010, 0.058], c + [-0.066, -0.010, 0.072], 0.0165, rond=0.002), cylindre(c + [0.064, 0.0, 0.058], c + [0.064, 0.0, 0.070], 0.0150, rond=0.002), k=0.001)
    b = union(b, union(*[tore(c + [s * 0.096, 0, 0.040], 0.0085, 0.0026, (0, 1, 0)) for s in (1, -1)]), k=0.001)

    def boitier(v, n, col):
        o = (v - piv) @ R + piv - c
        col = melanger(col, "#B9BCBE", ((o[:, 2] > 0.034) & (o[:, 2] < 0.0605) & (np.abs(o[:, 0]) < 0.094)) * 1.0)
        col = melanger(col, "#A7302A", (((o[:, 0] + 0.076) ** 2 + (o[:, 2] - 0.030) ** 2 < 0.0075 ** 2) & (o[:, 1] < -0.04)) * 1.0)
        return melanger(col, "#D9DCDD", ((np.abs(o[:, 0] - 0.004) < 0.022) & (np.abs(o[:, 2] - 0.070) < 0.0055) & (o[:, 1] < -0.036)) * 1.0)

    P = [sculpter("reflex", bouger(b, R=R, pivot=piv), 0.0026, "#232427", "cuir", os="pan", budget=620, peindre=boitier)]
    ax = np.array([0.006, -1, 0.0])
    l0 = c + [0.008, -0.030, -0.002]
    pas = [(0.0, 0.050), (0.030, 0.050), (0.034, 0.047), (0.078, 0.047), (0.082, 0.052), (0.134, 0.053), (0.140, 0.058), (0.166, 0.060)]
    obj = union(*[cylindre(l0 + ax * a[0], l0 + ax * (b_[0] + 0.001), a[1], b_[1], rond=0.002) for a, b_ in zip(pas, pas[1:])])

    def crans(P):
        s = -(P[:, 1] - f.F(l0[1]))
        a = np.arctan2(P[:, 0] - l0[0], P[:, 2] - l0[2])
        g = ((s > 0.040) & (s < 0.074)) | ((s > 0.090) & (s < 0.128))
        return f.F(0.0022) * np.sign(np.sin(a * 30)) * g

    obj = moins(f.relief(obj, crans), cylindre(l0 + ax * 0.150, l0 + ax * 0.20, 0.050, rond=0.002), k=0.001)

    def bague(v, n, col):
        o = (v - piv) @ R + piv
        s = -(o[:, 1] - l0[1])
        r = np.hypot(o[:, 0] - l0[0], o[:, 2] - l0[2])
        col = melanger(col, "#C9CDD0", (np.abs(s - 0.032) < 0.0025) * 1.0)
        col = melanger(col, "#D8552E", (np.abs(s - 0.137) < 0.0024) * 1.0)
        fond = (s > 0.140) & (r < 0.0495)
        verre = melanger(np.tile(f.lineaire("#1B2A3A"), (len(v), 1)), "#7E6FB0", np.exp(-((o[:, 0] - l0[0] + 0.016) ** 2 + (o[:, 2] - l0[2] - 0.018) ** 2) / 0.012 ** 2) * 0.8)
        verre = melanger(verre, "#D9F0F2", (((o[:, 0] - l0[0] - 0.014) / 0.010) ** 2 + ((o[:, 2] - l0[2] - 0.022) / 0.0055) ** 2 < 1) * 0.85)
        return np.where((fond & (np.abs(n @ (R @ np.array([0, -1.0, 0]))) > 0.6))[:, None], verre, col)

    P.append(sculpter("objectif", bouger(obj, R=R, pivot=piv), 0.0024, "#2A2B2E", "cuir", os="pan", budget=620, peindre=bague))
    att = [q(*(c + [s * 0.100, 0.0, 0.050])) for s in (1, -1)]
    # la sangle contourne le col par le dehors et repose sur les épaules, au-dessus des bretelles du sac
    tour = coller(cou, [(0.142, -0.128, 0.872), (0.156, -0.050, 0.900), (0.142, 0.052, 0.914), (0.078, 0.120, 0.922), (0, 0.140, 0.924), (-0.078, 0.120, 0.922), (-0.142, 0.052, 0.914), (-0.156, -0.050, 0.900), (-0.142, -0.128, 0.872)], [0.0165, 0.0200, 0.0225, 0.0205, 0.0100, 0.0205, 0.0225, 0.0200, 0.0165])
    ligne_ = np.vstack([[att[0], (0.118, -0.222, 0.790)], tour, [(-0.118, -0.222, 0.790), att[1]]])
    hs = f.gradient(cou, ligne_.astype(f.F))
    sg = tube(ligne_, [(0.010, 0.0032)] + [(0.0165, 0.0036)] * 11 + [(0.010, 0.0032)], haut=hs, n=49)

    def w(v):
        t = doux(-0.110, -0.215, v[:, 1])
        return {"torse": 1 - t, "pan": t}

    P.append(sculpter("sangle", sg, 0.0024, JAUNE, "tissu", os=w, budget=420, dense=0.7, peindre=lambda v, n, col: melanger(col, "#B97F18", (np.abs(np.sin(v[:, 2] * 260)) < 0.12) * 0.5)))
    return P


def mains(j):
    P = []
    for c, s in (("G", 1), ("D", -1)):
        w = j["main" + c]
        u = unite(w - j["avant" + c])
        d, po = ([(12, 22, 15, 6), (15, 25, 17, 2), (19, 28, 18, -3), (24, 32, 20, -8)], ((0.56, 0.70, 0.26), (0.88, 0.20, 0.26)))
        g, info = main(w + u * 0.004, u, (-s, 0, 0), (0, -0.4, 1), T=0.196, doigts=d, pouce=po, gros=1.22, r_bras=0.036)
        P.append(sculpter("main" + c, g, 0.0023, "#FFFFFF", "peau", os=poids_poignet(j, c), budget=880, dense=1.1, chair=True, peindre=peindre_main(info)))
    return P


PEAUX = {"tete_claire": "#F2C9B2", "tete_aicha": "#5B3522", "tete_mei": "#E8C9A8"}
