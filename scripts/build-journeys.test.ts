import { describe, expect, it } from "vitest";
import { authorOf, cleanDate, FREE_LICENSE, openverseLicense, stripHtml } from "./build-journeys.mjs";

describe("build-journeys licence filter", () => {
  it.each(["Public domain", "CC0", "CC BY 2.0", "CC BY-SA 3.0", "CC BY-SA 4.0", "cc-by-sa-4.0", "CC BY-NC 2.0", "CC BY-NC-SA 4.0"])("accepts %s (non-commercial demo)", (l) => {
    expect(FREE_LICENSE.test(l)).toBe(true);
  });

  it.each(["CC BY-ND 4.0", "CC BY-NC-ND 2.0", "All rights reserved", "unknown", "Fair use"])("rejects %s (no derivatives / not open)", (l) => {
    expect(FREE_LICENSE.test(l)).toBe(false);
  });
});

describe("stripHtml", () => {
  it("turns a Commons Artist field into plain text", () => {
    expect(stripHtml('<a href="//commons.wikimedia.org/wiki/User:X">Sergey&nbsp;Prokudin-Gorsky</a> &amp; co')).toBe("Sergey Prokudin-Gorsky & co");
    expect(stripHtml(undefined)).toBe("");
  });
});

describe("authorOf", () => {
  it("prefers the artist, ignores link-only credits", () => {
    expect(authorOf({ Artist: { value: '<a href="x">Davide Mauro</a>' } })).toBe("Davide Mauro");
    expect(authorOf({ Credit: { value: "https://dl.wdl.org/2468.png Gallery: http://x" } })).toBe("Unknown author");
    expect(authorOf({ Artist: { value: "Unknown authorUnknown author" }, Credit: { value: "Library of Congress" } })).toBe("Library of Congress");
    expect(authorOf({})).toBe("Unknown author");
  });
});

describe("openverseLicense", () => {
  it("maps Openverse codes to the Commons short form", () => {
    expect(openverseLicense("by-nc", "2.0")).toBe("CC BY-NC 2.0");
    expect(openverseLicense("cc0", "1.0")).toBe("CC0");
    expect(openverseLicense("pdm", "1.0")).toBe("Public domain");
    expect(FREE_LICENSE.test(openverseLicense("by-nc-nd", "2.0"))).toBe(false);
  });
});

describe("cleanDate", () => {
  it.each([
    ["between 1865 and 1872date QS:P571,+1850-00-00T00:00:00Z/7,P1319,+1865-00-00T00:00:00Z/9", "1865–1872"],
    ["between circa 1865 and circa 1872date QS:P,+1850", "1865–1872"],
    ["1877date QS:P571,+1877-00-00T00:00:00Z/9", "1877"],
    ["Building: 1390s Image: circa 1879date QS:P,+1879-00-00T00:00:00Z/9", "c. 1879"],
    ["2019-09-19 11:17:56", "2019"],
    ["Taken on 5 October 2018, 13:24:01", "2018"],
  ])("%s → %s", (raw, out) => {
    expect(cleanDate(raw)).toBe(out);
  });

  it("drops upload dates and empty values", () => {
    expect(cleanDate("10 November 2007 (original upload date)")).toBeNull();
    expect(cleanDate("")).toBeNull();
    expect(cleanDate(undefined)).toBeNull();
  });
});
