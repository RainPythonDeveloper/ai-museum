import "server-only";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { journeySchema, type ReadyJourney } from "@/lib/journey/schema";

// turbopackIgnore: read at request time; must not be traced into the server bundle.
export const getJourneysDataDir = () => path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "journeys");
export const getPublicDir = () => path.join(/*turbopackIgnore: true*/ process.cwd(), "public");

export class JourneyDataError extends Error {
  constructor(file: string, detail: string) {
    super(`${file}: ${detail}`);
    this.name = "JourneyDataError";
  }
}

/**
 * Loads every data/journeys/*.json and requires each photo to be downloaded and credited.
 * By default bad data throws (tests). With `onError`, a broken journey is reported and skipped so the
 * other journeys still show (the kiosk page).
 */
export function loadJourneys(
  dataDir = getJourneysDataDir(),
  publicDir = getPublicDir(),
  onError?: (error: JourneyDataError) => void,
): Record<string, ReadyJourney> {
  if (!existsSync(dataDir)) return {};
  const out: Record<string, ReadyJourney> = {};
  for (const name of readdirSync(dataDir).filter((f) => f.endsWith(".json")).sort()) {
    try {
      const journey = loadOne(path.join(dataDir, name), name, publicDir);
      out[journey.exhibitId] = journey;
    } catch (e) {
      if (!(e instanceof JourneyDataError) || !onError) throw e;
      onError(e);
    }
  }
  return out;
}

function loadOne(file: string, name: string, publicDir: string): ReadyJourney {
  {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      throw new JourneyDataError(name, `invalid JSON (${e instanceof Error ? e.message : e})`);
    }
    const parsed = journeySchema.safeParse(raw);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new JourneyDataError(name, `${first.path.join(".")}: ${first.message}`);
    }
    const journey = parsed.data;
    if (name !== `${journey.exhibitId}.json`) throw new JourneyDataError(name, `file name must be ${journey.exhibitId}.json`);
    for (const era of journey.eras) {
      for (const scene of era.scenes) {
        const where = `${era.id}/${scene.id}`;
        if (!scene.image) throw new JourneyDataError(name, `${where}: photo not downloaded, run node scripts/build-journeys.mjs ${journey.exhibitId}`);
        const onDisk = path.join(publicDir, ...scene.image.src.split("/").filter(Boolean));
        if (!onDisk.startsWith(publicDir + path.sep) || !existsSync(onDisk)) {
          throw new JourneyDataError(name, `${where}: missing file public${scene.image.src}`);
        }
      }
    }
    return journey as ReadyJourney;
  }
}
