import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { removeExhibitUploads, resolveUploadPath, UnsafePathError, writeUpload } from "@/lib/storage/files";
import { FAKE_FILES, useTempDir } from "@/test/helpers";

describe("uploads directory", () => {
  const tempDir = useTempDir();

  it("writes at a relative path and returns it with / separators", () => {
    const dir = tempDir();
    expect(writeUpload(FAKE_FILES.png, "abc/photo.png", dir)).toBe("abc/photo.png");
    expect(new Uint8Array(readFileSync(path.join(dir, "abc/photo.png")))).toEqual(FAKE_FILES.png);
  });

  it("normalizes harmless segments", () => {
    expect(writeUpload(FAKE_FILES.png, "abc/./x/../photo.png", tempDir())).toBe("abc/photo.png");
  });

  it.each(["../escape.jpg", "abc/../../escape.jpg", "/etc/passwd", "", "."])("refuses unsafe path %j", (relative) => {
    const dir = tempDir();
    expect(() => resolveUploadPath(relative, dir)).toThrow(UnsafePathError);
    expect(() => writeUpload(FAKE_FILES.png, relative, dir)).toThrow(UnsafePathError);
    expect(existsSync(path.join(dir, "..", "escape.jpg"))).toBe(false);
  });

  it("removes one exhibit's folder and tolerates a missing one", () => {
    const dir = tempDir();
    writeUpload(FAKE_FILES.png, "abc/photo.png", dir);
    writeUpload(FAKE_FILES.png, "keep/photo.png", dir);
    removeExhibitUploads("abc", dir);
    removeExhibitUploads("never-saved", dir);
    expect(existsSync(path.join(dir, "abc"))).toBe(false);
    expect(existsSync(path.join(dir, "keep/photo.png"))).toBe(true);
    expect(() => removeExhibitUploads("..", dir)).toThrow(UnsafePathError);
  });
});
