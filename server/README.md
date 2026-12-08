# API du musée (commentaires, visiteurs, livre d'or)

Cloudflare Worker + base D1 : tous les visiteurs voient les commentaires publiés, leurs visiteurs 3D
(personnage choisi + tenue) et le livre d'or. Gratuit dans les limites du plan Workers Free.

## Ce que fait le serveur

| Route | Rôle |
|---|---|
| `GET /comments` | commentaires publiés (12 plus récents par œuvre) avec `model` et `seed` du visiteur |
| `POST /comments` | publie `{ work, name, text, model, seed, elapsed, site }`, renvoie l'entrée et un jeton de suppression |
| `DELETE /comments/:id` | retrait par l'auteur (en-tête `X-Delete-Token`) ou l'administrateur |
| `GET /guestbook`, `POST /guestbook`, `DELETE /guestbook/:id` | même chose pour le livre d'or (60 mots) |
| `GET /live` (WebSocket) | visite en direct : salle partagée `LiveRoom` (Durable Object), positions des visiteurs connectés |
| `GET /visits`, `POST /visits` | nombre de visiteurs uniques (empreinte d'IP salée), qui règle la longueur de la file d'attente devant le musée |

Sécurité, toute refaite côté serveur :

- **Format** : JSON de 2 Ko au plus. L'écriture n'est acceptée que depuis les origines de `ALLOWED_ORIGINS`.
- **Textes** :
  - normalisés en Unicode NFC ;
  - caractères de contrôle, invisibles et inversions de sens retirés ;
  - balises et chevrons supprimés ;
  - longueurs bornées et liens refusés.
- **Listes blanches** : l'œuvre doit figurer dans `WORKS` et le modèle de visiteur être compris entre 0 et 3.
- **Robots** : un champ piège invisible doit rester vide, et l'envoi doit arriver au moins 2,5 s après l'ouverture du formulaire.
- **Fréquence** :
  - limites par empreinte SHA-256 salée de l'IP (l'IP n'est jamais stockée) ;
  - commentaires : 5 par 10 min, 20 s d'écart minimum, 20 par jour ;
  - livre d'or : 3 par 10 min, 10 par jour ;
  - plafond global de 120 envois par 10 min, tous visiteurs confondus.
- **Affichage** : le site échappe toujours les textes à l'affichage.

## Tester en local (sans Cloudflare)

```
node server/dev.mjs
```

Lance le même Worker avec `node:sqlite` à la place de D1, sur http://127.0.0.1:8788. Le musée servi sur
`localhost:5173` l'utilise automatiquement.

## Mettre en ligne

Les commandes se lancent depuis `server/` :

```
npx wrangler login
npx wrangler d1 create musee
```

1. Copier l'identifiant affiché par `d1 create` dans `database_id` (wrangler.toml).
2. Créer les tables :
   ```
   npx wrangler d1 execute musee --remote --file=schema.sql
   ```
3. Définir le sel des empreintes d'IP (une chaîne aléatoire) :
   ```
   npx wrangler secret put SALT
   ```
4. Facultatif : définir le jeton qui permet de masquer n'importe quel message :
   ```
   npx wrangler secret put ADMIN_TOKEN
   ```
5. Déployer :
   ```
   npx wrangler deploy
   ```
   La commande affiche l'adresse `https://musee-api.<compte>.workers.dev`. Ensuite :
   - la reporter dans `PROD` (assets/js/core/api.js) ;
   - l'ajouter à `connect-src` dans la CSP de index.html et de _headers.

## Modérer

Masquer un message (il reste en base, `hidden = 1`) :

```
curl -X DELETE https://musee-api.<compte>.workers.dev/comments/<id> -H "Authorization: Bearer <ADMIN_TOKEN>"
```

Plus simple : sur le site, le créateur (reconnu par son adresse ou sa clé d'appareil) voit « Répondre » et
« Supprimer » sous chaque commentaire et chaque mot du livre d'or. Le cockpit fait de même avec le jeton
admin, qui peut être `ADMIN_TOKEN` ou la clé d'appareil (`server/.owner-key`).

Répondre sous un message (une réponse par message, remplaçable ; texte vide : réponse retirée) :

```
curl -X POST https://musee-api.<compte>.workers.dev/comments/<id>/reply -H "Authorization: Bearer <jeton>" \
  -H "Content-Type: application/json" --data '{"text":"Merci !"}'
```

Bases créées avant les réponses : `npx wrangler d1 execute musee --remote --file migrations/0002_reponses.sql`.
