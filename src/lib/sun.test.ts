import { describe, expect, it } from "vitest";
import { parseClock, sunAt, sunTimes } from "./sun";

describe("sun", () => {
  const rise = 7 * 60;
  const set = 17 * 60;

  it("is up at midday, down at midnight, golden near sunset", () => {
    const noon = sunAt(12 * 60, rise, set);
    expect(noon.day).toBe(1);
    expect(noon.night).toBe(0);
    expect(noon.gold).toBe(0);
    const midnight = sunAt(0, rise, set);
    expect(midnight.day).toBe(0);
    expect(midnight.night).toBe(1);
    const dusk = sunAt(set - 15, rise, set);
    expect(dusk.gold).toBeGreaterThan(0.5);
    expect(dusk.day).toBeGreaterThan(0.5);
  });

  it("rises in the east and sets in the south-west, through the south", () => {
    expect(Math.cos(sunAt(rise + 30, rise, set).azimuth)).toBeGreaterThan(0.95);
    expect(Math.cos(sunAt(set - 30, rise, set).azimuth)).toBeLessThan(-0.6);
    expect(Math.sin(sunAt(12 * 60, rise, set).azimuth)).toBeGreaterThan(0.9);
  });

  it("has long summer days and short winter days, the other way round in the south", () => {
    const len = (d: Date, south: boolean) => {
      const t = sunTimes(d, south);
      return (t.set - t.rise) / 60;
    };
    const june = new Date(2026, 5, 21, 12);
    const dec = new Date(2026, 11, 21, 12);
    expect(len(june, false)).toBeGreaterThan(14);
    expect(len(dec, false)).toBeLessThan(10);
    expect(len(dec, true)).toBeGreaterThan(14);
  });

  it("reads preview times", () => {
    expect(parseClock("19:30")).toBe(19 * 60 + 30);
    expect(parseClock("7")).toBe(7 * 60);
    expect(parseClock("25:00")).toBeNull();
    expect(parseClock(null)).toBeNull();
  });
});
