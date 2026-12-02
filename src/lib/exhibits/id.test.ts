import { describe, expect, it } from "vitest";
import { isExhibitId, newExhibitId } from "@/lib/exhibits/id";

describe("newExhibitId", () => {
  it("produces valid, readable ids", () => {
    const id = newExhibitId();
    expect(id).toHaveLength(8);
    expect(isExhibitId(id)).toBe(true);
    expect(id).not.toMatch(/[01ilo]/);
  });

  it("does not collide across 20,000 ids (10× the museum's collection)", () => {
    const ids = new Set(Array.from({ length: 20_000 }, () => newExhibitId()));
    expect(ids.size).toBe(20_000);
  });
});

describe("isExhibitId", () => {
  it.each(["golden-man", "abc", "a1b2c3d4"])("accepts %s", (id) => expect(isExhibitId(id)).toBe(true));
  it.each(["ab", "-abc", "Golden", "a/b", "../x", "алтын", "a".repeat(65), 42])("rejects %s", (id) =>
    expect(isExhibitId(id)).toBe(false),
  );
});
