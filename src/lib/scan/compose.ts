/**
 * Builds the exhibit description from the reviewed card fields. The schema keeps one free text per
 * language, and the AI guide may only state facts from that text, so material, dimensions and the
 * suggestions the curator accepted go into it as labelled lines. Client-safe and pure.
 */
import type { Lang } from "@/lib/i18n/locales";

export interface ReviewedCard {
  description: string;
  material: string;
  dimensions: string;
  /** AI suggestions the curator explicitly accepted. */
  acceptedObjectType: string | null;
  acceptedTags: string[];
}

const LABELS: Record<Lang, { material: string; dimensions: string; objectType: string; tags: string }> = {
  ru: { material: "Материал", dimensions: "Размеры", objectType: "Тип предмета", tags: "Ключевые слова" },
  kk: { material: "Материалы", dimensions: "Өлшемдері", objectType: "Заттың түрі", tags: "Кілт сөздер" },
  en: { material: "Material", dimensions: "Dimensions", objectType: "Object type", tags: "Keywords" },
};

const sentence = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);

export function composeDescription(card: ReviewedCard, lang: Lang): string {
  const l = LABELS[lang];
  const lines = [
    card.acceptedObjectType?.trim() && `${l.objectType}: ${card.acceptedObjectType.trim()}`,
    card.material.trim() && `${l.material}: ${card.material.trim()}`,
    card.dimensions.trim() && `${l.dimensions}: ${card.dimensions.trim()}`,
    card.acceptedTags.length > 0 && `${l.tags}: ${card.acceptedTags.join(", ")}`,
  ].filter((line): line is string => Boolean(line));
  const body = card.description.trim();
  const facts = lines.map(sentence).join("\n");
  return [body, facts].filter(Boolean).join("\n\n");
}
