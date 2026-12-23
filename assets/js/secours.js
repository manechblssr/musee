/**
 * Filet de sécurité, hors des modules : si l'un d'eux n'arrive pas (coupure, navigateur trop ancien), aucun ne démarre
 * et l'accueil resterait à 0 % sans un mot. Écrit en JavaScript simple pour que les vieux navigateurs le comprennent.
 */
(function () {
  var html = document.documentElement;

  function enAnglais() {
    var q = /[?&]lang=(en|fr)/.exec(location.search), v = null;
    try { v = localStorage.getItem("musee:langue"); } catch (e) { /* stockage indisponible */ }
    return (q ? q[1] : v || navigator.language || "fr").toLowerCase().indexOf("fr") !== 0;
  }

  function expliquer() {
    var etat = document.querySelector(".start__progress"), en = enAnglais();
    if (html.classList.contains("est-lance") || !etat || document.querySelector(".start__panne")) return;
    var p = document.createElement("p"), b = document.createElement("button");
    p.className = "start__panne";
    p.lang = b.lang = en ? "en" : "fr";
    p.setAttribute("role", "alert");
    p.textContent = en
      ? "The museum did not arrive in full: the connection dropped, or this browser is too old for the 3D visit."
      : "Le musée n'est pas arrivé en entier : la connexion a lâché, ou ce navigateur est trop ancien pour la visite en 3D.";
    b.className = "btn btn--ghost";
    b.type = "button";
    b.textContent = en ? "Try again" : "Réessayer";
    b.addEventListener("click", function () { location.reload(); });
    etat.parentNode.insertBefore(p, etat);
    etat.parentNode.replaceChild(b, etat);
    document.querySelector(".start").style.setProperty("--p", 1); // la façade finit de se dessiner
  }

  var principal = document.querySelector("script[type=module]");
  if (principal) principal.addEventListener("error", expliquer);
  addEventListener("load", expliquer);
})();
