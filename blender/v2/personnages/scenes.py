"""
Fichiers de production : une scène Blender par silhouette, telle que la décrit la direction artistique (un corps, sa tenue, son
squelette et ses animations ; trois têtes interchangeables), et sa planche de validation.

    node blender/v2/outils/animations.mjs                                     relève le jeu des personnages dans le site
    python -X utf8 blender/v2/personnages/scenes.py [silhouette ...]          → blender/v2/personnages/scenes/<silhouette>.blend
    python -X utf8 blender/v2/personnages/scenes.py --planches [silhouette ...]   → docs/captures/personnages/<silhouette>.jpg

Les textures restent dans assets/models/personnages : les scènes montrent ce que montre le site, sauf le fil des
étoffes et le grain de la peau, que le site tisse lui-même (assets/js/world/trames.js).
"""
import base64
import json
import os
import pickle
import shutil
import sys
import time

import bpy
import numpy as np
from bpy_extras import anim_utils
from mathutils import Matrix
from PIL import Image, ImageDraw, ImageFont
from scipy.spatial.transform import Rotation

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)

import atelier
from coiffure import verres
from corps import OS, PARENT
from formes import lineaire
from pose import B2S, matrices
from postures import POSTURES, a_l_echelle
from registre import PERSONNES, SILHOUETTES

RACINE = os.path.normpath(os.path.join(ICI, "..", "..", ".."))
CACHE = os.path.join(ICI, "..", "cache", "personnages")
SCENES = os.path.join(ICI, "scenes")
PLANCHES = os.path.join(RACINE, "docs", "captures", "personnages")
IPS = 30
L, H, AXE, SOL = 1920, 1080, 1225, 945                                       # planche : taille, milieu du groupe, ligne des pieds (pixels)
TITRES = dict(critique="Le Critique d'art", touriste="La Touriste", retraite="Le Retraité", etudiante="L'Étudiante en art", parent="Le Jeune papa", enfant="L'Enfant", createur="Manech")
S2B = np.eye(4)
S2B[:3, :3] = B2S.T
B2S4 = S2B.T


def lire(nom):
    return pickle.load(open(os.path.join(CACHE, nom + ".pkl"), "rb"))


def texture(nom, couleur):
    f = os.path.join(RACINE, "assets", "models", "personnages", nom + ".webp")
    im = bpy.data.images.load(f, check_existing=True)
    im.colorspace_settings.name = "sRGB" if couleur else "Non-Color"
    return im


def matiere(nom, sang):
    """Couleur cuite × teinte de peau de la personne (couleur de l'objet), relief sur deux canaux, rugosité dans le bleu."""
    m = bpy.data.materials.new(nom)
    t = m.node_tree
    N, L = t.nodes, t.links
    p = next(n for n in N if n.type == "BSDF_PRINCIPLED")

    def noeud(genre, x, y, **k):
        n = N.new(genre)
        n.location = (x, y)
        for a, b in k.items():
            setattr(n, a, b)
        return n

    c = noeud("ShaderNodeTexImage", -1100, 300, image=texture(nom, True))
    r = noeud("ShaderNodeTexImage", -1100, -200, image=texture(nom + "_relief", False))
    peau, metal = noeud("ShaderNodeAttribute", -1100, 700, attribute_name="peau"), noeud("ShaderNodeAttribute", -500, 200, attribute_name="metal")
    qui = noeud("ShaderNodeObjectInfo", -1100, 900)
    teint = noeud("ShaderNodeMix", -800, 700, data_type="RGBA")
    teint.inputs[6].default_value = (1, 1, 1, 1)
    L.new(peau.outputs["Fac"], teint.inputs[0])
    L.new(qui.outputs["Color"], teint.inputs[7])
    x = noeud("ShaderNodeMix", -500, 500, data_type="RGBA", blend_type="MULTIPLY")
    x.inputs[0].default_value = 1
    L.new(c.outputs["Color"], x.inputs[6])
    L.new(teint.outputs[2], x.inputs[7])
    L.new(x.outputs[2], p.inputs["Base Color"])
    # rouge et vert : la pente du relief ; le troisième axe s'en déduit
    s = noeud("ShaderNodeSeparateColor", -800, -200)
    L.new(r.outputs["Color"], s.inputs[0])
    L.new(s.outputs["Blue"], p.inputs["Roughness"])
    v = noeud("ShaderNodeInvert", -620, -330)                                 # le vert du site descend, celui de Blender monte
    L.new(s.outputs["Green"], v.inputs["Color"])
    def calcul(op, a, b, x, y):
        n = noeud("ShaderNodeMath", x, y, operation=op)
        for i, e in enumerate((a, b)):
            if e is None:
                continue
            L.new(e, n.inputs[i]) if hasattr(e, "links") else setattr(n.inputs[i], "default_value", e)
        return n.outputs[0]
    gx, gy = (calcul("MULTIPLY_ADD", s.outputs[k], 2.0, -620, y) for k, y in (("Red", -480), ("Green", -640)))
    for g in (gx, gy):
        g.node.inputs[2].default_value = -1.0
    z2 = calcul("SUBTRACT", calcul("SUBTRACT", 1.0, calcul("MULTIPLY", gx, gx, -460, -480), -300, -480), calcul("MULTIPLY", gy, gy, -460, -640), -140, -560)
    z = calcul("MULTIPLY_ADD", calcul("SQRT", calcul("MAXIMUM", z2, 0.0, 20, -560), None, 180, -560), 0.5, 340, -560)
    z.node.inputs[2].default_value = 0.5
    u = noeud("ShaderNodeCombineColor", 500, -400)
    L.new(s.outputs["Red"], u.inputs[0])
    L.new(v.outputs[0], u.inputs[1])
    L.new(z, u.inputs[2])
    nm = noeud("ShaderNodeNormalMap", 680, -400)
    L.new(u.outputs[0], nm.inputs["Color"])
    L.new(nm.outputs[0], p.inputs["Normal"])
    L.new(metal.outputs["Fac"], p.inputs["Metallic"])
    p.location, next(n for n in N if n.type == "OUTPUT_MATERIAL").location = (900, 200), (1250, 200)
    vernis = noeud("ShaderNodeAttribute", 500, 380, attribute_name="vernis")                    # humidité de l'œil, cuir verni : une couche mince et lisse
    L.new(vernis.outputs["Fac"], p.inputs["Coat Weight"])
    p.inputs["Coat Roughness"].default_value = 0.04
    d = calcul("MULTIPLY", peau.outputs["Fac"], 0.16, 500, 100)
    L.new(d, p.inputs["Subsurface Weight"])
    p.inputs["Subsurface Radius"].default_value = tuple(float(a) for a in np.maximum(lineaire(sang), 0.02) / lineaire(sang).max())
    p.inputs["Subsurface Scale"].default_value = 0.012
    return m


def maillage(nom, s, mat):
    """Le maillage du site, sommets des coutures ressoudés ; plis et lissés repris des normales exportées."""
    cle = np.concatenate([np.round(s["v"] * 1e5), s["os"], np.round(s["poids"] * 255)], 1).astype(np.int64)
    _, premier, vers = np.unique(cle, axis=0, return_index=True, return_inverse=True)
    vers = vers.ravel()
    v, t = s["v"][premier], vers[s["t"]]
    bon = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    t, coin = t[bon], s["t"][bon].ravel()
    me = bpy.data.meshes.new(nom)
    me.from_pydata(v.tolist(), [], t.tolist())
    uv = me.uv_layers.new(name="Depliage")
    q = s["uv"][coin].copy()
    q[:, 1] = 1 - q[:, 1]
    uv.uv.foreach_set("vector", q.astype(np.float32).ravel())
    peau, metal, rug, reflet = s["fait"][premier].T
    metal = metal > 0.97                                                                     # en dessous, c'est un numéro de trame (etoffe.py)
    for nom_a, x in (("peau", peau), ("metal", metal)):
        a = me.attributes.new(nom_a, "FLOAT", "POINT")
        a.data.foreach_set("value", x.astype(np.float32))
    a = me.attributes.new("vernis", "FLOAT", "POINT")
    a.data.foreach_set("value", np.where(reflet > 0, atelier.VERNIS["oeil"][0], np.where(~metal & (rug < 0.24), atelier.VERNIS["vernis"][0], 0)).astype(np.float32))
    me.polygons.foreach_set("use_smooth", np.ones(len(t), bool))
    me.normals_split_custom_set(s["n"][coin].tolist())
    me.materials.append(mat)
    me.update()
    return me, s["os"][premier], s["poids"][premier]


def squelette(nom, j):
    """Les vingt-cinq os du site. Un os de membre va d'une articulation à la suivante ; ceux du visage pointent vers l'avant."""
    d = bpy.data.armatures.new(nom)
    a = bpy.data.objects.new(nom, d)
    bpy.context.scene.collection.objects.link(a)
    bpy.context.view_layer.objects.active = a
    bpy.ops.object.mode_set(mode="EDIT")
    suite = {f"{x}{c}": f"{y}{c}" for x, y in (("bras", "avant"), ("avant", "main"), ("cuisse", "jambe"), ("jambe", "pied")) for c in "GD"}
    suite.update(bassin="torse", torse="tete")
    bouts = dict(tete=(0, 0, 0.30), pan=(0, 0, -0.12), meche=(0, 0, -0.12), poche=(0.05, -0.03, 0.20))
    P = {o: np.array(j.get(o, j["jambeG" if o == "poche" else "tete"]), float) for o in OS}
    for o in OS:
        b = d.edit_bones.new(o)
        b.head = P[o]
        if o in suite:
            b.tail = P[suite[o]]
        elif o.startswith("main"):
            u = P[o] - P["avant" + o[-1]]
            b.tail = P[o] + u / np.linalg.norm(u) * 0.11
        elif o.startswith("pied"):
            b.tail = P[o] + np.array([0, -0.13, -P[o][2] * 0.75])
        else:
            b.tail = P[o] + np.array(bouts.get(o, (0, -0.05, 0)))
        if PARENT[o]:
            b.parent = d.edit_bones[PARENT[o]]
    bpy.ops.object.mode_set(mode="OBJECT")
    d.display_type = "STICK"
    a.show_in_front = True
    for n, os_ in (("Corps", OS[:15]), ("Visage", OS[15:22]), ("Souples", OS[22:])):
        c = d.collections.new(n)
        for o in os_:
            c.assign(d.bones[o])
    return a


def habiller(nom, me, os_, poids, sque, teint, coll):
    o = bpy.data.objects.new(nom, me)
    coll.objects.link(o)
    o.color = (*teint, 1)
    o.parent = sque
    if not o.vertex_groups:                                                   # ils appartiennent au maillage : le corps commun ne les reçoit qu'une fois
        for i, b in enumerate(OS):
            g = o.vertex_groups.new(name=b)
            for k in range(os_.shape[1]):
                x = np.nonzero((os_[:, k] == i) & (poids[:, k] > 1e-3))[0]
                for w in np.unique(np.round(poids[x, k], 3)):
                    g.add(x[np.abs(poids[x, k] - w) < 5e-4].tolist(), float(w), "ADD")
    m = o.modifiers.new("Squelette", "ARMATURE")
    m.object = sque
    m.use_deform_preserve_volume = False
    return o


def reperes(sque):
    return np.stack([np.array(sque.data.bones[o].matrix_local) for o in OS])


def brider(sque, j, cils):
    """
    Bornes des os du visage, dans le repère de l'os : le regard s'arrête où l'arrête le site, une paupière ne descend pas plus bas que sa
    fermeture (`cils`), la mâchoire ne s'ouvre que dans un sens. Les angles s'écrivent comme dans le jeu : bas-haut, côté, bascule.
    """
    jeu = dict(machoire=((-3, 16), (-2, 2), (-2, 2)))
    for c, k in zip("GD", cils):
        jeu["oeil" + c] = ((-16, 20), (-28, 28), (-1, 1))
        jeu["paupiere" + c] = ((-6, k), (0, 0), (0, 0))
        jeu["sourcil" + c] = ((-34, 12), (-2, 2), (-14, 14))
    J = {k: np.array(v, float) for k, v in j.items()}
    repos = reperes(sque)
    for o, bornes in jeu.items():
        A = []
        for x in np.array(np.meshgrid(*[(a, 0, b) for a, b in bornes])).reshape(3, -1).T:
            M = matrices(J, {o: tuple(x)})
            S = np.stack([S2B @ np.vstack([np.asarray(M.get(q, M.get(PARENT[q], M["tete"])))[:3], [0, 0, 0, 1]]) @ B2S4 for q in OS])
            A.append(Matrix(en_base(S, repos)[OS.index(o), :3, :3]).to_euler("XYZ"))
        A = np.array(A)
        b = sque.pose.bones[o].constraints.new("LIMIT_ROTATION")
        b.name, b.owner_space, b.euler_order = "Bornes du jeu", "LOCAL", "XYZ"
        for i, a in enumerate("xyz"):
            setattr(b, "use_limit_" + a, True)
            setattr(b, "min_" + a, float(A[:, i].min()) - 1e-4)
            setattr(b, "max_" + a, float(A[:, i].max()) + 1e-4)


def en_base(S, repos):
    """Matrices de peau (…, os, 4, 4) → transformation propre de chaque os, relative à son parent."""
    inv = np.linalg.inv(repos)
    r = np.empty_like(S)
    for i, o in enumerate(OS):
        X = S[..., i, :, :]
        if PARENT[o]:
            X = np.linalg.inv(S[..., OS.index(PARENT[o]), :, :]) @ X
        r[..., i, :, :] = inv[i] @ X @ repos[i]
    return r


def poser(sque, S):
    b = en_base(S, reperes(sque))
    for i, o in enumerate(OS):
        p = sque.pose.bones[o]
        p.rotation_mode = "QUATERNION"
        q = Rotation.from_matrix(b[i, :3, :3]).as_quat()
        p.location, p.rotation_quaternion = b[i, :3, 3], (q[3], *q[:3])


def posture(nom, e, j, laquelle, vers=None, cils=(0, 0)):
    """Matrices de peau d'une posture du registre, repère de Blender ; `vers` : azimut que cherchent les yeux, dans les limites du site."""
    a = dict(a_l_echelle(POSTURES[nom][laquelle], e))
    if vers is not None:
        tete = np.sum([a.get(o, (0, 0, 0)) for o in ("bassin", "torse", "tete")], 0)
        x, y = float(np.clip(-tete[0], -13, 17)), float(np.clip(vers - tete[1], -24, 24))
        a.update(oeilG=(x, y, 0), oeilD=(x, y, 0), **{"paupiere" + c: (float(np.clip(x * 0.6, -5, k * 0.4)), 0, 0) for c, k in zip("GD", cils)})
    M = matrices({k: np.array(v, float) for k, v in j.items()}, a)
    return np.stack([S2B @ np.vstack([np.asarray(M.get(o, M.get(PARENT[o], M["tete"])))[:3], [0, 0, 0, 1]]) @ B2S4 for o in OS])


def animation(nom, clip, repos):
    n = clip["images"]
    a = np.frombuffer(base64.b64decode(clip["os"]), np.float32).reshape(n, len(OS), 3, 4).astype(float)
    S = np.zeros((n, len(OS), 4, 4))
    S[:, :, :3], S[:, :, 3, 3] = a, 1
    b = en_base(S2B @ S @ B2S4, repos)
    act = bpy.data.actions.new(nom)
    act.use_fake_user = True
    act.use_cyclic = bool(clip["boucle"])
    act.use_frame_range = True
    act.frame_start, act.frame_end = 1, n + bool(clip["boucle"])
    fente = act.slots.new(id_type="OBJECT", name="Personnage")
    canaux = anim_utils.action_ensure_channelbag_for_slot(act, fente)
    images = np.arange(1, n + 1 + bool(clip["boucle"]), dtype=float)

    def courbe(chemin, i, groupe, y):
        if clip["boucle"]:
            y = np.append(y, y[0])
        fc = canaux.fcurves.new(chemin, index=i, group_name=groupe)
        if np.ptp(y) < 1e-6:
            fc.keyframe_points.insert(1, float(y[0]))
            return
        fc.keyframe_points.add(len(y))
        fc.keyframe_points.foreach_set("co", np.stack([images, y], 1).astype(np.float32).ravel())
        fc.keyframe_points.foreach_set("interpolation", np.ones(len(y), np.uint8))           # linéaire : une clé par image
        fc.update()

    for i, o in enumerate(OS):
        q = Rotation.from_matrix(b[:, i, :3, :3]).as_quat()[:, [3, 0, 1, 2]]
        for k in range(1, n):
            if q[k] @ q[k - 1] < 0:
                q[k] = -q[k]
        for c in range(4):
            courbe(f'pose.bones["{o}"].rotation_quaternion', c, o, q[:, c])
        if np.abs(b[:, i, :3, 3]).max() > 1e-4:
            for c in range(3):
                courbe(f'pose.bones["{o}"].location', c, o, b[:, i, c, 3])
    return act


def lunettes(lentilles):
    """Les verres que le site dessine d'après les mêmes mesures : presque rien, un reflet qui grandit de biais."""
    p = verres(lentilles)
    me = bpy.data.meshes.new("verres")
    me.from_pydata(p.v.tolist(), [], p.t.tolist())
    me.polygons.foreach_set("use_smooth", np.ones(len(p.t), bool))
    me.materials.append(atelier.matiere("verre"))
    me.update()
    return me


def scene(nom, fois=1):
    """Monte la silhouette et ses personnes ; renvoie [(squelette, corps, tête, articulations, personne, cils)]."""
    atelier.vider()
    atelier.studio()
    bpy.context.scene.render.fps = IPS
    k = SILHOUETTES[nom]
    pers = [p for p in PERSONNES if p[2] == nom] * fois
    coll = bpy.data.collections.new(TITRES[nom])
    bpy.context.scene.collection.children.link(coll)
    corps = maillage(nom + "_corps", lire(nom)["sommets"], matiere(nom, pers[0][5]))
    r = []
    for i, p in enumerate(pers):
        t = lire(p[0])
        s = squelette(p[1], t["articulations"])
        bpy.context.scene.collection.objects.unlink(s)
        coll.objects.link(s)
        s.location.x = (i - (len(pers) - 1) / 2) * 1.05
        teint = lineaire(p[4])
        c = habiller(p[1] + ".corps", corps[0], corps[1], corps[2], s, teint, coll)
        me = maillage(p[0] + "_tete", t["sommets"], matiere(p[0], p[5]))
        h = habiller(p[1] + ".tete", *me, s, teint, coll)
        if t.get("verres"):
            g = lunettes(t["verres"])
            n = len(g.vertices)
            habiller(p[1] + ".verres", g, np.full((n, 1), OS.index("tete")), np.ones((n, 1)), s, teint, coll)
        brider(s, t["articulations"], t["cils"])
        r.append((s, c, h, t["articulations"], p, t["cils"]))
    return r


def sauvegarder(f):
    """Une scène déjà enregistrée n'est jamais écrasée sans copie datée."""
    if os.path.exists(f):
        d = os.path.join(os.path.dirname(f), "sauvegardes")
        os.makedirs(d, exist_ok=True)
        date = time.strftime("%Y%m%d-%H%M%S", time.localtime(os.path.getmtime(f)))
        shutil.copy2(f, os.path.join(d, os.path.basename(f)[:-6] + "-" + date + ".blend"))


def enregistrer(nom):
    r = scene(nom)
    clips = json.load(open(os.path.join(CACHE, "animations.json"), encoding="utf-8"))
    assert clips["os"] == OS and clips["ips"] == IPS
    premier = r[0][0]
    actes = {c: animation(f"{nom} {c}", x, reperes(premier)) for c, x in clips["corps"][nom].items()}
    for s, *_ in r:
        s.animation_data_create().action = actes["attente"]
        s.animation_data.action_slot = actes["attente"].slots[0]
        for p in s.pose.bones:
            p.rotation_mode = "QUATERNION"
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, int(actes["attente"].frame_end) - 1
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    sc.collection.objects.link(cam)
    cam.location, cam.rotation_euler, cam.data.lens = (0, -7.2, 1.15), (np.radians(88.6), 0, 0), 70
    sc.camera = cam
    for s, _, _, j, p, _ in r:                                                # un gros plan par visage : Ctrl + pavé 0 sur la caméra voulue
        yeux = (np.array(j["oeilG"]) + np.array(j["oeilD"])) / 2
        v = bpy.data.objects.new("Visage " + p[1], bpy.data.cameras.new("Visage " + p[1]))
        sc.collection.objects.link(v)
        v.location, v.rotation_euler, v.data.lens = (s.location.x + 0.42, -1.75, yeux[2] + 0.02), (np.radians(90), 0, np.radians(13.5)), 85
        v.data.clip_start = 0.05
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    os.makedirs(SCENES, exist_ok=True)
    f = os.path.join(SCENES, nom + ".blend")
    sauvegarder(f)
    # les images se retrouvent depuis le dossier des scènes, où que soit le dépôt
    for im in bpy.data.images:
        if im.source == "FILE":
            im.filepath = "//../../../../assets/models/personnages/" + os.path.basename(im.filepath)
    # l'explorateur de fichiers de Blender retient le dossier personnel de la machine : il ne doit pas partir dans le dépôt
    for espace in (e for ecran in bpy.data.screens for zone in ecran.areas for e in zone.spaces):
        if espace.type == "FILE_BROWSER" and espace.params:
            espace.params.directory = b"/" * 500                      # recouvre tout l'ancien texte, que Blender garde au-delà du nouveau
            espace.params.directory = b"//"
    bpy.ops.wm.save_as_mainfile(filepath=f, compress=True, relative_remap=False, check_existing=False)
    print(f"{nom} : {os.path.getsize(f) // 1024} Ko, {len(bpy.data.actions)} animations, {len(r)} personne(s)", flush=True)


def points(o):
    """Sommets d'un objet évalué, dans le repère de la scène."""
    v = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get("co", v)
    m = np.array(o.matrix_world)
    return v.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]


def ranger(r):
    """Tourne les personnes de trois quarts et les range côte à côte, à écart égal, chacune sur la largeur qu'elle occupe. Renvoie leur hauteur et celle à cadrer."""
    for s, *_ in r:
        s.rotation_euler.z = np.radians(-26)
    vue = bpy.context.evaluated_depsgraph_get()
    vue.update()
    bords, haut = [], 0
    for s, c, h, *_ in r:
        p = np.concatenate([points(o.evaluated_get(vue)) for o in (c, h)])
        bords.append((p[:, 0].min() - s.location.x, p[:, 0].max() - s.location.x))
        haut = max(haut, float(p[:, 2].max()))
    ecart = 0.08 * haut
    large = sum(b - a for a, b in bords) + ecart * (len(r) - 1)
    cadre = H * max(large / 1310, haut / 830)
    x = -large / 2
    for (s, *_), (a, b) in zip(r, bords):
        s.location.x = x - a
        s.rotation_euler.z -= np.arctan2(s.location.x, 3 * cadre)             # la perspective ne tourne pas ceux des côtés
        x += b - a + ecart
    return haut, cadre


def adoucir(r):
    """
    L'ombre propre est déjà dans les couleurs : une part de l'ambiance vient donc des matières elles-mêmes et l'appoint ne porte pas
    d'ombre, comme dans le musée. Sans cela, le coin des yeux et les plis noirciraient deux fois.
    """
    ciel = next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == "MAP_RANGE")
    ciel.inputs["To Min"].default_value = 0.34
    bpy.data.lights["appoint"].use_shadow = False
    for m in {o.data.materials[0] for _, c, h, *_ in r for o in (c, h)}:
        p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        m.node_tree.links.new(p.inputs["Base Color"].links[0].from_socket, p.inputs["Emission Color"])
        p.inputs["Emission Strength"].default_value = 0.30


def planche(nom, ech=96):
    """
    Planche 16:9 : les trois variantes de trois quarts, le regard vers nous, et le corps commun de face, de profil et de dos. Manech
    n'a pas de variante : trois attitudes à la place.
    """
    seul = nom == "createur"
    r = scene(nom, 3 if seul else 1)
    adoucir(r)
    e = SILHOUETTES[nom]["echelle"]
    os.makedirs(PLANCHES, exist_ok=True)
    tmp = os.path.join(PLANCHES, "_" + nom)
    tenues = ("debout", "observe", "salut") if seul else ("observe" if nom == "enfant" else "debout",) * 3
    legendes = [("", t) for t in ("Au contrôle des billets", "Devant une œuvre", "Un signe de la main")] if seul else [(f"VARIANTE {x}", p[1]) for x, (*_, p, _) in zip("ABC", r)]
    for (s, _, _, j, _, cils), t in zip(r, tenues):
        poser(s, posture(nom, e, j, t, 26, cils))
    haut, cadre = ranger(r)
    places = [AXE + s.location.x * H / cadre for s, *_ in r]
    atelier.photographier(tmp + "_trio", [(0, 3, (0, 0, cadre * (SOL / H - 0.5)), cadre)], (L, H), ech, bords=(1, 1), decale=(AXE - L / 2) / H)
    for s, *_ in r[1:]:
        for o in s.children:
            o.hide_render = True
    s, _, _, j, _, cils = r[0]
    s.location.x, s.rotation_euler.z = 0, 0
    poser(s, posture(nom, e, j, tenues[0], 0, cils))
    atelier.photographier(tmp + "_vues", [(a, 2, (0, 0, haut * 0.525), haut * 1.22) for a in (0, 90, 180)], (400, 316), ech, colonnes=1, bords=(110, 24))
    fond = Image.new("RGBA", (L, H), "#EAECEF")
    fond.alpha_composite(Image.open(tmp + "_trio.png"))
    fond.alpha_composite(Image.open(tmp + "_vues.png"), (130, 112))
    d = ImageDraw.Draw(fond)
    P = lambda f, t: ImageFont.truetype(os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", f), t)
    encre, bordeaux = "#2B1B17", "#6B1E2E"
    d.text((56, 44), TITRES[nom], fill=bordeaux, font=P("georgiab.ttf", 40))
    for i, t in enumerate(("FACE", "PROFIL", "DOS")):
        d.text((56, 262 + i * 316), t, fill=encre, font=P("segoeuib.ttf", 17))
    for x, (petit, grand) in zip(places, legendes):
        d.text((x, 1000), petit, fill=bordeaux, font=P("segoeuib.ttf", 17), anchor="ms")
        d.text((x, 1036), grand, fill=encre, font=P("georgia.ttf", 27), anchor="ms")
    f = os.path.join(PLANCHES, nom + ".jpg")
    fond.convert("RGB").save(f, quality=90)
    for x in ("_trio.png", "_vues.png"):
        os.remove(tmp + x)
    print(f"{nom} : planche {os.path.getsize(f) // 1024} Ko", flush=True)


if __name__ == "__main__":
    noms = [x for x in sys.argv[1:] if not x.startswith("--")] or list(SILHOUETTES)
    for x in noms:
        planche(x) if "--planches" in sys.argv else enregistrer(x)
