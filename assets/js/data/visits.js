/**
 * Nombre de visiteurs du site : chacun ajoute une personne à la file d'attente devant le musée.
 * Un visiteur n'est compté qu'une fois : marque sur l'appareil, et empreinte d'IP salée côté serveur.
 * Sans réseau, on reprend le dernier nombre connu (ou 1 : vous-même).
 */
import { api, apiEnabled } from "../core/api.js";

const COUNTED = "musee:visite-comptee";
const CACHE = "musee:visites";
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* stockage indisponible */ } };

export async function visitCount() {
  const cached = Math.max(1, Number(read(CACHE)) || 0);
  if (!apiEnabled) return cached;
  try {
    const n = read(COUNTED) ? await api.visits() : await api.addVisit();
    write(COUNTED, "1");
    write(CACHE, n);
    return Math.max(1, n);
  } catch {
    return cached;
  }
}
