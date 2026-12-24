"""Archétype 4 : l'étudiante en beaux-arts. Grand blouson cobalt, cargo orange roulé, casque au cou, carnet à la hanche, pinceaux dans le sac."""
import numpy as np

import formes as f
import leger
from anatomie import main, peindre_main
from atelier import melanger, sculpter
from coiffure import calotte, lisiere, meche, meche_sur
from fabrique import alleger
from corps import JOUR, basket, entrejambe, jambes, manche, poids_bras, poids_jambes, poids_poignet, poids_tronc, sous, squelette, sur, poids_cheville
from formes import boite, coller, coque, creux, cylindre, demi_espace, doux, ell, entoile, inter, libre, loft, miroir, moins, rides, rot, somme, tore, tube, union, unite
from regard import autour, ouvertures, yeux
from tetes import carnation, deux_levres, ligne, paupieres_haut, poids_visage, sourcils, traits, visage

# visage en triangle doux : grand front caché par les cheveux, yeux écartés et bas, petit menton
GABARIT = dict(
    crane=((0, 0.022, 1.662), (0.158, 0.174, 0.152)),
    face=[(1.342, 0, -0.094, 0.026, 0.024, 0.045), (1.364, 0, -0.088, 0.060, 0.044, 0.075), (1.402, 0, -0.070, 0.106, 0.070, 0.110), (1.448, 0, -0.046, 0.144, 0.098, 0.135),
          (1.505, 0, -0.026, 0.161, 0.118, 0.152), (1.575, 0, -0.012, 0.163, 0.128, 0.164), (1.665, 0, 0.000, 0.154, 0.140, 0.166), (1.750, 0, 0.010, 0.124, 0.118, 0.146)],
    volumes=[((0.092, -0.086, 1.442), (0.050, 0.044, 0.042)), ((0, -0.114, 1.368), (0.030, 0.020, 0.020))],
    oeil=(0.0745, -0.093, 1.512, 0.054),
    oreille=((0.170, 0.038, 1.490), 0.058),
    cou=([(0, 0.060, 1.14), (0, 0.048, 1.28), (0, 0.032, 1.42)], [0.050, 0.044, 0.050]),
    arete=[((0, -0.134, 1.524), 0.0078), ((0, -0.147, 1.488), 0.0090), ((0, -0.159, 1.462), 0.0110)],
    nez=[((0, -0.165, 1.453), (0.0158, 0.0146, 0.0132)), ((0.0142, -0.152, 1.448), (0.0100, 0.0120, 0.0094))],
    narines=[((0.0078, -0.160, 1.4405), (0.0038, 0.0058, 0.0034))],
    joue=(0.106, -0.104, 1.446), rj=(0.040, 0.05, 0.032), large_machoire=0.10,
)


def sourcils_nets(peau, contour, axe, larg, couleur, epais=0.0055, D=None):
    """Sourcils découpés : un contour vu de face, à arêtes franches, plaqué sur l'arcade. `axe` et `larg` servent aux versions légères ; `D` : (contour, axe) du droit."""
    P = []
    for s, nom in ((1, "G"), (-1, "D")):
        q, a = (contour, axe) if s > 0 or D is None else D
        q = np.array(q, float) * [s, 1]
        L = ligne(peau, [(s * x, z) for x, z in a], 0.001)

        def bord(P, q=q):
            """Distance signée au polygone, dans le plan du visage."""
            p, d, dans = P[:, [0, 2]].astype(float), np.full(len(P), 1e9), np.zeros(len(P), bool)
            for i in range(len(q)):
                u, w = q[i], q[(i + 1) % len(q)]
                e, h = w - u, p - u
                t = np.clip(h @ e / (e @ e), 0, 1)
                d = np.minimum(d, np.hypot(*(h - t[:, None] * e).T))
                dans ^= ((u[1] > p[:, 1]) != (w[1] > p[:, 1])) & (p[:, 0] < u[0] + (p[:, 1] - u[1]) * e[0] / (e[1] if abs(e[1]) > 1e-9 else 1e-9))
            return np.maximum(np.where(dans, -d, d), P[:, 1] - 0.02)

        c = np.array([q[:, 0].mean(), L[:, 1].mean(), q[:, 1].mean()])
        forme = inter(libre(lambda P: peau(P) - f.F(epais), c, float(np.abs(q[:, 0] - c[0]).max()) + 0.012), libre(bord), k=0.0016)
        P.append(sculpter("sourcil" + nom, forme, 0.0011, couleur, "cheveux", os="sourcil" + nom, tete=True, bas=leger.tuyau(L, [(w, epais) for w in larg], 10, 8, haut=(0, -1, 0.15)),
                          loin=leger.tuyau(L, [(w, epais) for w in larg], 5, 5, haut=(0, -1, 0.15), calotte=0)))
    return P


def anneaux(x=0.178, couleur="#B9BEC3", hauts=True):
    """Créole d'argent au lobe, deux petits anneaux au bord de l'oreille."""
    G = [tore((s * x, 0.024, 1.412), 0.0185, 0.0050, (0.75 * s, 0.65, 0)) for s in (1, -1)]
    if hauts:
        G += [tore((x + 0.018, 0.050, 1.526 - i * 0.020), 0.0090, 0.0028, (0.2, 0.4, 1)) for i in range(2)]
    return sculpter("anneaux", union(*G), 0.0014, couleur, "metal", budget=330, dense=0.6, tete=True)


def tete_lea():
    peau, sss, chev = "#EBC3AC", "#DD8070", "#784A32"
    g = dict(GABARIT)
    # deux trapèzes : l'œil droit pèse sous une barre basse, le gauche s'ouvre sous un sourcil cassé
    g["regard"] = dict(nez=(-0.73, -0.15), tempe=(0.86, -0.04), haut=[(-0.58, 0.15), (-0.46, 0.250), (-0.05, 0.305), (0.46, 0.335), (0.64, 0.255)], bas=[(-0.58, -0.33), (-0.42, -0.40), (0.05, -0.43), (0.44, -0.42), (0.64, -0.31)],
                       pli=(0.05, 0.10, 0.12), chair=(0.215, 0.110), fond=0.04, raccord=0.50,
                       D=dict(nez=(-0.73, -0.13), tempe=(0.86, -0.07), haut=[(-0.57, 0.03), (-0.46, 0.075), (-0.05, 0.075), (0.42, 0.085), (0.64, 0.055)], bas=[(-0.58, -0.32), (-0.42, -0.38), (0.05, -0.405), (0.44, -0.39), (0.64, -0.30)], pli=(0.05, 0.17, 0.08)))
    g["bouche"] = dict(pts=[(-0.042, 1.3985), (-0.024, 1.3945), (-0.004, 1.3955), (0.016, 1.3950), (0.036, 1.3885)], haut=0.0078, bas=0.0120, avance=0.002, retrait=0.002, fente=0.0014)
    g["rides"] = [([(-0.018, 1.548), (-0.014, 1.562), (-0.016, 1.576)], 0.0050, 0.0030), ([(-0.048, 1.408), (-0.053, 1.399), (-0.050, 1.390)], 0.0050, 0.0030)]
    g["fard_joue"] = 0.10
    nue, rep = visage(g)
    bouche = lambda v, c: deux_levres(c, v, rep["bouche"], "#BF7E6E", "#D18C7C", (0.0105, 0.0165), 0.62)

    def plus(v, n, c):
        c = bouche(v, c)
        return melanger(c, "#6E4030", doux(0.0032, 0.0019, np.linalg.norm(v[:, [0, 2]] - [0.101, 1.459], axis=1)) * (v[:, 1] < 0) * 0.80)          # grain de beauté

    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, force=1.05, plus=plus), budget=2500, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#87917F", t_iris=0.385, vers=(0, 0), lueur=0.45)
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.028, 1.578), (0.064, 1.596), (0.100, 1.622), (0.108, 1.624), (0.116, 1.618), (0.142, 1.584)], [0.0095, 0.0130, 0.0135, 0.0130, 0.0120, 0.0062], "#4A2B1D", avance=0.003, sillons=(7, 0.0020),
                  D=[(0.022, 1.5445), (0.050, 1.5485), (0.080, 1.5510), (0.104, 1.5520), (0.124, 1.5515), (0.146, 1.5480)])
    vol = union(ell((0, 0.028, 1.662), (0.172, 0.190, 0.166)), f.gonfler(rep["lisse"], 0.008), k=0.020)       # les cheveux relevés partent de la nuque
    base = calotte(vol, lisiere((0, 0.02, 0), [(0, 1.692), (30, 1.684), (48, 1.650), (60, 1.592), (72, 1.548), (90, 1.532), (106, 1.488), (135, 1.424), (180, 1.408)]))
    c = np.array([0, 0.040, 1.846])
    M = [base]
    for a, z0, w in ((-150, 1.45, 0.038), (-115, 1.50, 0.036), (-84, 1.58, 0.034), (-55, 1.68, 0.036), (55, 1.68, 0.036), (84, 1.58, 0.034), (115, 1.50, 0.036), (150, 1.45, 0.038), (180, 1.43, 0.038)):
        r = np.radians(a)
        d = np.array([np.sin(r), -np.cos(r)])
        M.append(meche_sur(vol, [(d[0] * 0.17, 0.028 + d[1] * 0.19, z0), (d[0] * 0.170, 0.028 + d[1] * 0.183, (z0 + 1.80) / 2 + 0.02), (d[0] * 0.095, 0.034 + d[1] * 0.10, 1.806), (d[0] * 0.030, 0.040 + d[1] * 0.03, 1.836)], [w * 0.5, w, w, w * 0.6], h=0.002, epais=0.36, sillons=(5, 0.0036)))
    # chignon noué à la va-vite : les mèches s'enroulent autour d'un cœur plein, se recouvrent, et leurs pointes s'échappent
    noyau = c + [0, 0, 0.044]
    M.append(ell(noyau, (0.104, 0.094, 0.066)))
    for a0, tour, e0, e1, loin, w in ((-150, 170, -30, 14, 1.34, 0.050), (-60, 165, -34, 22, 1.42, 0.054), (30, 160, -30, 10, 1.30, 0.050), (120, 165, -32, 26, 1.44, 0.052), (-20, -150, -10, 52, 1.36, 0.046), (170, -155, -12, 48, 1.46, 0.046), (75, -140, 8, 74, 1.40, 0.042)):
        t = np.linspace(0, 1, 6)
        a, e = np.radians(a0 + tour * t), np.radians(e0 + (e1 - e0) * t ** 1.3)
        d = np.stack([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)], 1)
        ray = np.interp(t, [0, 0.62, 1], [0.92, 1.04, loin])
        M.append(meche(noyau + d * [0.112, 0.102, 0.078] * ray[:, None], w * np.array([0.60, 0.95, 1.08, 1.0, 0.72, 0.16]), epais=0.46, haut=d, sillons=(5, 0.0046), n=29))
    # frange balayée et pattes
    for pts, w in ((((0.034, -0.140, 1.772), (-0.072, -0.206, 1.752), (-0.172, -0.200, 1.680), (-0.240, -0.166, 1.580), (-0.262, -0.150, 1.496)), (0.036, 0.064, 0.070, 0.050, 0.010)), (((-0.02, -0.145, 1.776), (-0.120, -0.176, 1.730), (-0.196, -0.146, 1.630), (-0.222, -0.118, 1.520), (-0.214, -0.106, 1.440)), (0.028, 0.050, 0.050, 0.032, 0.006)),
                   (((0.020, -0.140, 1.776), (0.108, -0.184, 1.766), (0.186, -0.138, 1.706), (0.236, -0.092, 1.612)), (0.034, 0.058, 0.054, 0.014)), (((0.055, -0.110, 1.800), (0.156, -0.110, 1.790), (0.240, -0.060, 1.742), (0.292, -0.036, 1.672)), (0.034, 0.052, 0.046, 0.010)),
                   (((-0.060, -0.110, 1.800), (-0.172, -0.112, 1.780), (-0.262, -0.074, 1.706), (-0.308, -0.050, 1.624)), (0.034, 0.054, 0.048, 0.010))):
        M.append(meche(pts, list(w), epais=0.42, haut=[(0, -0.6, 1), (np.sign(pts[1][0]) * 0.2, -1, 0.6), (np.sign(pts[2][0]) * 0.8, -0.8, 0.3)] + [(np.sign(pts[-1][0]), -0.4, 0.1)] * (len(pts) - 3), sillons=(5, 0.0050)))
    M.append(meche([(0.160, -0.034, 1.660), (0.180, -0.054, 1.570), (0.180, -0.068, 1.490)], [0.022, 0.020, 0.003], haut=(1, -0.6, 0)))
    P.append(sculpter("cheveux", union(*M, k=0.008), 0.0027, chev, "cheveux", budget=3600, tete=True, peindre=lambda v, n, col: melanger(melanger(col, "#B0673A", doux(0.15, 0.85, n[:, 2]) * 0.55), "#4A2A1C", doux(1.56, 1.42, v[:, 2]) * 0.5)))
    P.append(crayon((-0.300, 0.004, 1.826), (0.318, 0.066, 1.958), 0.0195))                 # planté au travers du chignon, derrière les mèches de devant
    P.append(anneaux())
    return P, g


def crayon(a, b, r):
    """Crayon géant : gomme, virole, corps à six pans, bois taillé, mine."""
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    d = (b - a) / L
    Rq = f.repere(d)

    def forme(P):
        o = (P - f.vec(a)) @ np.asarray(Rq, f.F)
        s = o[:, 2]
        x, y = np.abs(o[:, 0]), np.abs(o[:, 1])
        hexa = np.maximum(x, x * 0.5 + y * 0.866)
        rond = np.sqrt(x * x + y * y)
        q = np.where((s < 0.040) | (s > L - 0.066), rond, hexa)
        ray = np.interp(s, [0, 0.004, 0.017, 0.0171, 0.038, 0.0381, L - 0.066, L - 0.002, L], [r * 0.74, r * 0.90, r * 0.90, r * 0.98, r * 0.98, r, r * 1.02, 0.0016, 0.0008])
        ray = ray + 0.0007 * np.sin(s * 1100) * ((s > 0.019) & (s < 0.036))
        return np.maximum((q - ray) * 0.95, np.maximum(-s, s - L))

    def teinte(v, n, c):
        s = (v - a) @ d
        c = melanger(c, "#D98292", doux(0.0178, 0.0170, s))
        c = melanger(c, "#B9BEC3", (s > 0.0174) * (s < 0.0380) * 1.0)
        vague = 0.004 * np.cos(np.arctan2((v - a) @ Rq[:, 0], (v - a) @ Rq[:, 1]) * 6)
        c = melanger(c, "#E9C393", doux(L - 0.062, L - 0.058, s + vague))
        return melanger(c, "#2B2A2E", doux(L - 0.020, L - 0.018, s))

    return sculpter("crayon", libre(forme, (a + b) / 2, L / 2 + r), 0.0021, "#F2B62B", "plastique", budget=260, tete=True, dense=0.9, peindre=teinte)


def tete_ines():
    peau, sss, chev = "#72432B", "#943F2A", "#1E191A"
    g = dict(GABARIT)
    g["nez"] = [((0, -0.166, 1.454), (0.0190, 0.0156, 0.0142)), ((0.0178, -0.152, 1.449), (0.0122, 0.0136, 0.0106))]
    g["narines"] = [((0.0098, -0.161, 1.4405), (0.0046, 0.0064, 0.0036))]
    # une amande qui file vers la tempe, le bord du bas tendu ; elle seule souligne ses yeux
    g["regard"] = dict(nez=(-0.76, -0.14), tempe=(0.88, 0.05), haut=[(-0.46, 0.15), (0.0, 0.245), (0.48, 0.24)], bas=[(-0.48, -0.33), (0.04, -0.375), (0.52, -0.20)], pli=(0.03, 0.15, 0.13), chair=(0.225, 0.110), fond=0, raccord=0.60,
                       trait=("#15100F", 0.125), D=dict(pli=(0.02, 0.13, 0.12), bas=[(-0.48, -0.32), (0.04, -0.345), (0.52, -0.175)]))
    g["bouche"] = dict(pts=[(-0.047, 1.3915), (-0.027, 1.3965), (-0.008, 1.3950), (0.010, 1.3945), (0.030, 1.4025), (0.052, 1.4170)], haut=0.0118, bas=0.0150, avance=0.003, retrait=0.002, fente=0.0014)
    g["rides"] = [([(0.056, 1.432), (0.066, 1.418), (0.064, 1.402)], 0.0070, 0.0026)]
    g["fard_joue"] = 0.06
    nue, rep = visage(g)
    bouche = lambda v, n, c: deux_levres(c, v, rep["bouche"], "#4E2A20", "#8A4A3E", (0.0165, 0.0220))
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, force=0.95, plus=bouche), budget=2500, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#684427", t_iris=0.45, vers=(0, 0), blanc="#EADFD0", lueur=0.35)
    P += paupieres_haut(g, peau, sss)
    P += sourcils_nets(rep["lisse"], [(0.031, 1.580), (0.034, 1.600), (0.108, 1.628), (0.150, 1.601), (0.110, 1.611), (0.070, 1.597)], [(0.035, 1.590), (0.070, 1.606), (0.108, 1.619), (0.144, 1.603)], [0.0095, 0.0100, 0.0088, 0.0030], chev,
                       D=([(0.030, 1.574), (0.033, 1.593), (0.108, 1.606), (0.150, 1.582), (0.109, 1.590), (0.070, 1.585)], [(0.034, 1.583), (0.070, 1.591), (0.108, 1.598), (0.144, 1.585)]))
    vol = ell((0, 0.026, 1.660), (0.168, 0.187, 0.164))
    zl = lisiere((0, 0.02, 0), [(0, 1.704), (30, 1.696), (50, 1.652), (62, 1.592), (74, 1.548), (90, 1.532), (106, 1.488), (135, 1.424), (180, 1.408)])
    M = [calotte(vol, zl, k=0.008)]
    G = np.array([0, 0.052, 1.846])
    for a in np.linspace(-170, 170, 17):
        r = np.radians(a)
        d = np.array([np.sin(r), -np.cos(r)])
        z0 = float(zl(np.array([[d[0] * 0.16, 0.02 + d[1] * 0.17, 1.6]]))[0]) + 0.006
        M.append(meche_sur(vol, [(d[0] * 0.168, 0.024 + d[1] * 0.184, z0), (d[0] * 0.148, 0.030 + d[1] * 0.160, max((z0 + 1.80) / 2, 1.740 if abs(a) < 60 else 1.65)), (d[0] * 0.084, 0.042 + d[1] * 0.088, 1.806), (d[0] * 0.028, 0.050 + d[1] * 0.03, 1.836)],
                           [0.0076, 0.0200, 0.0195, 0.0124], h=[-0.002, 0.003, 0.003, 0.003], epais=0.62, sillons=(4, 0.0022)))
    P.append(sculpter("cheveux", union(*M, k=0.003), 0.0024, chev, "laine", budget=1500, tete=True))
    # locks : un palmier qui part du chouchou et retombe jusqu'aux épaules
    h = np.random.default_rng(7)
    grain = lambda s, a: 0.0026 * np.sin(s * 330 + 1.7 * np.sin(s * 90)) ** 2 + 0.0015 * np.sin(s * 140 + 2 * a)
    H, fines, loin = [], [], []

    def lock(a, r, *pts):
        r = r * h.uniform(0.74, 1.14)                                                      # aucune n'a le calibre de sa voisine
        t = np.radians(a + h.uniform(-3, 3))
        d = np.array([np.sin(t), -np.cos(t)])
        q = [G + [d[0] * 0.020, d[1] * 0.016, 0.006]]
        for x, z in pts:
            q.append([d[0] * x + h.uniform(-0.006, 0.006), 0.042 + d[1] * x * 0.94 + h.uniform(-0.006, 0.006), z + h.uniform(-0.008, 0.008)])
        R = [r * 0.80] + [r] * (len(q) - 2) + [r * 0.72]
        H.append(tube(q, R, motif=grain, haut=(0, 0, 1), n=4 * len(q) + 1))
        fines.append(leger.tuyau(q, R, 2 * len(q), 6, maigre=0.0012))
        loin.append(leger.tuyau(q, R, 4, 3, calotte=0))

    # leur poids les plaque au crâne : elles montent à peine au sortir du chouchou, puis tombent droit
    for i, a in enumerate(np.linspace(66, 294, 14)):                                       # sous la masse ; sur les côtés, elles s'arrêtent au-dessus du casque
        lock(a, 0.0240, (0.104, 1.866), (0.180, 1.770), (0.203, 1.610), (0.199, 1.415 + 0.030 * ((i * 5) % 3) - 0.040 * (105 < a < 255)))
    for i, a in enumerate(np.linspace(58, 302, 14)):                                       # la grande couronne
        lock(a, 0.0262, (0.118, 1.896), (0.206, 1.812), (0.241, 1.650), (0.243, 1.470 + 0.040 * ((i * 7) % 3)))
    for i, a in enumerate(np.linspace(46, 314, 11)):                                       # les plus courtes, par-dessus
        lock(a + 5, 0.0250, (0.112, 1.921), (0.206, 1.866), (0.262, 1.752), (0.274, 1.610 + 0.044 * ((i * 3) % 4)))
    for i, a in enumerate((18, 70, 122, 180, 238, 290, 342)):                              # touffe
        lock(a, 0.0240, (0.048, 1.910 + 0.010 * (i % 2)), (0.096, 1.930 - 0.012 * (i % 3)), (0.146, 1.880 - 0.022 * (i % 2)))
    P.append(sculpter("locks", union(*H, k=0.003), 0.0028, "#2A2020", "laine", os="meche", tete=True, dense=0.8, cache="locks", bas=leger.joindre(*fines), loin=leger.joindre(*loin),
                      peindre=lambda v, n, c: melanger(c, "#5A3B2C", doux(0.35, 0.95, np.sin(v[:, 2] * 330 + v[:, 0] * 210) * np.sin(v[:, 1] * 260)) * 0.35)))
    ch = tore((0, 0.036, 1.856), 0.050, (0.0215, 0.0205), (0, -0.42, 1))
    fronce = lambda P: f.F(0.0056) * np.sin(np.arctan2(P[:, 0], P[:, 1] - 0.036) * 11 + 5 * (P[:, 2] - 1.856) * 20)
    P.append(sculpter("chouchou", f.relief(ch, fronce), 0.0022, "#E8702C", "tissu", budget=420, tete=True, dense=0.8))
    P.append(anneaux())
    g["meche"] = tuple(G)
    return P, g


def tete_hana():
    peau, sss, chev = "#EAD0B4", "#CF856A", "#1B1E26"
    g = dict(GABARIT)
    g["face"] = [(1.340, 0, -0.092, 0.030, 0.026, 0.045), (1.364, 0, -0.086, 0.068, 0.046, 0.075), (1.402, 0, -0.068, 0.116, 0.072, 0.110), (1.448, 0, -0.046, 0.150, 0.098, 0.135),
                 (1.505, 0, -0.026, 0.163, 0.118, 0.152), (1.575, 0, -0.012, 0.163, 0.128, 0.164), (1.665, 0, 0.000, 0.154, 0.140, 0.166), (1.750, 0, 0.010, 0.124, 0.118, 0.146)]
    # trente heures debout : la paupière pèse, le coin tombe, l'iris repose sur le bord du bas
    g["regard"] = dict(nez=(-0.76, 0.00), tempe=(0.79, -0.14), haut=[(-0.46, 0.215), (-0.04, 0.275), (0.42, 0.145)], bas=[(-0.48, -0.310), (-0.02, -0.390), (0.44, -0.355)], pli=(0.05, 0.16, 0.15), chair=(0.215, 0.105), fond=0, raccord=0.60,
                       D=dict(haut=[(-0.46, 0.165), (-0.04, 0.205), (0.42, 0.085)], pli=(0.05, 0.20, 0.17)))
    g["bouche"] = dict(pts=[(-0.033, 1.3890), (-0.015, 1.3915), (0.002, 1.3900), (0.018, 1.3920), (0.034, 1.3895)], haut=0.0085, bas=0.0118, avance=0.002, retrait=0.002, fente=0.0014)
    g["relief"] = somme(*(x for s in (1, -1) for x in (autour(g, s, "bas", 0.27, -0.74, 0.02, 0.0070, 0.0018),)))
    g["fard_joue"] = 0.05
    nue, rep = visage(g)
    bouche = lambda v, c: deux_levres(c, v, rep["bouche"], "#B9776C", "#CB8A7C", (0.0115, 0.0165), 0.70)

    def plus(v, n, c):
        for o in ouvertures(g):                                                        # cerne prune : une demi-lune qui part du coin du nez
            x, z = o.s * (v[:, 0] - o.c[0]) / o.r, (v[:, 2] - o.c[2]) / o.r
            u = np.clip((x + 1.02) / 1.55, 0, 1)
            haut = np.interp(x, [-1.02, -0.80, -0.48, -0.02, 0.44, 0.60], [-0.10, -0.12, -0.41, -0.49, -0.455, -0.39])
            d = (haut - z) / np.maximum(0.46 * np.sin(np.pi * u ** 0.75) ** 0.8, 0.02)
            c = melanger(c, "#94606E", doux(-0.15, 0.35, d) * doux(1.10, 0.20, d) * doux(0.0, 0.22, u) * doux(1.0, 0.45, u) * (v[:, 1] < o.c[1]) * 0.40)
        return bouche(v, c)

    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, plus=plus), budget=2500, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#6A4632", t_iris=0.43, vers=(0, 3), lueur=0.45, blanc="#EFE3DA")
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.032, 1.602), (0.062, 1.601), (0.098, 1.592), (0.130, 1.578)], [0.0082, 0.0092, 0.0076, 0.0040], chev, avance=0.002, sillons=(5, 0.0012), D=[(0.030, 1.592), (0.060, 1.592), (0.096, 1.584), (0.128, 1.571)])
    vol = ell((0, 0.026, 1.662), (0.176, 0.192, 0.166))
    M = [calotte(vol, lisiere((0, 0.02, 0), [(0, 1.700), (28, 1.686), (46, 1.640), (58, 1.580), (72, 1.530), (88, 1.500), (104, 1.450), (135, 1.396), (180, 1.380)])),
         union(ell((0.004, -0.044, 1.772), (0.122, 0.112, 0.062)), ell((0.0, 0.030, 1.812), (0.110, 0.100, 0.036)), k=0.030)]          # le plein sous la frange et la couronne : aucun jour entre les mèches
    fines = []

    def coque_(pts, w, epais, haut, sillons, dans=M, n=9, m=7):
        dans.append(meche(pts, list(w), epais=epais, haut=haut, sillons=sillons))
        (fines if dans is M else fines_b).append(leger.tuyau(pts, [(k, k * epais) for k in w], n, m, haut=haut, maigre=sillons[1] * 0.40))
        if dans is not M:
            loin_b.append(leger.tuyau(pts, [(k, k * epais) for k in w], 6, 5, haut=haut, calotte=0))

    h = np.random.default_rng(5)
    s0 = np.array([0.012, 0.040, 1.832])
    for k, a in enumerate(np.linspace(56, 304, 14)):                                       # couche du dessus, pointes retroussées
        r = np.radians(a + h.uniform(-6, 6))
        d = np.array([np.sin(r), -np.cos(r)])
        zb = 1.585 + 0.040 * (k % 3) + h.uniform(-0.012, 0.012)
        g_ = h.uniform(0.86, 1.10)
        coque_([s0 + [d[0] * 0.01, d[1] * 0.01, 0], (d[0] * 0.112, 0.030 + d[1] * 0.120, 1.826), (d[0] * 0.194, 0.028 + d[1] * 0.206, 1.734), (d[0] * 0.226, 0.028 + d[1] * 0.234, zb + 0.030), (d[0] * (0.262 + 0.030 * (k % 2)), 0.030 + d[1] * 0.266, zb - 0.022)],
               (0.026, 0.050 * g_, 0.060 * g_, 0.046 * g_, 0.006), 0.42, [(0, 0, 1), (d[0] * 0.5, d[1] * 0.5, 1), (d[0], d[1], 0.4), (d[0], d[1], 0.1), (d[0] * 0.3, d[1] * 0.3, 1)], (7, 0.0042))
    for k, a in enumerate(np.linspace(62, 298, 14)):                                       # couche du dessous, sur la nuque
        r = np.radians(a + h.uniform(-5, 5))
        d = np.array([np.sin(r), -np.cos(r)])
        zb = 1.396 + 0.030 * ((k * 5) % 3) + h.uniform(-0.010, 0.010)
        g_ = h.uniform(0.88, 1.12)
        coque_([(d[0] * 0.176, 0.028 + d[1] * 0.192, 1.680), (d[0] * 0.202, 0.028 + d[1] * 0.210, 1.580), (d[0] * 0.206, 0.028 + d[1] * 0.208, zb + 0.070), (d[0] * 0.214, 0.030 + d[1] * 0.214, zb + 0.010), (d[0] * (0.232 + 0.026 * (k % 2)), 0.032 + d[1] * 0.236, zb - 0.036)],
               (0.026, 0.050 * g_, 0.050 * g_, 0.036 * g_, 0.005), 0.42, [(d[0], d[1], 0.1)] * 5, (7, 0.0042))
    for pts, w in ((((0.030, -0.030, 1.834), (0.072, -0.160, 1.782), (0.138, -0.180, 1.676), (0.186, -0.146, 1.560), (0.214, -0.124, 1.466)), (0.020, 0.036, 0.034, 0.022, 0.003)), (((0.012, -0.060, 1.830), (0.024, -0.176, 1.762), (0.044, -0.190, 1.684), (0.066, -0.184, 1.624)), (0.014, 0.024, 0.018, 0.002)),
                   (((0.0, 0.05, 1.826), (-0.036, 0.030, 1.876), (-0.104, 0.010, 1.896), (-0.176, -0.010, 1.862)), (0.022, 0.032, 0.024, 0.002)), (((0.02, 0.05, 1.826), (0.066, 0.060, 1.872), (0.146, 0.060, 1.856)), (0.022, 0.028, 0.002))):
        coque_(pts, w, 0.5, [(0.1, -1, 0.5)] * len(pts), (6, 0.0032), n=8, m=6)
    tout = union(*M, k=0.004)
    P.append(sculpter("cheveux", tout, 0.0027, chev, "cheveux", tete=True, bas=leger.joindre(alleger(*f.mailler(M[0], 0.005), 700), *fines), loin=alleger(*f.mailler(tout, 0.004), 620),
                      peindre=lambda v, n, c: melanger(c, "#38404F", doux(0.3, 0.95, n[:, 2]) * 0.55)))
    B, fines_b, loin_b = [], [], []
    # la mèche bleue : trois brins qui partent de la même racine, se séparent vers la tempe et rentrent sous la joue
    ori = [(0, -0.4, 1), (-0.2, -1, 0.6), (-0.5, -1, 0.3), (-0.8, -0.8, 0.1), (-0.8, -0.8, 0), (-0.8, -0.8, 0)]
    coque_([(0.010, -0.010, 1.842), (-0.052, -0.150, 1.800), (-0.128, -0.188, 1.696), (-0.176, -0.176, 1.580), (-0.192, -0.160, 1.468), (-0.170, -0.148, 1.370)], (0.028, 0.052, 0.060, 0.050, 0.032, 0.005), 0.42, ori, (7, 0.0036), B, 12, 8)
    coque_([(0.006, -0.014, 1.844), (-0.026, -0.164, 1.796), (-0.088, -0.206, 1.700), (-0.138, -0.200, 1.606), (-0.162, -0.186, 1.520), (-0.152, -0.178, 1.452)], (0.022, 0.040, 0.044, 0.036, 0.022, 0.004), 0.46, ori, (6, 0.0032), B, 10, 7)
    coque_([(0.000, 0.004, 1.842), (-0.076, -0.120, 1.806), (-0.160, -0.142, 1.704), (-0.204, -0.130, 1.594), (-0.216, -0.118, 1.500), (-0.202, -0.108, 1.428)], (0.022, 0.040, 0.044, 0.036, 0.022, 0.004), 0.46, ori, (6, 0.0032), B, 10, 7)
    coque_([(-0.010, -0.020, 1.840), (-0.006, -0.172, 1.788), (-0.032, -0.194, 1.710), (-0.062, -0.190, 1.636)], (0.016, 0.028, 0.022, 0.002), 0.45, [(0, -1, 0.4)] * 4, (6, 0.0030), B, 8, 6)
    coque_([(0.034, -0.010, 1.840), (0.112, -0.146, 1.784), (0.174, -0.134, 1.672), (0.208, -0.104, 1.560), (0.232, -0.094, 1.474)], (0.016, 0.034, 0.034, 0.024, 0.003), 0.45, [(0.7, -0.8, 0.3)] * 5, (6, 0.0030), B, 9, 6)
    coque_([(-0.190, -0.140, 1.600), (-0.236, -0.108, 1.536), (-0.276, -0.094, 1.500)], (0.022, 0.024, 0.003), 0.45, [(-0.5, -0.6, 0.8)] * 3, (6, 0.0030), B, 7, 6)
    P.append(sculpter("mechebleue", union(*B, k=0.004), 0.0023, "#2CA6B8", "cheveux", tete=True, bas=leger.joindre(*fines_b), loin=leger.joindre(*loin_b), peindre=lambda v, n, c: melanger(c, "#15707F", doux(1.79, 1.86, v[:, 2]) * 0.8)))
    P.append(anneaux(0.182, hauts=False))
    return P, g


# --- corps ------------------------------------------------------------------

ECHELLE = 0.96
SANS_FOULE = ("cordons", "rivets", "spirale")
COBALT, ECRU, ORANGE, BORDEAUX = "#2E5AA8", "#DCD3C2", "#E06B2E", "#6E2438"
# carnet contre la hanche droite, main gauche dans la poche : angles trouvés par pose.atteindre
CARNET = {"brasD": (62.6, 51.6, -52.3), "avantD": (-40.0, -47.7, 0), "mainD": (20.9, -13.6, 7.2), "brasG": (57.8, -61.3, 46.0), "avantG": (-50.4, 46.0, 0), "mainG": (33.2, 16.7, 4.9)}
# en marchant, la main gauche tient la sangle à hauteur de poitrine : pendante, elle traverserait le sac
SANGLE = {"brasG": (-1.2, -42.6, 4.7), "avantG": (-71.2, 20.8, 0), "mainG": (-59.8, 22.5, -27.0)}


def corps():
    j = squelette(bassin=0.660, taille=0.735, cou=(0, 0.0, 1.157), epaule=(0.126, 0.010, 0.988), hanche=(0.072, 0.0, 0.615), genou=(0.086, -0.012, 0.400), cheville=(0.092, 0.015, 0.183), bras=0.235, avant=0.215, ecart=24, flexion=36, devant=6)
    j["pan"] = np.array([0.215, -0.050, 0.640])
    P = []
    # tee-shirt ample
    T = [(1.075, 0, 0.012, 0.060, 0.056, 0.058), (1.040, 0, 0.008, 0.094, 0.066, 0.074), (0.990, 0, 0.004, 0.128, 0.086, 0.090), (0.900, 0, 0.000, 0.138, 0.102, 0.094), (0.800, 0, -0.002, 0.134, 0.104, 0.092), (0.700, 0, -0.002, 0.146, 0.112, 0.102), (0.612, 0, -0.002, 0.156, 0.118, 0.112)]
    tee = f.relief(loft(T, expo=2.15, rond=0.010), somme(rides((0.06, -0.10, 0.73), (0.6, 0, 1), 0.08, 0.0050, 0.050), rides((-0.07, -0.10, 0.77), (-0.5, 0, 1), 0.09, 0.0045, 0.056), lambda P: f.F(0.0035) * np.sin(np.arctan2(P[:, 0], -P[:, 1]) * 5 + 1) * doux(0.78, 0.64, P[:, 2]).astype(f.F)))
    tee = moins(tee, ell((0, -0.030, 1.105), (0.062, 0.074, 0.060)), k=0.006)
    tee = f.relief(tee, lambda P: f.F(0.0030) * doux(0.0135, 0.0105, np.abs(np.sqrt((P[:, 0] / 0.062) ** 2 + ((P[:, 1] + 0.030) / 0.074) ** 2 + ((P[:, 2] - 1.105) / 0.060) ** 2) - 1.10) * 0.066).astype(f.F))
    P.append(sculpter("tee", tee, 0.0036, ECRU, "tissu", os=poids_tronc(j), budget=900))
    # blouson ouvert
    S = [(1.070, 0, 0.006, 0.070, 0.064, 0.066), (1.034, 0, 0.008, 0.122, 0.082, 0.090), (0.988, 0, 0.006, 0.162, 0.106, 0.110), (0.900, 0, 0.002, 0.176, 0.124, 0.122), (0.800, 0, 0.000, 0.182, 0.132, 0.130), (0.700, 0, 0.000, 0.190, 0.140, 0.140), (0.655, 0, 0.000, 0.184, 0.136, 0.137), (0.622, 0, 0.000, 0.172, 0.126, 0.128)]
    plein = loft(S, expo=2.25, rond=0.012)
    ouvre = lambda z: np.interp(z, [0.62, 0.74, 0.90, 1.00, 1.07], [50, 45, 37, 30, 24])

    def fente(P):
        a = np.abs(np.degrees(np.arctan2(P[:, 0], -P[:, 1])))
        return (a - ouvre(P[:, 2])) * 0.01745 * np.sqrt(P[:, 0] ** 2 + P[:, 1] ** 2) * 0.85

    bl = moins(moins(plein, inter(f.gonfler(plein, -0.012), demi_espace((0, 0, 0.640), (0, 0, -1)), k=0.004), k=0.003), libre(fente), k=0.008)
    bl = f.relief(bl, somme(creux([(0.144, -0.098, 0.662), (0.178, -0.050, 0.662), (0.185, 0.02, 0.662), (0.10, 0.13, 0.662), (-0.10, 0.13, 0.662), (-0.185, 0.02, 0.662), (-0.178, -0.050, 0.662), (-0.144, -0.098, 0.662)], 0.004, 0.0055, fin=(0.05, 0.05)),
                            creux([(0.0, 0.14, 0.98), (0.0, 0.14, 0.68)], 0.003, 0.0035), creux([(0.15, 0.10, 0.965), (0.0, 0.13, 0.955), (-0.15, 0.10, 0.965)], 0.003, 0.0035, fin=None),
                            entoile(fente, rides((0.16, -0.05, 0.72), (0.2, 0, 1), 0.09, 0.0080, 0.045), rides((-0.16, -0.05, 0.72), (-0.2, 0, 1), 0.09, 0.0080, 0.045), rides((0, 0.12, 0.74), (0, 0, 1), 0.10, 0.0075, 0.050), rides((0.13, -0.05, 0.92), (0.9, 0, 0.5), 0.06, 0.0050, 0.034), rides((-0.13, -0.05, 0.92), (-0.9, 0, 0.5), 0.06, 0.0050, 0.034))))
    # rabats de poche de poitrine
    rab = []
    for s in (1, -1):
        p, n = sur(plein, s * 0.112, 0.880)
        Rr = np.stack([unite(np.cross((0, 0, 1), n)), -n, np.cross(unite(np.cross((0, 0, 1), n)), -n)], 1)
        rab.append(boite(p + n * 0.003, (0.030, 0.0050, 0.017), Rr, rond=0.004))
    bl = union(bl, *rab, k=0.002)
    bordd = lambda v: (np.abs(np.degrees(np.arctan2(v[:, 0], -v[:, 1]))) - ouvre(v[:, 2])) * 0.01745 * np.sqrt(v[:, 0] ** 2 + v[:, 1] ** 2)
    P.append(sculpter("blouson", bl, 0.0036, COBALT, "tissu", os=poids_tronc(j), budget=2000, peindre=lambda v, n, c: melanger(c, "#1E3F7C", (np.abs(bordd(v) - 0.013) < 0.0016) * (v[:, 1] < 0) * 0.9)))
    col = coque(loft([(1.030, 0, 0.008, 0.098, 0.074, 0.084), (1.070, 0, 0.008, 0.088, 0.078, 0.080), (1.118, 0, 0.010, 0.100, 0.096, 0.092)], rond=0.003), 0.010)
    a0 = libre(lambda P: (np.abs(np.degrees(np.arctan2(P[:, 0], -(P[:, 1] - 0.008)))) - np.interp(P[:, 2], [1.03, 1.12], [34, 58])) * 0.01745 * 0.09)
    P.append(sculpter("col", inter(moins(col, a0, k=0.003), libre(lambda P: P[:, 2] - 1.108 + 0.020 * doux(0.0, -0.08, P[:, 1])), k=0.004), 0.0026, COBALT, "tissu", os="torse", budget=430))
    for c in "GD":
        w = j["main" + c]
        u2 = unite(w - j["avant" + c])
        m = manche(j, c, [0.076, 0.080, 0.076, 0.070, 0.052], plis=1.7)
        pg = inter(tube([w - u2 * 0.042, w + u2 * 0.004], [0.046, 0.045], n=3), demi_espace(w + u2 * 0.002, u2), demi_espace(w - u2 * 0.040, -u2), k=0.004)
        m = union(inter(m, demi_espace(w - u2 * 0.034, u2), k=0.020), pg, k=0.003)
        P.append(sculpter("manche" + c, moins(m, tube([w - u2 * 0.008, w + u2 * 0.05], [0.036, 0.038], n=3), k=0.003), 0.0032, COBALT, "tissu", os=poids_bras(j, c), budget=950))
    # cargo large, resserré par les revers
    pt = jambes(j, [0.098, 0.098, 0.096, 0.092, 0.072], bas=0.236, taille=[(0.700, 0, 0, 0.116, 0.084, 0.076), (0.655, 0, 0, 0.128, 0.092, 0.090), (0.600, 0, 0, 0.142, 0.102, 0.108), (0.545, 0, 0, 0.112, 0.080, 0.086)], k=0.04, plis=1.7)
    pt = f.relief(pt, lambda P: -f.F(0.014) * np.exp(-((P[:, 2] - 0.284) / 0.016) ** 2).astype(f.F), 0.016)
    rev = miroir(inter(tube([(0.091, 0.012, 0.20), (0.0905, 0.012, 0.30)], [0.088, 0.090], n=3), demi_espace((0, 0, 0.268), (0, 0, 1)), demi_espace((0, 0, 0.216), (0, 0, -1)), demi_espace((JOUR, 0, 0), (-1, 0, 0)), k=0.012))
    poches = []
    for s in (1, -1):
        Rp = rot("z", s * 62)
        cp = np.array([s * 0.166, -0.046, 0.455])
        poches += [boite(cp, (0.050, 0.020, 0.062), Rp, rond=0.010), boite(cp + [s * 0.005, -0.002, 0.050], (0.054, 0.022, 0.021), Rp, rond=0.007)]
    pt = sous(union(pt, rev, *poches, k=0.004), loft(T, expo=2.15, rond=0.010), 0.622, 0.014)
    pt = f.relief(pt, somme(creux([(0, -0.2, 0.68), (0.002, -0.2, 0.56)], 0.0035, 0.004), creux([(0.075, -0.2, 0.68), (0.128, -0.15, 0.625)], 0.0035, 0.0042), creux([(-0.075, -0.2, 0.68), (-0.128, -0.15, 0.625)], 0.0035, 0.0042), creux([(0.086, -0.2, 0.55), (0.088, -0.2, 0.29)], 0.0028, 0.0024), creux([(-0.086, -0.2, 0.55), (-0.088, -0.2, 0.29)], 0.0028, 0.0024)))
    P.append(sculpter("pantalon", pt, 0.0036, ORANGE, "tissu", os=poids_jambes(j, entre=entrejambe(pt, j)), budget=2000))
    # cordon de taille, noué sous le tee-shirt : les deux bouts pendent sur la braguette
    cd = []
    for s, z1 in ((1, 0.512), (-1, 0.536)):
        L = [(p + n * 0.004, r) for (p, n), r in ((sur(pt, s * x, z), r) for x, z, r in ((0.010, 0.660, 0.0032), (0.015, 0.612, 0.0032), (0.019, (0.612 + z1) / 2, 0.0032), (0.021, z1 + 0.012, 0.0036), (0.021, z1, 0.0050)))]
        cd.append(([p for p, _ in L], [r for _, r in L]))
    P.append(sculpter("cordons", union(*(tube(p, r) for p, r in cd)), 0.0016, ECRU, "tissu", os="bassin", dense=0.4, bas=leger.joindre(*(leger.tuyau(p, r, 7, 5) for p, r in cd))))
    chev = [(0.091, 0.012, 0.29), (0.092, 0.015, 0.205), (0.092, 0.015, 0.135)], [0.037, 0.033, 0.034]
    P.append(sculpter("chevilles", miroir(tube(*chev)), 0.0030, "#FFFFFF", "peau", os=poids_cheville(j), chair=True, bas=leger.miroir(leger.tuyau(*chev, 5, 14, calotte=0))))

    def toile(o, n, c):
        x, y, z = o.T
        c = melanger(c, "#EDE6D8", doux(0.80, 0.83, y + 0.10 * np.abs(x)) * (z < 0.55))
        c = melanger(c, "#A99C86", (np.abs(y + 0.10 * np.abs(x) - 0.815) < 0.008) * (z < 0.55) * 0.8)
        return melanger(c, "#B7AA94", ((np.abs(y - 0.12) < 0.010) & (z > 0.25)) * 0.8)

    P += basket(j, 0.300, 0.142, 0.196, sem=0.034, ouvre=14, couleurs=("#CFC4AE", "#E2DACB", "#B8AC98"), lacets="#EFE8DA", rangs=5, budget=1700, col=0.60, peindre=toile)
    P += casque()
    P += sac(j, plein)
    P += carnet(j)
    P += mains(j)
    for p in P:
        p.cache = "corps" if p.nom in ("blouson", "col", "tee", "mancheG", "mancheD", "pantalon", "bandouliere") else p.cache
    return P, j


def casque():
    """Casque audio rétro posé autour du cou."""
    P, C, A, D = [], [], [], []
    for s in (1, -1):
        c = np.array([s * 0.082, -0.1035 - 0.0035 * (s < 0), 1.031 + 0.003 * (s < 0)])        # celle de droite repose sur la sangle
        n = unite((s * 0.46, -0.72, 0.52))                                                # couchées sur les clavicules, un peu vers le ciel
        C.append(tore(c - n * 0.011, 0.0310, (0.0170, 0.0145), n))
        A.append(union(cylindre(c, c + n * 0.021, 0.0470, 0.0435, rond=0.004), k=0))
        D.append(cylindre(c + n * 0.016, c + n * 0.0270, 0.0325, rond=0.003))
    # l'arceau se pose sur le blouson, contre le col, et remonte à peine sur la nuque
    band = tube([(0.094, -0.082, 1.060), (0.116, -0.014, 1.060), (0.096, 0.076, 1.068), (0, 0.116, 1.074), (-0.096, 0.076, 1.068), (-0.116, -0.014, 1.060), (-0.094, -0.082, 1.060)], [(0.0120, 0.0040)] + [(0.0140, 0.0048)] * 5 + [(0.0120, 0.0040)],
                haut=[(0.8, -0.6, 0), (1, 0, 0), (0.7, 0.7, 0), (0, 1, 0), (-0.7, 0.7, 0), (-1, 0, 0), (-0.8, -0.6, 0)], n=33)
    P.append(sculpter("coussinets", union(*C), 0.0024, "#1F1D20", "cuir", os="torse", budget=360, dense=0.7))
    P.append(sculpter("coques", union(*A, band, k=0.003), 0.0024, "#AEB3B8", "metal", os="torse", budget=760, dense=0.8))
    P.append(sculpter("pastilles", union(*D), 0.0020, "#2B62C4", "plastique", os="torse", budget=170, dense=0.7))
    return P


def sac(j, dos):
    """Besace bordeaux au flanc gauche, pinceaux qui dépassent."""
    P = []
    R = rot("z", 66)
    c = np.array([0.282, -0.026, 0.446])
    q = lambda *a: c + R @ np.array(a, float)
    b = union(boite(c + [0, 0, -0.016], (0.142, 0.064, 0.112), R, rond=0.050), boite(q(0, 0, 0.086), (0.132, 0.052, 0.040), R, rond=0.026), k=0.03)
    b = moins(b, boite(q(0, 0, 0.136), (0.119, 0.041, 0.044), R, rond=0.018), k=0.004)
    b = f.relief(b, somme(rides(q(0.06, -0.06, 0.03), R @ np.array([1, 0, 0.35]), 0.08, 0.0060, 0.066), rides(q(-0.06, -0.06, -0.02), R @ np.array([1, 0, -0.4]), 0.09, 0.0055, 0.074), creux([q(-0.138, -0.09, 0.082), q(0, -0.09, 0.072), q(0.138, -0.09, 0.082)], 0.0030, 0.0050, fin=None)))
    P.append(sculpter("besace", b, 0.0036, BORDEAUX, "tissu", os="pan", budget=760))
    B = []
    for dx, dy, inc, L, man, poil in ((-0.078, 0.008, -13, 0.176, "#E8C22E", "#B0483A"), (-0.026, -0.012, -4, 0.198, "#ECE7DC", "#6D7F95"), (0.024, 0.010, 4, 0.150, "#2E8F8C", "#C8883C"), (0.076, -0.004, 13, 0.164, "#D9552B", "#7A5B45")):
        o = q(dx, dy, 0.060)
        d = unite(R @ rot("y", inc) @ np.array([0, 0, 1.0]))
        B.append((o, d, L, man, poil))
    F = [union(cylindre(o, o + d * L * 0.52, 0.0098, rond=0.002), cylindre(o + d * L * 0.50, o + d * L * 0.68, 0.0134, rond=0.001), tube([o + d * L * 0.67, o + d * L * 0.78, o + d * L * 0.91, o + d * L], [0.0132, 0.0178, 0.0138, 0.0026]), k=0) for o, d, L, _, _ in B]

    def pinceau(v, n, col):
        D = np.stack([np.linalg.norm((v - o) - ((v - o) @ d)[:, None] * d, axis=1) for o, d, *_ in B], 1)
        i = D.argmin(1)
        for k, (o, d, L, man, poil) in enumerate(B):
            s = (v - o) @ d / L
            m = i == k
            col = melanger(col, man, m * (s < 0.505) * 1.0)
            col = melanger(col, "#BFC3C6", m * (s >= 0.505) * (s < 0.70) * 1.0)
            col = melanger(col, poil, m * (s >= 0.70) * 1.0)
        return col

    P.append(sculpter("pinceaux", union(*F), 0.0019, "#FFFFFF", "plastique", os="pan", budget=420, dense=0.8, peindre=pinceau))
    # la sangle passe sur l'épaule droite, au large du col, et tombe en biais dans le dos
    dev = [(0.175, -0.150, 0.660), (0.128, -0.150, 0.745), (0.058, -0.140, 0.850), (-0.026, -0.120, 0.945), (-0.104, -0.072, 1.010), (-0.132, 0.010, 1.030), (-0.108, 0.078, 0.988), (-0.020, 0.130, 0.890), (0.090, 0.130, 0.775), (0.168, 0.090, 0.680)]
    pts = coller(dos, dev, [0.0150, 0.0110, 0.0080, 0.0080, 0.0080, 0.0070, 0.0080, 0.0100, 0.0130, 0.0160])
    pts = np.vstack([[q(-0.132, 0, 0.092)], pts, [q(0.132, 0, 0.092)]])
    h = f.gradient(dos, pts.astype(f.F))

    def w(v):
        t = doux(0.720, 0.600, v[:, 2])
        r = poids_tronc(j)(v)
        return {"bassin": r["bassin"] * (1 - t), "torse": r["torse"] * (1 - t), "pan": t}

    P.append(sculpter("bandouliere", tube(pts, [(0.0170, 0.0042)] + [(0.0200, 0.0048)] * 10 + [(0.0170, 0.0042)], haut=h, n=49), 0.0025, "#7A2A40", "tissu", os=w, budget=520, dense=0.7))
    return P


# place du carnet dans la main droite, calculée pour qu'il touche la paume et les doigts sans les traverser : mètres, puis degrés
PLACE = (-0.0124, 0.0659, 0.0120, -11.52, 8.21, -4.52)


def carnet(j):
    """Carnet de croquis à spirale, tenu contre la hanche droite : la paume sur un plat, les doigts recourbés sous la tranche du bas."""
    w = j["mainD"]
    a = unite(w - j["avantD"])                                                            # repère de la main : doigts, paume, pouce
    p = unite(np.array([1.0, 0, 0]) - a[0] * a)
    l = np.cross(a, p) * np.sign(np.cross(a, p)[2])
    M = np.stack([a, p, l], 1)
    B = M @ rot("y", PLACE[5]) @ rot("x", PLACE[4]) @ rot("z", PLACE[3])
    c = w + M @ np.array(PLACE[:3])
    R0 = np.stack([-B[:, 2], B[:, 1], -B[:, 0]], 1)                                       # largeur (la spirale en -x, vers le ventre), épaisseur, hauteur
    q = lambda *a: c + R0 @ np.array(a, float)
    bloc = boite(c, (0.066, 0.0080, 0.098), R0, rond=0.002)
    couv = union(boite(q(0, 0.0095, 0), (0.069, 0.0022, 0.101), R0, rond=0.0014), boite(q(0, -0.0095, 0), (0.069, 0.0022, 0.101), R0, rond=0.0014))
    av = -1.0                                                                             # la spirale est du côté du ventre
    sp = [tore(q(av * 0.069, 0, z), (0.0085, 0.0135), 0.0021, R0 @ np.array([0, 0, 1.0]), R0[:, 1]) for z in np.linspace(-0.084, 0.084, 11)]

    def dessin(v, n, col):
        o = (v - c) @ R0
        x, z = o[:, 0], o[:, 2]
        ext = np.abs(o[:, 1]) > 0.0100
        r = np.hypot(x - 0.004, (z - 0.020) * 0.85)
        trait = (np.abs(r - 0.026) < 0.0016) | (np.abs(np.hypot(x - 0.004, z - 0.004) - 0.052) < 0.0016) & (z < -0.02) | (np.abs(z + 0.062 - 0.004 * np.sin(x * 260)) < 0.0013) & (np.abs(x) < 0.04) | (np.abs(x - 0.004 - 0.004 * np.sin(z * 90)) < 0.0012) & (np.abs(z - 0.018) < 0.020)
        col = melanger(col, "#4E453B", trait * ext * 0.85)
        return melanger(col, "#B9A98C", (np.sin(x * 210) * np.sin(z * 170 + 1) > 0.86) * ext * 0.5)

    return [sculpter("pages", bloc, 0.0024, "#F0E8D8", "papier", os="mainD", budget=60, angle=40, dense=0.8), sculpter("couverture", couv, 0.0020, "#CDBE9F", "papier", os="mainD", budget=130, angle=40, peindre=dessin, dense=1.2),
            sculpter("spirale", union(*sp), 0.0014, "#2B2A2C", "metal", os="mainD", budget=620, dense=0.45)]


def mains(j):
    P = []
    for c, s in (("G", 1), ("D", -1)):
        w = j["main" + c]
        u = unite(w - j["avant" + c])
        d, po = ([(8, 72, 14, 4), (10, 72, 14, 1), (12, 72, 14, -2), (14, 72, 14, -6)], ((0.62, 0.78, 0.06), (0.95, 0.30, 0.02))) if c == "D" else ([(16, 26, 18, 6), (18, 28, 20, 1), (22, 32, 20, -4), (26, 36, 22, -9)], ((0.50, 0.74, 0.30), (0.88, 0.22, 0.26)))
        g, info = main(w + u * 0.004, u, (-s, 0, 0), (0, -0.4, 1), T=0.182, doigts=d, pouce=po, gros=1.06, r_bras=0.030)
        P.append(sculpter("main" + c, g, 0.0021, "#FFFFFF", "peau", os=poids_poignet(j, c), budget=880, dense=1.1, chair=True, peindre=peindre_main(info)))
    return P


PEAUX = {"tete_lea": "#EBC3AC", "tete_ines": "#72432B", "tete_hana": "#EAD0B4"}
