import { randomInt } from "node:crypto";

/** Lowercase letters, digits and dashes; 3–64 chars. Covers generated ids and seed slugs. */
export const EXHIBIT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,63}$/;

/** No 0/o, 1/l/i: ids stay readable when printed under a QR code. */
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

export function newExhibitId(length = 8): string {
  let id = "";
  for (let i = 0; i < length; i++) id += ALPHABET[randomInt(ALPHABET.length)];
  return id;
}

export function isExhibitId(value: unknown): value is string {
  return typeof value === "string" && EXHIBIT_ID_PATTERN.test(value);
}
