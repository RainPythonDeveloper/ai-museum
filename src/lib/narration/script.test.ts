import { describe, expect, it } from "vitest";
import type { Exhibit } from "@/lib/exhibits/types";
import { loadJourneys } from "@/lib/journey/load";
import { LINES, scriptFor, segmentById, spokenYear, type ScriptStep } from "@/lib/narration/script";

const journey = loadJourneys()["yasawi-mausoleum"];
const text = (lang: "kk" | "ru" | "en", name: string, description: string) => ({ lang, name, description, source: null, origin: "museum" as const, verified: true });
const exhibit: Exhibit = {
  id: "yasawi-mausoleum",
  status: "published",
  category: "monument",
  era: { ru: "XIV–XV вв.", en: "14th–15th c.", kk: "XIV–XV ғғ." },
  inventoryNo: null,
  photo: null,
  photoCredit: null,
  photoLicense: null,
  photoSource: null,
  model: null,
  modelIos: null,
  tourScene: null,
  createdAt: "",
  updatedAt: "",
  texts: { ru: text("ru", "Мавзолей Ходжи Ахмеда Ясави", "Мавзолей в Туркестане."), en: text("en", "Mausoleum of Khoja Ahmed Yasawi", "A mausoleum.") },
};
const texts = (steps: ScriptStep[]) => steps.map((s) => (s.kind === "segment" ? s.segment.text : `[story ${s.exhibitId}]`));
const lookup = { exhibit: (id: string) => (id === exhibit.id ? exhibit : null), journey: (id: string) => (id === journey.exhibitId ? journey : null) };

describe("spokenYear", () => {
  it("speaks approximate years in words, not abbreviations", () => {
    expect(spokenYear(1872, true, "ru")).toBe("около 1872 года");
    expect(spokenYear(2019, false, "ru")).toBe("2019 год");
    expect(spokenYear(1872, true, "en")).toBe("around 1872");
    expect(spokenYear(1872, true, "kk")).toBe("шамамен 1872 жыл");
  });
});

describe("scriptFor", () => {
  it("opening an exhibit introduces it and invites to the story (and the journey when there is one)", () => {
    const [line] = texts(scriptFor({ type: "exhibit", exhibit, hasJourney: true }, "ru"));
    expect(line).toBe(`Мавзолей Ходжи Ахмеда Ясави, XIV–XV вв. ${LINES.introInviteJourney.ru}`);
    expect(texts(scriptFor({ type: "exhibit", exhibit, hasJourney: false }, "en"))[0]).toContain(LINES.introInvite.en);
  });

  it("the story plays the exhibit's own narration, then invites onward", () => {
    expect(texts(scriptFor({ type: "story", exhibit, hasJourney: true }, "ru"))).toEqual(["[story yasawi-mausoleum]", LINES.afterStoryJourney.ru]);
    expect(texts(scriptFor({ type: "story", exhibit, hasJourney: false }, "ru"))[1]).toBe(LINES.afterStoryChat.ru);
  });

  it("arriving in an era: year and era, the first scene, then an invitation to its first hotspot", () => {
    const era = journey.eras[0];
    const scene = era.scenes[0];
    const steps = texts(scriptFor({ type: "era", journey, eraIndex: 0 }, "ru"));
    expect(steps).toHaveLength(3);
    expect(steps[0].startsWith("Около 1872 года.")).toBe(true);
    expect(steps[0]).toContain(era.name.ru);
    expect(steps[1]).toContain(scene.caption.ru);
    expect(steps[2]).toBe(LINES.hotspot.ru.replace("{label}", scene.hotspots[0].label.ru));
  });

  it("a scene without hotspots points to the next era, and the last one ends the journey", () => {
    const last = journey.eras.length - 1;
    const lastScene = journey.eras[last].scenes.find((s) => s.hotspots.length === 0)!;
    const end = texts(scriptFor({ type: "scene", journey, eraIndex: last, sceneId: lastScene.id }, "en"));
    expect(end.at(-1)).toBe(LINES.end.en);
    const lone = journey.eras.findIndex((e, i) => i < last && e.scenes.length === 1 && e.scenes[0].hotspots.length === 0);
    const next = journey.eras[lone + 1];
    const invite = texts(scriptFor({ type: "era", journey, eraIndex: lone }, "en")).at(-1);
    expect(invite).toBe(LINES.nextEra.en.replace("{year}", spokenYear(next.year, next.circa, "en")));
  });

  it("all three languages produce text for every era (no empty lines)", () => {
    for (const lang of ["kk", "ru", "en"] as const) {
      journey.eras.forEach((_, i) => {
        for (const line of texts(scriptFor({ type: "era", journey, eraIndex: i }, lang))) expect(line.trim().length).toBeGreaterThan(10);
      });
    }
  });
});

describe("segmentById", () => {
  it("rebuilds exactly the segment the client played, from museum data", () => {
    for (const step of [...scriptFor({ type: "era", journey, eraIndex: 1 }, "kk"), ...scriptFor({ type: "exhibit", exhibit, hasJourney: true }, "kk")]) {
      if (step.kind !== "segment") continue;
      expect(segmentById(step.segment.id, "kk", lookup)).toEqual(step.segment);
    }
  });

  it.each(["", "era", "era:yasawi-mausoleum", "era:yasawi-mausoleum:nope", "scene:yasawi-mausoleum:today", "intro:yasawi-mausoleum:x", "intro:unknown:j", "era:../etc:x", "hack:yasawi-mausoleum:today"])(
    "rejects %s",
    (id) => {
      expect(segmentById(id, "ru", lookup)).toBeNull();
    },
  );
});

describe("allSegments", () => {
  it("lists every line of the script once, including every scene of every era", async () => {
    const { allSegments } = await import("@/lib/narration/script");
    const segments = allSegments([exhibit], { [journey.exhibitId]: journey }, "ru");
    const ids = segments.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const era of journey.eras) {
      expect(ids).toContain(`era:${journey.exhibitId}:${era.id}`);
      for (const scene of era.scenes) expect(ids).toContain(`scene:${journey.exhibitId}:${era.id}:${scene.id}`);
    }
    expect(ids).toContain(`intro:${exhibit.id}:j`);
    expect(ids).toContain(`after-story:${exhibit.id}:j`);
    for (const s of segments) expect(segmentById(s.id, "ru", lookup)).toEqual(s);
  });
});
