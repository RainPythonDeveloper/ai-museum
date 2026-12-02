import { describe, expect, it } from "vitest";
import { contentTypeFor, mediaUrl } from "@/lib/storage/media";

describe("media", () => {
  it("builds /media URLs", () => {
    expect(mediaUrl("khilvet/photo.jpg")).toBe("/media/khilvet/photo.jpg");
    expect(mediaUrl(null)).toBeNull();
  });

  it.each([
    ["a/photo.JPG", "image/jpeg"],
    ["a/model.glb", "model/gltf-binary"],
    ["a/model.usdz", "model/vnd.usdz+zip"],
    ["a/story.mp3", "audio/mpeg"],
    ["a/notes.txt", "application/octet-stream"],
    ["noextension", "application/octet-stream"],
  ])("%s → %s", (name, type) => {
    expect(contentTypeFor(name)).toBe(type);
  });
});
