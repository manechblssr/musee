/**
 * Clavier dans les fenêtres (plan, billetterie, livre d'or, commentaire, reprise) : la touche Tab tourne à
 * l'intérieur de la fenêtre ouverte, au lieu de se perdre dans l'interface qu'elle recouvre.
 */
const COMMANDES = "a[href], button, input:not([type=hidden]), textarea, select, summary, [tabindex]:not([tabindex='-1'])";

const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";

/** La fenêtre ouverte la plus haute, ou null. */
const fenetre = () => [...document.querySelectorAll("[aria-modal=true]")].filter(visible).at(-1) ?? null;

addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
  const f = fenetre();
  if (!f) return;
  const l = [...f.querySelectorAll(COMMANDES)].filter((x) => !x.disabled && !x.closest("[inert]") && visible(x));
  if (!l.length) return;
  const i = l.indexOf(document.activeElement);
  if (i !== -1 && i !== (e.shiftKey ? 0 : l.length - 1)) return; // au milieu, le navigateur fait bien son travail
  e.preventDefault();
  l[e.shiftKey ? l.length - 1 : 0].focus();
});
