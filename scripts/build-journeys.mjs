#!/usr/bin/env node
// Downloads the photos of the kiosk "journey through time" from Wikimedia Commons and fills in their
// credits (author, licence, date, source) from the Commons API, so no credit is ever typed by hand.
//
//   node scripts/build-journeys.mjs                 # every data/journeys/*.json
//   node scripts/build-journeys.mjs khilvet --force # one journey, re-download everything
//
// The jury never needs to run it: the photos are committed under public/journeys/.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const DATA = path.join(ROOT, "data", "journeys");
const PUBLIC = path.join(ROOT, "public");
// 1920 is one of Wikimedia's standard thumbnail widths: served from cache. Odd widths are rendered on demand and rate-limited hard.
const WIDTH = 1920;
const UA = { "User-Agent": "ai-museum-hackathon/0.1 (prototype; github.com/Alem-AI-Hackathon)" };
/**
 * Open licences only: public domain, CC0 and Creative Commons BY / BY-SA, plus NC (the museum demo is
 * non-commercial). No ND: the kiosk crops and resizes photos.
 */
export const FREE_LICENSE = /^(public domain|pd|pdm|cc0|cc[ -]by(-nc)?(-sa)?[ -]?\d(\.\d)?)$/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const stripHtml = (s) =>
  (s ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function commons(params) {
  const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let i = 0; i < 5; i++) {
    const res = await fetch(url, { headers: UA });
    if (res.status === 429) {
      await sleep(4000 * (i + 1));
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    await sleep(500);
    return res.json();
  }
  throw new Error(`rate limited: ${url}`);
}

/** upload.wikimedia.org rate-limits bursts (429): back off and retry instead of failing the whole run. */
async function download(url) {
  for (let i = 0; i < 6; i++) {
    const res = await fetch(url, { headers: UA });
    if (res.status === 429 || res.status === 503) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 5000 * 2 ** i;
      // A long ban (Commons answers Retry-After: 600) is not worth blocking the run: fail this photo, go on.
      if (wait > 90_000) throw new Error(`rate limited for ${Math.round(wait / 1000)} s`);
      console.log(`  rate limited, waiting ${Math.round(wait / 1000)} s`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    await sleep(1500); // stay well under the limit between photos
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error(`rate limited: ${url}`);
}

/**
 * Commons dates carry Wikidata markup ("1877date QS:P571,+1877-…") and EXIF times. The credit line needs
 * a short human date: a year, a range or "c. 1879". An upload date is not when the photo was taken: dropped.
 */
export function cleanDate(raw) {
  let s = (raw ?? "").split(/date QS|QS:/)[0].trim();
  const image = s.match(/Image:\s*(.*)$/i);
  if (image) s = image[1];
  if (!s || /upload date/i.test(s)) return null;
  const range = s.match(/between (?:circa )?(\d{4}) and (?:circa )?(\d{4})/i);
  if (range) return `${range[1]}–${range[2]}`;
  const circa = s.match(/(?:circa|c\.)\s*(\d{4})/i);
  if (circa) return `c. ${circa[1]}`;
  const year = s.match(/\b(1[0-9]{3}|20\d{2})\b/);
  return year ? year[1] : null;
}

/** Commons "Artist", else a plain-text "Credit"; scans often only have a link there, which is no author. */
export function authorOf(m) {
  const artist = stripHtml(m.Artist?.value);
  if (artist && !/^unknown/i.test(artist)) return artist;
  const credit = stripHtml(m.Credit?.value);
  if (credit && !/https?:|\/\//.test(credit)) return credit;
  return "Unknown author";
}

const isPng = (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

/**
 * Archive scans (Turkestan Album) are PNG on Commons and their thumbnails stay PNG: several MB each.
 * Re-encode them as JPEG with macOS `sips` when available; otherwise keep the PNG bytes.
 */
function toJpeg(bytes) {
  if (!isPng(bytes)) return bytes;
  const tmp = path.join(os.tmpdir(), `journey-${process.pid}-${Date.now()}`);
  try {
    writeFileSync(`${tmp}.png`, bytes);
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "82", `${tmp}.png`, "--out", `${tmp}.jpg`], { stdio: "ignore" });
    return readFileSync(`${tmp}.jpg`);
  } catch {
    return bytes; // no sips (not macOS): keep the PNG, browsers sniff the format
  } finally {
    rmSync(`${tmp}.png`, { force: true });
    rmSync(`${tmp}.jpg`, { force: true });
  }
}

/** Openverse (api.openverse.org) indexes openly licensed photos from Flickr, museums and other archives. */
async function fetchOpenverse(id) {
  const res = await fetch(`https://api.openverse.org/v1/images/${id}/`, { headers: UA });
  if (!res.ok) throw new Error(`Openverse ${res.status} for ${id}`);
  const r = await res.json();
  const license = openverseLicense(r.license, r.license_version);
  if (!FREE_LICENSE.test(license)) throw new Error(`Openverse ${id}: licence "${license}" is not open`);
  const bytes = toJpeg(await download(r.url));
  return {
    bytes,
    width: r.width ?? 1600,
    height: r.height ?? 1200,
    author: stripHtml(r.creator) || "Unknown author",
    license,
    licenseUrl: r.license_url || null,
    source: r.foreign_landing_url || r.url,
    date: null,
    provider: PROVIDER[r.source] ?? `${r.source} via Openverse`,
  };
}
const PROVIDER = { flickr: "Flickr", wikimedia: "Wikimedia Commons", smithsonian: "Smithsonian", nappy: "Nappy", rawpixel: "rawpixel" };

/** Openverse licence code + version → the short form Commons uses ("CC BY-NC 2.0", "CC0", "Public domain"). */
export function openverseLicense(code, version) {
  if (code === "cc0") return "CC0";
  if (code === "pdm") return "Public domain";
  return `CC ${String(code).toUpperCase()}${version ? ` ${version}` : ""}`;
}

async function fetchImage(file) {
  const d = await commons({ action: "query", titles: `File:${file}`, prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: String(WIDTH) });
  const page = d.query.pages[0];
  const info = page?.imageinfo?.[0];
  if (!info) throw new Error(`File:${file} not found on Commons`);
  const m = info.extmetadata ?? {};
  const license = stripHtml(m.LicenseShortName?.value) || "unknown";
  if (!FREE_LICENSE.test(license)) throw new Error(`File:${file}: licence "${license}" is not free`);
  return {
    bytes: toJpeg(await download(info.thumburl ?? info.url)),
    width: info.thumbwidth ?? info.width,
    height: info.thumbheight ?? info.height,
    author: authorOf(m),
    license,
    licenseUrl: m.LicenseUrl?.value || null,
    source: info.descriptionurl,
    date: cleanDate(stripHtml(m.DateTimeOriginal?.value)),
    provider: "Wikimedia Commons",
  };
}

async function build(file, force) {
  const json = JSON.parse(await readFile(path.join(DATA, file), "utf8"));
  const dir = path.join(PUBLIC, "journeys", json.exhibitId);
  await mkdir(dir, { recursive: true });
  let changed = 0;
  let failed = 0;
  for (const era of json.eras) {
    for (const scene of era.scenes) {
      const name = `${era.id}-${scene.id}.jpg`;
      const src = `/journeys/${json.exhibitId}/${name}`;
      // Up to date when the photo still comes from the source the scene names (the author may swap photos).
      const origin = scene.openverseId ? `openverse:${scene.openverseId}` : `commons:${scene.commonsFile}`;
      const fresh = existsSync(path.join(dir, name)) && scene.image?.src === src && scene.image?.origin === origin;
      if (fresh && !force) continue;
      let img;
      try {
        img = scene.openverseId ? await fetchOpenverse(scene.openverseId) : await fetchImage(scene.commonsFile);
      } catch (e) {
        // One unreachable photo must not stop the others (e.g. Commons rate limit): report and go on.
        console.log(`  ${era.id}/${scene.id}: FAILED ${e.message}`);
        failed++;
        continue;
      }
      await writeFile(path.join(dir, name), img.bytes);
      const { bytes, ...meta } = img;
      scene.image = { src, ...meta, origin };
      changed++;
      // Save after every photo, so a failure later in the run does not lose (and re-download) this one.
      // Re-read the file and patch only this scene's image: captions may have been edited meanwhile.
      await patchImage(file, era.id, scene.id, scene.image);
      console.log(`  ${era.id}/${scene.id}: ${(bytes.length / 1024).toFixed(0)} KB, ${meta.license}, ${meta.author}`);
    }
  }
  console.log(`${json.exhibitId}: ${changed} photo(s) updated${failed ? `, ${failed} FAILED (run again later)` : ""}`);
}

async function patchImage(file, eraId, sceneId, image) {
  const json = JSON.parse(await readFile(path.join(DATA, file), "utf8"));
  const scene = json.eras.find((e) => e.id === eraId)?.scenes.find((s) => s.id === sceneId);
  if (!scene) return; // the scene was removed while we were downloading
  scene.image = image;
  await writeFile(path.join(DATA, file), JSON.stringify(json, null, 2) + "\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const only = args.filter((a) => !a.startsWith("--"));
  const files = (await readdir(DATA)).filter((f) => f.endsWith(".json") && (only.length === 0 || only.includes(f.replace(/\.json$/, ""))));
  if (files.length === 0) throw new Error(`no journeys found for: ${only.join(", ") || "(all)"}`);
  for (const f of files) await build(f, force);
}
