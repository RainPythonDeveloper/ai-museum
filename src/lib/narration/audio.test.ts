import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { committedSegmentFile, segmentAudio } from "@/lib/narration/audio";
import type { NarrationSegment } from "@/lib/narration/script";
import { cachedAudioPath, ttsCacheKey } from "@/lib/voice/cache";
import { DEFAULT_VOICES } from "@/lib/voice/elevenlabs";
import { useTempDir } from "@/test/helpers";

const MP3 = new Uint8Array(512).fill(7);
const COMMITTED = new Uint8Array(512).fill(9);

const segment = (overrides: Partial<NarrationSegment> = {}): NarrationSegment => ({
  id: "after-story:yasawi:c",
  kind: "after-story",
  exhibitId: "yasawi",
  lang: "kk",
  text: "Сұрағыңыз болса, гидтен сұраңыз.",
  ...overrides,
});
const keyOf = (s: NarrationSegment) => ttsCacheKey({ text: s.text, voice: DEFAULT_VOICES[s.lang], model: "eleven_v3", lang: s.lang });
const okFetch = () => vi.fn(async () => new Response(MP3, { status: 200 }));
const asFetch = (fn: ReturnType<typeof okFetch>) => fn as unknown as typeof fetch;

describe("segmentAudio", () => {
  const tempDir = useTempDir();

  it("generates once with the segment's language and voice, caches, then serves the cache", async () => {
    const uploadsDir = tempDir();
    const fetchFn = okFetch();
    const deps = { env: { ELEVENLABS_API_KEY: "k" }, uploadsDir, narrationDataDir: tempDir(), fetchFn: asFetch(fetchFn) };
    const first = await segmentAudio(segment(), false, deps);
    expect(first).toMatchObject({ kind: "audio", source: "generated", key: keyOf(segment()) });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain(DEFAULT_VOICES.kk);
    expect(JSON.parse(String(init.body))).toMatchObject({ language_code: "kk", model_id: "eleven_v3", text: segment().text });
    expect(existsSync(path.join(uploadsDir, cachedAudioPath("yasawi", keyOf(segment()))))).toBe(true);

    const second = await segmentAudio(segment(), false, deps);
    expect(second).toMatchObject({ kind: "audio", source: "cache" });
    expect(new Uint8Array((second as { bytes: Uint8Array }).bytes)).toEqual(MP3);
    expect(await segmentAudio(segment(), true, deps)).toEqual({ kind: "available", source: "cache" });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("prefers a committed file over the cache and the API, even without a key", async () => {
    const dataDir = tempDir();
    const s = segment({ lang: "ru", text: "Если остались вопросы, спросите гида." });
    mkdirSync(path.join(dataDir, "ru"));
    writeFileSync(path.join(dataDir, "ru", `${keyOf(s)}.mp3`), COMMITTED);
    const fetchFn = okFetch();
    const deps = { env: {}, uploadsDir: tempDir(), narrationDataDir: dataDir, fetchFn: asFetch(fetchFn) };
    const res = await segmentAudio(s, false, deps);
    expect(res).toMatchObject({ kind: "audio", source: "committed", key: keyOf(s) });
    expect(new Uint8Array((res as { bytes: Uint8Array }).bytes)).toEqual(COMMITTED);
    expect(await segmentAudio(s, true, deps)).toEqual({ kind: "available", source: "committed" });
    expect(fetchFn).not.toHaveBeenCalled();
    // another language of the same line is a different file
    expect(committedSegmentFile(keyOf(segment()), "kk", dataDir)).toBeNull();
  });

  it("check mode reports that the key can generate, without spending credits", async () => {
    const fetchFn = okFetch();
    const res = await segmentAudio(segment(), true, { env: { ELEVENLABS_API_KEY: "k" }, uploadsDir: tempDir(), narrationDataDir: tempDir(), fetchFn: asFetch(fetchFn) });
    expect(res).toEqual({ kind: "available", source: "key" });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("is unavailable with missingEnv when ELEVENLABS_API_KEY is not set (and nothing is committed or cached)", async () => {
    const deps = { env: {}, uploadsDir: tempDir(), narrationDataDir: tempDir() };
    expect(await segmentAudio(segment(), false, deps)).toMatchObject({ kind: "unavailable", missingEnv: "ELEVENLABS_API_KEY" });
    expect(await segmentAudio(segment(), true, deps)).toMatchObject({ kind: "unavailable", missingEnv: "ELEVENLABS_API_KEY" });
  });

  it("pays once for concurrent requests of the same segment", async () => {
    const uploadsDir = tempDir();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const fetchFn = vi.fn(async () => {
      await gate;
      return new Response(MP3, { status: 200 });
    });
    const deps = { env: { ELEVENLABS_API_KEY: "k" }, uploadsDir, narrationDataDir: tempDir(), fetchFn: asFetch(fetchFn) };
    const s = segment({ text: "Бір рет қана төлейміз." });
    const pending = [segmentAudio(s, false, deps), segmentAudio(s, false, deps), segmentAudio(s, false, deps)];
    release();
    const results = await Promise.all(pending);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    for (const r of results) expect(r).toMatchObject({ kind: "audio", source: "generated", key: keyOf(s) });
  });

  it("turns an API error into 'unavailable' and caches nothing", async () => {
    const uploadsDir = tempDir();
    const fetchFn = (async () => new Response("quota_exceeded", { status: 401 })) as unknown as typeof fetch;
    const s = segment({ text: "Қате жауап." });
    const res = await segmentAudio(s, false, { env: { ELEVENLABS_API_KEY: "k" }, uploadsDir, narrationDataDir: tempDir(), fetchFn });
    expect(res).toMatchObject({ kind: "unavailable", message: expect.stringMatching(/401.*quota_exceeded/) });
    expect(res).not.toHaveProperty("missingEnv");
    expect(existsSync(path.join(uploadsDir, "yasawi"))).toBe(false);
  });
});

describe("ElevenLabs concurrency limit", () => {
  const tempDir = useTempDir();

  it("retries a 429 (too many parallel requests) instead of failing the narration", async () => {
    let calls = 0;
    const fetchFn = (async () =>
      ++calls === 1 ? new Response('{"detail":{"code":"concurrent_limit_exceeded"}}', { status: 429 }) : new Response(MP3, { status: 200 })) as unknown as typeof fetch;
    const s = segment({ text: "Қайталап көру." });
    const res = await segmentAudio(s, false, { env: { ELEVENLABS_API_KEY: "k" }, uploadsDir: tempDir(), narrationDataDir: tempDir(), fetchFn, retryDelayMs: 0 });
    expect(res).toMatchObject({ kind: "audio", source: "generated" });
    expect(calls).toBe(2);
  });

  it("never runs more than 2 generations at once", async () => {
    let active = 0;
    let peak = 0;
    const fetchFn = (async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 10));
      active--;
      return new Response(MP3, { status: 200 });
    }) as unknown as typeof fetch;
    const deps = { env: { ELEVENLABS_API_KEY: "k" }, uploadsDir: tempDir(), narrationDataDir: tempDir(), fetchFn };
    await Promise.all([1, 2, 3, 4, 5].map((n) => segmentAudio(segment({ text: `Сегмент ${n}.` }), false, deps)));
    expect(peak).toBe(2);
  });
});

describe("committedSegmentFile", () => {
  it("only looks up sha1 keys", () => {
    expect(committedSegmentFile("../../etc/passwd", "kk")).toBeNull();
    expect(committedSegmentFile("A".repeat(40), "kk")).toBeNull();
  });
});
