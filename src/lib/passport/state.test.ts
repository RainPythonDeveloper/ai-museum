import { describe, expect, it } from "vitest";
import {
  EMPTY_PASSPORT,
  MAX_STAMPS,
  PASSPORT_VERSION,
  addStamp,
  completedAt,
  hasStamp,
  isComplete,
  nextUncollected,
  parsePassport,
  progressOf,
  serializePassport,
} from "@/lib/passport/state";

const IDS = ["yasawi-mausoleum", "rabia-sultan-begim", "khilvet", "eastern-bath", "gauhar-ana"];
const T1 = new Date("2026-12-02T09:00:00.000Z");
const T2 = new Date("2026-12-02T10:30:00.000Z");

describe("parsePassport", () => {
  it("treats a missing or blank value as an empty, writable passport", () => {
    expect(parsePassport(null)).toEqual({ state: EMPTY_PASSPORT, writable: true, issue: null });
    expect(parsePassport("   ")).toEqual({ state: EMPTY_PASSPORT, writable: true, issue: null });
  });

  it("recovers from corrupt JSON with an empty passport it may overwrite", () => {
    expect(parsePassport("{not json")).toEqual({ state: EMPTY_PASSPORT, writable: true, issue: "corrupt" });
  });

  it.each([
    ["an array", "[1,2]"],
    ["a string", '"hello"'],
    ["null", "null"],
    ["no version", '{"stamps":{}}'],
    ["a string version", '{"v":"1","stamps":{}}'],
    ["a fractional version", '{"v":1.5,"stamps":{}}'],
    ["version 0", '{"v":0,"stamps":{}}'],
    ["stamps as an array", '{"v":1,"stamps":["khilvet"]}'],
    ["missing stamps", '{"v":1}'],
  ])("rejects %s as invalid", (_, raw) => {
    expect(parsePassport(raw)).toEqual({ state: EMPTY_PASSPORT, writable: true, issue: "invalid" });
  });

  it("does not overwrite a value written by a newer version", () => {
    const raw = JSON.stringify({ v: PASSPORT_VERSION + 1, stamps: { khilvet: T1.toISOString() } });
    expect(parsePassport(raw)).toEqual({ state: EMPTY_PASSPORT, writable: false, issue: "future-version" });
  });

  it("keeps valid stamps and drops malformed ids and times", () => {
    const raw = JSON.stringify({
      v: 1,
      stamps: {
        khilvet: "2026-12-02T09:00:00Z",
        "Bad Id": T1.toISOString(),
        "../etc": T1.toISOString(),
        ab: T1.toISOString(),
        "eastern-bath": "yesterday",
        "gauhar-ana": 12345,
      },
    });
    const parsed = parsePassport(raw);
    expect(parsed.issue).toBeNull();
    expect(parsed.state.stamps).toEqual({ khilvet: "2026-12-02T09:00:00.000Z" });
  });

  it("keeps stamps of ids that are not (or no longer) published", () => {
    const raw = JSON.stringify({ v: 1, stamps: { "old-exhibit": T1.toISOString() } });
    expect(hasStamp(parsePassport(raw).state, "old-exhibit")).toBe(true);
  });

  it("caps the number of stamps read from a tampered value", () => {
    const stamps = Object.fromEntries(Array.from({ length: MAX_STAMPS + 20 }, (_, i) => [`ex-${i}`, T1.toISOString()]));
    expect(Object.keys(parsePassport(JSON.stringify({ v: 1, stamps })).state.stamps)).toHaveLength(MAX_STAMPS);
  });

  it("round-trips through serializePassport", () => {
    const state = addStamp(addStamp(EMPTY_PASSPORT, "khilvet", T1), "eastern-bath", T2);
    const raw = serializePassport(state);
    expect(JSON.parse(raw)).toEqual({ v: PASSPORT_VERSION, stamps: { "eastern-bath": T2.toISOString(), khilvet: T1.toISOString() } });
    expect(parsePassport(raw)).toEqual({ state, writable: true, issue: null });
  });
});

describe("addStamp", () => {
  it("records the first visit time", () => {
    const state = addStamp(EMPTY_PASSPORT, "khilvet", T1);
    expect(state.stamps).toEqual({ khilvet: T1.toISOString() });
    expect(EMPTY_PASSPORT.stamps).toEqual({});
  });

  it("keeps the first time on a repeat visit and returns the same object", () => {
    const first = addStamp(EMPTY_PASSPORT, "khilvet", T1);
    expect(addStamp(first, "khilvet", T2)).toBe(first);
  });

  it("ignores an invalid id", () => {
    expect(addStamp(EMPTY_PASSPORT, "<script>", T1)).toBe(EMPTY_PASSPORT);
  });

  it("stops at MAX_STAMPS", () => {
    const stamps = Object.fromEntries(Array.from({ length: MAX_STAMPS }, (_, i) => [`ex-${i}`, T1.toISOString()]));
    const full = { stamps };
    expect(addStamp(full, "khilvet", T1)).toBe(full);
  });

  it("does not treat inherited object keys as stamps", () => {
    expect(hasStamp(EMPTY_PASSPORT, "constructor")).toBe(false);
    expect(addStamp(EMPTY_PASSPORT, "constructor", T1).stamps).toEqual({ constructor: T1.toISOString() });
  });
});

describe("progress", () => {
  const two = addStamp(addStamp(EMPTY_PASSPORT, "khilvet", T1), "old-exhibit", T2);

  it("counts only published ids", () => {
    expect(progressOf(two, IDS)).toEqual({ collected: 1, total: 5 });
  });

  it("ignores duplicate ids in the list", () => {
    expect(progressOf(two, ["khilvet", "khilvet"])).toEqual({ collected: 1, total: 1 });
  });

  it("is never complete for an empty collection", () => {
    expect(isComplete(progressOf(EMPTY_PASSPORT, []))).toBe(false);
  });

  it("is complete when every published id has a stamp", () => {
    expect(isComplete({ collected: 4, total: 5 })).toBe(false);
    expect(isComplete({ collected: 5, total: 5 })).toBe(true);
  });

  it("points to the first uncollected exhibit in list order", () => {
    expect(nextUncollected(EMPTY_PASSPORT, IDS)).toBe("yasawi-mausoleum");
    expect(nextUncollected(addStamp(EMPTY_PASSPORT, "yasawi-mausoleum", T1), IDS)).toBe("rabia-sultan-begim");
    expect(nextUncollected(two, IDS)).toBe("yasawi-mausoleum");
  });

  it("dates the completion by the last stamp and only when complete", () => {
    let state = EMPTY_PASSPORT;
    IDS.forEach((id, i) => (state = addStamp(state, id, i === 2 ? T2 : T1)));
    expect(nextUncollected(state, IDS)).toBeNull();
    expect(completedAt(state, IDS)).toBe(T2.toISOString());
    expect(completedAt(two, IDS)).toBeNull();
    expect(completedAt(EMPTY_PASSPORT, [])).toBeNull();
  });
});
