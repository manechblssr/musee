use std::path::Path;
use std::sync::{Arc, Mutex};

use musee_core::protocol::{CommentEntry, DayStat, GuestbookEntry};
use rusqlite::{Connection, OptionalExtension, params};

use crate::error::ApiError;

const SCHEMA_SQL: &str = include_str!("../../../server/schema.sql");

#[derive(Clone)]
pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

impl Database {
    pub fn open_file(path: &Path) -> Result<Self, ApiError> {
        let conn = Connection::open(path)?;
        conn.execute_batch(SCHEMA_SQL)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    pub fn open_in_memory() -> Result<Self, ApiError> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch(SCHEMA_SQL)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    fn lock(&self) -> Result<std::sync::MutexGuard<'_, Connection>, ApiError> {
        self.conn
            .lock()
            .map_err(|_| anyhow::anyhow!("Verrou SQLite corrompu"))
            .map_err(ApiError::Internal)
    }

    pub fn list_comments(&self, per_work: usize) -> Result<Vec<CommentEntry>, ApiError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT id, work, name, text, model, seed, created_at FROM (
               SELECT *, ROW_NUMBER() OVER (PARTITION BY work ORDER BY created_at DESC) AS rn
               FROM comments WHERE hidden = 0
             ) WHERE rn <= ?1 ORDER BY created_at",
        )?;
        let rows = stmt.query_map(params![per_work as i64], |r| {
            let seed_i64: i64 = r.get(5)?;
            Ok(CommentEntry {
                id: r.get(0)?,
                work: r.get(1)?,
                name: r.get(2)?,
                text: r.get(3)?,
                model: r.get(4)?,
                seed: seed_i64 as u32,
                date: r.get(6)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn list_guestbook(&self, limit: usize) -> Result<Vec<GuestbookEntry>, ApiError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT id, name, text, created_at FROM (
               SELECT * FROM guestbook WHERE hidden = 0 ORDER BY created_at DESC LIMIT ?1
             ) ORDER BY created_at",
        )?;
        let rows = stmt.query_map(params![limit as i64], |r| {
            Ok(GuestbookEntry {
                id: r.get(0)?,
                name: r.get(1)?,
                text: r.get(2)?,
                date: r.get(3)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn recent_hits(
        &self,
        author: &str,
        kind: &str,
        since_ms: i64,
        global_since_ms: i64,
    ) -> Result<(Vec<i64>, usize), ApiError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT ts FROM hits WHERE author = ?1 AND kind = ?2 AND ts > ?3 ORDER BY ts DESC",
        )?;
        let rows = stmt.query_map(params![author, kind, since_ms], |r| r.get::<_, i64>(0))?;
        let mut times = Vec::new();
        for row in rows {
            times.push(row?);
        }
        let global_n: i64 = conn.query_row(
            "SELECT COUNT(*) FROM hits WHERE ts > ?1",
            params![global_since_ms],
            |r| r.get(0),
        )?;
        Ok((times, global_n.max(0) as usize))
    }

    pub fn insert_comment(
        &self,
        author: &str,
        now_ms: i64,
        entry: &CommentEntry,
        token_hash: &str,
    ) -> Result<(), ApiError> {
        let mut conn = self.lock()?;
        let tx = conn.transaction()?;
        tx.execute(
            "INSERT INTO hits (author, kind, ts) VALUES (?1, 'comment', ?2)",
            params![author, now_ms],
        )?;
        tx.execute(
            "INSERT INTO comments (id, work, name, text, model, seed, created_at, token_hash, author)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                entry.id,
                entry.work,
                entry.name,
                entry.text,
                entry.model,
                i64::from(entry.seed),
                entry.date,
                token_hash,
                author,
            ],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub fn insert_guestbook(
        &self,
        author: &str,
        now_ms: i64,
        entry: &GuestbookEntry,
        token_hash: &str,
    ) -> Result<(), ApiError> {
        let mut conn = self.lock()?;
        let tx = conn.transaction()?;
        tx.execute(
            "INSERT INTO hits (author, kind, ts) VALUES (?1, 'guestbook', ?2)",
            params![author, now_ms],
        )?;
        tx.execute(
            "INSERT INTO guestbook (id, name, text, created_at, token_hash, author)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                entry.id, entry.name, entry.text, entry.date, token_hash, author,
            ],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub fn prune_old_hits(&self, before_ms: i64) -> Result<(), ApiError> {
        let conn = self.lock()?;
        conn.execute("DELETE FROM hits WHERE ts < ?1", params![before_ms])?;
        Ok(())
    }

    pub fn visit_count(&self) -> Result<i64, ApiError> {
        let conn = self.lock()?;
        let v: Option<i64> = conn
            .query_row("SELECT value FROM stats WHERE key = 'visits'", [], |r| {
                r.get(0)
            })
            .optional()?;
        Ok(v.unwrap_or(0))
    }

    pub fn add_visit(&self, author: &str, iso_now: &str) -> Result<(i64, bool), ApiError> {
        let mut conn = self.lock()?;
        let tx = conn.transaction()?;
        let changed = tx.execute(
            "INSERT OR IGNORE INTO visits (author, first_seen) VALUES (?1, ?2)",
            params![author, iso_now],
        )?;
        if changed > 0 {
            tx.execute(
                "UPDATE stats SET value = value + 1 WHERE key = 'visits'",
                [],
            )?;
        }
        let count: i64 = tx
            .query_row("SELECT value FROM stats WHERE key = 'visits'", [], |r| {
                r.get(0)
            })
            .optional()?
            .unwrap_or(0);
        tx.commit()?;
        Ok((count, changed > 0))
    }

    pub fn count_sessions_day(&self, author: &str, day: &str) -> Result<usize, ApiError> {
        let conn = self.lock()?;
        let n: i64 = conn.query_row(
            "SELECT COUNT(*) FROM sessions WHERE author = ?1 AND day = ?2",
            params![author, day],
            |r| r.get(0),
        )?;
        Ok(n.max(0) as usize)
    }

    pub fn start_session(
        &self,
        id: &str,
        author: &str,
        day: &str,
        now_ms: i64,
    ) -> Result<(), ApiError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT INTO sessions (id, author, day, started_at, last_seen) VALUES (?1, ?2, ?3, ?4, ?4)",
            params![id, author, day, now_ms],
        )?;
        Ok(())
    }

    pub fn ping_session(
        &self,
        id: &str,
        author: &str,
        now_ms: i64,
        max_ms: i64,
    ) -> Result<(), ApiError> {
        let conn = self.lock()?;
        conn.execute(
            "UPDATE sessions SET last_seen = MIN(?1, started_at + ?2) WHERE id = ?3 AND author = ?4",
            params![now_ms, max_ms, id, author],
        )?;
        Ok(())
    }

    pub fn admin_stats(
        &self,
        days: &[String],
        prune_before_day: &str,
    ) -> Result<Vec<DayStat>, ApiError> {
        let conn = self.lock()?;
        let first_day = days.first().map(String::as_str).unwrap_or("");
        let mut stmt = conn.prepare(
            "SELECT day, COUNT(*), COUNT(DISTINCT author), AVG(last_seen - started_at)
             FROM sessions WHERE day >= ?1 GROUP BY day",
        )?;
        let rows = stmt.query_map(params![first_day], |r| {
            let avg_ms: Option<f64> = r.get(3)?;
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?,
                ((avg_ms.unwrap_or(0.0)) / 1000.0).round() as i64,
            ))
        })?;
        let mut by_day = std::collections::HashMap::new();
        for row in rows {
            let (d, s, v, avg) = row?;
            by_day.insert(d, (s, v, avg));
        }
        conn.execute(
            "DELETE FROM sessions WHERE day < ?1",
            params![prune_before_day],
        )?;
        Ok(days
            .iter()
            .map(|d| {
                let (sessions, visitors, avg_seconds) = by_day.get(d).copied().unwrap_or((0, 0, 0));
                DayStat {
                    day: d.clone(),
                    sessions,
                    visitors,
                    avg_seconds,
                }
            })
            .collect())
    }

    pub fn find_entry_token_hash(
        &self,
        is_comment: bool,
        id: &str,
    ) -> Result<Option<String>, ApiError> {
        let conn = self.lock()?;
        let sql = if is_comment {
            "SELECT token_hash FROM comments WHERE id = ?1 AND hidden = 0"
        } else {
            "SELECT token_hash FROM guestbook WHERE id = ?1 AND hidden = 0"
        };
        Ok(conn.query_row(sql, params![id], |r| r.get(0)).optional()?)
    }

    pub fn hide_entry(&self, is_comment: bool, id: &str) -> Result<(), ApiError> {
        let conn = self.lock()?;
        let sql = if is_comment {
            "UPDATE comments SET hidden = 1 WHERE id = ?1"
        } else {
            "UPDATE guestbook SET hidden = 1 WHERE id = ?1"
        };
        conn.execute(sql, params![id])?;
        Ok(())
    }
}
