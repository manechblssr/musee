-- Base partagée du musée (Cloudflare D1, SQLite).
-- Commentaires des œuvres (chacun porte son visiteur : modèle + graine de tenue), livre d'or,
-- réponse du créateur (reply, reply_at) sous chaque message,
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
  hidden      INTEGER NOT NULL DEFAULT 0,
  reply       TEXT,
  reply_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_comments_work ON comments (work, created_at);

CREATE TABLE IF NOT EXISTS guestbook (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  text        TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  token_hash  TEXT NOT NULL,
  author      TEXT NOT NULL,
  hidden      INTEGER NOT NULL DEFAULT 0,
  reply       TEXT,
  reply_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_guestbook_date ON guestbook (created_at);

CREATE TABLE IF NOT EXISTS hits (
  author  TEXT NOT NULL,
  kind    TEXT NOT NULL,
  ts      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hits_author ON hits (author, kind, ts);
CREATE INDEX IF NOT EXISTS idx_hits_ts ON hits (ts);

-- Visiteurs uniques (empreinte d'IP salée) : chacun ajoute une personne à la file d'attente devant le musée.
CREATE TABLE IF NOT EXISTS visits (
  author      TEXT PRIMARY KEY,
  first_seen  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stats (
  key    TEXT PRIMARY KEY,
  value  INTEGER NOT NULL
);
INSERT OR IGNORE INTO stats (key, value) VALUES ('visits', 0);

-- Sessions de visite (entrées par jour, temps passé) : empreinte salée, jamais l'IP.
-- day = date locale Europe/Paris ; durée = last_seen - started_at (battements toutes les 30 s).
CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,
  author      TEXT NOT NULL,
  day         TEXT NOT NULL,
  started_at  INTEGER NOT NULL,
  last_seen   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_day ON sessions (day);
CREATE INDEX IF NOT EXISTS idx_sessions_author_day ON sessions (author, day);
