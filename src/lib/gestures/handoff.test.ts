import { describe, expect, it } from "vitest";
import { handoffUrl, isLocalOnly } from "@/lib/gestures/handoff";

describe("phone handoff URL", () => {
  it("opens the visitor card in the kiosk language", () => {
    expect(handoffUrl("https://museum.kz/", "yasawi-mausoleum", "kk")).toBe("https://museum.kz/e/yasawi-mausoleum?lang=kk");
    expect(handoffUrl("http://192.168.1.5:3000", "khilvet", "en")).toBe("http://192.168.1.5:3000/e/khilvet?lang=en");
  });

  it("escapes odd ids instead of breaking the path", () => {
    expect(handoffUrl("https://m.kz", "a/b", "ru")).toBe("https://m.kz/e/a%2Fb?lang=ru");
  });

  it("detects base URLs a phone cannot reach", () => {
    expect(isLocalOnly("http://localhost:3000")).toBe(true);
    expect(isLocalOnly("http://127.0.0.1:3000")).toBe(true);
    expect(isLocalOnly("not a url")).toBe(true);
    expect(isLocalOnly("http://192.168.1.5:3000")).toBe(false);
    expect(isLocalOnly("https://museum.kz")).toBe(false);
  });
});
