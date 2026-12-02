// "Journey through time" for the kiosk: per exhibit, a sequence of eras, each with photos of the
// place as it looked then. Authored in data/journeys/<exhibitId>.json; photo credits are filled in by
// scripts/build-journeys.mjs from the Wikimedia Commons API, never typed by hand.
import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9-]+$/, "lowercase letters, digits and dashes");
const localized = z.object({ kk: z.string().trim().min(1), ru: z.string().trim().min(1), en: z.string().trim().min(1) });
const unit = z.number().min(0).max(1);

export const hotspotSchema = z.object({
  /** Position on the photo, 0..1 from the top-left corner. */
  x: unit,
  y: unit,
  /** Scene id in the same era that this spot "walks into". */
  to: slug,
  label: localized,
});

export const journeyImageSchema = z.object({
  src: z.string().startsWith("/journeys/"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  author: z.string().min(1),
  license: z.string().min(1),
  licenseUrl: z.string().url().nullable(),
  source: z.string().url(),
  date: z.string().nullable(),
  /** Where the photo comes from, shown in the credit line. */
  provider: z.string().min(1).default("Wikimedia Commons"),
  /** Which source the photo was downloaded from ("commons:<file>" / "openverse:<id>"); lets the script skip fresh photos. */
  origin: z.string().optional(),
});

export const sceneSchema = z.object({
  id: slug,
  /** The photo: a Commons file name without "File:", or an Openverse image id (Flickr and other open archives). */
  commonsFile: z.string().min(1).optional(),
  openverseId: z.string().uuid().optional(),
  title: localized,
  /** Only facts stated by the Commons file page or the exhibit's own description. */
  caption: localized,
  /** Point of interest the camera drifts towards (Ken Burns), 0..1. */
  focus: z.object({ x: unit, y: unit }).default({ x: 0.5, y: 0.5 }),
  hotspots: z.array(hotspotSchema).default([]),
  image: journeyImageSchema.optional(),
});

export const eraSchema = z.object({
  id: slug,
  year: z.number().int().min(-3000).max(2100),
  /** The year is approximate (shown as "c. 1910"). */
  circa: z.boolean().default(false),
  name: localized,
  /** One or two sentences; every fact must be in one of `sources`. */
  summary: localized,
  /** Wikipedia articles / Commons pages the era name and summary are taken from. */
  sources: z.array(z.string().url()).min(1),
  scenes: z.array(sceneSchema).min(1),
});

export const journeySchema = z
  .object({
    exhibitId: slug,
    /** Captions are written by an AI from the cited sources; the kiosk labels them so. */
    captionsBy: z.literal("ai"),
    eras: z.array(eraSchema).min(2),
  })
  .superRefine((j, ctx) => {
    j.eras.forEach((era, i) => {
      era.scenes.forEach((scene, k) => {
        if (Boolean(scene.commonsFile) === Boolean(scene.openverseId)) {
          ctx.addIssue({ code: "custom", path: ["eras", i, "scenes", k], message: "set exactly one of commonsFile or openverseId" });
        }
      });
      if (i > 0 && era.year < j.eras[i - 1].year) {
        ctx.addIssue({ code: "custom", path: ["eras", i, "year"], message: "eras must be in chronological order" });
      }
      const ids = new Set(era.scenes.map((s) => s.id));
      if (ids.size !== era.scenes.length) ctx.addIssue({ code: "custom", path: ["eras", i, "scenes"], message: "scene ids must be unique" });
      era.scenes.forEach((scene, k) =>
        scene.hotspots.forEach((h, m) => {
          if (!ids.has(h.to) || h.to === scene.id) {
            ctx.addIssue({ code: "custom", path: ["eras", i, "scenes", k, "hotspots", m, "to"], message: `unknown scene "${h.to}"` });
          }
        }),
      );
    });
    if (new Set(j.eras.map((e) => e.id)).size !== j.eras.length) ctx.addIssue({ code: "custom", path: ["eras"], message: "era ids must be unique" });
  });

export type Journey = z.infer<typeof journeySchema>;
export type Era = Journey["eras"][number];
export type Scene = Era["scenes"][number];
export type JourneyImage = z.infer<typeof journeyImageSchema>;
/** A scene ready to show: its photo has been downloaded and credited. */
export type ReadyScene = Scene & { image: JourneyImage };
export type ReadyEra = Omit<Era, "scenes"> & { scenes: ReadyScene[] };
export type ReadyJourney = Omit<Journey, "eras"> & { eras: ReadyEra[] };
