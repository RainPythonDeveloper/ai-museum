import { getPublicBaseUrl } from "@/lib/config/env";
import { isExhibitId } from "@/lib/exhibits/id";

/** Route of the visitor card. Keep in sync with src/app/e/[id]. */
export function exhibitPath(id: string): string {
  if (!isExhibitId(id)) throw new Error(`Invalid exhibit id "${id}"`);
  return `/e/${id}`;
}

/** Absolute URL encoded in the exhibit's QR code. */
export function exhibitUrl(id: string, baseUrl: string = getPublicBaseUrl()): string {
  return `${baseUrl.replace(/\/+$/, "")}${exhibitPath(id)}`;
}
