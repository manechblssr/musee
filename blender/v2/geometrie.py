"""
Rassemble la géométrie du musée pour le site, salle par salle.

Chaque face visible est rangée dans sa salle, puis reçoit sa lumière de l'une des deux façons :
- « carte »  : grandes surfaces planes. Les faces coplanaires partagent un rectangle de l'atlas de la salle ;
- « sommet » : détails, courbes et moulures. La lumière est stockée aux sommets, les longues arêtes sont
  redécoupées pour que les dégradés restent justes.
Les faces enfermées dans l'épaisseur des murs sont supprimées.
"""
import json
import math
import os
from collections import defaultdict

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from scipy import ndimage as ndi

from commun import RACINE, SALLES, lineaire
from common import BASE_COLORS

DYN = ("CANVAS_", "CARTEL_", "PANEL_", "SIGN_", "PLAQUE_", "MAP_", "FLOOR_", "SOCIAL_", "DESK_", "GUESTBOOK_",
       "VITRINE_", "TOTEM_", "GUIDES_", "SALON_", "TICKET_", "MIRROR_", "FACADE_", "CARNET_", "CHEVALET_",
       "AFFICHE_", "NOTICE_")
DECOR = ("Rouge_Painting_", "Boutique_Painting_")          # petites toiles du décor : image d'origine conservée
EXCLUS = ("Statue_", "Expo_Painting_", "Frame_Expo_Painting_")
INSTANCES = ("Ext_Tree_", "Ext_Hedge_", "Ext_Flowers_", "Ext_Planter_", "Ext_Lamppost_", "Ext_Bollard_", "Ext_Bench_")

SOLS = {"M_Marble", "M_MarbleVein", "M_Parquet", "M_WoodFloor", "M_Concrete", "M_TileFloor", "M_TileFloorDark", "M_Grout",
        "M_GroutWood", "M_Tapis", "M_Passementerie", "M_Paving", "M_Gravel"}
VERRE_CIEL = "M_SkylightGlass"
VERRES = {"M_Glass", "M_FrostedGlass", "M_Water", "M_SoapAmber"}
LUMINEUX = {"M_Bulb", "M_LampGlass", "M_Shade", "M_Reglette", "M_Rayon"}

# matières du site portant une texture ; tout le reste devient « M_Divers », couleur et brillance aux sommets
MATIERES = json.load(open(os.path.join(RACINE, "assets", "textures", "v2", "matieres.json"), encoding="utf-8"))
ALIAS = {
    "M_TileFloorDark": ("M_TileFloor", "#BFA992"), "M_Tapis": ("M_Velvet", None), "M_BannerFabric": ("M_Velvet", None),
    "M_Gravel": ("M_Paving", "#D2C4AC"), "M_FacadePlaster": ("M_Stone", "#EFE3CE"), "M_FacadeStoneBase": ("M_Paving", "#C7B8A0"),
    "M_CanopyWarm": ("M_Feuillage", "#6E9150"), "M_CanopyDeep": ("M_Feuillage", None), "M_CanopyGold": ("M_Feuillage", "#BA7A36"),
    "M_Hedge": ("M_Feuillage", None), "M_FeuillageOr": ("M_Feuillage", "#BA7A36"), "M_HillGrass": ("M_Grass", "#688154"),
    "M_Grass": ("M_Grass", "#5B7A47"),
    "M_Laiton": ("M_Gold", None), "M_Molding": ("M_Plaster", "#F6EFE2"), "M_Plinth": ("M_Plaster", "#F6F1E6"),
}


def matiere_site(nom):
    """Matière d'origine → (matière du site, teinte linéaire multipliée, rugosité, métal)."""
    rug, met = BASE_COLORS.get(nom, ("", 0.7, 0.0))[1:]
    if nom in VERRES:
        return "M_Verre", lineaire(BASE_COLORS[nom][0]), rug, 0.0
    if nom in LUMINEUX:
        return "M_Luminaire", lineaire(BASE_COLORS[nom][0]), rug, 0.0
    if nom == "M_Mirror":
        return "M_Miroir", (0.86, 0.84, 0.80), 0.03, 1.0
    cible, teinte = ALIAS.get(nom, (nom, None))
    if cible in MATIERES:
        if teinte is None:
            return cible, (1, 1, 1), 0.5, met
        moy = MATIERES[cible]["moyenne"]
        return cible, tuple(min(1.6, a / max(1e-3, m)) for a, m in zip(lineaire(teinte), moy)), 0.5, met
    return "M_Divers", lineaire(BASE_COLORS[nom][0]) if nom in BASE_COLORS else (0.5, 0.45, 0.4), rug, met


def albedo(nom):
    if nom in ALIAS and ALIAS[nom][1]:
        return lineaire(ALIAS[nom][1])
    cible = ALIAS.get(nom, (nom, None))[0]
    if cible in MATIERES:
        return MATIERES[cible]["moyenne"]
    return lineaire(BASE_COLORS[nom][0]) if nom in BASE_COLORS else (0.5, 0.45, 0.4)


PASSAGES = [
    # x0, x1, y0, y1, hauteur, salle qui possède l'embrasure
    (-2.45, 2.45, 7.98, 8.42, 5.0, "hall"), (7.98, 8.42, -2.45, 2.45, 4.7, "hall"), (-8.42, -7.98, -2.45, 2.45, 4.7, "hall"),
    (-21.9, -20.3, -6.42, -5.98, 2.8, "boutique"), (-2.5, 2.5, -8.75, -7.98, 5.0, "hall"),
    (-23.2, -20.4, 7.98, 8.5, 5.0, "boutique"), (-12.4, -9.6, 7.98, 8.5, 5.0, "boutique"),
    (-18.4, -15.6, -6.42, -5.98, 5.0, "boutique"), (-12.4, -9.6, -6.42, -5.98, 5.0, "boutique"),
]


def salle_de(p):
    x, y, z = p
    for k, r in SALLES.items():
        if r["x"][0] - 0.015 <= x <= r["x"][1] + 0.015 and r["y"][0] - 0.015 <= y <= r["y"][1] + 0.015 and -0.3 <= z <= r["h"] + 3.4:
            return k
    for x0, x1, y0, y1, h, k in PASSAGES:
        if x0 <= x <= x1 and y0 <= y <= y1 and z <= h:
            return k
    return None


def base_plan(n):
    n = Vector(n).normalized()
    if abs(n.z) > 0.999:  # presque horizontal : l'axe x, redressé pour rester dans le plan (sinon la carte s'enfonce)
        t = (Vector((1, 0, 0)) - n * n.x).normalized()
    else:
        t = Vector((0, 0, 1)).cross(n).normalized()
    return t, n.cross(t)


class Cartes:
    """Rectangles d'atlas d'une salle."""

    def __init__(self, salle):
        self.salle = salle
        self.rects = []  # dict(o, t, b, n, w, h, poids)

    def ajouter(self, o, t, bb, n, w, h, poids=1.0, nom=None):
        o, t, bb = np.array(o, float), np.array(t, float), np.array(bb, float)
        if h > w * 1.05:  # couché : les étagères de l'atlas se remplissent mieux
            o, t, bb, w, h = o + t * w, bb, -t, h, w
        self.rects.append(dict(o=np.array(o, float), t=np.array(t, float), b=np.array(bb, float), n=np.array(n, float), w=w, h=h, poids=poids, nom=nom))
        return len(self.rects) - 1

    def ranger(self, taille, densite_max=46.0, marge=2):
        """Pose les rectangles par étagères et choisit la densité la plus forte qui tient dans l'atlas."""
        def essai(d):
            it = []
            for i, r in enumerate(self.rects):
                pw = max(4, math.ceil(r["w"] * d * r["poids"]))
                ph = max(4, math.ceil(r["h"] * d * r["poids"]))
                if pw + 2 * marge > taille:
                    pw = taille - 2 * marge
                if ph + 2 * marge > taille:
                    ph = taille - 2 * marge
                it.append((ph, pw, i))
            it.sort(reverse=True)
            pos, etageres, y = {}, [], 0
            for ph, pw, i in it:
                for e in etageres:
                    if e[2] + pw + 2 * marge <= taille and ph + 2 * marge <= e[1]:
                        pos[i] = (e[2] + marge, e[0] + marge, pw, ph)
                        e[2] += pw + 2 * marge
                        break
                else:
                    if y + ph + 2 * marge > taille:
                        return None
                    etageres.append([y, ph + 2 * marge, pw + 2 * marge])
                    pos[i] = (marge, y + marge, pw, ph)
                    y += ph + 2 * marge
            return pos
        lo, hi = 2.0, densite_max
        meilleur = essai(hi)
        if meilleur is None:
            for _ in range(18):
                mi = (lo + hi) / 2
                p = essai(mi)
                if p:
                    meilleur, lo = p, mi
                else:
                    hi = mi
        else:
            lo = hi
        for i, (x, y, w, h) in meilleur.items():
            self.rects[i]["px"] = (x, y, w, h)
        self.taille, self.densite = taille, lo
        rempli = sum(p[2] * p[3] for p in meilleur.values()) / taille ** 2
        print(f"  {self.salle}: {len(self.rects)} cartes, {lo:.1f} px/m, atlas rempli à {rempli:.0%}")

    def uv(self, i, p):
        """Points (n, 3) → uv d'atlas (origine en bas à gauche)."""
        r = self.rects[i]
        d = p - r["o"]
        x, y, w, h = r["px"]
        u = (x + np.clip(d @ r["t"] / r["w"], 0, 1) * w) / self.taille
        v = (y + np.clip(d @ r["b"] / r["h"], 0, 1) * h) / self.taille
        return np.stack([u, v], -1)


def _lire(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(o.matrix_world)
    if o.matrix_world.determinant() < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def rassembler(tailles, longueur=0.72):
    """Renvoie (cartes par salle, lots par salle, dynamiques, portes, instances)."""
    sc = bpy.context.scene
    objets = [o for o in sc.objects if o.type == "MESH" and len(o.data.polygons)]
    dyn, portes, decor, inst, statiques = [], [], [], [], []
    for o in objets:
        n = o.name
        if n.startswith(EXCLUS):
            continue
        if n in ("DOOR_L", "DOOR_R"):
            portes.append(o)
        elif n.startswith(DYN):
            dyn.append(o)
        elif n.startswith(DECOR):
            decor.append(o)
        elif n.startswith(INSTANCES):
            inst.append(o)
        else:
            statiques.append(o)

    salles = list(SALLES) + ["ext"]
    cartes = {k: Cartes(k) for k in salles}
    faces = defaultdict(lambda: defaultdict(list))   # salle → normale arrondie → [(décalage, objet, face)]
    bms = []
    stats = defaultdict(int)
    for oi, o in enumerate(statiques):
        bm = _lire(o)
        noms = [s.material.name if s.material else "M_Plaster" for s in o.material_slots] or ["M_Plaster"]
        ls = bm.faces.layers.int.new("salle")
        lc = bm.faces.layers.int.new("carte")
        ext = o.name.startswith("Ext_")
        jeter = []
        bm.faces.ensure_lookup_table()
        for f in bm.faces:
            f.normal_update()
            f[lc] = -1
            c = f.calc_center_median()
            k = "ext" if ext else salle_de(c + f.normal * 0.06)
            mat = noms[min(f.material_index, len(noms) - 1)]
            if k is None or f.calc_area() < 1e-8:
                jeter.append(f)
                stats["cachées"] += 1
                continue
            f[ls] = salles.index(k)
            if mat in VERRES or mat in LUMINEUX or mat in (VERRE_CIEL, "M_Mirror", "M_HillGrass"):
                continue
            zmax = max(v.co.z for v in f.verts)
            if mat in SOLS | {"M_Gold", "M_WoodDark", "M_RedWall"} and zmax < 0.075 and f.normal.z > 0.25 and not ext:
                faces[k]["sol"].append((0.0, oi, f.index))
            elif f.calc_area() > 2e-4:
                n = f.normal
                cle = (round(n.x * 50) / 50, round(n.y * 50) / 50, round(n.z * 50) / 50)
                faces[k][cle].append((n.dot(c), oi, f.index))
        bms.append((o, bm, noms, jeter))
    for o, bm, noms, jeter in bms:
        bm.faces.ensure_lookup_table()

    # regroupement par plan, puis par îlot, puis rectangle
    for k in salles:
        for cle, lst in faces[k].items():
            lst.sort(key=lambda t: t[0])
            groupes, cour = [], [lst[0]]
            for it in lst[1:]:
                if it[0] - cour[-1][0] > 0.012 or it[0] - cour[0][0] > 0.045:
                    groupes.append(cour)
                    cour = []
                cour.append(it)
            groupes.append(cour)
            n = Vector((0, 0, 1)) if cle == "sol" else Vector(cle).normalized()
            t, bb = base_plan(n)
            for g in groupes:
                fs = [bms[oi][1].faces[fi] for _, oi, fi in g]
                aire = sum(f.calc_area() for f in fs)
                if aire < 0.12:
                    continue
                rect = []
                for f in fs:
                    us = [v.co.dot(t) for v in f.verts]
                    vs = [v.co.dot(bb) for v in f.verts]
                    rect.append((min(us), min(vs), max(us), max(vs)))
                R = np.array(rect)
                pas = 0.2 if k != "ext" else 0.6
                u0, v0 = R[:, 0].min(), R[:, 1].min()
                G = np.floor((R - [u0, v0, u0, v0]) / pas + [1e-6, 1e-6, -1e-6, -1e-6]).astype(int)
                gw, gh = G[:, 2].max() + 1, G[:, 3].max() + 1
                if gw * gh > 4e6:
                    continue
                occ = np.zeros((gh, gw), bool)
                for a, c_, d, e in G:
                    occ[c_:e + 1, a:d + 1] = True
                lab, nb = ndi.label(occ, np.ones((3, 3)))
                ident = lab[np.clip(G[:, 1], 0, gh - 1), np.clip(G[:, 0], 0, gw - 1)]
                for i in range(1, nb + 1):
                    ix = np.nonzero(ident == i)[0]
                    if not len(ix):
                        continue
                    a0, b0, a1, b1 = R[ix, 0].min(), R[ix, 1].min(), R[ix, 2].max(), R[ix, 3].max()
                    w, h = a1 - a0, b1 - b0
                    plein = sum(fs[j].calc_area() for j in ix) / max(1e-6, w * h)
                    mini, aire_min = (0.34, 0.40) if k != "ext" else (1.6, 14.0)
                    if cle != "sol" and (min(w, h) < mini or w * h < aire_min or plein < 0.22):
                        continue
                    if k == "ext" and (abs((a0 + a1) / 2) > 60 or w * h > 9000):
                        continue
                    dmax = max(g[j][0] for j in ix) if cle != "sol" else max(v.co.z for j in ix for v in fs[j].verts)
                    zc = (n * dmax + t * (a0 + a1) / 2 + bb * (b0 + b1) / 2).z
                    poids = 1.0
                    if k != "ext":
                        if n.z < -0.7:
                            poids = 0.62
                        elif zc > SALLES[k]["h"] - 0.2:
                            poids = 0.5
                    o3 = n * (dmax + 0.004) + t * a0 + bb * b0
                    ci = cartes[k].ajouter(o3, t, bb, n, w, h, poids)
                    for j in ix:
                        fs[j][bms[g[j][1]][1].faces.layers.int["carte"]] = ci

    # surfaces peintes par le site : une carte chacune, dans leur propre plan
    dynamiques = []
    for o in dyn + decor:
        me, M = o.data, o.matrix_world
        p = np.array([M @ v.co for v in me.vertices])
        poly = me.polygons[0]
        n = (M.to_3x3() @ poly.normal).normalized()
        uvl = me.uv_layers["UVMap"].data
        L = list(poly.loop_indices)
        V = [me.loops[i].vertex_index for i in L]
        U = np.array([uvl[i].uv[:] for i in L])
        A = np.c_[U, np.ones(len(U))]
        sol, *_ = np.linalg.lstsq(A, p[V], rcond=None)
        T, B, O = sol
        w, h = np.linalg.norm(T), np.linalg.norm(B)
        k = salle_de(Vector(p.mean(0)) + n * 0.06) or "ext"
        ci = None
        if w > 0.02 and h > 0.02:
            ci = cartes[k].ajouter(O + np.array(n) * 0.004, T / w, B / h, n, w, h, 1.35 if k != "ext" else 3.0, nom=o.name)
        dynamiques.append(dict(nom=o.name, salle=k, p=p[V], uv=U, n=np.array(n), carte=ci, matiere=o.material_slots[0].material if o.material_slots else None, decor=o.name.startswith(DECOR)))

    for k in salles:
        if cartes[k].rects:
            cartes[k].ranger(tailles[k])

    # redécoupe des longues arêtes des faces éclairées aux sommets, puis extraction par coin
    lots = {k: [] for k in salles}
    for o, bm, noms, jeter in bms:
        bmesh.ops.delete(bm, geom=[f for f in jeter if f.is_valid], context="FACES")
        lc, ls = bm.faces.layers.int["carte"], bm.faces.layers.int["salle"]
        for _ in range(1):
            par_coupe = defaultdict(list)
            for e in bm.edges:
                L = e.calc_length()
                fl = [f for f in e.link_faces if f[lc] < 0]
                if not fl:
                    continue
                m = longueur if fl[0][ls] != len(salles) - 1 else 2.2
                if L > m * 1.4:
                    par_coupe[min(60, math.ceil(L / m) - 1)].append(e)
            for c, es in sorted(par_coupe.items(), reverse=True):
                es = [e for e in es if e.is_valid]
                if es:
                    bmesh.ops.subdivide_edges(bm, edges=es, cuts=c, use_grid_fill=True)
        me = bpy.data.meshes.new("_lot")
        bm.to_mesh(me)
        bm.free()
        extraire(me, noms, salles, lots)
        bpy.data.meshes.remove(me)
    print("faces cachées retirées :", stats["cachées"], "| triangles :", {k: sum(len(x["tri"]) for x in v) for k, v in lots.items()})
    return cartes, lots, dynamiques, portes, inst


PILASTRES_EST = ((12.30, 11.60), (16.40, 16.40), (20.50, 21.20))   # axe d'origine, axe de la fenêtre voisine


def ranger_pilastres(co, moulure):
    """Façade de l'aile est : chaque pilastre montait à travers une fenêtre. Il se range sous l'appui, dans l'axe de sa
    baie, son chapiteau contre le bandeau. `moulure` : sommets de la matière des moulures. Rend les positions neuves,
    puis celles où lire la lumière déjà cuite. Sans effet sur une façade déjà corrigée."""
    neuf, lire = co.copy(), co.copy()
    z = co[:, 2]
    cadre = moulure & (np.abs(co[:, 1] + 6.305) < 0.06) & (z > 1.13) & (z < 5.15)
    for xa, xb in PILASTRES_EST:
        dx = np.abs(co[:, 0] - xa)      # les moulures longues ont aussi des sommets ici, mais près de l'axe
        fut, chapiteau = cadre & (dx > 0.195) & (dx < 0.23), cadre & (dx > 0.255) & (dx < 0.285)
        if not (chapiteau & (z > 3.5)).any():
            continue
        neuf[fut | chapiteau, 0] += xb - xa
        neuf[chapiteau, 2] -= 2.09
        neuf[fut, 2] = lire[fut, 2] = 1.14 + (z[fut] - 1.14) * 0.4775
    return neuf, lire


def extraire(me, noms, salles, lots, salle_fixe=None):
    """Maillage Blender → tableaux par coin, séparés par salle."""
    if not len(me.polygons):
        return
    me.calc_loop_triangles()
    nl = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    lv = np.empty(nl, np.int32); me.loops.foreach_get("vertex_index", lv)
    nor = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get("vector", nor); nor = nor.reshape(-1, 3)
    uvl = me.uv_layers.get("UVMap") or (me.uv_layers[0] if me.uv_layers else None)
    uv = np.zeros(nl * 2, np.float32)
    if uvl:
        uvl.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    tv = np.full(nl, 0.5, np.float32)
    ca = me.color_attributes.get("TileVar")
    if ca and ca.domain == "CORNER":
        c4 = np.empty(nl * 4, np.float32); ca.data.foreach_get("color", c4); tv = c4.reshape(-1, 4)[:, 0]
    nt = len(me.loop_triangles)
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("loops", tl); tl = tl.reshape(-1, 3)
    tp = np.empty(nt, np.int32); me.loop_triangles.foreach_get("polygon_index", tp)
    mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("material_index", mi)
    def attr(nom):
        a = me.attributes.get(nom)
        x = np.full(len(me.polygons), -1, np.int32)
        if a:
            a.data.foreach_get("value", x)
        return x
    carte = attr("carte")
    sal = attr("salle") if salle_fixe is None else np.full(len(me.polygons), salles.index(salle_fixe))
    for s in np.unique(sal):
        t = sal[tp] == s
        lots[salles[s]].append(dict(co=co[lv], nor=nor, uv=uv, tv=tv, tri=tl[t], mat=np.array(noms, object)[np.minimum(mi[tp[t]], len(noms) - 1)], carte=carte[tp[t]]))
