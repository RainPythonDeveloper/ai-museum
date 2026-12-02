import { describe, expect, it } from "vitest";
import { transcriptCues } from "@/lib/exhibits/read-aloud";
import {
  cueAtFraction,
  cueStartFraction,
  exhibitIdFromPath,
  joinCues,
  narrationCueCount,
  narrationText,
  parseTtsQuery,
  pickEngine,
  ttsUrl,
} from "@/lib/voice/narration";

const KK = "Кесене XIV ғасырдың соңында салынған. Әмір Темірдің бұйрығымен тұрғызылды. Күмбезі 44 метр.";

describe("narrationText", () => {
  it("keeps a short text whole", () => {
    expect(narrationText(KK)).toBe(KK);
  });

  it("caps a long text at a sentence boundary under the limit", () => {
    const sentence = "Бұл сөйлем дәл отыз алты таңбадан тұрады.";
    const long = Array.from({ length: 100 }, () => sentence).join(" ");
    const out = narrationText(long, 1500);
    expect(out.length).toBeLessThanOrEqual(1500);
    expect(out.length).toBeGreaterThan(1500 - sentence.length - 1);
    expect(out.endsWith(".")).toBe(true);
    expect(long.startsWith(out)).toBe(true);
  });

  it("keeps paragraphs apart and reads a single over-long sentence anyway", () => {
    expect(narrationText("Бірінші абзац.\n\nЕкінші абзац.")).toBe("Бірінші абзац.\n\nЕкінші абзац.");
    expect(narrationCueCount([{ text: "x".repeat(2000) }], 1500)).toBe(1);
    expect(narrationCueCount([], 1500)).toBe(0);
  });

  it("agrees with the client: the narrated cues join back into the narration text", () => {
    const text = Array.from({ length: 60 }, (_, i) => `Сөйлем нөмірі ${i + 1} осында.`).join(" ");
    const cues = transcriptCues(text);
    expect(joinCues(cues.slice(0, narrationCueCount(cues)))).toBe(narrationText(text));
  });
});

describe("query and urls", () => {
  it("builds and parses the tts url", () => {
    const url = new URL(ttsUrl("yasawi-mausoleum", "kk"), "http://x");
    expect(parseTtsQuery(url.searchParams)).toEqual({ exhibit: "yasawi-mausoleum", lang: "kk", check: false });
    expect(parseTtsQuery(new URLSearchParams("exhibit=khilvet&lang=ru&check=1"))?.check).toBe(true);
  });

  it.each(["exhibit=../etc&lang=kk", "exhibit=khilvet&lang=de", "exhibit=khilvet", "lang=kk", "exhibit=ab&lang=kk"])("rejects %s", (q) => {
    expect(parseTtsQuery(new URLSearchParams(q))).toBeNull();
  });

  it("reads the exhibit id from a card path only", () => {
    expect(exhibitIdFromPath("/e/gauhar-ana")).toBe("gauhar-ana");
    expect(exhibitIdFromPath("/kiosk")).toBeNull();
    expect(exhibitIdFromPath("/e/../admin")).toBeNull();
  });
});

describe("fallback decision", () => {
  it("tries audio until the server says it cannot serve it", () => {
    expect(pickEngine("unknown")).toBe("audio");
    expect(pickEngine("available")).toBe("audio");
    expect(pickEngine("failed")).toBe("speech");
  });
});

describe("audio timing by character share", () => {
  const chunks = ["aaaa", "bbbbbb"]; // 4 + 6 = 10 characters

  it("maps a fraction of the audio to a cue and its spoken characters", () => {
    expect(cueAtFraction(chunks, 0)).toEqual({ index: 0, spoken: 0 });
    expect(cueAtFraction(chunks, 0.2)).toEqual({ index: 0, spoken: 2 });
    expect(cueAtFraction(chunks, 0.5)).toEqual({ index: 1, spoken: 1 });
    expect(cueAtFraction(chunks, 1)).toEqual({ index: 1, spoken: 6 });
    expect(cueAtFraction(chunks, Number.NaN)).toEqual({ index: 0, spoken: 0 });
    expect(cueAtFraction([], 0.5)).toEqual({ index: 0, spoken: 0 });
  });

  it("gives where a cue starts, so seek lands on the sentence", () => {
    expect(cueStartFraction(chunks, 0)).toBe(0);
    expect(cueStartFraction(chunks, 1)).toBe(0.4);
    expect(cueStartFraction(chunks, 5)).toBe(1);
    expect(cueAtFraction(chunks, cueStartFraction(chunks, 1)).index).toBe(1);
  });
});
