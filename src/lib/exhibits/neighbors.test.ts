import { describe, expect, it } from "vitest";
import { nextExhibit } from "@/lib/exhibits/neighbors";

const list = [{ id: "yasawi-mausoleum" }, { id: "rabia-sultan-begim" }, { id: "khilvet" }];

describe("nextExhibit", () => {
  it("returns the following exhibit in collection order", () => {
    expect(nextExhibit(list, "yasawi-mausoleum")?.id).toBe("rabia-sultan-begim");
    expect(nextExhibit(list, "rabia-sultan-begim")?.id).toBe("khilvet");
  });

  it("wraps around from the last exhibit to the first", () => {
    expect(nextExhibit(list, "khilvet")?.id).toBe("yasawi-mausoleum");
  });

  it("returns null when the collection has a single exhibit (never links to itself)", () => {
    expect(nextExhibit([{ id: "khilvet" }], "khilvet")).toBeNull();
  });

  it("returns null for an unknown id or an empty list", () => {
    expect(nextExhibit(list, "nope")).toBeNull();
    expect(nextExhibit([], "khilvet")).toBeNull();
  });

  it("keeps the caller's object (photo, texts) intact", () => {
    const rich = [{ id: "a", photo: "a.jpg" }, { id: "b", photo: "b.jpg" }];
    expect(nextExhibit(rich, "a")).toBe(rich[1]);
  });
});
