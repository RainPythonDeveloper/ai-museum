import "server-only";
import { getUploadsDir } from "@/lib/config/paths";
import { InputError } from "@/lib/errors";
import { writeUpload } from "@/lib/storage/files";
import { IMAGE_EXTENSION, validateModel, validatePhoto } from "@/lib/storage/image-type";

const isFile = (value: unknown): value is File => value instanceof File && value.size > 0;

/** Validates the uploaded photo by its bytes and saves it as uploads/<id>/<name>.<ext>. Throws InputError. */
export async function savePhoto(exhibitId: string, file: unknown, uploadsDir = getUploadsDir(), name = "photo"): Promise<string> {
  if (!isFile(file)) throw new InputError("photo", "Добавьте фото экспоната");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = validatePhoto(bytes);
  if (!checked.ok) throw new InputError("photo", checked.error);
  return writeUpload(bytes, `${exhibitId}/${name}.${IMAGE_EXTENSION[checked.value]}`, uploadsDir);
}

/** Optional LiDAR scan. Returns null when no file was sent. Throws InputError for a bad file. */
export async function saveModel(
  exhibitId: string,
  file: unknown,
  uploadsDir = getUploadsDir(),
): Promise<{ glb?: string; usdz?: string } | null> {
  if (!isFile(file)) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = validateModel(bytes, file.name);
  if (!checked.ok) throw new InputError("model", checked.error);
  const saved = writeUpload(bytes, `${exhibitId}/model.${checked.value}`, uploadsDir);
  return checked.value === "glb" ? { glb: saved } : { usdz: saved };
}
