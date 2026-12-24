"""Manech, le créateur du musée. Costume bleu ardoise un peu trop grand, manches retroussées, chemise jaune, cravate desserrée, baskets
écrues, trousseau de clés à la ceinture ; en main, la poinçonneuse qui perce le billet des visiteurs à chaque salle."""
import numpy as np

import formes as f
import leger
from anatomie import main, peindre_main
from atelier import melanger, sculpter
from coiffure import calotte, lisiere, meche, meche_sur
from fabrique import alleger
from corps import basket, bouton, entrejambe, jambes, manche, poids_avant_bras, poids_bras, poids_jambes, poids_tronc, squelette, sur, poids_cheville
from formes import boite, coller, coque, creux, cylindre, demi_espace, doux, ell, entoile, inter, libre, loft, miroir, moins, rides, rot, somme, tore, tube, union, unite
from pose import prise
from regard import yeux
from tetes import carnation, paupieres_haut, poids_visage, sourcils, traits, visage

GABARIT = dict(
    crane=((0, 0.022, 1.664), (0.146, 0.168, 0.150)),
    face=[(1.314, 0, -0.078, 0.042, 0.036, 0.052), (1.336, 0, -0.075, 0.080, 0.060, 0.086), (1.380, 0, -0.063, 0.114, 0.084, 0.116), (1.440, 0, -0.047, 0.132, 0.100, 0.136),
          (1.512, 0, -0.027, 0.141, 0.113, 0.150), (1.590, 0, -0.012, 0.143, 0.122, 0.160), (1.680, 0, 0.000, 0.139, 0.132, 0.160), (1.760, 0, 0.010, 0.112, 0.112, 0.140)],
    volumes=[((0.088, -0.088, 1.496), (0.044, 0.040, 0.040)), ((0, -0.106, 1.354), (0.040, 0.026, 0.028))],
    oeil=(0.0670, -0.089, 1.584, 0.052),
    oreille=((0.154, 0.045, 1.512), 0.062),
    cou=([(0, 0.058, 1.14), (0, 0.050, 1.28), (0, 0.034, 1.42)], [0.062, 0.057, 0.064]),
    arete=[((0, -0.118, 1.612), 0.0105), ((0, -0.141, 1.570), 0.0125), ((0, -0.163, 1.534), 0.0150)],
    nez=[((0, -0.177, 1.516), (0.0205, 0.0195, 0.0180)), ((0.0165, -0.157, 1.510), (0.0125, 0.0165, 0.0120)), ((0, -0.150, 1.522), (0.0150, 0.0280, 0.0190))],
    narines=[((0.0088, -0.167, 1.4985), (0.0046, 0.0074, 0.0040))],
    bouche=dict(pts=[(-0.047, 1.4365), (-0.030, 1.4322), (-0.010, 1.4312), (0.012, 1.4288), (0.036, 1.4345), (0.058, 1.4505)], haut=0.0074, bas=0.0122, fard=0.40, avance=0.003, retrait=0.002),
    plis=[([(0.061, 1.476), (0.072, 1.460), (0.071, 1.442)], 0.0060, 0.0036)],
    joue=(0.094, -0.110, 1.490), rj=(0.038, 0.05, 0.032), fard_joue=0.12,
    # il accueille : le regard ouvert sous une paupière à double pli, les coins à peine tombants, le bas remonté par le sourire
    regard=dict(nez=(-0.77, -0.03), tempe=(0.86, -0.07), haut=[(-0.46, 0.35), (-0.04, 0.45), (0.46, 0.31)], bas=[(-0.42, -0.30), (0.08, -0.37), (0.56, -0.30)],
                pli=(0.06, 0.13, 0.10), chair=(0.225, 0.125), fond=0.22, D=dict(haut=[(-0.46, 0.33), (-0.04, 0.41), (0.46, 0.27)], pli=(0.05, 0.10, 0.06))),
)


def tete_manech():
    peau, sss, chev = "#EFC5AB", "#E07E6F", "#7A4E2C"
    g = dict(GABARIT)
    nue, rep = visage(g)
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#CB6F62", force=1.05), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#8A5A2B", vers=(0, 0), t_iris=0.46, anneau=0.20)
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.030, 1.676), (0.062, 1.693), (0.092, 1.703), (0.108, 1.695), (0.126, 1.672)], [0.0115, 0.0125, 0.0110, 0.0090, 0.0045], "#54341C", avance=0.005, sillons=(7, 0.0018), D=[(0.028, 1.664), (0.056, 1.671), (0.084, 1.676), (0.104, 1.672), (0.124, 1.656)])
    # tignasse bouclée : chaque mèche part du crâne, gonfle, puis se referme en virgule
    C, A = np.array([0, 0.030, 1.690]), np.array([0.156, 0.178, 0.156])
    vol = union(ell(C, A), f.gonfler(rep["lisse"], 0.007), k=0.020)
    M = [calotte(vol, lisiere((0, 0.02, 0), [(0, 1.770), (30, 1.758), (48, 1.718), (60, 1.660), (72, 1.610), (88, 1.588), (104, 1.530), (135, 1.448), (180, 1.432)]))]
    # à la racine du front, des mèches fines et inégales : entre deux boucles, on voit des cheveux qui naissent, et la peau dessous
    for x, dx, z, w in ((-0.112, -0.004, 1.712, 0.0125), (-0.090, 0.010, 1.736, 0.0150), (-0.064, -0.010, 1.726, 0.0160), (-0.038, 0.008, 1.748, 0.0150), (-0.010, -0.010, 1.736, 0.0160), (0.018, 0.010, 1.750, 0.0150), (0.046, -0.006, 1.732, 0.0160), (0.072, 0.010, 1.742, 0.0150), (0.096, -0.004, 1.722, 0.0140), (0.116, 0.002, 1.700, 0.0115)):
        M.append(meche_sur(vol, [(x * 0.84, -0.098, 1.818), (x, -0.142, 1.784), (x + dx, -0.166, z)], [w * 0.8, w, w * 0.20], h=0.0015, epais=0.44, sillons=(5, 0.0020)))
    h = np.random.default_rng(18)
    fines = []                                                                            # les mêmes boucles, en boudins réguliers : l'allègement automatique les casse

    def boucle(a, e, L, w, c, **forme):
        r, q = np.radians(a), np.radians(e)
        n = np.array([np.sin(r) * np.cos(q), -np.cos(r) * np.cos(q), np.sin(q)])
        boucler(C + n * A, unite(n / A), L, w, c, **forme)

    def boucler(b, n, L, w, c, penche=0.0, rayon=0.27, ferme=3.9):
        """`penche` : la mèche part de travers, en degrés ; `rayon` : boucle serrée ou lâche ; `ferme` : jusqu'où elle s'enroule, en radians."""
        t = unite(np.array([0, 0, -1.0]) + n * n[2])
        r = np.radians(penche)
        t = t * np.cos(r) + np.cross(n, t) * np.sin(r)
        s = np.cross(n, t) * c
        o, ro = b + t * L * (0.85 - rayon) + n * 0.034, L * rayon                         # bas de la boucle : un arc vers le côté
        arc = [o + s * ro * (1 - np.cos(x * ferme / 3.9)) + t * ro * np.sin(x * ferme / 3.9) - n * 0.016 * k for k, x in ((0.25, 1.0), (0.55, 2.0), (0.85, 3.0), (1.0, 3.9))]
        pts = [b - t * L * 0.12 - n * 0.004, b + t * L * 0.24 + n * 0.026 - s * L * 0.07, o] + arc
        W = [w * k for k in (0.70, 1, 1.06, 0.94, 0.74, 0.48, 0.10)]
        M.append(meche(pts, W, epais=0.72, haut=[n] * 7, sillons=(5, 0.0062)))
        fines.append(leger.tuyau(pts, [(k, k * 0.72) for k in W], 9, 7, haut=[n] * 7, maigre=0.0026))

    for e, nb, a0, L, w in ((76, 5, 10, 0.098, 0.030), (52, 7, 62, 0.104, 0.030), (30, 10, 64, 0.104, 0.029), (8, 11, 76, 0.098, 0.028), (-13, 10, 98, 0.094, 0.027), (-34, 8, 112, 0.086, 0.025), (-50, 6, 128, 0.074, 0.022)):
        for k, a in enumerate(np.linspace(a0, 360 - a0, nb)):
            gros = h.uniform(0.70, 1.20)                                                  # une fine et courte, une grosse et longue, jamais deux pareilles
            boucle(a + h.uniform(-9, 9), e + h.uniform(-7, 7), L * (0.55 + 0.45 * gros) * h.uniform(0.94, 1.10), w * gros, 1 if h.uniform() < 0.5 + 0.35 * (-1) ** k else -1, penche=h.uniform(-26, 26), rayon=h.uniform(0.21, 0.31), ferme=h.uniform(3.1, 4.4))
    for k, x in enumerate((-0.086, -0.050, -0.016, 0.018, 0.052, 0.086)):                  # la nuque
        p, n = sur(rep["lisse"], x, 1.516 + 0.012 * (k % 2) + h.uniform(-0.004, 0.004), devant=False)
        boucler(p - n * 0.006, n, 0.066 * h.uniform(0.90, 1.14), 0.0215 * h.uniform(0.92, 1.12), 1 if k % 2 else -1)
    # frange : les mêmes boucles, plus longues, jetées sur le front dans les deux sens
    for k, (a, e, L, w, c) in enumerate(((-44, 57, 0.120, 0.030, -1), (-15, 60, 0.126, 0.031, -1), (16, 58, 0.122, 0.031, 1), (45, 57, 0.118, 0.030, 1), (-57, 28, 0.122, 0.030, -1), (-37, 32, 0.122, 0.031, 1), (-15, 33, 0.114, 0.032, -1), (7, 34, 0.124, 0.032, 1), (29, 32, 0.112, 0.031, 1), (52, 29, 0.124, 0.030, -1), (-3, 22, 0.066, 0.026, 1))):
        gros = (1.0, 0.78, 1.10, 0.86, 0.92, 1.06, 0.74, 1.08, 0.82, 1.02, 0.80)[k]
        boucle(a, e, L * (0.5 + 0.5 * gros), w * gros, c, penche=(10, -14, 6, 18, -8, 12, -20, 4, 16, -12, 0)[k], rayon=(0.27, 0.23, 0.30, 0.25, 0.28, 0.26, 0.22, 0.29, 0.24, 0.27, 0.25)[k], ferme=(3.9, 3.3, 4.2, 3.6, 4.0, 3.5, 4.3, 3.7, 3.2, 4.1, 3.6)[k])
    tout = union(*M, k=0.004)
    P.append(sculpter("cheveux", tout, 0.0026, chev, "cheveux", tete=True, bas=leger.joindre(alleger(*f.mailler(M[0], 0.005), 700), *fines), loin=alleger(*f.mailler(tout, 0.004), 560), os=lambda v: (lambda t: {"tete": 1 - t, "meche": t})(doux(1.74, 1.90, v[:, 2]) * 0.8),
                      peindre=lambda v, n, c: melanger(melanger(c, "#B07A48", doux(0.15, 0.9, n[:, 2]) * 0.50), "#5A3720", doux(1.62, 1.46, v[:, 2]) * 0.45)))
    g["meche"] = (0, 0.030, 1.700)
    return P, g


# --- corps ------------------------------------------------------------------

ECHELLE = 0.95
SANS_FOULE = ("bouton", "boucle", "billet", "mousqueton")
ARDOISE, REVERS, CHEMISE, CRAVATE, BORDEAUX, LAITON = "#6478B0", "#4A5A8C", "#F4D45C", "#232129", "#7A2A40", "#D0A548"


def corps():
    j = squelette(bassin=0.800, taille=0.890, cou=(0, 0.0, 1.335), epaule=(0.160, 0.012, 1.226), hanche=(0.074, 0.0, 0.755), genou=(0.080, -0.012, 0.455), cheville=(0.087, 0.015, 0.145), bras=0.262, avant=0.238, ecart=22, flexion=30, devant=6)
    j["pan"] = np.array([0.046, -0.124, 0.838])
    P = []
    S = [(1.352, 0, 0.000, 0.078, 0.072, 0.078), (1.306, 0, 0.008, 0.138, 0.090, 0.104), (1.236, 0, 0.012, 0.188, 0.110, 0.124), (1.120, 0, 0.006, 0.194, 0.124, 0.130), (1.000, 0, 0.000, 0.182, 0.124, 0.122), (0.900, 0, 0.000, 0.186, 0.128, 0.126), (0.800, 0, 0.000, 0.202, 0.140, 0.140), (0.722, 0, 0.000, 0.212, 0.150, 0.150)]
    plein = loft(S, expo=2.3, rond=0.012)
    ouvre = lambda z: np.interp(z, [0.72, 0.82, 0.93, 1.05, 1.20, 1.30, 1.35], [48, 36, 27, 25, 26, 30, 38])
    ecart = lambda P: (np.abs(np.degrees(np.arctan2(P[:, 0], -P[:, 1]))) - ouvre(P[:, 2])) * 0.01745 * np.sqrt(P[:, 0] ** 2 + P[:, 1] ** 2)
    dedans = f.gonfler(loft(S[:-1] + [(0.660,) + S[-1][1:]], expo=2.3, rond=0.012), -0.012)
    ve = moins(moins(plein, dedans, k=0.003), libre(lambda P: ecart(P) * 0.85), k=0.008)
    ve = f.relief(ve, somme(creux([(0, 0.15, 1.28), (0, 0.14, 0.73)], 0.003, 0.0035), creux([(0.085, -0.15, 1.02), (0.100, -0.15, 0.90)], 0.0026, 0.0030), creux([(-0.085, -0.15, 1.02), (-0.100, -0.15, 0.90)], 0.0026, 0.0030),
                            entoile(ecart, rides((0.17, -0.05, 0.80), (0.2, 0, 1), 0.09, 0.0062, 0.050), rides((-0.17, -0.05, 0.80), (-0.2, 0, 1), 0.09, 0.0062, 0.050), rides((0, 0.13, 0.90), (0, 0, 1), 0.10, 0.0058, 0.052), rides((0.14, -0.07, 1.17), (0.9, 0, 0.6), 0.07, 0.0052, 0.036), rides((-0.14, -0.07, 1.17), (-0.9, 0, 0.6), 0.07, 0.0052, 0.036))))
    rab = []
    for s in (1, -1):                                                                     # poches à rabat, poche de poitrine à gauche
        p, n = sur(plein, s * 0.158, 0.855)
        u = unite(np.cross((0, 0, 1), n))
        rab.append(boite(p + n * 0.003, (0.044, 0.0065, 0.021), np.stack([u, -n, np.cross(u, -n)], 1), rond=0.005))
    pp, pn = sur(plein, 0.128, 1.118)
    pu = unite(np.cross((0, 0, 1), pn))
    pR = np.stack([pu, -pn, np.cross(pu, -pn)], 1)
    rab.append(boite(pp + pn * 0.002, (0.034, 0.0052, 0.0085), pR @ rot("y", -6), rond=0.003))
    P.append(sculpter("veste", union(ve, *rab, k=0.002), 0.0037, ARDOISE, "tissu", os=poids_tronc(j), budget=2200, peindre=lambda v, n, c: melanger(c, "#8193C4", doux(0.4, 0.95, n[:, 2]) * 0.25)))
    # revers crantés, d'un ton plus sombre
    larg = lambda z: np.interp(z, [0.930, 0.990, 1.090, 1.180, 1.194, 1.199, 1.210, 1.215, 1.262, 1.320], [-0.004, 0.020, 0.046, 0.064, 0.066, 0.034, 0.034, 0.058, 0.052, 0.046])
    rev = inter(f.gonfler(plein, 0.0075), libre(lambda P: np.maximum(-ecart(P) - 0.005, ecart(P) - larg(P[:, 2])) * 0.8), demi_espace((0, 0, 1.318), (0, 0, 1)), k=0.003)
    rev = moins(rev, f.gonfler(plein, -0.004))
    col = inter(coque(loft([(1.292, 0, 0.004, 0.104, 0.090, 0.106), (1.330, 0, 0.006, 0.100, 0.090, 0.104), (1.372, 0, 0.008, 0.088, 0.084, 0.092)], rond=0.003), 0.0135), libre(lambda P: (34 - np.abs(np.degrees(np.arctan2(P[:, 0], -P[:, 1])))) * 0.01745 * 0.09), libre(lambda P: P[:, 2] - 1.366 + 0.055 * doux(0.03, -0.08, P[:, 1])), k=0.004)
    P.append(sculpter("revers", union(rev, col, k=0.008), 0.0030, REVERS, "tissu", os="torse", budget=800))
    # chemise jaune, col ouvert, boutons
    ch = inter(f.gonfler(plein, -0.017), libre(lambda P: P[:, 1] - 0.03), libre(lambda P: 0.853 - P[:, 2]))
    ch = moins(ch, ell((0, -0.080, 1.348), (0.042, 0.060, 0.062)), k=0.006)
    ch = f.relief(ch, somme(creux([(0.017, -0.14, 1.27), (0.017, -0.14, 0.84)], 0.0025, 0.0030, fin=None), rides((0.05, -0.12, 0.90), (0.5, 0, 1), 0.08, 0.0060, 0.040), rides((-0.06, -0.12, 0.94), (-0.4, 0, 1), 0.08, 0.0052, 0.044)))
    P.append(sculpter("chemise", ch, 0.0036, CHEMISE, "tissu", os=poids_tronc(j), budget=760))
    ail = [tube([(s * 0.016, -0.106, 1.262), (s * 0.052, -0.106, 1.306), (s * 0.080, -0.070, 1.346), (s * 0.084, 0.010, 1.366), (s * 0.056, 0.068, 1.372), (0, 0.084, 1.372)], [(0.006, 0.0050), (0.026, 0.0058), (0.027, 0.0060), (0.023, 0.006), (0.021, 0.006), (0.021, 0.006)],
                haut=[(s * 0.2, -1, 0.3), (s * 0.45, -0.95, 0.45), (s * 0.9, -0.45, 0.5), (s * 1.0, 0.2, 0.4), (s * 0.6, 0.85, 0.4), (0, 1, 0.4)], n=25) for s in (1, -1)]
    P.append(sculpter("colch", union(*ail, k=0.004), 0.0026, "#F6DC74", "tissu", os="torse", budget=460))
    # cravate fine, nœud descendu, pan de travers
    cp = coller(ch, [(0.004, -0.13, 1.236), (0.010, -0.14, 1.160), (0.002, -0.14, 1.050), (0.012, -0.14, 0.950), (0.020, -0.14, 0.880)], 0.0062)
    cv = union(ell(cp[0] + [0, -0.007, 0.010], (0.0195, 0.0140, 0.0190)), inter(tube(cp, [(0.0110, 0.0046), (0.0175, 0.0050), (0.0225, 0.0050), (0.0270, 0.0050), (0.0290, 0.0050)], haut=(0, -1, 0.05)), libre(lambda P: (0.876 - P[:, 2] + 0.9 * np.abs(P[:, 0] - 0.019)) * 0.7), k=0.001), k=0.004)
    P.append(sculpter("cravate", cv, 0.0022, CRAVATE, "tissu", os="torse", budget=260))
    for i, z in enumerate((1.205, 1.120, 1.035, 0.950)):
        p, n = sur(ch, -0.026, z)
        P.append(sculpter(f"bouton{i}", bouton(p, n, 0.0062, 0.0026, 0), 0.0011, "#FBF3DF", "plastique", os="torse", dense=0.5, bas=leger.pastille(p, n, 0.0062, 0.0026, 8)))
    # manches retroussées : la chemise se rabat sur la veste
    for c in "GD":
        a, w = j["avant" + c], j["main" + c]
        u2 = unite(w - a)
        m = manche(j, c, [0.068, 0.068, 0.063, 0.061, 0.058], plis=1.7)
        coupe = a + u2 * 0.112
        m = moins(inter(m, demi_espace(coupe, u2), k=0.006), tube([coupe - u2 * 0.012, coupe + u2 * 0.06], [0.046, 0.048], n=3), k=0.004)
        P.append(sculpter("manche" + c, m, 0.0032, ARDOISE, "tissu", os=poids_bras(j, c), budget=860))
        re = inter(tube([coupe - u2 * 0.006, coupe + u2 * 0.044], [0.0580, 0.0560], n=3), demi_espace(coupe + u2 * 0.038, u2), demi_espace(coupe - u2 * 0.002, -u2), k=0.006)
        re = moins(re, tube([coupe + u2 * 0.026, coupe + u2 * 0.08], [0.041, 0.043], n=3), k=0.003)
        re = f.relief(re, rides(coupe + u2 * 0.02, u2 + np.array([0.3, 0, 0]), 0.06, 0.0028, 0.020))
        P.append(sculpter("retrousse" + c, re, 0.0026, CHEMISE, "tissu", os=poids_bras(j, c), budget=260))
    # pantalon feu de plancher, pli marqué, ceinture
    pt = jambes(j, [0.088, 0.086, 0.079, 0.074, 0.071], bas=0.178, taille=[(0.864, 0, 0, 0.128, 0.094, 0.090), (0.808, 0, 0, 0.142, 0.106, 0.108), (0.748, 0, 0, 0.142, 0.102, 0.114), (0.690, 0, 0, 0.104, 0.078, 0.088)], k=0.035, plis=1.1, tasse=0.25)
    pt = f.relief(pt, somme(creux([(0, -0.2, 0.83), (0.002, -0.2, 0.70)], 0.0035, 0.0042), creux([(0.074, -0.2, 0.83), (0.128, -0.16, 0.775)], 0.0035, 0.0042), creux([(-0.074, -0.2, 0.83), (-0.128, -0.16, 0.775)], 0.0035, 0.0042),
                            lambda P: -f.F(0.0034) * np.exp(-((np.abs(P[:, 0]) - np.interp(P[:, 2], [0.18, 0.455, 0.76], [0.087, 0.080, 0.074])) / 0.0040) ** 2).astype(f.F) * doux(0.03, -0.03, P[:, 1]).astype(f.F) * doux(0.80, 0.70, P[:, 2]).astype(f.F), lambda P: f.F(0.0016) * np.exp(-((P[:, 2] - 0.206) / 0.0045) ** 2).astype(f.F)))
    # passants de ceinture : le trousseau pend à celui de gauche
    for x in (0.046, -0.064):
        p, n = sur(loft([(0.800, 0, 0, 0.1545, 0.1175, 0.1105), (0.880, 0, 0, 0.1545, 0.1175, 0.1105)], rond=0.004), x, 0.842)
        u = unite(np.cross((0, 0, 1), n))
        pt = union(pt, boite(p + n * 0.0015, (0.0075, 0.0038, 0.0270), np.stack([u, -n, np.cross(u, -n)], 1), rond=0.0024), k=0.002)
    P.append(sculpter("pantalon", pt, 0.0034, ARDOISE, "tissu", os=poids_jambes(j, entre=entrejambe(pt, j)), budget=1700))
    ce = coque(loft([(0.824, 0, 0, 0.150, 0.113, 0.106), (0.860, 0, 0, 0.146, 0.110, 0.102)], rond=0.004), 0.0095)
    P.append(sculpter("ceinture", ce, 0.0028, "#5A2532", "cuir", os="bassin", budget=300, dense=0.7))
    P.append(sculpter("boucle", moins(boite((0.004, -0.115, 0.842), (0.025, 0.006, 0.0205), rond=0.004), boite((0.004, -0.115, 0.842), (0.0160, 0.02, 0.0120), rond=0.002), k=0.001), 0.0018, LAITON, "metal", os="bassin", budget=140, dense=0.6))
    chev = [(0.0865, 0.012, 0.25), (0.0870, 0.015, 0.09)], [0.042, 0.036]
    P.append(sculpter("chaussettes", miroir(tube(*chev)), 0.0030, "#F0B93A", "laine", os=poids_cheville(j), bas=leger.miroir(leger.tuyau(*chev, 5, 14, calotte=0))))

    def deco(o, n, c):
        x, y, z = o.T
        c = melanger(c, "#F6EFE0", (y + 0.10 * np.abs(x) > 0.815) * (z < 0.55) * 1.0)
        c = melanger(c, BORDEAUX, (y < 0.13) * (z > 0.30) * 0.95)
        return melanger(c, BORDEAUX, (np.abs(y - 0.44 - 0.30 * (z - 0.40)) < 0.040) * (np.abs(x) > 0.42) * (z > 0.26) * 0.95)

    P += basket(j, 0.318, 0.140, 0.152, sem=0.036, ouvre=14, couleurs=("#E7DCC4", "#F1E8D6", BORDEAUX), lacets="#F8F2E4", rangs=5, budget=1600, peindre=deco)
    P += billet(pp, pn, pR)
    P += cles(j)
    P += poinconneuse(j)
    P += mains(j)
    for p in P:
        p.cache = "corps" if p.nom in ("veste", "revers", "chemise", "colch", "cravate", "mancheG", "mancheD", "retrousseG", "retrousseD", "mainG", "mainD", "pantalon", "ceinture") else p.cache
    return P, j


def billet(p, n, R):
    """Billet du musée glissé dans la poche de poitrine, déjà poinçonné."""
    R = R @ rot("y", 9)
    c = p + n * 0.0035 + R[:, 2] * 0.030
    b = boite(c, (0.0265, 0.0038, 0.034), R, rond=0.0018)                                   # un carton épais, pas une feuille
    for x, z in ((0.0165, 0.0235), (0.0165, 0.0100)):
        o = c + R @ np.array([x, 0, z])
        b = moins(b, cylindre(o - R[:, 1] * 0.02, o + R[:, 1] * 0.02, 0.0042), k=0.0005)

    def imprime(v, nn, col):
        o = (v - c) @ R
        col = melanger(col, BORDEAUX, (o[:, 0] < -0.0110) * 1.0)                          # talon bordeaux
        return melanger(col, "#8A6A3A", ((np.abs(o[:, 0] - 0.0085) < 0.0009) & (np.sin(o[:, 2] * 1500) > 0)) * 0.9)

    return [sculpter("billet", b, 0.0013, "#F6E7BE", "papier", os="torse", budget=170, angle=40, dense=1.2, peindre=imprime)]


def cles(j):
    """Trousseau de grosses clés à l'ancienne, au mousqueton de la ceinture."""
    o = j["pan"]
    n = unite((0.22, -0.97, 0))                                                           # face au visiteur
    u = np.cross((0, 0, 1), n)
    q = lambda x, z, y=0.0: o + u * x + n * (0.010 + y) + np.array([0, 0, z])
    P = [sculpter("mousqueton", union(tube([q(0, 0.012), q(0.011, 0.002), q(0.009, -0.026), q(0, -0.036), q(-0.009, -0.026), q(-0.011, 0.002), q(0, 0.012)], 0.0032, n=25)), 0.0016, "#B9BEC3", "metal", os="pan", budget=180, dense=0.6)]
    c = q(0, -0.062)
    P.append(sculpter("anneau", tore(c, 0.0290, 0.0036, n), 0.0018, "#B9BEC3", "metal", os="pan", budget=240, dense=0.6))
    formes, teintes = [], []
    for inc, L, y, t in ((-20, 0.112, 0.007, LAITON), (3, 0.132, 0.000, "#B7703C"), (24, 0.104, -0.007, "#C9CDD1")):
        d = unite(np.array([0, 0, -1.0]) * np.cos(np.radians(inc)) + u * np.sin(np.radians(inc)))
        t2 = np.cross(n, d)
        a = c + d * 0.029 + n * y
        o2 = a + d * 0.016
        bit = np.stack([t2, n, d], 1)
        formes.append(union(tore(o2, 0.0165, 0.0048, n), cylindre(o2 + d * 0.016, o2 + d * (L - 0.016), 0.0050, rond=0.002), cylindre(o2 + d * 0.022, o2 + d * 0.029, 0.0080, rond=0.002),
                            moins(boite(o2 + d * (L - 0.030) + t2 * 0.0150, (0.0125, 0.0032, 0.0135), bit, rond=0.001), boite(o2 + d * (L - 0.030) + t2 * 0.0230, (0.0065, 0.01, 0.0034), bit), k=0.0005), k=0.0015))
        teintes.append((o2, d, t))

    def metal(v, nn, col):
        D = np.stack([np.abs((v - o2) @ n) * 3 + np.linalg.norm((v - o2) - np.clip((v - o2) @ d, -0.02, 0.13)[:, None] * d, axis=1) for o2, d, _ in teintes], 1)
        i = D.argmin(1)
        for k, (_, _, t) in enumerate(teintes):
            col = melanger(col, t, (i == k) * 1.0)
        return col

    P.append(sculpter("cles", union(*formes), 0.0017, "#FFFFFF", "metal", os="pan", budget=760, dense=0.9, peindre=metal))
    return P


T = 0.202


def poinconneuse(j):
    """Pince à poinçonner les billets, tenue dans la main droite : mâchoires côté pouce, branches gainées de bordeaux."""
    w, a, l, p = prise(j, "D")
    c = w + a * 0.415 * T + p * 0.175 * T                                                 # creux de la main
    ax = unite(l + a * 0.10)
    b = unite(np.cross(ax, np.cross(p, ax)))                                              # dans la paume, perpendiculaire aux branches
    t = np.cross(ax, b)
    M = np.stack([ax, b, t], 1)
    q = lambda x, y=0.0, z=0.0: c + M @ np.array([x, y, z], float)
    # branches
    br = [tube([q(0.062, 0.004), q(0.020, 0.014), q(-0.040, 0.012), q(-0.088, 0.018)], [(0.0100, 0.0060)] * 4, haut=b), tube([q(0.062, -0.004), q(0.020, -0.016), q(-0.040, -0.022), q(-0.084, -0.034)], [(0.0100, 0.0060)] * 4, haut=b)]
    P = [sculpter("branches", union(*br, k=0.002), 0.0022, BORDEAUX, "plastique", os="mainD", budget=300, dense=0.8)]
    # tête : deux mâchoires écartées, axe, cheminée du poinçon
    haut = tube([q(0.056, -0.006), q(0.080, 0.012), q(0.118, 0.016), q(0.150, 0.013)], [(0.013, 0.0075), (0.0165, 0.0085), (0.0170, 0.0080), (0.0150, 0.0065)], haut=b)
    basm = tube([q(0.056, 0.006), q(0.080, -0.012), q(0.118, -0.015), q(0.152, -0.012)], [(0.013, 0.0075), (0.0165, 0.0080), (0.0170, 0.0070), (0.0150, 0.0055)], haut=b)
    tete = union(haut, basm, cylindre(q(0.066, 0, -0.017), q(0.066, 0, 0.017), 0.0145, rond=0.003), cylindre(q(0.132, 0.010), q(0.132, 0.036), 0.0115, 0.0100, rond=0.003), k=0.004)
    P.append(sculpter("pince", tete, 0.0020, LAITON, "metal", os="mainD", budget=620, dense=0.9))
    P.append(sculpter("ressort", tube([q(0.040, 0.010), q(0.028, 0.0), q(0.040, -0.011)], [(0.0060, 0.0014)] * 3, haut=(M @ np.array([1.0, 0, 0]))), 0.0014, "#C9CDD1", "metal", os="mainD", budget=40, dense=0.5))
    return P


def mains(j):
    P = []
    for c, s in (("G", 1), ("D", -1)):
        w = j["main" + c]
        u = unite(w - j["avant" + c])
        d, po = ([(44, 66, 36, 5), (48, 68, 36, 1), (52, 70, 36, -3), (56, 70, 36, -8)], ((0.52, 0.40, 0.62), (0.80, -0.22, 0.42))) if c == "D" else ([(12, 22, 16, 7), (14, 26, 18, 2), (18, 30, 20, -4), (22, 34, 22, -9)], ((0.52, 0.72, 0.28), (0.88, 0.20, 0.24)))
        g, info = main(w + u * 0.004, u, (-s, 0, 0), (0, -0.4, 1), T=T, doigts=d, pouce=po, gros=1.12, r_bras=0.034)
        a = j["avant" + c]                                                                # l'avant-bras nu et la main sont d'un seul tenant
        g = union(g, tube([a + u * 0.05, a + u * 0.15, w], [0.043, 0.0395, 0.0345]), k=0.012)
        P.append(sculpter("main" + c, g, 0.0022, "#FFFFFF", "peau", os=poids_avant_bras(j, c), budget=1180, dense=1.1, chair=True, peindre=peindre_main(info)))
    return P


ACCUEIL = {"brasD": (14.9, 28.9, -15.6), "avantD": (-61, -17.8, 0), "mainD": (-19.6, -8.1, 6.5), "brasG": (16.8, -44.5, 2.7), "avantG": (-12.4, 25, 0), "mainG": (16.6, 8.3, -1.1)}
PEAUX = {"tete_manech": "#EFC5AB"}
