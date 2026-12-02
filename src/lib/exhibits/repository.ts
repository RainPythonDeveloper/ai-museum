/**
 * Exhibit persistence. Every function takes the database explicitly so tests can pass an in-memory one;
 * routes pass getDb(). Inputs must already be validated.
 */
import type { Database } from "@/lib/db/client";
import { withTransaction } from "@/lib/db/transaction";
import { isLang, type Localized } from "@/lib/i18n/locales";
import { isExhibitId } from "@/lib/exhibits/id";
import type { Exhibit, ExhibitCategory, ExhibitStatus, ExhibitText, NewExhibit, TextOrigin } from "@/lib/exhibits/types";

type Row = Record<string, string | number | null>;

const str = (value: Row[string]) => (value === null || value === undefined ? null : String(value));

function toText(row: Row): ExhibitText | null {
  if (!isLang(row.lang)) return null;
  return {
    lang: row.lang,
    name: String(row.name),
    description: String(row.description),
    source: str(row.source),
    origin: row.origin as TextOrigin,
    verified: Number(row.verified) === 1,
  };
}

function toExhibit(row: Row, textRows: Row[]): Exhibit {
  const texts: Localized<ExhibitText> = {};
  for (const textRow of textRows) {
    const text = toText(textRow);
    if (text) texts[text.lang] = text;
  }
  return {
    id: String(row.id),
    status: row.status as ExhibitStatus,
    category: (str(row.category) ?? "monument") as ExhibitCategory,
    era: row.era ? (JSON.parse(String(row.era)) as Localized) : null,
    inventoryNo: str(row.inventory_no),
    photo: str(row.photo),
    photoCredit: str(row.photo_credit),
    photoLicense: str(row.photo_license),
    photoSource: str(row.photo_source),
    model: str(row.model),
    modelIos: str(row.model_ios),
    tourScene: str(row.tour_scene),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    texts,
  };
}

export function getExhibit(db: Database, id: string): Exhibit | null {
  const row = db.prepare("SELECT * FROM exhibits WHERE id = ?").get(id) as Row | undefined;
  if (!row) return null;
  const texts = db.prepare("SELECT * FROM exhibit_texts WHERE exhibit_id = ?").all(id) as Row[];
  return toExhibit(row, texts);
}

/** Oldest first, so the demo exhibits keep their order. */
export function listExhibits(db: Database, options: { status?: ExhibitStatus } = {}): Exhibit[] {
  const rows = (
    options.status
      ? db.prepare("SELECT * FROM exhibits WHERE status = ? ORDER BY created_at, id").all(options.status)
      : db.prepare("SELECT * FROM exhibits ORDER BY created_at, id").all()
  ) as Row[];
  const textsByExhibit = new Map<string, Row[]>();
  for (const text of db.prepare("SELECT * FROM exhibit_texts").all() as Row[]) {
    const id = String(text.exhibit_id);
    textsByExhibit.set(id, [...(textsByExhibit.get(id) ?? []), text]);
  }
  return rows.map((row) => toExhibit(row, textsByExhibit.get(String(row.id)) ?? []));
}

export function countExhibits(db: Database): number {
  return Number((db.prepare("SELECT COUNT(*) AS n FROM exhibits").get() as { n: number }).n);
}

/** Inserts the exhibit and its texts atomically. */
export function createExhibit(db: Database, input: NewExhibit): void {
  if (!isExhibitId(input.id)) throw new Error(`Invalid exhibit id "${input.id}"`);
  if (input.texts.length === 0) throw new Error("An exhibit needs at least one text");
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO exhibits (id, status, category, era, inventory_no, photo, photo_credit, photo_license, photo_source, model, model_ios, tour_scene)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.id,
      input.status,
      input.category ?? "monument",
      input.era ? JSON.stringify(input.era) : null,
      input.inventoryNo,
      input.photo,
      input.photoCredit ?? null,
      input.photoLicense ?? null,
      input.photoSource ?? null,
      input.model ?? null,
      input.modelIos ?? null,
      input.tourScene ?? null,
    );
    const insertText = db.prepare(
      `INSERT INTO exhibit_texts (exhibit_id, lang, name, description, source, origin, verified) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const text of input.texts) {
      insertText.run(input.id, text.lang, text.name, text.description, text.source ?? null, text.origin, text.verified ? 1 : 0);
    }
  });
}

/** Deletes the exhibit and its texts. Returns false if it did not exist. */
export function deleteExhibit(db: Database, id: string): boolean {
  return db.prepare("DELETE FROM exhibits WHERE id = ?").run(id).changes > 0;
}
