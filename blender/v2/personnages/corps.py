"""Ce que partagent les corps : squelette, poids, manches, jambes, chaussures, boutons, poches, mailles tricotées."""
import numpy as np

import formes as f
import leger
from anatomie import main
from atelier import melanger, sculpter
from formes import boite, creux, cylindre, demi_espace, doux, ell, inter, libre, loft, miroir, moins, repere, rides, rot, somme, tore, tube, union, unite

OS = ["bassin", "torse", "tete", "brasG", "avantG", "mainG", "brasD", "avantD", "mainD", "cuisseG", "jambeG", "piedG", "cuisseD", "jambeD", "piedD",
      "machoire", "oeilG", "oeilD", "paupiereG", "paupiereD", "sourcilG", "sourcilD", "pan", "meche", "poche"]
PARENT = dict(bassin=None, torse="bassin", tete="torse", brasG="torse", avantG="brasG", mainG="avantG", brasD="torse", avantD="brasD", mainD="avantD",
              cuisseG="bassin", jambeG="cuisseG", piedG="jambeG", cuisseD="bassin", jambeD="cuisseD", piedD="jambeD",
              machoire="tete", oeilG="tete", oeilD="tete", paupiereG="tete", paupiereD="tete", sourcilG="tete", sourcilD="tete", pan="torse", meche="tete", poche="cuisseG")


def squelette(bassin, taille, cou, epaule, hanche, genou, cheville, bras=0.27, avant=0.25, ecart=24, flexion=40, devant=8):
    """
    Positions des articulations. Le bras est modelé à demi plié, écarté du corps : la peau se déforme ainsi aussi peu bras ballants
    que main levée. `ecart`, `devant`, `flexion` en degrés.
    """
    j = dict(bassin=(0, 0, bassin), torse=(0, 0, taille), tete=cou, pan=(0.10, 0.09, epaule[2] + 0.03))
    for s, c in ((1, "G"), (-1, "D")):
        e = np.array([s * epaule[0], epaule[1], epaule[2]])
        a, d = np.radians(ecart), np.radians(devant)
        u = np.array([s * np.sin(a), -np.cos(a) * np.sin(d), -np.cos(a) * np.cos(d)])
        co = e + u * bras
        v = rot("x", -flexion) @ u                                                      # l'avant-bras part vers l'avant
        j["bras" + c], j["avant" + c], j["main" + c] = e, co, co + v * avant
        for n, p in (("cuisse", hanche), ("jambe", genou), ("pied", cheville)):
            j[n + c] = np.array([s * p[0], p[1], p[2]])
    return {k: np.asarray(v, float) for k, v in j.items()}


# --- poids ------------------------------------------------------------------

def _le_long(v, a, b):
    u = np.asarray(b, float) - a
    L = np.linalg.norm(u)
    return (v - a) @ (u / L), L


def poids_bras(j, c, haut=0.35):
    """Manche ou bras nu : épaule, coude, poignet."""
    def w(v):
        s, L = _le_long(v, j["bras" + c], j["avant" + c])
        u1, u2 = unite(j["avant" + c] - j["bras" + c]), unite(j["main" + c] - j["avant" + c])
        t = (v - j["avant" + c]) @ unite(u1 + u2)                                       # plan bissecteur du coude
        av = doux(-0.040, 0.040, t)
        ma = doux(-0.012, 0.030, (v - j["main" + c]) @ u2)
        to = haut * doux(0.015, -0.055, s)
        return {"torse": to, "bras" + c: (1 - av) * (1 - to), "avant" + c: av * (1 - ma), "main" + c: av * ma}
    return w


def poids_poignet(j, c):
    """Peau de la main : le bout d'avant-bras reste dans la manche quand le poignet plie."""
    u = unite(j["main" + c] - j["avant" + c])

    def w(v):
        t = doux(-0.030, 0.008, (v - j["main" + c]) @ u)
        return {"avant" + c: 1 - t, "main" + c: t}
    return w


def poids_avant_bras(j, c):
    """Avant-bras nu et main d'un seul tenant : le coude d'une manche, le poignet d'une main."""
    bras, poignet = poids_bras(j, c), poids_poignet(j, c)

    def w(v):
        r, p = bras(v), poignet(v)
        q = r["avant" + c] + r["main" + c]
        return {**r, "avant" + c: q * p["avant" + c], "main" + c: q * p["main" + c]}
    return w


def poids_jambes(j, mou=0.09, entre=None):
    """Bassin et deux jambes d'un seul tenant. `entre` : hauteur de l'entrejambe, sous laquelle chaque face intérieure ne suit que sa jambe."""
    def w(v):
        l = 0.030 if entre is None else 0.001 + 0.029 * doux(entre - 0.010, entre + 0.050, v[:, 2])
        g = doux(-1, 1, v[:, 0] / l)
        r = {}
        cu = doux(j["cuisseG"][2] + 0.015, j["cuisseG"][2] - mou, v[:, 2])
        for c, k in (("G", g), ("D", 1 - g)):
            ge = doux(j["jambe" + c][2] + 0.045, j["jambe" + c][2] - 0.045, v[:, 2])
            pi = doux(j["pied" + c][2] + 0.03, j["pied" + c][2] - 0.02, v[:, 2])
            r["cuisse" + c] = cu * k * (1 - ge)
            r["jambe" + c] = cu * k * ge * (1 - pi)
            r["pied" + c] = cu * k * ge * pi
        r["bassin"] = 1 - cu
        return r
    return w


def poids_cheville(j):
    """Cheville et chaussette : prises dans la chaussure, elles suivent le pied et ne rejoignent la jambe qu'au-dessus du col."""
    def w(v):
        r = {}
        for c, k in (("G", v[:, 0] > 0), ("D", v[:, 0] <= 0)):
            z = j["pied" + c][2]
            pi = doux(z + 0.055, z + 0.012, v[:, 2])
            r["pied" + c], r["jambe" + c] = k * pi, k * (1 - pi)
        return r
    return w


def poids_tronc(j, bas=-0.05, haut=0.10):
    def w(v):
        t = doux(j["torse"][2] + bas, j["torse"][2] + haut, v[:, 2])
        return {"bassin": 1 - t, "torse": t}
    return w


def poids_jupe(j, force=0.6, z0=None, z1=None):
    """Pan de manteau : tient à la taille, suit en partie la jambe du même côté."""
    z0 = j["bassin"][2] if z0 is None else z0
    z1 = j["jambeG"][2] if z1 is None else z1

    def w(v):
        t = doux(j["torse"][2] - 0.05, j["torse"][2] + 0.10, v[:, 2])
        s = force * doux(z0, z1, v[:, 2])
        g = doux(-0.05, 0.05, v[:, 0])
        return {"torse": t, "bassin": (1 - t) * (1 - s), "cuisseG": (1 - t) * s * g, "cuisseD": (1 - t) * s * (1 - g)}
    return w


def poids_pan(z0, z1, os="pan", tient="torse"):
    return lambda v: (lambda t: {tient: 1 - t, os: t})(doux(z0, z1, v[:, 2]))


# --- pièces communes --------------------------------------------------------

def manche(j, c, r, plis=1.0, col=0.0):
    """Manche : `r` = rayons épaule, haut du bras, coude, avant-bras, poignet."""
    e, co, m = j["bras" + c], j["avant" + c], j["main" + c]
    u2 = unite(m - co)
    pts = [e, e + (co - e) * 0.5, co, co + (m - co) * 0.5, m]
    g = tube(pts, r, n=17)
    s = 1 if c == "G" else -1
    creuxc = unite((e - co) / np.linalg.norm(e - co) + (m - co) / np.linalg.norm(m - co))
    axe = unite(m - e)
    fr = [rides(co + creuxc * r[2] * 0.6, axe, 0.085, 0.0075 * plis, 0.030, sens=creuxc), rides(e - np.array([s * 0.01, 0, 0.055]), unite(co - e), 0.07, 0.0045 * plis, 0.034),
          rides(m - u2 * 0.035, u2, 0.05, 0.0035 * plis, 0.026)]
    g = f.relief(g, somme(*fr))
    bout = demi_espace(m + u2 * col, u2)
    f.ourlet(m + u2 * col, u2)
    return inter(g, bout, k=0.004)


def jambes(j, r, bas, taille=None, expo=2.2, plis=1.0, k=0.03, pli=0.0, tasse=1.0):
    """Pantalon : bassin en loft (`taille`) et deux tubes ; `r` = rayons hanche, mi-cuisse, genou, mollet, cheville ; `bas` : z de l'ourlet ; `tasse` : plis du bas."""
    h, g, p = j["cuisseG"], j["jambeG"], j["piedG"]
    pts = [h + [0, 0, 0.02], (h + g) / 2, g, (g + p) / 2 + [0, 0.008, 0], [p[0], p[1], bas - 0.03]]
    l = tube(pts, r, n=17)
    ge = [rides(g + [0, 0.02, 0.0], (0, 0.3, 1), 0.075, 0.0055 * plis, 0.030, sens=(0, 1, 0)), rides(g + [0, -0.03, -0.02], (0, 0, 1), 0.06, 0.003 * plis, 0.034),
          rides([p[0], p[1], bas + 0.025], (0, 0, 1), 0.075, 0.0060 * plis * tasse, 0.030), rides([h[0] * 0.4, h[1] - 0.05, h[2] - 0.05], (0.5, 0, 1), 0.07, 0.0055 * plis, 0.030)]
    l = f.relief(l, somme(*ge, *([creux([(g[0], -0.2, h[2]), (g[0], -0.2, bas)], 0.004, -pli, fin=None)] if pli else [])))
    l = inter(l, demi_espace((0, 0, bas), (0, 0, -1)), k=0.004)
    for s in (1, -1):
        f.ourlet((s * p[0], p[1], bas), (0, 0, -1), 0.016, 0.17)
    # un jour entre les jambes : soudées au modelage, elles tireraient un voile en s'écartant
    l = moins(miroir(l), boite((0, 0, h[2] / 2), (JOUR, 0.5, h[2] / 2), rond=0.002), k=0.006)
    if taille:
        l = union(l, loft(taille, expo=expo, rond=0.01), k=k)
    return l


JOUR = 0.005                                                                              # demi-largeur du jour entre deux jambes qui se touchent


def entrejambe(forme, j):
    """Hauteur où les deux jambes d'un pantalon se séparent."""
    z = np.linspace(j["cuisseG"][2], j["piedG"][2], 240)
    P = np.zeros((len(z), 3), f.F)
    P[:, 2] = z
    d = f.evaluer(forme, P) > 0
    return float(z[np.argmax(d)]) if d.any() else float(z[-1])


def sous(bas, haut, z, jeu):
    """Pantalon rentré sous l'ourlet d'un haut : au-dessus de `z`, il reste à `jeu` de la surface du vêtement et ne le traverse plus."""
    return inter(bas, union(f.gonfler(haut, -jeu), demi_espace((0, 0, z), (0, 0, 1)), k=0.012), k=0.004)


def bouton(p, n, r=0.011, e=0.0042, trous=4):
    """Bouton à rebord, quatre trous."""
    n = unite(n)
    R = repere(n)
    g = union(cylindre(p - n * e, p + n * e, r, rond=0.0018), k=0)
    g = moins(g, ell(p + n * (e + r * 0.55), (r * 0.80, r * 0.80, r * 0.62), R), k=0.001)
    if trous:
        for a in range(trous):
            q = p + R[:, 0] * r * 0.26 * np.cos(a * np.pi / 2 + 0.78) + R[:, 1] * r * 0.26 * np.sin(a * np.pi / 2 + 0.78)
            g = moins(g, cylindre(q - n * e, q + n * e * 2, r * 0.13, rond=0.0004), k=0.0006)
    return g


def sur(forme, x, z, devant=True):
    """Point de la surface en (x, z), vu de face ou de dos, et sa normale."""
    from formes import poser
    if devant:
        return poser(forme, x, z)
    p, n = poser(f.Forme(lambda P: forme(P * np.array([1, -1, 1], f.F))), x, z)
    return p * [1, -1, 1], n * [1, -1, 1]


def cotes(axe, pas, prof, centre=(0, 0, 0), net=0.8):
    """Côtes de tricot perpendiculaires à `axe`."""
    a = f.vec(unite(axe))
    c = f.vec(centre)
    return lambda P: f.F(prof) * (np.abs(np.sin((P - c) @ a * np.pi / pas)) ** net - 0.6)


def cotes_tour(nb, prof, centre=(0, 0), net=0.8):
    """Côtes verticales, réparties autour du corps."""
    def fn(P):
        a = np.arctan2(P[:, 0] - centre[0], -(P[:, 1] - centre[1]))
        return f.F(prof) * (np.abs(np.sin(a * nb / 2)) ** net - 0.6)
    return fn


def des_pieds(v):
    """Chaque chaussure suit son pied."""
    return {"piedG": (v[:, 0] > 0) * 1.0, "piedD": (v[:, 0] <= 0) * 1.0}


def talon(j, L, ouvre):
    """Talon et axes d'une chaussure ouverte de `ouvre` degrés autour de la cheville : la jambe descend au milieu du col."""
    R = rot("z", ouvre)
    return np.array([j["piedG"][0], j["piedG"][1], 0.0]) + R @ np.array([0, 0.25 * L, 0]), R


def basket(j, L, l, h, sem=0.040, ouvre=16, couleurs=("#E9E2D6", "#E9E2D6", "#5B5A5E"), peindre=None, lacets="#D8D2C8", rangs=5, budget=1500, col=0.58, gros=1.0, onde=0.05, crans=0.0, finition="tissu", semelle_="plastique"):
    """
    Grosse chaussure de sport : tige bombée, semelle épaisse débordante, languette et lacets. L, l, h : longueur, largeur, hauteur ;
    `ouvre` : degrés d'ouverture des pointes ; `gros` : carrure du col ; `onde` : vague du bord de la semelle. `peindre(o, n, c)` reçoit des
    coordonnées réduites : x de -1 à 1, y de 0 (talon) à 1 (pointe), z de 0 à 1.
    """
    tal, R = talon(j, L, ouvre)

    def q(x, y, z):
        return tal + R @ np.array([x * l / 2, -y * L, z * h])

    k = lambda a, b: (a * l / 2, b * h)
    # l'empeigne et la semelle finissent par la même demi-ellipse, la semelle dépassant d'un centimètre tout autour : un bout rond, pas un bec
    nez = 0.40 * l
    fo = tube([q(0, 0.10, 0.40), q(0, 0.30, 0.44), q(0.02, 0.55, 0.40), q(0.05, 0.76, 0.31), q(0.04, 0.86, 0.27)], [k(0.74, 0.44), k(0.84, 0.46), k(0.96, 0.40), k(1.0, 0.33), k(0.98, 0.29)], n=17, bout=(min(0.74 * l / 2, 0.44 * h), nez))
    tige = tube([q(0, 0.27, 0.45), q(0, 0.245, 0.80), q(0, 0.23, 1.0)], [(0.76 * gros * l / 2, 0.24 * L), (0.72 * gros * l / 2, 0.218 * L), (0.76 * gros * l / 2, 0.230 * L)], n=9, haut=R @ np.array([0, 1, 0]), bout=0.012)
    langue = tube([q(0, 0.60, 0.70), q(0, 0.50, 0.88), q(0, 0.42, 1.08), q(0, 0.40, 1.20)], [(0.40 * l / 2, 0.010), (0.44 * l / 2, 0.012), (0.46 * l / 2, 0.012), (0.44 * l / 2, 0.009)], n=11, haut=R @ np.array([0, -1, 0.8]))
    trou = tube([q(0, 0.26, 0.86), q(0, 0.235, 1.30)], [(col * gros * l / 2, 0.165 * L), (col * gros * l / 2 * 1.06, 0.185 * L)], n=5, haut=R @ np.array([0, 1, 0]))
    dessus = union(moins(union(fo, tige, k=0.03), trou, k=0.006), langue, k=0.004)
    dessus = inter(dessus, demi_espace((0, 0, sem * 0.42), (0, 0, -1)), k=0.004)               # la tige plonge dans la semelle
    pied = tube([q(0, 0.10, 0.2), q(0, 0.35, 0.2), q(0.02, 0.60, 0.2), q(0.05, 0.77, 0.2), q(0.04, 0.86, 0.2)], [k(0.90, 0.6), k(0.92, 0.6), k(1.07, 0.6), k(1.10, 0.6), k(1.08, 0.6)], n=17, bout=(min(0.90 * l / 2, 0.6 * h), nez + 0.010))
    bord = lambda P: sem * (1.0 + onde * np.sin((P[:, 1]) * 6.28 / (L * 0.42)))
    semelle = inter(pied, libre(lambda P: P[:, 2] - bord(P)), libre(lambda P: _releve(P, tal, R, L) - P[:, 2]), k=0.008)
    dessous = lambda P: _releve(P, tal, R, L)
    galette = leger.galette(semelle, q(0.02, 0.50, 0), R @ np.array([l / 2, 0, 0]), R @ np.array([0, -L / 2, 0]), dessous, bord)
    if crans:
        def dents(P):
            y = -((P - f.vec(tal)) @ f.vec(R[:, 1])) / L
            return -crans * (np.cos(y * 6.2832 * 11) > 0.2) * (P[:, 2] < sem * 0.36)
        semelle = f.relief(semelle, dents)
    lac = []                                                                               # (points, section, anneaux du maillage léger)
    for i in range(rangs):
        t = i / max(1, rangs - 1)
        y, z = 0.68 - 0.24 * t, 0.735 + 0.27 * t
        lac.append(([q(-0.46, y + 0.02, z - 0.13), q(-0.2, y - 0.01, z + 0.035), q(0.2, y - 0.01, z + 0.035), q(0.46, y + 0.02, z - 0.13)], [(0.0052, 0.0042)] * 4, 5))
    c0 = q(0, 0.43, 1.03)
    for s in (1, -1):
        lac.append(([c0, c0 + R @ np.array([s * 0.028, -0.022, 0.012]), c0 + R @ np.array([s * 0.050, -0.018, -0.010]), c0 + R @ np.array([s * 0.030, -0.012, -0.012]), c0], 0.0040, 8))
        lac.append(([c0, c0 + R @ np.array([s * 0.020, -0.034, -0.012]), c0 + R @ np.array([s * 0.034, -0.046, -0.040])], 0.0038, 4))

    def peinture(v, n, c):
        s = np.where(v[:, 0] >= 0, 1.0, -1.0)
        w = v * np.stack([s, np.ones_like(s), np.ones_like(s)], 1)
        o = (w - tal) @ R
        o = np.stack([o[:, 0] / (l / 2), -o[:, 1] / L, o[:, 2] / h], 1)
        return peindre(o, n, c) if peindre else c

    b = ((-0.36, tal[1] - L * 1.15, -0.004), (0.36, tal[1] + 0.06, h * 1.5))
    P = [sculpter("chaussures", miroir(dessus), 0.0030, couleurs[0], finition, os=des_pieds, budget=budget, bornes=b, peindre=peinture),
         sculpter("semelles", miroir(semelle), 0.0030, couleurs[1], semelle_, os=des_pieds, bas=leger.miroir(galette), bornes=b, peindre=lambda v, n, c: melanger(peinture(v, n, c), couleurs[2], doux(sem * 0.42, sem * 0.36, v[:, 2])))]
    if lacets:
        P.append(sculpter("lacets", miroir(union(*(tube(p, r) for p, r, _ in lac), k=0.001)), 0.0018, lacets, "tissu", os=des_pieds, bornes=b, dense=0.6,
                          bas=leger.miroir(leger.joindre(*(leger.tuyau(p, r, n, 5) for p, r, n in lac)))))
    return P


def derby(j, L, l, h, ouvre=12, cuir="#4B2A1B", semelle_="#2A1810", lacets="#24140D", rangs=4, budget=1400):
    """
    Chaussure de ville lacée : tige en cuir lisse, garants cousus par-dessus l'empeigne, bout droit piqué, semelle mince et talon à part.
    Mêmes cotes que `basket` ; `rangs` : paires d'œillets.
    """
    tal, R = talon(j, L, ouvre)

    def q(x, y, z):
        return tal + R @ np.array([x * l / 2, -y * L, z * h])

    k = lambda a, b: (a * l / 2, b * h)
    en_y = lambda P: -((P - f.vec(tal)) @ f.vec(R[:, 1])) / f.F(L)
    en_x = lambda P: ((P - f.vec(tal)) @ f.vec(R[:, 0])) / f.F(l / 2)
    cale, mince, nez = 0.022, 0.012, 0.42 * l                                              # hauteur du talon, épaisseur de la semelle, longueur du bout

    def dessous(P):
        y = en_y(P)
        return cale * doux(0.58, 0.30, y) + 0.07 * L * np.clip(y - 0.74, 0, 1) ** 1.6

    dessus = lambda P: dessous(P) + mince
    fo = tube([q(0, 0.09, 0.44), q(0, 0.30, 0.50), q(0.02, 0.55, 0.42), q(0.05, 0.75, 0.31), q(0.04, 0.86, 0.27)], [k(0.66, 0.40), k(0.74, 0.44), k(0.89, 0.38), k(0.93, 0.30), k(0.91, 0.26)], n=17, bout=(min(0.66 * l / 2, 0.40 * h), nez))
    col = tube([q(0, 0.25, 0.50), q(0, 0.235, 0.80), q(0, 0.225, 0.98)], [(0.68 * l / 2, 0.215 * L), (0.62 * l / 2, 0.200 * L), (0.64 * l / 2, 0.208 * L)], n=9, haut=R @ np.array([0, 1, 0]), bout=0.008)
    trou = tube([q(0, 0.25, 0.84), q(0, 0.23, 1.30)], [(0.53 * l / 2, 0.165 * L), (0.56 * l / 2, 0.180 * L)], n=5, haut=R @ np.array([0, 1, 0]))
    tige = inter(moins(union(fo, col, k=0.028), trou, k=0.005), libre(lambda P: dessous(P) + mince * 0.5 - P[:, 2]), k=0.003)

    def coutures(P):
        x, y = np.abs(en_x(P)), en_y(P)
        bord = np.minimum((0.625 - 0.11 * x * x - y) * L, np.where(y > 0.34, (x - 0.12 - 0.22 * np.maximum(0.60 - y, 0)) * l / 2, 1.0))
        r = 0.0024 * doux(-0.0010, 0.0014, bord) - 0.0008 * np.exp(-((bord - 0.0052) / 0.0011) ** 2)      # garants, et leur piqûre
        return r - 0.0013 * np.exp(-(((y - 0.80) * L) / 0.0016) ** 2)                                 # bout droit

    tige = f.relief(tige, coutures)
    pied = tube([q(0, 0.09, 0.2), q(0, 0.30, 0.2), q(0.02, 0.56, 0.2), q(0.05, 0.76, 0.2), q(0.04, 0.86, 0.2)], [k(0.77, 0.7), k(0.81, 0.7), k(0.96, 0.7), k(1.00, 0.7), k(0.98, 0.7)], n=17, bout=(min(0.66 * l / 2, 0.40 * h) + 0.008, nez + 0.007))
    semelle = inter(pied, libre(lambda P: P[:, 2] - dessus(P)), libre(lambda P: dessous(P) - P[:, 2]), k=0.003)
    bloc = inter(f.gonfler(pied, -0.002), libre(lambda P: (en_y(P) - 0.29) * L), libre(lambda P: P[:, 2] - dessous(P) - 0.003), demi_espace((0, 0, 0), (0, 0, -1)), k=0.002)
    axes = lambda y: (R @ np.array([l / 2, 0, 0]), R @ np.array([0, -y * L, 0]))
    leger_ = leger.joindre(leger.galette(semelle, q(0.02, 0.50, 0), *axes(0.5), dessous, dessus), leger.galette(bloc, q(0, 0.16, 0), *axes(0.16), lambda P: np.zeros(len(P)), dessous, m=16))
    lac, trous = [], []
    for i in range(rangs):
        y = 0.590 - 0.215 * i / max(1, rangs - 1)
        x = 0.24 + 0.05 * i / max(1, rangs - 1)
        p = f.coller(tige, [q(-x, y, 0.84), q(-x * 0.4, y + 0.004, 0.90), q(x * 0.4, y + 0.004, 0.90), q(x, y, 0.84)], [0.0006, 0.0034, 0.0034, 0.0006])
        trous += [p[0], p[-1]]
        lac.append((p, [(0.0034, 0.0026)] * 4, 5))
    c0 = f.coller(tige, [q(0, 0.36, 1.02)], 0.004)[0]
    for s in (1, -1):
        lac.append(([c0, c0 + R @ np.array([s * 0.024, -0.016, 0.007]), c0 + R @ np.array([s * 0.040, -0.020, -0.012]), c0 + R @ np.array([s * 0.022, -0.012, -0.007]), c0], 0.0027, 8))
        lac.append(([c0, c0 + R @ np.array([s * 0.015, -0.028, -0.006]), c0 + R @ np.array([s * 0.024, -0.044, -0.022])], 0.0026, 4))

    def peinture(v, n, c):
        s = np.where(v[:, 0] >= 0, 1.0, -1.0)
        w = v * np.stack([s, np.ones_like(s), np.ones_like(s)], 1)
        c = melanger(c, "#7A4A2E", doux(0.35, 0.8, w[:, 2] / h) * doux(0.70, 0.95, en_y(w)) * 0.45)        # le bout, lustré, prend la lumière
        c = c * (1 - 0.35 * np.exp(-(((en_y(w) - 0.80) * L) / 0.0022) ** 2))[:, None]
        for p in trous:
            d = np.linalg.norm(w - p, axis=1)
            c = melanger(c, "#9A7C4C", doux(0.0062, 0.0052, d) * 0.9)
            c = melanger(c, "#120A06", doux(0.0036, 0.0028, d))
        return c

    b = ((-0.36, tal[1] - L * 1.15, -0.004), (0.36, tal[1] + 0.06, h * 1.6))
    return [sculpter("chaussures", miroir(tige), 0.0026, cuir, "cuir", os=des_pieds, budget=budget, bornes=b, peindre=peinture),
            sculpter("semelles", miroir(union(semelle, bloc, k=0.001)), 0.0026, semelle_, "cuir", os=des_pieds, bas=leger.miroir(leger_), bornes=b, peindre=lambda v, n, c: melanger(c, "#120C09", doux(0.004, 0.001, v[:, 2]))),
            sculpter("lacets", miroir(union(*(tube(p, r) for p, r, _ in lac), k=0.0008)), 0.0014, lacets, "tissu", os=des_pieds, bornes=b, dense=0.6, bas=leger.miroir(leger.joindre(*(leger.tuyau(p, r, n, 5) for p, r, n in lac))))]


def _releve(P, tal, R, L):
    """Semelle qui se relève à la pointe et un peu au talon."""
    y = -((P - f.vec(tal)) @ f.vec(R[:, 1])) / L
    return 0.10 * L * np.clip(y - 0.72, 0, 1) ** 1.6 + 0.12 * L * np.clip(0.06 - y, 0, 1) ** 1.4


def chaussettes(j, r, haut, bas, serre=0.75, couleur="#EFE6DA", nb=26):
    """Chaussettes à bord côtelé, resserrées de `serre` à la cheville pour entrer dans la chaussure."""
    x, y = j["piedG"][0], j["piedG"][1]
    zs = np.array([bas, bas + (haut - bas) * 0.35, haut - 0.030, haut - 0.008])
    rs = r * np.array([serre, serre + (1 - serre) * 0.45, 1.0, 1.0])
    c = tube([(x, y, z) for z in zs], rs, n=9)
    c = f.relief(c, somme(cotes_tour(nb, 0.0022, (x, y)), rides((x, y, bas + (haut - bas) * 0.45), (0, 0, 1), 0.05, 0.0035, 0.022)))
    bord = tore((x, y, haut - 0.013), r, (0.0065, 0.014))
    profil = [(rs[0], zs[0]), (rs[1], zs[1]), (rs[1] * 0.5 + r * 0.5, (zs[1] + zs[2]) / 2), (r, zs[2]), (r + 0.0055, haut - 0.022), (r + 0.0055, haut - 0.006), (r + 0.001, haut), (r - 0.012, haut - 0.004)]
    return sculpter("chaussettes", miroir(union(c, bord, k=0.004)), 0.0030, couleur, "laine", os=poids_cheville(j), dense=0.7, bas=leger.miroir(leger.tour((x, y), profil, 16)))


def corde(pts, r, couleur, nom="corde", os="torse", budget=160, finition="tissu"):
    return sculpter(nom, tube(pts, r), max(0.0012, r * 0.5), couleur, finition, os=os, budget=budget, dense=0.5)
