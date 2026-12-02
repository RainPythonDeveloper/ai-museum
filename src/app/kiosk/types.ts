import type { Lang } from "@/lib/i18n";

/** Minimal exhibit data the kiosk client needs (all languages, so switching needs no reload). */
export type KioskExhibit = {
  id: string;
  photo: string | null;
  photoCredit: string | null;
  era: Partial<Record<Lang, string>> | null;
  texts: Partial<Record<Lang, { name: string; description: string; machine: boolean }>>;
};
