"""Archétype 6 : l'enfant émerveillé. Sweat jaune, salopette en jean, baskets rouges, badge de travers, index pointé vers l'œuvre."""
import numpy as np
from scipy.spatial import ConvexHull

import formes as f
import leger
from anatomie import main, peindre_main
from atelier import melanger, sculpter
from coiffure import bouclettes, calotte, lisiere, meche, meche_sur, peigne, touffe
from corps import JOUR, basket, bouton, entrejambe, jambes, manche, poids_bras, poids_jambes, poids_poignet, poids_tronc, squelette, sur, poids_cheville, talon
from formes import boite, coller, creux, demi_espace, doux, ell, inter, libre, loft, miroir, moins, rides, rot, somme, tore, tube, union, unite
from regard import autour, yeux
from tetes import carnation, dents, deux_levres, paupieres_haut, poids_visage, sourcils, tache, traits, visage

GABARIT = dict(
    crane=((0, 0.020, 1.660), (0.186, 0.184, 0.158)),
    face=[(1.372, 0, -0.066, 0.052, 0.044, 0.060), (1.394, 0, -0.060, 0.110, 0.076, 0.100), (1.426, 0, -0.048, 0.166, 0.106, 0.130), (1.470, 0, -0.030, 0.204, 0.132, 0.150),
          (1.530, 0, -0.016, 0.208, 0.140, 0.162), (1.610, 0, -0.006, 0.196, 0.142, 0.168), (1.690, 0, 0.000, 0.180, 0.144, 0.168), (1.765, 0, 0.010, 0.140, 0.124, 0.144)],
    volumes=[((0.118, -0.092, 1.484), (0.066, 0.052, 0.050)), ((0, -0.104, 1.400), (0.046, 0.030, 0.026))],
    oeil=(0.070, -0.104, 1.598, 0.053),
    oreille=((0.212, 0.040, 1.520), 0.056),
    cou=([(0, 0.050, 1.26), (0, 0.045, 1.32), (0, 0.035, 1.42)], [0.064, 0.064, 0.074]),
    arete=[((0, -0.140, 1.592), 0.0110), ((0, -0.156, 1.566), 0.0140)],
    nez=[((0, -0.174, 1.546), (0.0235, 0.0205, 0.0195)), ((0.0170, -0.160, 1.540), (0.0120, 0.0145, 0.0115))],
    narines=[((0.0092, -0.172, 1.5285), (0.0044, 0.0066, 0.0038))],
    joue=(0.126, -0.112, 1.496), rj=(0.044, 0.05, 0.036), large_machoire=0.15,
)


def tete_tom():
    peau, sss, chev = "#F4CCB6", "#E48573", "#D65E2B"
    g = dict(GABARIT)
    # deux grands yeux ronds, le gauche un peu plus gros : il a le nez sur l'œuvre
    g["oeil"] = (0.0665, -0.102, 1.604, 0.058)
    g["regard"] = dict(nez=(-0.72, -0.10), tempe=(0.78, 0.02), haut=[(-0.46, 0.310), (-0.03, 0.470), (0.43, 0.350)], bas=[(-0.42, -0.350), (0.04, -0.440), (0.48, -0.310)],
                       pli=(0.02, 0.07, 0.04), chair=(0.200, 0.140), fond=0.0, taille=0.98, larme=0.8, D=dict(taille=0.930))
    g["arete"] = [((0, -0.138, 1.596), 0.0110), ((0, -0.156, 1.566), 0.0145)]
    g["bouche"] = dict(rire=dict(haut=[(-0.064, 1.484), (-0.038, 1.477), (0, 1.475), (0.044, 1.481), (0.076, 1.496)], bas=[(-0.064, 1.482), (-0.046, 1.446), (-0.006, 1.424), (0.048, 1.440), (0.076, 1.494)], levres=(0.0046, 0.0072), prof=0.036), fard=0.40)
    g["plis"] = []
    g["relief"] = somme(creux([(0.084, -0.150, 1.512), (0.092, -0.145, 1.498), (0.090, -0.145, 1.480)], 0.0070, 0.0040), creux([(-0.074, -0.150, 1.498), (-0.080, -0.150, 1.484), (-0.077, -0.150, 1.470)], 0.0065, 0.0028))
    g["fard_joue"] = 0.0
    nue, rep = visage(g)
    from touriste import taches_de_rousseur
    ro = taches_de_rousseur(9, 34, [(0.096, 1.532, 0.040, 0.018, 0.42), (-0.096, 1.532, 0.040, 0.018, 0.42), (0, 1.560, 0.030, 0.014, 0.16)], r=(0.0022, 0.0036), force=0.55)

    def plus(v, n, c):
        for s in (1, -1):
            c = melanger(c, "#EF8F86", tache(v, (s * 0.128, -0.112, 1.492), (0.040, 0.06, 0.032)) * 0.42)
        return ro(v, n, c)

    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#D77B6B", force=1.1, plus=plus), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += dents(g, haut=0.0185, recul=0.006, langue="#D0605E", large=0.0205, garde=1, trou=(0.0035, 0.0052), milieu=0.0035)      # les deux de devant ont poussé, avec un jour entre elles
    P += yeux(g, iris="#75743E", t_iris=0.395, converge=3.5, blanc="#F0E9DE")
    P += paupieres_haut(g, peau, sss)
    # deux touffes courtes, juste sous les cheveux
    P += sourcils(rep["lisse"], [(0.040, 1.694), (0.066, 1.710), (0.098, 1.700)], [0.0070, 0.0110, 0.0052], "#A4431E", avance=0.0025, D=([(0.038, 1.684), (0.063, 1.695), (0.092, 1.685)], [0.0068, 0.0104, 0.0050]))
    vol = ell((0, 0.026, 1.668), (0.198, 0.196, 0.164))
    M = [calotte(vol, lisiere((0, 0.02, 0), [(0, 1.778), (34, 1.764), (54, 1.722), (66, 1.660), (78, 1.606), (92, 1.580), (108, 1.520), (135, 1.460), (180, 1.445)]))]
    # trois grands épis en flammes sur le dessus, d'autres plus courts autour : chacun est une touffe de mèches inégales
    for i, (pts, w) in enumerate(((((-0.070, -0.090, 1.790), (-0.125, -0.115, 1.850), (-0.160, -0.120, 1.925), (-0.150, -0.110, 1.985)), 0.054), (((0.000, -0.120, 1.800), (0.000, -0.150, 1.868), (0.012, -0.140, 1.950), (0.050, -0.115, 1.998)), 0.060), (((0.075, -0.085, 1.790), (0.135, -0.110, 1.842), (0.200, -0.105, 1.880), (0.262, -0.090, 1.898)), 0.054),
                   (((-0.100, -0.010, 1.790), (-0.160, -0.010, 1.850), (-0.210, 0.000, 1.900), (-0.245, 0.010, 1.930)), 0.046), (((0.0, 0.020, 1.810), (0.0, 0.040, 1.880), (0.010, 0.075, 1.940), (0.030, 0.110, 1.965)), 0.054), (((0.110, 0.0, 1.780), (0.175, 0.0, 1.810), (0.235, 0.005, 1.820), (0.280, 0.012, 1.812)), 0.046),
                   (((-0.075, 0.110, 1.780), (-0.110, 0.170, 1.840), (-0.140, 0.215, 1.868)), 0.046), (((0.075, 0.110, 1.780), (0.105, 0.175, 1.832), (0.130, 0.222, 1.850)), 0.046))):
        q = np.array(pts)
        q = q[0] + (q - q[0]) * 0.90
        M += touffe(np.vstack([q[0] - unite(q[1] - q[0]) * 0.030, q]), w * 0.86, nb=5 if len(pts) == 4 else 4, graine=40 + i, ouvre=0.50, epais=0.66, face=unite((0.1 + q[0, 0] * 2, -1 if q[0, 1] < 0.05 else 1, 0.35)))
    # à la racine, des mèches plus fines couvrent la lisière du front
    for x, dx, z, w in ((-0.132, -0.016, 1.720, 0.0170), (-0.100, -0.010, 1.748, 0.0185), (-0.064, -0.014, 1.738, 0.0190), (-0.028, 0.006, 1.758, 0.0180), (0.010, 0.012, 1.746, 0.0190), (0.046, 0.010, 1.760, 0.0180), (0.082, 0.014, 1.742, 0.0190), (0.114, 0.010, 1.738, 0.0180), (0.140, 0.010, 1.712, 0.0165)):
        M.append(meche_sur(vol, [(x * 0.80, -0.105, 1.822), (x * 0.95, -0.150, 1.788), (x + dx, -0.168, z)], [w * 0.75, w, w * 0.14], h=0.0030, epais=0.50, sillons=(5, 0.0026)))
    # arrière du crâne : deux rangs de grosses mèches couchées
    for n, a0, haute in ((9, 72, True), (9, 84, False)):
        for k, a in enumerate(np.linspace(a0, 360 - a0, n)):
            r = np.radians(a)
            d = np.array([np.sin(r), -np.cos(r)])
            zc = np.interp(min(a, 360 - a), [84, 100, 118, 150, 180], [1.605, 1.590, 1.530, 1.475, 1.462])
            prof = ((0.100, 1.812), (0.180, 1.752), (0.207, 1.676), (0.232, 1.640)) if haute else ((0.190, 1.700), (0.206, (1.730 + zc) / 2), (0.204, zc + 0.036), (0.220, zc - 0.002))
            M.append(meche([(d[0] * u, 0.026 + d[1] * u * 0.99, z + (0.018 * (k % 2) if i > 1 else 0)) for i, (u, z) in enumerate(prof)], [0.030, 0.050 - 0.010 * (k % 3), 0.042 - 0.008 * ((k + 1) % 3), 0.006], epais=0.52, haut=(d[0], d[1], 0.5), sillons=(8, 0.0036)))
    for s in (1, -1):
        M.append(meche([(s * 0.186, -0.060, 1.690), (s * 0.200, -0.052, 1.620), (s * 0.198, -0.044, 1.560)], [0.026, 0.022, 0.004], haut=(s, -0.5, 0)))
    P.append(sculpter("cheveux", union(*M, k=0.008), 0.0028, chev, "cheveux", budget=2700, tete=True, peindre=lambda v, n, c: melanger(c, "#F08A4A", doux(0.2, 0.9, n[:, 2]) * 0.40)))
    return P, g


def tete_maya():
    peau, sss, chev = "#6E4029", "#913D27", "#1C1617"
    g = dict(GABARIT)
    g["nez"] = [((0, -0.174, 1.548), (0.0250, 0.0200, 0.0190)), ((0.0210, -0.160, 1.541), (0.0145, 0.0165, 0.0130))]
    g["narines"] = [((0.0116, -0.171, 1.5295), (0.0052, 0.0072, 0.0040))]
    # un rire franc : le dessus en arche, le bas poussé par les joues, et beaucoup d'iris
    g["oeil"] = (0.0955, -0.092, 1.598, 0.058)
    g["regard"] = dict(nez=(-0.76, -0.20), tempe=(0.80, -0.14), haut=[(-0.46, 0.30), (-0.02, 0.50), (0.46, 0.34)], bas=[(-0.42, -0.31), (0.04, -0.335), (0.48, -0.29)],
                       pli=(0.02, 0.13, 0.07), chair=(0.200, 0.155), fond=0.0, raccord=0.55)
    g["bouche"] = dict(rire=dict(haut=[(-0.082, 1.500), (-0.046, 1.481), (-0.004, 1.477), (0.044, 1.478), (0.076, 1.490)], bas=[(-0.082, 1.498), (-0.058, 1.446), (-0.006, 1.424), (0.050, 1.440), (0.076, 1.488)], levres=(0.0062, 0.0084), prof=0.036))
    # les joues montent sous les yeux ; une fossette franche à droite, l'autre à peine
    g["relief"] = somme(*(autour(g, s, "bas", 0.22, -0.46, 0.60, 0.0100, -0.0025) for s in (1, -1)), *(autour(g, s, "bas", 0.47, -0.40, 0.54, 0.0070, 0.0010, 0.03) for s in (1, -1)),
                        creux([(0.098, -0.140, 1.494), (0.099, -0.139, 1.490)], 0.0080, 0.0010, fin=None), creux([(-0.103, -0.137, 1.504), (-0.104, -0.136, 1.499)], 0.0080, 0.0030, fin=None))
    g["fard_joue"] = 0.10
    nue, rep = visage(g)
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, force=0.95, plus=lambda v, n, c: deux_levres(c, v, g["_rire"][0], "#522B1E", "#864638", (0.0105, 0.0140), 0.95, g["_rire"][1])), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += dents(g, haut=0.0150, recul=0.006, langue="#B54E48", large=0.0165)
    P += yeux(g, iris="#7C4729", t_iris=0.56, lueur=0.35, blanc="#EFE4D5")
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.050, 1.690), (0.070, 1.706), (0.100, 1.711), (0.132, 1.694)], [0.0040, 0.0080, 0.0085, 0.0035], chev, avance=0.0015, D=[(0.046, 1.696), (0.066, 1.713), (0.096, 1.717), (0.128, 1.699)])
    zl = lisiere((0, 0.02, 0), [(0, 1.768), (32, 1.756), (52, 1.716), (64, 1.656), (76, 1.606), (92, 1.580), (108, 1.522), (135, 1.462), (180, 1.446)])
    raie = creux([(0, -0.17, 1.76), (0, -0.05, 1.83), (0, 0.08, 1.82), (0, 0.19, 1.72), (0, 0.21, 1.58)], 0.0045, 0.0075, fin=None)
    P.append(sculpter("cheveux", f.relief(calotte(ell((0, 0.024, 1.664), (0.198, 0.196, 0.164)), zl, k=0.010), somme(bouclettes(0.0125, 0.0034), raie)), 0.0024, chev, "laine", budget=1500, tete=True))
    Q, Tj, Tr = [], [], []
    for s in (1, -1):
        c = np.array([s * 0.268, 0.032, 1.822 + 0.006 * s])
        Q.append(f.relief(union(ell(c, (0.106, 0.102, 0.100)), ell(c + [s * 0.030, 0.006, 0.030], (0.076, 0.080, 0.074)), k=0.03), bouclettes(0.0135, 0.0050), 0.02))
        n = unite((s * 0.82, 0.02, 0.50))
        (Tj if s < 0 else Tr).append(tore((s * 0.176, 0.026, 1.768), 0.0350, 0.0090, n))
    P.append(sculpter("couettes", union(*Q), 0.0028, chev, "laine", os="meche", budget=2200, tete=True, dense=0.9))
    P.append(sculpter("elastiqued", union(*Tj), 0.0024, "#F2C22E", "plastique", budget=180, tete=True, dense=0.6))
    P.append(sculpter("elastiqueg", union(*Tr), 0.0024, "#D93A34", "plastique", budget=180, tete=True, dense=0.6))
    g["meche"] = (0, 0.026, 1.780)
    return P, g


def tete_ren():
    peau, sss, chev = "#EBCBA9", "#CE8265", "#1C1E24"
    g = dict(GABARIT)
    # une idée en tête : le côté droit calcule, le gauche s'en réjouit déjà
    g["oeil"] = (0.0705, -0.100, 1.584, 0.055)
    g["regard"] = dict(nez=(-0.76, -0.12), tempe=(0.82, 0.08), haut=[(-0.46, 0.275), (0.0, 0.420), (0.46, 0.350)], bas=[(-0.42, -0.350), (0.10, -0.450), (0.54, -0.310)],
                       pli=(0.0, 0.0, 0.0), chair=(0.200, 0.140), fond=0.0,
                       D=dict(haut=[(-0.46, 0.22), (0.0, 0.33), (0.46, 0.28)], bas=[(-0.42, -0.25), (0.08, -0.27), (0.52, -0.20)]))
    g["arete"] = [((0, -0.138, 1.584), 0.0095), ((0, -0.152, 1.562), 0.0120)]
    g["nez"] = [((0, -0.168, 1.546), (0.0205, 0.0180, 0.0170)), ((0.0155, -0.156, 1.540), (0.0110, 0.0135, 0.0105))]
    g["narines"] = [((0.0082, -0.165, 1.5305), (0.0040, 0.0062, 0.0036))]
    g["bouche"] = dict(rire=dict(haut=[(-0.050, 1.478), (-0.024, 1.474), (0.006, 1.474), (0.040, 1.482), (0.072, 1.502)], bas=[(-0.050, 1.476), (-0.030, 1.452), (0.006, 1.436), (0.044, 1.452), (0.072, 1.500)], levres=(0.0050, 0.0066), prof=0.034), fard=0.45)
    g["relief"] = somme(autour(g, -1, "bas", 0.20, -0.48, 0.62, 0.0090, -0.0050), autour(g, -1, "bas", 0.44, -0.44, 0.58, 0.0050, 0.0034, 0.05),
                        creux([(0.086, -0.150, 1.524), (0.095, -0.146, 1.504), (0.092, -0.146, 1.482)], 0.0095, 0.0022, fin=(0.45, 0.45)))
    g["fard_joue"] = 0.10
    nue, rep = visage(g)
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#C9776A", force=1.1), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += dents(g, haut=0.0120, recul=0.006, langue="#CC5F5C", large=0.0155)
    P += yeux(g, iris="#5F3E28", t_iris=0.43, blanc="#EFE8DC")
    P += paupieres_haut(g, peau, sss)
    # le droit posé bas et droit comme une règle, le gauche qui saute en accent
    P += sourcils(rep["lisse"], [(0.042, 1.652), (0.066, 1.675), (0.090, 1.680), (0.118, 1.660)], [0.0060, 0.0095, 0.0090, 0.0040], chev, avance=0.002,
                  D=([(0.032, 1.630), (0.062, 1.634), (0.092, 1.637), (0.118, 1.632)], [0.0085, 0.0100, 0.0085, 0.0045]))
    # coupe au bol, nuque plus courte, virgule rebelle au sommet
    bol = union(ell((0, 0.020, 1.682), (0.210, 0.209, 0.166)), ell((0, 0.018, 1.670), (0.213, 0.212, 0.108)), k=0.05)
    bas = lisiere((0, 0.02, 0), [(0, 1.700), (35, 1.698), (55, 1.680), (75, 1.640), (95, 1.612), (125, 1.584), (180, 1.566)])
    b = inter(bol, libre(lambda P: (bas(P) - P[:, 2]) * 0.9), k=0.016)
    b = moins(b, ell((0, 0.020, 1.600), (0.199, 0.196, 0.110)), k=0.010)
    b = f.relief(b, peigne(47, 0.0026, (0, 0.03), 1.85, 1.77))
    # les mèches descendent du sommet, de largeurs inégales ; leurs pointes entament la ligne trop nette du bol
    V = []
    for i, a in enumerate(np.linspace(-172, 172, 27)):
        r, w = np.radians(a + 5 * np.sin(i * 2.3)), 0.0185 + 0.0050 * np.sin(i * 1.9)
        d, t = np.array([np.sin(r), -np.cos(r)]), 0.03 * np.sin(i * 3.1)
        e = np.array([np.sin(r + t), -np.cos(r + t)])
        bout = float(bas(np.array([[d[0], 0.02 + d[1], 0]]))[0]) - 0.001 + 0.006 * np.sin(i * 2.7)
        V.append(meche_sur(bol, [(d[0] * 0.090, 0.02 + d[1] * 0.090, 1.832), (d[0] * 0.170, 0.02 + d[1] * 0.170, 1.780), (d[0] * 0.208, 0.02 + d[1] * 0.208, (1.770 + bout) / 2 + 0.006), (e[0] * 0.210, 0.02 + e[1] * 0.210, bout)], [w * 0.40, w, w * 1.04, w * 0.42], h=-0.0015, epais=0.30, sillons=(5, 0.0018)))
    nuq = calotte(ell((0, 0.024, 1.655), (0.196, 0.196, 0.164)), lisiere((0, 0.02, 0), [(0, 1.80), (50, 1.760), (64, 1.640), (74, 1.585), (84, 1.590), (94, 1.590), (108, 1.500), (135, 1.448), (180, 1.436)]))
    V += touffe([(0.014, 0.040, 1.816), (0.030, 0.036, 1.856), (0.064, 0.028, 1.890), (0.112, 0.022, 1.888)], 0.0330, nb=3, graine=70, ouvre=0.70, epais=0.66)      # l'épi rebelle, souple, né dans la masse
    P.append(sculpter("cheveux", union(b, nuq, *V, k=0.007), 0.0025, chev, "cheveux", budget=2300, tete=True, peindre=lambda v, n, c: melanger(c, "#3C4452", doux(0.3, 0.9, n[:, 2]) * 0.45)))
    return P, g


# --- corps ------------------------------------------------------------------

ECHELLE = 1.24
SANS_FOULE = ("boutonb", "cordons", "zip")
CANARI, JEAN, ROUGE = "#F2C52E", "#4673A8", "#DF3F38"
POINTE = {"brasD": (-25.3, 23.6, -37.2), "avantD": (-27.7, 5.9, 0), "mainD": (29.8, 0, -4.5), "brasG": (34.7, -57.3, 33.9), "avantG": (-60.4, 60.7, 0), "mainG": (55.2, 14.7, -1.8)}


def corps():
    j = squelette(bassin=0.300, taille=0.365, cou=(0, 0.0, 0.562), epaule=(0.116, 0.012, 0.482), hanche=(0.070, 0.0, 0.272), genou=(0.082, -0.008, 0.178), cheville=(0.088, 0.012, 0.110), bras=0.138, avant=0.128, ecart=34, flexion=34, devant=8)
    j["pan"] = np.array([0, 0.110, 0.470])
    P = []
    S = [(0.572, 0, 0.004, 0.074, 0.066, 0.070), (0.540, 0, 0.006, 0.118, 0.092, 0.096), (0.485, 0, 0.004, 0.150, 0.120, 0.112), (0.410, 0, -0.004, 0.168, 0.146, 0.124), (0.340, 0, -0.006, 0.178, 0.158, 0.132), (0.280, 0, -0.004, 0.174, 0.150, 0.132), (0.245, 0, 0.0, 0.150, 0.126, 0.116)]
    plein = loft(S, expo=2.25, rond=0.012)
    P.append(sculpter("sweat", f.relief(inter(plein, demi_espace((0, 0, 0.33), (0, 0, -1)), k=0.01), somme(rides((0.11, -0.08, 0.47), (0.9, 0, 0.5), 0.05, 0.0040, 0.026), rides((-0.11, -0.08, 0.47), (-0.9, 0, 0.5), 0.05, 0.0040, 0.026))), 0.0036, CANARI, "tissu", os=poids_tronc(j, -0.04, 0.06), budget=800))
    # capuche rabattue en bourrelet autour du cou
    cap = tube([(0.010, -0.122, 0.520), (0.085, -0.096, 0.556), (0.138, -0.010, 0.584), (0.112, 0.100, 0.594), (0.0, 0.142, 0.592), (-0.112, 0.100, 0.594), (-0.138, -0.010, 0.584), (-0.085, -0.096, 0.556), (-0.010, -0.122, 0.520)],
               [(0.020, 0.012), (0.030, 0.019), (0.036, 0.026), (0.046, 0.034), (0.052, 0.040), (0.046, 0.034), (0.036, 0.026), (0.030, 0.019), (0.020, 0.012)], haut=[(0.1, -0.7, 0.7), (0.5, -0.5, 0.8), (0.7, 0, 0.8), (0.4, 0.5, 0.8), (0, 0.7, 0.8), (-0.4, 0.5, 0.8), (-0.7, 0, 0.8), (-0.5, -0.5, 0.8), (-0.1, -0.7, 0.7)], n=45)
    cap = union(cap, ell((0, 0.142, 0.548), (0.088, 0.044, 0.060)), k=0.03)
    cap = f.relief(cap, creux([(0.02, -0.14, 0.535), (0.10, -0.11, 0.575), (0.165, -0.01, 0.603), (0.13, 0.12, 0.624), (0, 0.17, 0.628), (-0.13, 0.12, 0.624), (-0.165, -0.01, 0.603), (-0.10, -0.11, 0.575), (-0.02, -0.14, 0.535)], 0.006, 0.0065, fin=None))
    P.append(sculpter("capuche", cap, 0.0034, CANARI, "tissu", os="torse", budget=760))
    cd = [tube([(s * 0.022, -0.128, 0.522), (s * 0.027, -0.142, 0.490), (s * 0.026, -0.150, 0.446 + 0.010 * s)], [0.0032, 0.0032, 0.0046]) for s in (1, -1)]
    P.append(sculpter("cordons", union(*cd), 0.0016, "#D9A41E", "tissu", os="torse", budget=90, dense=0.4))
    for c in "GD":
        w = j["main" + c]
        u2 = unite(w - j["avant" + c])
        m = manche(j, c, [0.062, 0.066, 0.063, 0.060, 0.046], plis=1.1)
        pg = inter(tube([w - u2 * 0.030, w + u2 * 0.003], [0.0425, 0.0420], n=3), demi_espace(w + u2 * 0.001, u2), demi_espace(w - u2 * 0.027, -u2), k=0.005)
        P.append(sculpter("manche" + c, moins(union(inter(m, demi_espace(w - u2 * 0.022, u2), k=0.016), pg, k=0.004), tube([w - u2 * 0.006, w + u2 * 0.04], [0.032, 0.034], n=3), k=0.003), 0.0030, CANARI, "tissu", os=poids_bras(j, c), budget=780))
    # salopette : bavette, poche ventrale, bretelles
    sal = jambes(j, [0.096, 0.090, 0.083, 0.078, 0.076], bas=0.106, taille=[(0.392, 0, -0.005, 0.180, 0.158, 0.133), (0.340, 0, -0.006, 0.187, 0.167, 0.141), (0.280, 0, -0.004, 0.184, 0.160, 0.142), (0.235, 0, 0.0, 0.140, 0.110, 0.110)], k=0.04, plis=0.7)
    ch = f.gonfler(plein, 0.0085)
    bav = inter(ch, libre(lambda P: np.abs(P[:, 0]) - (0.100 - 0.25 * np.maximum(P[:, 2] - 0.40, 0))), libre(lambda P: P[:, 1] - 0.02), libre(lambda P: P[:, 2] - 0.476), libre(lambda P: 0.30 - P[:, 2]), k=0.005)
    dosb = inter(ch, libre(lambda P: np.abs(P[:, 0]) - 0.080), libre(lambda P: 0.02 - P[:, 1]), libre(lambda P: P[:, 2] - 0.440), libre(lambda P: 0.30 - P[:, 2]), k=0.005)
    rev = miroir(inter(tube([(0.0870, 0.010, 0.05), (0.0865, 0.008, 0.18)], [0.0835, 0.0850], n=3), demi_espace((0, 0, 0.140), (0, 0, 1)), demi_espace((0, 0, 0.100), (0, 0, -1)), demi_espace((JOUR, 0, 0), (-1, 0, 0)), k=0.007))
    poche = f.inter(f.gonfler(ch, 0.0060), libre(lambda P: np.maximum(np.abs(P[:, 0]) - 0.056 + 0.12 * np.maximum(0.375 - P[:, 2], 0), np.abs(P[:, 2] - 0.392) - 0.040)), libre(lambda P: P[:, 1]), k=0.004)
    sal = union(sal, bav, dosb, rev, poche, k=0.003)
    sal = f.relief(sal, somme(creux([(0, -0.2, 0.335), (0, -0.2, 0.25)], 0.003, 0.0035), creux([(0.112, -0.2, 0.350), (0.170, -0.12, 0.285)], 0.003, 0.0045), creux([(-0.112, -0.2, 0.350), (-0.170, -0.12, 0.285)], 0.003, 0.0045), creux([(0.188, 0.0, 0.37), (0.176, 0.0, 0.13)], 0.003, 0.0030), creux([(-0.188, 0.0, 0.37), (-0.176, 0.0, 0.13)], 0.003, 0.0030)))

    def surpiqure(v, n, c):
        x, y, z = v.T
        cadre = np.minimum(np.abs(np.abs(x) - 0.050 + 0.12 * np.maximum(0.375 - z, 0)), np.minimum(np.abs(z - 0.424), np.abs(z - 0.358))) < 0.0013
        dans = (np.abs(x) < 0.0515) & (z > 0.3565) & (z < 0.4255) & (y < 0)
        c = melanger(c, "#D9A861", (cadre & dans & (np.sin((x + z) * 1300) > -0.3)) * 0.85)
        c = melanger(c, "#D9A861", ((np.abs(z - 0.469) < 0.0012) & (y < 0) & (np.abs(x) < 0.092) & (np.sin(x * 1300) > -0.3)) * 0.85)
        c = melanger(c, "#7FA3CC", ((z < 0.1405) & (z > 0.096)) * 0.75)
        return melanger(c, "#7FA3CC", np.clip(tache(v, (0.082, -0.09, 0.185), (0.036, 0.05, 0.030)) + tache(v, (-0.082, -0.09, 0.185), (0.036, 0.05, 0.030)), 0, 1) * 0.40)

    entre = entrejambe(sal, j)
    P.append(sculpter("salopette", sal, 0.0034, JEAN, "tissu", os=lambda v: _salopette(j, entre, v), budget=2300, peindre=surpiqure))
    br = []
    for s in (1, -1):
        pts = coller(plein, [(s * 0.078, -0.135, 0.455), (s * 0.090, -0.100, 0.505), (s * 0.094, -0.020, 0.545), (s * 0.084, 0.070, 0.520), (s * 0.064, 0.115, 0.440), (s * 0.058, 0.130, 0.400)], 0.0095)
        br.append(tube(pts, [(0.0165, 0.0042)] * 6, haut=f.gradient(plein, pts.astype(f.F)), n=25))
    P.append(sculpter("bretelles", union(*br), 0.0026, JEAN, "tissu", os="torse", budget=360, dense=0.8))
    for s in (1, -1):
        p, n = sur(bav, s * 0.076, 0.456)
        P.append(sculpter("boutonb" + "GD"[s < 0], bouton(p + n * 0.0050, n, 0.0135, 0.0040, 0), 0.0013, "#C98B3C", "metal", os="torse", dense=0.6, bas=leger.pastille(p + n * 0.0050, n, 0.0135, 0.0040, 12)))
    chev = [(0.0870, 0.012, 0.165), (0.088, 0.012, 0.115), (0.088, 0.012, 0.065)], [0.050, 0.044, 0.041]
    P.append(sculpter("chevilles", miroir(tube(*chev)), 0.0034, "#EFE6DA", "laine", os=poids_cheville(j), dense=0.6, bas=leger.miroir(leger.tuyau(*chev, 5, 12, calotte=0))))
    P += scratchs(j)
    P += badge(plein)
    P += cartable(j, plein)
    P += mains(j)
    for p in P:
        p.cache = "corps" if p.nom in ("sweat", "capuche", "mancheG", "mancheD", "salopette", "bretelles") else p.cache
    return P, j


def _salopette(j, entre, v):
    a, b = poids_jambes(j, 0.07, entre)(v), poids_tronc(j, -0.04, 0.06)(v)
    r = {k: x for k, x in a.items() if k != "bassin"}
    r["bassin"], r["torse"] = a["bassin"] * b["bassin"], a["bassin"] * b["torse"]
    return r


def scratchs(j):
    """Baskets rouges vernies à deux bandes auto-agrippantes."""
    L, l, h, ouvre = 0.232, 0.128, 0.122, 15
    tal, R = talon(j, L, ouvre)
    q = lambda a, b, c: tal + R @ np.array([a * l / 2, -b * L, c * h])

    def deco(o, n, c):
        x, y, z = o.T
        c = melanger(c, "#B92A28", (y < 0.12) * (z > 0.35) * 0.55)
        return melanger(c, "#F4EBDC", (((np.abs(x) > 0.6) & ((y - 0.30) ** 2 / 0.006 + (z - 0.50) ** 2 / 0.020 < 1))) * 1.0)

    P = basket(j, L, l, h, sem=0.032, ouvre=ouvre, couleurs=(ROUGE, "#F1E7D6", "#D8B79A"), lacets=None, budget=1300, finition="vernis", peindre=deco, col=0.57, gros=1.25)
    # chaque bande est tendue sur le cou-de-pied : elle suit l'enveloppe de la chaussure, tranche par tranche
    v = (P[0].v[P[0].v[:, 0] > 0] - tal) @ R
    B, bas = [], []
    for y in (0.745, 0.640):
        t = v[(np.abs(v[:, 1] + y * L) < 0.005) & (v[:, 2] > 0.030)]
        eq = ConvexHull(t[:, [0, 2]] - [0, 0.030]).equations
        pts, nor = [], []
        for g in np.linspace(-84, 84, 11):
            n = np.array([np.sin(np.radians(g)), np.cos(np.radians(g))])
            face = eq[:, :2] @ n
            ray = (-eq[face > 1e-6, 2] / face[face > 1e-6]).min()
            pts.append(tal + R @ np.array([n[0] * (ray + 0.0015), -y * L, 0.030 + n[1] * (ray + 0.0015)]))
            nor.append(R @ np.array([n[0], 0.0, n[1]]))
        B.append(tube(np.array(pts), [(0.0120, 0.0056)] * len(pts), haut=nor, n=25))
        bas.append(leger.tuyau(np.array(pts), [(0.0120, 0.0056)] * len(pts), 13, 8, haut=nor, calotte=0))
    from corps import des_pieds

    def patte(v, n, c):
        """Bout de bande écru, à l'extérieur du pied, et le bourrelet clair du bord qui accroche la lumière."""
        o = (np.column_stack([np.abs(v[:, 0]), v[:, 1:]]) - tal) @ R
        return melanger(c, "#F1E7D6", doux(0.40, 0.43, o[:, 0] / l) * 1.0)

    P.append(sculpter("bandes", miroir(union(*B)), 0.0022, "#8E1C22", "tissu", os=des_pieds, bas=leger.miroir(leger.joindre(*bas)), dense=0.9, bornes=((-0.26, -0.26, 0.02), (0.26, 0.1, 0.18)), peindre=patte))
    return P


def badge(ventre):
    """Badge « visiteur » rouge et jaune, épinglé de travers."""
    p, n = sur(f.gonfler(ventre, 0.0085), 0.082, 0.458)
    n = unite(n + np.array([0, 0, 0.06]))
    c = p + n * 0.0150                                                                    # par-dessus la bretelle, sans la couper
    u = unite(np.cross((0, 0, 1), n))
    R = np.stack([u, -n, np.cross(u, -n)], 1) @ rot("y", 14)

    def dessin(v, nn, col):
        o = (v - c) @ R
        x, z = o[:, 0], o[:, 2]
        r = np.hypot(x, z * 0.90)
        av = nn @ n > 0.5
        col = melanger(col, "#B4302A", (av & (r < 0.0395)) * 1.0)
        col = melanger(col, "#D3A22A", (av & (r < 0.0290)) * 1.0)
        a = np.arctan2(x, z)
        k = np.pi / 5
        t = np.abs((a + k) % (2 * k) - k)
        etoile = r * np.cos(t - 0) / np.cos(k * 0) < 0.0225 * (1 - 0.545 * np.sin(t) / np.sin(k)) + 0
        col = melanger(col, "#E6DAC0", (av & etoile) * 1.0)
        return melanger(col, "#E6DAC0", (av & (np.abs(r - 0.0342) < 0.0016) & (np.sin(np.arctan2(x, z) * 26) > -0.2)) * 0.95)

    d = f.libre(lambda P: (lambda o: np.maximum(np.sqrt(o[:, 0] ** 2 + (o[:, 2] * 0.90) ** 2) - 0.0450, np.abs(o[:, 1]) - 0.0045))((P - f.vec(c)) @ np.asarray(R, f.F)), c, 0.055)
    return [sculpter("badge", d, 0.0022, "#D3A22A", "papier", os="torse", budget=190, dense=1.5, peindre=dessin)]


def cartable(j, dos):
    """Petit sac à dos rond, bleu nuit et jaune."""
    P = []
    c = np.array([0, 0.196, 0.385])
    b = union(boite(c, (0.100, 0.056, 0.105), rond=0.048), boite(c + [0, 0.046, -0.034], (0.074, 0.030, 0.052), rond=0.026), k=0.008)

    def deux(v, n, col):
        o = v - c
        pp = (o[:, 1] > 0.0555) & (np.abs(o[:, 0]) < 0.078) & (o[:, 2] < 0.022)
        col = melanger(col, "#F2B92E", (pp & (o[:, 2] > -0.012)) * 1.0)
        bord = np.abs(np.abs(o[:, 1] - 0.012) - 0.004) < 0.0022
        col = melanger(col, "#F2B92E", (bord & (np.abs(n[:, 1]) < 0.75)) * 0.9)
        return melanger(col, "#F2B92E", (np.abs(np.abs(o[:, 0]) - 0.068) < 0.0024) * pp * 1.0)

    P.append(sculpter("cartable", b, 0.0036, "#2B3F66", "tissu", os="pan", budget=560, dense=0.9, peindre=deux))
    P.append(sculpter("zip", tube([c + [0.030, 0.034, 0.104], c + [0.034, 0.060, 0.086], c + [0.034, 0.066, 0.060]], [0.0030, 0.0030, 0.0046]), 0.0016, "#D9A41E", "plastique", os="pan", budget=60, dense=0.4))
    P.append(sculpter("poignee", tube([c + [0.026, -0.010, 0.100], c + [0.018, -0.012, 0.124], c + [-0.018, -0.012, 0.124], c + [-0.026, -0.010, 0.100]], [(0.0075, 0.0032)] * 4, haut=(0, 1, 0.2)), 0.0020, "#6A4A33", "tissu", os="pan", budget=90, dense=0.5))
    S = []
    for s in (1, -1):
        pts = coller(dos, [(s * 0.118, 0.060, 0.520), (s * 0.126, -0.020, 0.530), (s * 0.128, -0.085, 0.480), (s * 0.146, -0.085, 0.410), (s * 0.172, -0.020, 0.360), (s * 0.160, 0.070, 0.335)], 0.0110)
        pts = np.vstack([[s * 0.075, 0.150, 0.478], pts, [s * 0.085, 0.160, 0.318]])
        S.append(tube(pts, [(0.0155, 0.0050)] * 4 + [(0.0125, 0.0040)] + [(0.0085, 0.0032)] * 3, haut=f.gradient(dos, pts.astype(f.F)), n=33))
    P.append(sculpter("sangles", union(*S), 0.0026, "#5E4636", "tissu", os=lambda v: (lambda t: {"torse": 1 - t, "pan": t})(doux(0.105, 0.150, v[:, 1])), budget=420, dense=0.7))
    return P


def mains(j):
    P = []
    for c, s in (("G", 1), ("D", -1)):
        w = j["main" + c]
        u = unite(w - j["avant" + c])
        d, po = ([(-4, 4, 4, 2), (62, 78, 50, 3), (66, 80, 50, -2), (68, 80, 50, -7)], ((0.52, 0.44, 0.66), (0.80, -0.42, 0.44))) if c == "D" else ([(16, 26, 18, 6), (18, 28, 20, 1), (22, 32, 20, -4), (26, 36, 22, -9)], ((0.50, 0.74, 0.30), (0.88, 0.22, 0.26)))
        g, info = main(w + u * 0.003, u, (-s, 0, 0), (0, -0.4, 1), T=0.160, doigts=d, pouce=po, gros=1.15, r_bras=0.031)
        P.append(sculpter("main" + c, g, 0.0020, "#FFFFFF", "peau", os=poids_poignet(j, c), budget=860, dense=1.1, chair=True, peindre=peindre_main(info)))
    return P


PEAUX = {"tete_tom": "#F4CCB6", "tete_maya": "#6E4029", "tete_ren": "#EBCBA9"}
