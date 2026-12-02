/**
 * Duplicate detection by perceptual difference hash (dHash). OpenCV.js shrinks a photo to a 9×8
 * grey thumbnail; each of the 64 bits says whether a pixel is brighter than its right neighbour.
 * Re-shoots of the same object land within a few bits; different objects differ by ~32.
 */

export const DHASH_WIDTH = 9;
export const DHASH_HEIGHT = 8;

/** 64-bit hash as 16 hex chars, from a 9×8 grey thumbnail in row-major order. */
export function dHash(gray: ArrayLike<number>): string {
  if (gray.length !== DHASH_WIDTH * DHASH_HEIGHT) {
    throw new Error(`dHash needs a ${DHASH_WIDTH}×${DHASH_HEIGHT} thumbnail (${DHASH_WIDTH * DHASH_HEIGHT} values), got ${gray.length}`);
  }
  let hex = "";
  let nibble = 0;
  let bits = 0;
  for (let y = 0; y < DHASH_HEIGHT; y++) {
    for (let x = 0; x < DHASH_WIDTH - 1; x++) {
      const i = y * DHASH_WIDTH + x;
      nibble = (nibble << 1) | (gray[i] > gray[i + 1] ? 1 : 0);
      if (++bits === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bits = 0;
      }
    }
  }
  return hex;
}

const HASH_PATTERN = /^[0-9a-f]{16}$/;

export function hammingDistance(a: string, b: string): number {
  if (!HASH_PATTERN.test(a) || !HASH_PATTERN.test(b)) throw new Error("Hashes must be 16 lowercase hex chars");
  let distance = 0;
  for (let i = 0; i < 16; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      distance += x & 1;
      x >>= 1;
    }
  }
  return distance;
}

/** At most this many differing bits (of 64) counts as "probably the same object". */
export const DUPLICATE_MAX_DISTANCE = 10;

export interface HashedExhibit {
  id: string;
  name: string;
  hash: string;
}

export interface DuplicateMatch extends HashedExhibit {
  distance: number;
}

/** Likely duplicates, closest first. */
export function findDuplicates(hash: string, existing: readonly HashedExhibit[], maxDistance = DUPLICATE_MAX_DISTANCE): DuplicateMatch[] {
  return existing
    .map((ex) => ({ ...ex, distance: hammingDistance(hash, ex.hash) }))
    .filter((m) => m.distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance);
}
