import { describe, expect, it } from "vitest";
import { chunkText, pickVoice, progressOf } from "./read-aloud";

describe("pickVoice", () => {
  const voices = [
    { name: "Google русский", lang: "ru-RU" },
    { name: "English", lang: "en_GB" },
    { name: "Kazakh", lang: "kk-KZ" },
  ];
  it("prefers the exact locale", () => {
    expect(pickVoice(voices, "kk")?.name).toBe("Kazakh");
    expect(pickVoice(voices, "ru")?.name).toBe("Google русский");
  });
  it("falls back to the same language in another region", () => {
    expect(pickVoice(voices, "en")?.name).toBe("English");
  });
  it("returns null when the language has no voice", () => {
    expect(pickVoice([{ name: "Russian", lang: "ru-RU" }], "kk")).toBeNull();
  });
});

describe("chunkText", () => {
  it("keeps sentences whole and joins short ones", () => {
    expect(chunkText("Бір. Екі. Үш.", 20)).toEqual(["Бір. Екі. Үш."]);
    expect(chunkText("Бірінші сөйлем. Екінші сөйлем.", 18)).toEqual(["Бірінші сөйлем.", "Екінші сөйлем."]);
  });
  it("splits an over-long sentence on spaces and never exceeds the limit", () => {
    const long = "сөз ".repeat(100).trim() + ".";
    const chunks = chunkText(long, 50);
    expect(chunks.every((c) => c.length <= 50)).toBe(true);
    expect(chunks.join(" ")).toBe(long);
  });
  it("normalises whitespace and handles empty text", () => {
    expect(chunkText("  a.\n\n b.  ")).toEqual(["a. b."]);
    expect(chunkText("   ")).toEqual([]);
  });
});

describe("progressOf", () => {
  it("measures by characters already read", () => {
    expect(progressOf(["aaaa", "bbbbbb"], 0)).toBe(0);
    expect(progressOf(["aaaa", "bbbbbb"], 1)).toBeCloseTo(0.4);
    expect(progressOf(["aaaa", "bbbbbb"], 2)).toBe(1);
  });
  it("is 0 for no text", () => {
    expect(progressOf([], 3)).toBe(0);
  });
});
