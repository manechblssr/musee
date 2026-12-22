"""
Utilitaires communs pour la refonte du musée dans Blender 5.3.
- Collections propres : 01_Architecture, 02_Oeuvres, 03_Toilettes, 04_Vegetation_Props, 05_Lighting
- Géométrie chanfreinée (interdiction des primitives brutes)
- Attribut de variation par lame/dalle (TileVar) pour micro-variations shader
- UV propres (UVMap monde/objet + UVBake prêt pour Texture Baking web)
- Captures de contrôle sous quatre angles
"""
import math
import os
import random
import tempfile
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SHOTS_BASE = os.path.join(tempfile.gettempdir(), "musee-captures")

COLLECTIONS = [
    "00_Exterieur_Environnement",
    "01_Architecture",
    "02_Oeuvres",
    "03_Toilettes",
    "04_Vegetation_Props",
    "05_Lighting",
]

T = 0.20  # demi-épaisseur de mur (total 0.40 m entre deux salles)
EYE = 1.65

ROOMS = {
    "hall": dict(
        name="Hall d'entrée", x=(-8.0, 8.0), y=(-8.0, 8.0), h=7.0,
        wall="M_Stone", floor="M_Marble", ceil="M_Plaster",
        base="M_Molding", crown="M_Molding", trim="M_Molding",
    ),
    "rouge": dict(
        name="Grande Salle Rouge", x=(-6.0, 6.0), y=(8.4, 40.4), h=8.0,
        wall="M_RedWall", floor="M_Parquet", ceil="M_Plaster",
        base="M_WoodDark", crown="M_Molding", trim="M_Gold",
    ),
    "expo": dict(
        name="Salle d'exposition", x=(8.4, 24.4), y=(-6.0, 8.0), h=5.5,
        wall="M_DarkWall", floor="M_Concrete", ceil="M_DarkWall",
        base="M_Metal", crown=None, trim="M_Metal",
    ),
    "boutique": dict(
        name="Boutique du musée", x=(-24.4, -8.4), y=(-6.0, 8.0), h=5.0,
        wall="M_ShopWall", floor="M_WoodFloor", ceil="M_Plaster",
        base="M_WoodDark", crown="M_Molding", trim="M_WoodDark",
    ),
    "wc": dict(
        name="Toilettes", x=(-29.1, -13.1), y=(-16.4, -6.4), h=3.6,
        wall="M_Plaster", floor="M_TileFloor", ceil="M_Plaster",
        base="M_TileFloor", crown="M_Molding", trim="M_WoodDark",
    ),
}

OPENINGS = {
    "hall": {"N": [(-2.0, 2.0, 4.6)], "E": [(-2.0, 2.0, 4.2)], "W": [(-2.0, 2.0, 4.2)], "S": [(-2.1, 2.1, 4.6)]},
    "rouge": {"S": [(-2.0, 2.0, 4.6)]},
    "expo": {"W": [(-2.0, 2.0, 4.2)]},
    "boutique": {"E": [(-2.0, 2.0, 4.2)], "S": [(-21.65, -20.55, 2.4)]},
    "wc": {"N": [(-21.65, -20.55, 2.4)]},
}

WINDOWS = {
    "boutique": {
        "N": [(-23.0, -20.6, 3.25, 4.45), (-12.2, -9.8, 3.25, 4.45)],
        "S": [(-18.2, -15.8, 4.02, 4.66), (-12.2, -9.8, 3.25, 4.45)],
    },
}

FACING = {
    "S": Vector((0, -1, 0)),
    "N": Vector((0, 1, 0)),
    "E": Vector((1, 0, 0)),
    "W": Vector((-1, 0, 0)),
}


def basis(facing):
    """Repère mural : N (vers l'intérieur/visiteur), R (droite vue de face), U (haut)."""
    N = FACING[facing]
    R = (-N).cross(Vector((0, 0, 1)))
    return N, R, Vector((0, 0, 1))


def srgb_to_linear(hex_str):
    h = hex_str.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1.0,)


def ensure_collections():
    """Crée les 5 collections normalisées et supprime la collection générique si vide."""
    root = bpy.context.scene.collection
    colls = {}
    for name in COLLECTIONS:
        c = bpy.data.collections.get(name)
        if not c:
            c = bpy.data.collections.new(name)
        if c.name not in root.children:
            root.children.link(c)
        colls[name] = c
    return colls


def get_coll(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


def clear_collection(name):
    c = bpy.data.collections.get(name)
    if not c:
        return
    for ob in list(c.objects):
        data = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if data and data.users == 0:
            if isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
            elif isinstance(data, bpy.types.Light):
                bpy.data.lights.remove(data)
            elif isinstance(data, bpy.types.Camera):
                bpy.data.cameras.remove(data)


def reset_scene_clean():
    """Nettoie tous les objets/meshes/lumières/caméras orphelins et recrée les 5 collections."""
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for bank in (bpy.data.meshes, bpy.data.lights, bpy.data.cameras, bpy.data.materials, bpy.data.images):
        for item in list(bank):
            if item.users == 0:
                bank.remove(item)
    return ensure_collections()


# Palette de base (aperçu avant Phase 4 ; Phase 4 remplacera TOUS les matériaux par des réseaux nodaux riches)
BASE_COLORS = {
    "M_Stone": ("#EAE0CE", 0.82, 0.0),
    "M_Marble": ("#F5EFE3", 0.22, 0.0),
    "M_MarbleVein": ("#E8DEC9", 0.26, 0.0),
    "M_Plaster": ("#F9F4E8", 0.86, 0.0),
    "M_Molding": ("#F6EFE2", 0.58, 0.0),
    "M_RedWall": ("#6B1E2E", 0.80, 0.0),
    "M_Parquet": ("#9E6838", 0.42, 0.0),
    "M_WoodFloor": ("#BA8550", 0.46, 0.0),
    "M_WoodDark": ("#3D261C", 0.46, 0.0),
    "M_WoodLight": ("#C58943", 0.50, 0.0),
    "M_Gold": ("#C9A24B", 0.30, 1.0),
    "M_Bronze": ("#64452A", 0.36, 1.0),
    "M_Metal": ("#2C2320", 0.38, 0.9),
    "M_Chrome": ("#D8DCE0", 0.10, 1.0),
    "M_Leather": ("#452629", 0.48, 0.0),
    "M_DarkWall": ("#281E1A", 0.86, 0.0),
    "M_Concrete": ("#3C2E27", 0.52, 0.0),
    "M_Plinth": ("#F6F1E6", 0.62, 0.0),
    "M_Glass": ("#EBF4FA", 0.04, 0.0),
    "M_SkylightGlass": ("#F8FAFD", 0.08, 0.0),
    "M_FrostedGlass": ("#E6ECEF", 0.32, 0.0),
    "M_ShopWall": ("#F2E5DC", 0.84, 0.0),
    "M_Tile": ("#F8F4EB", 0.22, 0.0),
    "M_TileAccent": ("#DFD4C2", 0.24, 0.0),
    "M_TileFloor": ("#E3D7C7", 0.32, 0.0),
    "M_TileFloorDark": ("#BFA992", 0.34, 0.0),
    "M_Grout": ("#6E6358", 0.92, 0.0),
    "M_GroutWood": ("#281910", 0.90, 0.0),
    "M_Velvet": ("#6B1E2E", 0.88, 0.0),
    "M_Rayon": ("#6F9A76", 0.45, 0.0),
    "M_Leaf": ("#446B4C", 0.48, 0.0),
    "M_Leaf2": ("#67946B", 0.46, 0.0),
    "M_MonsteraLeaf": ("#2E5938", 0.42, 0.0),
    "M_TrailingLeaf": ("#538255", 0.45, 0.0),
    "M_Terracotta": ("#A85845", 0.78, 0.0),
    "M_CeramicGlaze": ("#5B7A70", 0.22, 0.0),
    "M_CeramicCream": ("#EFE6D7", 0.20, 0.0),
    "M_Soil": ("#2F1E16", 0.95, 0.0),
    "M_Statue": ("#F0E8DA", 0.36, 0.0),
    "M_Mirror": ("#E5E7E9", 0.03, 0.98),
    "M_Porcelain": ("#FAF7F0", 0.12, 0.0),
    "M_Water": ("#BBD4DD", 0.03, 0.0),
    "M_Lacquer": ("#3D111A", 0.18, 0.0),
    "M_TicketPaper": ("#F3E7D1", 0.85, 0.0),
    "M_ToiletPaper": ("#F6F3EC", 0.86, 0.0),
    "M_Brochure": ("#F7EFE2", 0.72, 0.0),
    "M_YellowSign": ("#E4B41A", 0.38, 0.0),
    "M_FireRed": ("#B5221C", 0.28, 0.15),
    "M_Rubber": ("#1E1B1A", 0.75, 0.0),
    "M_SoapAmber": ("#B86B24", 0.14, 0.0),
    "M_Flower": ("#E6B0A0", 0.65, 0.0),
    "M_Bulb": ("#FFE4B8", 0.30, 0.0),
    "M_Shade": ("#FBF5E8", 0.78, 0.0),
    "M_Paving": ("#E3D8C6", 0.84, 0.0),
    "M_Dyn": ("#F6F0E4", 0.75, 0.0),
    "M_BookA": ("#6B1E2E", 0.68, 0.0),
    "M_BookB": ("#C9A24B", 0.62, 0.0),
    "M_BookC": ("#5D8564", 0.68, 0.0),
    "M_BookD": ("#C4833A", 0.68, 0.0),
    "M_BookE": ("#9E5247", 0.68, 0.0),
    "M_BookF": ("#6C5E56", 0.68, 0.0),
    # Extérieur & Parc paysager (Phase 3D / 00_Exterieur_Environnement)
    "M_FacadePlaster": ("#EFE3CE", 0.84, 0.0),
    "M_FacadeStoneBase": ("#C7B8A0", 0.82, 0.0),
    "M_RoofSlate": ("#3B4047", 0.62, 0.12),
    "M_RoofZinc": ("#6A6D6E", 0.38, 0.85),
    "M_Grass": ("#5B7A47", 0.88, 0.0),
    "M_HillGrass": ("#688154", 0.90, 0.0),
    "M_Gravel": ("#D2C4AC", 0.92, 0.0),
    "M_Bark": ("#4F3A2B", 0.88, 0.0),
    "M_CanopyWarm": ("#5B7F42", 0.68, 0.0),
    "M_CanopyDeep": ("#355436", 0.66, 0.0),
    "M_CanopyGold": ("#BA7A36", 0.64, 0.0),
    "M_Hedge": ("#3D613A", 0.72, 0.0),
    "M_FlowerWarm": ("#C85A46", 0.60, 0.0),
    "M_FlowerGold": ("#DFA042", 0.58, 0.0),
    "M_FlowerCream": ("#F5EBD8", 0.62, 0.0),
    "M_LampGlass": ("#FFF0CC", 0.18, 0.0),
    "M_BannerFabric": ("#6B1E2E", 0.82, 0.0),
    "M_BannerCream": ("#F5ECDC", 0.78, 0.0),
}


def get_mat(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    # En Blender 5.x, les nouveaux matériaux possèdent déjà un node_tree avec Principled BSDF
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    col_hex, rough, metal = BASE_COLORS.get(name, ("#D8CFC2", 0.65, 0.0))
    inp = {i.identifier: i for i in bsdf.inputs}
    inp["Base Color"].default_value = srgb_to_linear(col_hex)
    inp["Roughness"].default_value = rough
    inp["Metallic"].default_value = metal
    mat.diffuse_color = srgb_to_linear(col_hex)
    if name in ("M_Bulb",) and "Emission Color" in inp:
        inp["Emission Color"].default_value = srgb_to_linear("#FFE0A8")
        inp["Emission Strength"].default_value = 6.0
    if name in ("M_SkylightGlass", "M_Glass", "M_FrostedGlass", "M_Water"):
        if "Alpha" in inp:
            inp["Alpha"].default_value = 0.22 if name != "M_FrostedGlass" else 0.55
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
    return mat


def world_uv_bmesh(bm, scale=1.0):
    """UV tri-planaire monde propre (1 unité = 1 m / scale) sur la couche UVMap."""
    uv = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        f.normal_update()
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for loop in f.loops:
            p = loop.vert.co
            if ax == 2:
                loop[uv].uv = (p.x * scale, p.y * scale)
            elif ax == 1:
                loop[uv].uv = ((p.x if n.y < 0 else -p.x) * scale, p.z * scale)
            else:
                loop[uv].uv = ((-p.y if n.x < 0 else p.y) * scale, p.z * scale)


class MeshBuilder:
    """Constructeur multi-matériaux bmesh avec chanfreins systématiques et attribut TileVar."""

    def __init__(self, name, collection_name):
        self.name = name
        self.collection_name = collection_name
        self.bm = bmesh.new()
        self.mats = []
        self.mat_idx = {}
        self.var_layer = self.bm.loops.layers.float_color.new("TileVar")

    def mat_slot(self, mat_name):
        if mat_name not in self.mat_idx:
            self.mat_idx[mat_name] = len(self.mats)
            self.mats.append(mat_name)
        return self.mat_idx[mat_name]

    def _tag_faces(self, faces, mat_name, smooth=False, var=(0.5, 0.5, 0.5, 1.0)):
        mi = self.mat_slot(mat_name)
        vl = self.var_layer
        for f in faces:
            if not f.is_valid:
                continue
            f.material_index = mi
            f.smooth = smooth
            for l in f.loops:
                l[vl] = var

    def add_beveled_box(self, mat_name, mn, mx, bevel=0.012, segments=2, smooth_bevel=True, var=(0.5, 0.5, 0.5, 1.0)):
        """Pavé obligatoirement chanfreiné (zéro primitive brute)."""
        x0, y0, z0 = min(mn[0], mx[0]), min(mn[1], mx[1]), min(mn[2], mx[2])
        x1, y1, z1 = max(mn[0], mx[0]), max(mn[1], mx[1]), max(mn[2], mx[2])
        dx, dy, dz = x1 - x0, y1 - y0, z1 - z0
        if dx < 1e-4 or dy < 1e-4 or dz < 1e-4:
            return []
        vs = [self.bm.verts.new(p) for p in (
            (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
            (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
        )]
        faces = [
            self.bm.faces.new([vs[i] for i in idx])
            for idx in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))
        ]
        self._tag_faces(faces, mat_name, smooth=False, var=var)
        eff_b = min(bevel, min(dx, dy, dz) * 0.28)
        if eff_b > 0.0004:
            edges = list(dict.fromkeys(e for v in vs for e in v.link_edges))
            res = bmesh.ops.bevel(
                self.bm, geom=edges, offset=eff_b, segments=segments,
                profile=0.5, affect="EDGES", clamp_overlap=True,
            )
            bfaces = res.get("faces", [])
            self._tag_faces(bfaces, mat_name, smooth=smooth_bevel, var=var)
            faces.extend(bfaces)
        return faces

    def add_oriented_box(self, mat_name, center, ax_x, ax_y, ax_z, sx, sy, sz, bevel=0.008, segments=1, var=(0.5, 0.5, 0.5, 1.0)):
        """Boîte orientée dans un repère arbitraire, chanfreinée."""
        c = Vector(center)
        X = Vector(ax_x).normalized()
        Y = Vector(ax_y).normalized()
        Z = Vector(ax_z).normalized()
        if X.cross(Y).dot(Z) < 0:
            Y = -Y
        M = Matrix((
            (X.x * sx, Y.x * sy, Z.x * sz, c.x),
            (X.y * sx, Y.y * sy, Z.y * sz, c.y),
            (X.z * sx, Y.z * sy, Z.z * sz, c.z),
            (0.0, 0.0, 0.0, 1.0),
        ))
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=M)
        verts = res["verts"]
        faces = list(dict.fromkeys(f for v in verts for f in v.link_faces))
        self._tag_faces(faces, mat_name, smooth=False, var=var)
        eff_b = min(bevel, min(sx, sy, sz) * 0.25)
        if eff_b > 0.0004:
            edges = list(dict.fromkeys(e for v in verts for e in v.link_edges))
            bres = bmesh.ops.bevel(
                self.bm, geom=edges, offset=eff_b, segments=segments,
                profile=0.5, affect="EDGES", clamp_overlap=True,
            )
            bf = bres.get("faces", [])
            self._tag_faces(bf, mat_name, smooth=True, var=var)
            faces.extend(bf)
        return faces

    def add_tile_top(self, mat_name, pts_2d, z_bot, z_top, bevel_in=0.004, var=(0.5, 0.5, 0.5, 1.0)):
        """Dalle ou lame de parquet individuelle à 4 côtés avec chanfrein supérieur réel (5 quads, zéro face cachée dessous)."""
        cx = sum(p[0] for p in pts_2d) / len(pts_2d)
        cy = sum(p[1] for p in pts_2d) / len(pts_2d)
        bot = [self.bm.verts.new((p[0], p[1], z_bot)) for p in pts_2d]
        top_pts = []
        for px, py in pts_2d:
            v = Vector((cx - px, cy - py))
            L = v.length
            if L > 1e-5:
                shift = min(bevel_in, L * 0.22)
                top_pts.append((px + v.x / L * shift, py + v.y / L * shift))
            else:
                top_pts.append((px, py))
        top = [self.bm.verts.new((p[0], p[1], z_top)) for p in top_pts]
        faces = []
        n = len(pts_2d)
        # Ensure CCW winding for upward normal
        area2 = sum(
            (pts_2d[i][0] * pts_2d[(i + 1) % n][1] - pts_2d[(i + 1) % n][0] * pts_2d[i][1])
            for i in range(n)
        )
        if area2 < 0:
            bot.reverse()
            top.reverse()
        faces.append(self.bm.faces.new(top))
        for i in range(n):
            j = (i + 1) % n
            faces.append(self.bm.faces.new((bot[i], bot[j], top[j], top[i])))
        self._tag_faces(faces, mat_name, smooth=False, var=var)
        return faces

    def add_wall_tile(self, mat_name, origin, R, U, N, w, h, depth=0.010, bevel=0.003, var=(0.5, 0.5, 0.5, 1.0)):
        """Carreau mural biseauté 3D (5 quads, zéro face cachée à l'arrière)."""
        o = Vector(origin)
        hw, hh = w * 0.5, h * 0.5
        bi = min(bevel, w * 0.15, h * 0.15)
        back = [
            o - R * hw - U * hh,
            o + R * hw - U * hh,
            o + R * hw + U * hh,
            o - R * hw + U * hh,
        ]
        front = [
            o - R * (hw - bi) - U * (hh - bi) + N * depth,
            o + R * (hw - bi) - U * (hh - bi) + N * depth,
            o + R * (hw - bi) + U * (hh - bi) + N * depth,
            o - R * (hw - bi) + U * (hh - bi) + N * depth,
        ]
        vb = [self.bm.verts.new(p) for p in back]
        vf = [self.bm.verts.new(p) for p in front]
        faces = [self.bm.faces.new(vf)]
        for i in range(4):
            j = (i + 1) % 4
            faces.append(self.bm.faces.new((vb[i], vb[j], vf[j], vf[i])))
        self._tag_faces(faces, mat_name, smooth=False, var=var)
        return faces

    def add_extruded_profile(self, mat_name, p0, p1, N_in, profile, cap_ends=True, smooth=False, var=(0.5, 0.5, 0.5, 1.0)):
        """Extrude un profil 2D [(profondeur_selon_N, z), ...] entre p0 et p1 (moulure, plinthe, corniche)."""
        p0, p1, N_in = Vector(p0), Vector(p1), Vector(N_in).normalized()
        D = p1 - p0
        if D.length < 1e-4:
            return []
        U = Vector((0, 0, 1))
        # Vérifie l'orientation pour que les normales pointent vers l'extérieur du profil
        flip = D.normalized().cross(U).dot(N_in) < 0
        if flip:
            p0, p1 = p1, p0
        r0 = [self.bm.verts.new(p0 + N_in * d + U * z) for d, z in profile]
        r1 = [self.bm.verts.new(p1 + N_in * d + U * z) for d, z in profile]
        faces = []
        k = len(profile)
        for i in range(k):
            j = (i + 1) % k
            try:
                faces.append(self.bm.faces.new((r0[i], r0[j], r1[j], r1[i])))
            except ValueError:
                pass
        if cap_ends and k >= 3:
            try:
                faces.append(self.bm.faces.new(list(reversed(r0))))
                faces.append(self.bm.faces.new(r1))
            except ValueError:
                pass
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._tag_faces(faces, mat_name, smooth=smooth, var=var)
        return faces

    def add_cylinder(self, mat_name, p0, p1, r0, r1=None, seg=16, cap=True, smooth=True, bevel_caps=False, var=(0.5, 0.5, 0.5, 1.0)):
        r1 = r0 if r1 is None else r1
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        L = d.length
        if L < 1e-5:
            return []
        axis = d.normalized()
        q = Vector((0, 0, 1)).rotation_difference(axis)
        M = Matrix.Translation((p0 + p1) * 0.5) @ q.to_matrix().to_4x4()
        res = bmesh.ops.create_cone(
            self.bm, cap_ends=cap, cap_tris=False, segments=seg,
            radius1=r0, radius2=r1, depth=L, matrix=M,
        )
        verts = res["verts"]
        faces = list(dict.fromkeys(f for v in verts for f in v.link_faces))
        if bevel_caps and cap and min(r0, r1) > 0.008 and L > 0.02:
            cap_edges = [e for e in dict.fromkeys(e for v in verts for e in v.link_edges) if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.3]
            if cap_edges:
                bres = bmesh.ops.bevel(self.bm, geom=cap_edges, offset=min(r0, r1, L) * 0.12, segments=1, affect="EDGES", clamp_overlap=True)
                faces.extend(bres.get("faces", []))
        mi = self.mat_slot(mat_name)
        vl = self.var_layer
        for f in faces:
            if not f.is_valid:
                continue
            f.normal_update()
            f.material_index = mi
            f.smooth = smooth and abs(f.normal.dot(axis)) < 0.75
            for l in f.loops:
                l[vl] = var
        return [f for f in faces if f.is_valid]

    def add_sphere(self, mat_name, center, radius, sub=2, scale=(1, 1, 1), smooth=True, var=(0.5, 0.5, 0.5, 1.0)):
        M = Matrix.Translation(center) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=radius, matrix=M)
        faces = list(dict.fromkeys(f for v in res["verts"] for f in v.link_faces))
        self._tag_faces(faces, mat_name, smooth=smooth, var=var)
        return faces

    def add_lathe(self, mat_name, center, profile, seg=24, smooth=True, scale=(1, 1), flutes=None, cap_bot=True, cap_top=True, var=(0.5, 0.5, 0.5, 1.0)):
        cx, cy, cz = center
        rings = []
        for r, z in profile:
            r = max(r, 0.0015)
            ring = []
            for i in range(seg):
                a = 2.0 * math.pi * i / seg
                k = 1.0
                if flutes and z < flutes[2]:
                    k = 1.0 + flutes[1] * math.cos(flutes[0] * a) * max(0.0, 1.0 - z / flutes[2]) ** 0.5
                ring.append(self.bm.verts.new((cx + math.cos(a) * r * k * scale[0], cy + math.sin(a) * r * k * scale[1], cz + z)))
            rings.append(ring)
        faces = []
        for k in range(len(rings) - 1):
            a, b = rings[k], rings[k + 1]
            for i in range(seg):
                j = (i + 1) % seg
                faces.append(self.bm.faces.new((a[i], a[j], b[j], b[i])))
        if cap_bot:
            faces.append(self.bm.faces.new(list(reversed(rings[0]))))
        if cap_top:
            faces.append(self.bm.faces.new(rings[-1]))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._tag_faces(faces, mat_name, smooth=smooth, var=var)
        return faces

    def add_torus(self, mat_name, center, R_maj, r_min, axis=(0, 0, 1), seg=24, rseg=8, arc=2.0 * math.pi, start_ang=0.0, scale=(1, 1, 1), var=(0.5, 0.5, 0.5, 1.0)):
        ax = Vector(axis).normalized()
        ref = Vector((1, 0, 0)) if abs(ax.x) < 0.9 else Vector((0, 1, 0))
        e1 = ax.cross(ref).normalized()
        e2 = ax.cross(e1)
        closed = arc >= 2.0 * math.pi - 1e-5
        n = seg if closed else seg + 1
        rings = []
        for i in range(n):
            a = start_ang + arc * i / seg
            d = e1 * math.cos(a) + e2 * math.sin(a)
            ring = []
            for j in range(rseg):
                b = 2.0 * math.pi * j / rseg
                p = d * (R_maj + r_min * math.cos(b)) + ax * (r_min * math.sin(b))
                ring.append(self.bm.verts.new(Vector(center) + Vector((p.x * scale[0], p.y * scale[1], p.z * scale[2]))))
            rings.append(ring)
        faces = []
        for i in range(n if closed else n - 1):
            a, b = rings[i], rings[(i + 1) % n]
            for j in range(rseg):
                k = (j + 1) % rseg
                faces.append(self.bm.faces.new((a[j], a[k], b[k], b[j])))
        if not closed:
            faces.append(self.bm.faces.new(list(reversed(rings[0]))))
            faces.append(self.bm.faces.new(rings[-1]))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._tag_faces(faces, mat_name, smooth=True, var=var)
        return faces

    def add_tube(self, mat_name, pts, radius, seg=10, cap=True, var=(0.5, 0.5, 0.5, 1.0)):
        """Tube lisse suivant une polyligne 3D (cordes souples, tiges, flexibles, robinets)."""
        if len(pts) < 2:
            return []
        vecs = [Vector(p) for p in pts]
        radii = radius if isinstance(radius, (list, tuple)) else [radius] * len(vecs)
        rings = []
        prev_n = None
        for idx, p in enumerate(vecs):
            if idx == 0:
                t = (vecs[1] - vecs[0]).normalized()
            elif idx == len(vecs) - 1:
                t = (vecs[-1] - vecs[-2]).normalized()
            else:
                t = (vecs[idx + 1] - vecs[idx - 1]).normalized()
            if t.length < 1e-6:
                t = Vector((0, 0, 1))
            if prev_n is None:
                ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
                n1 = t.cross(ref).normalized()
            else:
                # Transport parallèle pour éviter les vrilles
                n1 = (prev_n - t * prev_n.dot(t))
                if n1.length < 1e-5:
                    ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
                    n1 = t.cross(ref)
                n1.normalize()
            n2 = t.cross(n1).normalized()
            prev_n = n1
            r = radii[idx]
            ring = [
                self.bm.verts.new(p + (n1 * math.cos(2 * math.pi * j / seg) + n2 * math.sin(2 * math.pi * j / seg)) * r)
                for j in range(seg)
            ]
            rings.append(ring)
        faces = []
        for k in range(len(rings) - 1):
            a, b = rings[k], rings[k + 1]
            for j in range(seg):
                jn = (j + 1) % seg
                faces.append(self.bm.faces.new((a[j], a[jn], b[jn], b[j])))
        if cap:
            faces.append(self.bm.faces.new(list(reversed(rings[0]))))
            faces.append(self.bm.faces.new(rings[-1]))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._tag_faces(faces, mat_name, smooth=True, var=var)
        return faces

    def build(self, uv_scale=1.0, location=(0, 0, 0), rotation=(0, 0, 0), remove_doubles=True):
        if remove_doubles:
            bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        world_uv_bmesh(self.bm, scale=uv_scale)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for mname in self.mats:
            me.materials.append(get_mat(mname))
        me.update()
        ob = bpy.data.objects.new(self.name, me)
        ob.location = location
        ob.rotation_euler = rotation
        get_coll(self.collection_name).objects.link(ob)
        return ob


def make_dyn_quad(name, collection_name, center, w, h, R, U, mat_name="M_Dyn"):
    """Plan UV 0..1 dédié aux surfaces dynamiques WebGL (toiles, cartels, panneaux, enseignes)."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    vl = bm.loops.layers.float_color.new("TileVar")
    c = Vector(center)
    pts = [
        c - R * (w * 0.5) - U * (h * 0.5),
        c + R * (w * 0.5) - U * (h * 0.5),
        c + R * (w * 0.5) + U * (h * 0.5),
        c - R * (w * 0.5) + U * (h * 0.5),
    ]
    f = bm.faces.new([bm.verts.new(p) for p in pts])
    for loop, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = t
        loop[vl] = (0.5, 0.5, 0.5, 1.0)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(get_mat(mat_name))
    ob = bpy.data.objects.new(name, me)
    get_coll(collection_name).objects.link(ob)
    return ob


def render_4_angles(tag, use_temp_light=False, engine="BLENDER_EEVEE", samples=32, res=(960, 540)):
    """Capture 4 vues clés (vue d'ensemble, hauteur d'yeux visiteur, zoom toilettes, zoom plantes/œuvres)."""
    out_dir = os.path.join(SHOTS_BASE, f"shots_{tag}")
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    prev_engine = scene.render.engine
    prev_cam = scene.camera
    scene.render.engine = engine
    if engine == "BLENDER_EEVEE" and hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = samples
    elif engine == "CYCLES":
        scene.cycles.samples = samples
        scene.cycles.use_denoising = True
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    temp_objs = []
    if use_temp_light:
        w = scene.world or bpy.data.worlds.new("PreviewWorld")
        scene.world = w
        nt = w.node_tree
        bg = next((n for n in nt.nodes if n.type == "BACKGROUND"), None)
        if bg:
            bg.inputs[0].default_value = (0.52, 0.58, 0.68, 1.0)
            bg.inputs[1].default_value = 0.7
        for lname, loc, energy, col in [
            ("_qa_sun", (0, 0, 18), 4.0, (1.0, 0.92, 0.78)),
            ("_qa_hall", (0, -1, 5.8), 1800, (1.0, 0.93, 0.82)),
            ("_qa_rouge1", (0, 16, 6.2), 2000, (1.0, 0.92, 0.80)),
            ("_qa_rouge2", (0, 32, 6.2), 2000, (1.0, 0.92, 0.80)),
            ("_qa_expo", (16.4, 1.0, 4.4), 1200, (1.0, 0.94, 0.85)),
            ("_qa_shop", (-16.4, 1.0, 4.2), 1200, (1.0, 0.92, 0.80)),
            ("_qa_wc_m", (-25.2, -12.8, 3.0), 380, (1.0, 0.95, 0.88)),
            ("_qa_wc_f", (-17.2, -12.8, 3.0), 380, (1.0, 0.90, 0.76)),
            ("_qa_wc_v", (-21.1, -7.8, 3.0), 320, (1.0, 0.92, 0.80)),
        ]:
            if lname == "_qa_sun":
                ld = bpy.data.lights.new(lname, "SUN")
                ld.energy = energy
                ld.color = col
                ld.angle = math.radians(3.0)
                lo = bpy.data.objects.new(lname, ld)
                lo.location = loc
                lo.rotation_euler = (math.radians(48), math.radians(15), math.radians(-32))
            else:
                ld = bpy.data.lights.new(lname, "POINT")
                ld.energy = energy
                ld.color = col
                ld.shadow_soft_size = 0.6
                lo = bpy.data.objects.new(lname, ld)
                lo.location = loc
            scene.collection.objects.link(lo)
            temp_objs.append(lo)

    cam_data = bpy.data.cameras.new("_qa_cam")
    cam_data.clip_start = 0.1
    cam_data.clip_end = 250.0
    cam_obj = bpy.data.objects.new("_qa_cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    temp_objs.append(cam_obj)

    def aim(loc, tgt, lens=26):
        cam_data.lens = lens
        cam_obj.location = Vector(loc)
        d = Vector(tgt) - Vector(loc)
        cam_obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    shots = [
        ("01_overview_hall.png", (-4.8, -6.8, 4.7), (1.6, 3.4, 1.3), 21),
        ("02_eye_rouge.png", (-2.6, 11.2, 1.65), (0.3, 33.5, 2.5), 25),
        ("03_zoom_wc.png", (-27.6, -11.2, 1.52), (-22.6, -14.1, 0.90), 20),
        ("04_zoom_plants_art.png", (3.8, -0.5, 1.48), (6.95, 3.3, 1.28), 26),
    ]
    paths = []
    for fname, loc, tgt, lens in shots:
        aim(loc, tgt, lens)
        fp = os.path.join(out_dir, fname)
        scene.render.filepath = fp
        bpy.ops.render.render(write_still=True)
        paths.append(fp)

    scene.camera = prev_cam
    scene.render.engine = prev_engine
    for o in temp_objs:
        data = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if isinstance(data, bpy.types.Light):
            bpy.data.lights.remove(data)
        elif isinstance(data, bpy.types.Camera):
            bpy.data.cameras.remove(data)
    return paths


def scene_stats():
    total_tris = 0
    by_coll = {}
    for c in bpy.data.collections:
        ct = 0
        mc = 0
        for o in c.objects:
            if o.type == "MESH":
                mc += 1
                t = sum(len(p.vertices) - 2 for p in o.data.polygons)
                ct += t
                total_tris += t
        by_coll[c.name] = (len(c.objects), mc, ct)
    return total_tris, by_coll
