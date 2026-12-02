import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { InputError } from "@/lib/errors";
import { saveModel, savePhoto } from "@/lib/storage/uploads";
import { FAKE_FILES, useTempDir } from "@/test/helpers";

const file = (bytes: Uint8Array<ArrayBuffer>, name: string) => new File([bytes], name);

describe("savePhoto", () => {
  const tempDir = useTempDir();

  it("saves under uploads/<id>/photo.<real extension>, ignoring the uploaded name", async () => {
    const dir = tempDir();
    expect(await savePhoto("abc", file(FAKE_FILES.png, "IMG_0001.JPG"), dir)).toBe("abc/photo.png");
    expect(new Uint8Array(readFileSync(path.join(dir, "abc/photo.png")))).toEqual(FAKE_FILES.png);
  });

  it.each([
    ["no file", null, /Добавьте фото/],
    ["a text field instead of a file", "photo.jpg", /Добавьте фото/],
    ["an empty file", file(new Uint8Array(), "a.jpg"), /Добавьте фото/],
    ["a GIF renamed to .jpg", file(FAKE_FILES.gif, "a.jpg"), /JPG, PNG или WebP/],
  ])("rejects %s with a field error", async (_label, value, message) => {
    const error = await savePhoto("abc", value, tempDir()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InputError);
    expect(error).toMatchObject({ field: "photo", message: expect.stringMatching(message) });
  });
});

describe("saveModel", () => {
  const tempDir = useTempDir();

  it("is optional", async () => {
    expect(await saveModel("abc", null, tempDir())).toBeNull();
  });

  it("saves GLB and USDZ scans", async () => {
    const dir = tempDir();
    expect(await saveModel("abc", file(FAKE_FILES.glb, "scan.glb"), dir)).toEqual({ glb: "abc/model.glb" });
    expect(await saveModel("abc", file(FAKE_FILES.zip, "scan.usdz"), dir)).toEqual({ usdz: "abc/model.usdz" });
  });

  it("rejects other files with a field error", async () => {
    const error = await saveModel("abc", file(FAKE_FILES.jpeg, "scan.glb"), tempDir()).catch((e: unknown) => e);
    expect(error).toMatchObject({ field: "model", message: expect.stringMatching(/GLB или USDZ/) });
  });
});
