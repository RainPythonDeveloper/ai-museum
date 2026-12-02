import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { useTempDir } from "@/test/helpers";
import { loadJourneys } from "@/lib/journey/load";
import { getSeedDataDir } from "@/lib/config/paths";
import { readdirSync } from "node:fs";

const L = (s: string) => ({ kk: `${s} kk`, ru: `${s} ru`, en: `${s} en` });
const image = (src: string) => ({
  src,
  width: 2400,
  height: 1600,
  author: "Someone",
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  source: "https://commons.wikimedia.org/wiki/File:X.jpg",
  date: "1872",
});
const scene = (id: string, extra: object = {}) => ({
  id,
  commonsFile: `${id}.jpg`,
  title: L("Title"),
  caption: L("Caption"),
  image: image(`/journeys/site/${id}.jpg`),
  ...extra,
});
const era = (id: string, year: number, scenes: object[] = [scene(`${id}-a`)]) => ({
  id,
  year,
  name: L("Era"),
  summary: L("Summary"),
  sources: ["https://ru.wikipedia.org/wiki/X"],
  scenes,
});
const journey = (eras: object[]) => ({ exhibitId: "site", captionsBy: "ai", eras });

describe("loadJourneys", () => {
  const tmp = useTempDir();
  function setup(data: object, files: string[]) {
    const root = tmp();
    const dataDir = path.join(root, "data");
    const publicDir = path.join(root, "public");
    mkdirSync(dataDir);
    mkdirSync(path.join(publicDir, "journeys", "site"), { recursive: true });
    writeFileSync(path.join(dataDir, "site.json"), JSON.stringify(data));
    for (const f of files) writeFileSync(path.join(publicDir, "journeys", "site", f), "jpg");
    return () => loadJourneys(dataDir, publicDir);
  }

  it("loads a valid journey with defaults filled in", () => {
    const portal = scene("portal");
    const outside = scene("outside", { hotspots: [{ x: 0.5, y: 0.6, to: "portal", label: L("Portal") }] });
    const load = setup(journey([era("old", 1872), era("now", 2024, [outside, portal])]), ["old-a.jpg", "outside.jpg", "portal.jpg"]);
    const j = load().site;
    expect(j.eras.map((e) => e.year)).toEqual([1872, 2024]);
    expect(j.eras[0].circa).toBe(false);
    expect(j.eras[1].scenes[0].focus).toEqual({ x: 0.5, y: 0.5 });
  });

  it("returns nothing when there is no data folder", () => {
    expect(loadJourneys(path.join(tmp(), "missing"), tmp())).toEqual({});
  });

  it.each([
    ["eras out of order", journey([era("now", 2024), era("old", 1872)]), /chronological/],
    ["a hotspot to an unknown scene", journey([era("old", 1872, [scene("a", { hotspots: [{ x: 0.1, y: 0.1, to: "nowhere", label: L("x") }] })]), era("now", 2024)]), /unknown scene "nowhere"/],
    ["a single era", journey([era("now", 2024)]), /eras/],
    ["a missing translation", journey([{ ...era("old", 1872), name: { kk: "a", ru: "b" } }, era("now", 2024)]), /name\.en/],
    ["an era without sources", journey([{ ...era("old", 1872), sources: [] }, era("now", 2024)]), /sources/],
  ])("rejects %s", (_, data, message) => {
    expect(setup(data, ["old-a.jpg", "now-a.jpg", "a.jpg"])).toThrow(message);
  });

  it("names the command to run when a photo was never downloaded", () => {
    const noImage: Record<string, unknown> = scene("a");
    delete noImage.image;
    expect(setup(journey([era("old", 1872, [noImage]), era("now", 2024)]), ["now-a.jpg"])).toThrow(/build-journeys\.mjs site/);
  });

  it("with onError, reports a broken journey and still returns the good ones", () => {
    const errors: string[] = [];
    const dataDir = tmp();
    const publicDir = tmp();
    mkdirSync(path.join(publicDir, "journeys", "site"), { recursive: true });
    writeFileSync(path.join(publicDir, "journeys", "site", "old-a.jpg"), "jpg");
    writeFileSync(path.join(publicDir, "journeys", "site", "now-a.jpg"), "jpg");
    writeFileSync(path.join(dataDir, "site.json"), JSON.stringify(journey([era("old", 1872), era("now", 2024)])));
    writeFileSync(path.join(dataDir, "broken.json"), "{ not json");
    const out = loadJourneys(dataDir, publicDir, (e) => errors.push(e.message));
    expect(Object.keys(out)).toEqual(["site"]);
    expect(errors).toEqual([expect.stringMatching(/^broken\.json: invalid JSON/)]);
  });

  it("rejects a credited photo that is missing on disk", () => {
    expect(setup(journey([era("old", 1872), era("now", 2024)]), ["old-a.jpg"])).toThrow(/missing file public\/journeys\/site\/now-a\.jpg/);
  });
});

describe("committed journeys (data/journeys)", () => {
  it("all load, belong to a demo exhibit and are photographed", () => {
    const journeys = loadJourneys();
    const exhibits = new Set(readdirSync(getSeedDataDir(), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name));
    for (const [id, j] of Object.entries(journeys)) {
      expect(exhibits.has(id), `${id} is not a demo exhibit`).toBe(true);
      for (const e of j.eras) for (const s of e.scenes) expect(s.image.license).not.toMatch(/unknown/i);
    }
  });
});
