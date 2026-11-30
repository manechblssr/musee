/**
 * Ressort critique amorti (lissage exponentiel du second ordre).
 * Calculé sur le temps réel écoulé : même rendu à 60, 120 ou 144 Hz,
 * départ et arrivée sans à-coup, vitesse conservée d'un geste à l'autre.
 * Renvoie [position, vitesse].
 */
export function smoothDamp(cur, target, vel, time, dt) {
  const omega = 2 / time;
  const x = omega * dt;
  const k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel + omega * change) * dt;
  return [target + (change + temp) * k, (vel - omega * temp) * k];
}

export const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
