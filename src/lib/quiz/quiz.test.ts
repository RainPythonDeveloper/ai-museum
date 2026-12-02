import { describe, expect, it, vi } from "vitest";
import type { ExhibitText } from "@/lib/exhibits/types";
import { getCachedQuiz, putCachedQuiz, quizCacheKey } from "@/lib/quiz/cache";
import { getOrCreateQuiz } from "@/lib/quiz/get-quiz";
import {
  generateQuiz,
  keepVerified,
  parseQuizAnswer,
  quizPrompt,
  quizSourceFor,
  shuffleOptions,
  type QuizQuestion,
} from "@/lib/quiz/quiz";
import { BadModelOutputError, type JsonChat } from "@/lib/scan/json-chat";
import { createTestDb, newExhibit } from "@/test/helpers";
import { createExhibit, getExhibit } from "@/lib/exhibits/repository";

const SOURCE_KK =
  "Есік обасында 1969-1970 жылдары К.А. Ақышевтың жетекшілігімен археологиялық қазба жұмыстары жүргізілді. Алтын киімді жас көсемнің мүрдесі табылды.";

const TEXT: ExhibitText = {
  lang: "kk",
  name: "Есік Алтын адамы",
  description: SOURCE_KK,
  source: null,
  origin: "wikipedia",
  verified: true,
};

const q = (overrides: Partial<QuizQuestion> = {}): QuizQuestion => ({
  question: "Қазба жұмыстарын кім басқарды?",
  options: ["К.А. Ақышев", "Ш. Уәлиханов", "А. Марғұлан", "Ә. Бөкейхан"],
  correctIndex: 0,
  quote:
    "К.А. Ақышевтың жетекшілігімен археологиялық қазба жұмыстары жүргізілді",
  ...overrides,
});

const answer = (questions: unknown[]) => JSON.stringify({ questions });

describe("parseQuizAnswer", () => {
  it("parses valid questions", () => {
    expect(parseQuizAnswer(answer([q()]))).toEqual([q()]);
  });

  it("skips malformed questions instead of failing the whole quiz", () => {
    const parsed = parseQuizAnswer(
      answer([
        q(),
        q({ options: ["a", "b", "c"] }), // 3 options
        q({ correctIndex: 4 }), // out of range
        q({ question: "  " }), // empty
        q({ options: ["Иә", "иә", "Жоқ", "Белгісіз"] }), // duplicate options (case-insensitive)
        { question: "no options" },
      ]),
    );
    expect(parsed).toEqual([q()]);
  });

  it("throws a readable error when the answer is not a quiz", () => {
    expect(() => parseQuizAnswer("not json")).toThrow(BadModelOutputError);
    expect(() => parseQuizAnswer(JSON.stringify({ items: [] }))).toThrow(
      /не в том формате/,
    );
  });
});

describe("keepVerified", () => {
  it("keeps only questions whose quote is verbatim in the source", () => {
    const invented = q({
      quote: "Алтын адам 1970 жылы Парижге апарылды деп жазылған",
    });
    const tooShort = q({ quote: "мүрдесі табылды" });
    expect(keepVerified([q(), invented, tooShort], SOURCE_KK)).toEqual([q()]);
  });

  it("tolerates quote-mark and case differences, like the guide", () => {
    const loose = q({ quote: "«алтын киімді жас көсемнің мүрдесі табылды»" });
    expect(keepVerified([loose], SOURCE_KK)).toEqual([loose]);
  });
});

describe("generateQuiz", () => {
  it("returns verified questions in the source language and sends the schema", async () => {
    const chat = vi
      .fn<JsonChat>()
      .mockResolvedValue(
        answer([q(), q({ quote: "invented quote that is not there" })]),
      );
    const quiz = await generateQuiz(chat, TEXT);
    expect(quiz).toEqual({ lang: "kk", questions: [shuffleOptions(q())] });
    expect(chat).toHaveBeenCalledTimes(2); // 1 verified < MIN_QUESTIONS → one retry
    expect(chat.mock.calls[0][0]).toMatchObject({
      schemaName: "museum_quiz",
      text: expect.stringContaining(SOURCE_KK),
    });
  });

  it("does not retry when enough questions survive, and caps at three", async () => {
    const second = q({
      question: "Не табылды?",
      quote: "Алтын киімді жас көсемнің мүрдесі табылды",
    });
    const chat = vi
      .fn<JsonChat>()
      .mockResolvedValue(answer([q(), second, q(), second]));
    const quiz = await generateQuiz(chat, TEXT);
    expect(quiz.questions).toHaveLength(3);
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it("keeps the better attempt when the retry is worse", async () => {
    const chat = vi
      .fn<JsonChat>()
      .mockResolvedValueOnce(answer([q()]))
      .mockResolvedValueOnce(
        answer([q({ quote: "nothing like the source text here" })]),
      );
    expect((await generateQuiz(chat, TEXT)).questions).toEqual([
      shuffleOptions(q()),
    ]);
  });

  it("fails when no question is backed by the text", async () => {
    const chat = vi
      .fn<JsonChat>()
      .mockResolvedValue(
        answer([q({ quote: "nothing like the source text here" })]),
      );
    await expect(generateQuiz(chat, TEXT)).rejects.toThrow(BadModelOutputError);
  });
});

describe("shuffleOptions", () => {
  const questions = [
    q(),
    q({
      question: "Қай жылдары?",
      options: ["1969-1970", "1950", "1990", "2001"],
    }),
    q({
      question: "Кім табылды?",
      options: ["жас көсем", "хан", "батыр", "ақын"],
    }),
    q({
      question: "Қай жерде?",
      options: ["Есік", "Тараз", "Отырар", "Сауран"],
    }),
  ];

  it("keeps the same options and the same correct answer", () => {
    for (const original of questions) {
      const shuffled = shuffleOptions(original);
      expect([...shuffled.options].sort()).toEqual(
        [...original.options].sort(),
      );
      expect(shuffled.options[shuffled.correctIndex]).toBe(
        original.options[original.correctIndex],
      );
      expect(shuffled.quote).toBe(original.quote);
    }
  });

  it("is stable for the same question", () => {
    expect(shuffleOptions(q())).toEqual(shuffleOptions(q()));
  });

  it("moves the answer off index 0 for some questions (the model always puts it first)", () => {
    const positions = questions.map((x) => shuffleOptions(x).correctIndex);
    expect(new Set(positions).size).toBeGreaterThan(1);
  });
});

describe("quizPrompt", () => {
  it("names the language and forbids outside knowledge", () => {
    const prompt = quizPrompt({ ...TEXT, lang: "ru" });
    expect(prompt.system).toMatch(/in Russian/);
    expect(prompt.system).toMatch(/ONLY facts stated in the museum text/);
  });
});

describe("quizSourceFor", () => {
  it("uses the visitor's language, but never an unverified machine translation", () => {
    const db = createTestDb();
    createExhibit(db, newExhibit());
    const exhibit = getExhibit(db, "yasawi")!;
    expect(quizSourceFor(exhibit, "ru")?.lang).toBe("ru");
    // kk is an unverified machine translation in the helper → fall back to the museum's ru text
    expect(quizSourceFor(exhibit, "kk")?.lang).toBe("ru");
    expect(quizSourceFor(exhibit, "en")?.lang).toBe("ru");
  });
});

describe("quiz cache", () => {
  it("keys by exhibit, language and text, so an edit invalidates the cache", () => {
    const a = quizCacheKey("golden-man", TEXT);
    expect(quizCacheKey("golden-man", TEXT)).toEqual(a);
    expect(a.textHash).toMatch(/^[0-9a-f]{32}$/);
    expect(
      quizCacheKey("golden-man", { ...TEXT, description: SOURCE_KK + " " })
        .textHash,
    ).not.toBe(a.textHash);
    expect(
      quizCacheKey("golden-man", { ...TEXT, name: "Алтын адам" }).textHash,
    ).not.toBe(a.textHash);
    expect(quizCacheKey("golden-man", { ...TEXT, lang: "ru" }).lang).toBe("ru");
  });

  it("stores and reads back a quiz; ignores a broken row", () => {
    const db = createTestDb();
    createExhibit(db, newExhibit());
    const key = quizCacheKey("yasawi", TEXT);
    expect(getCachedQuiz(db, key)).toBeNull();
    putCachedQuiz(db, key, { lang: "kk", questions: [q()] });
    expect(getCachedQuiz(db, key)).toEqual({ lang: "kk", questions: [q()] });
    db.prepare("UPDATE quiz_cache SET quiz = '{oops'").run();
    expect(getCachedQuiz(db, key)).toBeNull();
  });

  it("generates once, then serves from cache without creating a client", async () => {
    const db = createTestDb();
    createExhibit(db, newExhibit());
    const second = q({
      question: "Не табылды?",
      quote: "Алтын киімді жас көсемнің мүрдесі табылды",
    });
    const chat = vi.fn<JsonChat>().mockResolvedValue(answer([q(), second]));
    const factory = vi.fn(() => chat);
    const [first, concurrent] = await Promise.all([
      getOrCreateQuiz(db, "yasawi", TEXT, factory),
      getOrCreateQuiz(db, "yasawi", TEXT, factory),
    ]);
    expect(first).toEqual({
      quiz: {
        lang: "kk",
        questions: [shuffleOptions(q()), shuffleOptions(second)],
      },
      cached: false,
    });
    expect(concurrent.quiz).toEqual(first.quiz);
    expect(chat).toHaveBeenCalledTimes(1);

    const again = await getOrCreateQuiz(db, "yasawi", TEXT, () => {
      throw new Error("must not create a client on a cache hit");
    });
    expect(again.cached).toBe(true);
  });
});
