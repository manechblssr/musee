"""Mise en pose hors du site : mêmes os, mêmes angles et mêmes poids que dans le navigateur, pour juger une posture sur la planche."""
import numpy as np

from corps import OS, PARENT


def euler(x, y, z):
    """Rotation XYZ comme three.js (repère du site : X à gauche du personnage, Y en haut, Z devant), en radians."""
    a, b, c, d, e, f = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return np.array([[c * e, -c * f, d], [a * f + b * e * d, a * e - b * f * d, -b * c], [b * f - a * e * d, b * e + a * f * d, a * c]])


# (x, y, z) Blender → (x, z, -y) three.js
B2S = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)


ENFANT = {f"{a}{c}": f"{b}{c}" for a, b in (("bras", "avant"), ("avant", "main")) for c in "GD"}


def base(j, o):
    """
    Axes propres d'un os (colonnes, repère du site). Pour un bras : y remonte le long de l'os, x est l'axe de pliure ; un bras
    pendant retombe donc sur les axes du personnage. Les autres os gardent ces axes-là.
    """
    if o in ENFANT:
        y = j[o] - j[ENFANT[o]]
    elif o.startswith("main"):
        y = j["avant" + o[-1]] - j[o]
    else:
        return np.eye(3)
    y = B2S @ y
    y = y / np.linalg.norm(y)
    x = np.array([1.0, 0, 0]) - y[0] * y
    x = x / np.linalg.norm(x)
    return np.stack([x, y, np.cross(x, y)], 1)


def jambe(hanche, genou, cheville, B, appui):
    """
    Cuisse, jambe et pied d'un côté, le pied posé là où on le demande : `hanche`, `genou`, `cheville` au repos (repère du site),
    `B` matrice du bassin, `appui` = (vers la gauche, vers l'avant, hauteur, ouverture en degrés, talon levé en degrés).
    """
    dx, dz, dy, lacet, tangage = appui
    c, s = np.cos(np.radians(lacet)), np.sin(np.radians(lacet))
    Rp = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) @ euler(np.radians(tangage), 0, 0)
    H = (B @ np.append(hanche, 1))[:3]
    # le pied pivote sur l'avant de la semelle quand le talon se lève, sur le talon quand la pointe se lève
    bout = np.array([0, -cheville[1], 0.09 if tangage > 0 else -0.05])
    A = cheville + np.array([dx, dy, dz]) + bout - euler(np.radians(tangage), 0, 0) @ bout
    a, b = np.linalg.norm(genou - hanche), np.linalg.norm(cheville - genou)
    d = A - H
    D = np.linalg.norm(d)
    u = d / D
    D = min(D, (a + b) * 0.9995)
    A = H + u * D
    k = (a * a + D * D - b * b) / (2 * a * D)
    avant = np.array([s, 0, c])
    v = avant - (avant @ u) * u
    v /= np.linalg.norm(v)
    G = H + u * a * k + v * a * np.sqrt(max(0.0, 1 - k * k))

    def axes(haut, bas, vers):
        y = (haut - bas) / np.linalg.norm(haut - bas)
        x = np.cross(y, vers)
        x /= np.linalg.norm(x)
        return np.stack([x, y, np.cross(x, y)], 1)

    def os(R, repos, pose):
        m = np.eye(4)
        m[:3, :3] = R
        m[:3, 3] = pose - R @ repos
        return m

    z = np.array([0, 0, 1.0])
    return (os(axes(H, G, v) @ axes(hanche, genou, z).T, hanche, H), os(axes(G, A, v) @ axes(genou, cheville, z).T, genou, G), os(Rp, cheville, A))


def matrices(j, angles, decal=None):
    """
    {os: matrice 3×4 appliquée aux sommets au repos}, dans le repère du site. En plus des angles : « hanche » déplace le bassin
    (mètres : gauche, haut, avant), « appuiG » et « appuiD » posent les pieds (voir `jambe`).
    """
    M = {}
    if "hanche" in angles:
        decal = dict(decal or {}, bassin=np.asarray(angles["hanche"], float) @ B2S)
    for o in OS:
        if o not in j:
            continue
        p = B2S @ j[o]
        B = base(j, o)
        R = B @ euler(*np.radians(angles.get(o, (0, 0, 0)))) @ B.T
        c = o[-1]
        if "appui" + c in angles and o == "cuisse" + c:
            M["cuisse" + c], M["jambe" + c], M["pied" + c] = jambe(p, B2S @ j["jambe" + c], B2S @ j["pied" + c], M["bassin"], angles["appui" + c])
        if o in M:
            continue
        L = np.eye(4)
        L[:3, :3] = R
        L[:3, 3] = p - R @ p + (B2S @ np.asarray(decal[o]) if decal and o in decal else 0)
        q = PARENT[o]
        while q is not None and q not in M:
            q = PARENT[q]
        M[o] = (M[q] @ L) if q else L
    return M


def poids(piece, j):
    """(noms, tableau n × k) normalisé."""
    w = {piece.os: np.ones(len(piece.v))} if isinstance(piece.os, str) else piece.os(piece.v)
    noms = [n if n in j else "tete" for n in w]
    W = np.stack([np.broadcast_to(np.asarray(x, float), (len(piece.v),)) for x in w.values()], 1)
    return noms, W / np.maximum(W.sum(1, keepdims=True), 1e-9)


def poser_pieces(pieces, j, angles, decal=None):
    M = matrices(j, angles, decal)
    for p in pieces:
        noms, W = poids(p, j)
        v = np.concatenate([p.v @ B2S.T, np.ones((len(p.v), 1))], 1)
        r = sum(W[:, i:i + 1] * (v @ M[n][:3].T) for i, n in enumerate(noms))
        p.v = r @ B2S
    return pieces


def ramener(j, angles, os):
    """(R, d) : ce qu'on modèle dans la pose `angles`, tenu par l'os `os`, ramené dans la pose de modelage."""
    M = matrices(j, angles)[os]
    R = B2S.T @ M[:3, :3].T @ B2S
    return R, -R @ (B2S.T @ M[:3, 3])


def prise(j, c):
    """Repère d'une main au repos : poignet, sens des doigts, côté du pouce, sens de la paume (repère de Blender)."""
    s = 1 if c == "G" else -1
    w = j["main" + c]
    a = w - j["avant" + c]
    a = a / np.linalg.norm(a)
    p = np.array([-s, 0.0, 0.0])
    p = p - p @ a * a
    p /= np.linalg.norm(p)
    l = np.cross(a, p)
    return w, a, (l if l[2] - 0.4 * l[1] > 0 else -l), p


def atteindre(j, c, ou, avant, paume, coude=None, depart=None, souple=0.02, poids_main=0.10):
    """
    Angles du bras `c` qui amènent le poignet en `ou`, doigts vers `avant`, paume vers `paume`, buste droit ; `coude` : point vers
    lequel pousser le coude. Résolu une fois pour toutes ici : le site ne fait que rejouer les angles.
    """
    from scipy.optimize import least_squares
    w, a, l, p = prise(j, c)
    ou, avant, paume = (np.asarray(x, float) for x in (ou, avant, paume))
    avant = avant / np.linalg.norm(avant)
    paume = paume - paume @ avant * avant
    paume /= np.linalg.norm(paume)
    noms = [("bras" + c, 0), ("bras" + c, 1), ("bras" + c, 2), ("avant" + c, 0), ("avant" + c, 1), ("main" + c, 0), ("main" + c, 1), ("main" + c, 2)]
    x0 = np.zeros(8) if depart is None else np.radians(depart)

    def dire(x):
        d = {}
        for (o, k), v in zip(noms, np.degrees(x)):
            d.setdefault(o, [0.0, 0.0, 0.0])[k] = float(v)
        return d

    def erreur(x):
        T = matrices(j, dire(x))
        M = T["main" + c]
        q = lambda v, k: (M @ np.append(B2S @ v, k))[:3] @ B2S
        r = np.array([0.4, 0.5, 0.4, 0.15, 0.6, 1.0, 1.0, 1.0]) * souple * x
        # le coude ne se plie que dans un sens
        plie = max(0.0, x[3] - np.radians(38)) * 3
        co = ((T["avant" + c] @ np.append(B2S @ j["avant" + c], 1))[:3] @ B2S - coude) * 0.8 if coude is not None else np.zeros(3)
        return np.concatenate([(q(w, 1) - ou) * 6, (q(a, 0) - avant) * poids_main * 5, (q(p, 0) - paume) * poids_main * 5, r, [plie], co])

    best = None
    for e in ([0, 0, 0, 0, 0, 0, 0, 0], [-0.5, 0, 0, -1, 0, 0, 0, 0], [0.5, 0.5, 0, -0.8, 0, 0, 0, 0], [-0.5, -0.8, 0.3, -1.2, 0, 0, 0.6, 0]):
        r = least_squares(erreur, x0 + np.array(e, float), bounds=(-2.9, 2.9))
        if best is None or r.cost < best.cost:
            best = r
    M = matrices(j, dire(best.x))["main" + c]
    ecart = np.linalg.norm((M @ np.append(B2S @ w, 1))[:3] @ B2S - ou)
    return {o: tuple(round(v, 1) for v in x) for o, x in dire(best.x).items()}, float(ecart)
