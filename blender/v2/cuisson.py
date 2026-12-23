"""
Cuisson de la lumière du musée dans Cycles, en deux couches mélangées par le site :

- jour    les verrières et les fenêtres éclairent seules, d'un blanc neutre (le site applique la teinte du ciel) ;
- lampes  projecteurs, rampes de tableaux, appliques, lustres et suspensions.

Le soleil n'est pas cuit : il reste dynamique, avec ses ombres, et suit l'heure du visiteur.

    python -I blender/v2/construire.py cuire
"""
import json
import math
import os
import time

import bpy
import numpy as np
from mathutils import Vector
from scipy import ndimage as ndi

import commun
import geometrie as G
from commun import CACHE, RACINE, SALLES, activer_gpu, b, emetteur, matiere_diffuse, monde, plan, viser

TAILLES = {"hall": 1536, "rouge": 2048, "expo": 1536, "boutique": 1536, "wc": 1024, "ext": 1024}
FACES6 = [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0)]  # +x -x +y -y +z -z du site
ECH = {"carte": 56, "sommet": 144}


def objet(nom, co, tri, mats, idx=None, normales=None):
    me = bpy.data.meshes.new(nom)
    me.vertices.add(len(co))
    me.vertices.foreach_set("co", np.asarray(co, np.float32).ravel())
    nt = len(tri)
    me.loops.add(nt * 3)
    me.loops.foreach_set("vertex_index", np.asarray(tri, np.int32).ravel())
    me.polygons.add(nt)
    me.polygons.foreach_set("loop_start", np.arange(nt, dtype=np.int32) * 3)
    for m in mats:
        me.materials.append(m)
    if idx is not None:
        me.polygons.foreach_set("material_index", np.asarray(idx, np.int32))
    me.update(calc_edges=True)
    if normales is not None:
        me.polygons.foreach_set("use_smooth", np.ones(nt, bool))
        me.normals_split_custom_set_from_vertices(np.asarray(normales, np.float32))
    ob = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def souder(lot):
    """Coins → sommets uniques (position, normale) ; renvoie l'indice de chaque coin."""
    k = np.concatenate([np.round(lot["co"] * 2000), np.round(lot["nor"] * 24)], 1).astype(np.int32)
    _, pre, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
    return pre, inv.ravel()


def statues_du_site():
    """Les statues affichées sur le site sont des GLB : on les relit tels quels, sommet par sommet,
    pour que la lumière cuite s'applique dans le même ordre."""
    import struct
    modeles, sortie = {}, []
    for i, s in enumerate(plan()["statues"]):
        if s["model"] not in modeles:
            with open(os.path.join(RACINE, "assets", "models", "statues", s["model"] + ".glb"), "rb") as f:
                d = f.read()
            n = struct.unpack_from("<I", d, 12)[0]
            j = json.loads(d[20:20 + n])
            bin_ = d[20 + n + 8:]
            def acc(k):
                a = j["accessors"][k]
                v = j["bufferViews"][a["bufferView"]]
                ty = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8, 5122: np.int16, 5120: np.int8}[a["componentType"]]
                nc = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
                off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
                st = v.get("byteStride") or 0
                sz = np.dtype(ty).itemsize * nc
                if st and st != sz:
                    x = np.stack([np.frombuffer(bin_, ty, nc, off + q * st) for q in range(a["count"])])
                else:
                    x = np.frombuffer(bin_, ty, a["count"] * nc, off).reshape(-1, nc)
                x = x.astype(np.float64)
                if a.get("normalized"):
                    x /= {5123: 65535, 5121: 255, 5122: 32767, 5120: 127}[a["componentType"]]
                return x
            def matrice(nd):
                from mathutils import Matrix, Quaternion
                if "matrix" in nd:
                    m = nd["matrix"]
                    return Matrix([m[0::4], m[1::4], m[2::4], m[3::4]])
                t, r, sc = nd.get("translation", [0, 0, 0]), nd.get("rotation", [0, 0, 0, 1]), nd.get("scale", [1, 1, 1])
                return Matrix.LocRotScale(Vector(t), Quaternion((r[3], r[0], r[1], r[2])), Vector(sc))
            parts = []
            def visite(k, M):
                nd = j["nodes"][k]
                M = M @ matrice(nd)
                if "mesh" in nd:
                    for pr in j["meshes"][nd["mesh"]]["primitives"]:
                        p = acc(pr["attributes"]["POSITION"])
                        q = acc(pr["attributes"]["NORMAL"]) if "NORMAL" in pr["attributes"] else None
                        A = np.array(M)
                        P = p @ A[:3, :3].T + A[:3, 3]
                        Q = None
                        if q is not None:
                            Q = q @ np.linalg.inv(A[:3, :3])
                            Q /= np.linalg.norm(Q, axis=1, keepdims=True) + 1e-9
                        parts.append((P, Q, acc(pr["indices"]).astype(np.int32).reshape(-1, 3)))
                for c in nd.get("children", []):
                    visite(c, M)
            from mathutils import Matrix
            for k in j["scenes"][j.get("scene", 0)]["nodes"]:
                visite(k, Matrix())
            y = np.concatenate([p[0][:, 1] for p in parts])
            modeles[s["model"]] = (parts, y.max() - y.min(), y.min())
        parts, H, ymin = modeles[s["model"]]
        k = s["height"] / H
        c, sn = math.cos(s["yaw"]), math.sin(s["yaw"])
        R = np.array([[c, 0, sn], [0, 1, 0], [-sn, 0, c]])
        for pi, (P, Q, T) in enumerate(parts):
            W = P * k @ R.T + [s["pos"][0], s["pos"][1] - ymin * k, s["pos"][2]]
            N = Q @ R.T
            sortie.append(dict(slot=i, part=pi, co=np.stack([W[:, 0], -W[:, 2], W[:, 1]], 1), nor=np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1), tri=T, pos=s["pos"], yaw=s["yaw"], h=s["height"]))
    return sortie


def sondes():
    """Grille de sondes à hauteur de visiteur : six facettes par point, pour éclairer ce qui bouge."""
    pas = 1.6
    grilles, co, tri = {}, [], []
    for k in list(SALLES) + ["ext"]:
        if k == "ext":
            x0, x1, y0, y1 = -12.0, 12.0, -30.0, -8.6
            p = 3.0
        else:
            (x0, x1), (y0, y1) = SALLES[k]["x"], SALLES[k]["y"]
            p = pas
        nx, ny = max(2, round((x1 - x0) / p)), max(2, round((y1 - y0) / p))
        dx, dy = (x1 - x0) / nx, (y1 - y0) / ny
        grilles[k] = dict(x0=x0 + dx / 2, z0=-(y1 - dy / 2), dx=dx, dz=dy, nx=nx, nz=ny, debut=len(co) // 24)
        for j in range(ny):            # rangées du nord au sud, comme z sur le site
            for i in range(nx):
                c = Vector((x0 + dx * (i + .5), y1 - dy * (j + .5), 1.15))
                for f in FACES6:
                    n = Vector(f)
                    t, bb = G.base_plan(n)
                    o = len(co)
                    for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                        co.append(c + n * 0.05 + (t * a + bb * d) * 0.03)
                    tri += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    return grilles, np.array(co), np.array(tri)


def lampes(rampes, statues):
    """Projecteurs, rampes et accents : règle des 30°, blanc chaud constant (environ 3000 K)."""
    sc = bpy.context.scene
    chaud = (1.0, 0.86, 0.68)
    obs = []
    def spot(nom, p, c, demi, W, fondu=0.7, r=0.05):
        l = bpy.data.lights.new(nom, "SPOT")
        l.energy, l.color, l.spot_size, l.spot_blend, l.shadow_soft_size = W, chaud, demi * 2, fondu, r
        o = bpy.data.objects.new(nom, l)
        o.location = p
        sc.collection.objects.link(o)
        viser(o, c)
        obs.append(o)
    for s in plan()["spots"]:
        k = 9.0
        ang = s["angle"]
        if s["id"].startswith("ou-est"):
            k, ang = 5.5, 0.44
        elif s["id"] in ("smartline", "biblio-b1"):
            k, ang = 6.0, 0.42
        elif s["id"].startswith("salon"):
            k = 14.0
        spot(s["id"], b(s["pos"]), b(s["target"]), ang, s["intensity"] * k)
    for i, r in enumerate(rampes):
        l = bpy.data.lights.new(f"Rampe_{i}", "AREA")
        l.shape, l.size, l.size_y, l.energy, l.color, l.spread = "RECTANGLE", r["largeur"], 0.05, r["watts"] * r["largeur"], chaud, math.radians(150)
        o = bpy.data.objects.new(f"Rampe_{i}", l)
        o.location = r["pos"] - Vector((0, 0, 0.02))
        sc.collection.objects.link(o)
        viser(o, r["vers"])
        # l'axe long de la source suit le tableau
        d = (Vector(r["vers"]) - o.location).normalized()
        u = Vector((0, 0, 1)).cross(Vector(r["normale"])).normalized()
        from mathutils import Matrix
        z = -d
        y = z.cross(u).normalized()
        o.rotation_euler = Matrix((u, y, z)).transposed().to_euler()
        obs.append(o)
    vus = set()
    for s in statues:
        if s["slot"] in vus or s["pos"][2] > 8.2:
            continue
        vus.add(s["slot"])
        x, y, z = s["pos"]
        f = Vector((math.sin(s["yaw"]), -math.cos(s["yaw"]), 0))
        c = Vector((x, -z, y + s["h"] * 0.62))
        h = min(5.0, y + s["h"] + 2.3)
        lat = Vector((-f.y, f.x, 0)) * 0.75
        spot(f"Accent_statue_{s['slot']}", c + f * 1.7 + lat + Vector((0, 0, h - c.z)), c, 0.30, 210, 0.8)
    spot("Accent_vitrine", Vector((14.9, 1.0, 4.7)), Vector((16.4, 1.0, 0.9)), 0.42, 330)
    for s in (-1, 1):
        spot(f"Accent_vitrine_rouge_{s}", Vector((s * 1.9, 12.1, 5.9)), Vector((s * 3.5, 12.4, 0.92)), 0.20, 330, 0.8)
    spot("Accent_chevalet", Vector((20.6, -1.2, 4.7)), Vector((22.5, -2.95, 1.2)), 0.32, 300)
    spot("Accent_gueridon", Vector((-12.6, 1.6, 4.4)), Vector((-11.55, 2.85, 0.9)), 0.36, 210)
    spot("Accent_affiches", Vector((-21.7, 5.4, 4.4)), Vector((-21.7, 7.4, 0.8)), 0.45, 240)
    spot("Accent_meuble", Vector((-11.5, 5.4, 4.4)), Vector((-11.5, 7.8, 0.9)), 0.62, 300)
    for s in (-1, 1):
        spot(f"Accent_portiere_{s}", Vector((s * 2.7, 6.6, 5.6)), Vector((s * 1.7, 8.6, 2.2)), 0.36, 230)
    # lumière d'ambiance des salles, une fois le jour tombé : grandes boules douces, sans ombre dure
    for p in plan()["points"]:
        l = bpy.data.lights.new("Ambiance", "POINT")
        q = b(p["pos"])
        k = SALLE_AMB.get(G.salle_de(q) or "hall", 1.0)
        l.energy, l.color, l.shadow_soft_size = p["intensity"] * k, chaud, 0.45
        if q.z > 6.8:
            q.z = 5.2
        o = bpy.data.objects.new("Ambiance", l)
        o.location = q
        sc.collection.objects.link(o)
        obs.append(o)
    return obs


SALLE_AMB = {"hall": 5.0, "rouge": 13.0, "expo": 10.0, "boutique": 11.0, "wc": 8.0}


def debruiter(img, garde):
    """OpenImageDenoise par le compositeur de Blender. Les texels enfermés dans la matière sont d'abord bouchés."""
    H, W = img.shape[:2]
    src = bpy.data.images.new("_src", W, H, float_buffer=True, alpha=False)
    src.colorspace_settings.name = "Non-Color"
    buf = np.ones((H, W, 4), np.float32)
    buf[..., :3] = img
    src.pixels.foreach_set(buf.ravel())
    src.update()
    sc = bpy.data.scenes.new("_denoise")
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
    ng = bpy.data.node_groups.new("_dn", "CompositorNodeTree")
    ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    ni, nd, no = ng.nodes.new("CompositorNodeImage"), ng.nodes.new("CompositorNodeDenoise"), ng.nodes.new("NodeGroupOutput")
    ni.image = src
    for i in nd.inputs:
        if i.name == "HDR":
            i.default_value = True
    ng.links.new(ni.outputs[0], nd.inputs[0])
    ng.links.new(nd.outputs[0], no.inputs[0])
    sc.compositing_node_group = ng
    sc.render.use_compositing = True
    sc.camera = bpy.data.objects.new("_c", bpy.data.cameras.new("_c"))
    sc.collection.objects.link(sc.camera)
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.render.image_settings.file_format = "OPEN_EXR"
    sc.render.image_settings.color_depth = "32"
    sc.view_settings.view_transform = "Raw"
    p = os.path.join(CACHE, "_dn.exr")
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True, scene=sc.name)
    r = bpy.data.images.load(p)
    r.colorspace_settings.name = "Non-Color"
    out = np.empty(W * H * 4, np.float32)
    r.pixels.foreach_get(out)
    out = out.reshape(H, W, 4)[..., :3].copy()
    bpy.data.images.remove(r)
    bpy.data.images.remove(src)
    bpy.data.scenes.remove(sc)
    bpy.data.node_groups.remove(ng)
    return np.maximum(out, 0)


def boucher(img, valide):
    if valide.all() or not valide.any():
        return img
    ix = ndi.distance_transform_edt(~valide, return_distances=False, return_indices=True)
    return img[ix[0], ix[1]]


def matiere_enfouie():
    """Matière de contrôle : le revers des faces émet, l'endroit est noir. Ce qu'un point reçoit alors est
    la part de son horizon enfermée dans la matière (bout de poutre pris dans un mur, sol sous un socle)."""
    m = bpy.data.materials.new("_enfoui")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    g, e = nt.nodes.new("ShaderNodeNewGeometry"), nt.nodes.new("ShaderNodeEmission")
    d, a, o = nt.nodes.new("ShaderNodeBsdfDiffuse"), nt.nodes.new("ShaderNodeAddShader"), nt.nodes.new("ShaderNodeOutputMaterial")
    d.inputs[0].default_value = (0.8, 0.8, 0.8, 1)
    nt.links.new(g.outputs["Backfacing"], e.inputs[1])
    nt.links.new(d.outputs[0], a.inputs[0])
    nt.links.new(e.outputs[0], a.inputs[1])
    nt.links.new(a.outputs[0], o.inputs[0])
    try:
        m.cycles.emission_sampling = "NONE"
    except (AttributeError, TypeError):
        pass
    return m


def cuire(salles=None, qualite=1.0, couches=("enfoui", "jour", "lampes")):
    """Attend la scène v2 ouverte (aménagements posés). Écrit tout dans le dossier de cache."""
    import amenagements as A
    os.makedirs(CACHE, exist_ok=True)
    t0 = time.time()
    colliders, rampes = A.colliders, A.rampes
    cartes, lots, dyn, portes, inst = G.rassembler(TAILLES)
    noms = list(SALLES) + ["ext"]
    voulues = salles or noms

    # scène de cuisson neuve : seulement ce qui compte pour la lumière
    sc = bpy.data.scenes.new("_cuisson")
    bpy.context.window.scene = sc
    print("calcul sur :", activer_gpu(sc))
    sc.cycles.max_bounces = 8
    sc.cycles.diffuse_bounces = 7
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.sample_clamp_indirect = 8
    fond = monde(sc)
    noir = matiere_diffuse("_noir", (0.05, 0.05, 0.05))
    ciel = emetteur("_ciel", (1, 1, 1), 1.0)
    lum = {
        "M_Bulb": emetteur("_bulb", (1.0, 0.80, 0.55), 42), "M_LampGlass": emetteur("_lampglass", (1.0, 0.80, 0.55), 9),
        "M_Shade": emetteur("_shade", (1.0, 0.82, 0.58), 5.5), "M_Reglette": emetteur("_reglette", (1.0, 0.86, 0.68), 12),
        "M_Rayon": matiere_diffuse("M_Rayon"),
    }
    etats = []       # (emplacement de matière, état jour, état lampes)

    def slots(ob, mats):
        for i, m in enumerate(mats):
            if m == G.VERRE_CIEL:
                etats.append((ob, i, ciel, noir))
            elif m in lum:
                etats.append((ob, i, matiere_diffuse(m), lum[m]))

    def mat_diff(m):
        return matiere_diffuse(m, G.albedo(m))

    recepteurs = {}
    for k in noms:
        L = lots[k]
        if not L:
            continue
        # verre transparent : ignoré par la lumière
        co, nor, tri, mat, carte, uv, tv = [], [], [], [], [], [], []
        o = 0
        for x in L:
            g = ~np.isin(x["mat"], list(G.VERRES))
            co.append(x["co"]); nor.append(x["nor"]); uv.append(x["uv"]); tv.append(x["tv"])
            tri.append(x["tri"] + o); mat.append(x["mat"]); carte.append(x["carte"])
            o += len(x["co"])
        co, nor, tri, mat, carte, uv, tv = map(np.concatenate, (co, nor, tri, mat, carte, uv, tv))
        verre = np.isin(mat, list(G.VERRES))
        som = (carte < 0) & ~verre
        # récepteur « sommets »
        T = tri[som]
        util, inv = np.unique(T.ravel(), return_inverse=True)
        lot = dict(co=co[util], nor=nor[util])
        pre, coin = souder(lot)
        ms = sorted(set(mat[som]))
        idx = np.searchsorted(ms, mat[som])
        rv = objet(f"Sommets_{k}", lot["co"][pre], coin[inv].reshape(-1, 3), [mat_diff(m) for m in ms], idx, lot["nor"][pre])
        slots(rv, ms)
        # occulteur « cartes »
        T2 = tri[(carte >= 0)]
        if len(T2):
            u2, i2 = np.unique(T2.ravel(), return_inverse=True)
            m2 = sorted(set(mat[carte >= 0]))
            objet(f"Surfaces_{k}", co[u2], i2.reshape(-1, 3), [mat_diff(m) for m in m2], np.searchsorted(m2, mat[carte >= 0]))
        # rectangles récepteurs de l'atlas
        q, qt, quv = [], [], []
        for i, r in enumerate(cartes[k].rects):
            a = len(q)
            x, y, w, h = r["px"]
            for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
                q.append(r["o"] + r["t"] * r["w"] * du + r["b"] * r["h"] * dv)
                quv.append(((x + w * du) / cartes[k].taille, (y + h * dv) / cartes[k].taille))
            qt += [(a, a + 1, a + 2), (a, a + 2, a + 3)]
        rc = None
        if q:
            rc = objet(f"Atlas_{k}", q, qt, [bpy.data.materials.new(f"_atlas_{k}")])
            l = rc.data.uv_layers.new(name="UVMap")
            l.data.foreach_set("uv", np.array([quv[v] for t in qt for v in t], np.float32).ravel())
            for a in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow", "visible_volume_scatter"):
                setattr(rc, a, False)
            m = rc.data.materials[0]
            m.use_nodes = True
            m.node_tree.nodes.clear()
            out = m.node_tree.nodes.new("ShaderNodeOutputMaterial")
            d = m.node_tree.nodes.new("ShaderNodeBsdfDiffuse")
            d.inputs[0].default_value = (0.8, 0.8, 0.8, 1)
            m.node_tree.links.new(d.outputs[0], out.inputs[0])
            im = bpy.data.images.new(f"_im_{k}", cartes[k].taille, cartes[k].taille, float_buffer=True, alpha=False)
            im.colorspace_settings.name = "Non-Color"
            ti = m.node_tree.nodes.new("ShaderNodeTexImage")
            ti.image = im
            m.node_tree.nodes.active = ti
        recepteurs[k] = dict(sommets=rv, atlas=rc, co=co, nor=nor, uv=uv, tv=tv, tri=tri, mat=mat, carte=carte, som=np.nonzero(som)[0],
                             n=len(pre), coin=coin, inv=inv)
    # surfaces peintes, portes et toiles : occulteurs
    for d in dyn:
        nv = len(d["p"])
        objet("Dyn_" + d["nom"], d["p"], [(0, i, i + 1) for i in range(1, nv - 1)], [matiere_diffuse("_papier", (0.62, 0.58, 0.50))])
    lots_portes = {}
    for o in portes:
        bm = G._lire(o)
        me = bpy.data.meshes.new("_porte")
        bm.to_mesh(me); bm.free()
        ns = [s.material.name for s in o.material_slots]
        tmp = {k: [] for k in noms}
        G.extraire(me, ns, noms, tmp, "hall")
        x = tmp["hall"][0]
        lots_portes[o.name] = dict(x, origine=np.array(o.matrix_world.translation))
        ms = sorted(set(x["mat"]))
        ob = objet("Porte_" + o.name, x["co"], x["tri"], [mat_diff(m) for m in ms], np.searchsorted(ms, x["mat"]))
        slots(ob, ms)
    st = statues_du_site()
    for s in st:
        s["ob"] = objet(f"Stat_{s['slot']}_{s['part']}", s["co"], s["tri"], [matiere_diffuse("M_Statue")], None, s["nor"])
    grilles, sco, stri = sondes()
    so = objet("Sondes", sco, stri, [matiere_diffuse("_sonde", (0.5, 0.5, 0.5))])
    for a in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow"):
        setattr(so, a, False)
    lights = lampes(rampes, st)
    # le jardin ne sert qu'à lui-même
    ext_only = [o for o in sc.objects if o.name in ("Sommets_ext", "Surfaces_ext")]

    def cuire_objet(ob, cible, ech):
        for o in sc.objects:
            o.select_set(False)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        sc.cycles.samples = 48 if couche == "enfoui" else max(8, int(ech * qualite))
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target=cible, use_clear=True, margin=0)

    def lire_sommets(ob):
        a = ob.data.color_attributes["lum"]
        x = np.empty(len(a.data) * 4, np.float32)
        a.data.foreach_get("color", x)
        return x.reshape(-1, 4)[:, :3].copy()

    res = {}
    origine = None
    for couche in couches:
        jour, enfoui = couche == "jour", couche == "enfoui"
        if enfoui:                         # toutes les surfaces deviennent la matière de contrôle, un seul rebond
            mc = matiere_enfouie()
            origine = [(o, i, m) for o in sc.objects if o.type == "MESH" and not o.name.startswith("Atlas_") for i, m in enumerate(o.data.materials)]
            for o, i, _ in origine:
                o.data.materials[i] = mc
            sc.cycles.max_bounces = sc.cycles.diffuse_bounces = 1
        else:
            if origine:
                for o, i, m in origine:
                    o.data.materials[i] = m
                origine = None
            sc.cycles.max_bounces, sc.cycles.diffuse_bounces = 8, 7
            for ob, i, a, c in etats:
                ob.data.materials[i] = a if jour else c
        for l in lights:
            l.hide_render = jour or enfoui
        for k in voulues:
            if k not in recepteurs:
                continue
            fond.inputs[0].default_value = (1, 1, 1, 1)
            fond.inputs[1].default_value = 1.0 if (jour and k == "ext") else 0.0
            for o in ext_only:
                o.hide_render = k != "ext"
            for o in sc.objects:          # au-dehors, l'intérieur n'éclaire que par ses vitres
                if o.type == "MESH" and o.name.startswith(("Sommets_", "Surfaces_")) and not o.name.endswith("ext"):
                    o.hide_render = False
            t = time.time()
            r = recepteurs[k]
            ob = r["sommets"]
            if "lum" not in ob.data.color_attributes:
                ob.data.color_attributes.new("lum", "FLOAT_COLOR", "POINT")
            ob.data.color_attributes.active_color = ob.data.color_attributes["lum"]
            cuire_objet(ob, "VERTEX_COLORS", ECH["sommet"])
            res[f"{couche}_{k}_sommets"] = lire_sommets(ob)
            t1 = time.time()
            if r["atlas"]:
                cuire_objet(r["atlas"], "IMAGE_TEXTURES", ECH["carte"])
                im = bpy.data.images[f"_im_{k}"]
                S = cartes[k].taille
                px = np.empty(S * S * 4, np.float32)
                im.pixels.foreach_get(px)
                res[f"{couche}_{k}_atlas"] = px.reshape(S, S, 4)[..., :3].astype(np.float32)
            print(f"  {couche} {k}: sommets {t1 - t:.0f}s, atlas {time.time() - t1:.0f}s", flush=True)
        for o in ext_only:
            o.hide_render = True
        if enfoui:
            np.savez(os.path.join(CACHE, "brut_enfoui.npz"), **{k: v[..., 0].astype(np.float16) for k, v in res.items() if k.startswith(couche)})
            continue
        for nom, obs in (("sondes", [so]), ("statues", [s["ob"] for s in st])):
            for ob in obs:
                if "lum" not in ob.data.color_attributes:
                    ob.data.color_attributes.new("lum", "FLOAT_COLOR", "POINT")
                ob.data.color_attributes.active_color = ob.data.color_attributes["lum"]
            fond.inputs[1].default_value = 0.35 if jour else 0.0
            for i, ob in enumerate(obs):
                cuire_objet(ob, "VERTEX_COLORS", ECH["sommet"])
                res[f"{couche}_{nom}_{i}"] = lire_sommets(ob)
        np.savez(os.path.join(CACHE, f"brut_{couche}.npz"), **{k: v for k, v in res.items() if k.startswith(couche)})
    # géométrie et repères, pour l'export
    import pickle
    with open(os.path.join(CACHE, "geo.pkl"), "wb") as f:
        pickle.dump(dict(
            salles={k: {a: v for a, v in r.items() if a not in ("sommets", "atlas")} for k, r in recepteurs.items()},
            cartes={k: dict(taille=c.taille, rects=c.rects) for k, c in cartes.items() if c.rects},
            dyn=[{a: v for a, v in d.items() if a != "matiere"} | dict(image=image_de(d)) for d in dyn],
            portes=lots_portes, grilles=grilles, colliders=colliders,
            statues=[dict(slot=s["slot"], part=s["part"], n=len(s["co"])) for s in st],
            instances=[dict(nom=o.name, maillage=o.data.name, m=np.array(o.matrix_world)) for o in inst],
            objets=sorted(o.name for o in bpy.data.objects if o.type == "MESH"),
        ), f)
    print(f"cuisson terminée en {time.time() - t0:.0f}s")


def image_de(d):
    m = d["matiere"]
    if not d["decor"] or not m or not m.node_tree:
        return None
    for n in m.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image:
            return n.image.name
    return None
