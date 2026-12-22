/**
 * Fichiers du musée : une connexion qui se coupe un instant (train, ascenseur, changement d'antenne)
 * a droit à un second essai avant qu'un repli prenne le relais.
 */
const PAUSE = 900; // ms

/** Relance une fois un chargement qui échoue. */
export const insister = (charger) => charger().catch(() => new Promise((r) => setTimeout(r, PAUSE)).then(charger));

/** Image décodée, prête à dessiner. */
export const chargerImage = (url) => insister(async () => {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
});
