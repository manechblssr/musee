"""
Qui est qui : silhouettes, personnes, teints. L'ordre des personnes est celui que le site retient dans les commentaires : on peut
en ajouter à la fin, jamais en déplacer.
"""

# `echelle` amène chaque silhouette à la taille voulue par la direction artistique ; `trames` : l'étoffe de chaque pièce, quand celle que
# donne sa finition ne convient pas (voir etoffe.py ; "" : aucune)
DRAP, TOILE, JEAN = ({k: t for k in noms} for t, noms in (
    ("drap", ("manteau", "col", "mancheG", "mancheD")), ("toile", ("veste", "col", "mancheG", "mancheD")), ("jean", ("salopette", "bretelles"))))
SILHOUETTES = {
    "critique": dict(module="critique", echelle=0.95, trames=dict(DRAP, pantalon="serge", semelles="")),
    "touriste": dict(module="touriste", echelle=1.03, trames=dict(TOILE, tricot="molleton", short="velours", natte="", reflex="", objectif="", lacets="", cordon="")),
    "retraite": dict(module="retraite", echelle=1.0, trames=dict(plastron="popeline", col="popeline", mancheG="popeline", mancheD="popeline", pantalon="drap", lacets="", semelles="", parapluie="popeline")),
    "etudiante": dict(module="etudiante", echelle=1.02, trames=dict(tee="molleton", blouson="serge", col="serge", mancheG="serge", mancheD="serge", pantalon="velours", lacets="", cordons="")),
    "parent": dict(module="parent", echelle=0.995, trames=dict(TOILE, pantalon="jean", lacets="")),
    "enfant": dict(module="enfant", echelle=1.0, trames=dict(JEAN, sweat="molleton", capuche="molleton", mancheG="molleton", mancheD="molleton", cordons="")),
    "createur": dict(module="createur", echelle=0.995, trames=dict(veste="serge", revers="serge", mancheG="serge", mancheD="serge", pantalon="serge", chemise="popeline", colch="popeline", retrousseG="popeline", retrousseD="popeline", cravate="maille", lacets="")),
}

# identifiant, prénom, silhouette, fonction de la tête, teint, sang sous la peau
PERSONNES = [
    ("henri", "Henri", "critique", "tete_henri", "#ECC2AA", "#DF8271"),
    ("samuel", "Samuel", "critique", "tete_samuel", "#6B3F28", "#8E3C26"),
    ("kenji", "Kenji", "critique", "tete_kenji", "#E2BE9A", "#CB7A59"),
    ("claire", "Claire", "touriste", "tete_claire", "#F2C9B2", "#E48573"),
    ("aicha", "Aïcha", "touriste", "tete_aicha", "#5B3522", "#873723"),
    ("mei", "Mei", "touriste", "tete_mei", "#E8C9A8", "#CE8265"),
    ("gerard", "Gérard", "retraite", "tete_gerard", "#E8B7A0", "#DC7867"),
    ("moussa", "Moussa", "retraite", "tete_moussa", "#563220", "#843522"),
    ("haruo", "Haruo", "retraite", "tete_haruo", "#DFBA96", "#C77656"),
    ("lea", "Léa", "etudiante", "tete_lea", "#EBC3AC", "#DD8070"),
    ("ines", "Inès", "etudiante", "tete_ines", "#72432B", "#943F2A"),
    ("hana", "Hana", "etudiante", "tete_hana", "#EAD0B4", "#CF856A"),
    ("julien", "Julien", "parent", "tete_julien", "#EAC0A8", "#DC7E6C"),
    ("david", "David", "parent", "tete_david", "#603824", "#8A3A26"),
    ("minjun", "Min-Jun", "parent", "tete_minjun", "#E3BE98", "#C87A59"),
    ("tom", "Tom", "enfant", "tete_tom", "#F4CCB6", "#E48573"),
    ("maya", "Maya", "enfant", "tete_maya", "#6E4029", "#913D27"),
    ("ren", "Ren", "enfant", "tete_ren", "#EBCBA9", "#CE8265"),
    ("manech", "Manech", "createur", "tete_manech", "#EFC5AB", "#E07E6F"),
]
