import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createExhibit, getExhibit } from "@/lib/exhibits/repository";
import { cachedAudioPath, ttsCacheKey } from "@/lib/voice/cache";
import { DEFAULT_VOICES, synthesize, voiceSettings } from "@/lib/voice/elevenlabs";
import { narrate } from "@/lib/voice/narrate";
import { audioResponse, parseRange } from "@/lib/voice/range";
import { createTestDb, newExhibit, useTempDir } from "@/test/helpers";

const MP3 = new Uint8Array(512).fill(7);

function exhibit() {
  const db = createTestDb();
  createExhibit(db, newExhibit());
  return getExhibit(db, "yasawi")!;
}

describe("ttsCacheKey", () => {
  const base = { text: "Кесене", voice: "v1", model: "eleven_v3", lang: "kk" as const };
  it("is a stable sha1 that changes with text, voice, model and language", () => {
    expect(ttsCacheKey(base)).toMatch(/^[0-9a-f]{40}$/);
    expect(ttsCacheKey(base)).toBe(ttsCacheKey({ ...base }));
    for (const change of [{ text: "Кесене." }, { voice: "v2" }, { model: "eleven_v2" }, { lang: "ru" as const }]) {
      expect(ttsCacheKey({ ...base, ...change })).not.toBe(ttsCacheKey(base));
    }
  });

  it("picks per-language default voices unless ELEVENLABS_VOICE_ID is set", () => {
    expect(voiceSettings("kk", {})).toEqual({ voice: DEFAULT_VOICES.kk, model: "eleven_v3" });
    expect(voiceSettings("ru", { ELEVENLABS_VOICE_ID: " x ", ELEVENLABS_MODEL: "m" })).toEqual({ voice: "x", model: "m" });
  });
});

describe("narrate", () => {
  const tempDir = useTempDir();

  it("reports missing ELEVENLABS_API_KEY so the client falls back to the browser voice", async () => {
    const res = await narrate(exhibit(), "kk", false, { env: {}, uploadsDir: tempDir(), audioDataDir: tempDir() });
    expect(res).toMatchObject({ kind: "unavailable", missingEnv: "ELEVENLABS_API_KEY" });
  });

  it("generates once, caches, then serves the cache without calling ElevenLabs", async () => {
    const uploadsDir = tempDir();
    const fetchFn = vi.fn(async () => new Response(MP3, { status: 200 }));
    const deps = { env: { ELEVENLABS_API_KEY: "k" }, uploadsDir, audioDataDir: tempDir(), fetchFn: fetchFn as unknown as typeof fetch };
    expect(await narrate(exhibit(), "kk", true, deps)).toEqual({ kind: "available", source: "key" });
    expect(fetchFn).not.toHaveBeenCalled(); // a check spends no credits
    const first = await narrate(exhibit(), "kk", false, deps);
    expect(first).toMatchObject({ kind: "audio", source: "generated" });
    const body = JSON.parse(String((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body).toMatchObject({ language_code: "kk", model_id: "eleven_v3", text: "Кесене XIV ғасырдың соңында салынған." });
    const key = (first as { key: string }).key;
    expect(existsSync(path.join(uploadsDir, cachedAudioPath("yasawi", key)))).toBe(true);
    expect(await narrate(exhibit(), "kk", false, deps)).toMatchObject({ kind: "audio", source: "cache" });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("serves committed demo audio first, even without a key", async () => {
    const dataDir = tempDir();
    mkdirSync(path.join(dataDir, "yasawi"));
    writeFileSync(path.join(dataDir, "yasawi", "ru.mp3"), MP3);
    const res = await narrate(exhibit(), "ru", false, { env: {}, uploadsDir: tempDir(), audioDataDir: dataDir });
    expect(res).toMatchObject({ kind: "audio", source: "committed" });
    // en is missing: the card falls back to ru text, and so does the audio
    expect(await narrate(exhibit(), "en", true, { env: {}, uploadsDir: tempDir(), audioDataDir: dataDir })).toMatchObject({ source: "committed" });
  });

  it("turns an API error into 'unavailable' with the reason and saves nothing", async () => {
    const uploadsDir = tempDir();
    const fetchFn = (async () => new Response("quota_exceeded", { status: 401 })) as unknown as typeof fetch;
    const res = await narrate(exhibit(), "ru", false, { env: { ELEVENLABS_API_KEY: "k" }, uploadsDir, audioDataDir: tempDir(), fetchFn });
    expect(res).toMatchObject({ kind: "unavailable", message: expect.stringMatching(/401.*quota_exceeded/) });
    expect(existsSync(path.join(uploadsDir, "yasawi"))).toBe(false);
  });

  it("rejects an empty audio body", async () => {
    const fetchFn = (async () => new Response(new Uint8Array(3))) as unknown as typeof fetch;
    await expect(synthesize({ text: "a", lang: "kk", voice: "v", model: "m" }, "k", fetchFn)).rejects.toThrow(/empty/);
  });
});

describe("range responses (iOS Safari)", () => {
  it("parses ranges", () => {
    expect(parseRange("bytes=0-1", 10)).toEqual({ start: 0, end: 1 });
    expect(parseRange("bytes=5-", 10)).toEqual({ start: 5, end: 9 });
    expect(parseRange("bytes=-3", 10)).toEqual({ start: 7, end: 9 });
    expect(parseRange("bytes=0-99", 10)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=20-30", 10)).toBeNull();
    expect(parseRange("bytes=0-1,4-5", 10)).toBeNull();
    expect(parseRange(null, 10)).toBeNull();
  });

  it("answers 206 with Content-Range, or 200 for the whole file", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    const part = audioResponse(bytes, "bytes=1-2");
    expect(part.status).toBe(206);
    expect(part.headers.get("Content-Range")).toBe("bytes 1-2/5");
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(new Uint8Array([2, 3]));
    const whole = audioResponse(bytes, null);
    expect(whole.status).toBe(200);
    expect(whole.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(whole.headers.get("Accept-Ranges")).toBe("bytes");
  });
});
