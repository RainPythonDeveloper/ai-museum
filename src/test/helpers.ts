/** Shared test helpers. Import only from *.test.ts files. */
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { openDatabase, type Database } from "@/lib/db/client";
import type { NewExhibit } from "@/lib/exhibits/types";

/** Returns a factory of temp directories that are removed after each test. */
export function useTempDir(): () => string {
  const dirs: string[] = [];
  afterEach(() => {
    while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
  });
  return () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ai-museum-test-"));
    dirs.push(dir);
    return dir;
  };
}

export function createTestDb(): Database {
  return openDatabase(":memory:");
}

/** Smallest byte sequences that pass magic-byte detection. */
export const FAKE_FILES = {
  jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]),
  png: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]),
  webp: new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
  glb: new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]),
  zip: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
  gif: new TextEncoder().encode("GIF89a"),
};

export const DESCRIPTION_RU =
  "Мавзолей Ходжи Ахмеда Ясави построен в конце XIV века по приказу Тимура в городе Туркестане.";

export function newExhibit(overrides: Partial<NewExhibit> = {}): NewExhibit {
  return {
    id: "yasawi",
    status: "published",
    era: { ru: "XIV в.", kk: "XIV ғ." },
    inventoryNo: null,
    photo: "yasawi/photo.jpg",
    texts: [
      { lang: "ru", name: "Мавзолей Ходжи Ахмеда Ясави", description: DESCRIPTION_RU, origin: "museum", verified: true },
      { lang: "kk", name: "Қожа Ахмет Ясауи кесенесі", description: "Кесене XIV ғасырдың соңында салынған.", origin: "machine_translation", verified: false },
    ],
    ...overrides,
  };
}

/** Builds the multipart form the curator page sends to POST /api/exhibits. */
export function curatorForm(fields: Record<string, string>, files: Record<string, File> = {}): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  for (const [key, file] of Object.entries(files)) form.set(key, file);
  return form;
}
