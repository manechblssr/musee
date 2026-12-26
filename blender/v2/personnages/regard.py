"""
L'œil et ce qui l'entoure. La peau passe sur le globe et s'ouvre selon un contour dessiné pour chaque personne ; la paupière du
haut est une pièce à part, qui glisse sous le pli quand elle cligne ; la cornée bombe à peine devant l'iris.

Ce sont des yeux de dessin animé sur des visages de dessin animé : un ovale simple, pareil des deux côtés, un grand iris que la
paupière du haut coupe toujours, aucun détail d'anatomie (ni caroncule, ni bord humide). Une mimique se joue avec les sourcils et la
hauteur des paupières, jamais avec deux yeux de tailles différentes : c'est ce qui rendait les premiers visages inquiétants.

Le contour se donne vu de face, en rayons de globe : x va du nez (négatif) à la tempe (positif), z monte. Il est décrit dans
g["regard"], le plus souvent avec `ovale` ; `D` y porte ce qui change pour l'œil droit :

    nez, tempe        les deux coins (x, z)
    haut, bas         points du bord de chaque paupière entre les coins, du nez à la tempe
    pli               hauteur du pli au-dessus du bord : au nez, au milieu, à la tempe. À zéro, la peau couvre la paupière jusqu'au
                      bord (pas de pli visible) ; négatif, elle retombe dessus
    chair             épaisseur de peau au-dessus et au-dessous de l'ouverture
    fond              creux de l'orbite entre l'arcade et la paupière
    taille            grosseur du globe
    trait             (couleur, épaisseur) : ligne des cils au bord de la paupière du haut ; sans couleur, un brun tiré de la peau
    epais, mince      épaisseur de la paupière mobile devant la cornée, puis vers les coins
    ourlet            épaisseur de peau laissée au bord du pli, par-dessus la paupière : fermée, celle-ci affleure au lieu de sortir d'une fente
"""
import numpy as np

import formes as f
from atelier import Piece, melanger
from formes import creux, doux, ell, libre, moins, rot



def ovale(large=0.80, haut=0.44, bas=0.42, incline=0.0, cime=0.0, milieu=0.02, plat=(2.0, 2.0), coin=0.60):
    """
    Une ouverture ronde et simple. `large` : demi-largeur ; `haut`, `bas` : hauteur de chaque bord au plus loin (un `haut` petit : la
    paupière pèse ; un `bas` petit : la joue pousse) ; `incline` : la tempe plus haute que le nez ; `cime` : le sommet glisse vers la
    tempe ; `plat` : au-dessus de 2, le bord du haut, puis du bas, s'aplatit ; `coin` : 0.5 pour des coins tout ronds, plus pour les effiler.
    """
    t = -np.cos(np.linspace(0, np.pi, 13))
    x, u = milieu + large * t, np.clip(t - cime * (1 - t * t), -1, 1)
    h, b = (s * e * (1 - np.abs(u) ** p) ** coin + incline * t for s, e, p in ((1, haut, plat[0]), (-1, bas, plat[1])))
    return dict(nez=(x[0], h[0]), tempe=(x[-1], h[-1]), haut=list(zip(x[1:-1], h[1:-1])), bas=list(zip(x[1:-1], b[1:-1])))


DEFAUT = dict(
    **ovale(), pli=(0.02, 0.07, 0.05), chair=(0.205, 0.125), fond=0.08, taille=1.0, epais=0.082, mince=0.034, ourlet=0.080, raccord=0.50, bord=0.42, trait=(None, 0.060),
)
JEU = 0.020                                                                # entre la paupière mobile et la peau qui la couvre
_X = np.linspace(-0.985, 0.985, 395)


class Ouverture:
    """Contour d'un œil. `s` : +1 pour l'œil gauche du personnage, -1 pour le droit."""

    def __init__(self, g, s):
        k = {**DEFAUT, **g.get("regard", {})}
        k = {**k, **(k.pop("D", None) or {} if s < 0 else {})}
        k.pop("D", None)
        self.k, self.s = k, s
        ex, ey, ez, er = g["oeil"]
        self.c, self.r = np.array([s * ex, ey, ez], float), er * k["taille"]
        n, t = np.array(k["nez"], float), np.array(k["tempe"], float)
        self.nez, self.tempe = n, t
        zh, zb = (self._bord([n, *map(np.array, k[c]), t], sens) for c, sens in (("haut", -1), ("bas", 1)))
        dedans = np.clip((_X - n[0]) / (t[0] - n[0]), 0, 1)
        dp = np.interp(dedans, np.linspace(0, 1, 25), f.courbe(np.array(k["pli"], float), 25)[:, 0])
        # hors des coins, le pli rejoint le bord : l'ouverture se referme
        ecart = np.maximum(np.maximum(n[0] - _X, _X - t[0]), 0)
        dp = np.where(ecart > 0, np.minimum(dp, 0) * np.exp(-ecart / 0.05), dp * np.clip(np.minimum(dedans, 1 - dedans) / 0.06, 0, 1))
        self.zh, self.zb = zh, zb
        self.ah, self.ab, self.ap = (self._angle(z) for z in (zh, zb, np.maximum(zh + dp, zb - 0.02)))
        # au-delà des coins, la chair suit la hauteur du coin : sans quoi les bords, qui s'y croisent, y feraient un crochet
        dans = np.flatnonzero(ecart <= 0)
        self.mp, self.mb = (np.interp(_X, _X[dans], a[dans]) for a in (self.ap, self.ab))
        self.lh, self.lb, self.lp = (1 / np.sqrt(1 + self._pente(a) ** 2) for a in (self.ah, self.ab, self.ap))

    @staticmethod
    def _bord(pts, sens):
        """Hauteur du bord pour chaque x. Au-delà des coins, les deux bords se croisent."""
        c = f.courbe(np.array(pts), 161)
        z = np.interp(_X, np.maximum.accumulate(c[:, 0]), c[:, 1])
        d = np.maximum(np.maximum(c[0, 0] - _X, _X - c[-1, 0]), 0)
        return z + sens * (1.6 * d + 5.0 * d * d)

    @staticmethod
    def _angle(z):
        return np.arcsin(np.clip(z / np.sqrt(1 - _X ** 2), -0.999, 0.999))

    @staticmethod
    def _pente(a):
        """Pente d'un bord, adoucie près des coins : l'ovale y tombe à pic, et la distance mesurée en travers creuserait un pli au-dessus."""
        p = np.clip(np.gradient(a, _X) * (1 - _X ** 2), -1.2, 1.2)
        return np.convolve(np.pad(p, 8, mode="edge"), np.full(17, 1 / 17), "valid")

    def lire(self, P):
        """Coordonnées sur le globe : distance au centre (en rayons), x, inclinaison (0 devant, positive vers le haut)."""
        q = np.asarray(P, float) - self.c
        rho = np.sqrt(np.einsum("ij,ij->i", q, q)) + 1e-9
        return rho / self.r, np.clip(self.s * q[:, 0] / rho, -0.985, 0.985), np.arctan2(q[:, 2], -q[:, 1])

    def ecarts(self, P):
        """Mètres au-dessus du bord haut, au-dessus du pli, au-dessous du bord bas ; négatif dans l'ouverture."""
        rho, x, a = self.lire(P)
        l = rho * self.r * np.sqrt(1 - x * x)
        i = lambda t: np.interp(x, _X, t)
        # vers les pôles x = ±1 les angles se resserrent : passé un coin, c'est la distance au coin qui compte
        hors = np.maximum(x - self.tempe[0], self.nez[0] - x) * rho * self.r * 1.3
        # l'ouverture se referme loin du globe, sinon elle entaille l'arête du nez
        loin = np.maximum(rho - 1.30, 0) * self.r * 0.45 + np.maximum(rho - 1.24, 0) * self.r * 1.15 * doux(-0.40, -0.75, x)
        return (a - i(self.ah)) * l * i(self.lh), np.maximum((a - i(self.ap)) * l * i(self.lp), hors) + loin, np.maximum((i(self.ab) - a) * l * i(self.lb), hors) + loin, rho, x, a

    def portee(self, x):
        """1 entre les coins ; la paupière mobile et son logement s'amincissent au-delà."""
        return doux(self.nez[0] - 0.13, self.nez[0] - 0.01, x) * doux(self.tempe[0] + 0.11, self.tempe[0] + 0.01, x)

    def coque(self, x):
        """Épaisseur de la paupière mobile : pleine là où la cornée peut passer dessous, amincie vers les coins."""
        k = self.k
        return (k["mince"] + (k["epais"] - k["mince"]) * doux(0.84, 0.44, np.abs(x))) * self.portee(x)

    def fermeture(self):
        """Degrés dont la paupière doit descendre pour rejoindre celle du bas."""
        m = (_X > self.nez[0]) & (_X < self.tempe[0])
        return float(np.degrees((self.ah - self.ab)[m].max())) + 2.0

    def face(self, x, z):
        """Point du contour (en rayons, vu de face) → (x, z) du visage, pour y poser un pli."""
        return self.c[0] + self.s * np.asarray(x) * self.r, self.c[2] + np.asarray(z) * self.r

    def suivre(self, bord, distance, x0=-0.7, x1=0.8, n=7, courbure=0.0):
        """Ligne parallèle à un bord, à `distance` rayons (positif : vers l'extérieur de l'œil), en points (x, z) du visage."""
        x = np.linspace(x0, x1, n)
        z, sens = (self.zh, 1) if bord == "haut" else (self.zb, -1)
        c = np.interp(x, _X, z) + sens * (distance + courbure * (1 - ((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2))
        return list(zip(*self.face(x, c)))


def ouvertures(g):
    return Ouverture(g, 1), Ouverture(g, -1)


def envelopper(corps, g):
    """Passe la peau sur les globes."""
    for o in ouvertures(g):
        k, r, c, s = o.k, o.r, o.c, o.s
        if k["fond"]:
            corps = moins(corps, ell(c + [s * 0.02 * r, -0.70 * r, 0.42 * r], (1.02 * r, 0.62 * r * (0.7 + k["fond"]), 0.62 * r)), k=0.75 * r)
        eh, eb = k["chair"]

        def masse(P, o=o, eh=eh, eb=eb):
            rho, x, a = o.lire(P)
            i = lambda t: np.interp(x, _X, t)
            da = a - i(o.mp)
            haut = eh * (1 - 0.20 * doux(0.15, 1.1, da))
            haut = haut + np.minimum(o.coque(x) + JEU + o.k["ourlet"] - haut, 0) * np.exp(-(np.maximum(da, 0) / 0.22) ** 2) * doux(o.tempe[0] + 0.03, o.tempe[0] - 0.13, x) * doux(o.nez[0] - 0.03, o.nez[0] + 0.13, x)
            bas = np.maximum(eb * (1 - 0.75 * doux(0.10, 0.95, i(o.mb) - a)), 0.075)
            # près des coins les angles se resserrent : le passage du haut au bas s'étale d'autant, sans quoi il casse l'arête du nez
            large = 0.12 / np.maximum(np.sqrt(1 - x * x), 0.24)
            m = doux(-1.0, 1.0, (a - (i(o.mp) + i(o.mb)) / 2) / large)
            # passé les coins, la chair du haut et celle du bas se fondent : une marche filerait en arête vers la tempe
            w = doux(max(o.nez[0] - 0.14, -0.95), o.nez[0] + 0.10, x) * doux(min(o.tempe[0] + 0.16, 0.985), o.tempe[0] - 0.05, x)
            return (rho - 1 - (bas * (1 - m) + haut * m) * w - (eh + eb) / 2 * (1 - w)) * o.r

        corps = f.union(corps, libre(masse, c, r * 1.25), k=k["raccord"] * r)
    return corps


def percer(corps, g):
    """Ouvre la peau et creuse le logement de la paupière mobile."""
    for o in ouvertures(g):
        r, c = o.r, o.c

        def trou(P, o=o):
            _, p, b, rho, _, a = o.ecarts(P)
            return np.where(np.abs(a) < 2.2, np.maximum(p, b), 0.3 * o.r * rho)

        def logement(P, o=o):
            rho, x, a = o.lire(P)
            i = lambda t: np.interp(x, _X, t)
            m = doux(-0.10, 0.10, a - (i(o.mp) + i(o.mb)) / 2)
            return (rho - 1.010 - o.coque(x) * m - (JEU - 0.004) * m * o.portee(x)) * o.r

        corps = moins(corps, libre(trou, c, r * 1.9), k=0.095 * r)
        corps = moins(corps, libre(logement, c, r * 1.2), k=0.030 * r)
    return corps


def garder(g):
    """Où laisser des triangles : les bords de l'ouverture, et un peu moins jusqu'aux plis des paupières."""
    O = ouvertures(g)

    def w(v):
        r = np.zeros(len(v))
        for o in O:
            _, p, b, rho, _, _ = o.ecarts(v)
            pres = (rho < 1.34) * (v[:, 1] < o.c[1] + 0.35 * o.r)
            d = np.maximum(p, b) / o.r
            r = np.maximum(r, np.maximum(0.95 * np.exp(-(d / 0.13) ** 2), 0.60 * np.exp(-(d / 0.36) ** 2)) * pres)
        return r

    return w


def autour(g, s, bord, distance, x0, x1, larg, prof, courbure=0.0, fin=(0.25, 0.25)):
    """Pli (ou bourrelet, si `prof` est négatif) parallèle au bord d'une paupière, à `distance` rayons de globe. `s` : +1 à sa gauche, -1 à sa droite."""
    o = Ouverture(g, s)
    x, z = np.array(o.suivre(bord, distance, x0, x1, courbure=courbure)).T
    y = o.c[1] - np.sqrt(np.maximum((1.2 * o.r) ** 2 - (x - o.c[0]) ** 2 - (z - o.c[2]) ** 2, (0.3 * o.r) ** 2))
    return creux(np.stack([x, y, z], 1), larg, prof, fin)


# --- paupière mobile --------------------------------------------------------

def _paupiere(o, nx, na):
    """Coque qui part de l'intérieur, arrondit le bord et remonte sous le pli. Rangée par rangée, du nez à la tempe."""
    x = np.clip(np.linspace(o.nez[0] - 0.12, o.tempe[0] + 0.10, nx), -0.97, 0.97)
    e = o.coque(x)
    ah = np.interp(x, _X, o.ah)
    # fermée, la paupière doit encore passer sous le pli, si haut soit-il
    dans = (_X > o.nez[0]) & (_X < o.tempe[0])
    haut = np.radians(o.fermeture() + 10) + max(float((o.ap - o.ah)[dans].max()), np.radians(6))
    prof = [(1.012, 0.075), (1.012, 0.020)]                                # (rayon, angle au-dessus du bord)
    for q in np.linspace(0, np.pi, na)[1:-1]:                               # bord arrondi
        prof.append((1.012 + e * (0.5 - 0.5 * np.cos(q)), 0.020 - 0.032 * np.sin(q) + 0.012 * (1 - np.cos(q))))
    prof.append((1.012 + e, 0.085))
    for q in np.linspace(0, 1, max(3, na))[1:]:
        prof.append((1.012 + e, 0.085 + (haut - 0.085) * q ** 1.3))
    V = []
    for rho, da in prof:
        a = ah + da
        l = np.sqrt(1 - x * x)
        V.append(np.stack([o.s * x, -l * np.cos(a), l * np.sin(a)], 1) * np.reshape(rho, (-1, 1)) * o.r)
    V = np.array(V)
    p, n = V.shape[:2]
    i, j = np.meshgrid(np.arange(p - 1), np.arange(n - 1), indexing="ij")
    q = (i * n + j).ravel()
    t = np.concatenate([np.stack([q, q + 1, q + n + 1], 1), np.stack([q, q + n + 1, q + n], 1)])
    if o.s < 0:
        t = t[:, ::-1]
    return V.reshape(-1, 3) + o.c, t


def paupieres(g, peau, sang, rougir):
    """Une pièce par paupière du haut : elle cligne."""
    P = []
    for o, nom in zip(ouvertures(g), "GD"):
        v, t = _paupiere(o, 90, 22)
        k, base = o.k, f.lineaire(peau)

        def peindre(v, n, c, o=o, k=k):
            h, _, _, rho, x, _ = o.ecarts(v)
            h = h / o.r
            c = rougir(c, 0.03 + 0.16 * np.exp(-(h / 0.10) ** 2), sang)
            c = c * (1 - (1 - k["bord"]) * doux(0.075, 0.025, h))[:, None]                    # le bord, où s'enracinent les cils, est plus sombre
            if k["trait"]:                                                                    # les cils : fins au nez, plus denses vers la tempe
                teinte, large = k["trait"]
                large = large * np.interp(x, [o.nez[0], 0.1, o.tempe[0]], [0.35, 0.85, 1.25])
                m = doux(large * 1.25, large * 0.62, h)
                c = melanger(c, teinte, m * 0.95) if teinte else melanger(c, base * 0.10 + 0.004, m * 0.80)
            return c

        p = Piece("paupiere" + nom, v, t, peindre(v, f.normales(v, t), np.tile(base, (len(v), 1))), "peau", os="paupiere" + nom, peindre=peindre, base=base, budget=180, dense=1.6, tete=True, rugueux=lambda v, n: np.full(len(v), 0.48))
        p.bas = _paupiere(o, 13, 6)
        p.loin = _paupiere(o, 7, 3)
        P.append(p)
    return P


# --- globe ------------------------------------------------------------------

def R_regard(vers):
    return rot("z", vers[0]) @ rot("x", vers[1])


def globe(lat, nl, r, R, ri=None, bombe=0.0):
    """Sphère dont le pôle est la pupille : l'iris reste rond même avec peu de triangles. `bombe` : relief de la cornée, sur `ri` degrés."""
    h = lambda a: r * (1 + bombe * max(0.0, 1 - (a / ri) ** 2) ** 1.6 if bombe else 1.0)
    v = [np.array([0, -h(0.0), 0.0])]
    for d in lat:
        a = np.radians(d)
        for j in range(nl):
            b = 2 * np.pi * j / nl
            v.append(np.array([np.sin(a) * np.cos(b), -np.cos(a), np.sin(a) * np.sin(b)]) * h(d))
    t = [(0, 1 + j, 1 + (j + 1) % nl) for j in range(nl)]
    for i in range(len(lat) - 1):
        for j in range(nl):
            a0, a1 = 1 + i * nl + j, 1 + i * nl + (j + 1) % nl
            t += [(a0, a1 + nl, a1), (a0, a0 + nl, a1 + nl)]
    return np.array(v) @ R.T, np.array(t)


def _reflet(o, R, ri, bombe):
    """
    Où la verrière se reflète : inclinaison de la surface (0 à 1 pour 0 à 60°) juste sous la paupière du haut, au plus loin aux
    deux tiers de l'iris. Le site s'en sert pour poser le reflet ; sans cela, il passerait derrière les paupières lourdes.
    """
    p = -R[:, 1]                                                                    # direction de la pupille
    x = np.clip(o.s * p[0], -0.8, 0.8)
    a = min(np.interp(x, _X, o.ah) - 0.13, np.arcsin(np.clip(p[2], -1, 1)) + 0.62 * np.radians(ri))
    a = max(a, 0.03)
    u = min(a / np.radians(ri), 1.0)
    pente = bombe * 1.6 * (1 - u * u) ** 0.6 * 2 * u / np.radians(ri)                # la cornée bombe : sa surface s'incline plus vite
    return float(np.clip((a + np.arctan(pente)) / np.radians(60), 0.05, 1.0))


def yeux(g, iris="#5A3A22", vers=(0, 0), t_iris=0.58, blanc="#F1EBE1", pupille=0.54, converge=3, anneau=0.30, lueur=0.6, bombe=0.050, arc=None, D=None):
    """
    Les deux globes. `vers` : regard au repos (vers sa gauche, vers le haut), en degrés ; `t_iris` : rayon de l'iris, en rayons de
    globe ; `anneau` : part de l'iris qui fonce doucement vers son bord ; `lueur` : clarté du bas de l'iris, opposé à la verrière ;
    `arc` : (teinte, force) de l'anneau pâle que l'âge dépose au bord de la cornée ; `D` : ce qui change à droite.
    """
    P = []
    for o, nom in zip(ouvertures(g), "GD"):
        k = dict(iris=iris, vers=vers, t_iris=t_iris, blanc=blanc, pupille=pupille, converge=converge, anneau=anneau, lueur=lueur, arc=arc)
        if o.s < 0 and D:
            k.update(D)
        R = R_regard((k["vers"][0] - o.s * k["converge"], k["vers"][1]))
        ri = float(np.degrees(np.arcsin(k["t_iris"])))
        d = dict(k, c=o.c, r=o.r, R=R, ri=ri, cote=o.s, reflet=_reflet(o, R, ri, bombe))
        v, t = globe(np.linspace(1.2, 112, 84), 96, o.r, R, ri, bombe)
        x = Piece("oeil" + nom, v + o.c, t, teinte_oeil(d, v / np.linalg.norm(v, axis=1, keepdims=True)), "oeil", os="oeil" + nom, dense=3.0, tete=True)
        vb, tb = globe([ri * 0.28, ri * 0.55, ri * 0.80, ri * 1.02, 48, 64, 84, 110], 26, o.r, R, ri, bombe)
        x.bas = (vb + o.c, tb)
        x.oeil = d
        P.append(x)
    return P


def teinte_oeil(o, D):
    """Couleur du globe pour des directions unitaires D (depuis le centre). Le reflet n'est pas peint : le site le calcule dans la salle."""
    d = D @ o["R"]                                                                   # repère du regard : -Y devant
    s = np.where(d[:, 1] < 0, np.hypot(d[:, 0], d[:, 2]), 1.0)
    ri = np.sin(np.radians(o["ri"]))
    u = s / ri
    c = np.tile(f.lineaire(o["blanc"]), (len(D), 1))
    c = melanger(c, "#D9BFB0", doux(0.74, 1.0, s) * 0.40)                             # l'œil tourne : son bord se réchauffe
    ir = f.lineaire(o["iris"])
    x, z = d[:, 0] / ri, d[:, 2] / ri
    # deux tons fondus : sombre sous la paupière, clair en bas, là où la lumière de la verrière ressort
    q = doux(0.45, -0.75, z + 0.25 * x * x) * o["lueur"]
    disque = ir[None] * (0.62 + 1.05 * q)[:, None] + 0.030 * q[:, None]
    disque = melanger(disque, ir * 0.30, doux(1 - o["anneau"], 1.04, u) * 0.80)
    if o.get("arc"):
        disque = melanger(disque, o["arc"][0], doux(0.74, 0.88, u) * (1 - doux(0.92, 0.99, u)) * o["arc"][1])
    disque = melanger(disque, "#120C0A", 1 - doux(o["pupille"] - 0.07, o["pupille"] + 0.07, u))
    m = (1 - doux(0.965, 1.035, u))[:, None]
    return c * (1 - m) + disque * m
