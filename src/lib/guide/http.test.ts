import { afterEach, describe, expect, it, vi } from "vitest";
import { MissingEnvError } from "@/lib/config/env";
import { guideErrorResponse } from "@/lib/guide/http";
import { GUIDE_UNAVAILABLE } from "@/lib/guide/messages";

afterEach(() => vi.restoreAllMocks());

describe("guideErrorResponse", () => {
  it("names the missing variable with 503", async () => {
    const res = guideErrorResponse(new MissingEnvError("OPENAI_API_KEY", "the AI guide"), "kk");
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.missingEnv).toBe("OPENAI_API_KEY");
    expect(body.error.message).toContain("OPENAI_API_KEY");
  });

  it("hides other failures behind a retry message in the visitor's language", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = guideErrorResponse(new Error("socket hang up"), "ru");
    expect(res.status).toBe(502);
    expect((await res.json()).error.message).toBe(GUIDE_UNAVAILABLE.ru);
  });
});
