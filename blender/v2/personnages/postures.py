"""
Postures et allures des sept silhouettes, rejouées telles quelles par le site.

Angles en degrés, ajoutés à la pose de modelage : x plie (bras vers l'avant : négatif), y tourne autour de l'os, z écarte.
« hanche » déplace le bassin (mètres : gauche, haut, avant) ; « appuiG » et « appuiD » posent les pieds (mètres vers la gauche, vers
l'avant, en hauteur, puis ouverture et talon levé en degrés). Les pieds ne quittent donc pas le sol quand le corps bouge.
"""
import json
import os

from gestes import FICHIER

GESTES = json.load(open(FICHIER, encoding="utf-8")) if os.path.exists(FICHIER) else {}


def _(qui, *morceaux, **reste):
    """Réunit des gestes nommés et des angles donnés sur place."""
    r = {}
    for m in morceaux:
        r.update(GESTES.get(qui, {}).get(m, {}) if isinstance(m, str) else m)
    return {**r, **reste}


def pieds(ecart=0.0, avance=0.0, ouvre=0.0):
    """Pieds écartés, le gauche devant de `avance`, pointes ouvertes de `ouvre` de plus."""
    return dict(appuiG=(ecart, avance / 2, 0, ouvre, 0), appuiD=(-ecart, -avance / 2, 0, -ouvre, 0))


def _critique():
    livre = dict(brasG=(14.6, -32.4, 7.8), avantG=(-45.4, 18.1, 0.0), mainG=(0.0, 6.5, -0.0))      # pose.atteindre : le livre devant le flanc, sans toucher le manteau
    port = dict(torse=(-10, 5, 0), tete=(-8, -12, 4), bassin=(3, -6, 2), hanche=(-0.012, -0.010, 0.038), appuiG=(0.018, 0.105, 0, 16, 0), appuiD=(0, -0.02, 0, -10, 0))
    return dict(
        debout=_("critique", livre, port, "pinceD"),
        observe=_("critique", livre, port, "pensifD", tete=(-4, -8, 7), torse=(-6, 4, 0)),
        marche=_("critique", livre, "penduD", torse=(-3, 0, 0), tete=(-9, 0, 0)),
        parle=_("critique", livre, port, "pinceD", tete=(-7, -4, 2)),
        parle2=_("critique", livre, port, "ouvreD", tete=(-9, -8, -3)),
        salut=_("critique", livre, port, "salutD", tete=(-10, -4, 5)),
    )


def _touriste():
    cadre = dict(pan=(-50, 0, 0), brasD=(-59.1, 25.7, -21.3), avantD=(-31.8, -37.8, 0.0), mainD=(39.9, -10.0, 2.2), brasG=(-50.7, 24.3, -41.2), avantG=(-25.7, 41.2, 0.0), mainG=(31.9, 24.5, 23.5))
    base = dict(torse=(4, 0, 0), tete=(-5, 0, 0), hanche=(0, -0.006, 0), **pieds(0.012, 0.03, 4))
    return dict(
        debout=_("touriste", base, "penduG", "penduD"),
        observe=_("touriste", base, cadre, torse=(9, 0, 0), tete=(-7, 0, 0), hanche=(0, -0.022, -0.034), **pieds(0.040, 0.05, 8)),
        marche=_("touriste", "penduG", "penduD", torse=(5, 0, 0), tete=(-5, 0, 0)),
        parle=_("touriste", base, "parleD", "parleG", tete=(-3, 6, 4)),
        parle2=_("touriste", base, "ouvreD", "ouvreG", torse=(2, 0, 0), tete=(-7, -6, -5)),
        salut=_("touriste", base, "salutD", "penduG", torse=(2, 0, -3), tete=(-6, 0, 7)),
    )


def _retraite():
    from retraite import JOINTES
    base = dict(JOINTES, torse=(7, 0, 0), tete=(1, 0, 0), hanche=(0, -0.012, -0.006), **pieds(0.006, 0.02, 5))
    return dict(
        debout=base,
        observe=dict(base, torse=(12, 0, 0), tete=(-9, 5, 6), hanche=(0, -0.016, -0.026)),
        marche=dict(JOINTES, torse=(9, 0, 0), tete=(-2, 0, 0)),
        parle=dict(base, tete=(5, 6, 4)),
        parle2=dict(base, tete=(-4, -6, -5), torse=(5, 0, 0)),
        salut=dict(base, torse=(16, 0, 0), tete=(7, 0, 5), hanche=(0, -0.012, -0.028)),
    )


def _etudiante():
    from etudiante import CARNET, SANGLE
    droit = {k: v for k, v in CARNET.items() if k.endswith("D")}
    base = dict(bassin=(0, 5, 5), torse=(-3, -8, -8), tete=(3, 6, 6), hanche=(0.030, -0.008, 0.012), appuiG=(-0.012, -0.015, 0, 4, 0), appuiD=(-0.040, 0.085, 0, -16, 0))
    return dict(
        debout=dict(base, **CARNET),
        observe=_("etudiante", base, droit, "pensifG", tete=(-4, 4, -6)),
        marche=_("etudiante", droit, SANGLE, torse=(1, 0, 0), tete=(1, 0, 0)),
        parle=_("etudiante", base, droit, "parleG", tete=(1, 2, 5)),
        parle2=_("etudiante", base, droit, "ouvreG", tete=(-3, 6, -5)),
        salut=_("etudiante", base, droit, "salutG", tete=(-3, 0, 8)),
    )


def _parent():
    from parent import CAFE, DEBOUT, PLAQUEE
    droit = {k: v for k, v in CAFE.items() if k.endswith("D")}
    base = DEBOUT
    return dict(
        debout=dict(base, **CAFE),
        observe=_("parent", base, CAFE, "boireD", torse=(3, 0, 1), tete=(-10, 0, 2)),
        montre=_("parent", base, droit, "montreG", torse=(6, 3, 2), tete=(6, 4, 5), poche=PLAQUEE),
        marche=_("parent", droit, "penduG", torse=(9, 0, 0), tete=(-1, 0, 0), poche=PLAQUEE),
        parle=_("parent", base, droit, "parleG", tete=(0, 0, 3), poche=PLAQUEE),
        parle2=_("parent", base, droit, "ouvreG", tete=(-5, 5, -5), poche=PLAQUEE),
        salut=_("parent", base, droit, "salutG", torse=(1, 0, 0), tete=(-3, 0, 7), poche=PLAQUEE),
    )


def _enfant():
    from enfant import POINTE
    sangle = {k: v for k, v in POINTE.items() if k.endswith("G")}
    base = dict(torse=(-3, 0, 0), tete=(-6, 0, 0), hanche=(0, -0.004, 0), **pieds(0.012, 0.0, 6))
    return dict(
        debout=_("enfant", base, sangle, "penduD", tete=(-8, 0, 5)),
        observe=dict(base, **POINTE, bassin=(0, 6, 0), hanche=(0, -0.010, 0.012), appuiG=(0.02, -0.01, 0, 10, 0), appuiD=(-0.01, 0.045, 0, -8, 0)),
        marche=_("enfant", "penduG", "penduD", torse=(4, 0, 0), tete=(-5, 0, 0)),
        parle=_("enfant", base, sangle, "parleD", tete=(-9, 0, 6)),
        parle2=_("enfant", base, "ouvreG", "ouvreD", tete=(-12, 0, -6)),
        salut=_("enfant", base, sangle, "salutD", torse=(-3, 0, -4), tete=(-9, 0, 9)),
    )


def _createur():
    from createur import ACCUEIL
    droit = {k: v for k, v in ACCUEIL.items() if k.endswith("D")}
    pince = dict(brasD=(0.9, 21.4, 11.7), avantD=(-57.7, -5.4, 0.0), mainD=(-26.7, -5.0, 8.6))      # pose.atteindre : la poinçonneuse prête à servir, devant la hanche, tête vers le visiteur
    base = dict(bassin=(0, -4, -3), torse=(-2, 5, 4), tete=(-1, -3, 4), hanche=(-0.018, -0.006, 0.0), appuiG=(0.026, 0.060, 0, 14, 0), appuiD=(0.004, -0.018, 0, -8, 0))
    return dict(
        debout=dict(base, **ACCUEIL),
        observe=_("createur", base, pince, "pensifG", tete=(-5, 4, -6)),
        marche=_("createur", "penduG", "penduD", torse=(2, 0, 0), tete=(-2, 0, 0)),
        parle=_("createur", base, droit, "parleG", tete=(-3, 0, 4)),
        parle2=_("createur", base, droit, "ouvreG", tete=(-6, 5, -5)),
        salut=_("createur", base, droit, "salutG", torse=(-2, 0, -3), tete=(-5, 0, 8)),
    )


POSTURES = dict(critique=_critique(), touriste=_touriste(), retraite=_retraite(), etudiante=_etudiante(), parent=_parent(), enfant=_enfant(), createur=_createur())

# Façon de marcher. `foulee` : demi-pas, en part de la jambe ; `leve` : hauteur du pied ; `rebond`, `roulis`, `lacet`, `buste` : bassin et
# épaules ; `balance` : bras gauche et droit, en degrés (0 : la main tient quelque chose) ; `vitesse` : allure par rapport à la moyenne.
ALLURES = dict(
    critique=dict(foulee=0.36, leve=0.10, rebond=0.012, roulis=2.0, lacet=6, buste=8, balance=(3, 17), tete=1.5, vitesse=0.92),
    touriste=dict(foulee=0.44, leve=0.17, rebond=0.040, roulis=4.5, lacet=8, buste=12, balance=(27, 27), tete=3, vitesse=1.05),
    retraite=dict(foulee=0.24, leve=0.08, rebond=0.010, roulis=4.0, lacet=5, buste=6, balance=(0, 0), tete=3.5, vitesse=0.66),
    etudiante=dict(foulee=0.36, leve=0.12, rebond=0.022, roulis=4.5, lacet=8, buste=10, balance=(3, 4), tete=2.5, vitesse=1.0),
    parent=dict(foulee=0.32, leve=0.09, rebond=0.014, roulis=3.0, lacet=5, buste=6, balance=(18, 2), tete=3, vitesse=0.88),
    enfant=dict(foulee=0.52, leve=0.26, rebond=0.070, roulis=6.0, lacet=11, buste=15, balance=(40, 40), tete=5, vitesse=1.15),
    createur=dict(foulee=0.37, leve=0.12, rebond=0.020, roulis=3.0, lacet=7, buste=9, balance=(21, 12), tete=2, vitesse=1.0),
)


def a_l_echelle(posture, e):
    """Les longueurs suivent la taille de la silhouette, pas les angles."""
    r = {}
    for k, v in posture.items():
        n = 3 if k == "hanche" or k.startswith("appui") else 0
        r[k] = [round(float(x) * (e if i < n else 1), 4 if i < n else 2) for i, x in enumerate(v)]
    return r
