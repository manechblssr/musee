"""
Modelage → fichiers du site.

    python -X utf8 blender/v2/personnages/produire.py [silhouette ou personne ...] [--assembler]

Chaque corps et chaque tête est cuit à part puis gardé dans blender/v2/cache/personnages ; la foule et le registre sont refaits
à partir de tout ce qui s'y trouve (`--assembler` : seulement cette dernière étape). Demande le module bpy (Blender 5), numpy, scipy, scikit-image, pillow, et node pour la compression.

PERSO_GPU=1 confie l'ombre propre à la carte graphique : deux fois plus rapide, même résultat à 0,015 près.
"""
import hashlib
import importlib
import json
import os
import pickle
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
CACHE = os.path.join(ICI, "..", "cache", "personnages")
os.makedirs(CACHE, exist_ok=True)
os.environ.setdefault("PERSO_CACHE", os.path.join(CACHE, "modelage"))
if os.environ.get("PERSO_GPU") == "1":
    os.environ.setdefault("CYCLES_ONEAPI_ALL_DEVICES", "1")         # sans quoi Cycles écarte une puce Intel dont il juge le pilote ancien

import numpy as np

from registre import PERSONNES, SILHOUETTES


def placer(p, e, d):
    """Tête → repère du personnage ; la peinture continue de lire ses coordonnées de modelage."""
    from tetes import PIVOT
    p.v = (p.v - PIVOT) * e + d
    if p.bas:
        p.bas = ((p.bas[0] - PIVOT) * e + d, p.bas[1])
    if p.loin:
        p.loin = ((p.loin[0] - PIVOT) * e + d, p.loin[1])
    if p.oeil:
        p.oeil = dict(p.oeil, c=(p.oeil["c"] - PIVOT) * e + d, r=p.oeil["r"] * e)
    if p.peindre:
        g = p.peindre
        p.peindre = lambda v, n, c: g((v - d) / e + PIVOT, n, c)
    if p.rugueux:
        r = p.rugueux
        p.rugueux = lambda v, n: r((v - d) / e + PIVOT, n)
    if p.lentilles:
        p.lentilles = [((c - PIVOT) * e + d, a * e, b * e, *x) for c, a, b, *x in p.lentilles]
    if callable(p.os):
        w = p.os
        p.os = lambda v: w((v - d) / e + PIVOT)
    if p.garder:
        q = p.garder
        p.garder = lambda v: q((v - d) / e + PIVOT)
    return p


def modeler(silhouette, personne=None):
    m = importlib.import_module(SILHOUETTES[silhouette]["module"])
    import etoffe
    import formes
    formes.COUTURES.clear()
    C, j = m.corps()
    lignes, trames = list(formes.COUTURES), SILHOUETTES[silhouette].get("trames", {})
    for p in C:
        p.trame = trames.get(p.nom, p.trame)
        if etoffe.trame(p) in etoffe.FIL:
            p.piqures = etoffe.proches(p, lignes)
        if p.nom == "chaussures":                                                        # petites et peintes de près : il leur faut des pixels
            p.dense *= 1.8
    H = None
    if personne:
        from tetes import PIVOT, articulations
        H = getattr(m, personne[3])()
        H, g = H if isinstance(H, tuple) else (H, None)
        if g:
            j.update({k: (v - PIVOT) * m.ECHELLE + j["tete"] for k, v in articulations(g, H, g.get("pivot_machoire")).items()})
        H = [placer(p, m.ECHELLE, j["tete"]) for p in H]
        m.VISAGE = g
    return m, C, j, H


def essais(silhouette, j):
    """Toutes les poses que le site peut prendre, extrêmes de la marche compris : ce qui s'y découvre garde sa surface."""
    from postures import ALLURES, POSTURES
    P, a = POSTURES[silhouette], ALLURES[silhouette]
    r = list(P.values())
    f = a["foulee"] * float(np.linalg.norm(j["cuisseG"] - j["jambeG"]) + np.linalg.norm(j["jambeG"] - j["piedG"]))
    for s in (1, -1):
        m = {k: v for k, v in P["marche"].items() if not k.startswith("appui")}
        for c, b, x in (("G", a["balance"][0], -s), ("D", a["balance"][1], s)):
            q = list(m.get("bras" + c, (0, 0, 0)))
            m["bras" + c] = (q[0] + x * b, *q[1:])
        devant, derriere = (0, f, 0.0, 0, -14), (0, -f, 0.0, 0, 34)
        r.append(dict(m, appuiG=devant if s > 0 else derriere, appuiD=derriere if s > 0 else devant))
    return r


def ombres(silhouette, qui):
    """Poses où mesurer l'ombre propre, et ce qu'elles pèsent : les bras qui se lèvent pour un corps, les sourcils pour une tête."""
    from postures import POSTURES
    if qui:
        return [(dict(sourcilG=(-16, 0, 0), sourcilD=(-16, 0, 0)), 0.85)]
    P = POSTURES[silhouette]
    bouge = {n: {o for o in ("brasG", "brasD", "pan") if p.get(o) != P["debout"].get(o)} for n, p in P.items() if n not in ("debout", "marche")}
    # le second geste de parole ne compte que s'il est seul à lever un bras (l'enfant)
    bouge["parle2"] -= set().union(*(o for n, o in bouge.items() if n != "parle2"))
    return [(P["debout"], 1), (P["marche"], 1)] + [(P[n], 0.65) for n, o in bouge.items() if o]


def cuire(silhouette, qui, taille=None, relief=1024):
    """Cuit le corps (`qui` vaut None) ou la tête d'une personne, avec l'autre partie autour pour l'occlusion."""
    import atelier
    import fabrique as F
    atelier.vider()
    t = time.time()
    pers = [p for p in PERSONNES if p[2] == silhouette]
    p0 = qui or pers[0]
    m, C, j, H = modeler(silhouette, p0)
    for p in H:
        p.cache = p.cache or ("tete" if p.nom in ("peau", "cheveux", "barbe") else None)
        if p.nom == "peau":
            p.budget = int(p.budget * 2.0)                                               # les bords des yeux et des lèvres en demandent
        if p.finition == "cheveux":
            p.dense *= 2.5 if p.nom.startswith("sourcil") else 1.5                        # sans pixels, pas de fibres
    verres = [p for p in H if p.finition == "verre"]                                      # transparents : le site les dessine à part, d'après leurs seules mesures
    H = [p for p in H if p.finition != "verre"]
    lot, reste = (H, C) if qui else (C, H)
    autres = [(*(F.alleger(p.v, p.t, 1500) if len(p.t) > 1500 else (p.v, p.t)), p.os) for p in reste]
    k = SILHOUETTES[silhouette]
    taille = taille or (1280 if qui else 1536)                                            # un corps étale bien plus d'étoffe qu'une tête
    l = F.fabriquer(lot, j, taille, relief, k.get("facteur", 1.5), autres=autres, sss=p0[5], poses=[dict(machoire=(12, 0, 0))] if qui else essais(silhouette, j),
                    ombres=ombres(silhouette, qui))
    s = F.sommets(l)
    b = F.lointain(l, lot, 1900 if qui else 2600, j, sauf=("lacets", *getattr(m, "SANS_FOULE", ())), fixes=dict(peau=620, cheveux=520) if qui else None)
    nom = qui[0] if qui else silhouette
    e = k["echelle"]
    s["v"] = s["v"] * e
    b["v"] = b["v"] * e
    r = dict(lot=dict(couleur=l["couleur"], nr=l["nr"]), sommets=s, foule=b, articulations={o: (x * e).tolist() for o, x in j.items()})
    if qui:
        from tetes import fermeture
        r["cils"] = fermeture(m.VISAGE)
        r["verres"] = [(*(x * e for x in l[:3]), *l[3:]) for p in verres for l in p.lentilles]
    pickle.dump(r, open(os.path.join(CACHE, nom + ".pkl"), "wb"))
    print(f"{nom:10s} {len(s['t']):6d} triangles  {len(s['v']):6d} sommets  foule {len(b['t']):5d}  îlots {l['ilots']:3d}  atlas {l['ok'].mean():.0%}  {time.time() - t:.0f} s", flush=True)


def assembler():
    """Écrit les fichiers du site à partir du cache."""
    import ecrire
    from corps import OS, PARENT
    from pose import B2S
    from postures import ALLURES, POSTURES, a_l_echelle
    foule = ecrire.Glb()
    place = lambda a: {o: [round(float(x), 4) for x in B2S @ np.array(p)] for o, p in a.items()}
    # couleur, puis rugosité sur sept bits et métal sur le huitième, comme les objets du musée
    teinte = lambda b: np.concatenate([b["couleur"], (np.round(b["rug"] * 127) + 128 * (b["fait"][:, 1] > 0.5))[:, None] / 255], 1)
    reg = dict(os=OS, parents=[OS.index(PARENT[o]) if PARENT[o] else -1 for o in OS], corps={}, personnes=[])
    total = {}
    for nom, k in SILHOUETTES.items():
        f = os.path.join(CACHE, nom + ".pkl")
        if not os.path.exists(f):
            continue
        r = pickle.load(open(f, "rb"))
        total[nom] = ecrire.kit(nom, r["lot"], r["sommets"])
        b = r["foule"]
        foule.maillage(nom, b["v"], b["n"], b["t"], b["os"], b["poids"], b["fait"], teinte=teinte(b))
        # semelle : talon et pointe du pied gauche, pour poser les pieds
        s = r["sommets"]
        x = s["v"][(s["poids"][:, 0] > 0.9) & (s["os"][:, 0] == OS.index("piedG")) & (s["v"][:, 2] < 0.05)]
        m, e = importlib.import_module(k["module"]), k["echelle"]
        reg["corps"][nom] = dict(postures={n: a_l_echelle(p, k["echelle"]) for n, p in POSTURES[nom].items()}, allure=ALLURES[nom], semelle=[round(float(-x[:, 1].max()), 3), round(float(-x[:, 1].min()), 3)])
        if hasattr(m, "vapeur"):                                               # café fumant : le point suit la main droite
            reg["corps"][nom]["vapeur"] = place(dict(v=m.vapeur({o: np.array(p) / e for o, p in r["articulations"].items()}) * e))["v"]
        for p in PERSONNES:
            f = os.path.join(CACHE, p[0] + ".pkl")
            if p[2] != nom or not os.path.exists(f):
                continue
            r = pickle.load(open(f, "rb"))
            total[p[0]] = ecrire.kit(p[0], r["lot"], r["sommets"], relief=768)
            b = r["foule"]
            foule.maillage(p[0], b["v"], b["n"], b["t"], b["os"], b["poids"], teinte=teinte(b))
            q = dict(id=p[0], nom=p[1], corps=nom, peau=p[4], haut=round(float(r["sommets"]["v"][:, 2].max()), 3), cils=r["cils"], articulations=place(r["articulations"]))
            if r.get("verres"):                                                 # verres de lunettes : centre, demi-axes, carrure, demi-lune
                q["verres"] = [[round(float(x), 4) for a in l[:3] for x in B2S @ np.asarray(a, float)] + [l[3], int(l[4])] for l in r["verres"]]
            reg["personnes"].append(q)
    ordre = {p[0]: i for i, p in enumerate(PERSONNES)}
    reg["personnes"].sort(key=lambda x: ordre[x["id"]])
    o = foule.ecrire(os.path.join(ecrire.SORTIE, "foule.glb"))
    # une version pour tous les fichiers : le site la joint à leurs adresses, une forme gardée en cache ne reçoit pas la texture d'une autre
    v = hashlib.sha1()
    for n in sorted(os.listdir(ecrire.SORTIE)):
        if n.endswith((".glb", ".webp")):
            v.update(open(os.path.join(ecrire.SORTIE, n), "rb").read())
    reg["version"] = v.hexdigest()[:8]
    json.dump(reg, open(os.path.join(ecrire.SORTIE, "personnages.json"), "w", encoding="utf-8", newline="\n"), ensure_ascii=False, separators=(",", ":"))
    for n, t in total.items():
        print(f"{n:10s} glb {t['glb'] // 1024:4d} Ko  couleur {t['couleur'] // 1024:4d}  relief {t['relief'] // 1024:4d}  léger {t['leger'] // 1024:3d}  {t['triangles']} triangles")
    print("foule", o // 1024, "Ko ; total", sum(t["glb"] + t["couleur"] + t["relief"] for t in total.values()) // 1024 + o // 1024, "Ko")


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    if "--un" in sys.argv:                                                     # processus fils : un seul lot
        q = next((p for p in PERSONNES if p[0] == a[0]), None)
        cuire(q[2] if q else a[0], q)
        sys.exit()
    lots = [n for n in list(SILHOUETTES) + [p[0] for p in PERSONNES] if not a or n in a or next((p[2] for p in PERSONNES if p[0] == n), None) in a]
    if "--assembler" not in sys.argv:
        def lancer(n):
            p = subprocess.run([sys.executable, "-X", "utf8", __file__, n, "--un"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
            print("\n".join(x for x in p.stdout.splitlines() if x.strip() and not x.startswith(("Info", "Fra", "Warning: Unwrap"))), flush=True)
            return n if p.returncode else None
        with ThreadPoolExecutor(4) as quatre:
            rates = [n for n in quatre.map(lancer, lots) if n]
        if rates:
            sys.exit("Lots en échec : " + ", ".join(rates))
    assembler()
