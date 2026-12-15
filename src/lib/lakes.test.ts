import { describe, expect, it } from "vitest";
import { distToRoundLand, inRoundWater, LEFT_OF, nextRoundFacing, roundFacing, roundToWorld, worldToRound, waterSet } from "./lakes";

describe("rounded lake corners", () => {
  it("turn so both water sides meet the lake, unless turned by hand", () => {
    // Water to the east and south of (2, 2): the wet corner is the south-east one.
    const water = waterSet([{ type_id: "water", x: 3, y: 2 }, { type_id: "water", x: 2, y: 3 }]);
    const f = roundFacing({ x: 2, y: 2 }, water);
    expect([f, LEFT_OF[f]].sort()).toEqual(["east", "south"]);
    expect(roundFacing({ x: 9, y: 9 }, waterSet([{ type_id: "water", x: 9, y: 8 }]))).toBe("north");
    expect(roundFacing({ x: 9, y: 9 }, water)).toBe("north");
    expect(roundFacing({ x: 2, y: 2, facing: "west" }, water)).toBe("west");
    expect(nextRoundFacing("west")).toBe("north");
  });

  it("map local and world points both ways, with the wet corner between the two water sides", () => {
    for (const f of ["north", "south", "east", "west"] as const) {
      const [x, z] = roundToWorld(4, 7, f, 0.2, 0.9);
      const [u, v] = worldToRound(4, 7, f, x, z);
      expect(u).toBeCloseTo(0.2);
      expect(v).toBeCloseTo(0.9);
      const [cx, cz] = roundToWorld(4, 7, f, 0, 0);
      const onSide = (s: string) => ({ north: cz === 7, south: cz === 8, west: cx === 4, east: cx === 5 })[s];
      expect(onSide(f) && onSide(LEFT_OF[f])).toBe(true);
    }
  });

  it("curves from one corner to the opposite one", () => {
    expect(inRoundWater(0.95, 0.05)).toBe(true);
    expect(inRoundWater(0.05, 0.95)).toBe(true);
    expect(inRoundWater(0.6, 0.6)).toBe(true);
    expect(inRoundWater(0.8, 0.8)).toBe(false);
    expect(distToRoundLand(0, 0, "north", 0.9, 0.9)).toBe(0);
    expect(distToRoundLand(0, 0, "north", 0, 0)).toBeCloseTo(1, 1);
  });
});
