/** Public URLs and content types for files served by src/app/media/[...path]. Safe to import in client code. */

export const mediaUrl = (relativePath: string | null): string | null => (relativePath ? `/media/${relativePath}` : null);

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  glb: "model/gltf-binary",
  usdz: "model/vnd.usdz+zip",
  mp3: "audio/mpeg",
};

export function contentTypeFor(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION[extension] ?? "application/octet-stream";
}
