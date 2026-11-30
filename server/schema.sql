-- Base partagée du musée (Cloudflare D1, SQLite).
-- Commentaires des œuvres (chacun porte son visiteur : modèle + graine de tenue), livre d'or,
-- et journal d'envois pour la limitation de fréquence (empreinte d'adresse IP salée, jamais l'IP).

CREATE TABLE IF NOT EXISTS comments (
  id          TEXT PRIMARY KEY,
  work        TEXT NOT NULL,
  name        TEXT NOT NULL,
  text        TEXT NOT NULL,
  model       INTEGER NOT NULL,
  seed        INTEGER NOT NULL,
  created_at  TEXT NOT NULL,
  token_hash  TEXT NOT NULL,
  author      TEXT NOT NULL,
  hidden      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_comments_work ON comments (work, created_at);

CREATE TABLE IF NOT EXISTS guestbook (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  text        TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  token_hash  TEXT NOT NULL,
  author      TEXT NOT NULL,
  hidden      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_guestbook_date ON guestbook (created_at);

CREATE TABLE IF NOT EXISTS hits (
  author  TEXT NOT NULL,
  kind    TEXT NOT NULL,
  ts      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hits_author ON hits (author, kind, ts);
CREATE INDEX IF NOT EXISTS idx_hits_ts ON hits (ts);
