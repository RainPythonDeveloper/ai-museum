import { describe, expect, it } from "vitest";
import { MAX_SEGMENT_ID_LENGTH, narrationUrl, parseNarrationQuery } from "@/lib/narration/url";

const parse = (query: string) => parseNarrationQuery(new URLSearchParams(query));

describe("narrationUrl", () => {
  it("builds the route URL and round-trips through the parser", () => {
    const id = "scene:yasawi-mausoleum:1872:portal";
    const url = narrationUrl(id, "kk");
    expect(url).toBe("/api/kiosk/narration?id=scene%3Ayasawi-mausoleum%3A1872%3Aportal&lang=kk");
    expect(parseNarrationQuery(new URL(url, "http://x").searchParams)).toEqual({ id, lang: "kk", check: false });
  });
});

describe("parseNarrationQuery", () => {
  it("accepts a segment id, a language and the check flag", () => {
    expect(parse("id=intro:yasawi:j&lang=ru")).toEqual({ id: "intro:yasawi:j", lang: "ru", check: false });
    expect(parse("id=intro:yasawi:j&lang=en&check=1")).toEqual({ id: "intro:yasawi:j", lang: "en", check: true });
    expect(parse("id=intro:yasawi:j&lang=en&check=true")?.check).toBe(false);
  });

  it("rejects a missing, empty or too long id", () => {
    expect(parse("lang=kk")).toBeNull();
    expect(parse("id=&lang=kk")).toBeNull();
    expect(parse(`id=${"a".repeat(MAX_SEGMENT_ID_LENGTH)}&lang=kk`)).not.toBeNull();
    expect(parse(`id=${"a".repeat(MAX_SEGMENT_ID_LENGTH + 1)}&lang=kk`)).toBeNull();
  });

  it("rejects path traversal and characters outside [a-z0-9:-]", () => {
    for (const id of ["../../etc/passwd", "intro:..%2F..:j", "intro:yasawi/../x:j", "Intro:yasawi:j", "intro:ясауи:j", "intro yasawi", "a\u0000b"]) {
      expect(parse(`id=${encodeURIComponent(id)}&lang=kk`)).toBeNull();
    }
  });

  it("rejects an unknown or missing language (no aliases here)", () => {
    expect(parse("id=intro:yasawi:j")).toBeNull();
    expect(parse("id=intro:yasawi:j&lang=de")).toBeNull();
    expect(parse("id=intro:yasawi:j&lang=kz")).toBeNull();
    expect(parse("id=intro:yasawi:j&lang=KK")).toBeNull();
  });
});
