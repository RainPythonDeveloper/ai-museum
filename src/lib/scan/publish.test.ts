import { describe, expect, it, vi } from "vitest";
import { MissingEnvError } from "@/lib/config/env";
import { InputError } from "@/lib/errors";
import { createExhibit, getExhibit } from "@/lib/exhibits/repository";
import { composeDescription } from "@/lib/scan/compose";
import { scanErrorResponse } from "@/lib/scan/http";
import { BadModelOutputError } from "@/lib/scan/json-chat";
import { createScanChats, withFallback } from "@/lib/scan/providers";
import { buildScannedExhibit, parsePublishFields } from "@/lib/scan/publish";
import { createTestDb, curatorForm } from "@/test/helpers";

const DESCRIPTION = "Двухструнный смычковый инструмент казахских баксы, корпус выдолблен из цельного куска дерева.";
const base = { lang: "ru", name: "Қобыз", description: DESCRIPTION, era: "XIX век", inventoryNo: "КП-1187" };
const kk = { lang: "kk", name: "Қобыз", description: "Қазақ бақсыларының екі ішекті ысқышты аспабы.", era: "XIX ғасыр", verified: false };
const en = { lang: "en", name: "Kobyz", description: "A two-string bowed instrument of Kazakh baksy.", era: null, verified: true };

describe("composeDescription", () => {
  const card = { description: DESCRIPTION, material: "дерево, кожа", dimensions: "68 × 20 см", acceptedObjectType: null, acceptedTags: [] };

  it("appends material and dimensions as labelled lines in the text's language", () => {
    expect(composeDescription(card, "ru")).toBe(`${DESCRIPTION}\n\nМатериал: дерево, кожа.\nРазмеры: 68 × 20 см.`);
    expect(composeDescription(card, "kk")).toContain("Өлшемдері: 68 × 20 см.");
  });

  it("adds only the AI suggestions the curator accepted", () => {
    const text = composeDescription({ ...card, material: "", acceptedObjectType: "музыкальный инструмент", acceptedTags: ["смычок", "дерево"] }, "ru");
    expect(text).toContain("Тип предмета: музыкальный инструмент.");
    expect(text).toContain("Ключевые слова: смычок, дерево.");
    expect(text).not.toContain("Материал");
  });

  it("returns just the description when nothing else is filled", () => {
    expect(composeDescription({ ...card, material: " ", dimensions: "" }, "en")).toBe(DESCRIPTION);
  });
});

describe("parsePublishFields", () => {
  const form = (translations: unknown, fields = base) =>
    curatorForm({ ...fields, translations: typeof translations === "string" ? translations : JSON.stringify(translations) });

  it("accepts the source text plus two translations", () => {
    const result = parsePublishFields(form([kk, en]));
    expect(result.ok && result.value.translations.map((t) => t.lang)).toEqual(["kk", "en"]);
  });

  it("publishes without translations (no OpenAI key)", () => {
    const result = parsePublishFields(curatorForm(base));
    expect(result.ok && result.value.translations).toEqual([]);
  });

  it("reuses the curator-form rules for the source text", () => {
    const result = parsePublishFields(form([], { ...base, description: "коротко" }));
    expect(!result.ok && result.error.field).toBe("description");
  });

  it("rejects broken JSON, an empty translation, and a duplicated language", () => {
    for (const [bad, message] of [
      ["{not json", /формате/],
      [[{ ...kk, name: "" }], /пустой/],
      [[{ ...kk, lang: "ru" }], /дважды/],
      [[kk, { ...en, lang: "kk" }], /дважды/],
    ] as const) {
      const result = parsePublishFields(form(bad));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.field).toBe("translations");
        expect(result.error.message).toMatch(message);
      }
    }
  });
});

describe("buildScannedExhibit", () => {
  it("stores the curator text as verified and translations as labelled machine translations", () => {
    const parsed = parsePublishFields(curatorForm({ ...base, translations: JSON.stringify([kk, en]) }));
    if (!parsed.ok) throw parsed.error;
    const db = createTestDb();
    createExhibit(db, buildScannedExhibit("kobyz123", "kobyz123/photo.jpg", parsed.value));
    const saved = getExhibit(db, "kobyz123")!;
    expect(saved.status).toBe("published");
    expect(saved.inventoryNo).toBe("КП-1187");
    expect(saved.era).toEqual({ ru: "XIX век", kk: "XIX ғасыр" });
    expect(saved.texts.ru).toMatchObject({ origin: "curator", verified: true });
    expect(saved.texts.kk).toMatchObject({ origin: "machine_translation", verified: false });
    expect(saved.texts.en).toMatchObject({ origin: "machine_translation", verified: true, name: "Kobyz" });
  });
});

describe("providers", () => {
  it("names OPENAI_API_KEY when no key is configured", () => {
    expect(() => createScanChats({})).toThrow(MissingEnvError);
    expect(() => createScanChats({})).toThrow(/OPENAI_API_KEY/);
  });

  it("uses NVIDIA only where the fallback is allowed", () => {
    expect(() => createScanChats({ NVIDIA_API_KEY: "x" })).toThrow(/OPENAI_API_KEY/);
    expect(createScanChats({ NVIDIA_API_KEY: "x" }, { allowNvidia: true }).chain.map((c) => c.provider)).toEqual(["nvidia"]);
    expect(createScanChats({ OPENAI_API_KEY: "y", NVIDIA_API_KEY: "x" }, { allowNvidia: true }).chain.map((c) => c.provider)).toEqual(["openai", "nvidia"]);
  });

  it("falls back to the next provider and rethrows when all fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = async () => {
      throw new Error("down");
    };
    const working = async () => '{"ok":true}';
    const chats = { chain: [{ provider: "openai" as const, chat: failing }, { provider: "nvidia" as const, chat: working }] };
    const result = await withFallback(chats, (chat) => chat({ system: "", text: "", schemaName: "x", schema: {} }));
    expect(result).toEqual({ value: '{"ok":true}', provider: "nvidia" });
    await expect(withFallback({ chain: [chats.chain[0]] }, (chat) => chat({ system: "", text: "", schemaName: "x", schema: {} }))).rejects.toThrow("down");
  });
});

describe("scanErrorResponse", () => {
  it("explains a missing key, names the variable and the manual path", async () => {
    const res = scanErrorResponse(new MissingEnvError("OPENAI_API_KEY"), "Чтение карточки");
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.missingEnv).toBe("OPENAI_API_KEY");
    expect(body.error.message).toContain("OPENAI_API_KEY");
    expect(body.error.message).toContain("/admin/new");
  });

  it("maps input errors to 400 and bad model output to 502", async () => {
    expect(scanErrorResponse(new InputError("image", "Добавьте фото"), "x").status).toBe(400);
    const res = scanErrorResponse(new BadModelOutputError("Модель вернула не JSON"), "Перевод");
    expect(res.status).toBe(502);
    expect((await res.json()).error.message).toContain("Перевод: Модель вернула не JSON");
  });
});
