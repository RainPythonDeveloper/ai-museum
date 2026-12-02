/** Browser-only conversions between files, URLs, RGBA pixels and blobs for the OpenCV steps. */
import { analysisScale } from "@/lib/cv/quality";
import type { RgbaImage } from "@/lib/cv/opencv-ops";

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Браузер не поддерживает canvas");
  return [c, ctx];
}

/** Decodes an image (EXIF rotation applied) and scales it so the longest side is at most `maxSide`. */
export async function blobToImageData(blob: Blob, maxSide: number): Promise<ImageData> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Не удалось открыть фото. Нужен JPG, PNG или WebP (HEIC сохраните как JPG).");
  }
  const scale = analysisScale(bitmap.width, bitmap.height, maxSide);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const [, ctx] = canvas(width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return ctx.getImageData(0, 0, width, height);
}

export async function urlToImageData(url: string, maxSide: number): Promise<ImageData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return blobToImageData(await res.blob(), maxSide);
}

export function rgbaToBlob(image: RgbaImage, type: "image/png" | "image/jpeg" = "image/png", quality = 0.9): Promise<Blob> {
  const [c, ctx] = canvas(image.width, image.height);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  return new Promise((resolve, reject) =>
    c.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Не удалось сохранить изображение"))), type, quality),
  );
}
