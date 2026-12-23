/**
 * Ce que disent les figurants : les personnages du musée qui se promènent dans les salles sans avoir laissé de commentaire.
 *
 * Personne n'est derrière eux, et leur bulle l'écrit. Ils ne donnent donc aucun avis sur les œuvres : ils parlent de la salle, de ce
 * qu'on peut y faire, et d'eux-mêmes. Une réplique par rôle et par salle, puis une autre si on les aborde une seconde fois.
 * Ce qu'ils racontent du musée est vrai : les dix moutons, les deux bancs, le totem qui fait passer la journée, le carnet sous verre.
 */
import { L } from "../core/i18n.js";

const REPLIQUES = {
  critique: {
    hall: L("Je lis les panneaux avant de voir les œuvres. Sinon, on risque d'avoir un avis à soi.", "I read the panels before I see the works. Otherwise one might end up with an opinion of one's own."),
    rouge: L("J'ai un avis sur cette œuvre. J'attends que quelqu'un d'autre se lance.", "I do have an opinion on this one. I am waiting for someone else to go first."),
    expo: L("Tout est accroché bord à bord, comme dans un Salon. Choisissez un cadre et n'en bougez plus.", "Everything hangs frame to frame, Salon-style. Pick one and stay with it."),
    boutique: L("Dans un livre d'or, on n'écrit que du bien. C'est son seul défaut.", "People only write nice things in a guestbook. That is its one flaw."),
    encore: L("Chut. Je regarde.", "Hush. I am looking."),
  },
  touriste: {
    hall: L("La table du milieu est un plan : on touche une salle et on y est. J'ai fait trois allers-retours.", "The table in the middle is a map: tap a room and you are there. I went back and forth three times."),
    rouge: L("J'ai quarante photos de cette salle. Il y a mon pouce sur presque toutes.", "I have forty photos of this room. My thumb is in most of them."),
    expo: L("J'essaie de tout faire tenir dans une seule photo. Reculez un peu, s'il vous plaît.", "I am trying to fit everything into one photo. Could you step back a little, please?"),
    boutique: L("Je prends une affiche et un livre. Pour le reste, mon sac a dit non.", "I will take a poster and a book. My backpack said no to the rest."),
    encore: L("Vous pouvez me prendre en photo ? Avec le musée derrière. Tout le musée.", "Could you take my picture? With the museum behind me. All of it."),
  },
  retraite: {
    hall: L("Rien ne presse. J'ai déjà essayé les deux bancs.", "No hurry. I have already tried both benches."),
    rouge: L("Je fais chaque salle deux fois. La première pour regarder, la seconde pour être sûr.", "I do every room twice. Once to look, once to make sure."),
    expo: L("Il y a un carnet ouvert sous la vitrine. Il faut se pencher un peu.", "There is an open sketchbook in the glass case. You have to lean in a little."),
    boutique: L("Je laisse toujours un mot avant de partir. Cela prend du temps, j'écris gros.", "I always leave a note before I go. It takes a while, I write big."),
    encore: L("Vous avez vu l'heure ? Moi non plus.", "Have you seen the time? Neither have I."),
  },
  etudiante: {
    hall: L("Près de l'entrée, un totem fait passer la journée. J'ai attendu la nuit pour dessiner la verrière.", "By the entrance, a totem runs through the day. I waited for night to draw the glass roof."),
    rouge: L("Je dessine le cadre d'abord. Après, il faut bien s'attaquer au milieu.", "I draw the frame first. After that there is no way around the middle."),
    expo: L("J'en recopie un depuis une heure. Le mien penche.", "I have been copying one of these for an hour. Mine leans."),
    boutique: L("Des livres partout, et pas un carnet vide.", "Books everywhere, and not one blank sketchbook."),
    encore: L("Ne bougez plus. Voilà, c'est fait. Je vous voyais plus grand que ça.", "Don't move. There, done. I had you down as taller."),
  },
  parent: {
    hall: L("Vous n'auriez pas vu un enfant en jaune ? Ne vous pressez pas, je finis mon café.", "Have you seen a child in yellow? No rush, I am finishing my coffee."),
    rouge: L("C'est calme, ici. Trop calme. Il y a un enfant en jaune quelque part.", "It is quiet in here. Too quiet. There is a child in yellow somewhere."),
    expo: L("Hier soir, on m'a demandé de dessiner un cheval. Je viens voir comment on fait.", "Last night I was asked to draw a horse. I came to see how it is done."),
    boutique: L("Il y a des tasses sur la table ronde. Vides, j'ai vérifié.", "There are cups on the round table. Empty, I checked."),
    encore: L("Deux minutes. Je me pose deux minutes et je repars.", "Two minutes. I will stand here for two minutes, then I am off."),
  },
  enfant: {
    hall: L("Il y a dix moutons dorés cachés dans le musée. J'en ai vu un. Je dirai pas où.", "There are ten golden sheep hidden in the museum. I saw one. Not telling where."),
    rouge: L("J'ai rien touché. Presque.", "I didn't touch anything. Almost."),
    expo: L("Moi aussi je dessine. Sur les murs, on a pas voulu.", "I draw too. On the walls, but they said no."),
    boutique: L("Si mon papa demande, vous m'avez pas vu.", "If my dad asks, you never saw me."),
    encore: L("C'est quoi que vous préférez ? Moi c'est le cheval, dans le hall.", "What's your favourite? Mine is the horse, in the hall."),
  },
};

/** Ce que dit un personnage de ce rôle dans cette salle ; `encore` : on vient déjà de lui parler. */
export const replique = (role, salle, encore = false) => REPLIQUES[role][encore ? "encore" : salle] ?? REPLIQUES[role].encore;

/** Écrit sous la réplique : personne ne doit les prendre pour des visiteurs du site. */
export const MENTION = L("Personnage du musée", "Museum character");
export const PREMIER = L("Personne n'a encore commenté cette œuvre.", "Nobody has commented on this work yet.");
