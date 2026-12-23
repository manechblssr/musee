"""
Socle commun des scripts Blender v2 du musée.

Tout tourne sans interface, avec le module officiel `bpy` (pip install bpy==5.3.1) :
    python -I blender/v2/construire.py

Les scripts lisent `musee_v2_depart.blend` (copie intacte de la scène d'origine) et n'écrivent
que dans `blender/v2/` et `assets/`. L'original `blender/musee.blend` n'est jamais ouvert en écriture.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
DEPART = os.path.join(ICI, "musee_v2_depart.blend")
SCENE_V2 = os.path.join(ICI, "musee_v2.blend")
PLAN = os.path.join(RACINE, "blender", "v2", "plan-depart.json")
CACHE = os.environ.get("MUSEE_CACHE", os.path.join(ICI, "cache"))

# les aides géométriques de la première version (MeshBuilder, palette) restent la référence
sys.path.insert(0, os.path.join(ICI, "outils"))

# Salles en mètres, repère Blender (x est, y nord, z haut)
SALLES = {
    "hall": dict(x=(-8.0, 8.0), y=(-8.0, 8.0), h=7.0),
    "rouge": dict(x=(-6.0, 6.0), y=(8.4, 40.4), h=8.0),
    "expo": dict(x=(8.4, 24.4), y=(-6.0, 8.0), h=5.5),
    "boutique": dict(x=(-24.4, -8.4), y=(-6.0, 8.0), h=5.0),
    "wc": dict(x=(-29.1, -13.1), y=(-16.4, -6.4), h=3.6),
}

def plan():
    with open(PLAN, encoding="utf-8") as f:
        return json.load(f)


def b(p):
    """Point du site (x, y haut, z sud) vers Blender (x, y nord, z haut)."""
    return Vector((p[0], -p[2], p[1]))


def lineaire(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def activer_gpu(scene):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            prefs.compute_device_type = backend
        except TypeError:
            continue
        prefs.refresh_devices()
        for d in prefs.devices:
            d.use = d.type == backend
        # une carte au pilote trop ancien reste dans la liste, mais Cycles calcule alors sur le processeur sans le dire
        if prefs.has_active_device():
            scene.cycles.device = "GPU"
            return backend
    scene.cycles.device = "CPU"
    return "processeur"


# Couleur moyenne des matières pour le transport de lumière. Les murs sombres gardent un plancher :
# un velours noir renvoie toujours un peu de lumière, et le débruiteur travaille mieux.
from common import BASE_COLORS  # noqa: E402

VERRES = {"M_SkylightGlass", "M_Glass", "M_FrostedGlass", "M_Water", "M_SoapAmber", "M_LampGlass", "M_Bulb", "M_Sky", "M_Window"}


def matiere_diffuse(nom, couleur=None):
    cle = f"_diff_{nom}"
    m = bpy.data.materials.get(cle)
    if m:
        return m
    m = bpy.data.materials.new(cle)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    d = nt.nodes.new("ShaderNodeBsdfDiffuse")
    if couleur is None:
        couleur = lineaire(BASE_COLORS[nom][0]) if nom in BASE_COLORS else (0.45, 0.42, 0.38)
    d.inputs["Color"].default_value = (*[min(0.86, max(0.035, c)) for c in couleur], 1)
    nt.links.new(d.outputs[0], out.inputs[0])
    return m


def emetteur(nom, couleur, force):
    m = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*couleur, 1)
    e.inputs[1].default_value = force
    nt.links.new(e.outputs[0], out.inputs[0])
    return m


def monde(scene, couleur=(0, 0, 0), force=0.0):
    w = bpy.data.worlds.new("_monde")
    w.use_nodes = True
    n = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    n.inputs[0].default_value = (*couleur, 1)
    n.inputs[1].default_value = force
    scene.world = w
    return n


def ilots(bm, garde):
    """Groupes de faces contiguës, dans l'ordre du maillage. Un ensemble Python change d'ordre à chaque lancement :
    tiré au hasard, il donnerait d'autres feuillages et d'autres teintes de parquet d'une fois sur l'autre."""
    reste = {f for f in bm.faces if garde(f)}
    for depart in [f for f in bm.faces if f in reste]:
        if depart not in reste:
            continue
        reste.discard(depart)
        pile, il = [depart], []
        while pile:
            f = pile.pop()
            il.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g in reste:
                        reste.discard(g)
                        pile.append(g)
        yield il


def viser(ob, cible):
    ob.rotation_euler = (Vector(cible) - ob.location).to_track_quat("-Z", "Y").to_euler()
