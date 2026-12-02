import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { countExhibits, getExhibit } from "@/lib/exhibits/repository";
import { readDemoEntries, seedDemoIfEmpty } from "@/lib/exhibits/seed";
import { createTestDb, FAKE_FILES, useTempDir } from "@/test/helpers";

const demo = (id: string, extra: object = {}) => ({
  id,
  era: { ru: "XII в." },
  tourScene: "Подземный комплекс",
  photo: { file: "photo.jpg", credit: "t_y_l", license: "CC BY-SA 2.0", source: "https://commons.wikimedia.org/x" },
  texts: {
    ru: { name: "Хильвет", description: "Подземное помещение XII века.", source: "https://ru.wikipedia.org/x", origin: "wikipedia" },
    kk: { name: "Хилует", description: "XII ғасырдың жерасты мешіті." },
  },
  ...extra,
});

function writeDemo(dataDir: string, folder: string, json: unknown, photo: Uint8Array | null = FAKE_FILES.jpeg) {
  const dir = path.join(dataDir, folder);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "exhibit.json"), typeof json === "string" ? json : JSON.stringify(json));
  if (photo) writeFileSync(path.join(dir, "photo.jpg"), photo);
}

describe("readDemoEntries", () => {
  const tempDir = useTempDir();

  it("returns nothing for a missing folder", () => {
    expect(readDemoEntries(path.join(tempDir(), "nope"))).toEqual({ entries: [], problems: [] });
  });

  it("reads exhibits, defaulting text origin to museum", () => {
    const dataDir = tempDir();
    writeDemo(dataDir, "khilvet", demo("khilvet"));
    writeFileSync(path.join(dataDir, "README.md"), "ignored");
    const { entries, problems } = readDemoEntries(dataDir);
    expect(problems).toEqual([]);
    expect(entries).toHaveLength(1);
    expect(entries[0].exhibit).toMatchObject({ id: "khilvet", photoLicense: "CC BY-SA 2.0", tourScene: "Подземный комплекс" });
    expect(entries[0].exhibit.texts.map((t) => [t.lang, t.origin])).toEqual([
      ["ru", "wikipedia"],
      ["kk", "museum"],
    ]);
  });

  it("reports each broken folder with the exact problem instead of throwing", () => {
    const dataDir = tempDir();
    writeDemo(dataDir, "bad-json", "{ nope");
    writeDemo(dataDir, "no-texts", demo("no-texts", { texts: {} }));
    writeDemo(dataDir, "bad-id", demo("Bad Id"));
    writeDemo(dataDir, "bad-lang", demo("bad-lang", { texts: { de: { name: "x", description: "y" } } }));
    writeDemo(dataDir, "no-photo", demo("no-photo"), null);
    writeDemo(dataDir, "gif-photo", demo("gif-photo"), FAKE_FILES.gif);
    writeDemo(dataDir, "escape", demo("escape", { photo: { file: "../escape/photo.jpg" } }), null);
    mkdirSync(path.join(dataDir, "empty"));

    const { entries, problems } = readDemoEntries(dataDir);
    expect(entries).toEqual([]);
    const byFolder = Object.fromEntries(problems.map((p) => [p.folder, p.errors.join(" | ")]));
    expect(byFolder["bad-json"]).toMatch(/not valid JSON/);
    expect(byFolder["no-texts"]).toMatch(/at least one language/);
    expect(byFolder["bad-id"]).toMatch(/^id:/);
    expect(byFolder["bad-lang"]).toMatch(/texts/);
    expect(byFolder["no-photo"]).toMatch(/not found/);
    expect(byFolder["gif-photo"]).toMatch(/JPG, PNG или WebP/);
    expect(byFolder.escape).toMatch(/not found/);
    expect(byFolder.empty).toMatch(/missing exhibit.json/);
  });
});

describe("seedDemoIfEmpty", () => {
  const tempDir = useTempDir();

  it("loads valid demo exhibits as published with their photos, skipping broken ones", () => {
    const dataDir = tempDir();
    const uploadsDir = tempDir();
    writeDemo(dataDir, "khilvet", demo("khilvet"));
    writeDemo(dataDir, "broken", "{");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const db = createTestDb();

    expect(seedDemoIfEmpty(db, dataDir, uploadsDir)).toBe(1);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/skipped data\/exhibits\/broken/));
    const exhibit = getExhibit(db, "khilvet")!;
    expect(exhibit).toMatchObject({ status: "published", photo: "khilvet/photo.jpg", photoCredit: "t_y_l" });
    expect(new Uint8Array(readFileSync(path.join(uploadsDir, exhibit.photo!)))).toEqual(FAKE_FILES.jpeg);
  });

  it("copies a GLB model next to the photo and stores its path", () => {
    const dataDir = tempDir();
    const uploadsDir = tempDir();
    writeDemo(dataDir, "khilvet", demo("khilvet", { model: "model.glb" }));
    writeFileSync(path.join(dataDir, "khilvet", "model.glb"), FAKE_FILES.glb);
    const db = createTestDb();
    seedDemoIfEmpty(db, dataDir, uploadsDir);
    const exhibit = getExhibit(db, "khilvet")!;
    expect(exhibit).toMatchObject({ model: "khilvet/model.glb", modelIos: null });
    expect(new Uint8Array(readFileSync(path.join(uploadsDir, exhibit.model!)))).toEqual(FAKE_FILES.glb);
  });

  it("reports a missing or wrong-type model file", () => {
    const dataDir = tempDir();
    writeDemo(dataDir, "missing", demo("missing", { model: "model.glb" }));
    writeDemo(dataDir, "wrong", demo("wrong", { model: "photo.jpg" }));
    writeDemo(dataDir, "notusdz", demo("notusdz", { modelIos: "model.glb" }));
    writeFileSync(path.join(dataDir, "notusdz", "model.glb"), FAKE_FILES.glb);
    const { entries, problems } = readDemoEntries(dataDir);
    expect(entries).toEqual([]);
    expect(problems).toEqual([
      { folder: "missing", errors: ['model file "model.glb" not found'] },
      { folder: "notusdz", errors: ['modelIos "model.glb": expected a USDZ file'] },
      { folder: "wrong", errors: [expect.stringMatching(/^model "photo.jpg": 3D-модель должна быть GLB или USDZ/)] },
    ]);
  });

  it("does nothing when the database already has exhibits", () => {
    const dataDir = tempDir();
    writeDemo(dataDir, "khilvet", demo("khilvet"));
    const db = createTestDb();
    seedDemoIfEmpty(db, dataDir, tempDir());
    expect(seedDemoIfEmpty(db, dataDir, tempDir())).toBe(0);
    expect(countExhibits(db)).toBe(1);
  });

  it("loads the real demo data shipped in the repo", () => {
    const db = createTestDb();
    const { entries, problems } = readDemoEntries(path.join(process.cwd(), "data", "exhibits"));
    expect(problems).toEqual([]);
    expect(entries.length).toBeGreaterThanOrEqual(3);
    expect(seedDemoIfEmpty(db, path.join(process.cwd(), "data", "exhibits"), tempDir())).toBe(entries.length);
  });
});
