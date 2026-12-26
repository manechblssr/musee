"""
Atelier : une pièce = un maillage, sa couleur, sa finition et l'os qui la porte. Sert aussi à photographier les personnages
dans un studio neutre, pour les comparer aux planches de la direction artistique.
"""
import math
import os
from dataclasses import dataclass, field

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

import formes as f

# rugosité moyenne, spéculaire, diffusion sous la surface
FINITIONS = {
    "peau": (0.66, 0.42, 0.0012),
    "tissu": (0.86, 0.25, 0.0),
    "laine": (0.92, 0.2, 0.0),
    "cheveux": (0.55, 0.4, 0.0),
    "cuir": (0.42, 0.5, 0.0),
    "vernis": (0.12, 0.6, 0.0),
    "plastique": (0.34, 0.5, 0.0),
    "metal": (0.28, 1.0, 0.0),
    "papier": (0.9, 0.25, 0.0),
    "oeil": (0.06, 0.7, 0.0),
    "verre": (0.05, 0.6, 0.0),
}
# de combien la rugosité varie au fil de la matière, et sur quelle distance (mètres)
GRAIN = {"peau": (0.045, 0.010), "tissu": (0.045, 0.020), "laine": (0.040, 0.014), "cheveux": (0.070, 0.007), "cuir": (0.060, 0.024), "plastique": (0.030, 0.030), "papier": (0.030, 0.020)}


@dataclass
class Piece:
    nom: str
    v: np.ndarray
    t: np.ndarray
    couleur: np.ndarray                 # linéaire, par sommet
    finition: str = "tissu"
    os: object = "tete"                 # nom d'un os, ou fonction (v) -> {os: poids}
    budget: int = 400                   # triangles visés de près
    dense: float = 1.0                  # finesse relative dans la texture
    angle: float = 180.0                # au-delà, l'arête reste vive
    tete: bool = False                  # appartient à la tête (varie d'une personne à l'autre)
    chair: bool = False                 # la peau du personnage teinte la pièce
    cache: str | None = None            # groupe solidaire : ces pièces se masquent entre elles, l'envers enfoui disparaît
    bas: tuple | None = None            # (sommets, triangles) légers faits à la main
    loin: tuple | None = None           # pareil, pour la foule
    oeil: dict | None = None
    peindre: object = None              # peinture recalculée au pixel lors de la cuisson
    base: np.ndarray | None = None
    rugueux: object = None              # (v, n) -> rugosité par endroits ; sans elle, celle de la finition
    lentilles: list | None = None       # verres de lunettes : (centre, demi-axe en largeur, demi-axe en hauteur, carrure, demi-lune)
    garder: object = None               # (v) -> 0 à 1 : traits fins à épargner pendant l'allègement
    trame: str | None = None            # étoffe tissée par le site (etoffe.TRAMES) ; None : celle de la finition, "" : aucune
    piqures: list = field(default_factory=list)                                         # coutures à surpiquer (voir etoffe.piquer)
    quads: list = field(default_factory=list)


def sans_miettes(v, t, mini=60):
    """Retire les éclats laissés par les soustractions : moins de `mini` sommets, ou infimes à côté du morceau principal."""
    a = np.concatenate([t[:, 0], t[:, 1]])
    b = np.concatenate([t[:, 1], t[:, 2]])
    k, l = connected_components(coo_matrix((np.ones(len(a), np.int8), (a, b)), shape=(len(v), len(v))), directed=False)
    if k == 1:
        return v, t
    n = np.bincount(l, minlength=k)
    garde = n[l] >= max(mini, 0.006 * n.max())
    neuf = np.cumsum(garde) - 1
    return v[garde], neuf[t[garde[t[:, 0]]]]


def sculpter(nom, forme, pas, couleur, finition="tissu", bornes=None, peindre=None, **k):
    """Forme → pièce. `peindre(v, n, c)` peut modifier la couleur sommet par sommet."""
    v, t = sans_miettes(*f.mailler(forme, pas, bornes, nom=nom))
    base = np.asarray(f.lineaire(couleur) if isinstance(couleur, str) else couleur, float)
    c = np.tile(base, (len(v), 1))
    if peindre:
        c = peindre(v, f.normales(v, t), c)
    k.setdefault("rugueux", getattr(peindre, "rugueux", None))
    return Piece(nom, v, t, c, finition, peindre=peindre, base=base, **k)


def rugosite(p, v, n, ombre=None):
    """Rugosité de la pièce en des points de sa surface : par zones, avec un grain propre à la matière ; les creux (`ombre` proche de 0) sont plus mats."""
    r = np.array(p.rugueux(v, n), float) if p.rugueux else np.full(len(v), FINITIONS[p.finition][0])
    if p.finition in GRAIN:
        force, pas = GRAIN[p.finition]
        x, y, z = np.asarray(v, float).T / pas
        r = r + force * (np.sin(x + 1.9 * np.sin(y * 0.83 + 0.4)) + np.sin(z * 1.13 + 1.7 * np.sin(x * 0.71 + y * 0.37)) + np.sin(y * 1.31 + z * 0.59)) / 3
        if ombre is not None:
            r = r + 0.20 * (1 - ombre)
    return np.clip(r, 0.04, 0.98)


def melanger(c, teinte, m):
    """Peint `teinte` avec le masque m (0 à 1)."""
    if isinstance(teinte, str):
        teinte = f.lineaire(teinte)
    m = np.clip(np.asarray(m, float), 0, 1)[:, None]
    return c * (1 - m) + np.asarray(teinte) * m


# --- Blender ----------------------------------------------------------------

def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# couche de vernis (part, rugosité) : l'humidité de l'œil, le cirage
VERNIS = {"oeil": (0.35, 0.03), "vernis": (0.50, 0.05), "cuir": (0.12, 0.25)}


def matiere(finition):
    nom = "P_" + finition
    m = bpy.data.materials.get(nom)
    if m:
        return m
    m = bpy.data.materials.new(nom)
    N, L = m.node_tree.nodes, m.node_tree.links
    b = next(n for n in N if n.type == "BSDF_PRINCIPLED")
    r, s, sss = FINITIONS[finition]
    b.inputs["Roughness"].default_value = r
    g = N.new("ShaderNodeAttribute")
    g.attribute_name = "Rug"
    L.new(g.outputs["Fac"], b.inputs["Roughness"])
    b.inputs["Specular IOR Level"].default_value = s
    a = N.new("ShaderNodeAttribute")
    a.attribute_name = "Col"
    L.new(a.outputs["Color"], b.inputs["Base Color"])
    if sss:
        b.inputs["Subsurface Weight"].default_value = 1.0
        b.inputs["Subsurface Radius"].default_value = (1.0, 0.32, 0.18)
        b.inputs["Subsurface Scale"].default_value = sss
    if finition == "metal":
        b.inputs["Metallic"].default_value = 1.0
    if finition == "verre":                                                # on voit au travers ; seul le reflet, plus fort de biais, trahit le verre
        clair, miroir, mele, biais = (N.new("ShaderNode" + x) for x in ("BsdfTransparent", "BsdfAnisotropic", "MixShader", "Fresnel"))
        clair.inputs["Color"].default_value = (0.985, 0.99, 0.99, 1)
        miroir.inputs["Roughness"].default_value = 0.03
        biais.inputs["IOR"].default_value = 1.35
        L.new(biais.outputs[0], mele.inputs[0])
        L.new(clair.outputs[0], mele.inputs[1])
        L.new(miroir.outputs[0], mele.inputs[2])
        L.new(mele.outputs[0], next(n for n in N if n.type == "OUTPUT_MATERIAL").inputs["Surface"])
    if finition in VERNIS:
        b.inputs["Coat Weight"].default_value, b.inputs["Coat Roughness"].default_value = VERNIS[finition]
    if finition in ("tissu", "laine"):
        b.inputs["Sheen Weight"].default_value = 0.25
        b.inputs["Sheen Roughness"].default_value = 0.5
    return m


def maille(nom, v, t, couleur=None, finition="tissu", angle=180.0, quads=(), rug=None):
    me = bpy.data.meshes.new(nom)
    nv, nt, nq = len(v), len(t), len(quads)
    me.vertices.add(nv)
    me.vertices.foreach_set("co", np.asarray(v, np.float32).ravel())
    boucles = np.concatenate([np.asarray(t, np.int32).ravel(), np.asarray(quads, np.int32).ravel()]) if nq else np.asarray(t, np.int32).ravel()
    me.loops.add(len(boucles))
    me.loops.foreach_set("vertex_index", boucles)
    me.polygons.add(nt + nq)
    me.polygons.foreach_set("loop_start", np.concatenate([np.arange(nt) * 3, nt * 3 + np.arange(nq) * 4]).astype(np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(nt + nq, bool))
    if couleur is not None:
        a = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.concatenate([couleur, np.ones((nv, 1))], 1).astype(np.float32).ravel())
        a = me.attributes.new("Rug", "FLOAT", "POINT")
        a.data.foreach_set("value", np.broadcast_to(np.asarray(FINITIONS[finition][0] if rug is None else rug, np.float32), nv).copy())
    me.materials.append(matiere(finition))
    me.update()
    me.validate()
    if angle < 180:
        me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def montrer(pieces, decalage=(0, 0, 0)):
    obs = []
    for p in pieces:
        o = maille(p.nom, p.v, p.t, p.couleur, p.finition, p.angle, p.quads, rugosite(p, p.v, f.normales(p.v, p.t)))
        o.location = decalage
        obs.append(o)
    return obs


def studio(fond="#EAECEF"):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    sc.view_settings.look = "None"
    w = bpy.data.worlds.new("Studio")
    sc.world = w
    n = w.node_tree.nodes
    bg = next(x for x in n if x.type == "BACKGROUND")
    bg.inputs[0].default_value = (*f.lineaire(fond), 1)
    # l'objectif voit un fond clair, les personnages reçoivent une lumière plus douce
    L, lp, mr = w.node_tree.links, n.new("ShaderNodeLightPath"), n.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.72, 1.0
    L.new(lp.outputs["Is Camera Ray"], mr.inputs["Value"])
    L.new(mr.outputs["Result"], bg.inputs[1])
    for nom, pos, taille, watts, coul in (("cle", (-2.4, -3.4, 4.0), 1.8, 175, "#FFF1E0"), ("appoint", (3.4, -2.6, 2.2), 2.4, 55, "#E6EEFF"), ("contre", (1.6, 3.4, 3.6), 1.6, 130, "#FFF6EA")):
        l = bpy.data.lights.new(nom, "AREA")
        l.size, l.energy, l.color = taille, watts, f.lineaire(coul)
        o = bpy.data.objects.new(nom, l)
        o.location = pos
        o.rotation_euler = (Vector((0, 0, 1.0)) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(o)
    v = np.array([(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], float)
    maille("Sol", v, np.array([(0, 1, 2), (0, 2, 3)]), np.tile(f.lineaire(fond), (4, 1)), "papier")


def calque(im, bords):
    """Image transparente dont les ombres s'effacent avant les bords, sur `bords` = (en largeur, en hauteur) pixels."""
    a = np.asarray(im).astype(np.float32) / 255
    h, w = a.shape[:2]
    m = [np.clip((np.minimum(np.arange(n), np.arange(n)[::-1]) + 0.5) / max(b, 1e-3), 0, 1) for n, b in ((w, bords[0]), (h, bords[1]))]
    x, y = (k * k * (3 - 2 * k) for k in m)
    a[..., 3] *= np.where(a[..., 3] > 0.985, 1, y[:, None] * x[None])
    return Image.fromarray((a * 255 + 0.5).astype(np.uint8))


def photographier(chemin, vues, taille=(520, 780), ech=40, colonnes=None, bords=None, decale=0.0):
    """Une vue = (azimut, élévation, (x, y, z) visé, hauteur cadrée). Azimut 0 : de face ; positif : vers sa gauche.
    `bords` : au lieu d'un JPEG, un PNG à superposer, où le sol ne garde que les ombres (voir `calque`) ; `decale` : place le point visé
    à droite du centre, en part de la hauteur."""
    sc = bpy.context.scene
    sc.cycles.samples = ech
    sc.render.resolution_x, sc.render.resolution_y = taille
    cam = bpy.data.objects.get("Cam") or bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.sensor_fit = "VERTICAL"
    cam.data.sensor_height = 24
    cam.data.shift_x = -decale
    if bords:
        sc.render.film_transparent = True
        sc.render.image_settings.color_mode = "RGBA"
        bpy.data.objects["Sol"].is_shadow_catcher = True
    ims = []
    for i, (az, el, vise, haut) in enumerate(vues):
        a, e = math.radians(az), math.radians(el)
        D = haut * 3.0
        c = Vector(vise)
        cam.location = c + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * D
        cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = 24 * D / haut
        t = f"{chemin}_{i}.png"
        sc.render.filepath = t
        bpy.ops.render.render(write_still=True)
        ims.append(calque(Image.open(t).convert("RGBA"), bords) if bords else Image.open(t).convert("RGB"))
        os.remove(t)
    k = colonnes or len(ims)
    s = Image.new(ims[0].mode, (k * taille[0], math.ceil(len(ims) / k) * taille[1]))
    for i, im in enumerate(ims):
        s.paste(im, ((i % k) * taille[0], (i // k) * taille[1]))
    s.save(chemin + (".png" if bords else ".jpg"), quality=90)
    return s.size
