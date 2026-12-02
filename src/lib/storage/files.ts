import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getUploadsDir } from "@/lib/config/paths";

export class UnsafePathError extends Error {
  constructor(relativePath: string) {
    super(`Refusing to access a path outside the uploads directory: "${relativePath}"`);
    this.name = "UnsafePathError";
  }
}

/** Resolves a stored relative path (e.g. "khilvet/photo.jpg") to an absolute one, rejecting traversal. */
export function resolveUploadPath(relativePath: string, uploadsDir = getUploadsDir()): string {
  const root = path.resolve(uploadsDir);
  const absolute = path.resolve(root, relativePath);
  if (path.isAbsolute(relativePath) || !absolute.startsWith(root + path.sep)) {
    throw new UnsafePathError(relativePath);
  }
  return absolute;
}

/** Writes bytes at a relative path inside the uploads dir and returns that path with "/" separators. */
export function writeUpload(bytes: Uint8Array, relativePath: string, uploadsDir = getUploadsDir()): string {
  const absolute = resolveUploadPath(relativePath, uploadsDir);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, bytes);
  return path.relative(path.resolve(uploadsDir), absolute).split(path.sep).join("/");
}

/** Removes all files of one exhibit (uploads/<id>/). Safe to call when nothing was saved. */
export function removeExhibitUploads(exhibitId: string, uploadsDir = getUploadsDir()): void {
  rmSync(resolveUploadPath(exhibitId, uploadsDir), { recursive: true, force: true });
}
