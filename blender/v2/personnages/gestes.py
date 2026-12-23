"""
Trouve les angles des bras pour les gestes communs, silhouette par silhouette, et les range dans gestes.json.

    python -X utf8 blender/v2/personnages/gestes.py

Le site rejoue ces angles sans rien résoudre. À relancer si un squelette change.
"""
import importlib
import json
import os

import numpy as np

import corps
import pose

FICHIER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gestes.json")
MENTON = dict(critique=(0, -0.128, 1.366), touriste=(0, -0.076, 0.907), etudiante=(0, -0.112, 1.108), parent=(0, -0.209, 1.262), enfant=(0, -0.075, 0.536), createur=(0, -0.128, 1.276))
# écart des bras pendants : ventres, vestes et sacs ne sont pas les mêmes
ECART = dict(critique=0.085, touriste=0.125, etudiante=0.100, parent=0.095, enfant=0.085, createur=0.092)
VOULU = dict(critique=dict(D="pendu pince ouvre salut pensif"), touriste=dict(D="pendu parle ouvre salut pensif", G="pendu parle ouvre"), etudiante=dict(G="pendu parle ouvre salut pensif"),
             parent=dict(G="pendu parle ouvre salut montre", D="boire"), enfant=dict(D="pendu parle ouvre salut", G="pendu ouvre"), createur=dict(G="pendu parle ouvre salut pensif", D="pendu"))


class Fini(Exception):
    pass


def ossature(nom):
    """Articulations d'une silhouette, sans modeler le reste."""
    m = importlib.import_module(nom)
    vu = {}

    def espion(**k):
        vu.update(corps.squelette(**k))
        raise Fini

    garde, m.squelette = m.squelette, espion
    try:
        m.corps()
    except Fini:
        pass
    m.squelette = garde
    return vu


def resoudre(n, j, c, geste):
    s = 1 if c == "G" else -1
    e, a, w = j["bras" + c], j["avant" + c], j["main" + c]
    u, f = np.linalg.norm(a - e), np.linalg.norm(w - a)
    d, m = ECART[n], np.array(MENTON[n])

    def v(x, y, z):
        return e + np.array([s * x, y, z])

    # poignet, sens des doigts, sens de la paume, coude
    ou, doigts, paume, coude = dict(
        pendu=lambda: (v(d, -0.16 * f, -(u + f) * 0.955), (s * 0.04, -0.20, -1), (-s, 0.25, 0), v(d * 0.95, 0.03, -u * 0.97)),
        parle=lambda: (v(d * 0.75, -f * 0.93, -u * 0.72), (s * 0.10, -1, 0.40), (-s * 0.55, 0.15, 0.85), v(d, 0.01, -u * 0.95)),
        ouvre=lambda: (v(d + f * 0.50, -f * 0.62, -u * 0.36), (s * 0.62, -0.65, 0.55), (-s * 0.10, -0.55, 0.85), v(d * 1.45, -0.02, -u * 0.90)),
        salut=lambda: (v(d + f * 0.55, -f * 0.62, f * 0.36), (s * 0.14, 0.02, 1), (-s * 0.12, -1, 0.05), v(d + u * 0.35, -u * 0.38, -u * 0.60)),
        pensif=lambda: (m + [s * 0.055, -0.045, -0.085 - 0.12 * f], (-s * 0.42, 0.05, 1), (-s * 0.45, 0.95, 0.10), v(d * 0.8, -u * 0.42, -u * 0.86)),
        pince=lambda: (v(d * 0.50, -f * 0.86, -u * 0.16), (-s * 0.10, -0.42, 0.95), (-s * 0.75, 0.55, 0.05), v(d * 0.95, -u * 0.22, -u * 0.90)),
        boire=lambda: (m + [s * 0.100, -0.140, 0.034], (-s * 0.95, -0.26, 0.15), (-s * 0.30, 0.82, -0.48), v(d * 1.5, -u * 0.45, -u * 0.66)),
        montre=lambda: (v(0.0, -f * 1.52, -u * 0.12), (-s * 0.93, -0.30, 0.10), (s * 0.29, -0.45, -0.85), v(d * 1.7, -u * 0.62, -u * 0.66)),      # cadran vers les yeux
    )[geste]()
    r, ecart = pose.atteindre(j, c, ou, doigts, paume, coude, souple=0.035)
    print(f"{n:10s} {c} {geste:7s} écart {ecart * 1000:.0f} mm")
    return r


if __name__ == "__main__":
    R = {}
    for n, cotes in VOULU.items():
        j = ossature(n)
        R[n] = {f"{g}{c}": resoudre(n, j, c, g) for c, gs in cotes.items() for g in gs.split()}
    json.dump(R, open(FICHIER, "w", encoding="utf-8", newline="\n"), indent=1)
