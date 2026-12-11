// Rounded lake corners: a 1x1 landscape tile whose water edge curves from one corner to the opposite corner (a quarter
// circle of radius 1). Its two straight water sides join the lake, so a lake's square corner looks rounded and blended.
// "facing" names one of those two water sides; the other is the side to its left (seen from the tile, looking out).
import { key, type Facing, type Lot } from "./roads";

export const LAKE_ROUND = "lake_round";
/** Tiles that count as water next to a rounded corner (a bridge stands on water; corners join each other into ponds). */
export const WATER_LIKE = new Set(["water", "bridge", "lake_round"]);

/** Water tile keys of a city (water, bridges and rounded corners). */
export function waterSet(lots: Pick<Lot, "type_id" | "x" | "y">[]): Set<string> {
  return new Set(lots.filter((l) => WATER_LIKE.has(l.type_id)).map((l) => key(l.x, l.y)));
}

const STEP: Record<Facing, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const ORDER: Facing[] = ["north", "east", "south", "west"];

/** The tile just across a side. */
export function across(x: number, y: number, side: Facing): [number, number] {
  return [x + STEP[side][0], y + STEP[side][1]];
}

/** The second water side of a corner turned to `f` (the side at local u = 0). */
export const LEFT_OF: Record<Facing, Facing> = { north: "west", east: "north", south: "east", west: "south" };

/**
 * Which way the corner is turned: the owner's choice if set, otherwise so both water sides meet water if they can,
 * then so one does (north, east, south, west order), otherwise north.
 */
export function roundFacing(lot: Pick<Lot, "x" | "y" | "facing">, water: Set<string>): Facing {
  if (lot.facing) return lot.facing;
  const wet = (s: Facing) => water.has(key(...across(lot.x, lot.y, s)));
  return ORDER.find((s) => wet(s) && wet(LEFT_OF[s])) ?? ORDER.find((s) => wet(s) || wet(LEFT_OF[s])) ?? "north";
}

/** The next side for the Rotate button (a quarter turn clockwise seen from above). */
export function nextRoundFacing(f: Facing): Facing {
  return ORDER[(ORDER.indexOf(f) + 1) % 4];
}

/**
 * Local (u, v) -> world (x, z). The corner where both water sides meet is (0, 0); v = 0 is the facing side and u = 0 the
 * side to its left.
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

/** Is a local point in the water: within a quarter circle of radius 1 around the wet corner. */
export function inRoundWater(u: number, v: number): boolean {
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  return u * u + v * v <= 1;
}

/** The water's outline in local (u, v): the wet corner, along the facing side, the curve, back along the left side. */
export function roundOutline(arc = 14): [number, number][] {
  const pts: [number, number][] = [[0, 0], [0.5, 0]];
  for (let i = 0; i <= arc; i++) {
    const a = (Math.PI / 2) * (i / arc);
    pts.push([Math.cos(a), Math.sin(a)]);
  }
  pts.push([0, 0.5]);
  return pts;
}

/** A point inside the water that every outline point can see (the fan centre). */
export const ROUND_CENTRE: [number, number] = [0.4, 0.4];

/** Points along the edge of a corner tile's dry part (local), used to measure distance to its land. */
const LAND_SAMPLES: [number, number][] = (() => {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (Math.PI / 2) * (i / 24);
    pts.push([Math.cos(a), Math.sin(a)]);
  }
  for (let i = 0; i <= 8; i++) pts.push([1, i / 8], [i / 8, 1]);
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
