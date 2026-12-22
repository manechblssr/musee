"""
Export du musée v2 pour le site, à partir du cache de cuisson :

    assets/models/v2/musee.brut.glb     géométrie quantifiée (compressée ensuite par outils/comprimer.mjs)
    assets/models/v2/<salle>_jour.webp  atlas de lumière du jour   (racine carrée, 8 bits)
    assets/models/v2/<salle>_lampes.webp                des lampes
    assets/models/v2/lumiere.bin        sondes des visiteurs et lumière des statues
    assets/models/musee-v2.json         plan du site : salles, obstacles, repères
"""
import json
import math
import os
import pickle
import struct

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import geometrie as G
from commun import CACHE, RACINE, SALLES, plan
from cuisson import boucher, debruiter

SORTIE = os.path.join(RACINE, "assets", "models", "v2")
MAXI = {"jour": 1.0, "lampes": 4.0}
CIEL_DEHORS = 0.28   # dehors, le ciel n'est que le complément du soleil ; dedans, il est toute la lumière du jour
UV = 512  # pas de quantification des UV de matière : 1/512 m


def web(a):
    """Blender (x, y nord, z haut) → site (x, y haut, z sud)."""
    return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)


def coder(x, couche):
    return np.sqrt(np.clip(x / MAXI[couche], 0, 1))


def pages_carnet(glb, dyn, cartes):
    """Les deux pages du carnet ouvert suivent leur courbe ; elles prennent la lumière de la feuille voisine."""
    from amenagements import CARNET, PAGE, page_carnet
    feuille = next(d for d in dyn if d["nom"] == "CARNET_1")
    p1 = np.asarray(feuille["p"], np.float64)
    lum = cartes[feuille["salle"]].uv(feuille["carte"], p1.mean(0, keepdims=True))
    bas, haut = CARNET[0] + PAGE[1] / 2, CARNET[0] - PAGE[1] / 2   # le carnet se lit depuis l'est
    for nom, cote in (("CARNET_2", -1), ("CARNET_3", 1)):
        prof = np.array(sorted(page_carnet(cote, float(p1[0, 2]) - 0.0035)))   # de gauche à droite
        n = len(prof)
        pente = np.gradient(prof[:, 1], prof[:, 0])
        nor = np.stack([np.zeros(n), -pente, np.ones(n)], 1) / np.hypot(1, pente)[:, None]
        p = np.stack([np.repeat([[bas], [haut]], n, 1).T.ravel(), np.repeat(prof[:, 0], 2), np.repeat(prof[:, 1] + 0.0012, 2)], 1)
        u = (prof[:, 0] - prof[0, 0]) / (prof[-1, 0] - prof[0, 0])
        uv = np.stack([np.repeat(u, 2), np.tile([1.0, 0.0], n)], 1)   # v vers le bas, comme les autres surfaces peintes
        k = np.arange(n - 1) * 2
        tri = np.concatenate([np.stack([k, k + 2, k + 3], 1), np.stack([k, k + 3, k + 1], 1)])
        glb.noeud(nom, "M_Dyn", web(p), web(np.repeat(nor, 2, 0)), tri, uv, np.repeat(lum, 2 * n, 0), uv_libre=True, exact=True)


def ajouts(geo, cartes):
    """Objets posés dans la scène après la dernière cuisson : leur lumière est lue dans la carte d'une surface voisine.
    Une nouvelle cuisson les connaît, et rien ne passe plus par ici."""
    import bpy

    def carte_de(k, p, n):
        """Carte dont le plan porte les points p et dont le rectangle les contient au mieux."""
        def note(r):
            d = p - r["o"]
            u, v = d @ r["t"], d @ r["b"]
            return max(0, -u.min(), u.max() - r["w"], -v.min(), v.max() - r["h"]) + np.abs(d @ r["n"]).max()
        return min((i for i, r in enumerate(cartes[k].rects) if r["n"] @ n > 0.99), key=lambda i: note(cartes[k].rects[i]))

    def flancs(p):
        # l'angle rentrant est symétrique : le flanc reçoit ce que reçoit l'aile à la même distance du coin
        uv = np.zeros((len(p), 2))
        for s in (1, -1):
            g = p[:, 0] * s > 0
            q = np.stack([s * (8.24 + np.clip(-6.27 - p[g, 1], 0, 2.1)), np.full(g.sum(), -6.27), np.clip(p[g, 2], 1.2, 4.9)], 1)
            uv[g] = cartes["ext"].uv(carte_de("ext", q, np.array([0, -1.0, 0])), q)
        return uv

    pancarte = next(d for d in geo["dyn"] if d["nom"] == "DESK_contact")
    pied = lambda x, p: np.round(np.where(p[:, 2:] < 0.1, x * [0.8, 0.8, 0.8, 1], x))   # noqa: E731  le mur s'assombrit au ras du sol
    sortie = {}
    for nom, k, lumiere, teinte in (("Ext_Pavillon_Flancs", "ext", flancs, pied),
                                    ("Boutique_Pancarte_Comptoir", "boutique", lambda p: cartes["boutique"].uv(pancarte["carte"], p), lambda x, p: x)):
        if nom in geo.get("objets", ()):
            continue
        me = bpy.data.objects[nom].data
        tmp = {k: []}
        G.extraire(me, [m.name for m in me.materials], [k], tmp, k)
        x = tmp[k][0]
        dest, rgba = teintes(x["mat"], x["tv"][x["tri"][:, 0]])
        for m in np.unique(dest):
            g = np.nonzero(dest == m)[0]
            t = x["tri"][g].ravel()
            p = x["co"][t].astype(np.float64)
            zero = np.zeros((len(t), 4))
            sortie.setdefault((k, m), []).append((web(p), web(x["nor"][t].astype(np.float64)), x["uv"][t], lumiere(p), teinte(np.repeat(rgba[g], 3, 0), p), zero, zero))
    return sortie


def lisser(x, tri, coin, co, nor):
    """Moyenne douce entre sommets voisins de même orientation : efface le bruit sans étaler les ombres d'un objet à l'autre."""
    f = coin
    a = np.concatenate([f[:, 0], f[:, 1], f[:, 2], f[:, 1], f[:, 2], f[:, 0]])
    b = np.concatenate([f[:, 1], f[:, 2], f[:, 0], f[:, 0], f[:, 1], f[:, 2]])
    d = np.linalg.norm(co[a] - co[b], axis=1)
    w = np.clip(np.einsum("ij,ij->i", nor[a], nor[b]), 0, 1) ** 4 * np.exp(-((d / 0.16) ** 2)) * 0.5
    n = len(x)
    for _ in range(2):
        s = np.zeros_like(x)
        p = np.bincount(a, w, n)
        for c in range(3):
            s[:, c] = np.bincount(a, w * x[b, c], n)
        x = (x + s) / (1 + p)[:, None]
    return x


def combler(img, ok):
    """Prolonge en douceur les texels fiables dans les trous : pyramide de moyennes, du plus fin au plus large."""
    if ok.all() or not ok.any():
        return img
    niv = [(img * ok[..., None], ok.astype(np.float64))]
    while max(niv[-1][1].shape) > 1 and len(niv) < 14:
        a, w = niv[-1]
        H, W = w.shape
        a, w = np.pad(a, ((0, H % 2), (0, W % 2), (0, 0))), np.pad(w, ((0, H % 2), (0, W % 2)))
        r = lambda x: x[0::2, 0::2] + x[1::2, 0::2] + x[0::2, 1::2] + x[1::2, 1::2]
        niv.append((r(a), r(w)))
    A, W = niv[-1]
    c = A / np.maximum(W, 1e-9)[..., None]
    for A, W in niv[-2::-1]:
        H, L = W.shape
        g = ndi.zoom(c, (H / c.shape[0], L / c.shape[1], 1), order=1, mode="nearest", grid_mode=True)[:H, :L]
        k = np.clip(W, 0, 1)[..., None]
        c = g * (1 - k) + k * A / np.maximum(W, 1e-9)[..., None]
    return np.where(ok[..., None], img, c)


def fondre(img, ok, rayon=4, sigma=2.4, ecart=0.13, passes=2):
    """Le débruiteur prend parfois le grain restant pour une texture. Moyenne entre voisins de même clarté :
    le grain (moins de 10 %) disparaît, les bords d'ombre (plus de 30 %) restent."""
    for _ in range(passes):
        # la clarté de référence est adoucie : comparer deux points bruités garderait leur bruit
        k = ok * 1.0
        l = ndi.gaussian_filter(np.log(img.mean(2) + 0.004) * k, 1.7, mode="nearest") / np.maximum(ndi.gaussian_filter(k, 1.7, mode="nearest"), 1e-6)
        s, p = np.zeros_like(img), np.zeros(l.shape)
        i, m, q = (np.pad(a, ((rayon, rayon), (rayon, rayon)) + ((0, 0),) * (a.ndim - 2), mode="edge") for a in (img, l, ok * 1.0))
        H, W = l.shape
        for dy in range(-rayon, rayon + 1):
            for dx in range(-rayon, rayon + 1):
                z = np.s_[rayon + dy:rayon + dy + H, rayon + dx:rayon + dx + W]
                w = np.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma) - ((m[z] - l) / ecart) ** 2 / 2) * q[z]
                s += i[z] * w[..., None]
                p += w
        img = np.where(p[..., None] > 1e-6, s / np.maximum(p, 1e-6)[..., None], img)
    return img


ENFOUI = 0.56        # au-delà, le point est pris dans la matière : sa lumière vient de ses voisins


def redresser(v, f):
    """Un point posé contre un mur ne voit qu'une partie de l'horizon : on ramène sa lumière à l'horizon libre."""
    t = np.clip((f - 0.03) / 0.12, 0, 1)      # montée douce : un seuil net transformait le bruit de la mesure en taches
    f = f * t * t * (3 - 2 * t)
    return v / np.maximum(1 - f, 0.25)[..., None]


def relever_contacts(x, coin, co, nor):
    """Au bout d'une longue arête, l'ombre d'un contact ne fait que quelques centimètres, mais l'interpolation
    l'étire jusqu'au sommet suivant. On la remonte vers la lumière de la surface qu'elle borde."""
    a = np.concatenate([coin[:, 0], coin[:, 1], coin[:, 2], coin[:, 1], coin[:, 2], coin[:, 0]])
    b = np.concatenate([coin[:, 1], coin[:, 2], coin[:, 0], coin[:, 0], coin[:, 1], coin[:, 2]])
    d = np.linalg.norm(co[a] - co[b], axis=1)
    w = np.clip((d - 0.08) / 0.12, 0, 1) * (np.einsum("ij,ij->i", nor[a], nor[b]) > 0.9)
    n = len(x)
    p = np.bincount(a, w, n)
    for _ in range(3):
        m = np.stack([np.bincount(a, w * x[b, c], n) for c in range(3)], 1) / np.maximum(p, 1e-9)[:, None]
        x = np.where((p > 0)[:, None], np.maximum(x, 0.72 * m), x)
    return x


def propager(x, ok, coin, co):
    """Même chose sur un maillage : les sommets enfouis prennent, de proche en proche, la lumière de leurs voisins libres."""
    if ok.all():
        return x
    a = np.concatenate([coin[:, 0], coin[:, 1], coin[:, 2], coin[:, 1], coin[:, 2], coin[:, 0]])
    b = np.concatenate([coin[:, 1], coin[:, 2], coin[:, 0], coin[:, 0], coin[:, 1], coin[:, 2]])
    p = 1 / (np.linalg.norm(co[a] - co[b], axis=1) + 0.02)
    # les coins d'une même arête ont plusieurs normales : on relie aussi les sommets confondus
    k = np.unique(np.round(co * 1000).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    n, fait, x = len(x), ok.copy(), x * ok[:, None]
    for _ in range(40):
        g = fait[b] & ~fait[a]
        if not g.any():
            break
        s = np.bincount(a[g], p[g], n)
        for c in range(3):
            t = np.bincount(a[g], p[g] * x[b[g], c], n)
            x[:, c] = np.where((s > 0) & ~fait, t / np.maximum(s, 1e-9), x[:, c])
        fait |= s > 0
    if not fait.all():                       # îlot entièrement enfoui : lumière du sommet libre confondu, sinon du plus proche
        from scipy.spatial import cKDTree
        src = np.nonzero(fait)[0]
        if len(src):
            _, j = cKDTree(co[src]).query(co[~fait])
            x[~fait] = x[src[j]]
    return x


def tranches_doublees(co, tri, nor, h):
    """Tranches du plafond (épaisseur 0,28 m) exactement superposées aux parois des puits de lumière : les deux
    surfaces se disputent chaque pixel. On garde la paroi, qui monte jusqu'au vitrage."""
    p = co[tri].astype(np.float64)
    n = nor[tri].mean(1)
    zmin, zmax = p[..., 2].min(1), p[..., 2].max(1)
    droit = np.abs(n[:, 2]) < 0.1
    tranche = np.nonzero(droit & (zmin > h - 0.02) & (zmax < h + 0.3))[0]
    paroi = np.nonzero(droit & (zmax > h + 0.4) & (zmin > h - 0.02))[0]
    doubles = np.zeros(len(tri), bool)
    for t in tranche:
        meme = paroi[(n[paroi] @ n[t] > 0.999) & (np.abs((p[paroi, 0] - p[t, 0]) @ n[t]) < 0.004)]
        if not len(meme):
            continue
        u = np.cross([0, 0, 1.0], n[t])
        c = p[t].mean(0)
        a = np.stack([p[meme] @ u, p[meme][..., 2]], -1)                 # (k, 3, 2)
        e = np.roll(a, -1, 1) - a
        dedans = []
        for q in (c, *(c + (p[t] - c) * 0.96)):
            d = np.array([q @ u, q[2]]) - a
            k = e[..., 0] * d[..., 1] - e[..., 1] * d[..., 0]
            dedans.append(((k > -1e-6).all(1) | (k < 1e-6).all(1)).any())
        doubles[t] = all(dedans)
    return doubles


def cartes_enfoncees(s, c, enf, valeurs):
    """Pelouses à peine inclinées dont le plan de cuisson est passé sous la surface : leur lumière est reprise des
    pelouses voisines bien mesurées (sommets et autres cartes), par distance inverse. Renvoie {carte: image}."""
    from scipy.spatial import cKDTree
    p = s["co"][s["tri"]].astype(np.float64)
    herbe = np.isin(np.asarray(s["mat"], str), ["M_Grass", "M_HillGrass"])
    mauvaises, bonnes = [], []
    for i in np.unique(s["carte"][herbe & (s["carte"] >= 0)]):
        r = c.rects[i]
        x, y, w, h = r["px"]
        d = (p[s["carte"] == i].reshape(-1, 3) - r["o"]) @ r["n"]
        (mauvaises if d.max() > 0.004 and (enf[y:y + h, x:x + w] > 0.5).mean() > 0.9 else bonnes).append(i)
    if not mauvaises:
        return {}
    def grille(r):
        x, y, w, h = r["px"]
        u, v = np.meshgrid((np.arange(w) + 0.5) / w * r["w"], (np.arange(h) + 0.5) / h * r["h"])
        return (np.asarray(r["o"])[None, None] + u[..., None] * np.asarray(r["t"]) + v[..., None] * np.asarray(r["b"]))[..., :2]
    pts, val = [], []
    for i in bonnes:
        x, y, w, h = c.rects[i]["px"]
        libre = enf[y:y + h, x:x + w] < 0.05
        pts.append(grille(c.rects[i])[libre][::3])
        val.append(valeurs[y:y + h, x:x + w][libre][::3])
    coin = s["coin"][s["inv"]].reshape(-1, 3)
    som = herbe[s["som"]]
    pts.append(p[s["som"]][som].reshape(-1, 3)[:, :2])
    val.append(s["_sommets"][coin[som]].reshape(-1, 3))
    pts, val = np.concatenate(pts), np.concatenate(val)
    arbre = cKDTree(pts)
    sortie = {}
    for i in mauvaises:
        q = grille(c.rects[i])
        d, j = arbre.query(q.reshape(-1, 2), k=24)
        k = 1 / (d + 0.15) ** 2
        sortie[i] = ((val[j] * k[..., None]).sum(1) / k.sum(1)[:, None]).reshape(*q.shape[:2], 3)
    return sortie


class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.j = dict(asset=dict(version="2.0", generator="blender/v2/exporter.py"), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[],
                      materials=[], accessors=[], bufferViews=[], extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"])
        self.mats = {}

    def mat(self, nom):
        if nom not in self.mats:
            self.mats[nom] = len(self.j["materials"])
            self.j["materials"].append(dict(name=nom))
        return self.mats[nom]

    def acc(self, a, ctype, typ, norm=False, bornes=False, cible=34962):
        a = np.ascontiguousarray(a)
        if a.ndim == 1:
            pad, st = a, a.dtype.itemsize
        else:
            st = a.dtype.itemsize * a.shape[1]
            m = -st % 4
            if m:
                a2 = np.zeros((len(a), (st + m) // a.dtype.itemsize), a.dtype)
                a2[:, :a.shape[1]] = a
                pad, st = a2, st + m
            else:
                pad = a
        while len(self.bin) % 4:
            self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=pad.nbytes, target=cible)
        if cible == 34962:
            v["byteStride"] = st
        self.bin += pad.tobytes()
        self.j["bufferViews"].append(v)
        r = dict(bufferView=len(self.j["bufferViews"]) - 1, componentType=ctype, count=len(a), type=typ)
        if norm:
            r["normalized"] = True
        if bornes:
            r["min"], r["max"] = [float(x) for x in a.min(0)], [float(x) for x in a.max(0)]
            if ctype != 5126:
                r["min"], r["max"] = [int(x) for x in a.min(0)], [int(x) for x in a.max(0)]
        self.j["accessors"].append(r)
        return len(self.j["accessors"]) - 1

    def noeud(self, nom, mat, co, nor, tri, uv0=None, uv1=None, teinte=None, jour=None, lampe=None, uv_libre=False, exact=False, translation=None):
        # sommets uniques sur l'ensemble des attributs quantifiés
        if exact:
            q, o, s = co.astype(np.float32), np.zeros(3), 1.0
        else:
            mn, mx = co.min(0), co.max(0)
            s = max(1e-4, float((mx - mn).max()))
            o = mn
            q = np.round((co - mn) / s * 65535).astype(np.uint16)
        nn = np.round(nor / (np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9) * 127).astype(np.int8)
        cols = [q.astype(np.float64), nn]
        if uv0 is not None:
            u0 = uv0.astype(np.float32) if uv_libre else np.clip(np.round(uv0 * UV), -32767, 32767).astype(np.int16)
            cols.append(u0.astype(np.float64))
        if uv1 is not None:
            u1 = np.round(np.clip(uv1, 0, 1) * 65535).astype(np.uint16)
            cols.append(u1)
        for c in (teinte, jour, lampe):
            if c is not None:
                cols.append(c)
        k = np.concatenate([np.asarray(c, np.float64) for c in cols], 1)
        _, pre, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
        tri = inv.ravel()[tri]
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        if not len(tri):
            return
        at = dict(POSITION=self.acc(q[pre], 5126 if exact else 5123, "VEC3", not exact, True), NORMAL=self.acc(nn[pre], 5120, "VEC3", True))
        if uv0 is not None:
            at["TEXCOORD_0"] = self.acc(u0[pre], 5126 if uv_libre else 5122, "VEC2")
        if uv1 is not None:
            at["TEXCOORD_1"] = self.acc(u1[pre], 5123, "VEC2", True)
        for n, c in (("_TEINTE", teinte), ("_JOUR", jour), ("_LAMPE", lampe)):
            if c is not None:
                at[n] = self.acc(c[pre].astype(np.uint8), 5121, "VEC4", True)
        idx = self.acc(tri.astype(np.uint32).ravel(), 5125, "SCALAR", cible=34963)
        self.j["meshes"].append(dict(name=nom, primitives=[dict(attributes=at, indices=idx, material=self.mat(mat))]))
        nd = dict(name=nom, mesh=len(self.j["meshes"]) - 1)
        if not exact:
            nd["translation"], nd["scale"] = [float(x) for x in o], [s] * 3
        if translation is not None:
            nd["translation"] = [float(x) for x in translation]
        self.j["scenes"][0]["nodes"].append(len(self.j["nodes"]))
        self.j["nodes"].append(nd)
        return len(tri)

    def ecrire(self, p):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j["buffers"] = [dict(byteLength=len(self.bin))]
        js = json.dumps(self.j, separators=(",", ":"), ensure_ascii=False).encode()
        js += b" " * (-len(js) % 4)
        with open(p, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(self.bin)))
            f.write(struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(self.bin), 0x004E4942) + self.bin)


def srgb8(c):
    c = np.clip(c, 0, 1)
    return np.round(np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255)


def teintes(mat, tv):
    """Par triangle → (matière du site, RGBA). RGB : teinte (128 = neutre) ou couleur ; A : rugosité, +128 pour un métal."""
    noms = np.unique(mat)
    dest = np.empty(len(mat), object)
    rgba = np.zeros((len(mat), 4))
    for n in noms:
        m, t, r, me = G.matiere_site(n)
        g = mat == n
        dest[g] = m
        if m in ("M_Divers", "M_Verre", "M_Luminaire", "M_Miroir"):
            rgba[g, :3] = srgb8(np.array(t))
        elif m == "M_Feuillage":  # la couleur visée, et non un rapport : un vert multiplié ne donne jamais un orangé
            rgba[g, :3] = srgb8(np.array(G.albedo(n)))
        else:
            v = tv[g][:, None] * 0.26 + 0.87 if n in G.SOLS else np.ones((g.sum(), 1))   # chaque lame, chaque dalle a sa valeur
            rgba[g, :3] = np.clip(np.round(np.array(t)[None] * v * 128), 0, 255)
        rgba[g, 3] = round(np.clip(r, 0.02, 1) * 127) + (128 if me > 0.5 else 0)
    return dest, rgba


def tout():
    os.makedirs(SORTIE, exist_ok=True)
    with open(os.path.join(CACHE, "geo.pkl"), "rb") as f:
        geo = pickle.load(f)
    lum = {c: np.load(os.path.join(CACHE, f"brut_{c}.npz")) for c in ("jour", "lampes")}
    p = os.path.join(CACHE, "brut_enfoui.npz")
    enfoui = np.load(p) if os.path.exists(p) else None
    glb = Glb()
    total = {}
    cartes = {}
    for k, c in geo["cartes"].items():
        x = G.Cartes(k)
        x.rects, x.taille = c["rects"], c["taille"]
        cartes[k] = x

    # atlas
    poids = 0
    for k, c in cartes.items():
        enf = None if enfoui is None or f"enfoui_{k}_atlas" not in enfoui else enfoui[f"enfoui_{k}_atlas"].astype(np.float64)
        for couche in ("jour", "lampes"):
            cle = f"{couche}_{k}_atlas"
            if cle not in lum[couche]:
                continue
            img = lum[couche][cle].astype(np.float64) * (CIEL_DEHORS if k == "ext" and couche == "jour" else 1)
            ok = np.zeros(img.shape[:2], bool)
            f_ = np.zeros(img.shape[:2])
            reprises = {}
            if k == "ext" and enf is not None:
                s = geo["salles"][k]
                s["_sommets"] = lum[couche][f"{couche}_{k}_sommets"].astype(np.float64) * (CIEL_DEHORS if couche == "jour" else 1)
                reprises = cartes_enfoncees(s, c, enf, img)
                print(f"{k} {couche} : {len(reprises)} pelouses reprises de leurs voisines")
            for i, r in enumerate(c.rects):
                x, y, w, h = r["px"]
                z = np.s_[y:y + h, x:x + w]
                if i in reprises:
                    img[z], ok[z] = reprises[i], True
                    continue
                f = ndi.median_filter(enf[z], 3, mode="nearest") if enf is not None else np.zeros((h, w))
                if min(w, h) > 10:                # mesure bruitée : moyenne entre points libres seulement
                    b = f < ENFOUI
                    f = np.where(b, ndi.gaussian_filter(f * b, 2, mode="nearest") / np.maximum(ndi.gaussian_filter(b * 1.0, 2, mode="nearest"), 1e-6), f)
                # la limite se lit sur la mesure adoucie : sinon elle clignote d'un texel à l'autre
                v = (ndi.gaussian_filter(f, 1.5, mode="nearest") if min(w, h) > 10 else f) < ENFOUI
                # un texel à cheval sur un bord caché est déjà faux : on recule d'un cran quand la carte est assez grande
                if min(w, h) > 10 and not v.all():
                    v &= ndi.binary_erosion(v, np.ones((3, 3)), border_value=1)
                if v.mean() < 0.02:
                    v = f <= np.quantile(f, 0.05) + 1e-6
                ok[z], f_[z] = v, f
                img[z] = combler(redresser(img[z], np.minimum(f, ENFOUI)), v)
            img = debruiter(img.astype(np.float32), None).astype(np.float64)
            sortie = np.zeros_like(img)
            for r in c.rects:
                x, y, w, h = r["px"]
                sortie[y - 2:y + h + 2, x - 2:x + w + 2] = np.pad(combler(fondre(img[y:y + h, x:x + w], ok[y:y + h, x:x + w]), ok[y:y + h, x:x + w]), ((2, 2), (2, 2), (0, 0)), mode="edge")
            im = Image.fromarray(np.round(coder(sortie, couche) * 255).astype(np.uint8)[::-1])
            p = os.path.join(SORTIE, f"{k}_{couche}.webp")
            im.save(p, quality=95, method=6)
            im.resize((c.taille // 2,) * 2, Image.LANCZOS).save(p.replace(".webp", "_lite.webp"), quality=92, method=6)
            poids += os.path.getsize(p)
    print(f"atlas : {poids / 1e6:.2f} Mo")

    # géométrie fixe, par salle et par matière
    plus = ajouts(geo, cartes)
    for k, s in geo["salles"].items():
        n = len(s["co"])
        val = {}
        for couche in ("jour", "lampes"):
            cle = f"{couche}_{k}_sommets"
            v = lum[couche][cle] if cle in lum[couche] else np.full((s["n"], 3), 0.2)
            coin = s["coin"][s["inv"]].reshape(-1, 3)
            util = s["tri"][s["som"]]
            pc, pn = np.zeros((s["n"], 3)), np.zeros((s["n"], 3))
            pc[coin.ravel()], pn[coin.ravel()] = s["co"][util.ravel()], s["nor"][util.ravel()]
            if k == "ext" and couche == "jour":
                v = v * CIEL_DEHORS
            cle = f"enfoui_{k}_sommets"
            if enfoui is not None and cle in enfoui and len(enfoui[cle]) == len(v):
                f = enfoui[cle].astype(np.float64)
                v = propager(redresser(v.astype(np.float64), np.minimum(f, ENFOUI)), f < ENFOUI, coin, pc)
            v = relever_contacts(v, coin, pc, pn)
            v = lisser(v, None, coin, pc, pn)
            val[couche] = v
        nt = len(s["tri"])
        T = s["tri"]
        place, lecture = s["co"], s["co"]
        if k == "ext":
            moulure = np.zeros(n, bool)
            moulure[T[np.asarray(s["mat"], str) == "M_Molding"].ravel()] = True
            place, lecture = G.ranger_pilastres(s["co"], moulure)
            print(f"ext : {int((np.abs(place - s['co']).max(1) > 1e-6).sum())} sommets de pilastres rangés sous les fenêtres")
        jour, lampe = np.zeros((nt, 3, 4)), np.zeros((nt, 3, 4))
        coin = s["coin"][s["inv"]].reshape(-1, 3)
        jour[s["som"], :, :3] = np.round(coder(val["jour"][coin], "jour") * 255)
        lampe[s["som"], :, :3] = np.round(coder(val["lampes"][coin], "lampes") * 255)
        jour[s["som"], :, 3] = 255        # alpha 1 : lumière aux sommets ; 0 : lue dans l'atlas
        uv1 = np.zeros((nt, 3, 2))
        for ci in np.unique(s["carte"]):
            if ci < 0:
                continue
            g = np.nonzero(s["carte"] == ci)[0]
            uv1[g] = cartes[k].uv(ci, lecture[T[g]].reshape(-1, 3)).reshape(-1, 3, 2)
        dest, rgba = teintes(s["mat"], s["tv"][T[:, 0]])
        garde = np.array([m not in (G.VERRE_CIEL,) for m in s["mat"]])
        if k in SALLES:
            d = tranches_doublees(s["co"], T, s["nor"], SALLES[k]["h"])
            print(f"{k} : {d.sum()} tranches de plafond superposées retirées")
            garde &= ~d
        coul = np.repeat(rgba[:, None], 3, 1)
        herbe = np.isin(np.asarray(s["mat"], str), ["M_Grass", "M_HillGrass"])
        if herbe.any():   # de la pelouse à la colline, le vert passe en dégradé et non en marches d'escalier
            _, iv = np.unique(np.round(s["co"][T[herbe]].reshape(-1, 3)[:, :2], 2), axis=0, return_inverse=True)
            iv = iv.ravel()
            somme = np.zeros((iv.max() + 1, 4))
            np.add.at(somme, iv, coul[herbe].reshape(-1, 4))
            coul[herbe] = np.round(somme / np.bincount(iv)[:, None])[iv].reshape(-1, 3, 4)
        co, nor, uv = web(place.astype(np.float64)), web(s["nor"].astype(np.float64)), s["uv"]
        for m in np.unique(dest[garde]):
            g = np.nonzero((dest == m) & garde)[0]
            t = T[g].ravel()
            col = [co[t], nor[t], uv[t], uv1[g].reshape(-1, 2), coul[g].reshape(-1, 4), jour[g].reshape(-1, 4), lampe[g].reshape(-1, 4)]
            col = [np.concatenate(x) for x in zip(col, *plus.pop((k, m), []))]
            ntri = glb.noeud(f"R_{k}__{m}", m, *col[:2], np.arange(len(col[0])).reshape(-1, 3), col[2] if m in G.MATIERES else None, *col[3:])
            total[k] = total.get(k, 0) + (ntri or 0)

    assert not plus, f"matières absentes de leur salle : {list(plus)}"

    # surfaces peintes par le site
    for d in geo["dyn"]:
        p, uv = web(np.asarray(d["p"], np.float64)), d["uv"].copy()
        uv[:, 1] = 1 - uv[:, 1]
        nv = len(p)
        uv1 = cartes[d["salle"]].uv(d["carte"], np.asarray(d["p"], np.float64)) if d["carte"] is not None else np.zeros((nv, 2))
        nr = web(np.repeat(d["n"][None], nv, 0).astype(np.float64))
        glb.noeud(d["nom"], "M_Dyn", p, nr, np.array([(0, i, i + 1) for i in range(1, nv - 1)]), uv, uv1, uv_libre=True, exact=True)

    pages_carnet(glb, geo["dyn"], cartes)

    # petites toiles du décor : leur image, à part
    import bpy
    dossier = os.path.join(RACINE, "assets", "textures", "v2", "decor")
    os.makedirs(dossier, exist_ok=True)
    for d in geo["dyn"]:
        if not d["image"]:
            continue
        im = bpy.data.images[d["image"]]
        w, h = im.size
        px = np.empty(w * h * im.channels, np.float32)
        im.pixels.foreach_get(px)
        a = np.clip(px.reshape(h, w, im.channels)[::-1, :, :3] * 255, 0, 255).astype(np.uint8)
        a = Image.fromarray(a)
        a.thumbnail((640, 640), Image.LANCZOS)
        a.save(os.path.join(dossier, d["nom"].replace("_canvas", "") + ".webp"), quality=84, method=6)

    # portes : pivotent autour de leurs gonds
    for nom, x in geo["portes"].items():
        o = web(x["origine"][None].astype(np.float64))[0]
        dest, rgba = teintes(x["mat"], x["tv"][x["tri"][:, 0]])
        dest = np.where(x["mat"] == G.VERRE_CIEL, "M_Verre", dest)
        for m in np.unique(dest):
            g = np.nonzero(dest == m)[0]
            t = x["tri"][g].ravel()
            glb.noeud(f"{nom}__{m}", m, web(x["co"][t].astype(np.float64)) - o, web(x["nor"][t].astype(np.float64)), np.arange(len(t)).reshape(-1, 3),
                      x["uv"][t] if m in G.MATIERES else None, None, np.repeat(rgba[g], 3, 0), exact=True, translation=o)

    # objets répétés du jardin : un modèle, des matrices
    import bpy
    inst = {}
    for i in geo["instances"]:
        inst.setdefault(i["maillage"], []).append(i["m"])
    C = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.0]])
    liste = {}
    for ni, (me_nom, ms) in enumerate(sorted(inst.items())):
        me = bpy.data.meshes[me_nom]
        ns = [m.name if m else "M_Plaster" for m in me.materials]
        tmp = {"ext": []}
        G.extraire(me, ns, ["ext"], tmp, "ext")
        x = tmp["ext"][0]
        dest, rgba = teintes(x["mat"], x["tv"][x["tri"][:, 0]])
        # ombre propre des feuillages : plus sombre vers le bas et le dedans
        z = x["co"][:, 2]
        h = max(1e-3, z.max() - min(0, z.min()))
        cle = f"TPL_{ni:02d}"
        for m in np.unique(dest):
            g = np.nonzero(dest == m)[0]
            t = x["tri"][g].ravel()
            c = np.repeat(rgba[g], 3, 0)
            oc = np.clip(0.30 + 0.70 * np.clip(z[t] / h, 0, 1) ** 0.8 * (0.62 + 0.38 * x["nor"][t][:, 2]), 0.12, 1)
            j = np.zeros((len(t), 4))
            j[:, :3] = np.round(np.sqrt(oc * 0.92 * CIEL_DEHORS)[:, None] * 255)
            j[:, 3] = 255
            l = np.zeros((len(t), 4))
            glb.noeud(f"{cle}__{m}", m, web(x["co"][t].astype(np.float64)), web(x["nor"][t].astype(np.float64)), np.arange(len(t)).reshape(-1, 3),
                      x["uv"][t] if m in G.MATIERES else None, None, c, j, l, exact=True)
        liste[cle] = [[round(float(v), 4) for v in (C @ M @ C.T).T.ravel()] for M in ms]
        total["jardin"] = total.get("jardin", 0) + len(x["tri"]) * len(ms)
    glb.ecrire(os.path.join(SORTIE, "musee.brut.glb"))

    # sondes et statues
    blob = bytearray()
    def poser(a):
        d = len(blob)
        blob.extend(np.round(a * 255).astype(np.uint8).tobytes())
        return d
    P = {c: lum[c][f"{c}_sondes_0"].reshape(-1, 4, 3).mean(1).reshape(-1, 6, 3) for c in ("jour", "lampes")}
    grilles = {}
    for k, g in geo["grilles"].items():
        n = g["nx"] * g["nz"]
        a = {c: P[c][g["debut"]:g["debut"] + n].copy() for c in P}
        if k == "ext":
            a["jour"] *= CIEL_DEHORS
        v = (a["jour"].sum((1, 2)) + a["lampes"].sum((1, 2))) > 0.02
        for c in a:
            a[c] = boucher(a[c].reshape(g["nz"], g["nx"], 18), v.reshape(g["nz"], g["nx"])).reshape(-1, 6, 3)
        grilles[k] = dict({q: round(g[q], 4) if isinstance(g[q], float) else g[q] for q in ("x0", "z0", "dx", "dz", "nx", "nz")},
                          jour=poser(coder(a["jour"], "jour")), lampes=poser(coder(a["lampes"], "lampes")))
    st = []
    for i, s in enumerate(geo["statues"]):
        st.append(dict(slot=s["slot"], part=s["part"], n=s["n"], jour=poser(coder(lum["jour"][f"jour_statues_{i}"] * (CIEL_DEHORS if plan()["statues"][s["slot"]]["pos"][2] > 8.2 else 1), "jour")),
                       lampes=poser(coder(lum["lampes"][f"lampes_statues_{i}"], "lampes"))))
    with open(os.path.join(SORTIE, "lumiere.bin"), "wb") as f:
        f.write(blob)

    # plan du site
    pl = plan()
    pl["version"] = 2
    pl["colliders"] += geo["colliders"]
    for sp in pl["salon"]["spans"]:
        n = np.array(sp["normal"], float)
        nb = np.array([n[0], -n[2], n[1]])
        pts = [np.array(sp["origin"], float) + np.array(sp["dir"], float) * a + [0, z, 0] for a, z in ((0, sp["z0"]), (sp["length"], sp["z0"]), (0, sp["z1"]))]
        pb = np.array([[p[0], -p[2], p[1]] for p in pts])
        best = None
        for i, r in enumerate(cartes["expo"].rects):
            if r["n"] @ nb < 0.99 or r["nom"]:
                continue
            d = pb - r["o"]
            u, v = d @ r["t"], d @ r["b"]
            deb = max(0, -u.min(), u.max() - r["w"], -v.min(), v.max() - r["h"])
            e = abs((d @ r["n"]).mean())
            if e < 0.3 and (best is None or deb + e < best[0]):
                best = (deb + e, i)
        if best:
            uv = cartes["expo"].uv(best[1], pb)
            sp["lum"] = [round(float(v), 5) for v in (*uv[0], *(uv[1] - uv[0]) / sp["length"], *(uv[2] - uv[0]) / (sp["z1"] - sp["z0"]))]
        else:
            print("travée sans carte", sp["origin"])
    pl["lumiere"] = dict(maxi=MAXI, uv=UV, salles={k: dict(taille=c.taille) for k, c in cartes.items()}, sondes=grilles, statues=st)
    pl["matieres"] = {k: v["metres"] for k, v in G.MATIERES.items()}
    pl["instances"] = liste
    pl["passages"] = [
        dict(entre=["hall", "rouge"], min=[-2, -8.4], max=[2, -8], hauteur=4.4), dict(entre=["hall", "expo"], min=[8, -2], max=[8.4, 2], hauteur=4.1),
        dict(entre=["hall", "boutique"], min=[-8.4, -2], max=[-8, 2], hauteur=4.1), dict(entre=["boutique", "wc"], min=[-21.65, 6], max=[-20.55, 6.4], hauteur=2.3),
        dict(entre=["hall", "ext"], min=[-1.7, 8], max=[1.7, 8.75], hauteur=4.6)]
    # deux fenêtres hautes de la Boutique, au sud, manquaient au relevé de départ : le soleil y entre et l'on y voit le jardin
    pl["openings"] += [dict(room="boutique", kind="fenetre", poly=[[x0, y0, 6], [x1, y0, 6], [x1, y1, 6], [x0, y1, 6]], inward=[0, 0, -1])
                       for x0, x1, y0, y1 in ((-18.2, -15.8, 4.07, 4.61), (-12.2, -9.8, 3.3, 4.4))]
    with open(os.path.join(RACINE, "assets", "models", "musee-v2.json"), "w", encoding="utf-8") as f:
        json.dump(pl, f, separators=(",", ":"), ensure_ascii=False)
    print("triangles :", total, "| total", sum(total.values()))
    print("GLB brut :", round(os.path.getsize(os.path.join(SORTIE, "musee.brut.glb")) / 1e6, 1), "Mo | lumiere.bin", len(blob) // 1024, "Ko")
