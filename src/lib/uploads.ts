import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { UPLOADS_DIR } from "./db";

export class InputError extends Error {
  constructor(public field: string, message: string) {
    super(message);
  }
}

const MB = 1024 * 1024;

type Kind = { ext: string; mime: string };
function sniffImage(buf: Buffer): Kind | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", mime: "image/png" };
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}

/** Validates an uploaded photo by its bytes (not the browser-sent type) and saves it. */
export async function savePhoto(exhibitId: string, file: unknown, name = "photo"): Promise<string> {
  if (!(file instanceof File) || file.size === 0) throw new InputError("photo", "Добавьте фото экспоната");
  if (file.size > 15 * MB) throw new InputError("photo", "Фото больше 15 МБ — уменьшите размер");
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniffImage(buf);
  if (!kind) throw new InputError("photo", "Фото должно быть JPG, PNG или WebP (HEIC пока не поддерживается — сохраните как JPG)");
  const rel = `${exhibitId}/${name}.${kind.ext}`;
  await mkdir(path.join(UPLOADS_DIR, exhibitId), { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, rel), buf);
  return rel;
}

/** Optional 3D model from a LiDAR scan: GLB (web) or USDZ (iOS AR Quick Look). */
export async function saveModel(exhibitId: string, file: unknown): Promise<{ glb?: string; usdz?: string } | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > 60 * MB) throw new InputError("model", "3D-модель больше 60 МБ — экспортируйте с меньшей детализацией");
  const buf = Buffer.from(await file.arrayBuffer());
  let ext: "glb" | "usdz";
  if (buf.toString("ascii", 0, 4) === "glTF") ext = "glb";
  else if (buf[0] === 0x50 && buf[1] === 0x4b && file.name.toLowerCase().endsWith(".usdz")) ext = "usdz";
  else throw new InputError("model", "3D-модель должна быть GLB или USDZ (экспорт из Scaniverse / Reality Composer)");
  const rel = `${exhibitId}/model.${ext}`;
  await mkdir(path.join(UPLOADS_DIR, exhibitId), { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, rel), buf);
  return ext === "glb" ? { glb: rel } : { usdz: rel };
}

export const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  glb: "model/gltf-binary",
  usdz: "model/vnd.usdz+zip",
  mp3: "audio/mpeg",
};
