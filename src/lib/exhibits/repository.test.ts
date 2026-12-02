import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { countExhibits, createExhibit, deleteExhibit, getExhibit, listExhibits } from "@/lib/exhibits/repository";
import { createTestDb, DESCRIPTION_RU, newExhibit } from "@/test/helpers";

let db: Database;
beforeEach(() => {
  db = createTestDb();
});

describe("createExhibit / getExhibit", () => {
  it("stores the exhibit with its texts and reads it back", () => {
    createExhibit(db, newExhibit({ inventoryNo: "КП-1", photoCredit: "t_y_l", tourScene: "Мавзолей" }));
    const exhibit = getExhibit(db, "yasawi")!;
    expect(exhibit).toMatchObject({
      id: "yasawi",
      status: "published",
      era: { ru: "XIV в.", kk: "XIV ғ." },
      inventoryNo: "КП-1",
      photo: "yasawi/photo.jpg",
      photoCredit: "t_y_l",
      photoLicense: null,
      model: null,
      tourScene: "Мавзолей",
    });
    expect(exhibit.texts.ru).toEqual({
      lang: "ru",
      name: "Мавзолей Ходжи Ахмеда Ясави",
      description: DESCRIPTION_RU,
      source: null,
      origin: "museum",
      verified: true,
    });
    expect(exhibit.texts.kk).toMatchObject({ origin: "machine_translation", verified: false });
    expect(exhibit.texts.en).toBeUndefined();
    expect(exhibit.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("returns null for an unknown id", () => {
    expect(getExhibit(db, "missing")).toBeNull();
  });

  it("rejects invalid ids, empty texts and duplicate ids", () => {
    expect(() => createExhibit(db, newExhibit({ id: "../x" }))).toThrow(/Invalid exhibit id/);
    expect(() => createExhibit(db, newExhibit({ texts: [] }))).toThrow(/at least one text/);
    createExhibit(db, newExhibit());
    expect(() => createExhibit(db, newExhibit())).toThrow(/UNIQUE/);
  });

  it("is atomic: a bad text leaves no half-saved exhibit", () => {
    const badText = { lang: "de", name: "x", description: "y", origin: "museum", verified: true } as never;
    expect(() => createExhibit(db, newExhibit({ texts: [newExhibit().texts[0], badText] }))).toThrow();
    expect(getExhibit(db, "yasawi")).toBeNull();
  });
});

describe("listExhibits", () => {
  it("lists oldest first with each exhibit's own texts, and filters by status", () => {
    createExhibit(db, newExhibit({ id: "first" }));
    createExhibit(db, newExhibit({ id: "second", status: "draft", texts: [newExhibit().texts[1]] }));
    const all = listExhibits(db);
    expect(all.map((e) => e.id)).toEqual(["first", "second"]);
    expect(Object.keys(all[0].texts).sort()).toEqual(["kk", "ru"]);
    expect(Object.keys(all[1].texts)).toEqual(["kk"]);
    expect(listExhibits(db, { status: "published" }).map((e) => e.id)).toEqual(["first"]);
    expect(countExhibits(db)).toBe(2);
  });
});

describe("deleteExhibit", () => {
  it("removes the exhibit and its texts, and reports whether it existed", () => {
    createExhibit(db, newExhibit());
    expect(deleteExhibit(db, "yasawi")).toBe(true);
    expect(db.prepare("SELECT COUNT(*) AS n FROM exhibit_texts").get()).toEqual({ n: 0 });
    expect(deleteExhibit(db, "yasawi")).toBe(false);
  });
});
