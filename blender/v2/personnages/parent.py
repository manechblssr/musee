"""Archétype 5 : le parent épuisé. Veste olive à poches, pull prune, sac à langer en travers du dos, café tenu comme une bouée."""
import numpy as np

import formes as f
import leger
from anatomie import main, peindre_main
from atelier import melanger, sculpter
from coiffure import bouclettes, branches, calotte, degrade, lisiere, meche, meche_sur, touffe, verres
from corps import basket, bouton, cotes_tour, entrejambe, jambes, manche, poids_bras, poids_jambes, poids_poignet, poids_tronc, squelette, sur, poids_cheville
from formes import boite, bouger, coller, coque, creux, cylindre, demi_espace, doux, ell, entoile, inter, libre, loft, miroir, moins, rides, rot, somme, tore, tube, union, unite
from pose import B2S, euler, matrices, prise, ramener
from regard import autour, yeux
from tetes import carnation, deux_levres, paupieres_haut, poids_visage, sourcils, tache, traits, visage

GABARIT = dict(
    crane=((0, 0.025, 1.664), (0.146, 0.168, 0.150)),
    face=[(1.306, 0, -0.086, 0.050, 0.040, 0.060), (1.330, 0, -0.080, 0.092, 0.066, 0.090), (1.375, 0, -0.064, 0.124, 0.090, 0.120), (1.440, 0, -0.044, 0.134, 0.106, 0.140),
          (1.510, 0, -0.026, 0.138, 0.114, 0.150), (1.590, 0, -0.012, 0.140, 0.122, 0.160), (1.680, 0, 0.000, 0.139, 0.132, 0.160), (1.760, 0, 0.010, 0.112, 0.112, 0.140)],
    volumes=[((0.082, -0.086, 1.500), (0.042, 0.038, 0.040)), ((0, -0.112, 1.345), (0.044, 0.026, 0.030)), ((0.058, -0.100, 1.655), (0.050, 0.026, 0.020))],
    oeil=(0.061, -0.086, 1.592, 0.050),
    oreille=((0.152, 0.045, 1.515), 0.066),
    cou=([(0, 0.080, 1.12), (0, 0.064, 1.27), (0, 0.042, 1.42)], [0.066, 0.062, 0.072]),
    joue=(0.088, -0.106, 1.486), rj=(0.036, 0.05, 0.032),
)


def chaume(couleur, force, haut, sauf=None, oreille=None):
    """Barbe de trois jours : ombre peinte, semée de points courts. Le semis ne dépend que de l'endroit : le même à toutes les finesses de maillage."""
    def fn(v, n, c):
        x, y, z = v.T
        phi = np.abs(np.degrees(np.arctan2(x, -(y - 0.02))))
        z1 = np.interp(phi, [0, 12, 24, 36, 55, 78, 92, 104, 118], haut)
        m = doux(0.010, -0.012, z - z1) * doux(130, 106, phi) * doux(0.17, 0.08, y)
        if sauf is not None:
            m = m * doux(0.001, 0.006, sauf(v.astype(f.F)))
        if oreille is not None:
            (_, oy, oz), r = oreille
            m = m * doux(0.80, 1.00, np.hypot((y - oy) / (0.72 * r), (z - oz) / r))
        q = np.modf(np.abs(np.sin(np.floor(v / 0.0011) @ np.array([127.1, 311.7, 74.7])) * 43758.5453))[0] * 2 - 1
        return melanger(c, couleur, m * force * (0.82 + 0.26 * q))
    return fn


def tete_julien():
    peau, sss, chev = "#EAC0A8", "#DC7E6C", "#5B4030"
    g = dict(GABARIT)
    # la paupière droite a lâché, la gauche tient encore ; les coins tombent
    g["oeil"] = (0.063, -0.086, 1.590, 0.050)
    g["regard"] = dict(nez=(-0.78, 0.03), tempe=(0.84, -0.25), haut=[(-0.44, 0.17), (0.0, 0.17), (0.46, 0.02)], bas=[(-0.42, -0.32), (0.14, -0.47), (0.56, -0.43)],
                       pli=(0.05, 0.17, 0.02), chair=(0.205, 0.155), fond=0.26, raccord=0.55,
                       D=dict(nez=(-0.78, -0.02), tempe=(0.84, -0.30), haut=[(-0.44, -0.04), (0.02, -0.10), (0.46, -0.20)], bas=[(-0.42, -0.34), (0.14, -0.48), (0.56, -0.45)], pli=(0.08, 0.40, 0.05)))
    g["arete"] = [((0, -0.116, 1.622), 0.0115), ((0, -0.140, 1.580), 0.0140), ((0, -0.162, 1.546), 0.0185)]
    g["nez"] = [((0, -0.186, 1.516), (0.0300, 0.0280, 0.0275)), ((0.0220, -0.158, 1.512), (0.0155, 0.0200, 0.0150)), ((0, -0.152, 1.524), (0.0190, 0.0300, 0.0230))]
    g["narines"] = [((0.0110, -0.172, 1.4925), (0.0056, 0.0085, 0.0050))]
    g["bouche"] = dict(pts=[(-0.046, 1.417), (-0.028, 1.427), (-0.006, 1.428), (0.014, 1.423), (0.034, 1.425), (0.052, 1.420)], haut=0.0052, bas=0.0108, fard=0.45)
    g["plis"] = [([(0.036, 1.500), (0.056, 1.466), (0.064, 1.424)], 0.0065, 0.0036)]
    g["rides"] = [([(-0.052, 1.722), (-0.016, 1.728), (0.020, 1.722)], 0.0045, 0.0018), ([(-0.030, 1.742), (0.012, 1.745), (0.050, 1.737)], 0.0045, 0.0014)]
    # deux poches sous l'œil droit, une seule à gauche
    g["relief"] = somme(autour(g, -1, "bas", 0.20, -0.42, 0.62, 0.0085, -0.0060), autour(g, -1, "bas", 0.39, -0.40, 0.68, 0.0040, 0.0058, 0.05), autour(g, -1, "bas", 0.58, -0.34, 0.60, 0.0090, -0.0058, 0.08), autour(g, -1, "bas", 0.80, -0.36, 0.60, 0.0045, 0.0050, 0.10),
                        autour(g, 1, "bas", 0.20, -0.40, 0.46, 0.0080, -0.0034), autour(g, 1, "bas", 0.40, -0.38, 0.44, 0.0048, 0.0036, 0.06))
    g["cerne"], g["fard_joue"] = ("#A96A62", 0.46, 0.72), 0.05
    nue, rep = visage(g)
    barbe = chaume("#5A4436", 0.62, [1.492, 1.488, 1.462, 1.440, 1.448, 1.485, 1.545, 1.590, 1.560], sauf=tube(rep["bouche"] - [0, 0, 0.0035], [0.0010, 0.0035, 0.0045, 0.0035, 0.0010]), oreille=g["oreille"])

    def plus(v, n, c):
        rouge = tache(v, (0, -0.196, 1.516), (0.034, 0.034, 0.030)) * 0.72
        return barbe(v, n, c * (1 - rouge[:, None] * np.array([0.02, 0.62, 0.62])))

    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#B9675B", force=1.1, plus=plus), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#7C4B29", t_iris=0.37, vers=(0, -1), blanc="#EFE3D8")
    P += paupieres_haut(g, peau, sss)
    # deux diagonales qui s'affaissent vers les tempes, la droite plus bas
    P += sourcils(rep["lisse"], [(0.020, 1.700), (0.048, 1.690), (0.080, 1.670), (0.112, 1.640)], [0.0095, 0.0130, 0.0120, 0.0070], "#44301F", avance=0.003, sillons=(8, 0.0022),
                  D=([(0.024, 1.688), (0.050, 1.674), (0.082, 1.654), (0.116, 1.622)], [0.0105, 0.0135, 0.0120, 0.0070]))
    vol = union(ell((0, 0.030, 1.672), (0.156, 0.182, 0.158)), ell((-0.006, 0.000, 1.768), (0.128, 0.142, 0.072)), k=0.040)
    M = [calotte(vol, lisiere((0, 0.02, 0), [(0, 1.772), (30, 1.762), (48, 1.730), (58, 1.680), (68, 1.610), (80, 1.570), (94, 1.545), (108, 1.500), (135, 1.440), (180, 1.425)]))]
    h = np.random.default_rng(3)
    # devant, il a passé la main dedans : des touffes couchées vers sa droite, dont les plus courtes retombent sur le front
    for i, (a, L, leve, w) in enumerate(((-62, 0.086, 0.30, 0.026), (-40, 0.112, 0.52, 0.030), (-18, 0.128, 0.72, 0.031), (4, 0.120, 0.60, 0.030), (24, 0.124, 0.78, 0.030), (44, 0.104, 0.55, 0.028), (62, 0.088, 0.34, 0.025))):
        r = np.radians(a)
        d = np.array([np.sin(r), -np.cos(r)])
        b = np.array([d[0] * 0.128, 0.022 + d[1] * 0.140, 1.806 - 0.030 * abs(a) / 62])
        e = unite((d[0] * 0.75 - 0.50, d[1] * 0.80, leve))
        M += touffe([b - e * 0.030 - [0, 0, 0.012], b + e * L * 0.35 + [0, 0, 0.010], b + e * L * 0.75 + [-0.006, 0, 0.012], b + e * L * 1.05 + [-0.020, 0, -0.006]], w * 1.25, nb=3, graine=i, ouvre=0.40, epais=0.66, face=unite((d[0] * 0.5, d[1] * 0.7, 0.75)))
    for x, dx, z, w in ((-0.108, -0.010, 1.716, 0.0150), (-0.080, -0.016, 1.738, 0.0200), (-0.046, -0.022, 1.722, 0.0225), (-0.008, -0.020, 1.748, 0.0200), (0.028, -0.024, 1.730, 0.0230), (0.064, -0.014, 1.744, 0.0190), (0.096, -0.010, 1.720, 0.0165)):
        M.append(meche_sur(vol, [(x * 0.86, -0.100, 1.815), (x, -0.140, 1.785), (x + dx, -0.160, z)], [w * 0.8, w, w * 0.26], h=0.0025, epais=0.46, sillons=(5, 0.0022)))
    # sommet, tempes et nuque : trois rangs couchés sur le crâne, pointes retroussées
    for n, a0, rang in ((7, 100, 0), (12, 68, 1), (11, 76, 2)):
        for k, a in enumerate(np.linspace(a0, 360 - a0, n)):
            r = np.radians(a + h.uniform(-5, 5))
            d = np.array([np.sin(r), -np.cos(r)])
            zc = np.interp(min(a, 360 - a), [76, 95, 112, 140, 180], [1.600, 1.590, 1.530, 1.462, 1.445])
            prof = (((0.020, 1.836), (0.112, 1.806), (0.150, 1.752), (0.172, 1.722)), ((0.122, 1.784), (0.158, 1.722), (0.168, 1.654), (0.183, 1.620)), ((0.160, 1.690), (0.167, (1.720 + zc) / 2), (0.165, zc + 0.032), (0.176, zc - 0.004)))[rang]
            j_, w = 0.014 * (k % 2) + h.uniform(-0.006, 0.006), h.uniform(0.80, 1.14)
            M.append(meche([(d[0] * u - d[1] * 0.008 * i * (-1) ** k, 0.030 + d[1] * u * 1.14 + d[0] * 0.008 * i * (-1) ** k, z + (j_ if i > 1 else 0)) for i, (u, z) in enumerate(prof)], [0.018 * w, 0.034 * w, 0.030 * w, 0.004], epais=0.48, haut=(d[0], d[1], 0.4), sillons=(6, 0.0028)))
    for i, (x, y, dx, dy, L) in enumerate(((-0.075, -0.075, -0.75, -0.45, 0.150), (-0.020, -0.095, -0.50, -0.55, 0.150), (0.045, -0.085, -0.15, -0.55, 0.135), (0.090, -0.040, 0.45, -0.30, 0.130), (-0.095, 0.005, -0.85, 0.05, 0.150), (-0.030, -0.020, -0.45, -0.10, 0.165), (0.040, 0.000, 0.10, 0.00, 0.150), (0.095, 0.045, 0.70, 0.25, 0.130), (-0.070, 0.080, -0.55, 0.50, 0.140), (0.010, 0.085, 0.10, 0.60, 0.145), (0.070, 0.115, 0.45, 0.75, 0.125))):
        b = np.array([x, y, 1.822 - 1.2 * (x * x + (y - 0.02) ** 2)])
        e = unite((dx, dy, 0.80))
        L *= 0.80
        M += touffe([b - e * 0.028, b + e * L * 0.35, b + e * L * 0.70 + [dx * 0.030, dy * 0.030, 0.002], b + e * L + [dx * 0.062, dy * 0.062, -0.022]], 0.038, nb=3, graine=20 + i, ouvre=0.42, epais=0.66, face=unite((0.2 + dx * 0.4, -0.7 + dy * 0.4, 0.6)))
    for s in (1, -1):
        M.append(meche([(s * 0.142, -0.050, 1.660), (s * 0.151, -0.040, 1.590), (s * 0.150, -0.034, 1.535)], [0.020, 0.017, 0.003], haut=(s, -0.5, 0)))
    P.append(sculpter("cheveux", union(*M, k=0.0055), 0.0024, chev, "cheveux", budget=3000, tete=True, peindre=lambda v, n, c: melanger(c, "#8A6446", doux(0.25, 0.9, n[:, 2]) * 0.38)))
    return P, g


def tete_david():
    peau, sss, chev = "#603824", "#8A3A26", "#1D191B"
    g = dict(GABARIT)
    # paupières épaisses au bord courbe, yeux écartés, les mêmes des deux côtés : la fatigue tranquille
    g["oeil"] = (0.0785, -0.077, 1.590, 0.050)
    g["regard"] = dict(nez=(-0.74, -0.02), tempe=(0.82, 0.02), haut=[(-0.42, 0.14), (0.0, 0.20), (0.46, 0.18)], bas=[(-0.40, -0.30), (0.10, -0.39), (0.54, -0.28)],
                       pli=(0.06, 0.27, 0.14), chair=(0.205, 0.160), fond=0.0, epais=0.100, raccord=0.75)
    g["face"] = [(1.306, 0, -0.086, 0.058, 0.044, 0.060), (1.330, 0, -0.080, 0.102, 0.070, 0.090), (1.375, 0, -0.064, 0.134, 0.094, 0.120), (1.440, 0, -0.044, 0.144, 0.108, 0.140),
                 (1.510, 0, -0.026, 0.146, 0.116, 0.150), (1.590, 0, -0.012, 0.144, 0.122, 0.160), (1.680, 0, 0.000, 0.141, 0.132, 0.160), (1.760, 0, 0.010, 0.114, 0.112, 0.140)]
    g["oreille"] = ((0.158, 0.045, 1.520), 0.068)
    g["arete"] = [((0, -0.116, 1.622), 0.0130), ((0, -0.140, 1.580), 0.0160), ((0, -0.160, 1.550), 0.0215)]
    g["nez"] = [((0, -0.180, 1.520), (0.0350, 0.0290, 0.0275)), ((0.0270, -0.158, 1.514), (0.0200, 0.0235, 0.0175)), ((0, -0.150, 1.524), (0.0260, 0.0300, 0.0240))]
    g["narines"] = [((0.0155, -0.172, 1.4985), (0.0068, 0.0090, 0.0050))]
    g["bouche"] = dict(pts=[(-0.054, 1.432), (-0.030, 1.424), (0, 1.424), (0.034, 1.434), (0.064, 1.456)], haut=0.0062, bas=0.0120, avance=0.001, k=0.014)
    # le demi-sourire pousse la joue gauche ; à droite, rien ne bouge
    g["relief"] = somme(*(autour(g, s, "bas", 0.20, -0.46, 0.62, 0.0080, -0.0030) for s in (1, -1)), *(autour(g, s, "bas", 0.44, -0.34, 0.54, 0.0060, 0.0018, 0.05) for s in (1, -1)),
                        creux([(0.070, -0.125, 1.486), (0.081, -0.118, 1.464), (0.080, -0.112, 1.442)], 0.0085, 0.0034, fin=(0.4, 0.4)))
    g["fard_joue"] = 0.06
    nue, rep = visage(g)
    zl = lisiere((0, 0.02, 0), [(0, 1.752), (36, 1.746), (50, 1.732), (57, 1.690), (66, 1.640), (80, 1.600), (96, 1.560), (110, 1.505), (140, 1.450), (180, 1.440)])
    fondu = degrade(zl, 0.080, chev, 0.94)
    barbe = chaume("#1D1412", 0.72, [1.486, 1.486, 1.474, 1.452, 1.446, 1.486, 1.560, 1.610, 1.580], sauf=tube(rep["bouche"] - [0, 0, 0.002], [0.002, 0.007, 0.009, 0.007, 0.002]), oreille=g["oreille"])
    plus = lambda v, n, c: deux_levres(fondu(v, n, barbe(v, n, c)), v, rep["bouche"], "#48231A", "#70392B", (0.0105, 0.0195), 0.95)
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, force=0.95, plus=plus), budget=2600, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#765130", t_iris=0.484, lueur=0.30, blanc="#EADFCE")
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.036, 1.689), (0.064, 1.689), (0.096, 1.683), (0.128, 1.665)], [0.0090, 0.0140, 0.0150, 0.0095], chev, avance=0.002)
    # rasé de près : à la lisière la coupe ne dépasse la peau que de deux millimètres, puis elle prend du corps vers le sommet
    bord = lisiere((0, 0.02, 0), [(0, 1.750), (38, 1.744), (51, 1.732), (60, 1.712), (80, 1.690), (120, 1.665), (180, 1.650)])
    coupe = calotte(libre(lambda P: rep["lisse"](P) - (0.0020 + 0.0060 * doux(0.0, 0.100, P[:, 2] - bord(P))).astype(f.F), (0, 0.02, 1.70), 0.22), bord, k=0.0015)
    coupe = union(coupe, calotte(ell((0, 0.030, 1.700), (0.133, 0.156, 0.132)), lisiere((0, 0.02, 0), [(0, 1.770), (180, 1.735)]), k=0.03), k=0.030)
    P.append(sculpter("cheveux", f.relief(coupe, bouclettes(0.0062, 0.0009)), 0.0022, chev, "laine", budget=1100, tete=True, peindre=lambda v, n, c: melanger(c, "#2E1F1A", doux(0.016, 0.0, v[:, 2] - bord(v)) * 0.75)))
    return P, g


def tete_minjun():
    peau, sss, chev = "#E3BE98", "#C87A59", "#232026"
    g = dict(GABARIT)
    # il fixe un point très loin : les yeux ouverts, l'iris à peine couvert par la paupière
    g["oeil"] = (0.063, -0.086, 1.586, 0.049)
    g["regard"] = dict(nez=(-0.80, -0.15), tempe=(0.88, 0.05), haut=[(-0.46, 0.20), (-0.04, 0.335), (0.46, 0.26)], bas=[(-0.42, -0.37), (0.12, -0.49), (0.56, -0.31)],
                       pli=(0.0, 0.05, 0.09), chair=(0.200, 0.150), fond=0.05, raccord=0.55)
    g["face"] = [(1.304, 0, -0.088, 0.052, 0.040, 0.060), (1.328, 0, -0.082, 0.094, 0.066, 0.090), (1.375, 0, -0.064, 0.130, 0.090, 0.120), (1.440, 0, -0.044, 0.142, 0.106, 0.140),
                 (1.510, 0, -0.026, 0.145, 0.114, 0.150), (1.590, 0, -0.012, 0.143, 0.122, 0.160), (1.680, 0, 0.000, 0.139, 0.132, 0.160), (1.760, 0, 0.010, 0.112, 0.112, 0.140)]
    g["volumes"] = [((0.086, -0.086, 1.480), (0.046, 0.040, 0.048)), ((0, -0.112, 1.342), (0.042, 0.026, 0.028))]
    g["oreille"] = ((0.156, 0.045, 1.515), 0.064)
    g["arete"] = [((0, -0.114, 1.614), 0.0100), ((0, -0.138, 1.572), 0.0125), ((0, -0.160, 1.536), 0.0165)]
    g["nez"] = [((0, -0.180, 1.512), (0.0235, 0.0215, 0.0215)), ((0.0180, -0.156, 1.508), (0.0125, 0.0170, 0.0125)), ((0, -0.150, 1.518), (0.0160, 0.0290, 0.0190))]
    g["narines"] = [((0.0090, -0.168, 1.4930), (0.0046, 0.0074, 0.0040))]
    g["bouche"] = dict(pts=[(-0.040, 1.424), (-0.022, 1.429), (0, 1.430), (0.022, 1.431), (0.044, 1.434)], haut=0.0052, bas=0.0082, fard=0.42)
    g["relief"] = somme(*(autour(g, s, "bas", d, -0.40, 0.56, l, p, 0.05) for s in (1, -1) for d, l, p in ((0.20, 0.0080, -0.0026), (0.42, 0.0046, 0.0034))))
    g["cerne"], g["fard_joue"] = ("#B87C62", 0.30, 0.48), 0.06
    nue, rep = visage(g)
    P = [sculpter("peau", nue, 0.0016, peau, "peau", peindre=carnation(g, rep, sss, "#BE8068", plus=lambda v, n, c: melanger(c, "#5E3A2A", doux(0.0036, 0.0026, np.hypot(v[:, 0] + 0.074, v[:, 2] - 1.462)) * (v[:, 1] < 0) * 0.9)), budget=2500, dense=1.35, tete=True, os=poids_visage(g, rep), garder=traits(g, rep))]
    P += yeux(g, iris="#6E4830", t_iris=0.415, converge=2.5)
    P += paupieres_haut(g, peau, sss)
    P += sourcils(rep["lisse"], [(0.024, 1.672), (0.046, 1.688), (0.074, 1.692), (0.104, 1.676)], [0.0070, 0.0118, 0.0108, 0.0042], chev, avance=0.0015, sillons=(8, 0.0018),
                  D=([(0.023, 1.666), (0.046, 1.680), (0.074, 1.683), (0.102, 1.668)], [0.0074, 0.0118, 0.0108, 0.0044]))
    # raie au milieu, deux pans lisses qui encadrent le front
    vol = union(ell((0, 0.028, 1.674), (0.162, 0.184, 0.160)), f.gonfler(rep["lisse"], 0.009), k=0.020)
    M = [calotte(vol, lisiere((0, 0.02, 0), [(0, 1.800), (24, 1.770), (44, 1.725), (58, 1.665), (72, 1.610), (86, 1.580), (100, 1.530), (120, 1.460), (150, 1.428), (180, 1.420)]))]
    for s in (1, -1):
        for x0, y0, x1, y1, x2, z2, x3, z3, w in ((0.004, -0.090, 0.085, -0.138, 0.150, 1.715, 0.174, 1.590, 0.050), (0.004, -0.040, 0.100, -0.105, 0.172, 1.700, 0.190, 1.555, 0.050), (0.004, 0.015, 0.105, -0.040, 0.178, 1.690, 0.186, 1.545, 0.048)):
            M.append(meche([(s * x0, y0, 1.812 + (0.024 if y0 > -0.08 else 0.0)), (s * x1, y1, 1.812), (s * x2, y1 + 0.036, z2), (s * x3, y1 + 0.068, z3)], [0.022, w, w * 0.90, w * 0.14], epais=0.42, haut=[(0, -0.5, 1), (s * 0.5, -0.7, 0.8), (s * 0.9, -0.6, 0.3), (s, -0.4, 0.1)], sillons=(8, 0.0026)))
        for a, zb in ((104, 1.500), (132, 1.450), (160, 1.432)):
            r = np.radians(a)
            d = np.array([s * np.sin(r), -np.cos(r)])
            M.append(meche_sur(vol, [(d[0] * 0.03, 0.045 + d[1] * 0.04, 1.834), (d[0] * 0.125, 0.028 + d[1] * 0.140, 1.785), (d[0] * 0.162, 0.028 + d[1] * 0.184, 1.660), (d[0] * 0.146, 0.028 + d[1] * 0.166, zb)], [0.018, 0.040, 0.044, 0.010], h=0.002, epais=0.32, sillons=(7, 0.0024)))
    P.append(sculpter("cheveux", union(*M, k=0.006), 0.0025, chev, "cheveux", budget=2300, tete=True, peindre=lambda v, n, c: melanger(c, "#4A4650", doux(0.35, 0.95, n[:, 2]) * 0.40)))
    # lunettes rondes, de travers
    R = rot("y", 6)
    G, L = [], []
    nez = union(rep["lisse"], tube([p for p, _ in g["arete"]], [r for _, r in g["arete"]]), *(ell(c, r) for c, r in g["nez"]), k=0.018)
    o = np.array([0, f.poser(nez, 0, 1.596)[0][1] - 0.0062, 1.576])                        # le pont repose sur l'arête, devant elle
    for s in (1, -1):
        c = o + R @ np.array([s * 0.066, 0, 0])
        G.append(tore(c, (0.0530, 0.0500), (0.0030, 0.0034), (s * 0.10, -1, 0.08), R @ np.array([0, 0, 1.0])))
        e = o + R @ np.array([s * 0.119, 0.004, 0.012])
        tige = branches(rep["lisse"], (abs(e[0]), e[1], e[2]), g["oreille"], r=0.0030, h=0.0060)[0 if s > 0 else 1]
        G.append(tube(tige, [(0.0050, 0.0030)] * len(tige), haut=(1, 0, 0)))
        L.append((c, R @ np.array([0.0505, 0, 0]), R @ np.array([0, 0, 0.0475]), 2.0, False))
    G.append(tube([o + R @ np.array([-0.0150, 0.001, 0.012]), o + R @ np.array([-0.0070, 0.0010, 0.0195]), o + R @ np.array([0.0070, 0.0010, 0.0195]), o + R @ np.array([0.0150, 0.001, 0.012])], 0.0036))
    P += [sculpter("lunettes", union(*G, k=0.002), 0.0014, "#1B1A1D", "plastique", budget=760, dense=0.6, tete=True), verres(L)]
    return P, g


# --- corps ------------------------------------------------------------------

ECHELLE = 0.94
SANS_FOULE = ("bouton", "tetine", "biberon", "cadran")
OLIVE, PRUNE, DENIM, SAC = "#5E6B42", "#66406E", "#3A5478", "#5A564F"
DEBOUT = dict(torse=(9, 0, 2), tete=(1, 0, 4), bassin=(0, -4, -3), hanche=(-0.016, -0.014, -0.014), appuiG=(0.028, 0.055, 0, 12, 0), appuiD=(0.004, -0.015, 0, -7, 0))      # voûté, le poids sur une jambe
PLAQUEE = (-7.8, 0, 11.5)                                                             # os « poche » quand la main est dehors
CAFE = {"brasD": (-6.1, 23.5, -9.1), "avantD": (-64.1, -25.3, 0), "mainD": (13.6, -5.4, 15), "brasG": (3.0, -45.1, -9.1), "avantG": (5.6, 20.5, 0), "mainG": (8.0, 2.5, -35.2)}      # café à droite, main gauche dans la poche du jean


def corps():
    j = squelette(bassin=0.800, taille=0.885, cou=(0, -0.060, 1.330), epaule=(0.170, 0.022, 1.222), hanche=(0.075, 0.0, 0.755), genou=(0.079, -0.014, 0.455), cheville=(0.086, 0.015, 0.136), bras=0.262, avant=0.240, ecart=22, flexion=40, devant=6)
    j["pan"] = np.array([-0.030, 0.150, 1.080])
    j["poche"] = j["jambeG"].copy()
    P = []
    S = [(1.345, 0, -0.012, 0.084, 0.080, 0.086), (1.300, 0, 0.006, 0.146, 0.092, 0.112), (1.232, 0, 0.018, 0.198, 0.112, 0.138), (1.120, 0, 0.010, 0.206, 0.126, 0.142), (1.000, 0, 0.000, 0.200, 0.132, 0.130), (0.900, 0, 0.000, 0.203, 0.136, 0.130),
         (0.800, 0, 0.000, 0.213, 0.144, 0.138), (0.748, 0, 0.000, 0.216, 0.146, 0.142)]
    plein = loft(S, expo=2.3, rond=0.012)
    ouvre = lambda z: np.interp(z, [0.74, 0.90, 1.10, 1.25, 1.34], [40, 32, 26, 22, 20])

    def fente(P):
        a = np.abs(np.degrees(np.arctan2(P[:, 0], -P[:, 1])))
        return (a - ouvre(P[:, 2])) * 0.01745 * np.sqrt(P[:, 0] ** 2 + P[:, 1] ** 2) * 0.85

    dedans = f.gonfler(loft(S[:-1] + [(0.690,) + S[-1][1:]], expo=2.3, rond=0.012), -0.012)
    ve = moins(moins(plein, dedans, k=0.003), libre(fente), k=0.008)
    ve = f.relief(ve, somme(creux([(0.0, 0.15, 1.26), (0.0, 0.14, 0.76)], 0.003, 0.0035), creux([(0.18, 0.09, 1.235), (0.0, 0.16, 1.215), (-0.18, 0.09, 1.235)], 0.003, 0.0040, fin=None),
                            entoile(fente, rides((0.17, -0.06, 0.83), (0.2, 0, 1), 0.10, 0.0065, 0.048), rides((-0.17, -0.06, 0.83), (-0.2, 0, 1), 0.10, 0.0065, 0.048), rides((0, 0.13, 0.86), (0, 0, 1), 0.10, 0.0060, 0.050), rides((0.15, -0.07, 1.17), (0.9, 0, 0.6), 0.07, 0.0055, 0.036), rides((-0.15, -0.07, 1.17), (-0.9, 0, 0.6), 0.07, 0.0055, 0.036))))
    po = []
    for s in (1, -1):
        for x, z, l, h in ((0.124, 1.085, 0.038, 0.046), (0.152, 0.880, 0.046, 0.054)):
            p, n = sur(plein, s * x, z)
            u = unite(np.cross((0, 0, 1), n))
            Rp = np.stack([u, -n, np.cross(u, -n)], 1)
            po += [boite(p + n * 0.003, (l, 0.0105, h), Rp, rond=0.007), boite(p + n * 0.006 + Rp[:, 2] * (h - 0.006), (l + 0.003, 0.0125, 0.017), Rp, rond=0.005)]
    ve = union(ve, *po, k=0.003)
    bordd = lambda v: (np.abs(np.degrees(np.arctan2(v[:, 0], -v[:, 1]))) - ouvre(v[:, 2])) * 0.01745 * np.sqrt(v[:, 0] ** 2 + v[:, 1] ** 2)
    P.append(sculpter("veste", ve, 0.0038, OLIVE, "tissu", os=poids_tronc(j), budget=2300, peindre=lambda v, n, c: melanger(melanger(c, "#3F492B", (np.abs(bordd(v) - 0.016) < 0.0017) * (v[:, 1] < 0) * 0.9), "#7C8A5A", doux(0.4, 0.95, n[:, 2]) * 0.25)))
    for i, (s, x, z) in enumerate(((1, 0.124, 1.108), (-1, 0.124, 1.108), (1, 0.152, 0.910), (-1, 0.152, 0.910))):
        p, n = sur(ve, s * x, z)
        P.append(sculpter(f"bouton{i}", bouton(p, n, 0.0095, 0.0032, 0), 0.0012, "#3A3324", "plastique", os="torse", dense=0.5, bas=leger.pastille(p, n, 0.0095, 0.0032)))
    # col rabattu
    ail = []
    for s in (1, -1):
        ail.append(tube([(s * 0.030, -0.096, 1.262), (s * 0.072, -0.090, 1.314), (s * 0.101, -0.040, 1.346), (s * 0.108, 0.030, 1.357), (s * 0.075, 0.094, 1.358), (0, 0.115, 1.357)], [(0.018, 0.0070), (0.036, 0.0080), (0.034, 0.0082), (0.029, 0.0082), (0.026, 0.0082), (0.026, 0.0082)],
                        haut=[(s * 0.2, -1, 0.35), (s * 0.55, -0.9, 0.5), (s * 0.95, -0.35, 0.5), (s * 1.0, 0.25, 0.45), (s * 0.6, 0.85, 0.45), (0, 1, 0.45)], n=25))
    pied = inter(moins(coque(loft([(1.300, 0, -0.004, 0.094, 0.082, 0.102), (1.375, 0, -0.006, 0.096, 0.088, 0.105)], rond=0.004), 0.010), libre(lambda P: (np.abs(np.degrees(np.arctan2(P[:, 0], -P[:, 1]))) - 32) * 0.01745 * 0.09), k=0.003), libre(lambda P: P[:, 2] - 1.369 + 0.034 * doux(0.02, -0.09, P[:, 1])), k=0.006)
    P.append(sculpter("col", union(*ail, pied, k=0.008), 0.0028, OLIVE, "tissu", os="torse", budget=520))
    # pull à col rond côtelé
    pull = inter(f.gonfler(plein, -0.017), libre(lambda P: P[:, 1] - 0.03), libre(lambda P: 0.752 - P[:, 2]))
    pull = f.relief(pull, somme(lambda P: cotes_tour(72, 0.0032)(P) * doux(0.812, 0.806, P[:, 2]).astype(f.F), lambda P: f.F(-0.004) * np.exp(-((P[:, 2] - 0.812) / 0.004) ** 2), cotes_tour(120, 0.0010), rides((0, -0.13, 0.86), (0, 0, 1), 0.07, 0.0050, 0.040)))
    colr = f.relief(tore((0, -0.022, 1.338), (0.084, 0.078), (0.012, 0.018), (0, -0.30, 1)), cotes_tour(56, 0.0028, (0, -0.02)))
    P.append(sculpter("pull", union(pull, colr, k=0.006), 0.0036, PRUNE, "laine", os=poids_tronc(j), budget=760))
    for c in "GD":
        w = j["main" + c]
        u2 = unite(w - j["avant" + c])
        m = manche(j, c, [0.070, 0.070, 0.063, 0.057, 0.050], plis=1.5)
        pg = inter(tube([w - u2 * 0.052, w + u2 * 0.004], [0.0525, 0.0520], n=3), demi_espace(w + u2 * 0.001, u2), demi_espace(w - u2 * 0.048, -u2), k=0.004)
        P.append(sculpter("manche" + c, moins(union(m, pg, k=0.002), tube([w - u2 * 0.010, w + u2 * 0.05], [0.041, 0.043], n=3), k=0.003), 0.0032, OLIVE, "tissu", os=poids_bras(j, c), budget=950))
    # jean brut, un peu court, ourlet roulé
    pt = jambes(j, [0.082, 0.078, 0.067, 0.061, 0.058], bas=0.158, taille=[(0.850, 0, 0, 0.128, 0.094, 0.090), (0.800, 0, 0, 0.140, 0.104, 0.106), (0.745, 0, 0, 0.138, 0.098, 0.112), (0.690, 0, 0, 0.100, 0.074, 0.086)], k=0.035, plis=1.15)
    rev = miroir(inter(tube([(0.085, 0.012, 0.14), (0.0845, 0.010, 0.24)], [0.0640, 0.0655], n=3), demi_espace((0, 0, 0.200), (0, 0, 1)), demi_espace((0, 0, 0.152), (0, 0, -1)), k=0.007))
    poche = [coller(pt, [(0.118, -0.090, 0.752 - d), (0.142, -0.052, 0.708 - d), (0.156, 0.002, 0.664 - d)]) for d in (0.0, 0.011)]
    pt = union(f.relief(pt, somme(miroir_c(poche[0], 0.0034, 0.0046), miroir_c(poche[1], 0.0022, 0.0014), creux([(0, -0.2, 0.83), (0.002, -0.2, 0.70)], 0.0035, 0.0042), creux([(0.070, -0.2, 0.83), (0.125, -0.16, 0.775)], 0.0035, 0.0042), creux([(-0.070, -0.2, 0.83), (-0.125, -0.16, 0.775)], 0.0035, 0.0042), miroir_c([(0.158, -0.01, 0.80), (0.148, -0.01, 0.50), (0.140, 0.0, 0.22)], 0.0030, 0.0028))), rev, k=0.002)

    pt, pesee, ouverture = poche_pleine(j, pt, poids_jambes(j, entre=entrejambe(pt, j)))

    def delave(v, n, c):
        x, y, z = v.T
        u = np.maximum(tache(v, (0.082, -0.080, 0.62), (0.036, 0.05, 0.10)), tache(v, (-0.082, -0.080, 0.62), (0.036, 0.05, 0.10))) + np.maximum(tache(v, (0.079, -0.080, 0.455), (0.036, 0.05, 0.045)), tache(v, (-0.079, -0.080, 0.455), (0.036, 0.05, 0.045)))
        c = melanger(c, "#7C97BC", np.clip(u, 0, 1) * 0.42)
        ourlet, fond = ouverture(v)
        c = melanger(melanger(c, "#8FA5C0", ourlet * 0.45), "#141F33", fond * 0.92)
        return melanger(c, "#8FA5C0", ((z < 0.202) & (z > 0.150)) * 0.55)

    P.append(sculpter("pantalon", pt, 0.0034, DENIM, "tissu", os=pesee, budget=1500, peindre=delave))
    chev = [(0.085, 0.012, 0.22), (0.086, 0.015, 0.09)], [0.040, 0.034]
    P.append(sculpter("chevilles", miroir(tube(*chev)), 0.0032, "#2B3342", "laine", os=poids_cheville(j), bas=leger.miroir(leger.tuyau(*chev, 4, 12, calotte=0))))

    def usee(o, n, c):
        x, y, z = o.T
        c = melanger(c, "#85827A", (y + 0.05 * np.cos(z * 3) < 0.19) * (z > 0.30) * 0.95)                       # contrefort et bout en daim gris
        c = melanger(c, "#8F8C84", (y - 0.10 * np.abs(x) > 0.74) * (z < 0.55) * 0.95)
        for y0 in (0.40, 0.50):                                                          # deux bandes en biais
            c = melanger(c, "#77756F", (np.abs(y - y0 - 0.22 * (z - 0.35)) < 0.026) * (np.abs(x) > 0.40) * 0.95)
        sale = np.sin(x * 4 + y * 9) * np.sin(y * 13 + z * 5) + 0.5 * np.sin(z * 9 + x * 5)
        return melanger(c, "#8B7650", doux(-0.4, 1.1, sale) * doux(0.60, 0.05, z) * 0.55)

    P += basket(j, 0.318, 0.136, 0.142, sem=0.034, ouvre=13, couleurs=("#C6C0B2", "#CFC5AE", "#6E6248"), lacets="#A8A294", rangs=5, peindre=usee)
    P += grand_sac(j, plein)
    P += cafe(j)
    P += mains(j)
    for p in P:
        p.cache = "corps" if p.nom in ("veste", "col", "pull", "mancheG", "mancheD", "pantalon", "bandouliere") else p.cache
    return P, j


def poche_pleine(j, jean, poids):
    """
    La main gauche plonge dans la poche : sous l'ouverture, le denim passe par-dessus les doigts et bâille autour d'eux. L'os « poche »,
    articulé au genou, replaque cette étoffe sur la cuisse quand la main sort (`PLAQUEE`) : chaque point ne lui prend que la part
    qui le ramène au jean. Renvoie le jean, ses poids et de quoi peindre l'ouverture (ourlet, fond).
    """
    M = matrices(j, {**DEBOUT, **CAFE})
    hanche = np.linalg.inv(M["bassin"] * 0.3 + M["cuisseG"] * 0.7) @ M["mainG"]              # de la main posée au jean tel qu'on le modèle
    ici = lambda v, k: (hanche @ np.append(B2S @ v, k))[:3] @ B2S
    w, *axes = prise(j, "G")
    w, (a, l, p) = ici(w, 1), (ici(x, 0) for x in axes)
    pts = [w + a * t + l * d for t, d in ((0.05, 0.004), (0.085, 0.006), (0.12, 0.004), (0.165, 0.002))]
    plein = union(jean, tube(pts, [(0.055, 0.031), (0.056, 0.030), (0.052, 0.025), (0.043, 0.020)], haut=p, n=9), k=0.014)
    o, n = w + a * 0.090 - p * 0.02, unite((0.10, 0.45, 0.89))
    R = B2S.T @ euler(*np.radians(PLAQUEE)) @ B2S - np.eye(3)

    def pesee(v):
        q = v.astype(f.F)
        d = jean(q)
        d = np.maximum(np.minimum(d, d - plein(q)) - 0.0006, 0)                               # loin de la main, les deux volumes se confondent : rien
        t = np.clip(d / np.maximum(-np.einsum("ij,ij->i", (v - j["poche"]) @ R.T, f.gradient(jean, q)), 0.004), 0, 1)
        return {**{k: x * (1 - t) for k, x in poids(v).items()}, "poche": t}

    def ouverture(v):
        q = v.astype(f.F)
        h, leve, dans = (v - o) @ n, doux(0.0008, 0.0026, jean(q)), plein(q)
        return doux(-0.0125, -0.0115, h) * doux(0.0008, -0.0004, h) * leve, doux(-0.0035, -0.0015, h) * doux(-0.0020, -0.0042, dans) * leve

    return union(jean, inter(plein, demi_espace(o, n), k=0.003), k=0.0015), pesee, ouverture


def miroir_c(pts, larg, prof):
    return somme(creux(pts, larg, prof, fin=None), creux([(-x, y, z) for x, y, z in pts], larg, prof, fin=None))


def grand_sac(j, dos):
    """Énorme sac à langer en travers du dos : rabat, poche, biberon, tétine qui pend."""
    P = []
    R = rot("y", 9) @ rot("x", -4)
    c = np.array([-0.038, 0.226, 0.880])
    q = lambda *a: c + R @ np.array(a, float)
    b = union(boite(c, (0.232, 0.084, 0.142), R, rond=0.052), boite(q(0, 0.074, -0.070), (0.150, 0.030, 0.058), R, rond=0.022), k=0.012)
    poc = miroir(boite((0.236, 0.0, -0.040), (0.034, 0.058, 0.070), rond=0.026))
    b = union(b, bouger(poc, c, R), k=0.014)
    b = f.relief(b, somme(rides(q(0.10, 0.09, 0.0), R @ np.array([1, 0, 0.4]), 0.10, 0.0060, 0.060), rides(q(-0.12, 0.09, -0.02), R @ np.array([1, 0, -0.5]), 0.10, 0.0060, 0.065)))
    P.append(sculpter("sac", b, 0.0046, SAC, "tissu", os="pan", budget=900, dense=0.8, peindre=lambda v, n, col: melanger(col, "#6E5A44", (((v - c) @ R)[:, 2] < -0.112) * 0.9)))
    rab = inter(f.gonfler(boite(c, (0.232, 0.084, 0.142), R, rond=0.052), 0.0075), demi_espace(q(0, 0, 0.004), R @ np.array([0, 0, -1.0])), libre(lambda P: -0.030 - (P - f.vec(c)) @ f.vec(R[:, 1])), k=0.006)
    P.append(sculpter("rabat", f.relief(rab, rides(q(0, 0.09, 0.06), R @ np.array([1, 0, 0.0]), 0.18, 0.0050, 0.085)), 0.0044, "#6B665D", "tissu", os="pan", budget=460, dense=0.8,
                      peindre=lambda v, n, col: melanger(col, "#8C7C64", (np.abs(((v - c) @ R)[:, 2] - 0.013) < 0.0045) * 0.9)))
    att, leg = [], []
    for s in (1, -1):                                                                     # deux sangles à boucle, du rabat à la poche
        L, S = [q(s * 0.112, y, z) for y, z in ((0.0905, 0.060), (0.0930, 0.024), (0.0955, 0.002), (0.1065, -0.016), (0.1070, -0.060))], [(0.0140, 0.0036)] * 5
        B = [q(s * 0.112, 0.1090, -0.022), q(s * 0.112, 0.1100, -0.046)]
        att += [tube(L, S, haut=R[:, 1]), boite(q(s * 0.112, 0.1095, -0.034), (0.0195, 0.0062, 0.0125), R, rond=0.003)]
        leg += [leger.tuyau(L, S, 8, 6, haut=R[:, 1]), leger.tuyau(B, [(0.0220, 0.0070)] * 2, 2, 4, haut=R[:, 1], calotte=0)]
    P.append(sculpter("pattes", union(*att, k=0.001), 0.0020, "#3E352B", "cuir", os="pan", dense=0.6, bas=leger.joindre(*leg)))
    # biberon dans la poche droite
    o, d = q(-0.246, 0.0, 0.0), unite(R @ np.array([-0.10, 0, 1.0]))
    bi = union(cylindre(o, o + d * 0.090, 0.0265, rond=0.008), k=0)
    P.append(sculpter("biberon", bi, 0.0026, "#EFE9DC", "plastique", os="pan", budget=130, dense=0.6, peindre=lambda v, n, col: melanger(col, "#B9D3DC", doux(0.060, 0.064, (v - o) @ d) * 0.8)))
    te = union(cylindre(o + d * 0.088, o + d * 0.108, 0.0285, rond=0.004), ell(o + d * 0.116, (0.015, 0.015, 0.014)), ell(o + d * 0.134, (0.0082, 0.0082, 0.0100)), k=0.006)
    P.append(sculpter("tetine", te, 0.0020, "#EDB04A", "plastique", os="pan", budget=170, dense=0.6))
    dev = [(-0.226, 0.060, 0.955), (-0.206, -0.040, 0.968), (-0.130, -0.125, 1.020), (-0.040, -0.130, 1.110), (0.058, -0.105, 1.215), (0.136, -0.050, 1.275), (0.142, 0.030, 1.288), (0.118, 0.115, 1.220), (0.118, 0.140, 1.110)]
    pts = coller(dos, dev, 0.0110)
    pts = np.vstack([[q(-0.226, -0.066, 0.060)], pts, [q(0.150, -0.070, 0.110)]])                # aux deux bouts, cousue sous le rabat, côté dos
    h = f.gradient(dos, pts.astype(f.F))
    tp = poids_tronc(j)

    def w(v):
        t = doux(0.120, 0.165, v[:, 1]) * doux(1.21, 1.13, v[:, 2])
        t = np.maximum(t, doux(-0.200, -0.235, v[:, 0]))
        r = tp(v)
        return {"bassin": r["bassin"] * (1 - t), "torse": r["torse"] * (1 - t), "pan": t}

    P.append(sculpter("bandouliere", tube(pts, [(0.021, 0.0052)] * len(pts), haut=h, n=45), 0.0027, "#3E382F", "tissu", os=w, budget=560, dense=0.8, peindre=lambda v, n, c: c * (0.92 + 0.10 * np.sin(v[:, 2] * 900))[:, None]))
    return P


def cafe(j):
    """Gobelet de carton, couvercle et manchon, au creux de la main droite."""
    R, d = ramener(j, CAFE, "mainD")
    c, ax = TASSE["c"], np.array([0, 0, 1.0])
    g = lambda x: bouger(x, d, R)
    gob = tube([c - ax * 0.080, c + ax * 0.074], [0.0345, 0.0470], n=3)
    gob = inter(gob, demi_espace(c - ax * 0.080, -ax), demi_espace(c + ax * 0.074, ax), k=0.002)
    man = inter(tube([c - ax * 0.080, c + ax * 0.074], [0.0365, 0.0492], n=3), demi_espace(c - ax * 0.034, -ax), demi_espace(c + ax * 0.034, ax), k=0.002)
    cou = union(cylindre(c + ax * 0.072, c + ax * 0.082, 0.0510, rond=0.003), cylindre(c + ax * 0.080, c + ax * 0.096, 0.0455, 0.0425, rond=0.004), k=0.002)
    cou = moins(cou, cylindre(c + ax * 0.0925, c + ax * 0.11, 0.0370, rond=0.002), k=0.002)

    def logo(v, n, col):
        o = (v - d) @ R - c
        return melanger(col, "#7A5232", (np.abs(np.hypot(np.arctan2(o[:, 0] + 0.02, -o[:, 1]) * 0.044, o[:, 2]) - 0.0145) < 0.0022) * 0.7)

    return [sculpter("gobelet", g(union(gob, k=0)), 0.0026, "#D9B48C", "papier", os="mainD", budget=220, dense=0.8), sculpter("manchon", g(man), 0.0024, "#9C6B42", "papier", os="mainD", budget=170, peindre=logo),
            sculpter("couvercle", g(cou), 0.0022, "#E6D3C4", "plastique", os="mainD", budget=280, dense=0.8)]


TASSE = dict(c=np.array([-0.139, -0.302, 1.115]))


def vapeur(j):
    """Juste au-dessus du couvercle, dans la pose de modelage : le site y fait monter un filet de vapeur."""
    R, d = ramener(j, CAFE, "mainD")
    return R @ (TASSE["c"] + np.array([0, 0, 0.098])) + d


def mains(j):
    P = []
    for c, s in (("G", 1), ("D", -1)):
        w = j["main" + c]
        u = unite(w - j["avant" + c])
        d, po = ([(14, 52, 36, 7), (16, 54, 36, 2), (18, 56, 36, -3), (22, 58, 36, -8)], ((-0.05, 0.55, 0.80), (0.25, 0.05, 0.95))) if c == "D" else ([(16, 26, 18, 6), (18, 28, 20, 1), (22, 32, 20, -4), (26, 36, 22, -9)], ((0.80, 0.52, 0.12), (0.96, 0.12, 0.16)))
        g, info = main(w + u * 0.004, u, (-s, 0, 0), (0, -0.4, 1), T=0.200, doigts=d, pouce=po, gros=1.12, r_bras=0.034)
        P.append(sculpter("main" + c, g, 0.0022, "#FFFFFF", "peau", os=poids_poignet(j, c), budget=880, dense=1.1, chair=True, peindre=peindre_main(info)))
    # montre au poignet gauche
    w, a, l, p = prise(j, "G")
    o = w + a * 0.018
    br = tore(o, 0.0375, (0.0030, 0.0095), a)
    P.append(sculpter("bracelet", br, 0.0020, "#3B2A20", "cuir", os="mainG", budget=150, dense=0.6))
    c0 = o - p * 0.0395
    P.append(sculpter("cadran", cylindre(c0 + p * 0.003, c0 - p * 0.006, 0.0175, rond=0.002), 0.0016, "#C9CCD0", "metal", os="mainG", budget=90, dense=0.7,
                      peindre=lambda v, n, col: melanger(col, "#F2EDE0", ((np.linalg.norm((v - c0) - ((v - c0) @ p)[:, None] * p, axis=1) < 0.0135) & (n @ -p > 0.8)) * 1.0)))
    return P


PEAUX = {"tete_julien": "#EAC0A8", "tete_david": "#603824", "tete_minjun": "#E3BE98"}
