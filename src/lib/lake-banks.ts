// The grassy bank around ponds, as one surface: a strip along every edge where water meets lawn, mitred where two strips
// meet at an outer corner, rounded at inner corners (lawn poking into a lake), and following the curve of rounded lake
// corners. Every vertex carries t: 0 on the lawn side and 1 at the water, so the bank can fade from the lawn's own
// green into a lusher one with no visible join.
import { key, type Facing } from "./roads";
import { across, LEFT_OF, roundToWorld } from "./lakes";

export const BANK_W = 0.13;

export type BankVert = [x: number, z: number, t: number];
/** A piece of the bank's edge, from (x0, z0) to (x1, z1): walls drop to the water, edges meet the lawn. */
export type BankWall = [x0: number, z0: number, x1: number, z1: number];

type Tile = { x: number; y: number };
type Round = { x: number; y: number; f: Facing };

const OPPOSITE: Record<Facing, Facing> = { north: "south", south: "north", east: "west", west: "east" };

export function lakeBanks(tiles: Tile[], rounds: Round[], roads: Set<string>): { tris: BankVert[]; walls: BankWall[]; edges: BankWall[] } {
  const W = BANK_W;
  const tris: BankVert[] = [];
  const walls: BankWall[] = [];
  const edges: BankWall[] = [];
  const water = new Set(tiles.map((t) => key(t.x, t.y)));
  const roundAt = new Map(rounds.map((r) => [key(r.x, r.y), r]));

  // Triangles always face up, whatever order their corners come in.
  const tri = (a: BankVert, b: BankVert, c: BankVert) => {
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    if (up >= 0) tris.push(a, b, c);
    else tris.push(a, c, b);
  };
  /** Is the tile across `side` of (x, y) water there? A rounded corner counts on its two straight sides. */
  const wetAcross = (x: number, y: number, side: Facing) => {
    const [nx, ny] = across(x, y, side);
    if (water.has(key(nx, ny))) return true;
    const r = roundAt.get(key(nx, ny));
    const back = OPPOSITE[side];
    return !!r && (back === r.f || back === LEFT_OF[r.f]);
  };
  const roadAcross = (x: number, y: number, side: Facing) => roads.has(key(...across(x, y, side)));
  // No bank where a road meets the water (a bridge's ends): the grass would cross the road.
  const open = (x: number, y: number, side: Facing) => !wetAcross(x, y, side) && !roadAcross(x, y, side);

  /** A strip from A to B (on the shore line) reaching W into the water along n; ends mitred where another strip meets. */
  const strip = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, mitreA: boolean, mitreB: boolean) => {
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    const ia: BankVert = [ax + nx * W + (mitreA ? dx * W : 0), az + nz * W + (mitreA ? dz * W : 0), 1];
    const ib: BankVert = [bx + nx * W - (mitreB ? dx * W : 0), bz + nz * W - (mitreB ? dz * W : 0), 1];
    tri([ax, az, 0], [bx, bz, 0], ib);
    tri([ax, az, 0], ib, ia);
    walls.push([ia[0], ia[1], ib[0], ib[1]]);
    edges.push([ax, az, bx, bz]);
  };

  // Each side of a tile: its two ends on the shore line, the way into the tile, and the sides that meet it at each end.
  const SIDES: [Facing, number, number, number, number, number, number, Facing, Facing][] = [
    ["north", 0, 0, 1, 0, 0, 1, "west", "east"],
    ["south", 0, 1, 1, 1, 0, -1, "west", "east"],
    ["west", 0, 0, 0, 1, 1, 0, "north", "south"],
    ["east", 1, 0, 1, 1, -1, 0, "north", "south"],
  ];
  // Inner corners: [corner x, corner z, the two sides that meet there].
  const CORNERS: [number, number, Facing, Facing][] = [
    [0, 0, "north", "west"],
    [1, 0, "north", "east"],
    [0, 1, "south", "west"],
    [1, 1, "south", "east"],
  ];
  const ARC_IN = 8;

  for (const t of tiles) {
    for (const [side, ax, az, bx, bz, nx, nz, sideA, sideB] of SIDES) {
      if (!open(t.x, t.y, side)) continue;
      strip(t.x + ax, t.y + az, t.x + bx, t.y + bz, nx, nz, open(t.x, t.y, sideA), open(t.x, t.y, sideB));
    }
    // Lawn touching only this tile's corner (water on both sides next to it): the two neighbours' strips end at that
    // point, so round the bank off around it.
    for (const [cx, cz, s1, s2] of CORNERS) {
      if (!wetAcross(t.x, t.y, s1) || !wetAcross(t.x, t.y, s2)) continue;
      const dx = cx === 0 ? -1 : 1;
      const dz = cz === 0 ? -1 : 1;
      const k = key(t.x + dx, t.y + dz);
      if (water.has(k) || roundAt.has(k) || roads.has(k)) continue;
      // The diagonal tile must really be lawn beside both neighbours' banks (they have open sides toward it).
      const px = t.x + cx;
      const pz = t.y + cz;
      const ux = -dx; // from the corner along the edge into this tile
      const uz = -dz;
      let prev: BankVert | null = null;
      for (let i = 0; i <= ARC_IN; i++) {
        const a = (Math.PI / 2) * (i / ARC_IN);
        const p: BankVert = [px + Math.cos(a) * W * ux, pz + Math.sin(a) * W * uz, 1];
        if (prev) {
          tri([px, pz, 0], prev, p);
          walls.push([prev[0], prev[1], p[0], p[1]]);
        }
        prev = p;
      }
    }
  }

  const ARC = 32;
  for (const r of rounds) {
    const at = (u: number, v: number) => roundToWorld(r.x, r.y, r.f, u, v);
    // The curve: lawn at radius 1, water at 1 - W.
    for (let i = 0; i < ARC; i++) {
      const a0 = (Math.PI / 2) * (i / ARC);
      const a1 = (Math.PI / 2) * ((i + 1) / ARC);
      const o0 = at(Math.cos(a0), Math.sin(a0));
      const o1 = at(Math.cos(a1), Math.sin(a1));
      const i0 = at((1 - W) * Math.cos(a0), (1 - W) * Math.sin(a0));
      const i1 = at((1 - W) * Math.cos(a1), (1 - W) * Math.sin(a1));
      tri([o0[0], o0[1], 0], [o1[0], o1[1], 0], [i1[0], i1[1], 1]);
      tri([o0[0], o0[1], 0], [i1[0], i1[1], 1], [i0[0], i0[1], 1]);
      walls.push([i0[0], i0[1], i1[0], i1[1]]);
      edges.push([o0[0], o0[1], o1[0], o1[1]]);
    }
    // A straight water side with lawn across it (the corner isn't joined to a lake there): a strip up to the curve.
    const left = LEFT_OF[r.f];
    const openF = open(r.x, r.y, r.f);
    const openL = open(r.x, r.y, left);
    const end = Math.sqrt((1 - W) ** 2 - W ** 2); // where the strip's water edge meets the curve's
    const side = (along: (s: number, n: number) => [number, number], mitre: boolean) => {
      const a0 = along(0, 0);
      const a1 = along(1, 0);
      const ia = along(mitre ? W : 0, W);
      const ib = along(end, W);
      tri([a0[0], a0[1], 0], [a1[0], a1[1], 0], [ib[0], ib[1], 1]);
      tri([a0[0], a0[1], 0], [ib[0], ib[1], 1], [ia[0], ia[1], 1]);
      walls.push([ia[0], ia[1], ib[0], ib[1]]);
      edges.push([a0[0], a0[1], a1[0], a1[1]]);
    };
    if (openF) side((s, n) => at(s, n), openL);
    if (openL) side((s, n) => at(n, s), openF);
  }
  return { tris, walls, edges };
}

/** The bank's area (for tests: overlapping or missing pieces change it). */
export function bankArea(tris: BankVert[]): number {
  let a = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const [p, q, r] = [tris[i], tris[i + 1], tris[i + 2]];
    a += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2;
  }
  return a;
}
