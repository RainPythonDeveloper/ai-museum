import { describe, expect, it } from "vitest";
import { exhibitPath, exhibitUrl } from "@/lib/qr/exhibit-url";

describe("exhibit QR URL", () => {
  it("points to the visitor card", () => {
    expect(exhibitPath("golden-man")).toBe("/e/golden-man");
    expect(exhibitUrl("golden-man", "http://192.168.1.50:3000")).toBe("http://192.168.1.50:3000/e/golden-man");
  });

  it("tolerates a trailing slash in the base URL", () => {
    expect(exhibitUrl("abc", "https://museum.kz/")).toBe("https://museum.kz/e/abc");
  });

  it("refuses ids that could break or redirect the URL", () => {
    expect(() => exhibitPath("../admin")).toThrow(/Invalid exhibit id/);
    expect(() => exhibitUrl("a?b=c", "https://museum.kz")).toThrow(/Invalid exhibit id/);
  });
});
