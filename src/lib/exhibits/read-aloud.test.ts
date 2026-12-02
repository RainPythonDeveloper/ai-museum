import { describe, expect, it } from "vitest";
import {
  chunkText,
  clampIndex,
  indexAtFraction,
  nextRate,
  overallProgress,
  parseRate,
  pickVoice,
  progressOf,
  splitLong,
  splitSentences,
  spokenUntil,
  transcriptCues,
  voiceAvailability,
} from "./read-aloud";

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

describe("splitSentences", () => {
  it("splits on sentence ends before a capital letter or digit", () => {
    expect(splitSentences("Бірінші сөйлем. Екінші! 1397 жылы салынды?")).toEqual(["Бірінші сөйлем.", "Екінші!", "1397 жылы салынды?"]);
  });
  it("keeps abbreviations and bracketed glosses inside the sentence", () => {
    expect(splitSentences("Мавзолей Ясави (каз. Қожа Ахмет Ясауи кесенесі) — памятник XIV в. Он стоит в Туркестане.")).toEqual([
      "Мавзолей Ясави (каз. Қожа Ахмет Ясауи кесенесі) — памятник XIV в. Он стоит в Туркестане.",
    ]);
    expect(splitSentences("ХХғ. 40-шы жылдары кесене құлаған. Кейін салынды.")).toEqual(["ХХғ. 40-шы жылдары кесене құлаған.", "Кейін салынды."]);
    expect(splitSentences("Built c. 1389, e.g. by Timur. It stands.")).toEqual(["Built c. 1389, e.g. by Timur.", "It stands."]);
  });
  it("does not split before a lower-case word and keeps closing quotes with the sentence", () => {
    expect(splitSentences("Ол «келді.» Сосын кетті. басқа сөз")).toEqual(["Ол «келді.»", "Сосын кетті. басқа сөз"]);
    expect(splitSentences("Высота 9 м. Построен в 2015 году.")).toEqual(["Высота 9 м.", "Построен в 2015 году."]);
  });
  it("handles empty text", () => {
    expect(splitSentences("  \n ")).toEqual([]);
  });
});

describe("splitLong", () => {
  it("never exceeds the limit, loses no words and prefers a comma", () => {
    const s = "Тамерлан нанес поражение хану Тохтамышу, правителю Золотой Орды и в честь этой победы решил построить новый комплекс";
    const parts = splitLong(s, 70);
    expect(parts.every((p) => p.length <= 70)).toBe(true);
    expect(parts.join(" ")).toBe(s);
    expect(parts[0].endsWith("Тохтамышу,")).toBe(true);
  });
  it("leaves short sentences alone and hard-cuts a single enormous word", () => {
    expect(splitLong("Қысқа сөйлем.", 50)).toEqual(["Қысқа сөйлем."]);
    expect(splitLong("x".repeat(25), 10).join("")).toBe("x".repeat(25));
  });
});

describe("transcriptCues", () => {
  it("numbers paragraphs and gives one cue per sentence", () => {
    expect(transcriptCues("Бір. Екі.\n\nҮш.")).toEqual([
      { text: "Бір.", paragraph: 0 },
      { text: "Екі.", paragraph: 0 },
      { text: "Үш.", paragraph: 1 },
    ]);
  });
  it("splits long sentences to the utterance limit and keeps every word", () => {
    const text = "сөз ".repeat(120).trim() + ".";
    const cues = transcriptCues(text, 100);
    expect(cues.every((c) => c.text.length <= 100 && c.paragraph === 0)).toBe(true);
    expect(cues.map((c) => c.text).join(" ")).toBe(text);
  });
});

describe("seek and progress mapping", () => {
  const chunks = ["aaaa", "bbbbbb"]; // 10 characters
  it("clamps a seek target to the transcript", () => {
    expect(clampIndex(-3, 5)).toBe(0);
    expect(clampIndex(9, 5)).toBe(4);
    expect(clampIndex(2.7, 5)).toBe(2);
    expect(clampIndex(NaN, 5)).toBe(0);
    expect(clampIndex(3, 0)).toBe(0);
  });
  it("adds the spoken share of the current cue", () => {
    expect(overallProgress(chunks, 0, 0.5)).toBeCloseTo(0.2);
    expect(overallProgress(chunks, 1, 0.5)).toBeCloseTo(0.7);
    expect(overallProgress(chunks, 1, 7)).toBe(1);
    expect(overallProgress(chunks, 2)).toBe(1);
    expect(overallProgress([], 0, 0.5)).toBe(0);
  });
  it("maps a tapped fraction of the bar to a cue", () => {
    expect(indexAtFraction(chunks, 0)).toBe(0);
    expect(indexAtFraction(chunks, 0.39)).toBe(0);
    expect(indexAtFraction(chunks, 0.4)).toBe(1);
    expect(indexAtFraction(chunks, 1)).toBe(1);
    expect(indexAtFraction(chunks, -2)).toBe(0);
    expect(indexAtFraction([], 0.5)).toBe(0);
  });
  it("maps a boundary event to the end of the spoken word", () => {
    const text = "Қожа Ахмет Ясауи";
    expect(spokenUntil(text, 0)).toBe(4);
    expect(spokenUntil(text, 5, 5)).toBe(10);
    expect(spokenUntil(text, 11)).toBe(text.length);
    expect(spokenUntil(text, 99)).toBe(text.length);
    expect(spokenUntil(text, -1)).toBe(0);
  });
});

describe("rates", () => {
  it("parses only the offered rates", () => {
    expect(parseRate("1.25")).toBe(1.25);
    expect(parseRate(0.8)).toBe(0.8);
    expect(parseRate("2")).toBe(1);
    expect(parseRate(null)).toBe(1);
    expect(parseRate("")).toBe(1);
    expect(parseRate("abc")).toBe(1);
  });
  it("cycles 0.8 → 1 → 1.25 → 0.8", () => {
    expect(nextRate(0.8)).toBe(1);
    expect(nextRate(1)).toBe(1.25);
    expect(nextRate(1.25)).toBe(0.8);
  });
});

describe("voiceAvailability", () => {
  it("is unknown until voices load, then says whether the language has one", () => {
    expect(voiceAvailability([], "kk")).toBe("unknown");
    expect(voiceAvailability([{ name: "Irina", lang: "ru-RU" }], "kk")).toBe("none");
    expect(voiceAvailability([{ name: "Aigul", lang: "kk-KZ" }], "kk")).toBe("ok");
  });
});
