import { describe, expect, it } from "vitest";
import { BANK_W, bankArea, lakeBanks } from "./lake-banks";

const W = BANK_W;
const rect = (x0: number, y0: number, w: number, h: number) => {
  const t: { x: number; y: number }[] = [];
  for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) t.push({ x, y });
  return t;
};

describe("lakeBanks", () => {
  it("mitres outer corners: a 3x2 pond's bank covers its rim exactly once", () => {
    const { tris } = lakeBanks(rect(2, 2, 3, 2), [], new Set());
    // perimeter strips minus the four corner squares counted twice
    expect(bankArea(tris)).toBeCloseTo(2 * (3 + 2) * W - 4 * W * W, 6);
  });

  it("rounds off inner corners where lawn pokes into an L-shaped pond", () => {
    const tiles = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
    const { tris } = lakeBanks(tiles, [], new Set());
    // Outline of the L: 8 unit edges, 5 outer corners (mitred) and one inner corner (a quarter disc).
    const outer = 8 * W - 5 * W * W;
    expect(bankArea(tris)).toBeCloseTo(outer + (Math.PI * W * W) / 4, 2);
    // The quarter disc sits in the corner tile (0, 0), around the lawn tile (1, 1)'s corner.
    const inCorner = tris.filter(([x, z]) => x > 1 - W - 1e-9 && x <= 1 && z > 1 - W - 1e-9 && z <= 1);
    expect(inCorner.length).toBeGreaterThan(0);
  });

  it("leaves no bank where a road meets the water", () => {
    const withRoad = lakeBanks([{ x: 1, y: 1 }], [], new Set(["1,0"]));
    const without = lakeBanks([{ x: 1, y: 1 }], [], new Set());
    expect(bankArea(without.tris) - bankArea(withRoad.tris)).toBeCloseTo(W - 2 * W * W, 6) // the side strips lose their mitres there too;
  });

  it("every triangle faces up", () => {
    const tiles = [...rect(0, 0, 3, 3)].filter((t) => !(t.x === 2 && t.y === 2));
    const { tris } = lakeBanks(tiles, [{ x: 2, y: 2, f: "north" }], new Set());
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
      expect((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])).toBeGreaterThanOrEqual(0);
    }
  });
});
