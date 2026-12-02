import { describe, expect, it } from "vitest";
import { NOT_IN_MUSEUM_DATA } from "@/lib/guide/messages";
import { MAX_HISTORY_TURNS } from "@/lib/guide/prompt";
import {
  CHIPS,
  MAX_TURN_TEXT,
  canRetry,
  emptyThread,
  guideRequestBody,
  historyFor,
  isBlocked,
  outcomeFromResponse,
  remainingChips,
  threadKey,
  threadReducer,
  type ChatRequest,
  type Thread,
  type ThreadAction,
} from "@/lib/kiosk-chat/thread";

const KEY = threadKey("yasawi-mausoleum", "ru");
const claim = (text: string) => ({ text, quote: `«${text}»` });
const run = (actions: ThreadAction[], start: Thread = emptyThread(KEY)) => actions.reduce(threadReducer, start);

const ask = (text: string, request: Partial<ChatRequest> = {}, key = KEY): ThreadAction => ({
  type: "ask",
  key,
  text,
  request: { mode: "ask", question: text, chip: null, ...request },
});
const answer = (...texts: string[]): ThreadAction => ({ type: "answer", key: KEY, claims: texts.map(claim) });
const refusal: ThreadAction = { type: "refusal", key: KEY, message: NOT_IN_MUSEUM_DATA.ru };
const failure = (kind: "unavailable" | "not_configured" = "unavailable"): ThreadAction => ({ type: "error", key: KEY, kind });

describe("threadReducer", () => {
  it("appends the visitor's question and waits for the guide", () => {
    const t = run([ask("Когда это построено?")]);
    expect(t.messages).toEqual([{ id: 1, role: "visitor", text: "Когда это построено?", chip: null }]);
    expect(t.pending?.question).toBe("Когда это построено?");
  });

  it("settles the pending question with verified claims", () => {
    const t = run([ask("Кто строил?"), answer("Мавзолей построен по приказу Тимура.", "Строительство не завершено.")]);
    expect(t.pending).toBeNull();
    expect(t.messages[1]).toEqual({
      id: 2,
      role: "guide",
      claims: [claim("Мавзолей построен по приказу Тимура."), claim("Строительство не завершено.")],
    });
  });

  it("keeps the museum's refusal as its own message", () => {
    const t = run([ask("Сколько стоил билет?"), refusal]);
    expect(t.messages[1]).toEqual({ id: 2, role: "refusal", text: NOT_IN_MUSEUM_DATA.ru });
  });

  it("records a failure as an error message, never the raw error", () => {
    const t = run([ask("Что здесь особенного?"), failure()]);
    expect(t.messages[1]).toEqual({ id: 2, role: "error", kind: "unavailable" });
    expect(canRetry(t)).toBe(true);
  });

  it("ignores a second question while one is pending", () => {
    const t = run([ask("Первый"), ask("Второй")]);
    expect(t.messages).toHaveLength(1);
    expect(t.pending?.question).toBe("Первый");
  });

  it("ignores an empty or whitespace question", () => {
    expect(run([ask("   ")]).messages).toEqual([]);
  });

  it("ignores an outcome when nothing is pending", () => {
    const t = run([ask("Кто?"), answer("Один."), answer("Лишний.")]);
    expect(t.messages).toHaveLength(2);
  });

  it("drops an answer that arrives after the visitor moved to another exhibit or language", () => {
    const other = threadKey("khilvet", "ru");
    const t = run([ask("Кто?"), ask("Когда?", {}, other), answer("Устаревший ответ.")]);
    expect(t.key).toBe(other);
    expect(t.messages).toEqual([{ id: 1, role: "visitor", text: "Когда?", chip: null }]);
    expect(t.pending?.question).toBe("Когда?");
  });

  it("starts a fresh thread when the key changes (language switch)", () => {
    const t = run([ask("Кто?"), answer("Один."), ask("Кім?", {}, threadKey("yasawi-mausoleum", "kk"))]);
    expect(t.messages.map((m) => m.role)).toEqual(["visitor"]);
  });

  it("retries the last failed request: the error goes, the question stays, the guide waits again", () => {
    const t = run([ask("Кто?", { chip: "who" }), failure(), { type: "retry", key: KEY }]);
    expect(t.messages.map((m) => m.role)).toEqual(["visitor"]);
    expect(t.pending).toEqual({ mode: "ask", question: "Кто?", chip: "who" });
    const settled = threadReducer(t, answer("Ответ."));
    expect(settled.messages.map((m) => m.role)).toEqual(["visitor", "guide"]);
  });

  it("does not retry when the last message is not an error", () => {
    const t = run([ask("Кто?"), answer("Ответ.")]);
    expect(threadReducer(t, { type: "retry", key: KEY })).toBe(t);
    expect(canRetry(t)).toBe(false);
  });

  it("a missing key blocks the chat and is not retryable", () => {
    const t = run([ask("Кто?"), failure("not_configured")]);
    expect(isBlocked(t)).toBe(true);
    expect(canRetry(t)).toBe(false);
  });
});

describe("historyFor", () => {
  it("sends answered questions and the guide's sentences joined", () => {
    const t = run([ask("Кто строил?"), answer("Тимур приказал.", "Работы шли долго."), ask("Сколько стоил?"), refusal]);
    expect(historyFor(t.messages)).toEqual([
      { role: "visitor", text: "Кто строил?" },
      { role: "guide", text: "Тимур приказал. Работы шли долго." },
      { role: "visitor", text: "Сколько стоил?" },
      { role: "guide", text: NOT_IN_MUSEUM_DATA.ru },
    ]);
  });

  it("leaves out failed and pending questions and the errors", () => {
    const t = run([ask("Кто?"), answer("Один."), ask("Упало?"), failure(), { type: "retry", key: KEY }]);
    expect(historyFor(t.messages)).toEqual([
      { role: "visitor", text: "Кто?" },
      { role: "guide", text: "Один." },
    ]);
  });

  it("is empty for a new thread", () => {
    expect(historyFor([])).toEqual([]);
  });

  it("keeps only the latest whole visitor/guide pairs", () => {
    let t = emptyThread(KEY);
    for (let i = 1; i <= 5; i++) t = run([ask(`Вопрос ${i}`), answer(`Ответ ${i}.`)], t);
    const history = historyFor(t.messages);
    expect(history).toHaveLength(MAX_HISTORY_TURNS);
    expect(history[0]).toEqual({ role: "visitor", text: "Вопрос 3" });
    expect(historyFor(t.messages, 3)).toEqual([
      { role: "visitor", text: "Вопрос 5" },
      { role: "guide", text: "Ответ 5." },
    ]);
  });

  it("clips a very long guide turn to the API's limit", () => {
    const long = "Ұзын сөйлем. ".repeat(300);
    const t = run([ask("Әңгімелеп беріңізші", { mode: "story", question: undefined, chip: "story" }), answer(long)]);
    expect(historyFor(t.messages)[1].text).toHaveLength(MAX_TURN_TEXT);
  });
});

describe("remainingChips", () => {
  it("offers every chip in a new thread, story first", () => {
    expect(remainingChips([])).toEqual([...CHIPS]);
    expect(CHIPS[0]).toBe("story");
  });

  it("removes chips that were answered or refused", () => {
    const t = run([
      ask("Расскажите историю", { mode: "story", question: undefined, chip: "story" }),
      answer("История."),
      ask("Кому это посвящено?", { chip: "who" }),
      refusal,
    ]);
    expect(remainingChips(t.messages)).toEqual(["when", "special"]);
  });

  it("keeps a chip whose question failed or is still waiting", () => {
    expect(remainingChips(run([ask("Когда?", { chip: "when" }), failure()]).messages)).toEqual([...CHIPS]);
    expect(remainingChips(run([ask("Когда?", { chip: "when" })]).messages)).toEqual([...CHIPS]);
  });

  it("typed questions do not remove chips", () => {
    expect(remainingChips(run([ask("Свой вопрос"), answer("Ответ.")]).messages)).toEqual([...CHIPS]);
  });
});

describe("guideRequestBody", () => {
  it("asks as an adult with the question and history", () => {
    const history = [{ role: "visitor" as const, text: "Кто?" }];
    expect(guideRequestBody("khilvet", "kk", { mode: "ask", question: "Қашан?", chip: "when" }, history)).toEqual({
      exhibit: "khilvet",
      lang: "kk",
      mode: "ask",
      age: "adult",
      question: "Қашан?",
      history,
    });
  });

  it("story mode sends no question", () => {
    const body = guideRequestBody("khilvet", "en", { mode: "story", chip: "story" }, []);
    expect(body).not.toHaveProperty("question");
    expect(body.mode).toBe("story");
  });
});

describe("outcomeFromResponse", () => {
  it("reads verified claims", () => {
    const body = { answer: { kind: "answer", claims: [claim("Факт.")], dropped: 1 }, source: { lang: "ru", kind: "original" } };
    expect(outcomeFromResponse(200, body, "ru")).toEqual({ type: "answer", claims: [claim("Факт.")] });
  });

  it("reads a refusal, falling back to the museum's line", () => {
    const refusalBody = { answer: { kind: "refusal", message: "Нет данных.", reason: "not_in_source", dropped: 0 } };
    expect(outcomeFromResponse(200, refusalBody, "ru")).toEqual({ type: "refusal", message: "Нет данных." });
    expect(outcomeFromResponse(200, { answer: { kind: "refusal" } }, "kk")).toEqual({ type: "refusal", message: NOT_IN_MUSEUM_DATA.kk });
  });

  it("an answer with no claims is the museum's refusal, not an empty bubble", () => {
    expect(outcomeFromResponse(200, { answer: { kind: "answer", claims: [] } }, "en")).toEqual({
      type: "refusal",
      message: NOT_IN_MUSEUM_DATA.en,
    });
  });

  it("a 503 naming a missing variable means the guide is not configured", () => {
    const body = { error: { field: null, missingEnv: "OPENAI_API_KEY", message: "ИИ-гид не настроен: OPENAI_API_KEY (.env)" } };
    expect(outcomeFromResponse(503, body, "ru")).toEqual({ type: "error", kind: "not_configured" });
  });

  it("5xx, 4xx, malformed claims and non-JSON bodies are a retryable failure", () => {
    expect(outcomeFromResponse(502, { error: { message: "Гид сейчас не смог ответить." } }, "ru")).toEqual({ type: "error", kind: "unavailable" });
    expect(outcomeFromResponse(503, { error: { message: "busy" } }, "ru")).toEqual({ type: "error", kind: "unavailable" });
    expect(outcomeFromResponse(404, { error: { field: "exhibit", message: "Exhibit not found" } }, "ru").type).toBe("error");
    expect(outcomeFromResponse(200, { answer: { kind: "answer", claims: [{ text: "Без цитаты" }] } }, "ru").type).toBe("error");
    expect(outcomeFromResponse(200, null, "ru").type).toBe("error");
    expect(outcomeFromResponse(200, "<html>", "ru").type).toBe("error");
  });
});
