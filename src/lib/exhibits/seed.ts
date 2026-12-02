/**
 * Demo exhibits from data/exhibits/<id>/exhibit.json (format: data/exhibits/README.md).
 * Loaded automatically into an empty database, so the jury sees content on first start.
 * Reading is separate from writing so the loader is testable without a database.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { EXHIBIT_ID_PATTERN } from "@/lib/exhibits/id";
import { countExhibits, createExhibit } from "@/lib/exhibits/repository";
import { EXHIBIT_CATEGORIES, TEXT_ORIGINS, type NewExhibit } from "@/lib/exhibits/types";
import { LANGS } from "@/lib/i18n/locales";
import { writeUpload } from "@/lib/storage/files";
import { validateModel, validatePhoto } from "@/lib/storage/image-type";

export const SEED_FILE = "exhibit.json";

const nonEmpty = z.string().trim().min(1);
const perLang = <T extends z.ZodType>(schema: T) => z.partialRecord(z.enum(LANGS), schema);

const DemoExhibitSchema = z.object({
  id: z.string().regex(EXHIBIT_ID_PATTERN, "id: lowercase latin letters, digits and '-', 3–64 chars"),
  category: z.enum(EXHIBIT_CATEGORIES).nullish(),
  era: perLang(nonEmpty).nullish(),
  inventoryNo: nonEmpty.nullish(),
  tourScene: nonEmpty.nullish(),
  /** 3D model files in the same folder: GLB for the web viewer, USDZ for iOS AR Quick Look. */
  model: nonEmpty.nullish(),
  modelIos: nonEmpty.nullish(),
  photo: z.object({
    file: nonEmpty,
    credit: nonEmpty.nullish(),
    license: nonEmpty.nullish(),
    source: z.url().nullish(),
  }),
  texts: perLang(
    z.object({
      name: nonEmpty,
      description: nonEmpty,
      source: z.url().nullish(),
      origin: z.enum(TEXT_ORIGINS).default("museum"),
    }),
  ).refine((texts) => Object.keys(texts).length > 0, "at least one language is required"),
});

export interface DemoFile {
  bytes: Uint8Array;
  fileName: string;
}

export interface DemoEntry {
  exhibit: Omit<NewExhibit, "photo" | "status" | "model" | "modelIos">;
  photo: DemoFile;
  model?: DemoFile;
  modelIos?: DemoFile;
}

export interface SeedProblem {
  folder: string;
  errors: string[];
}

function readEntry(folderPath: string, folder: string): DemoEntry | SeedProblem {
  const problem = (...errors: string[]): SeedProblem => ({ folder, errors });
  const file = path.join(folderPath, SEED_FILE);
  if (!existsSync(file)) return problem(`missing ${SEED_FILE}`);

  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    return problem(`${SEED_FILE} is not valid JSON: ${(error as Error).message}`);
  }
  const parsed = DemoExhibitSchema.safeParse(json);
  if (!parsed.success) {
    return problem(...parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`));
  }
  const data = parsed.data;

  // basename: a photo name like "../x.jpg" must not reach outside the exhibit folder.
  const fileName = path.basename(data.photo.file);
  const photoPath = path.join(folderPath, fileName);
  if (!existsSync(photoPath)) return problem(`photo file "${data.photo.file}" not found`);
  const bytes = new Uint8Array(readFileSync(photoPath));
  const checked = validatePhoto(bytes);
  if (!checked.ok) return problem(`photo "${data.photo.file}": ${checked.error}`);

  const models: { model?: DemoFile; modelIos?: DemoFile } = {};
  for (const [key, name, expected] of [
    ["model", data.model, "glb"],
    ["modelIos", data.modelIos, "usdz"],
  ] as const) {
    if (!name) continue;
    const modelName = path.basename(name);
    const modelPath = path.join(folderPath, modelName);
    if (!existsSync(modelPath)) return problem(`${key} file "${name}" not found`);
    const modelBytes = new Uint8Array(readFileSync(modelPath));
    const checkedModel = validateModel(modelBytes, modelName);
    if (!checkedModel.ok) return problem(`${key} "${name}": ${checkedModel.error}`);
    if (checkedModel.value !== expected) return problem(`${key} "${name}": expected a ${expected.toUpperCase()} file`);
    models[key] = { bytes: modelBytes, fileName: modelName };
  }

  return {
    ...models,
    exhibit: {
      id: data.id,
      category: data.category ?? "monument",
      era: data.era ?? null,
      inventoryNo: data.inventoryNo ?? null,
      tourScene: data.tourScene ?? null,
      photoCredit: data.photo.credit ?? null,
      photoLicense: data.photo.license ?? null,
      photoSource: data.photo.source ?? null,
      texts: Object.entries(data.texts).map(([lang, text]) => ({
        lang: lang as (typeof LANGS)[number],
        name: text!.name,
        description: text!.description,
        source: text!.source ?? null,
        origin: text!.origin,
        verified: true,
      })),
    },
    photo: { bytes, fileName },
  };
}

/** Reads every exhibit folder. Invalid folders are reported, not thrown, so one bad file does not block the rest. */
export function readDemoEntries(dataDir: string): { entries: DemoEntry[]; problems: SeedProblem[] } {
  const entries: DemoEntry[] = [];
  const problems: SeedProblem[] = [];
  if (!existsSync(dataDir)) return { entries, problems };

  const folders = readdirSync(dataDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort();
  for (const folder of folders) {
    const result = readEntry(path.join(dataDir, folder), folder);
    if ("errors" in result) problems.push(result);
    else entries.push(result);
  }
  return { entries, problems };
}

/** Inserts demo exhibits as published, copying each photo to uploads/<id>/. */
export function insertDemoEntries(db: Database, entries: DemoEntry[], uploadsDir: string): void {
  for (const { exhibit, photo, model, modelIos } of entries) {
    const save = (file: DemoFile | undefined) => (file ? writeUpload(file.bytes, `${exhibit.id}/${file.fileName}`, uploadsDir) : null);
    const photoPath = save(photo);
    createExhibit(db, { ...exhibit, status: "published", photo: photoPath, model: save(model), modelIos: save(modelIos) });
  }
}

/** Seeds only an empty database. Problems are logged and skipped; returns how many exhibits were added. */
export function seedDemoIfEmpty(db: Database, dataDir: string, uploadsDir: string): number {
  if (countExhibits(db) > 0) return 0;
  const { entries, problems } = readDemoEntries(dataDir);
  for (const { folder, errors } of problems) console.warn(`[seed] skipped data/exhibits/${folder}: ${errors.join("; ")}`);
  insertDemoEntries(db, entries, uploadsDir);
  return entries.length;
}
