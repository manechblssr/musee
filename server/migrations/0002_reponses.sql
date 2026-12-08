-- Réponse du créateur sous un commentaire ou un mot du livre d'or (bases créées avant cette colonne).
-- npx wrangler d1 execute musee --remote --file migrations/0002_reponses.sql
ALTER TABLE comments ADD COLUMN reply TEXT;
ALTER TABLE comments ADD COLUMN reply_at TEXT;
ALTER TABLE guestbook ADD COLUMN reply TEXT;
ALTER TABLE guestbook ADD COLUMN reply_at TEXT;
