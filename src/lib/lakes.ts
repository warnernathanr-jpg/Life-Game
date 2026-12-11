// Rounded lake ends: a 1x1 landscape tile with a half-circle of water. Its flat side (the "facing" side) joins the
// pond next to it and the curved side bulges into the land, so a pond or channel can end in a round tip.
import { key, type Facing, type Lot } from "./roads";

export const LAKE_ROUND = "lake_round";
/** Tiles that count as open water next to a round end (a bridge stands on water). */
export const WATER_LIKE = new Set(["water", "bridge"]);

/** Water tile keys of a city (water and bridges). */
export function waterSet(lots: Pick<Lot, "type_id" | "x" | "y">[]): Set<string> {
  return new Set(lots.filter((l) => WATER_LIKE.has(l.type_id)).map((l) => key(l.x, l.y)));
}

const STEP: Record<Facing, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const ORDER: Facing[] = ["north", "east", "south", "west"];

/** The tile just across a side. */
export function across(x: number, y: number, side: Facing): [number, number] {
  return [x + STEP[side][0], y + STEP[side][1]];
}

/**
 * Which side the flat edge faces: the owner's choice if set, otherwise the first side with water next to it
 * (north, east, south, west), otherwise north.
 */
export function roundFacing(lot: Pick<Lot, "x" | "y" | "facing">, water: Set<string>): Facing {
  if (lot.facing) return lot.facing;
  return ORDER.find((s) => water.has(key(...across(lot.x, lot.y, s)))) ?? "north";
}

/** The next side for the Rotate button (a quarter turn clockwise seen from above). */
export function nextRoundFacing(f: Facing): Facing {
  return ORDER[(ORDER.indexOf(f) + 1) % 4];
}

/**
 * Local (u, v) -> world (x, z). u runs along the flat edge (0..1), v away from it (0 at the flat edge, 1 at the tip).
 */
export function roundToWorld(x: number, y: number, f: Facing, u: number, v: number): [number, number] {
  switch (f) {
    case "north":
      return [x + u, y + v];
    case "south":
      return [x + 1 - u, y + 1 - v];
    case "west":
      return [x + v, y + 1 - u];
    case "east":
      return [x + 1 - v, y + u];
  }
}

/** World (x, z) -> local (u, v), the inverse of roundToWorld. */
export function worldToRound(x: number, y: number, f: Facing, px: number, pz: number): [number, number] {
  switch (f) {
    case "north":
      return [px - x, pz - y];
    case "south":
      return [x + 1 - px, y + 1 - pz];
    case "west":
      return [y + 1 - pz, px - x];
    case "east":
      return [pz - y, x + 1 - px];
  }
}

/** Is a local point in the water: a half-tile strip along the flat edge, then a half circle of radius 0.5. */
export function inRoundWater(u: number, v: number): boolean {
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  if (v <= 0.5) return true;
  return (u - 0.5) ** 2 + (v - 0.5) ** 2 <= 0.25;
}

/** The water's outline in local (u, v), counter-clockwise from the flat edge's start; `arc` points on the curve. */
export function roundOutline(arc = 12): [number, number][] {
  const pts: [number, number][] = [
    [0, 0],
    [0.5, 0],
    [1, 0],
    [1, 0.25],
  ];
  for (let i = 0; i <= arc; i++) {
    const a = (Math.PI * i) / arc;
    pts.push([0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]);
  }
  pts.push([0, 0.25]);
  return pts;
}

/** Points along the edge of a round tile's dry corners (local), used to measure distance to its land. */
const LAND_SAMPLES: [number, number][] = (() => {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (Math.PI * i) / 24;
    pts.push([0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]);
  }
  for (let i = 0; i <= 8; i++) {
    const t = 0.5 + (i / 8) * 0.5;
    pts.push([0, t], [1, t], [(i / 8) * 0.5, 1], [0.5 + (i / 8) * 0.5, 1]);
  }
  return pts;
})();

/** Distance from a world point to a round tile's dry corners (0 when the point is on them). */
export function distToRoundLand(x: number, y: number, f: Facing, px: number, pz: number): number {
  const [u, v] = worldToRound(x, y, f, px, pz);
  if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && !inRoundWater(u, v)) return 0;
  let d = Infinity;
  for (const [su, sv] of LAND_SAMPLES) d = Math.min(d, Math.hypot(u - su, v - sv));
  return d;
}
