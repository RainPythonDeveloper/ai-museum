import type { Lang, Localized } from "@/lib/i18n/locales";

export const EXHIBIT_STATUSES = ["draft", "published"] as const;
export type ExhibitStatus = (typeof EXHIBIT_STATUSES)[number];

/** Where a text came from. Only museum and curator texts are authoritative; the rest is labelled in the UI. */
export const TEXT_ORIGINS = ["museum", "wikipedia", "curator", "machine_translation"] as const;
export type TextOrigin = (typeof TEXT_ORIGINS)[number];

/** Home-page sections. "monument": architecture and heritage sites; "batyr": historical heroes. */
export const EXHIBIT_CATEGORIES = ["monument", "batyr", "nature", "artifact"] as const;
export type ExhibitCategory = (typeof EXHIBIT_CATEGORIES)[number];

export interface ExhibitText {
  lang: Lang;
  name: string;
  /** Historical description. The AI guide may state facts only from this text. */
  description: string;
  /** URL of the source text, if any. */
  source: string | null;
  origin: TextOrigin;
  /** False for machine translations a curator has not checked yet. */
  verified: boolean;
}

export interface Exhibit {
  /** URL-safe id used in /e/[id] and in the QR code. */
  id: string;
  status: ExhibitStatus;
  category: ExhibitCategory;
  era: Localized | null;
  inventoryNo: string | null;
  /** Paths relative to the uploads dir, e.g. "khilvet/photo.jpg". */
  photo: string | null;
  photoCredit: string | null;
  photoLicense: string | null;
  photoSource: string | null;
  /** 3D scan: GLB for the web, USDZ for iOS AR Quick Look. */
  model: string | null;
  modelIos: string | null;
  /** Scene name in the Mir3d 360° tour. */
  tourScene: string | null;
  createdAt: string;
  updatedAt: string;
  texts: Localized<ExhibitText>;
}

export type NewExhibitText = Omit<ExhibitText, "source"> & { source?: string | null };

/** Everything needed to insert an exhibit; optional media fields default to null. */
export interface NewExhibit {
  id: string;
  status: ExhibitStatus;
  /** Defaults to "monument". */
  category?: ExhibitCategory;
  era: Localized | null;
  inventoryNo: string | null;
  photo: string | null;
  photoCredit?: string | null;
  photoLicense?: string | null;
  photoSource?: string | null;
  model?: string | null;
  modelIos?: string | null;
  tourScene?: string | null;
  texts: NewExhibitText[];
}
