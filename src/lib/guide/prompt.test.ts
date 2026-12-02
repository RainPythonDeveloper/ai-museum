import { describe, expect, it } from "vitest";
import { GUIDE_SCHEMA, MAX_HISTORY_TURNS, buildGuideSystemPrompt, buildGuideUserPrompt } from "@/lib/guide/prompt";

const base = { name: "Алтын адам", source: "Алтын адам 1969 жылы Есік қорғанынан табылған.", sourceLang: "kk" as const };

describe("buildGuideSystemPrompt", () => {
  it("demands the visitor's language, verbatim quotes in the source language and honest refusals", () => {
    const system = buildGuideSystemPrompt({ lang: "kk", age: "child", sourceLang: "ru" });
    expect(system).toContain("Kazakh");
    expect(system).toContain("in Russian, as written there");
    expect(system).toContain("child");
    expect(system).toMatch(/notInSource to true/);
    expect(system).toMatch(/Do not use your own knowledge/);
  });

  it("adapts the tone to the age", () => {
    expect(buildGuideSystemPrompt({ lang: "ru", age: "child", sourceLang: "ru" })).toContain("child of about 8");
    expect(buildGuideSystemPrompt({ lang: "ru", age: "adult", sourceLang: "ru" })).toContain("adult");
  });
});

describe("buildGuideUserPrompt", () => {
  it("story mode asks for 4 to 6 claims from the source", () => {
    const prompt = buildGuideUserPrompt({ ...base, mode: "story", age: "adult", lang: "ru" });
    expect(prompt).toContain(base.source);
    expect(prompt).toContain("4 to 6 claims");
    expect(prompt).not.toContain("VISITOR'S QUESTION");
  });

  it("ask mode includes the question and only the last turns of history", () => {
    const history = Array.from({ length: 10 }, (_, i) => ({ role: "visitor" as const, text: `q${i}` }));
    const prompt = buildGuideUserPrompt({ ...base, mode: "ask", age: "adult", lang: "kk", question: "Кім тапқан?", history });
    expect(prompt).toContain("VISITOR'S QUESTION: Кім тапқан?");
    expect(prompt).toContain(`q${10 - MAX_HISTORY_TURNS}`);
    expect(prompt).not.toContain(`q${9 - MAX_HISTORY_TURNS}\n`);
    expect(prompt).toContain("never a source of facts");
  });
});

describe("GUIDE_SCHEMA", () => {
  it("is strict: every object closes its properties and requires them all", () => {
    expect(GUIDE_SCHEMA).toMatchObject({ additionalProperties: false, required: ["notInSource", "claims"] });
    // The refusal decision is generated before any claim.
    expect(Object.keys(GUIDE_SCHEMA.properties as object)).toEqual(["notInSource", "claims"]);
  });
});
