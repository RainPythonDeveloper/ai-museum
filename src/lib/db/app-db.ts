import "server-only";
import { getDatabasePath, getSeedDataDir, getUploadsDir } from "@/lib/config/paths";
import { openDatabase, type Database } from "@/lib/db/client";
import { seedDemoIfEmpty } from "@/lib/exhibits/seed";

const cache = globalThis as unknown as { __museumDb?: Database };

/**
 * The app's shared database: opened once (cached on globalThis so hot reload does not leak handles),
 * migrated, and filled with the demo exhibits from data/exhibits when it is empty.
 * Only routes and pages call this; lib functions take the db as a parameter.
 */
export function getDb(): Database {
  if (!cache.__museumDb) {
    const db = openDatabase(getDatabasePath());
    seedDemoIfEmpty(db, getSeedDataDir(), getUploadsDir());
    cache.__museumDb = db;
  }
  return cache.__museumDb;
}
