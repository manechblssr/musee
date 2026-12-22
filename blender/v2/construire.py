"""
Chaîne complète de la version 2 du musée.

    python -I blender/v2/construire.py scene      aménage la scène et l'enregistre (musee_v2.blend)
    python -I blender/v2/construire.py cuire      cuit la lumière (une heure environ sur un PC portable)
    python -I blender/v2/construire.py exporter   écrit le GLB, les atlas de lumière et le plan du site

Options de `cuire` : `--qualite=0.2` pour un essai, `--salles=rouge,hall`, `--couches=enfoui,jour,lampes`.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *  # noqa: E402,F403


def options():
    o = dict(a[2:].split("=", 1) for a in sys.argv if a.startswith("--") and "=" in a)
    return o


def preparer():
    bpy.ops.wm.open_mainfile(filepath=DEPART)
    import amenagements
    amenagements.tout()


if __name__ == "__main__":
    quoi = sys.argv[1] if len(sys.argv) > 1 else "scene"
    o = options()
    if quoi in ("scene", "cuire", "exporter"):
        preparer()
    if quoi == "scene":
        bpy.ops.wm.save_as_mainfile(filepath=SCENE_V2, compress=True)
    if quoi == "cuire":
        import cuisson
        cuisson.cuire(salles=o["salles"].split(",") if "salles" in o else None, qualite=float(o.get("qualite", 1)),
                      couches=o["couches"].split(",") if "couches" in o else ("enfoui", "jour", "lampes"))
    if quoi == "exporter":
        import exporter
        exporter.tout()
