"""
Matières de la version 2 : textures raccordables calculées en numpy, dans les teintes du nuancier.

Deux images par matière, au lieu de trois :
    <nom>_c.webp   couleur (sRGB)
    <nom>_nr.webp  relief et rugosité : rouge et vert = normale, bleu = rugosité

    python -I blender/v2/matieres.py [nom …]
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(os.path.dirname(os.path.dirname(ICI)), "assets", "textures", "v2")


def rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float64) / 255


def bruit(n, graine, ex=2.0, f0=1.0, f1=None, etire=(1, 1)):
    """Bruit fractal périodique : spectre en 1/f^ex, borné entre les fréquences f0 et f1. Résultat centré, écart-type 1."""
    r = np.random.default_rng(graine)
    fy = np.fft.fftfreq(n)[:, None] * n * etire[1]
    fx = np.fft.rfftfreq(n)[None, :] * n * etire[0]
    f = np.sqrt(fx * fx + fy * fy)
    a = np.where(f >= f0, 1 / np.maximum(f, 1e-9) ** (ex / 2), 0)
    if f1:
        a *= np.exp(-(f / f1) ** 4)
    s = a * np.exp(2j * math.pi * r.random(f.shape))
    x = np.fft.irfft2(s, s=(n, n))
    return (x - x.mean()) / (x.std() + 1e-12)


def lisse(a, s):
    return ndi.gaussian_filter(a, s, mode="wrap")


def tordre(a, dx, dy):
    n = a.shape[0]
    y, x = np.mgrid[0:n, 0:n].astype(np.float64)
    return ndi.map_coordinates(a, [(y + dy) % n, (x + dx) % n], order=1, mode="wrap")


def marche(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def teinte(a, b, t):
    return a[None, None] * (1 - t[..., None]) + b[None, None] * t[..., None]


def ecrire(nom, couleur, hauteur, rugosite, metres, force=1.0, qualite=(84, 88), taille=None):
    """`hauteur` en mètres : la pente réelle donne la normale, donc le relief reste juste à toute échelle."""
    n = couleur.shape[0]
    pas = metres / n
    gx = (np.roll(hauteur, -1, 1) - np.roll(hauteur, 1, 1)) / (2 * pas) * force
    gy = (np.roll(hauteur, 1, 0) - np.roll(hauteur, -1, 0)) / (2 * pas) * force
    k = 1 / np.sqrt(gx * gx + gy * gy + 1)
    nr = np.stack([-gx * k * 0.5 + 0.5, -gy * k * 0.5 + 0.5, np.clip(rugosite, 0.02, 1)], -1)
    os.makedirs(SORTIE, exist_ok=True)
    for suf, im, q in (("c", couleur, qualite[0]), ("nr", nr, qualite[1])):
        p = Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8))
        if taille:
            p = p.resize((taille, taille), Image.LANCZOS)
        p.save(os.path.join(SORTIE, f"{nom}_{suf}.webp"), quality=q, method=6)
    moyenne = couleur.reshape(-1, 3)
    lin = np.where(moyenne <= 0.04045, moyenne / 12.92, ((moyenne + 0.055) / 1.055) ** 2.4).mean(0)
    return dict(metres=metres, moyenne=[round(float(v), 4) for v in lin])


# --- Bois ------------------------------------------------------------------------------------------

def bois(nom, clair, fonce, metres, graine, axe="x", contraste=1.0, vernis=0.36, n=1024):
    """Fil du bois : cernes étirés dans le sens de la lame, pores courts, reflets de maille discrets."""
    e = (9.0, 1.0)  # le long de x, le motif varie neuf fois plus lentement
    fond = bruit(n, graine, 2.6, 1, 40, e)
    ondul = bruit(n, graine + 1, 3.0, 1, 10, (3, 1)) * 9
    y = np.mgrid[0:n, 0:n][0].astype(np.float64)
    cernes = 0.5 + 0.5 * np.sin(2 * math.pi * (y * 14 / n) + ondul * 0.55 + fond * 0.9)
    cernes = cernes ** 1.8
    fil = bruit(n, graine + 2, 1.1, 24, 420, (26, 1))
    pores = marche(1.35, 2.3, bruit(n, graine + 3, 0.4, 60, 500, (20, 1)))
    t = np.clip(0.42 + 0.15 * fond + contraste * (0.24 * (cernes - 0.4)) + 0.07 * fil + 0.30 * pores, 0, 1)
    c = teinte(rgb(clair), rgb(fonce), t)
    c *= (1 + 0.025 * bruit(n, graine + 4, 2.4, 1, 6))[..., None]
    h = -0.00006 * cernes * contraste - 0.00012 * pores + 0.00002 * fil
    r = vernis + 0.05 * cernes + 0.22 * pores + 0.025 * bruit(n, graine + 5, 1.8, 2, 60)
    if axe == "y":
        c, h, r = c.transpose(1, 0, 2), h.T, r.T
    return ecrire(nom, c, h, r, metres)


# --- Damas -----------------------------------------------------------------------------------------

def _motif_damas(n):
    """Lé de damas : mailles en ogive, et dans chaque maille une grenade ouverte sur une palmette à pétales
    ronds, posée sur deux volutes. Motif en quinconce : deux grenades par raccord."""
    S = 4
    W = n * S
    im = Image.new("L", (W, W), 0)
    d = ImageDraw.Draw(im)

    def P(x, y):
        return (x * W, y * W)

    def tige(pts, w, f=255):
        q = [P(*p) for p in pts]
        d.line(q, fill=f, width=max(1, int(w * W)), joint="curve")
        r = w * W / 2
        for x, y in (q[0], q[-1]):
            d.ellipse((x - r, y - r, x + r, y + r), fill=f)

    def petale(cx, cy, a, L, l, creux=0.62):
        """Pétale étroit à la base, rond au bout ; un cœur évidé, puis un filet, comme un point de damas."""
        for k, f in ((1.0, 255), (creux, 0), (creux * 0.62, 255)):
            if k <= 0:
                continue
            droite, gauche = [], []
            for i in range(49):
                t = i / 48
                w = 0.5 * l * k * math.sin(math.pi * t ** 1.75) ** 0.62
                u = L * (0.5 + (t - 0.5) * (1 if k == 1 else 0.74 * k + 0.2)) + (0 if k == 1 else L * 0.06)
                droite.append((u, w))
                gauche.append((u, -w))
            pts = [P(cx + u * math.sin(a) + v * math.cos(a), cy - u * math.cos(a) + v * math.sin(a)) for u, v in droite + gauche[::-1]]
            d.polygon(pts, fill=f)

    def oeuf(cx, cy, r, f, pointe=0.24):
        pts = []
        for i in range(96):
            a = 2 * math.pi * i / 96
            q = r * (1 + pointe * max(0, math.sin(a)) ** 3)
            pts.append(P(cx + q * math.cos(a), cy - q * 1.2 * math.sin(a)))
        d.polygon(pts, fill=f)

    def palmette(cx, cy):
        # volutes et tige, sous la grenade
        for s in (1, -1):
            pts = []
            for i in range(70):
                t = i / 69
                an = -2.2 + 6.6 * t
                rr = 0.070 * (1 - 0.80 * t)
                pts.append((cx + s * (0.092 + rr * math.cos(an)), cy + 0.262 - rr * math.sin(an)))
            tige([(cx, cy + 0.150), (cx + s * 0.018, cy + 0.255)] + pts, 0.0125)
            petale(cx + s * 0.012, cy + 0.215, s * 2.62, 0.170, 0.050)
        tige([(cx, cy + 0.10), (cx, cy + 0.395)], 0.0125)
        petale(cx, cy + 0.27, math.pi, 0.150, 0.052)
        # éventail : pétales longs en haut, courts vers la tige, tenus dans l'ogive
        for i in range(5, -1, -1):
            for s in ((1, -1) if i else (1,)):
                a = s * i * 0.405
                L = 0.372 * (1 - 0.072 * i)
                petale(cx + 0.052 * math.sin(a), cy + 0.030 - 0.052 * math.cos(a), a, L - 0.052, 0.118 - 0.004 * i)
        # grenade, son treillis de grains et sa couronne
        for r, f in ((0.118, 0), (0.106, 255), (0.090, 0), (0.079, 255)):
            oeuf(cx, cy + 0.035, r, f)
        for i in range(-4, 5):
            for j in range(-5, 6):
                x, y = i * 0.0180 + (j % 2) * 0.0090, j * 0.0165
                if (x / 0.064) ** 2 + (y / 0.078) ** 2 < 1:
                    r = 0.0048
                    d.ellipse((*P(cx + x - r, cy + 0.032 + y - r), *P(cx + x + r, cy + 0.032 + y + r)), fill=0)

    for ox, oy in ((0.5, 0.5), (0, 0)):
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                palmette(ox + dx, oy + dy - 0.015)
    # rubans : deux courbes en S qui enferment chaque palmette et se nouent entre elles
    for w, f in ((0.046, 0), (0.030, 255), (0.013, 0), (0.0045, 255)):
        for s in (1, -1):
            for dx in (-1, 0, 1):
                q = []
                for i in range(301):
                    t = i / 300 * 1.2 - 0.1
                    q.append(P(0.5 + dx + s * 0.25 * (1 - math.cos(2 * math.pi * t)), t))
                d.line(q, fill=f, width=max(1, int(w * W)), joint="curve")
    for ox, oy in ((0.5, 0), (0, 0.5)):
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for r, f in ((0.036, 0), (0.029, 255), (0.016, 0), (0.009, 255)):
                    x, y = ox + dx, oy + dy
                    d.ellipse((*P(x - r, y - r), *P(x + r, y + r)), fill=f)
    im = im.filter(ImageFilter.GaussianBlur(S * 0.6)).resize((n, n), Image.LANCZOS)
    return np.asarray(im, np.float64) / 255


def damas(n=1024):
    m = _motif_damas(n)
    metres = 0.92
    y, x = np.mgrid[0:n, 0:n]
    # armure : satin (chaîne) dans le motif, taffetas (trame) dans le fond
    chaine = 0.5 + 0.5 * np.cos(2 * math.pi * x * 230 / n)
    trame = 0.5 + 0.5 * np.cos(2 * math.pi * y * 230 / n)
    fil = m * chaine + (1 - m) * trame
    slub = bruit(n, 31, 1.4, 6, 300, (14, 1)) * (1 - m) + bruit(n, 32, 1.4, 6, 300, (1, 14)) * m
    fond, relief = rgb("#641A2A"), rgb("#772235")
    c = teinte(fond, relief, np.clip(m * 0.92, 0, 1))
    c *= (1 + 0.045 * slub + 0.05 * (fil - 0.5) + 0.02 * bruit(n, 33, 2.6, 1, 5))[..., None]
    bord = lisse(m, 2.2)
    h = 0.00022 * bord + 0.000022 * fil
    r = 0.80 - 0.26 * m + 0.05 * slub * 0.5 + 0.05 * (fil - 0.5)
    return ecrire("M_RedWall", c, h, r, metres, qualite=(86, 86))


# --- Pierres et enduits ------------------------------------------------------------------------------

def marbre(nom, base, voile, veine, metres, graine, force=1.0, n=1024, poli=0.16):
    a = bruit(n, graine, 2.7, 1, 90)
    dx, dy = bruit(n, graine + 1, 2.8, 1, 30) * 46, bruit(n, graine + 2, 2.8, 1, 30) * 46
    crete = np.zeros((n, n))
    for k, (f, w, g) in enumerate(((5, 0.050, 1.0), (10, 0.032, 0.55), (21, 0.026, 0.32))):
        b0 = tordre(bruit(n, graine + 5 + k, 2.2, 1, f), dx, dy)
        masque = marche(-0.2, 1.1, bruit(n, graine + 20 + k, 2.4, 1, 5))
        crete += g * np.exp(-(np.abs(b0) / w) ** 1.1) * masque
    crete = np.clip(crete * force, 0, 1)
    nuage = marche(-1.4, 1.6, a)
    c = teinte(rgb(base), rgb(voile), nuage * 0.75)
    c = c * (1 - 0.72 * crete[..., None]) + rgb(veine)[None, None] * 0.72 * crete[..., None]
    c *= (1 + 0.010 * bruit(n, graine + 9, 0.8, 40, 400))[..., None]
    r = poli + 0.05 * crete + 0.03 * bruit(n, graine + 10, 1.6, 2, 80) * 0.6
    return ecrire(nom, c, -0.00003 * crete, r, metres)


def pierre(n=1024):
    """Pierre de taille blonde : lits discrets, coquilles et pores."""
    metres = 2.4
    a, b0 = bruit(n, 51, 2.5, 1, 60), bruit(n, 52, 2.2, 2, 120, (3, 1))
    pores = marche(1.7, 2.9, bruit(n, 53, 0.6, 50, 420))
    grain = bruit(n, 54, 0.5, 80, 500)
    c = teinte(rgb("#EDE3D0"), rgb("#DCCDB3"), np.clip(0.42 + 0.17 * a + 0.13 * b0, 0, 1))
    c *= (1 + 0.016 * grain - 0.10 * pores)[..., None]
    h = 0.00025 * lisse(a, 3) + 0.00010 * grain * 0.5 - 0.0007 * pores
    return ecrire("M_Stone", c, h, 0.80 + 0.05 * b0 * 0.5 + 0.08 * pores, metres)


def enduit(nom, clair, sombre, metres, graine, amplitude=0.00018, n=1024, taille=None, rug=0.88):
    a = bruit(n, graine, 2.6, 1, 40)
    taloche = bruit(n, graine + 1, 1.7, 4, 90, (2.4, 1)) + bruit(n, graine + 2, 1.7, 4, 90, (1, 2.4))
    grain = bruit(n, graine + 3, 0.5, 90, 460)
    c = teinte(rgb(clair), rgb(sombre), np.clip(0.4 + 0.16 * a + 0.06 * taloche, 0, 1))
    c *= (1 + 0.008 * grain)[..., None]
    h = amplitude * (0.7 * taloche + 0.35 * grain)
    return ecrire(nom, c, h, rug + 0.02 * taloche, metres, taille=taille)


def beton(n=1024):
    """Sol de béton ciré brun chaud : nuages larges, agrégats fins, lustre inégal. Presque pas de relief."""
    metres = 3.2
    a, b0 = bruit(n, 71, 2.9, 1, 50), bruit(n, 72, 1.8, 3, 160)
    ag = marche(1.8, 2.6, bruit(n, 73, 0.3, 90, 480))
    t = np.clip(0.45 + 0.20 * a + 0.07 * b0, 0, 1)
    c = teinte(rgb("#574840"), rgb("#43362F"), t)
    c = c * (1 - 0.35 * ag[..., None]) + rgb("#8A7768")[None, None] * 0.35 * ag[..., None]
    r = 0.34 + 0.08 * a * 0.6 + 0.035 * b0
    return ecrire("M_Concrete", c, 0.00002 * b0, r, metres, qualite=(84, 82))


def cuir(n=512):
    metres = 0.30
    r = np.random.default_rng(81)
    p = r.random((2600, 2)) * n
    q = np.concatenate([p + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    from scipy.spatial import cKDTree
    y, x = np.mgrid[0:n, 0:n]
    d, _ = cKDTree(q).query(np.stack([y.ravel(), x.ravel()], -1), k=2)
    f = np.clip((d[:, 1] - d[:, 0]).reshape(n, n) / 4.2, 0, 1)
    a = bruit(n, 82, 2.4, 1, 20)
    c = teinte(rgb("#3E1D22"), rgb("#5A2C31"), np.clip(0.30 + 0.45 * f + 0.12 * a, 0, 1))
    return ecrire("M_Leather", c, 0.00016 * f, 0.56 - 0.12 * f + 0.03 * a, metres)


def faience(n=1024):
    """Faïence de métro : carreaux 15 × 7,5 cm posés en coupe de pierre, biseau et émail crème."""
    metres = 0.60
    nx, ny = 4, 8
    y, x = np.mgrid[0:n, 0:n].astype(np.float64) / n
    ry = y * ny
    rang = np.floor(ry).astype(int)
    rx = x * nx + 0.5 * (rang % 2)
    col = np.floor(rx).astype(int) % nx
    u, v = (rx % 1) * 0.15, (ry % 1) * 0.075
    d = np.minimum(np.minimum(u, 0.15 - u), np.minimum(v, 0.075 - v))
    joint = 0.0013
    j = marche(joint * 0.75, joint * 1.3, d)
    bis = marche(joint, 0.0085, d)
    r = np.random.default_rng(91)
    var = r.normal(0, 1, (ny, nx))[rang % ny, col]
    var2 = r.normal(0, 1, (ny, nx))[rang % ny, col]
    email = bruit(n, 92, 2.2, 3, 60)
    c = teinte(rgb("#F3ECDD"), rgb("#E6DAC3"), np.clip(0.38 + 0.18 * var + 0.06 * email, 0, 1))
    c = c * j[..., None] + rgb("#B9A98F")[None, None] * (1 - j[..., None])
    h = 0.0026 * bis + 0.00005 * email + 0.00004 * var2 * (u - 0.075) / 0.075
    return ecrire("M_Faience", c, h, 0.13 + 0.62 * (1 - j) + 0.03 * email * 0.6, metres, force=0.75)


def carreau_sol(n=512):
    a, b0 = bruit(n, 95, 2.4, 1, 40), bruit(n, 96, 1.0, 20, 200)
    c = teinte(rgb("#EADFCE"), rgb("#DCCEB8"), np.clip(0.42 + 0.16 * a + 0.05 * b0, 0, 1))
    return ecrire("M_TileFloor", c, 0.00003 * a, 0.30 + 0.05 * a * 0.6, 1.2)


def velours(n=512):
    a, b0 = bruit(n, 97, 1.8, 3, 80, (1, 3)), bruit(n, 98, 0.5, 60, 250)
    c = teinte(rgb("#5E1827"), rgb("#7A2436"), np.clip(0.45 + 0.16 * a + 0.10 * b0, 0, 1))
    return ecrire("M_Velvet", c, 0.00012 * b0 + 0.0001 * a, 0.90 + 0.03 * a, 0.5)


def or_(n=512):
    """Dorure à la feuille : raccords de feuilles, usure légère, assiette rouge à peine visible."""
    y, x = np.mgrid[0:n, 0:n] / n
    r = np.random.default_rng(99)
    f = r.normal(0, 1, (6, 6))[(y * 6).astype(int) % 6, (x * 6).astype(int) % 6]
    a = bruit(n, 100, 2.2, 2, 60)
    use = marche(1.5, 2.6, bruit(n, 102, 1.6, 4, 120))
    c = teinte(rgb("#CFA850"), rgb("#B98F3A"), np.clip(0.42 + 0.10 * f + 0.14 * a, 0, 1))
    c = c * (1 - 0.25 * use[..., None]) + rgb("#7A4A2C")[None, None] * 0.25 * use[..., None]
    # sans relief : à cette échelle il tombait sous le pas du codage 8 bits et tachait la dorure de plaques sombres
    return ecrire("M_Gold", c, 0.0 * a, 0.34 + 0.012 * f + 0.012 * a + 0.12 * use, 0.8)


def pave(n=1024):
    a, g = bruit(n, 111, 2.3, 1, 90), bruit(n, 112, 0.5, 70, 480)
    p = marche(1.6, 2.8, bruit(n, 113, 0.8, 30, 300))
    c = teinte(rgb("#E2D6C1"), rgb("#CDBDA3"), np.clip(0.44 + 0.18 * a, 0, 1)) * (1 + 0.03 * g - 0.12 * p)[..., None]
    return ecrire("M_Paving", c, 0.0002 * a + 0.0002 * g - 0.0007 * p, 0.84 + 0.04 * a, 2.4)


def herbe(n=512):
    a, g = bruit(n, 121, 2.0, 2, 60), bruit(n, 122, 0.8, 20, 250, (1, 2.4))
    c = teinte(rgb("#5F7E48"), rgb("#48663A"), np.clip(0.45 + 0.17 * a + 0.16 * g, 0, 1))
    return ecrire("M_Grass", c, 0.004 * g * 0.4, 0.92 + 0.02 * a, 2.0, force=0.35)


def feuillage(n=512):
    """Touffes de petites feuilles : assez de relief pour casser la silhouette des buissons taillés."""
    r = np.random.default_rng(131)
    from scipy.spatial import cKDTree
    m = 1500
    p = r.random((m, 2)) * n
    q = np.concatenate([p + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    val = np.tile(r.random(m), 9)
    y, x = np.mgrid[0:n, 0:n]
    dx, dy = bruit(n, 132, 1.8, 4, 60) * 5, bruit(n, 133, 1.8, 4, 60) * 5
    pts = np.stack([(y + dy).ravel(), (x + dx).ravel()], -1)
    d, i = cKDTree(q).query(pts, k=2)
    f = np.clip((d[:, 1] - d[:, 0]).reshape(n, n) / 6.5, 0, 1)
    v = val[i[:, 0]].reshape(n, n)
    a = bruit(n, 134, 2.0, 1, 12)
    t = np.clip(0.20 + 0.50 * f + 0.30 * (v - 0.5) + 0.10 * a, 0, 1)
    c = teinte(rgb("#2B4629"), rgb("#6C9156"), t)
    return ecrire("M_Feuillage", c, 0.010 * f + 0.004 * v, 0.80 - 0.10 * f, 0.9, force=0.55)


MATIERES = {
    "M_Stone": pierre,
    "M_Marble": lambda: marbre("M_Marble", "#F6F0E4", "#ECE3D1", "#B79E78", 2.4, 11, 0.85),
    "M_MarbleVein": lambda: marbre("M_MarbleVein", "#EFE5D2", "#E0D1B6", "#A5835A", 1.8, 17, 1.0, poli=0.20),
    "M_Plaster": lambda: enduit("M_Plaster", "#FAF5EA", "#F1E9D9", 2.0, 21, taille=512),
    "M_ShopWall": lambda: enduit("M_ShopWall", "#F4E7DE", "#EAD8CC", 2.0, 25, 0.00026, taille=512),
    "M_DarkWall": lambda: enduit("M_DarkWall", "#4B382E", "#3A2A22", 2.0, 29, 0.00030, rug=0.90),
    "M_RedWall": damas,
    "M_Parquet": lambda: bois("M_Parquet", "#B47A45", "#7C4A25", 1.6, 41, "x", 1.0, 0.30),
    "M_WoodFloor": lambda: bois("M_WoodFloor", "#C99558", "#97642F", 1.8, 43, "y", 0.9, 0.34),
    "M_WoodDark": lambda: bois("M_WoodDark", "#4A2F22", "#2A1811", 1.4, 45, "x", 0.9, 0.38),
    "M_WoodLight": lambda: bois("M_WoodLight", "#CF9A56", "#A06E33", 1.4, 47, "y", 0.8, 0.40),
    "M_Concrete": beton,
    "M_Leather": cuir,
    "M_Faience": faience,
    "M_TileFloor": carreau_sol,
    "M_Velvet": velours,
    "M_Gold": or_,
    "M_Paving": pave,
    "M_Grass": herbe,
    "M_Feuillage": feuillage,
}

if __name__ == "__main__":
    fichier = os.path.join(SORTIE, "matieres.json")
    infos = json.load(open(fichier, encoding="utf-8")) if os.path.exists(fichier) else {}
    for nom in (sys.argv[1:] or MATIERES):
        infos[nom] = MATIERES[nom]()
        print(nom, infos[nom], flush=True)
    with open(fichier, "w", encoding="utf-8") as f:
        json.dump(infos, f, indent=1, sort_keys=True)
