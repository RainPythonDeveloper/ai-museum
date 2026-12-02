import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "@/lib/db/migrations";

export type Database = DatabaseSync;

/** Opens (creating if needed) a database and brings its schema up to date. Pass ":memory:" in tests. */
export function openDatabase(file: string): Database {
  const inMemory = file === ":memory:";
  if (!inMemory) mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON");
  if (!inMemory) db.exec("PRAGMA journal_mode = WAL");
  migrate(db);
  return db;
}
