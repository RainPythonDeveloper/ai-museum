import { err, ok, type Result } from "@/lib/result";

export const IMAGE_TYPES = ["jpeg", "png", "webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export const IMAGE_EXTENSION: Record<ImageType, string> = { jpeg: "jpg", png: "png", webp: "webp" };

const MB = 1024 * 1024;
export const MAX_PHOTO_BYTES = 15 * MB;

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, i) => bytes[offset + i] === byte);

/** Detects the format from magic bytes, not from the file name or the browser-reported MIME type. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  return null;
}

/** Checks an exhibit photo; the error is shown to the curator as is. */
export function validatePhoto(bytes: Uint8Array): Result<ImageType> {
  if (bytes.length === 0) return err("Добавьте фото экспоната");
  if (bytes.length > MAX_PHOTO_BYTES) return err(`Фото больше ${MAX_PHOTO_BYTES / MB} МБ — уменьшите размер`);
  const type = detectImageType(bytes);
  if (!type) return err("Фото должно быть JPG, PNG или WebP (HEIC пока не поддерживается — сохраните как JPG)");
  return ok(type);
}

export type ModelType = "glb" | "usdz";
export const MAX_MODEL_BYTES = 60 * MB;

/** 3D scan from Scaniverse / Reality Composer: GLB by its magic, USDZ is a zip with a .usdz name. */
export function validateModel(bytes: Uint8Array, fileName: string): Result<ModelType> {
  if (bytes.length > MAX_MODEL_BYTES) {
    return err(`3D-модель больше ${MAX_MODEL_BYTES / MB} МБ — экспортируйте с меньшей детализацией`);
  }
  if (startsWith(bytes, [0x67, 0x6c, 0x54, 0x46])) return ok("glb");
  if (startsWith(bytes, [0x50, 0x4b]) && fileName.toLowerCase().endsWith(".usdz")) return ok("usdz");
  return err("3D-модель должна быть GLB или USDZ (экспорт из Scaniverse / Reality Composer)");
}
