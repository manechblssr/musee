"""
Écrit les personnages pour le site.

    assets/models/personnages/<kit>.glb                un corps ou une tête, sculpture allégée (compressée par outils/comprimer.mjs)
    assets/models/personnages/<kit>.webp               couleurs cuites
    assets/models/personnages/<kit>_relief.webp        relief (rouge, vert) et rugosité (bleu)
    assets/models/personnages/<kit>_leger.webp         couleurs au quart, pour les téléphones
    assets/models/personnages/foule.glb                tous les personnages, couleurs aux sommets : file d'attente, silhouettes lointaines
    assets/models/personnages/personnages.json         os, postures, teints, noms
"""
import json
import os
import struct
import subprocess
import time

import numpy as np
from PIL import Image

from pose import B2S

RACINE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
SORTIE = os.path.join(RACINE, "assets", "models", "personnages")
MM = 8192.0                                                       # positions entières, au huitième de millimètre


class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.j = dict(asset=dict(version="2.0", generator="blender/v2/personnages"), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[dict(name="personnage")],
                      accessors=[], bufferViews=[], extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"])

    def acc(self, a, ctype, typ, norm=False, bornes=False, cible=34962):
        a = np.ascontiguousarray(a)
        st = a.dtype.itemsize * (a.shape[1] if a.ndim > 1 else 1)
        m = -st % 4 if a.ndim > 1 else 0
        if m:
            p = np.zeros((len(a), (st + m) // a.dtype.itemsize), a.dtype)
            p[:, :a.shape[1]] = a
        else:
            p = a
        while len(self.bin) % 4:
            self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=p.nbytes, target=cible)
        if cible == 34962:
            v["byteStride"] = st + m
        self.bin += p.tobytes()
        self.j["bufferViews"].append(v)
        r = dict(bufferView=len(self.j["bufferViews"]) - 1, componentType=ctype, count=len(a), type=typ)
        if norm:
            r["normalized"] = True
        if bornes:
            r["min"], r["max"] = [int(x) for x in a.min(0)], [int(x) for x in a.max(0)]
        self.j["accessors"].append(r)
        return len(self.j["accessors"]) - 1

    def maillage(self, nom, v, n, t, os_, poids, fait=None, uv=None, teinte=None):
        q = np.round(v @ B2S.T * MM).astype(np.int16)
        n = n @ B2S.T
        n8 = np.round(n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9) * 127).astype(np.int8)
        w = np.round(poids * 255).astype(int)
        w[np.arange(len(w)), w.argmax(1)] += 255 - w.sum(1)
        at = dict(POSITION=self.acc(q, 5122, "VEC3", bornes=True), NORMAL=self.acc(n8, 5120, "VEC3", True), _OS=self.acc(os_.astype(np.uint8), 5121, "VEC4"), _POIDS=self.acc(w.astype(np.uint8), 5121, "VEC4", True))
        if uv is not None:
            at["TEXCOORD_0"] = self.acc(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), 5123, "VEC2", True)
        if teinte is not None:
            at["_TEINTE"] = self.acc(np.round(np.clip(teinte, 0, 1) * 255).astype(np.uint8), 5121, "VEC4", True)
        if fait is not None:
            at["_FAIT"] = self.acc(np.round(np.clip(np.concatenate([fait, np.zeros((len(fait), 4 - fait.shape[1]))], 1), 0, 1) * 255).astype(np.uint8), 5121, "VEC4", True)
        i = self.acc(t.astype(np.uint32).ravel(), 5125, "SCALAR", cible=34963)
        self.j["meshes"].append(dict(name=nom, primitives=[dict(attributes=at, indices=i, material=0)]))
        self.j["scenes"][0]["nodes"].append(len(self.j["nodes"]))
        self.j["nodes"].append(dict(name=nom, mesh=len(self.j["meshes"]) - 1, scale=[1 / MM] * 3))

    def ecrire(self, chemin):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j["buffers"] = [dict(byteLength=len(self.bin))]
        js = json.dumps(self.j, separators=(",", ":"), ensure_ascii=False).encode()
        js += b" " * (-len(js) % 4)
        brut = chemin.replace(".glb", ".brut.glb")
        with open(brut, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(self.bin)))
            f.write(struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(self.bin), 0x004E4942) + self.bin)
        r = subprocess.run(["node", os.path.join(RACINE, "blender", "v2", "outils", "comprimer.mjs"), brut, chemin], capture_output=True, text=True, encoding="utf-8")
        if r.returncode:
            raise RuntimeError(r.stderr)
        os.remove(brut)
        return os.path.getsize(chemin)


def image(a, chemin, qualite, taille=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if taille:
        im = im.resize((taille, taille), Image.LANCZOS)
    for essai in range(12):                                       # sous Windows, un antivirus ou un serveur local retient parfois le fichier un instant
        try:
            im.save(chemin, quality=qualite, method=6)
            break
        except OSError:
            if essai == 11:
                raise
            time.sleep(0.3)
    return os.path.getsize(chemin)


def kit(nom, lot, som, leger=512, relief=None):
    """Fichiers d'un corps ou d'une tête. `leger`, `relief` : largeur de la couleur pour téléphone et de la carte de relief, si elle doit réduire."""
    os.makedirs(SORTIE, exist_ok=True)
    g = Glb()
    g.maillage(nom, som["v"], som["n"], som["t"], som["os"], som["poids"], som["fait"], uv=som["uv"])
    b = os.path.join(SORTIE, nom)
    return dict(glb=g.ecrire(b + ".glb"), couleur=image(lot["couleur"], b + ".webp", 78), relief=image(lot["nr"], b + "_relief.webp", 74, relief), leger=image(lot["couleur"], b + "_leger.webp", 76, leger),
                triangles=len(som["t"]), sommets=len(som["v"]))
