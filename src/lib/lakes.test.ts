import { describe, expect, it } from "vitest";
import { distToRoundLand, inRoundWater, nextRoundFacing, roundFacing, roundToWorld, worldToRound, waterSet } from "./lakes";

describe("rounded lake ends", () => {
  it("face the pond next to them unless turned by hand", () => {
    const water = waterSet([{ type_id: "water", x: 3, y: 2 }]);
    expect(roundFacing({ x: 2, y: 2 }, water)).toBe("east");
    expect(roundFacing({ x: 3, y: 3 }, water)).toBe("north");
    expect(roundFacing({ x: 9, y: 9 }, water)).toBe("north");
    expect(roundFacing({ x: 2, y: 2, facing: "south" }, water)).toBe("south");
    expect(nextRoundFacing("west")).toBe("north");
  });

  it("map local and world points both ways for every side", () => {
    for (const f of ["north", "south", "east", "west"] as const) {
      const [x, z] = roundToWorld(4, 7, f, 0.2, 0.9);
      const [u, v] = worldToRound(4, 7, f, x, z);
      expect(u).toBeCloseTo(0.2);
      expect(v).toBeCloseTo(0.9);
      // The flat edge (v = 0) lies on the side it faces.
      const [ex, ez] = roundToWorld(4, 7, f, 0.5, 0);
      expect({ north: ez === 7, south: ez === 8, west: ex === 4, east: ex === 5 }[f]).toBe(true);
    }
  });

  it("is water along the flat edge and in the half circle, dry in the far corners", () => {
    expect(inRoundWater(0.05, 0.1)).toBe(true);
    expect(inRoundWater(0.5, 0.98)).toBe(true);
    expect(inRoundWater(0.05, 0.95)).toBe(false);
    expect(distToRoundLand(0, 0, "north", 0.05, 0.95)).toBe(0);
    expect(distToRoundLand(0, 0, "north", 0.5, 0.5)).toBeCloseTo(0.5, 1);
  });
});
