import { describe, expect, it } from "vitest";
import { getPublicBaseUrl, InvalidEnvError, MissingEnvError, optionalEnv, requireEnv } from "@/lib/config/env";

describe("optionalEnv / requireEnv", () => {
  it("trims values and treats blank as unset", () => {
    expect(optionalEnv("A", { A: "  x  " })).toBe("x");
    expect(optionalEnv("A", { A: "   " })).toBeUndefined();
  });

  it("names the variable and its purpose when missing", () => {
    expect(() => requireEnv("OPENAI_API_KEY", "the AI guide", {})).toThrow(MissingEnvError);
    expect(() => requireEnv("OPENAI_API_KEY", "the AI guide", {})).toThrow(/OPENAI_API_KEY.*the AI guide.*\.env\.example/);
  });
});

describe("getPublicBaseUrl", () => {
  it("defaults to localhost", () => {
    expect(getPublicBaseUrl({})).toBe("http://localhost:3000");
  });

  it("strips trailing slashes and keeps a path prefix", () => {
    expect(getPublicBaseUrl({ PUBLIC_BASE_URL: "http://192.168.1.50:3000/" })).toBe("http://192.168.1.50:3000");
    expect(getPublicBaseUrl({ PUBLIC_BASE_URL: "https://museum.kz/app//" })).toBe("https://museum.kz/app");
  });

  it("rejects invalid URLs and non-http protocols with the variable name", () => {
    expect(() => getPublicBaseUrl({ PUBLIC_BASE_URL: "192.168.1.50:3000" })).toThrow(InvalidEnvError);
    expect(() => getPublicBaseUrl({ PUBLIC_BASE_URL: "ftp://x.kz" })).toThrow(/PUBLIC_BASE_URL/);
    expect(() => getPublicBaseUrl({ PUBLIC_BASE_URL: "not a url" })).toThrow(/PUBLIC_BASE_URL/);
  });
});
