import { describe, expect, it } from "vitest";
import { MissingEnvError } from "@/lib/config/env";
import { createOpenAIClient, DEFAULT_OPENAI_MODEL, getOpenAIModel } from "@/lib/ai/openai";

describe("OpenAI client config", () => {
  it("fails with a message naming OPENAI_API_KEY when the key is missing", () => {
    expect(() => createOpenAIClient({})).toThrow(MissingEnvError);
    expect(() => createOpenAIClient({ OPENAI_API_KEY: " " })).toThrow(/OPENAI_API_KEY/);
  });

  it("creates a client without network calls when the key is set", () => {
    expect(createOpenAIClient({ OPENAI_API_KEY: "sk-test" })).toBeDefined();
  });

  it("uses OPENAI_MODEL or the default", () => {
    expect(getOpenAIModel({})).toBe(DEFAULT_OPENAI_MODEL);
    expect(getOpenAIModel({ OPENAI_MODEL: "gpt-5" })).toBe("gpt-5");
  });
});
