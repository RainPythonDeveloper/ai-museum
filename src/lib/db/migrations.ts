import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "@/lib/db/transaction";

/**
 * Schema history. Index + 1 is the schema version stored in PRAGMA user_version.
 * Never edit an existing entry: append a new one.
 * Per-language texts live in exhibit_texts; `era` holds JSON like {"kk": "XII ғ.", "ru": "XII в."}.
 */
export const MIGRATIONS: readonly string[] = [
  // v1. IF NOT EXISTS: databases created before migrations existed already have these tables.
  `CREATE TABLE IF NOT EXISTS exhibits (
     id            TEXT PRIMARY KEY,
     status        TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
     era           TEXT,
     inventory_no  TEXT,
     photo         TEXT,
     photo_credit  TEXT,
     photo_license TEXT,
     photo_source  TEXT,
     model         TEXT,
     model_ios     TEXT,
     tour_scene    TEXT,
     created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   );
   CREATE TABLE IF NOT EXISTS exhibit_texts (
     exhibit_id  TEXT NOT NULL REFERENCES exhibits (id) ON DELETE CASCADE,
     lang        TEXT NOT NULL CHECK (lang IN ('kk', 'ru', 'en')),
     name        TEXT NOT NULL,
     description TEXT NOT NULL,
     source      TEXT,
     origin      TEXT NOT NULL DEFAULT 'museum',
     verified    INTEGER NOT NULL DEFAULT 1,
     PRIMARY KEY (exhibit_id, lang)
   );`,
  // v2. Collection sections on the home page (monuments, batyrs, nature, artifacts).
  `ALTER TABLE exhibits ADD COLUMN category TEXT NOT NULL DEFAULT 'monument'
     CHECK (category IN ('monument', 'artifact', 'batyr', 'nature'));`,
  // v3. Generated "quiz yourself" questions, cached per exhibit + language + hash of the source text,
  // so an edited text gets a fresh quiz and an unchanged one never calls the model again.
  `CREATE TABLE IF NOT EXISTS quiz_cache (
     exhibit_id TEXT NOT NULL REFERENCES exhibits (id) ON DELETE CASCADE,
     lang       TEXT NOT NULL,
     text_hash  TEXT NOT NULL,
     quiz       TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     PRIMARY KEY (exhibit_id, lang, text_hash)
   );`,
];

export function getSchemaVersion(db: DatabaseSync): number {
  const row = db.prepare("PRAGMA user_version").get() as { user_version: number };
  return row.user_version;
}

/** Applies pending migrations. Returns the resulting schema version. */
export function migrate(db: DatabaseSync): number {
  for (let version = getSchemaVersion(db); version < MIGRATIONS.length; version++) {
    withTransaction(db, () => {
      db.exec(MIGRATIONS[version]);
      db.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
  return getSchemaVersion(db);
}
