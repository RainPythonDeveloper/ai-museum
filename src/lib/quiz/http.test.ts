import { describe, expect, it, vi } from "vitest";
import { MissingEnvError } from "@/lib/config/env";
import { InputError } from "@/lib/errors";
import { quizErrorResponse } from "@/lib/quiz/http";
import { BadModelOutputError } from "@/lib/scan/json-chat";

describe("quizErrorResponse", () => {
  it("names the missing variable", async () => {
    const res = quizErrorResponse(new MissingEnvError("OPENAI_API_KEY"));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatchObject({
      missingEnv: "OPENAI_API_KEY",
      message: expect.stringContaining("OPENAI_API_KEY"),
    });
  });

  it("maps bad input to 400 and bad model output to 502", () => {
    expect(
      quizErrorResponse(new InputError("exhibit", "Unknown exhibit")).status,
    ).toBe(400);
    expect(quizErrorResponse(new BadModelOutputError("x")).status).toBe(502);
  });

  it("does not leak unknown errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = quizErrorResponse(new Error("secret detail"));
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain("secret detail");
  });
});
