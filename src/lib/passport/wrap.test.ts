import { describe, expect, it } from "vitest";
import { wrapLines } from "@/lib/passport/wrap";

const mono = (s: string) => s.length; // one unit per character

describe("wrapLines", () => {
  it("returns nothing for blank text", () => {
    expect(wrapLines("   ", 10, mono)).toEqual([]);
  });

  it("keeps a short line as is", () => {
    expect(wrapLines("Хильвет", 10, mono)).toEqual(["Хильвет"]);
  });

  it("wraps Kazakh words onto a second line", () => {
    expect(wrapLines("Қожа Ахмет Ясауи кесенесі", 16, mono)).toEqual(["Қожа Ахмет Ясауи", "кесенесі"]);
  });

  it("ellipsizes what does not fit in the last allowed line", () => {
    const lines = wrapLines("Рабиға Сұлтан Бегім кесенесі мен тағы басқа сөздер", 14, mono, 2);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe("Рабиға Сұлтан");
    expect(lines[1].endsWith("…")).toBe(true);
    expect(lines[1].length).toBeLessThanOrEqual(14);
  });

  it("cuts a single word longer than the width", () => {
    expect(wrapLines("Superlongwordwithoutspaces", 8, mono)).toEqual(["Superlo…"]);
  });
});
