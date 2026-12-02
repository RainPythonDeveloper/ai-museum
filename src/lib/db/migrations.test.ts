import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { getSchemaVersion, migrate, MIGRATIONS } from "@/lib/db/migrations";
import { openDatabase } from "@/lib/db/client";
import { useTempDir } from "@/test/helpers";
import path from "node:path";

describe("migrate", () => {
  it("brings a fresh database to the latest version", () => {
    const db = new DatabaseSync(":memory:");
    expect(migrate(db)).toBe(MIGRATIONS.length);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
    expect(tables).toEqual([{ name: "exhibit_texts" }, { name: "exhibits" }, { name: "quiz_cache" }]);
  });

  it("adopts a database created before migrations existed (tables present, user_version 0)", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE exhibits (id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'published')");
    db.exec("INSERT INTO exhibits (id) VALUES ('old')");
    expect(migrate(db)).toBe(MIGRATIONS.length);
    expect(db.prepare("SELECT id FROM exhibits").all()).toEqual([{ id: "old" }]);
  });

  it("is idempotent", () => {
    const db = new DatabaseSync(":memory:");
    migrate(db);
    expect(() => migrate(db)).not.toThrow();
    expect(getSchemaVersion(db)).toBe(MIGRATIONS.length);
  });
});

describe("openDatabase", () => {
  const tempDir = useTempDir();

  it("creates missing parent folders and persists data between opens", () => {
    const file = path.join(tempDir(), "nested", "dir", "museum.db");
    const first = openDatabase(file);
    first.exec("INSERT INTO exhibits (id) VALUES ('abc')");
    first.close();
    const second = openDatabase(file);
    expect(second.prepare("SELECT COUNT(*) AS n FROM exhibits").get()).toEqual({ n: 1 });
    second.close();
  });
});
