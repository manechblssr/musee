"""
Aperçu d'un personnage avant de le cuire : volumes pleins, couleurs peintes, posture debout. Moins d'une minute au lieu de dix.
Sans autre indication, l'image va dans blender/v2/cache/personnages/apercus.

    python -X utf8 blender/v2/personnages/apercu.py lea [sortie.jpg]
"""
import os
import sys

from produire import CACHE, PERSONNES, modeler                                            # en premier : règle le cache de modelage

import atelier
from formes import lineaire
from pose import poser_pieces
from postures import POSTURES

if __name__ == "__main__":
    p = next((p for p in PERSONNES if p[0] in sys.argv[1:2]), None)
    if not p:
        sys.exit("Qui montrer ? " + ", ".join(p[0] for p in PERSONNES))
    sortie = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.join(CACHE, "apercus", p[0] + ".jpg"))
    os.makedirs(os.path.dirname(sortie), exist_ok=True)
    atelier.vider()
    atelier.studio()
    _, corps, j, tete = modeler(p[2], p)
    for q in corps:
        if q.chair:
            q.couleur = q.couleur * lineaire(p[4])
    pieces = poser_pieces(corps + tete, j, POSTURES[p[2]]["debout"])
    atelier.montrer(pieces)
    haut = max(q.v[:, 2].max() for q in pieces)
    atelier.photographier(os.path.splitext(sortie)[0], [(a, 4, (0, 0, haut / 2), haut * 1.12) for a in (25, 90, 180)], (420, 640), 24)
    print(sortie)
