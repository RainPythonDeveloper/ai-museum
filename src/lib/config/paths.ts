import path from "node:path";
import { optionalEnv, type Env } from "@/lib/config/env";

/** Runtime data (SQLite database, uploads). Gitignored. Override with STORAGE_DIR. */
export function getStorageDir(env: Env = process.env): string {
  // turbopackIgnore: runtime data is read at request time and must not be traced into the server bundle.
  return path.resolve(/*turbopackIgnore: true*/ optionalEnv("STORAGE_DIR", env) ?? path.join(process.cwd(), "storage"));
}

export function getDatabasePath(env: Env = process.env): string {
  return path.join(getStorageDir(env), "museum.db");
}

export function getUploadsDir(env: Env = process.env): string {
  return path.join(getStorageDir(env), "uploads");
}

/** Committed demo exhibits loaded by `npm run seed`. */
export function getSeedDataDir(): string {
  return path.join(process.cwd(), "data", "exhibits");
}
