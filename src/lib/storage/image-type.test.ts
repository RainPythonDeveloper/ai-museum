import { describe, expect, it } from "vitest";
import { detectImageType, MAX_MODEL_BYTES, MAX_PHOTO_BYTES, validateModel, validatePhoto } from "@/lib/storage/image-type";
import { FAKE_FILES } from "@/test/helpers";

describe("detectImageType", () => {
  it.each(["jpeg", "png", "webp"] as const)("detects %s by magic bytes", (type) => {
    expect(detectImageType(FAKE_FILES[type])).toBe(type);
  });

  it("rejects other formats regardless of name", () => {
    expect(detectImageType(FAKE_FILES.gif)).toBeNull();
    expect(detectImageType(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
    expect(detectImageType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]))).toBeNull(); // RIFF AVI
  });
});

describe("validatePhoto", () => {
  it("returns the type for a valid image", () => {
    expect(validatePhoto(FAKE_FILES.png)).toEqual({ ok: true, value: "png" });
  });

  it("explains empty, oversized and unsupported files", () => {
    expect(validatePhoto(new Uint8Array())).toMatchObject({ ok: false, error: "Добавьте фото экспоната" });
    const big = new Uint8Array(MAX_PHOTO_BYTES + 1);
    big.set(FAKE_FILES.jpeg);
    expect(validatePhoto(big)).toMatchObject({ ok: false, error: expect.stringMatching(/15 МБ/) });
    expect(validatePhoto(new TextEncoder().encode("ftypheic"))).toMatchObject({ ok: false, error: expect.stringMatching(/HEIC/) });
  });
});

describe("validateModel", () => {
  it("accepts GLB by magic bytes and USDZ by zip magic plus extension", () => {
    expect(validateModel(FAKE_FILES.glb, "scan.bin")).toEqual({ ok: true, value: "glb" });
    expect(validateModel(FAKE_FILES.zip, "Scan.USDZ")).toEqual({ ok: true, value: "usdz" });
  });

  it("rejects a plain zip, other files and oversized scans", () => {
    expect(validateModel(FAKE_FILES.zip, "archive.zip")).toMatchObject({ ok: false, error: expect.stringMatching(/GLB или USDZ/) });
    expect(validateModel(FAKE_FILES.jpeg, "scan.glb").ok).toBe(false);
    const big = new Uint8Array(MAX_MODEL_BYTES + 1);
    big.set(FAKE_FILES.glb);
    expect(validateModel(big, "scan.glb")).toMatchObject({ ok: false, error: expect.stringMatching(/60 МБ/) });
  });
});
