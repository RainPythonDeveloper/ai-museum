#!/usr/bin/env node
// Pre-generates the kiosk audio guide with ElevenLabs and saves it into the repo, so the jury hears
// the narrator without an API key:
//   data/narration/<lang>/<key>.mp3   script lines (/api/kiosk/narration serves them first)
//   data/audio/<exhibit>/<lang>.mp3   story narration (/api/tts serves it first)
//
//   npm run dev                          # in another terminal, with ELEVENLABS_API_KEY in .env
//   npm run warm-narration               # every script line, all languages
//   npm run warm-narration -- --langs ru,kk --stories --base http://localhost:3000   # + story narration of journey sites
//   (--all-stories: story narration of every published exhibit)
//
// One request at a time (ElevenLabs allows 3 in parallel per subscription). Stops on a quota error.
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const base = opt("base", "http://localhost:3000").replace(/\/$/, "");
const langs = opt("langs", "kk,ru,en").split(",");
const allStories = args.includes("--all-stories");
const withStories = allStories || args.includes("--stories"); // stories cost up to 1500 characters each: opt in
const ROOT = process.cwd();

const manifest = await (await fetch(`${base}/api/kiosk/narration/manifest`)).json();
const segments = manifest.segments.filter((s) => langs.includes(s.lang));
const stories = withStories ? manifest.stories.filter((s) => langs.includes(s.lang) && (allStories || s.journey)) : [];
const chars = segments.reduce((n, s) => n + s.chars, 0);
console.log(`${segments.length} lines (~${chars} characters) and up to ${stories.length} stories (≤1500 characters each) for ${langs.join(", ")}`);

async function get(url) {
  const res = await fetch(url);
  if (res.status === 503) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`ElevenLabs unavailable: ${body?.error?.message ?? res.status}. Raise the key's quota and run again; finished files are kept.`);
  }
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return { bytes: Buffer.from(await res.arrayBuffer()), source: res.headers.get("x-narration-source"), key: (res.headers.get("etag") ?? "").replaceAll('"', "") };
}

let saved = 0;
for (const s of segments) {
  const r = await get(`${base}/api/kiosk/narration?id=${encodeURIComponent(s.id)}&lang=${s.lang}`);
  if (r.source === "committed" || !/^[0-9a-f]{40}$/.test(r.key)) continue;
  const file = path.join(ROOT, "data", "narration", s.lang, `${r.key}.mp3`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, r.bytes);
  saved++;
  console.log(`  ${s.lang} ${s.id} (${r.source})`);
}
for (const s of stories) {
  const file = path.join(ROOT, "data", "audio", s.exhibit, `${s.lang}.mp3`);
  if (existsSync(file)) continue;
  const r = await get(`${base}/api/tts?exhibit=${encodeURIComponent(s.exhibit)}&lang=${s.lang}`);
  if (r.source === "committed") continue;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, r.bytes);
  saved++;
  console.log(`  story ${s.exhibit} ${s.lang} (${r.source})`);
}
console.log(`done: ${saved} file(s) saved; commit data/narration and data/audio`);
