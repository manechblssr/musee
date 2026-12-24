"""Archétype 3 : le retraité tranquille. Débardeur vert à côtes, chemise moutarde, sacoche, parapluie tenu dans le dos."""
import numpy as np

import formes as f
import leger
from anatomie import main, peindre_main
from atelier import melanger, sculpter
from coiffure import bouclettes, branches, calotte, demi_lunes, lisiere, meche, meche_sur, peigne, sel, toison, verres
from corps import derby, bouton, cotes_tour, entrejambe, jambes, poids_avant_bras, poids_bras, poids_jambes, poids_tronc, sous, squelette, sur
from formes import boite, bouger, coller, coque, creux, cylindre, demi_espace, doux, ell, inter, libre, loft, moins, rides, rot, somme, tore, tube, union, unite
from pose import ramener
from regard import Ouverture, autour, ouvertures, yeux
from tetes import carnation, deux_levres, ligne, paupieres_haut, poids_visage, sourcils, tache, traits, visage

GABARIT = dict(
    crane=((0, 0.025, 1.660), (0.160, 0.174, 0.152)),
    face=[(1.310, 0, -0.078, 0.062, 0.050, 0.070), (1.338, 0, -0.072, 0.112, 0.080, 0.105), (1.385, 0, -0.056, 0.154, 0.108, 0.130), (1.440, 0, -0.038, 0.176, 0.124, 0.150),
          (1.510, 0, -0.022, 0.176, 0.130, 0.160), (1.590, 0, -0.010, 0.164, 0.130, 0.165), (1.680, 0, 0.000, 0.150, 0.134, 0.165), (1.760, 0, 0.010, 0.120, 0.112, 0.145)],
    volumes=[((0.100, -0.086, 1.470), (0.054, 0.048, 0.050)), ((0, -0.112, 1.352), (0.046, 0.032, 0.032))],
    oeil=(0.061, -0.096, 1.602, 0.045),
    oreille=((0.176, 0.045, 1.530), 0.066),
    cou=([(0, 0.080, 1.18), (0, 0.060, 1.30), (0, 0.040, 1.42)], [0.090, 0.086, 0.090]),
    joue=(0.106, -0.112, 1.500), rj=(0.044, 0.05, 0.036), large_machoire=0.13,
)
ACIER = "#8D9296"


def broussaille(peau, axe, larg, couleur, brins, avance=0.004, D=None):
    """Sourcils en touffes : des mèches courtes qui partent de l'arcade et se chevauchent. Un brin = (départ, arrivée, montée, largeur), le long de l'axe."""
    P = []
    for s, nom in ((1, "G"), (-1, "D")):
        c = f.courbe(np.array(axe if s > 0 or D is None else D), 61)
        lieu = lambda t: np.array([np.interp(t, np.linspace(0, 1, 61), c[:, i]) for i in (0, 1)])
        M = []
        for a, b, m, w in brins:
            q = [lieu(a), lieu((a + b) / 2) + [0, m * 0.45], lieu(b) + [0, m]]
            M.append(meche(ligne(peau, [(s * x, z) for x, z in q], avance), [w * 0.55, w, w * 0.16], epais=0.62, haut=(0, -1, 0.15), sillons=(4, 0.0018)))
        L = ligne(peau, [(s * x, z) for x, z in (axe if s > 0 or D is None else D)], avance)
        P.append(sculpter("sourcil" + nom, union(*M, k=0.0035), 0.0013, couleur, "cheveux", os="sourcil" + nom, tete=True, bas=leger.tuyau(L, [(w, w * 0.72) for w in larg], 10, 9, haut=(0, -1, 0.15), maigre=0.0012),
                          loin=leger.tuyau(L, [(w, w * 0.72) for w in larg], 5, 5, haut=(0, -1, 0.15), calotte=0)))
    return P


def lorgnons(peau, g, z, ecart, larg, haut):
    """Demi-lunes d'acier : le pont repose sur l'arête du nez, les tiges longent la tempe et passent par-dessus l'oreille."""
    nez = union(peau, tube([p for p, _ in g["arete"]], [r for _, r in g["arete"]]), *(ell(c, r) for c, r in g["nez"]), k=0.016)
    y = f.poser(nez, 0, z + 0.011)[0][1] + 0.0024
    tiges = branches(peau, (ecart + larg, y + 0.010, z), g["oreille"], r=0.0034, h=0.0068)
    return [sculpter("lunettes", demi_lunes(y, z, ecart, larg, haut, tiges=tiges), 0.0013, ACIER, "metal", budget=700, dense=0.6, tete=True),
            verres([((s * ecart, y, z), (larg - 0.002, 0, 0), (0, 0, haut - 0.002), 2.0, True) for s in (-1, 1)])]


def tete_gerard():
    peau, sss, blanc = "#E8B7A0", "#DC7867", "#E2DFD8"
    g = dict(GABARIT)
    # petits yeux enfoncés, la peau du sourcil tombe sur le tiers externe : il a la larme facile
    g["oeil"] = (0.0590, -0.0965, 1.600, 0.0350)
    g["regard"] = dict(nez=(-0.80, -0.04), tempe=(0.82, -0.20), haut=[(-0.46, 0.30), (-0.06, 0.355), (0.44, 0.18)], bas=[(-0.42, -0.36), (0.08, -0.45), (0.50, -0.42)],
                       pli=(0.12, 0.05, -0.24), chair=(0.27, 0.15), fond=0.26, raccord=0.55, D=dict(pli=(0.12, 0.02, -0.30), bas=[(-0.42, -0.38), (0.08, -0.50), (0.50, -0.47)]))
    g["volumes"] = [((0.104, -0.080, 1.430), (0.060, 0.050, 0.062)), ((0, -0.112, 1.350), (0.052, 0.034, 0.036)), ((0.082, -0.090, 1.360), (0.046, 0.040, 0.036)), ((0.060, -0.104, 1.665), (0.056, 0.030, 0.022))]
    g["arete"] = [((0, -0.124, 1.622), 0.0130), ((0, -0.146, 1.584), 0.0165), ((0, -0.166, 1.556), 0.0220)]
    g["nez"] = [((0, -0.192, 1.530), (0.0380, 0.0340, 0.0330)), ((0.0290, -0.162, 1.522), (0.0200, 0.0240, 0.0175))]
    g["narines"] = [((0.0150, -0.178, 1.5010), (0.0070, 0.0100, 0.0060))]
    g["bouche"] = dict(pts=[(-0.044, 1.429), (-0.026, 1.4215), (-0.006, 1.4225), (0.014, 1.4185), (0.036, 1.4240), (0.054, 1.4385)], haut=0.0050, bas=0.0120, fard=0.40, fente=0.0014)
    g["plis"] = [([(0.044, 1.520), (0.080, 1.478), (0.104, 1.420), (0.098, 1.372)], 0.0080, 0.0056)]
    # le front plisse au milieu, là où les sourcils montent ; une fossette au menton, de travers
    g["rides"] = [([(-0.050, 1.724), (-0.018, 1.736), (0.020, 1.733), (0.056, 1.719)], 0.0050, 0.0026), ([(-0.030, 1.753), (0.008, 1.759), (0.044, 1.750)], 0.0050, 0.0018), ([(-0.022, 1.371), (0.012, 1.366)], 0.0070, 0.0026)]
    # une poche sous chaque œil, la droite plus lourde
    g["relief"] = somme(autour(g, 1, "bas", 0.30, -0.50, 0.70, 0.0075, -0.0026), autour(g, 1, "bas", 0.62, -0.62, 0.66, 0.0050, 0.0030, 0.08), autour(g, -1, "bas", 0.32, -0.50, 0.74, 0.0085, -0.0034), autour(g, -1, "bas", 0.70, -0.62, 0.76, 0.0050, 0.0036, 0.10))
    g["fard_joue"] = 0.16
    nue, rep = visage(g)
    humides = ouvertures(g)

    def plus(v, n, c):
        rouge = tache(v, (0, -0.200, 1.528), (0.034, 0.034, 0.030)) * 0.34
        c = c * (1 - rouge[:, None] * np.array([0.02, 0.42, 0.42]))
        for o in humides:                                                              # le bord des yeux est mouillé
            _, _, b, rho, x, _ = o.ecarts(v)
            b = b / o.r
            coins = doux(o.nez[0] - 0.05, o.nez[0] + 0.45, x) * doux(o.tempe[0] + 0.05, o.tempe[0] - 0.45, x) * doux(1.7, 1.3, rho) * (v[:, 1] < o.c[1])
            c = melanger(c, "#D98A80", doux(-0.12, -0.02, b) * coins * (0.50 * doux(0.075, 0.015, b) + 0.10 * np.exp(-(b / 0.40) ** 2)))
        for p, r, k in (((0.052, -0.110, 1.775), 0.0085, 0.42), ((0.070, -0.098, 1.768), 0.0050, 0.36), ((-0.092, -0.085, 1.752), 0.0070, 0.34)):
            c = melanger(c, "#B97F62", doux(1.3, 0.7, np.linalg.norm((v - np.array(p)) * [1, 0.5, 1.25], axis=1) / r) * k)     # taches de soleil sur le crâne nu
        return c

    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#B9675B", force=1.25, plus=plus), budget=2700, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#93AEBB", t_iris=0.45, vers=(0, 0), blanc="#EFE3D8", pupille=0.48, anneau=0.12, lueur=0.45, arc=("#CBD3D2", 0.22))
    P += paupieres_haut(g, peau, sss)
    P += broussaille(rep["lisse"], [(0.022, 1.692), (0.050, 1.692), (0.086, 1.668), (0.118, 1.632)], [0.0100, 0.0150, 0.0140, 0.0060], blanc,
                     [(0.0, 0.30, 0.011, 0.0088), (0.02, 0.42, 0.003, 0.0100), (0.05, 0.34, -0.007, 0.0080), (0.20, 0.62, 0.010, 0.0098), (0.24, 0.66, -0.003, 0.0106), (0.44, 0.84, 0.007, 0.0096), (0.48, 0.88, -0.006, 0.0100), (0.64, 1.02, 0.008, 0.0082), (0.70, 1.08, -0.003, 0.0086)],
                     D=[(0.022, 1.686), (0.050, 1.688), (0.086, 1.665), (0.116, 1.626)])
    # moustache en deux ailes : sept mèches par côté, de longueurs inégales, dont les pointes se séparent
    M = [meche([(s * 0.002, -0.166, 1.482), (s * 0.040, -0.172, 1.478), (s * 0.080, -0.150, 1.458), (s * 0.104, -0.128, 1.448)], [0.022, 0.025, 0.022, 0.008], epais=0.60, haut=(0, -1, 0.25), sillons=(7, 0.0022)) for s in (1, -1)]
    for s, q in ((1, 1.0), (-1, 0.96)):
        for i, (dy, dz, dm, L, w, bout) in enumerate(((0.000, 0.000, 0.000, 1.00, 0.0190, 0.030), (-0.006, 0.010, 0.007, 0.90, 0.0165, 0.024), (-0.002, 0.020, 0.014, 0.66, 0.0130, 0.010), (-0.005, -0.008, -0.008, 0.94, 0.0170, 0.016),
                                                        (0.001, -0.016, -0.017, 0.80, 0.0155, 0.004), (0.004, -0.022, -0.026, 0.60, 0.0125, -0.010), (-0.008, 0.002, -0.002, 0.78, 0.0130, 0.012))):
            L, dm = L * q, dm + 0.0015 * s * (-1) ** i
            M.append(meche([(s * 0.003, -0.172 + dy, 1.480 + dz), (s * 0.044 * L, -0.182 + dy, 1.479 + dm), (s * 0.090 * L, -0.158 + dy, 1.459 + dm), (s * 0.122 * L, -0.124 + dy, 1.450 + dm * 0.8), (s * 0.140 * L, -0.104 + dy, 1.452 + dm * 0.6 + bout)],
                           [w * 0.50, w, w * 0.96, w * 0.55, 0.0020], epais=0.60, haut=(0, -1, 0.25), sillons=(6, 0.0022)))
    P.append(sculpter("moustache", union(*M, k=0.0030), 0.0017, blanc, "cheveux", budget=860, tete=True, dense=1.15, os="tete"))
    # couronne de grosses touffes blanches autour du crâne nu : elles se soulèvent en haut, rebiquent dans la nuque
    h = np.random.default_rng(11)

    def lieu(s, a, z, d):
        r = np.radians(a)
        c = np.sqrt(max(0.30, 1 - ((z - 1.600) / 0.215) ** 2))
        return np.array([s * np.sin(r) * (0.172 * c + d), 0.030 - np.cos(r) * (0.182 * c + d), z])

    B = []
    for s in (1, -1):
        u = lambda k: h.uniform(-k, k)
        for a, w, dz, sens in ((88, 0.040, 0.000, 1), (110, 0.054, 0.020, 1), (136, 0.056, 0.008, 1), (163, 0.058, 0.016, -1 if s > 0 else 1)):
            a, d = a + u(3), 20 * sens + u(5)
            B.append(([lieu(s, a - d * 0.8, 1.590 + u(0.006), 0.002), lieu(s, a - d * 0.3, 1.640, (0.026 if a > 100 else 0.012) + u(0.004)), lieu(s, a + d * 0.3, 1.696 + dz, (0.030 if a > 100 else 0.014) + u(0.006)), lieu(s, a + d, 1.724 + dz, 0.002)], [w * 0.55, w, w * 0.90, w * 0.24], a, s))
        for a, w, dz, sens in ((108, 0.048, 0.004, 1), (133, 0.054, -0.008, -1), (160, 0.056, 0.006, 1)):
            a, d = a + u(3), 17 * sens + u(5)
            B.append(([lieu(s, a - d, 1.640 + dz, 0.006), lieu(s, a - d * 0.4, 1.604 + dz, 0.036 + u(0.005)), lieu(s, a + d * 0.4, 1.548 + dz, 0.040 + u(0.005)), lieu(s, a + d, 1.508 + dz, 0.020)], [w * 0.55, w, w * 0.94, w * 0.30], a, s))
        for a, w, dz, sens in ((119, 0.040, 0.004, 1), (144, 0.044, -0.004, 1), (169, 0.044, 0.000, -1 if s > 0 else 1)):
            a, d = a + u(3), 13 * sens + u(4)
            B.append(([lieu(s, a - d, 1.552 + dz, 0.004), lieu(s, a - d * 0.3, 1.514 + dz, 0.028), lieu(s, a + d * 0.5, 1.470 + dz, 0.026 + u(0.005)), lieu(s, a + d * 1.1, 1.440 + dz, 0.044)], [w * 0.55, w, w * 0.84, w * 0.18], a, s))
    dehors = lambda a, s: (s * np.sin(np.radians(a)), -np.cos(np.radians(a)), 0.15)
    B = [meche(p, w, epais=0.62, haut=[dehors(a - 12, s), dehors(a - 3, s), dehors(a + 5, s), dehors(a + 12, s)], sillons=(7, 0.0046)) for p, w, a, s in B]
    base = inter(union(ell((0, 0.030, 1.580), (0.178, 0.206, 0.128)), f.gonfler(rep["lisse"], 0.008), k=0.02), libre(lambda P: 0.054 - (P[:, 1] + 0.35 * (P[:, 2] - 1.55))), libre(lambda P: np.maximum(P[:, 2] - 1.690, 1.450 - P[:, 2])), k=0.01)
    P.append(sculpter("cheveux", union(base, *B, k=0.007), 0.0025, blanc, "cheveux", budget=3000, tete=True, peindre=lambda v, n, c: melanger(c, "#C4C0BA", doux(1.56, 1.47, v[:, 2]) * 0.6)))
    P += lorgnons(rep["lisse"], g, 1.569, 0.066, 0.047, 0.037)
    return P, g


def tete_moussa():
    peau, sss, noir, clair = "#563220", "#843522", "#2D2826", "#7E7C7A"
    g = dict(GABARIT)
    # grand ouverts, l'iris en haut : il regarde par-dessus ses verres et il rit
    g["oeil"] = (0.0610, -0.0950, 1.604, 0.0455)
    g["regard"] = dict(nez=(-0.78, -0.10), tempe=(0.84, -0.02), haut=[(-0.52, 0.225), (-0.18, 0.325), (0.24, 0.325), (0.58, 0.190)], bas=[(-0.48, -0.41), (-0.12, -0.465), (0.26, -0.320), (0.60, -0.125)],
                       pli=(0.05, 0.13, 0.12), chair=(0.24, 0.13), fond=0.06, raccord=0.60, D=dict(bas=[(-0.48, -0.385), (-0.12, -0.430), (0.26, -0.280), (0.60, -0.100)]))
    g["volumes"] = [((0.101, -0.103, 1.526), (0.049, 0.046, 0.038)), ((0, -0.112, 1.352), (0.050, 0.032, 0.032)), ((0.060, -0.104, 1.665), (0.056, 0.028, 0.022))]
    g["arete"] = [((0, -0.124, 1.622), 0.0135), ((0, -0.146, 1.584), 0.0165), ((0, -0.164, 1.556), 0.0210)]
    g["nez"] = [((0, -0.180, 1.532), (0.0320, 0.0270, 0.0250)), ((0.0310, -0.158, 1.526), (0.0205, 0.0230, 0.0180))]
    g["narines"] = [((0.0170, -0.172, 1.5080), (0.0076, 0.0100, 0.0056))]
    g["bouche"] = dict(pts=[(-0.064, 1.449), (-0.044, 1.432), (-0.016, 1.4265), (0.004, 1.4235), (0.026, 1.4275), (0.052, 1.440), (0.073, 1.466)], haut=0.0075, bas=0.0098, avance=0.001, fente=0.0016, k=0.016)
    g["plis"] = [([(0.046, 1.522), (0.077, 1.490), (0.090, 1.448)], 0.0070, 0.0062)]
    # deux plis au front, coupés de travers ; trois en éventail à chaque tempe
    g["rides"] = [([(-0.070, 1.722), (-0.026, 1.716), (0.018, 1.722), (0.040, 1.730)], 0.0045, 0.0024), ([(-0.022, 1.700), (0.004, 1.697), (0.026, 1.702)], 0.0045, 0.0022),
                 ([(0.074, 1.478), (0.082, 1.466), (0.080, 1.452)], 0.0060, 0.0050), ([(-0.066, 1.458), (-0.072, 1.448), (-0.070, 1.438)], 0.0050, 0.0034)]
    eventail = [(0.0046, 0.0080, (0.98, 0.20), (1.54, 0.70)), (0.0050, 0.0090, (1.04, -0.05), (1.72, 0.08)), (0.0046, 0.0080, (0.98, -0.30), (1.54, -0.52))]
    g["plis"] += [([tuple(Ouverture(g, 1).face(*(np.array(a) * (1 - t) + np.array(b) * t + [0, 0.05 * t * (1 - t)]))) for t in (0, 0.5, 1)], l, p) for l, p, a, b in eventail]
    g["relief"] = somme(*(autour(g, s, "bas", 0.24, -0.30, 0.78, 0.0085, -0.0044) for s in (1, -1)), *(autour(g, s, "bas", 0.52, -0.34, 0.90, 0.0050, 0.0048, 0.06) for s in (1, -1)))
    g["fard_joue"] = 0.05
    nue, rep = visage(g)
    bouche = lambda v, n, c: deux_levres(c, v, rep["bouche"], "#40231A", "#613528", (0.0115, 0.0160))
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, force=0.9, plus=bouche), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#6E4B35", t_iris=0.43, vers=(0, 3), blanc="#E3D7C5", lueur=0.35, anneau=0.14, pupille=0.43, arc=("#76858F", 0.25))
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.030, 1.692), (0.058, 1.714), (0.094, 1.720), (0.128, 1.694)], [0.0070, 0.0125, 0.0140, 0.0075], "#8E9093", avance=0.003, sillons=(8, 0.0022), D=[(0.028, 1.684), (0.056, 1.704), (0.092, 1.711), (0.126, 1.688)])
    zl = lisiere((0, 0.02, 0), [(0, 1.742), (30, 1.738), (48, 1.728), (58, 1.690), (68, 1.625), (80, 1.590), (96, 1.560), (112, 1.500), (140, 1.440), (180, 1.425)])
    grisonne = lambda v: 0.42 + 0.50 * doux(1.750, 1.600, v[:, 2])                         # les tempes blanchissent d'abord
    P.append(sculpter("cheveux", f.relief(calotte(ell((0, 0.028, 1.655), (0.172, 0.188, 0.166)), zl, k=0.010), bouclettes(0.0064, 0.0019)), 0.0019, noir, "laine", budget=1500, tete=True, peindre=sel(clair, 0.0064, grisonne, 0.65)))
    lev = tube(rep["bouche"], [0.0090, 0.0165, 0.0180, 0.0170, 0.0100])
    phi = lambda q: lisiere((0, 0.02, 0), q)
    b = toison(rep["lisse"], phi([(0, 1.500), (14, 1.497), (24, 1.470), (34, 1.430), (50, 1.428), (72, 1.488), (88, 1.590), (104, 1.600), (180, 1.4)]),
               phi([(0, 1.2), (60, 1.25), (92, 1.40), (106, 1.50), (112, 1.62), (180, 1.7)]), 0.0070, k=0.006, sauf=lev, grain=0.0)
    P.append(sculpter("barbe", f.relief(b, bouclettes(0.0058, 0.0014)), 0.0018, noir, "laine", os=poids_visage(g, rep), budget=900, tete=True,
                      peindre=sel(clair, 0.0058, lambda v: 0.55 + 0.45 * doux(0.090, 0.030, np.abs(v[:, 0])) * doux(1.42, 1.36, v[:, 2]), 0.65)))
    P += lorgnons(rep["lisse"], g, 1.571, 0.069, 0.051, 0.037)
    return P, g


def tete_haruo():
    peau, sss, gris = "#DFBA96", "#C77656", "#A6A8AD"
    g = dict(GABARIT)
    g["face"] = [(1.306, 0, -0.080, 0.050, 0.044, 0.070), (1.334, 0, -0.074, 0.098, 0.074, 0.105), (1.385, 0, -0.056, 0.148, 0.104, 0.130), (1.440, 0, -0.038, 0.174, 0.122, 0.150),
                 (1.510, 0, -0.022, 0.180, 0.130, 0.160), (1.590, 0, -0.010, 0.170, 0.130, 0.165), (1.680, 0, 0.000, 0.154, 0.134, 0.165), (1.760, 0, 0.010, 0.120, 0.112, 0.145)]
    # le bord du haut bombe, la joue pousse celui du bas jusque sur l'iris
    g["oeil"] = (0.0630, -0.0955, 1.600, 0.0460)
    g["regard"] = dict(nez=(-0.76, -0.27), tempe=(0.80, -0.23), haut=[(-0.54, 0.190), (-0.22, 0.350), (0.20, 0.365), (0.56, 0.205)], bas=[(-0.44, -0.225), (0.02, -0.190), (0.46, -0.190)],
                       pli=(0.0, 0.09, -0.06), chair=(0.24, 0.16), fond=0.06, raccord=0.60, D=dict(pli=(0.0, 0.05, -0.14), bas=[(-0.44, -0.210), (0.02, -0.160), (0.46, -0.170)]))
    g["volumes"] = [((0.106, -0.092, 1.502), (0.056, 0.048, 0.050)), ((0, -0.110, 1.346), (0.042, 0.030, 0.030))]
    g["arete"] = [((0, -0.122, 1.612), 0.0115), ((0, -0.140, 1.580), 0.0135), ((0, -0.156, 1.554), 0.0170)]
    g["nez"] = [((0, -0.170, 1.534), (0.0265, 0.0215, 0.0205)), ((0.0240, -0.152, 1.527), (0.0165, 0.0195, 0.0150))]
    g["narines"] = [((0.0135, -0.164, 1.5135), (0.0060, 0.0082, 0.0046))]
    g["bouche"] = dict(pts=[(-0.054, 1.4570), (-0.036, 1.4440), (-0.015, 1.4415), (0.001, 1.4375), (0.018, 1.4410), (0.042, 1.4450), (0.063, 1.4650)], haut=0.0055, bas=0.0105, fard=0.45, fente=0.0014)
    g["plis"] = [([(0.044, 1.514), (0.072, 1.484), (0.082, 1.452)], 0.0065, 0.0032)]
    # deux plis de joue sous chaque œil, comme deux sourires
    g["relief"] = somme(*(x for s in (1, -1) for x in (autour(g, s, "bas", 0.15, -0.44, 0.66, 0.0075, -0.0040), autour(g, s, "bas", 0.35, -0.50, 0.98, 0.0065, 0.0052, 0.05), autour(g, s, "bas", 0.92, 0.05, 1.26, 0.0070, 0.0054, 0.06))))
    g["fard_joue"] = 0.10
    g["oreille"] = ((0.182, 0.045, 1.530), 0.062)
    nue, rep = visage(g)
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#C07E68"), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#5F4231", t_iris=0.46, vers=(0, 3), lueur=0.45)
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.030, 1.659), (0.052, 1.670), (0.078, 1.675), (0.104, 1.668), (0.124, 1.654)], [0.0062, 0.0112, 0.0122, 0.0088, 0.0030], "#6E7074", avance=0.003, sillons=(9, 0.0022), D=[(0.030, 1.656), (0.053, 1.668), (0.080, 1.673), (0.106, 1.665), (0.125, 1.650)])
    zl = lisiere((0, 0.02, 0), [(0, 1.752), (28, 1.742), (46, 1.728), (58, 1.680), (68, 1.610), (80, 1.584), (96, 1.560), (112, 1.500), (140, 1.436), (180, 1.420)])
    vol = union(ell((0, 0.028, 1.655), (0.176, 0.190, 0.168)), ell((0, -0.016, 1.764), (0.134, 0.126, 0.084)), k=0.05)
    vol = union(vol, f.gonfler(rep["lisse"], 0.007), k=0.020)                             # courts jusque dans la nuque
    dome = calotte(vol, zl, k=0.012)
    # coupe peignée vers l'arrière : des mèches de largeurs inégales partent de la lisière, passent le sommet et s'écartent d'une raie à droite
    M = []
    for i, x in enumerate(np.linspace(-0.108, 0.112, 12)):
        dv, w, dz = 0.014 * np.sin(i * 2.4), 0.0165 + 0.0050 * (np.sin(i * 1.7 + 0.6)), 0.005 * np.cos(i * 2.1)
        x1 = x * 1.10 + 0.020 * (1 if x > -0.060 else -1)
        M.append(meche_sur(vol, [(x, -0.150, 1.768 + dz * 0.6 - 0.9 * max(abs(x) - 0.07, 0)), (x1 * 0.98, -0.110, 1.815), (x1 + dv, -0.020, 1.850), (x1 * 1.05 + dv, 0.090, 1.828), (x1 * 1.06, 0.172, 1.745), (x1 * 0.98, 0.205, 1.640 - 2 * dz)], [w * 0.34, w * 0.92, w * 1.08, w * 1.02, w * 0.85, w * 0.16], h=0.0010 + 0.0010 * (i % 3), epais=0.38, sillons=(6, 0.0018)))
    for s in (1, -1):                                                                      # au-dessus des oreilles, elles filent vers la nuque
        for a, z, w in ((62, 1.690, 0.0190), (72, 1.655, 0.0180), (84, 1.690, 0.0200), (100, 1.640, 0.0190), (112, 1.590, 0.0180)):
            u = lambda t, zz: (s * np.sin(np.radians(t)) * 0.180, 0.028 - np.cos(np.radians(t)) * 0.190, zz)
            M.append(meche_sur(vol, [u(a, z), u(a + 14, z + 0.004), u(a + 32, z - 0.024), u(a + 50, z - 0.066)], [w * 0.40, w, w * 0.95, w * 0.18], h=0.0014, epais=0.34, sillons=(6, 0.0018)))
    P.append(sculpter("cheveux", union(f.relief(dome, peigne(41, 0.0030, (0, 0.03), 1.86, 1.76)), *M, k=0.0060), 0.0023, gris, "cheveux", budget=2100, tete=True,
                      peindre=lambda v, n, c: melanger(c, "#7D7F84", doux(1.60, 1.47, v[:, 2]) * 0.65)))
    M = [meche([(s * 0.003, -0.160, 1.492), (s * 0.030, -0.164, 1.486), (s * 0.056, -0.152, 1.466), (s * 0.070, -0.136, 1.446)], [0.0060, 0.0125, 0.0105, 0.0024], epais=0.55, haut=(0, -1, 0.2), sillons=(8, 0.0018)) for s in (1, -1)]
    P.append(sculpter("moustache", union(*M, k=0.002), 0.0015, "#55575B", "cheveux", budget=260, tete=True))
    bouc = []
    for i, x in enumerate(np.linspace(-0.040, 0.040, 9)):                                   # neuf mèches fines, plus longues au milieu, qui se rejoignent en pointe
        a = ligne(rep["lisse"], [(x * 0.70, 1.408 - 0.004 * (i % 2)), (x * 1.15, 1.368)], 0.004 + 0.003 * (i % 2))
        bouc.append(meche([a[0], a[1], a[1] + [-x * 0.18, 0.004 + abs(x) * 0.20, -0.034 + abs(x) * 0.30], a[1] + [-x * 0.52, 0.014 + abs(x) * 0.25, -0.066 + abs(x) * 0.75 + 0.004 * (i % 3)]], [0.0070, 0.0118, 0.0100, 0.0016], epais=0.80, haut=(0, -1, 0), sillons=(5, 0.0020)))
    bouc.append(meche(ligne(rep["lisse"], [(0.000, 1.422), (0.001, 1.410), (0.000, 1.396)], 0.003), [0.0060, 0.0085, 0.0040], epais=0.6, haut=(0, -1, 0), sillons=(4, 0.0016)))
    P.append(sculpter("bouc", union(*bouc, k=0.0030), 0.0017, "#66686C", "cheveux", os="machoire", budget=520, tete=True, peindre=lambda v, n, c: melanger(c, "#A3A5AA", 0.55 * doux(1.350, 1.310, v[:, 2]))))
    P += lorgnons(rep["lisse"], g, 1.567, 0.065, 0.046, 0.036)
    return P, g


# --- corps ------------------------------------------------------------------

ECHELLE = 1.12
SANS_FOULE = ("boutonch", "boucle", "pointe")
SAPIN, MOUTARDE, TERRE, CUIR = "#2F6348", "#D69F34", "#5C4030", "#6A3E22"


def corps():
    j = squelette(bassin=0.600, taille=0.700, cou=(0, -0.050, 1.160), epaule=(0.205, 0.030, 1.050), hanche=(0.098, 0.0, 0.565), genou=(0.112, -0.010, 0.345), cheville=(0.114, 0.020, 0.130), bras=0.275, avant=0.250, ecart=32, flexion=40, devant=2)
    j["pan"] = np.array([0.262, -0.075, 0.640])
    P = []
    S = [(1.180, 0, 0.000, 0.100, 0.092, 0.100), (1.135, 0, 0.012, 0.176, 0.118, 0.126), (1.060, 0, 0.014, 0.218, 0.152, 0.152), (0.950, 0, 0.002, 0.236, 0.202, 0.166), (0.820, 0, -0.010, 0.264, 0.248, 0.172),
         (0.700, 0, -0.014, 0.286, 0.270, 0.180), (0.620, 0, -0.010, 0.280, 0.256, 0.178), (0.556, 0, -0.006, 0.262, 0.236, 0.172)]
    plein = loft(S, expo=2.25, rond=0.014)
    # débardeur : encolure en V, emmanchures bordées, mailles à côtes
    colV = lambda P: np.where(P[:, 1] < 0.02, (P[:, 2] - 0.960) * 0.86 - np.abs(P[:, 0]) * 1.05, (P[:, 2] - 1.128) * 1.0 - 0.0 * np.abs(P[:, 0]))
    em = [((s * 0.232, 0.026, 1.040), (0.052, 0.112, 0.125)) for s in (1, -1)]
    trous = [ell(c, r, rot("y", -10 if c[0] > 0 else 10)) for c, r in em]
    deb = moins(plein, libre(lambda P: -colV(P)), *trous, k=0.005)
    dedans = inter(f.gonfler(plein, -0.017), demi_espace((0, 0, 0.66), (0, 0, -1)), k=0.004)      # le bas reste plein : le sillon de l'ourlet ne le perce pas
    deb = moins(deb, dedans, k=0.002)
    bordV = lambda P: np.abs(colV(P) + 0.011) - 0.010
    bordE = lambda P: np.minimum.reduce([np.abs(t(P) - 0.010) - 0.0095 for t in trous])

    def mailles(P):
        z = P[:, 2]
        c = cotes_tour(76, 0.0060, (0, 0.0))(P)
        bas = doux(0.600, 0.594, z)
        c = c * (1 - bas) + cotes_tour(120, 0.0034)(P) * bas - f.F(0.0045) * np.exp(-((z - 0.600) / 0.007) ** 2)
        b = np.minimum(bordV(P), bordE(P))
        m = doux(0.001, -0.001, b)
        return (c * (1 - m) + m * 0.0030 - 0.004 * np.exp(-(b / 0.0022) ** 2)).astype(f.F)

    P.append(sculpter("debardeur", f.relief(deb, mailles, 0.012), 0.0036, SAPIN, "laine", os=poids_tronc(j), budget=2300, peindre=lambda v, n, c: c * ((0.94 + 0.10 * np.sin(v[:, 2] * 620 + np.arctan2(v[:, 0], -v[:, 1]) * 76) ** 2) * (1 - 0.26 * doux(-0.0002, -0.0030, mailles(v.astype(f.F)))))[:, None]))
    # chemise : plastron, col à pointes, manches retroussées
    pl = inter(f.gonfler(plein, -0.013), libre(lambda P: 0.90 - P[:, 2]), libre(lambda P: P[:, 1] - 0.16))
    pl = f.relief(pl, somme(creux([(0.016, -0.2, 0.93), (0.018, -0.2, 1.15)], 0.003, 0.003, fin=None)))
    P.append(sculpter("plastron", pl, 0.0040, MOUTARDE, "tissu", os="torse", budget=520, dense=0.8))
    for i, z in enumerate((1.045, 0.995)):
        p, n = sur(pl, 0.0, z)
        P.append(sculpter(f"boutonch{i}", bouton(p, n, 0.0095, 0.003), 0.0010, "#F0E4C8", "plastique", os="torse", dense=0.6, bas=leger.pastille(p, n, 0.0095, 0.003)))
    anneau = coque(loft([(1.105, 0, -0.014, 0.128, 0.108, 0.118), (1.150, 0, -0.018, 0.130, 0.114, 0.116), (1.190, 0, -0.024, 0.140, 0.130, 0.120)], rond=0.003), 0.010)
    ov = libre(lambda P: (np.abs(np.degrees(np.arctan2(P[:, 0], -(P[:, 1] + 0.02)))) - 8) * 0.01745 * 0.12)
    haut = libre(lambda P: P[:, 2] - 1.168 + 0.026 * doux(0.02, -0.12, P[:, 1]))
    pied = inter(moins(anneau, ov, k=0.003), haut, k=0.004)
    aile = []
    for s in (1, -1):
        pts = [(s * 0.012, -0.156, 1.138), (s * 0.078, -0.134, 1.160), (s * 0.131, -0.062, 1.178), (s * 0.143, 0.020, 1.186), (s * 0.094, 0.094, 1.188), (0, 0.115, 1.188)]
        aile.append(tube(pts, [(0.030, 0.0062), (0.036, 0.0062), (0.030, 0.006), (0.026, 0.006), (0.026, 0.006), (0.026, 0.006)], haut=[(s * 0.10, -1, 0.42), (s * 0.5, -0.9, 0.42), (s * 0.9, -0.3, 0.42), (s * 0.95, 0.2, 0.42), (s * 0.6, 0.8, 0.42), (0, 1, 0.42)], n=25))
        aile.append(tube([(s * 0.032, -0.160, 1.128), (s * 0.052, -0.170, 1.092), (s * 0.060, -0.180, 1.066)], [(0.036, 0.0062), (0.024, 0.0058), (0.003, 0.004)], haut=(s * 0.1, -1, 0.3)))
    P.append(sculpter("col", union(pied, *aile, k=0.006), 0.0028, MOUTARDE, "tissu", os="torse", budget=620))
    for c in "GD":
        e, co, w = j["bras" + c], j["avant" + c], j["main" + c]
        u1, u2 = unite(co - e), unite(w - co)
        fin = co + u2 * 0.030
        m = inter(tube([e - u1 * 0.02, e + u1 * 0.10, co - u1 * 0.02, co + u2 * 0.070], [0.092, 0.100, 0.090, 0.082], n=13), demi_espace(fin, u2), k=0.004)
        m = f.relief(m, somme(rides(co, unite(w - e), 0.09, 0.0060, 0.036), rides(e + u1 * 0.09, u1, 0.07, 0.0045, 0.040)))
        rev = inter(tube([co - u1 * 0.01, co + u2 * 0.060], [0.096, 0.092], n=5), demi_espace(fin + u2 * 0.006, u2), demi_espace(fin - u2 * 0.040, -u2), k=0.006)
        m = moins(union(m, rev, k=0.004), tube([fin - u2 * 0.018, fin + u2 * 0.05], [0.070, 0.072], n=3), k=0.004)
        P.append(sculpter("manche" + c, m, 0.0034, MOUTARDE, "tissu", os=poids_bras(j, c), budget=800))
    # velours côtelé
    pt = jambes(j, [0.146, 0.138, 0.120, 0.108, 0.103], bas=0.095, taille=[(0.660, 0, 0, 0.225, 0.200, 0.140), (0.600, 0, 0, 0.236, 0.210, 0.154), (0.545, 0, 0, 0.234, 0.194, 0.172), (0.490, 0, 0, 0.172, 0.124, 0.134)], k=0.06, plis=1.8)

    def velours(P):
        s = np.where(P[:, 0] >= 0, 1.0, -1.0)
        cx = s * np.interp(P[:, 2], [0.1, 0.345, 0.56, 0.66], [0.114, 0.112, 0.090, 0.0])
        a = np.arctan2(P[:, 0] - cx, -(P[:, 1]))
        return f.F(0.0040) * (np.abs(np.sin(a * 21)) ** 0.7 - 0.6).astype(f.F)

    pt = f.relief(pt, somme(velours, creux([(0, -0.3, 0.60), (0.004, -0.3, 0.48)], 0.005, 0.005), creux([(0.170, -0.3, 0.60), (0.222, -0.2, 0.52)], 0.004, 0.0045), creux([(-0.170, -0.3, 0.60), (-0.222, -0.2, 0.52)], 0.004, 0.0045)))
    pt = sous(pt, plein, 0.568, 0.022)
    P.append(sculpter("pantalon", pt, 0.0038, TERRE, "laine", os=poids_jambes(j, entre=entrejambe(pt, j)), budget=1500, peindre=lambda v, n, c: melanger(c, "#8A5F40", np.clip(n[:, 1] * -0.35 + 0.05, 0, 0.3)) * (1 - 0.30 * doux(0.0, -0.0016, velours(v.astype(f.F))))[:, None]))
    P += derby(j, 0.360, 0.170, 0.128)
    P += sacoche(j, plein)
    P += parapluie(j)
    P += mains(j)
    for p in P:
        p.cache = "corps" if p.nom in ("debardeur", "plastron", "col", "mancheG", "mancheD", "mainG", "mainD", "pantalon", "bandouliere") else p.cache
    return P, j


def sacoche(j, dos):
    """Sacoche plate en cuir au flanc gauche, bandoulière à boucle depuis l'épaule droite."""
    P = []
    R = rot("z", 62) @ rot("x", 0)                                                        # face vers la gauche et un peu l'avant
    c = np.array([0.300, -0.110, 0.520])
    q = lambda *a: c + R @ np.array(a, float)
    b = boite(c, (0.092, 0.036, 0.108), R, rond=0.022)
    rab = inter(f.gonfler(boite(c, (0.092, 0.036, 0.108), R, rond=0.022), 0.0065), demi_espace(q(0, 0, -0.006), R @ np.array([0, 0, -1.0])), libre(lambda P: ((P - f.vec(c)) @ f.vec(R[:, 1])) - 0.012), k=0.005)
    pat = boite(q(0, -0.045, -0.020), (0.0135, 0.0045, 0.034), R, rond=0.004)
    g = union(b, rab, k=0.0015)
    coutures = lambda P: -f.F(0.0016) * np.exp(-((np.abs((P - f.vec(c)) @ f.vec(R[:, 0])) - 0.083) / 0.0022) ** 2)

    def cuir(v, n, col):
        o = (v - c) @ R
        use = np.exp(-((np.abs(o[:, 0]) - 0.090) / 0.012) ** 2) + np.exp(-((np.abs(o[:, 2]) - 0.106) / 0.012) ** 2)
        return melanger(col, "#9A6238", np.clip(use, 0, 1) * 0.45)

    P.append(sculpter("sacoche", f.relief(g, coutures), 0.0030, CUIR, "cuir", os="pan", budget=560, peindre=cuir))
    P.append(sculpter("patte", pat, 0.0022, "#53301A", "cuir", os="pan", budget=90, dense=0.7))
    bo = union(*[tore(q(0, -0.0505, -0.030), (0.0150, 0.0115), 0.0026, R[:, 1])], *[tore(q(s * 0.096, 0, 0.070), 0.0125, 0.0030, R[:, 1]) for s in (1, -1)])
    P.append(sculpter("boucle", bo, 0.0014, "#C49A4A", "metal", os="pan", budget=260, dense=0.5))
    dev = [(0.205, -0.200, 0.690), (0.120, -0.250, 0.795), (0.030, -0.215, 0.900), (-0.058, -0.160, 1.010), (-0.125, -0.080, 1.110), (-0.150, 0.030, 1.145), (-0.110, 0.120, 1.060), (0.020, 0.175, 0.900), (0.180, 0.140, 0.720)]
    pts = coller(dos, dev, 0.0075)
    pts = np.vstack([[q(-0.096, 0, 0.082)], pts, [q(0.096, 0, 0.082)]])
    h = f.gradient(dos, pts.astype(f.F))
    ban = tube(pts, [(0.013, 0.0042)] + [(0.0165, 0.0048)] * 9 + [(0.013, 0.0042)], haut=h, n=45)

    def w(v):
        t = doux(0.740, 0.610, v[:, 2])
        r = poids_tronc(j)(v)
        return {"bassin": r["bassin"] * (1 - t), "torse": r["torse"] * (1 - t), "pan": t}

    P.append(sculpter("bandouliere", ban, 0.0026, "#5A3319", "cuir", os=w, budget=560, dense=0.8))
    p, n = f.poser(ban, 0.050, 0.868)
    e = unite(np.array([0.13, -0.02, -0.135]))
    Rb = np.stack([e, -n, unite(np.cross(e, -n))], 1)
    P.append(sculpter("boucleb", union(tore(p + n * 0.003, (0.021, 0.018), 0.0030, n, e), cylindre(p - Rb[:, 2] * 0.016 + n * 0.004, p + Rb[:, 2] * 0.016 + n * 0.004, 0.0024)), 0.0014, "#C49A4A", "metal", os="torse", budget=150, dense=0.5))
    return P


# mains jointes dans le dos, paumes vers l'arrière : la droite serre le parapluie, la gauche la soutient. Angles trouvés par pose.atteindre
JOINTES = {"torse": (5, 0, 0), "tete": (-3, 0, 0), "brasD": (-102.1, 67.3, 143.1), "avantD": (-24.2, 39.8, 0), "mainD": (-39.2, 11.0, 1.6), "brasG": (-113.9, -74.1, -155.0), "avantG": (-38.6, -30.3, 0), "mainG": (-8.7, -12.4, 10.8)}


def parapluie(j):
    """Parapluie roulé, pendu derrière les jambes, tenu par la main droite quand les mains sont jointes dans le dos."""
    R, d = ramener(j, JOINTES, "mainD")
    R0 = rot("x", -1.2) @ rot("y", 15.3)                                                  # l'axe du creux des doigts repliés
    o = np.array([-0.0205, 0.2979, 0.60])
    q = lambda x, y, z: o + R0 @ np.array([x, y, z - 0.60])
    toile = tube([q(0, 0, 0.590), q(0, 0, 0.545), q(0, 0.002, 0.40), q(0, 0.002, 0.24), q(0, 0, 0.125)], [0.0120, 0.0290, 0.0360, 0.0260, 0.0085], sillons=(8, 0.0075), torsion=70)
    tige = cylindre(q(0, 0, 0.12), q(0, 0, 0.86), 0.0080, rond=0.002)                     # le manche reste nu là où la main se referme
    gaine = union(toile, tore(q(0, 0.002, 0.430), 0.0345, 0.0042, R0[:, 2]), k=0.003)     # et une bride serre la toile
    g = lambda x: bouger(x, d, R)
    man = tube([q(0, 0, 0.845), q(0, 0, 0.930), q(0.004, 0, 0.972), q(0.024, 0, 0.992), q(0.046, 0, 0.978), q(0.050, 0, 0.950)], [0.0082, 0.0085, 0.0088, 0.0090, 0.0088, 0.0076])
    return [sculpter("parapluie", g(gaine), 0.0026, "#33251F", "tissu", os="mainD", budget=520, dense=0.8), sculpter("manche_", g(union(man, tige, k=0.001)), 0.0022, "#2A1A12", "vernis", os="mainD", budget=300, dense=0.6),
            sculpter("pointe", g(cylindre(q(0, 0, 0.055), q(0, 0, 0.125), 0.0046, 0.0062, rond=0.002)), 0.0018, "#A9ADB0", "metal", os="mainD", budget=60, dense=0.5)]


def mains(j):
    P = []
    for c, s in (("G", 1), ("D", -1)):
        w = j["main" + c]
        u = unite(w - j["avant" + c])
        d, po = ([(46, 74, 52, 3), (46, 74, 52, 1), (48, 74, 52, -2), (48, 74, 52, -5)], ((0.66, 0.40, 0.64), (0.62, -0.62, 0.48))) if c == "D" else ([(12, 40, 26, 5), (16, 40, 26, 1), (19, 40, 26, -3), (22, 40, 26, -8)], ((0.70, 0.62, 0.12), (0.97, 0.10, 0.16)))
        g, info = main(w + u * 0.006, u, (-s, 0, 0), (0, -0.4, 1), T=0.200, doigts=d, pouce=po, gros=1.20, r_bras=0.040)
        co = j["avant" + c]                                                               # manches courtes : l'avant-bras nu et la main sont d'un seul tenant
        g = union(g, tube([co - u * 0.02, co + (w - co) * 0.45, w - u * 0.010, w + u * 0.022], [0.064, 0.057, 0.0425, 0.0385], n=9), k=0.030)
        P.append(sculpter("main" + c, g, 0.0023, "#FFFFFF", "peau", os=poids_avant_bras(j, c), budget=1130, dense=1.1, chair=True, peindre=peindre_main(info)))
    return P


PEAUX = {"tete_gerard": "#E8B7A0", "tete_moussa": "#563220", "tete_haruo": "#DFBA96"}
