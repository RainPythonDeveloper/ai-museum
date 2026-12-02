import type { Lang } from "@/lib/i18n/locales";

export interface ModelCredit {
  /** What the model actually shows, in plain words. Never claims to be the exhibit when it is not. */
  caption: Record<Lang, string>;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
}

/**
 * Credits for the 3D models shipped with the demo exhibits (data/exhibits/<id>/), by exhibit id.
 * Curator-uploaded scans have no entry: they are the museum's own.
 */
export const MODEL_CREDITS: Record<string, ModelCredit> = {
  "golden-man": {
    caption: {
      kk: "Сақ дәуірінің темір қанжары (акинак), Темірші, Орталық Қазақстан. Ғылыми мақаладағы суреттер бойынша жасалған 3D-реконструкция; Есік Алтын адамының заты емес.",
      ru: "Железный кинжал (акинак) сакского времени, Темирши, Центральный Казахстан. 3D-реконструкция по изображениям из научной статьи; не предмет из кургана Иссык.",
      en: "Saka-period iron dagger (akinakes) from Temirshi, Central Kazakhstan. A 3D reconstruction from images in a research article; not an object from the Issyk kurgan.",
    },
    author: "Mikhail Antonov (xeofox)",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    source:
      "https://sketchfab.com/3d-models/scythian-dagger-172ab486c9f1444d99133d04d8ed839e",
  },
};
