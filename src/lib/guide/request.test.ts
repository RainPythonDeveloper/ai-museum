import { describe, expect, it } from "vitest";
import { MAX_HISTORY_TURNS } from "@/lib/guide/prompt";
import { MAX_QUESTION_CHARS, parseGuideBody } from "@/lib/guide/request";

describe("parseGuideBody", () => {
  it("accepts a story request and defaults the age", () => {
    const parsed = parseGuideBody({ exhibit: "golden-man", lang: "kk", mode: "story" });
    expect(parsed).toEqual({ ok: true, value: { exhibit: "golden-man", lang: "kk", mode: "story", age: "adult" } });
  });

  it("requires a question in ask mode", () => {
    expect(parseGuideBody({ exhibit: "x", lang: "ru", mode: "ask", question: "  " })).toMatchObject({
      ok: false,
      error: { field: "question", message: expect.stringContaining("question is required") },
    });
    expect(parseGuideBody({ exhibit: "x", lang: "ru", mode: "ask" })).toMatchObject({ ok: false, error: { field: "question" } });
  });

  it("rejects an unknown language, a too long question and a missing body", () => {
    expect(parseGuideBody({ exhibit: "x", lang: "de", mode: "story" })).toMatchObject({
      ok: false,
      error: { field: "lang", message: "lang must be kk, ru or en" },
    });
    expect(parseGuideBody({ exhibit: "x", lang: "ru", mode: "ask", question: "а".repeat(MAX_QUESTION_CHARS + 1) })).toMatchObject({
      ok: false,
      error: { field: "question" },
    });
    expect(parseGuideBody(null)).toMatchObject({ ok: false, error: { field: null, message: expect.stringContaining("Expected JSON") } });
  });

  it("rejects a missing exhibit, an unknown mode and an unknown age", () => {
    expect(parseGuideBody({ lang: "ru", mode: "story" })).toMatchObject({ ok: false, error: { field: "exhibit" } });
    expect(parseGuideBody({ exhibit: "  ", lang: "ru", mode: "story" })).toMatchObject({ ok: false, error: { field: "exhibit" } });
    expect(parseGuideBody({ exhibit: "x", lang: "ru", mode: "chat" })).toMatchObject({ ok: false, error: { field: "mode" } });
    expect(parseGuideBody({ exhibit: "x", lang: "ru", mode: "story", age: "teen" })).toMatchObject({ ok: false, error: { field: "age" } });
  });

  it("accepts a Kazakh question at the length limit and trims it", () => {
    const question = "Кесенені кім салған?".padEnd(MAX_QUESTION_CHARS, "?");
    const parsed = parseGuideBody({ exhibit: "x", lang: "kk", mode: "ask", age: "child", question: `  ${question}  ` });
    expect(parsed.ok && parsed.value.question).toBe(question);
  });

  it("keeps only the last history turns", () => {
    const history = Array.from({ length: 20 }, (_, i) => ({ role: "visitor", text: `q${i}` }));
    const parsed = parseGuideBody({ exhibit: "x", lang: "en", mode: "ask", question: "Why?", history });
    expect(parsed.ok && parsed.value.history).toHaveLength(MAX_HISTORY_TURNS);
    expect(parsed.ok && parsed.value.history?.at(-1)?.text).toBe("q19");
  });
});
