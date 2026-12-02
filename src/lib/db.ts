import "server-only";
import { DatabaseSync } from "node:sqlite";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { LANGS, type Lang } from "./i18n";

export const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || "storage");
export const UPLOADS_DIR = path.join(STORAGE_DIR, "uploads");
const DB_PATH = path.join(STORAGE_DIR, "museum.db");
const DEMO_DIR = path.resolve("data/exhibits");

export type TextOrigin = "museum" | "wikipedia" | "curator" | "machine_translation";
export type ExhibitText = {
  lang: Lang;
  name: string;
  description: string;
  source: string | null;
  origin: TextOrigin;
  verified: boolean;
};
export type Exhibit = {
  id: string;
  status: "draft" | "published";
  era: Partial<Record<Lang, string>> | null;
  inventoryNo: string | null;
  photo: string | null; // path relative to UPLOADS_DIR
  photoCredit: string | null;
  photoLicense: string | null;
  photoSource: string | null;
  model: string | null; // GLB relative to UPLOADS_DIR
  modelIos: string | null; // USDZ relative to UPLOADS_DIR
  tourScene: string | null;
  createdAt: string;
  updatedAt: string;
  texts: Partial<Record<Lang, ExhibitText>>;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS exhibits (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  era TEXT,
  inventory_no TEXT,
  photo TEXT,
  photo_credit TEXT,
  photo_license TEXT,
  photo_source TEXT,
  model TEXT,
  model_ios TEXT,
  tour_scene TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS exhibit_texts (
  exhibit_id TEXT NOT NULL REFERENCES exhibits(id) ON DELETE CASCADE,
  lang TEXT NOT NULL CHECK (lang IN ('kk','ru','en')),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  source TEXT,
  origin TEXT NOT NULL DEFAULT 'museum',
  verified INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (exhibit_id, lang)
);
`;

type Row = Record<string, string | number | null>;

const globalForDb = globalThis as unknown as { museumDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (globalForDb.museumDb) return globalForDb.museumDb;
  mkdirSync(UPLOADS_DIR, { recursive: true });
  const conn = new DatabaseSync(DB_PATH);
  conn.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  conn.exec(SCHEMA);
  globalForDb.museumDb = conn;
  const { n } = conn.prepare("SELECT COUNT(*) AS n FROM exhibits").get() as { n: number };
  if (n === 0) seedDemo(conn);
  return conn;
}

/** Loads the demo exhibits from data/exhibits on first start (empty database). */
function seedDemo(conn: DatabaseSync) {
  if (!existsSync(DEMO_DIR)) return;
  for (const id of readdirSync(DEMO_DIR)) {
    const file = path.join(DEMO_DIR, id, "exhibit.json");
    if (!existsSync(file)) continue;
    const ex = JSON.parse(readFileSync(file, "utf8"));
    let photo: string | null = null;
    if (ex.photo?.file) {
      mkdirSync(path.join(UPLOADS_DIR, id), { recursive: true });
      photo = `${id}/${ex.photo.file}`;
      copyFileSync(path.join(DEMO_DIR, id, ex.photo.file), path.join(UPLOADS_DIR, photo));
    }
    conn.prepare(
      `INSERT INTO exhibits (id, status, era, inventory_no, photo, photo_credit, photo_license, photo_source, tour_scene)
       VALUES (?, 'published', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, ex.era ? JSON.stringify(ex.era) : null, ex.inventoryNo ?? null, photo, ex.photo?.credit ?? null, ex.photo?.license ?? null, ex.photo?.source ?? null, ex.tourScene ?? null);
    for (const [lang, t] of Object.entries(ex.texts as Record<string, { name: string; description: string; source?: string; origin?: string }>)) {
      conn.prepare(
        `INSERT INTO exhibit_texts (exhibit_id, lang, name, description, source, origin, verified) VALUES (?, ?, ?, ?, ?, ?, 1)`,
      ).run(id, lang, t.name, t.description, t.source ?? null, t.origin ?? "museum");
    }
  }
}

function toExhibit(row: Row, texts: Row[]): Exhibit {
  const map: Partial<Record<Lang, ExhibitText>> = {};
  for (const t of texts) {
    const lang = t.lang as Lang;
    map[lang] = {
      lang,
      name: String(t.name),
      description: String(t.description),
      source: (t.source as string) ?? null,
      origin: t.origin as TextOrigin,
      verified: Number(t.verified) === 1,
    };
  }
  return {
    id: String(row.id),
    status: row.status as Exhibit["status"],
    era: row.era ? JSON.parse(String(row.era)) : null,
    inventoryNo: (row.inventory_no as string) ?? null,
    photo: (row.photo as string) ?? null,
    photoCredit: (row.photo_credit as string) ?? null,
    photoLicense: (row.photo_license as string) ?? null,
    photoSource: (row.photo_source as string) ?? null,
    model: (row.model as string) ?? null,
    modelIos: (row.model_ios as string) ?? null,
    tourScene: (row.tour_scene as string) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    texts: map,
  };
}

export function getExhibit(id: string): Exhibit | null {
  const row = db().prepare("SELECT * FROM exhibits WHERE id = ?").get(id) as Row | undefined;
  if (!row) return null;
  const texts = db().prepare("SELECT * FROM exhibit_texts WHERE exhibit_id = ?").all(id) as Row[];
  return toExhibit(row, texts);
}

export function listExhibits(opts: { status?: Exhibit["status"] } = {}): Exhibit[] {
  const rows = (opts.status
    ? db().prepare("SELECT * FROM exhibits WHERE status = ? ORDER BY created_at ASC").all(opts.status)
    : db().prepare("SELECT * FROM exhibits ORDER BY created_at ASC").all()) as Row[];
  const texts = db().prepare("SELECT * FROM exhibit_texts").all() as Row[];
  return rows.map((r) => toExhibit(r, texts.filter((t) => t.exhibit_id === r.id)));
}

export function newExhibitId(): string {
  // 8 chars, unambiguous alphabet: short enough for a QR code, 2.8e12 combinations.
  const alphabet = "23456789abcdefghjkmnpqrstuvwxyz";
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function createExhibit(input: {
  id: string;
  status: Exhibit["status"];
  era: Partial<Record<Lang, string>> | null;
  inventoryNo: string | null;
  photo: string;
  model?: string | null;
  modelIos?: string | null;
  texts: { lang: Lang; name: string; description: string; origin: TextOrigin; verified: boolean; source?: string | null }[];
}) {
  const conn = db();
  conn.exec("BEGIN");
  try {
    conn.prepare(
      `INSERT INTO exhibits (id, status, era, inventory_no, photo, model, model_ios) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(input.id, input.status, input.era ? JSON.stringify(input.era) : null, input.inventoryNo, input.photo, input.model ?? null, input.modelIos ?? null);
    for (const t of input.texts) {
      conn.prepare(
        `INSERT INTO exhibit_texts (exhibit_id, lang, name, description, source, origin, verified) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(input.id, t.lang, t.name, t.description, t.source ?? null, t.origin, t.verified ? 1 : 0);
    }
    conn.exec("COMMIT");
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
}

export function deleteExhibit(id: string) {
  db().prepare("DELETE FROM exhibits WHERE id = ?").run(id);
}

export function isLang(x: unknown): x is Lang {
  return typeof x === "string" && (LANGS as readonly string[]).includes(x);
}
