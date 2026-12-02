import { describe, expect, it } from "vitest";
import { parseNewExhibitFields } from "@/lib/exhibits/input";
import { curatorForm, DESCRIPTION_RU } from "@/test/helpers";

const valid = { lang: "ru", name: "  Мавзолей Ясави ", description: DESCRIPTION_RU, era: "XIV в.", inventoryNo: "КП-7" };

describe("parseNewExhibitFields", () => {
  it("accepts a valid form and trims values", () => {
    expect(parseNewExhibitFields(curatorForm(valid))).toEqual({
      ok: true,
      value: { lang: "ru", name: "Мавзолей Ясави", description: DESCRIPTION_RU, era: "XIV в.", inventoryNo: "КП-7" },
    });
  });

  it("defaults the language to Russian and blank optional fields to null", () => {
    const result = parseNewExhibitFields(curatorForm({ name: "Шанырак", description: DESCRIPTION_RU, era: " " }));
    expect(result).toMatchObject({ ok: true, value: { lang: "ru", era: null, inventoryNo: null } });
  });

  it.each([
    ["lang", { ...valid, lang: "de" }, /kk, ru или en/],
    ["name", { ...valid, name: " " }, /название/],
    ["name", { ...valid, name: "x".repeat(201) }, /200/],
    ["description", { ...valid, description: "Коротко." }, /30 символов/],
    ["description", { ...valid, description: "x".repeat(20_001) }, /20 000/],
    ["era", { ...valid, era: "x".repeat(81) }, /80/],
    ["inventoryNo", { ...valid, inventoryNo: "x".repeat(51) }, /50/],
  ])("rejects a bad %s with a readable message", (field, fields, message) => {
    const result = parseNewExhibitFields(curatorForm(fields));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.field).toBe(field);
    expect(result.error.message).toMatch(message);
  });

  it("ignores a file sent in a text field", () => {
    const form = curatorForm(valid, { name: new File(["x"], "x.txt") });
    expect(parseNewExhibitFields(form)).toMatchObject({ ok: false, error: { field: "name" } });
  });
});
