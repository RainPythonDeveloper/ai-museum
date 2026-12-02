// The kiosk audio guide as a script: what the narrator says at each step of the visit. Not one long
// track: every segment belongs to a moment (an exhibit opens, an era arrives, the visitor walks into a
// spot) and ends by inviting the next interaction. Facts come only from museum data (exhibit texts,
// sourced journey captions); the narrator adds nothing but fixed invitation lines. Pure and
// client-safe, so the player and the /api/kiosk/narration route build exactly the same text.
import type { Exhibit } from "@/lib/exhibits/types";
import { eraFor, textFor } from "@/lib/exhibits/view";
import type { Lang } from "@/lib/i18n/locales";
import type { ReadyJourney } from "@/lib/journey/schema";

export type SegmentKind = "intro" | "era" | "scene" | "invite" | "after-story";

/** One spoken line: `id` is stable (cache key, URL), `text` is what is said and shown as a caption. */
export type NarrationSegment = { id: string; kind: SegmentKind; exhibitId: string; lang: Lang; text: string };

/** A step of the script: a segment, or the exhibit's full story (read by /api/tts, synced to the story sheet). */
export type ScriptStep = { kind: "segment"; segment: NarrationSegment } | { kind: "story"; exhibitId: string };

export type ScriptEvent =
  | { type: "exhibit"; exhibit: Exhibit; hasJourney: boolean }
  | { type: "story"; exhibit: Exhibit; hasJourney: boolean }
  | { type: "era"; journey: ReadyJourney; eraIndex: number }
  | { type: "scene"; journey: ReadyJourney; eraIndex: number; sceneId: string };

type L = Record<Lang, string>;
const say = (l: L, lang: Lang, vars: Record<string, string> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), l[lang]);

/** Fixed invitation lines: the only words not taken from museum data. */
export const LINES = {
  introInvite: {
    kk: "Әңгімені тыңдау үшін «Тарихы» батырмасын ашыңыз.",
    ru: "Откройте «Историю», чтобы услышать рассказ.",
    en: "Open the Story to hear about this place.",
  },
  introInviteJourney: {
    kk: "Әңгімені тыңдау үшін «Тарихы» батырмасын ашыңыз немесе уақыт бойынша саяхатқа шығыңыз.",
    ru: "Откройте «Историю», чтобы услышать рассказ, или отправьтесь в путешествие во времени.",
    en: "Open the Story to hear about this place, or set off on a journey through time.",
  },
  hotspot: {
    kk: "Жақынырақ бару үшін «{label}» жарқыраған нүктесін таңдаңыз.",
    ru: "Выберите светящуюся точку «{label}», чтобы подойти ближе.",
    en: "Choose the glowing point “{label}” to step closer.",
  },
  nextEra: {
    kk: "Уақыт бойынша әрі қарай саяхаттайық: келесі аялдама — {year}.",
    ru: "Отправимся дальше во времени: следующая остановка — {year}.",
    en: "Let’s travel on in time: the next stop is {year}.",
  },
  end: {
    kk: "Саяхат аяқталды. Уақыт шкаласындағы кез келген дәуірге орала аласыз.",
    ru: "Путешествие окончено. Вы можете вернуться к любой эпохе на шкале времени.",
    en: "The journey ends here. You can return to any era on the timeline.",
  },
  afterStoryJourney: {
    kk: "Бұл жердің бұрын қандай болғанын көргіңіз келе ме? Уақыт бойынша саяхатты ашыңыз.",
    ru: "Хотите увидеть, каким это место было раньше? Откройте путешествие во времени.",
    en: "Would you like to see how this place used to look? Open the journey through time.",
  },
  afterStoryChat: {
    kk: "Сұрағыңыз болса, гидтен сұраңыз.",
    ru: "Если остались вопросы, спросите гида.",
    en: "If you have a question, ask the guide.",
  },
} satisfies Record<string, L>;

/** A year as it is spoken, not printed: "ок." and "c." read badly aloud. */
export function spokenYear(year: number, circa: boolean, lang: Lang): string {
  const y = String(Math.abs(year));
  if (lang === "ru") return circa ? `около ${y} года` : `${y} год`;
  if (lang === "kk") return circa ? `шамамен ${y} жыл` : `${y} жыл`;
  return circa ? `around ${y}` : y;
}
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sentence = (s: string) => (/[.!?…»"”]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

// --- Segments -------------------------------------------------------------------------------------

export function introSegment(exhibit: Exhibit, hasJourney: boolean, lang: Lang): NarrationSegment | null {
  const picked = textFor(exhibit, lang);
  if (!picked) return null;
  const era = eraFor(exhibit, lang);
  const head = sentence(era ? `${picked.text.name}, ${era}` : picked.text.name);
  const invite = say(hasJourney ? LINES.introInviteJourney : LINES.introInvite, lang);
  return { id: `intro:${exhibit.id}:${hasJourney ? "j" : "s"}`, kind: "intro", exhibitId: exhibit.id, lang, text: `${head} ${invite}` };
}

export function afterStorySegment(exhibitId: string, hasJourney: boolean, lang: Lang): NarrationSegment {
  return {
    id: `after-story:${exhibitId}:${hasJourney ? "j" : "c"}`,
    kind: "after-story",
    exhibitId,
    lang,
    text: say(hasJourney ? LINES.afterStoryJourney : LINES.afterStoryChat, lang),
  };
}

export function eraSegment(journey: ReadyJourney, eraIndex: number, lang: Lang): NarrationSegment | null {
  const era = journey.eras[eraIndex];
  if (!era) return null;
  const text = `${capitalize(spokenYear(era.year, era.circa, lang))}. ${sentence(era.name[lang])} ${sentence(era.summary[lang])}`;
  return { id: `era:${journey.exhibitId}:${era.id}`, kind: "era", exhibitId: journey.exhibitId, lang, text };
}

export function sceneSegment(journey: ReadyJourney, eraIndex: number, sceneId: string, lang: Lang): NarrationSegment | null {
  const scene = journey.eras[eraIndex]?.scenes.find((s) => s.id === sceneId);
  if (!scene) return null;
  const era = journey.eras[eraIndex];
  return {
    id: `scene:${journey.exhibitId}:${era.id}:${scene.id}`,
    kind: "scene",
    exhibitId: journey.exhibitId,
    lang,
    text: `${sentence(scene.title[lang])} ${sentence(scene.caption[lang])}`,
  };
}

/** What to do next from this scene: walk into a hotspot, travel to the next era, or the journey is over. */
export function inviteSegment(journey: ReadyJourney, eraIndex: number, sceneId: string, lang: Lang): NarrationSegment | null {
  const era = journey.eras[eraIndex];
  const scene = era?.scenes.find((s) => s.id === sceneId);
  if (!era || !scene) return null;
  const next = journey.eras[eraIndex + 1];
  const text = scene.hotspots.length
    ? say(LINES.hotspot, lang, { label: scene.hotspots[0].label[lang] })
    : next
      ? say(LINES.nextEra, lang, { year: spokenYear(next.year, next.circa, lang) })
      : say(LINES.end, lang);
  return { id: `invite:${journey.exhibitId}:${era.id}:${scene.id}`, kind: "invite", exhibitId: journey.exhibitId, lang, text };
}

// --- The script ----------------------------------------------------------------------------------

const seg = (s: NarrationSegment | null): ScriptStep[] => (s ? [{ kind: "segment", segment: s }] : []);

/** The steps the narrator plays when `event` happens. A new event replaces whatever was playing. */
export function scriptFor(event: ScriptEvent, lang: Lang): ScriptStep[] {
  switch (event.type) {
    case "exhibit":
      return seg(introSegment(event.exhibit, event.hasJourney, lang));
    case "story":
      return [{ kind: "story", exhibitId: event.exhibit.id }, ...seg(afterStorySegment(event.exhibit.id, event.hasJourney, lang))];
    case "era": {
      const first = event.journey.eras[event.eraIndex]?.scenes[0];
      if (!first) return [];
      return [
        ...seg(eraSegment(event.journey, event.eraIndex, lang)),
        ...seg(sceneSegment(event.journey, event.eraIndex, first.id, lang)),
        ...seg(inviteSegment(event.journey, event.eraIndex, first.id, lang)),
      ];
    }
    case "scene":
      return [
        ...seg(sceneSegment(event.journey, event.eraIndex, event.sceneId, lang)),
        ...seg(inviteSegment(event.journey, event.eraIndex, event.sceneId, lang)),
      ];
  }
}

// --- Server side: rebuild a segment from its id ---------------------------------------------------

export type SegmentLookup = { exhibit: (id: string) => Exhibit | null; journey: (exhibitId: string) => ReadyJourney | null };

/**
 * The segment an id stands for, rebuilt from museum data (the route never speaks client-sent text,
 * so credits are only spent on the museum's own script). Null for an unknown or malformed id.
 */
export function segmentById(id: string, lang: Lang, data: SegmentLookup): NarrationSegment | null {
  const [kind, exhibitId, a, b] = id.split(":");
  if (!exhibitId || !/^[a-z0-9-]{1,64}$/.test(exhibitId)) return null;
  switch (kind) {
    case "intro": {
      const exhibit = data.exhibit(exhibitId);
      return exhibit && (a === "j" || a === "s") && !b ? introSegment(exhibit, a === "j", lang) : null;
    }
    case "after-story":
      return (a === "j" || a === "c") && !b && data.exhibit(exhibitId) ? afterStorySegment(exhibitId, a === "j", lang) : null;
    case "era":
    case "scene":
    case "invite": {
      const journey = data.journey(exhibitId);
      const eraIndex = journey?.eras.findIndex((e) => e.id === a) ?? -1;
      if (!journey || eraIndex < 0) return null;
      if (kind === "era") return b ? null : eraSegment(journey, eraIndex, lang);
      if (!b) return null;
      return kind === "scene" ? sceneSegment(journey, eraIndex, b, lang) : inviteSegment(journey, eraIndex, b, lang);
    }
    default:
      return null;
  }
}

/**
 * Every segment the kiosk can speak for these exhibits, once per id (used to pre-generate the audio
 * so the narrator works without an ElevenLabs key). Story narration is per exhibit, see `/api/tts`.
 */
export function allSegments(exhibits: readonly Exhibit[], journeys: Record<string, ReadyJourney>, lang: Lang): NarrationSegment[] {
  const out = new Map<string, NarrationSegment>();
  const add = (steps: ScriptStep[]) => steps.forEach((s) => s.kind === "segment" && out.set(s.segment.id, s.segment));
  for (const exhibit of exhibits) {
    const journey = journeys[exhibit.id];
    add(scriptFor({ type: "exhibit", exhibit, hasJourney: Boolean(journey) }, lang));
    add(scriptFor({ type: "story", exhibit, hasJourney: Boolean(journey) }, lang));
    journey?.eras.forEach((era, eraIndex) => {
      add(scriptFor({ type: "era", journey, eraIndex }, lang));
      for (const scene of era.scenes.slice(1)) add(scriptFor({ type: "scene", journey, eraIndex, sceneId: scene.id }, lang));
    });
  }
  return [...out.values()];
}
