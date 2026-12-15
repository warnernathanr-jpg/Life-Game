"use client";

// Detailed models (replacing the simpler ones in models.tsx / models-catalog.tsx where a type has one here): Gable roofs
// with overhangs, fascia boards and gutters, stone foundations, porches, shutters, chimneys with caps, balconies,
// cornices, parapets, striped awnings and rooftop equipment. Built from shared shapes, so batching still applies.
import type { ReactNode } from "react";
import * as THREE from "three";
import { B, CYLINDER, Cyl, DISC, GlassDoors, PALETTE, Roof, TENT, Tree, colorsFor, isChosenScheme, mat, pick, type V3 } from "./models";

const WIN = "#bfdbfe";
const TRIM = "#f8fafc";
const FOUND = "#8d8379";
const CONCRETE = "#d6d3d1";
const DARK = "#374151";
const BRICK = "#8a4b3a";

/** A triangular prism, ridge along x, base centred: x and z in [-0.5, 0.5], y in [-0.5, 0.5] (apex at the top). */
const PRISM = (() => {
  const a = [-0.5, -0.5, -0.5], b = [-0.5, -0.5, 0.5], c = [-0.5, 0.5, 0];
  const d = [0.5, -0.5, -0.5], e = [0.5, -0.5, 0.5], f = [0.5, 0.5, 0];
  // Wound counter-clockwise seen from outside (the first version was inside out, so the gable ends were culled and
  // the roof looked detached from the walls).
  const tris = [a, b, c, d, f, e, a, e, b, a, d, e, b, f, c, b, e, f, a, f, d, a, c, f];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
})();

/**
 * A gable roof, ridge along x, on a body w wide and d deep whose walls stop at height y. h = ridge height above y.
 * The gable ends are filled in the wall color; eaves overhang by `over` with white fascia and dark gutters.
 * `open` leaves the overhang off the left / right end (for joined townhouses).
 */
function Gable({ x = 0, z = 0, y, w, d, h, roof, wall, over = 0.05, open }: {
  x?: number; z?: number; y: number; w: number; d: number; h: number; roof: string; wall: string; over?: number;
  open?: { left?: boolean; right?: boolean };
}) {
  const half = d / 2 + over;
  const tilt = Math.atan2(h, d / 2);
  const len = half / Math.cos(tilt);
  const l = open?.left ? 0 : over;
  const r = open?.right ? 0 : over;
  const rw = w + l + r;
  const rx = x + (r - l) / 2;
  const eaveY = y - (over * h) / (d / 2);
  const parts: ReactNode[] = [
    <B key="g" geo={PRISM} p={[x, y, z]} s={[w, h, d]} c={wall} />,
  ];
  for (const sgn of [-1, 1]) {
    parts.push(
      <B key={`s${sgn}`} roof p={[rx, y + h - (half / 2) * Math.tan(tilt) - 0.018, z + (sgn * half) / 2]} rot={[sgn * tilt, 0, 0]} s={[rw, 0.036, len]} c={roof} />,
      <B key={`f${sgn}`} raw p={[rx, eaveY - 0.03, z + sgn * half]} s={[rw, 0.03, 0.018]} c={TRIM} />,
      <B key={`u${sgn}`} raw p={[rx, eaveY - 0.045, z + sgn * (half + 0.012)]} s={[rw, 0.02, 0.02]} c="#64748b" />,
    );
  }
  return <>{parts}</>;
}

function Chimney({ p, h = 0.32 }: { p: V3; h?: number }) {
  return (
    <>
      <B p={p} s={[0.08, h, 0.08]} c={BRICK} />
      <B raw p={[p[0], p[1] + h, p[2]]} s={[0.1, 0.025, 0.1]} c="#57534e" />
    </>
  );
}

/** A window with shutters on a +z wall at depth z. */
function ShutterWin({ x, y, z, w = 0.11, h = 0.11, shutter }: { x: number; y: number; z: number; w?: number; h?: number; shutter: string }) {
  return (
    <>
      <B p={[x, y, z]} s={[w, h, 0.02]} c={WIN} />
      <B raw p={[x - w / 2 - 0.03, y, z + 0.004]} s={[0.032, h, 0.014]} c={shutter} />
      <B raw p={[x + w / 2 + 0.03, y, z + 0.004]} s={[0.032, h, 0.014]} c={shutter} />
    </>
  );
}

/** A window on a side wall (facing ±x) at x. */
function SideWin({ x, y, z, w = 0.11, h = 0.11 }: { x: number; y: number; z: number; w?: number; h?: number }) {
  return <B p={[x, y, z]} s={[0.02, h, w]} c={WIN} />;
}

/** A small porch: floor, two posts, a little roof. */
function Porch({ x, z, w, y = 0.035, h = 0.22, roof }: { x: number; z: number; w: number; y?: number; h?: number; roof: string }) {
  return (
    <>
      <B raw p={[x, 0, z]} s={[w, y + 0.005, 0.13]} c="#a8a29e" />
      {[-1, 1].map((s) => (
        <B key={s} raw p={[x + (s * (w / 2 - 0.02)), y, z + 0.045]} s={[0.022, h, 0.022]} c={TRIM} />
      ))}
      <B raw p={[x, y + h, z + 0.01]} s={[w + 0.04, 0.022, 0.17]} c={roof} />
      <B raw p={[x, y + h - 0.025, z + 0.09]} s={[w + 0.04, 0.025, 0.012]} c={TRIM} />
    </>
  );
}

/** Striped awning over a shop front at depth z (tilted down toward the street). */
function Awning({ y, z, w, c, n = 6 }: { y: number; z: number; w: number; c: string; n?: number }) {
  const seg = w / n;
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <B key={i} raw p={[-w / 2 + seg * (i + 0.5), y, z + 0.06]} rot={[0.42, 0, 0]} s={[seg, 0.016, 0.16]} c={i % 2 ? TRIM : c} />
      ))}
      <B raw p={[0, y - 0.045, z + 0.13]} s={[w, 0.03, 0.012]} c={c} />
    </>
  );
}

function AcUnit({ p }: { p: V3 }) {
  return (
    <>
      <B raw p={p} s={[0.14, 0.07, 0.1]} c="#9ca3af" />
      <Cyl p={[p[0], p[1] + 0.07, p[2]]} r={0.035} h={0.008} c="#4b5563" />
    </>
  );
}

function WaterTank({ p }: { p: V3 }) {
  return (
    <>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => (
        <B key={`${a}${b}`} raw p={[p[0] + a * 0.05, p[1], p[2] + b * 0.05]} s={[0.015, 0.1, 0.015]} c="#57534e" />
      ))}
      <Cyl p={[p[0], p[1] + 0.1, p[2]]} r={0.08} h={0.14} c="#a16207" />
      <mesh geometry={TENT} material={mat("#713f12")} position={[p[0], p[1] + 0.265, p[2]]} scale={[0.17, 0.05, 0.17]} castShadow />
    </>
  );
}

/** A classical pediment / temple roof: ridge front to back, so the triangle faces the street. */
function Pediment({ x = 0, z = 0, y, w, d, h, c }: { x?: number; z?: number; y: number; w: number; d: number; h: number; c: string }) {
  return <B geo={PRISM} rot={[0, Math.PI / 2, 0]} p={[x, y, z]} s={[d, h, w]} c={c} />;
}

/** Steps in front of a wall whose face is at z: n treads, each `rise` higher, the lowest reaching furthest out. */
function Steps({ x = 0, z, w, n = 3, rise = 0.02, run = 0.04, c = CONCRETE }: { x?: number; z: number; w: number; n?: number; rise?: number; run?: number; c?: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <B key={i} raw p={[x, 0, z + ((n - i) * run) / 2]} s={[w - i * 0.02, rise * (i + 1), (n - i) * run]} c={c} />
      ))}
    </>
  );
}

/** Low wall around a flat roof, with a cap, around a w x d roof at height y. */
function Parapet({ x = 0, z = 0, y, w, d, h = 0.05, c = TRIM }: { x?: number; z?: number; y: number; w: number; d: number; h?: number; c?: string }) {
  const t = 0.025;
  return (
    <>
      <B raw p={[x, y, z + d / 2 - t / 2]} s={[w, h, t]} c={c} />
      <B raw p={[x, y, z - d / 2 + t / 2]} s={[w, h, t]} c={c} />
      <B raw p={[x + w / 2 - t / 2, y, z]} s={[t, h, d]} c={c} />
      <B raw p={[x - w / 2 + t / 2, y, z]} s={[t, h, d]} c={c} />
      <B raw p={[x, y - 0.002, z]} s={[w - 0.02, 0.006, d - 0.02]} c="#6b7280" />
    </>
  );
}

/** "Lettering": a row of small light blocks on a sign at depth z. */
function Letters({ x = 0, y, z, n, w = 0.04, h = 0.04, gap = 0.06, c = TRIM }: { x?: number; y: number; z: number; n: number; w?: number; h?: number; gap?: number; c?: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <B key={i} raw p={[x + (i - (n - 1) / 2) * gap, y, z]} s={[w, h, 0.008]} c={c} />
      ))}
    </>
  );
}

/** A row of windows on the front (+z) or back (-z) wall at depth z. */
function WinRow({ xs, y, z, w = 0.12, h = 0.14, c = WIN }: { xs: number[]; y: number; z: number; w?: number; h?: number; c?: string }) {
  return <>{xs.map((x) => <B key={x} p={[x, y, z]} s={[w, h, 0.02]} c={c} />)}</>;
}

/** A row of windows on a side wall (facing ±x) at x. */
function SideRow({ zs, y, x, w = 0.12, h = 0.14 }: { zs: number[]; y: number; x: number; w?: number; h?: number }) {
  return <>{zs.map((z) => <B key={z} p={[x, y, z]} s={[0.02, h, w]} c={WIN} />)}</>;
}

/** A small parked car, nose toward +z (rotate with a group). */
function Car({ p, c, police }: { p: V3; c: string; police?: boolean }) {
  return (
    <group position={p}>
      <B raw p={[0, 0.015, 0]} s={[0.1, 0.045, 0.2]} c={c} />
      <B raw p={[0, 0.06, -0.01]} s={[0.088, 0.035, 0.11]} c={police ? TRIM : "#cbd5e1"} />
      {police && <B raw p={[0, 0.095, -0.01]} s={[0.07, 0.012, 0.02]} c="#ef4444" />}
    </group>
  );
}

/** A roll-up door in a frame on a +z wall at depth z, its bottom at y. */
function RollDoor({ x, z, y = 0.02, w, h }: { x: number; z: number; y?: number; w: number; h: number }) {
  return (
    <>
      <B raw p={[x, y, z]} s={[w + 0.03, h + 0.02, 0.02]} c="#6b7280" />
      <B raw p={[x, y, z + 0.008]} s={[w, h, 0.012]} c="#d1d5db" />
      {Array.from({ length: 4 }, (_, i) => (
        <B key={i} raw p={[x, y + (h * (i + 1)) / 5, z + 0.015]} s={[w, 0.005, 0.004]} c="#9ca3af" />
      ))}
    </>
  );
}

/** An industrial chimney: a tall cylinder with a colored band near the top. */
function Stack({ p, r, h, band }: { p: V3; r: number; h: number; band: string }) {
  return (
    <>
      <Cyl p={p} r={r} h={h} c="#78716c" />
      <Cyl p={[p[0], p[1] + h * 0.78, p[2]]} r={r * 1.04} h={h * 0.08} c={band} />
      <Cyl p={[p[0], p[1] + h, p[2]]} r={r * 1.12} h={0.03} c="#57534e" />
    </>
  );
}

/** A tower entrance on a +z wall at depth z: dark frame, glass double doors with a centre bar, and a canopy. */
function Entrance({ z, y, w, h }: { z: number; y: number; w: number; h: number }) {
  return (
    <>
      <B raw p={[0, y, z]} s={[w + 0.04, h + 0.03, 0.016]} c={DARK} />
      <B raw metal p={[0, y, z + 0.006]} s={[w, h, 0.012]} c="#3f5f80" />
      <B raw p={[0, y, z + 0.014]} s={[0.012, h, 0.004]} c={DARK} />
      <B raw p={[0, y + h + 0.04, z + 0.1]} s={[w + 0.16, 0.025, 0.2]} c={DARK} />
    </>
  );
}

/** A truck (cab and box trailer), nose toward +z. */
function Truck({ p, c, long }: { p: V3; c: string; long?: boolean }) {
  const l = long ? 0.42 : 0.3;
  return (
    <group position={p}>
      <B raw p={[0, 0.02, -l / 2 + 0.02]} s={[0.15, 0.16, l]} c={TRIM} />
      <B raw p={[0, 0.02, 0.1]} s={[0.14, 0.12, 0.12]} c={c} />
      <B raw p={[0, 0.09, 0.161]} s={[0.12, 0.04, 0.004]} c="#1f2937" />
      <B raw p={[0, 0, -0.05]} s={[0.13, 0.03, l + 0.1]} c="#111827" />
    </group>
  );
}

type Arch = (seed: number, join?: { left: boolean; right: boolean }) => ReactNode;

export const ARCH_MODELS: Record<string, Arch> = {
  small_cottage: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 6);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[0.5, 0.03, 0.46]} c={FOUND} />
        <B p={[0, 0.03, 0]} s={[0.46, 0.28, 0.42]} c={c.wall} />
        <Gable y={0.31} w={0.46} d={0.42} h={0.22} roof={c.roof} wall={c.wall} />
        <B p={[-0.08, 0.03, 0.211]} s={[0.1, 0.17, 0.02]} c={door} />
        <ShutterWin x={0.12} y={0.12} z={0.211} w={0.09} h={0.09} shutter={door} />
        <SideWin x={0.231} y={0.12} z={0} />
        <SideWin x={-0.231} y={0.12} z={0} />
        <Chimney p={[0.14, 0.36, -0.08]} h={0.26} />
        <B raw p={[-0.08, 0, 0.25]} s={[0.16, 0.03, 0.07]} c={CONCRETE} />
      </>
    );
  },
  cottage: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 3);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[0.6, 0.035, 0.54]} c={FOUND} />
        <B p={[0, 0.035, 0]} s={[0.56, 0.34, 0.5]} c={c.wall} />
        <Gable y={0.375} w={0.56} d={0.5} h={0.24} roof={c.roof} wall={c.wall} />
        <Porch x={-0.1} z={0.29} w={0.24} roof={c.roof} />
        <B p={[-0.1, 0.035, 0.251]} s={[0.1, 0.19, 0.02]} c={door} />
        <ShutterWin x={0.15} y={0.14} z={0.251} shutter={door} />
        <SideWin x={0.281} y={0.14} z={-0.05} />
        <SideWin x={-0.281} y={0.14} z={-0.05} />
        <B p={[0.1, 0.14, -0.251]} s={[0.11, 0.11, 0.02]} c={WIN} />
        <Chimney p={[0.18, 0.42, -0.1]} />
      </>
    );
  },
  suburban: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 6);
    return (
      <>
        <B raw p={[-0.08, 0, -0.06]} s={[0.6, 0.035, 0.5]} c={FOUND} />
        <B p={[-0.08, 0.035, -0.06]} s={[0.56, 0.34, 0.46]} c={c.wall} />
        <Gable x={-0.08} z={-0.06} y={0.375} w={0.56} d={0.46} h={0.22} roof={c.roof} wall={c.wall} />
        {/* Attached garage with its own lower roof, a framed panel door and a short driveway to the street. */}
        <B p={[0.3, 0, -0.04]} s={[0.26, 0.26, 0.4]} c={c.facade} />
        <Gable x={0.3} z={-0.04} y={0.26} w={0.26} d={0.4} h={0.12} roof={c.roof} wall={c.facade} over={0.03} />
        <B raw p={[0.3, 0, 0.162]} s={[0.21, 0.185, 0.008]} c={TRIM} />
        <B raw p={[0.3, 0.005, 0.166]} s={[0.18, 0.165, 0.006]} c="#e7e5e4" />
        {[0.045, 0.085, 0.125].map((y) => (
          <B key={y} raw p={[0.3, y, 0.17]} s={[0.18, 0.004, 0.003]} c="#a8a29e" />
        ))}
        <B raw p={[0.3, 0, 0.335]} s={[0.2, 0.008, 0.33]} c={CONCRETE} />
        {/* Front door under a small portico, shuttered windows that stay inside the wall. */}
        <B p={[-0.11, 0.035, 0.171]} s={[0.1, 0.18, 0.02]} c={door} />
        <B raw p={[-0.11, 0.24, 0.21]} s={[0.15, 0.02, 0.09]} c={c.roof} />
        {[-0.165, -0.055].map((x) => (
          <B key={x} raw p={[x, 0, 0.245]} s={[0.016, 0.24, 0.016]} c={TRIM} />
        ))}
        <ShutterWin x={-0.27} y={0.13} z={0.171} w={0.08} h={0.1} shutter={door} />
        <ShutterWin x={0.045} y={0.13} z={0.171} w={0.07} h={0.1} shutter={door} />
        <SideWin x={-0.361} y={0.13} z={-0.06} />
        <B p={[-0.08, 0.13, -0.291]} s={[0.12, 0.1, 0.02]} c={WIN} />
        <Chimney p={[-0.3, 0.4, -0.16]} />
      </>
    );
  },
  house: (seed, join) => {
    // Townhouse, two storeys. Joined sides run walls and roof to the edge so a row reads as one terrace.
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 3);
    const xl = join?.left ? -0.5 : -0.36;
    const xr = join?.right ? 0.5 : 0.36;
    const w = xr - xl;
    const cx = (xl + xr) / 2;
    return (
      <>
        <B raw p={[cx, 0, 0]} s={[w, 0.04, 0.6]} c={FOUND} />
        <B p={[cx, 0.04, 0]} s={[w, 0.5, 0.56]} c={c.wall} />
        <B raw p={[cx, 0.27, 0.285]} s={[w, 0.025, 0.02]} c={TRIM} />
        <Gable x={cx} y={0.54} w={w} d={0.56} h={0.22} roof={c.roof} wall={c.wall} open={{ left: join?.left, right: join?.right }} />
        {/* Stoop with railings and a transom over the door. */}
        <B raw p={[-0.12, 0, 0.32]} s={[0.16, 0.05, 0.08]} c={CONCRETE} />
        <B raw p={[-0.12, 0, 0.345]} s={[0.16, 0.025, 0.06]} c={CONCRETE} />
        <B p={[-0.12, 0.05, 0.281]} s={[0.11, 0.2, 0.02]} c={door} />
        <B raw p={[-0.12, 0.265, 0.283]} s={[0.11, 0.035, 0.02]} c="#93c5fd" />
        <B p={[0.14, 0.11, 0.281]} s={[0.13, 0.12, 0.02]} c={WIN} />
        <B p={[-0.12, 0.34, 0.281]} s={[0.11, 0.12, 0.02]} c={WIN} />
        <B p={[0.14, 0.34, 0.281]} s={[0.11, 0.12, 0.02]} c={WIN} />
        {!join?.right && <Chimney p={[0.26, 0.62, -0.12]} />}
        <B p={[0, 0.11, -0.281]} s={[0.12, 0.12, 0.02]} c={WIN} />
        <B p={[0, 0.34, -0.281]} s={[0.12, 0.12, 0.02]} c={WIN} />
      </>
    );
  },
  apartments: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 3);
    const floors = [0.36, 0.76, 1.16];
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.56, 0.05, 1.36]} c={FOUND} />
        <B p={[0, 0.05, 0]} s={[1.5, 1.55, 1.3]} c={c.facade} />
        {/* Ground floor: a stone band, entrance with a canopy and glass doors. */}
        <B raw p={[0, 0.05, 0]} s={[1.52, 0.26, 1.32]} c="#a8a29e" />
        <Entrance z={0.66} y={0.05} w={0.26} h={0.2} />
        {[-0.5, -0.25, 0.25, 0.5].map((x) => (
          <B key={`g${x}`} p={[x, 0.11, 0.661]} s={[0.16, 0.12, 0.02]} c={WIN} />
        ))}
        {/* Three floors: windows all round. */}
        {floors.map((y) => (
          <group key={y}>
            {[-0.55, -0.18, 0.18, 0.55].map((x) => (
              <B key={`f${x}`} p={[x, y + 0.06, 0.651]} s={[0.15, 0.2, 0.02]} c={WIN} />
            ))}
            {[-0.55, -0.18, 0.18, 0.55].map((x) => (
              <B key={`b${x}`} p={[x, y + 0.06, -0.651]} s={[0.14, 0.18, 0.02]} c={WIN} />
            ))}
            {[-0.4, 0, 0.4].map((z) => (
              <B key={`s${z}`} p={[0.751, y + 0.06, z]} s={[0.02, 0.18, 0.14]} c={WIN} />
            ))}
            {[-0.4, 0, 0.4].map((z) => (
              <B key={`w${z}`} p={[-0.751, y + 0.06, z]} s={[0.02, 0.18, 0.14]} c={WIN} />
            ))}
            <B raw p={[0, y - 0.02, 0]} s={[1.52, 0.02, 1.32]} c={CONCRETE} />
          </group>
        ))}
        {/* Cornice, parapet and rooftop: air conditioning, water tank, stair housing. */}
        <B raw p={[0, 1.6, 0]} s={[1.6, 0.06, 1.4]} c={TRIM} />
        <B raw p={[0, 1.66, 0]} s={[1.5, 0.008, 1.3]} c="#4b5563" />
        <AcUnit p={[0.45, 1.66, 0.3]} />
        <AcUnit p={[0.45, 1.66, -0.05]} />
        <WaterTank p={[-0.4, 1.66, -0.3]} />
        <B p={[-0.1, 1.66, 0.25]} s={[0.26, 0.2, 0.22]} c={c.facade} />
        <B raw p={[-0.1, 1.86, 0.25]} s={[0.3, 0.025, 0.26]} c="#57534e" />
        <B p={[-0.1, 1.66, 0.361]} s={[0.08, 0.14, 0.02]} c={door} />
      </>
    );
  },
  corner_shop: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, -0.04]} s={[0.76, 0.03, 0.64]} c={FOUND} />
        <B p={[0, 0.03, -0.04]} s={[0.72, 0.4, 0.6]} c={c.wall} />
        <B raw p={[0, 0.43, -0.04]} s={[0.76, 0.05, 0.64]} c={TRIM} />
        <B raw p={[0, 0.03, 0.262]} s={[0.72, 0.035, 0.02]} c={DARK} />
        <B p={[-0.06, 0.065, 0.261]} s={[0.42, 0.18, 0.02]} c={WIN} />
        <B p={[0.25, 0.03, 0.261]} s={[0.12, 0.21, 0.02]} c="#3f3f46" />
        <Awning y={0.26} z={0.27} w={0.72} c={c.awning} />
        <AcUnit p={[0.18, 0.48, -0.2]} />
        <B raw p={[-0.25, 0.48, -0.2]} s={[0.05, 0.12, 0.05]} c="#9ca3af" />
      </>
    );
  },
  cafe: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, -0.1]} s={[0.72, 0.03, 0.54]} c={FOUND} />
        <B p={[0, 0.03, -0.1]} s={[0.68, 0.36, 0.5]} c={c.wall} />
        <B raw p={[0, 0.39, -0.1]} s={[0.72, 0.045, 0.54]} c={TRIM} />
        <B p={[-0.1, 0.06, 0.151]} s={[0.36, 0.2, 0.02]} c={WIN} />
        <B p={[0.22, 0.03, 0.151]} s={[0.1, 0.2, 0.02]} c="#7c2d12" />
        <Awning y={0.25} z={0.16} w={0.68} c={c.awning} n={5} />
        {/* Patio: two round tables with umbrellas. */}
        {[-0.2, 0.15].map((x) => (
          <group key={x}>
            <Cyl p={[x, 0, 0.41]} r={0.05} h={0.08} c={TRIM} />
            <B raw p={[x, 0.08, 0.41]} s={[0.01, 0.14, 0.01]} c={DARK} />
            <mesh geometry={TENT} material={mat(c.awning)} position={[x, 0.245, 0.41]} scale={[0.18, 0.05, 0.18]} castShadow />
          </group>
        ))}
        <AcUnit p={[0.15, 0.435, -0.25]} />
      </>
    );
  },
  office: (seed) => {
    const c = colorsFor(seed);
    const fins = [-0.45, -0.27, -0.09, 0.09, 0.27, 0.45];
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.62, 0.04, 1.62]} c={CONCRETE} />
        {/* Glass lobby podium with a canopy. */}
        <B p={[0, 0.04, 0]} s={[1.5, 0.3, 1.5]} c="#cbd5e1" />
        <B raw p={[0, 0.06, 0.752]} s={[1.3, 0.22, 0.02]} c="#3f5f80" metal />
        <GlassDoors z={0.762} y={0.04} w={0.28} h={0.21} />
        <B raw p={[0, 0.3, 0.84]} s={[0.6, 0.025, 0.2]} c={DARK} />
        <B raw p={[0, 0.34, 0]} s={[1.52, 0.03, 1.52]} c={TRIM} />
        {/* Tower: glass with vertical fins and slab edges on every side. */}
        <B p={[0, 0.37, 0]} s={[1.1, 2.3, 1.1]} c={c.glass} metal />
        {fins.map((x) => (
          <group key={x}>
            <B raw p={[x, 0.37, 0.56]} s={[0.025, 2.3, 0.04]} c="#e2e8f0" />
            <B raw p={[x, 0.37, -0.56]} s={[0.025, 2.3, 0.04]} c="#e2e8f0" />
            <B raw p={[0.56, 0.37, x]} s={[0.04, 2.3, 0.025]} c="#e2e8f0" />
            <B raw p={[-0.56, 0.37, x]} s={[0.04, 2.3, 0.025]} c="#e2e8f0" />
          </group>
        ))}
        {[0.95, 1.55, 2.15].map((y) => (
          <B key={y} raw p={[0, y, 0]} s={[1.13, 0.035, 1.13]} c="#e2e8f0" />
        ))}
        {/* Crown: setback, mechanical boxes, antenna. */}
        <B raw p={[0, 2.67, 0]} s={[1.16, 0.05, 1.16]} c="#e2e8f0" />
        <B p={[0, 2.72, 0]} s={[0.75, 0.28, 0.75]} c={c.glassTop} metal />
        <B raw p={[0, 3.0, 0]} s={[0.8, 0.03, 0.8]} c="#e2e8f0" />
        <AcUnit p={[0.2, 3.03, 0.15]} />
        <AcUnit p={[-0.2, 3.03, 0.15]} />
        <Cyl p={[0, 3.03, -0.2]} r={0.02} h={0.5} c="#94a3b8" />
      </>
    );
  },
  highrise: (seed) => {
    const c = colorsFor(seed);
    const floors = Array.from({ length: 12 }, (_, i) => 0.35 + i * 0.24);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.4, 0.02, 1.4]} c={CONCRETE} />
        <B p={[0, 0.02, 0]} s={[1.1, 3.2, 1.1]} c={c.wall} />
        {/* Corner columns and a stone base storey. */}
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => (
          <B key={`${a}${b}`} raw p={[a * 0.54, 0.02, b * 0.54]} s={[0.08, 3.2, 0.08]} c={TRIM} />
        ))}
        <B raw p={[0, 0.02, 0]} s={[1.12, 0.3, 1.12]} c="#a8a29e" />
        <Entrance z={0.561} y={0.02} w={0.32} h={0.22} />
        {floors.map((y) => (
          <group key={y}>
            <B p={[0, y, 0.552]} s={[0.9, 0.12, 0.02]} c={c.glass} metal />
            <B p={[0, y, -0.552]} s={[0.9, 0.12, 0.02]} c={c.glass} metal />
            <B p={[0.552, y, 0]} s={[0.02, 0.12, 0.9]} c={c.glass} metal />
            <B p={[-0.552, y, 0]} s={[0.02, 0.12, 0.9]} c={c.glass} metal />
            {/* A slim slab edge under each floor's glass band, flush all round (no balconies). */}
            <B raw p={[0, y - 0.035, 0]} s={[1.125, 0.022, 1.125]} c={TRIM} />
          </group>
        ))}
        <B raw p={[0, 3.22, 0]} s={[1.18, 0.06, 1.18]} c={TRIM} />
        <B p={[-0.08, 3.28, -0.08]} s={[0.46, 0.18, 0.46]} c={c.roof} />
        <WaterTank p={[0.36, 3.28, -0.36]} />
        <AcUnit p={[-0.32, 3.28, 0.38]} />
        <AcUnit p={[0.05, 3.28, 0.38]} />
        <Cyl p={[0.05, 3.46, -0.2]} r={0.02} h={0.4} c="#e5e7eb" />
      </>
    );
  },
  duplex: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 3);
    return (
      <>
        <B raw p={[0, 0, -0.05]} s={[1.84, 0.035, 0.6]} c={FOUND} />
        <B p={[0, 0.035, -0.05]} s={[1.8, 0.48, 0.56]} c={c.wall} />
        <Gable y={0.515} z={-0.05} w={1.8} d={0.56} h={0.26} roof={c.roof} wall={c.wall} />
        <B raw p={[0, 0.035, -0.05]} s={[0.035, 0.475, 0.58]} c={TRIM} />
        {[-1, 1].map((sg) => (
          <group key={sg}>
            <Porch x={sg * 0.3} z={0.27} w={0.22} roof={c.roof} />
            <B p={[sg * 0.3, 0.035, 0.231]} s={[0.1, 0.19, 0.02]} c={door} />
            <ShutterWin x={sg * 0.68} y={0.13} z={0.231} w={0.12} shutter={door} />
            <ShutterWin x={sg * 0.3} y={0.34} z={0.231} w={0.1} h={0.1} shutter={door} />
            <ShutterWin x={sg * 0.68} y={0.34} z={0.231} w={0.1} h={0.1} shutter={door} />
            <SideWin x={sg * 0.901} y={0.13} z={-0.05} />
            <SideWin x={sg * 0.901} y={0.34} z={-0.05} />
            <Chimney p={[sg * 0.72, 0.6, -0.18]} />
          </group>
        ))}
        <WinRow xs={[-0.7, -0.3, 0.3, 0.7]} y={0.2} z={-0.331} />
      </>
    );
  },
  grocery: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 0.96]} c="#4b5563" />
        {[-0.75, -0.45, -0.15, 0.15, 0.45, 0.75].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.33]} s={[0.02, 0.004, 0.22]} c={TRIM} />
        ))}
        <B p={[0, 0.02, -0.2]} s={[1.7, 0.5, 0.52]} c={c.facade} />
        <B raw p={[0, 0.52, -0.2]} s={[1.74, 0.04, 0.56]} c={TRIM} />
        <Parapet y={0.56} z={-0.2} w={1.7} d={0.52} h={0.04} />
        {/* Raised sign panel with lettering over a glazed shop front, a canopy and a cart corral. */}
        <B raw p={[0, 0.5, 0.075]} s={[0.84, 0.18, 0.03]} c={c.band} />
        <Letters y={0.56} z={0.093} n={7} w={0.06} h={0.06} gap={0.1} />
        <B metal p={[0, 0.02, 0.061]} s={[1.3, 0.3, 0.02]} c="#3f5f80" />
        {[-0.6, -0.4, -0.2, 0.2, 0.4, 0.6].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.074]} s={[0.02, 0.3, 0.01]} c={DARK} />
        ))}
        <B raw p={[0, 0.02, 0.075]} s={[0.24, 0.24, 0.01]} c="#1f2937" />
        <B raw p={[0, 0.33, 0.14]} s={[1.5, 0.03, 0.16]} c={c.awning} />
        <B raw p={[0, 0.315, 0.218]} s={[1.5, 0.04, 0.012]} c={TRIM} />
        <B raw p={[0.82, 0.02, 0.2]} s={[0.2, 0.06, 0.06]} c="#9ca3af" />
        <AcUnit p={[0.5, 0.52, -0.32]} />
        <AcUnit p={[-0.5, 0.52, -0.32]} />
        <B raw p={[0, 0.02, -0.465]} s={[1.7, 0.004, 0.02]} c={TRIM} />
      </>
    );
  },
  restaurant: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 3);
    return (
      <>
        <B raw p={[0, 0, -0.05]} s={[0.74, 0.03, 0.64]} c={FOUND} />
        <B p={[0, 0.03, -0.05]} s={[0.7, 0.42, 0.6]} c={c.wall} />
        <B raw p={[0, 0.45, -0.05]} s={[0.76, 0.04, 0.66]} c={TRIM} />
        <Parapet y={0.49} z={-0.05} w={0.72} d={0.62} h={0.035} />
        {[-0.22, 0.22].map((x) => (
          <group key={x}>
            <B p={[x, 0.07, 0.251]} s={[0.16, 0.2, 0.02]} c={WIN} />
          </group>
        ))}
        <B p={[0, 0.03, 0.251]} s={[0.11, 0.22, 0.02]} c={door} />
        <Awning y={0.31} z={0.26} w={0.7} c={c.awning} n={7} />
        {[-0.22, 0.22].map((x) => (
          <group key={x}>
            <Cyl p={[x, 0, 0.41]} r={0.05} h={0.08} c={TRIM} />
            <B raw p={[x, 0.08, 0.41]} s={[0.01, 0.1, 0.01]} c={DARK} />
            <mesh geometry={TENT} material={mat(c.awning)} position={[x, 0.2, 0.41]} scale={[0.17, 0.05, 0.17]} castShadow />
          </group>
        ))}
        <B raw p={[0.2, 0.49, -0.22]} s={[0.08, 0.14, 0.08]} c="#9ca3af" />
        <B raw p={[0.2, 0.63, -0.22]} s={[0.11, 0.02, 0.11]} c="#6b7280" />
      </>
    );
  },
  clothing: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 3);
    return (
      <>
        <B raw p={[0, 0, -0.05]} s={[0.7, 0.025, 0.64]} c={FOUND} />
        <B p={[0, 0.025, -0.05]} s={[0.66, 0.62, 0.6]} c={c.facade} />
        <B raw p={[0, 0.025, 0.252]} s={[0.66, 0.035, 0.02]} c={DARK} />
        <B metal p={[-0.07, 0.06, 0.251]} s={[0.42, 0.21, 0.02]} c="#3f5f80" />
        <B raw p={[-0.07, 0.06, 0.262]} s={[0.02, 0.21, 0.008]} c={DARK} />
        <B p={[0.23, 0.025, 0.251]} s={[0.1, 0.24, 0.02]} c={door} />
        <Awning y={0.3} z={0.26} w={0.66} c={c.awning} n={6} />
        {[-0.17, 0.17].map((x) => (
          <group key={x}>
            <B p={[x, 0.44, 0.251]} s={[0.13, 0.14, 0.02]} c={WIN} />
            <B raw p={[x, 0.4, 0.275]} s={[0.15, 0.03, 0.04]} c="#166534" />
          </group>
        ))}
        <SideRow x={0.331} zs={[-0.2, 0.05]} y={0.44} w={0.11} h={0.13} />
        <SideRow x={-0.331} zs={[-0.2, 0.05]} y={0.44} w={0.11} h={0.13} />
        <B raw p={[0, 0.645, -0.05]} s={[0.7, 0.04, 0.64]} c={TRIM} />
        <Parapet y={0.685} z={-0.05} w={0.66} d={0.6} h={0.03} />
      </>
    );
  },
  bank: (seed) => {
    const c = colorsFor(seed);
    const stone = isChosenScheme(seed) ? c.wall : "#f5f5f4";
    return (
      <>
        <B raw p={[0, 0, -0.04]} s={[0.8, 0.06, 0.7]} c={CONCRETE} />
        <Steps z={0.31} w={0.56} n={3} rise={0.02} run={0.03} />
        <B wall p={[0, 0.06, -0.13]} s={[0.66, 0.42, 0.42]} c={stone} />
        {[-0.26, -0.09, 0.09, 0.26].map((x) => (
          <group key={x}>
            <B raw p={[x, 0.06, 0.23]} s={[0.075, 0.025, 0.075]} c="#e7e5e4" />
            <Cyl p={[x, 0.085, 0.23]} r={0.028} h={0.36} c="#fafaf9" />
            <B raw p={[x, 0.445, 0.23]} s={[0.075, 0.025, 0.075]} c="#e7e5e4" />
          </group>
        ))}
        {/* Entablature over the columns and the whole hall, a cornice, then the temple roof on top of it. */}
        <B raw p={[0, 0.47, -0.05]} s={[0.74, 0.065, 0.64]} c="#e7e5e4" />
        <B raw p={[0, 0.485, 0.272]} s={[0.28, 0.04, 0.01]} c="#ca8a04" />
        <B raw p={[0, 0.535, -0.05]} s={[0.8, 0.018, 0.7]} c="#d6d3d1" />
        <Pediment y={0.553} z={-0.05} w={0.78} d={0.68} h={0.15} c="#e7e5e4" />
        <B p={[0, 0.06, 0.081]} s={[0.12, 0.26, 0.02]} c="#713f12" />
        <SideRow x={0.331} zs={[-0.26, -0.04]} y={0.16} w={0.09} h={0.2} />
        <SideRow x={-0.331} zs={[-0.26, -0.04]} y={0.16} w={0.09} h={0.2} />
      </>
    );
  },
  hotel: (seed) => {
    const c = colorsFor(seed);
    const floors = Array.from({ length: 7 }, (_, i) => 0.5 + i * 0.24);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 1.94]} c={CONCRETE} />
        <B p={[0, 0.02, -0.1]} s={[1.6, 0.34, 1.3]} c={c.facade} />
        <B metal p={[0, 0.05, 0.551]} s={[1.3, 0.26, 0.02]} c="#3f5f80" />
        <GlassDoors z={0.561} y={0.02} w={0.28} h={0.22} />
        <B raw p={[0, 0.3, 0.72]} s={[0.7, 0.03, 0.34]} c={DARK} />
        <B raw p={[0, 0.285, 0.89]} s={[0.7, 0.045, 0.012]} c="#ca8a04" />
        {[-0.32, 0.32].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.86]} s={[0.025, 0.28, 0.025]} c={TRIM} />
        ))}
        <B raw p={[0, 0.36, -0.1]} s={[1.64, 0.04, 1.34]} c={TRIM} />
        <B p={[0, 0.4, -0.25]} s={[1.2, 1.9, 0.9]} c={c.wall} />
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => (
          <B key={`${a}${b}`} raw p={[a * 0.59, 0.4, -0.25 + b * 0.44]} s={[0.05, 1.9, 0.05]} c={TRIM} />
        ))}
        {floors.map((y) => (
          <group key={y}>
            <WinRow xs={[-0.44, -0.22, 0, 0.22, 0.44]} y={y} z={0.201} w={0.13} />
            <WinRow xs={[-0.44, -0.22, 0, 0.22, 0.44]} y={y} z={-0.701} w={0.13} />
            <SideRow x={0.601} zs={[-0.55, -0.25, 0.05]} y={y} />
            <SideRow x={-0.601} zs={[-0.55, -0.25, 0.05]} y={y} />
          </group>
        ))}
        <B raw p={[0, 2.3, -0.25]} s={[1.26, 0.06, 0.96]} c={TRIM} />
        <Parapet y={2.36} z={-0.25} w={1.2} d={0.9} h={0.04} />
        <B raw p={[0, 2.36, 0.17]} s={[0.72, 0.16, 0.03]} c={c.band} />
        <Letters y={2.4} z={0.188} n={5} w={0.08} h={0.09} gap={0.12} c="#fde047" />
        <AcUnit p={[0.35, 2.36, -0.45]} />
        <WaterTank p={[-0.35, 2.36, -0.45]} />
      </>
    );
  },
  cinema: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 1.94]} c="#4b5563" />
        <B raw p={[0, 0.02, 0.5]} s={[1.6, 0.012, 0.3]} c={CONCRETE} />
        <B p={[0, 0.02, -0.25]} s={[1.6, 0.9, 1.2]} c={c.wall} />
        <B raw p={[0, 0.92, -0.25]} s={[1.64, 0.04, 1.24]} c={TRIM} />
        <Parapet y={0.96} z={-0.25} w={1.6} d={1.2} h={0.04} />
        <B metal p={[0, 0.02, 0.351]} s={[0.7, 0.28, 0.02]} c="#3f5f80" />
        {[-0.175, 0, 0.175].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.363]} s={[0.02, 0.28, 0.008]} c={DARK} />
        ))}
        <GlassDoors z={0.367} y={0.02} w={0.3} h={0.22} />
        {/* Marquee with a letter board and a row of bulbs, a vertical blade sign, poster cases. */}
        <B raw p={[0, 0.32, 0.5]} s={[1.1, 0.1, 0.3]} c={c.accent} />
        <B raw p={[0, 0.42, 0.6]} s={[1.0, 0.14, 0.03]} c={TRIM} />
        <Letters y={0.47} z={0.618} n={10} w={0.05} h={0.05} gap={0.09} c={DARK} />
        <Letters y={0.36} z={0.652} n={14} w={0.025} h={0.025} gap={0.075} c="#fde047" />
        <B raw p={[0.62, 0.42, 0.42]} s={[0.05, 0.46, 0.16]} c={c.band} />
        {[0, 1, 2, 3, 4].map((i) => (
          <B key={i} raw p={[0.646, 0.46 + i * 0.08, 0.42]} s={[0.008, 0.055, 0.1]} c="#fde047" />
        ))}
        {[-0.55, 0.5].map((x) => (
          <B key={x} raw p={[x, 0.08, 0.352]} s={[0.15, 0.2, 0.012]} c={c.band} />
        ))}
        <AcUnit p={[0.4, 0.96, -0.5]} />
        <AcUnit p={[-0.4, 0.96, -0.5]} />
      </>
    );
  },
  police: (seed) => {
    const c = colorsFor(seed);
    const chosen = isChosenScheme(seed);
    const wall = chosen ? c.wall : "#e2e8f0";
    const blue = chosen ? c.roof : "#1e3a8a";
    return (
      <>
        <B raw p={[0, 0, 0]} s={[0.94, 0.02, 0.94]} c={CONCRETE} />
        <B wall p={[0, 0.02, -0.12]} s={[0.74, 0.56, 0.5]} c={wall} />
        <B raw p={[0, 0.29, 0.131]} s={[0.74, 0.03, 0.02]} c={blue} />
        <B raw p={[0, 0.4, 0.132]} s={[0.42, 0.08, 0.02]} c={blue} />
        <Letters y={0.415} z={0.144} n={6} gap={0.06} />
        <Steps z={0.13} w={0.26} n={2} rise={0.02} run={0.03} />
        <B p={[0, 0.06, 0.131]} s={[0.15, 0.2, 0.02]} c="#1e3a5f" />
        <B raw p={[0, 0.26, 0.19]} s={[0.3, 0.02, 0.12]} c={blue} />
        {[-0.17, 0.17].map((x) => (
          <group key={x}>
            <Cyl p={[x, 0.02, 0.22]} r={0.01} h={0.2} c={DARK} />
            <B raw p={[x, 0.22, 0.22]} s={[0.04, 0.04, 0.04]} c="#3b82f6" />
          </group>
        ))}
        <WinRow xs={[-0.27, 0.27]} y={0.1} z={0.131} w={0.13} h={0.13} />
        <WinRow xs={[-0.27, 0.27]} y={0.37} z={0.131} w={0.1} h={0.12} />
        <SideRow x={0.371} zs={[-0.25, 0]} y={0.1} />
        <SideRow x={0.371} zs={[-0.25, 0]} y={0.37} />
        <SideRow x={-0.371} zs={[-0.25, 0]} y={0.1} />
        <SideRow x={-0.371} zs={[-0.25, 0]} y={0.37} />
        <WinRow xs={[-0.2, 0.2]} y={0.37} z={-0.371} />
        <B raw p={[0, 0.58, -0.12]} s={[0.78, 0.04, 0.54]} c={blue} />
        <Parapet y={0.62} z={-0.12} w={0.74} d={0.5} h={0.03} c={blue} />
        <Cyl p={[0.25, 0.62, -0.25]} r={0.012} h={0.35} c="#9ca3af" />
        <Car p={[0.3, 0.02, 0.33]} c="#111827" police />
        <Cyl p={[-0.38, 0.02, 0.36]} r={0.01} h={0.6} c="#e5e7eb" />
        <B raw p={[-0.325, 0.52, 0.36]} s={[0.1, 0.065, 0.006]} c="#1d4ed8" />
      </>
    );
  },
  fire_station: (seed) => {
    const c = colorsFor(seed);
    const red = isChosenScheme(seed) ? c.wall : "#9a3b2e";
    return (
      <>
        <B raw p={[0, 0, 0]} s={[0.96, 0.02, 0.96]} c={CONCRETE} />
        <B wall p={[-0.08, 0.02, -0.04]} s={[0.64, 0.58, 0.6]} c={red} />
        {[-0.24, 0.08].map((x) => (
          <group key={x}>
            <B raw p={[x, 0.02, 0.262]} s={[0.26, 0.31, 0.02]} c={TRIM} />
            <B raw p={[x, 0.02, 0.27]} s={[0.22, 0.28, 0.012]} c="#e5e7eb" />
            <B raw p={[x, 0.2, 0.278]} s={[0.2, 0.045, 0.006]} c="#93c5fd" />
            {[0.07, 0.13].map((y) => (
              <B key={y} raw p={[x, 0.02 + y, 0.278]} s={[0.22, 0.006, 0.004]} c="#9ca3af" />
            ))}
          </group>
        ))}
        <B raw p={[-0.08, 0.35, 0.262]} s={[0.64, 0.03, 0.02]} c={TRIM} />
        <WinRow xs={[-0.32, 0.16]} y={0.43} z={0.261} w={0.1} h={0.1} />
        <SideRow x={-0.401} zs={[-0.2, 0.05]} y={0.1} />
        <SideRow x={-0.401} zs={[-0.2, 0.05]} y={0.4} />
        <B raw p={[-0.08, 0.6, -0.04]} s={[0.68, 0.035, 0.64]} c="#f5f5f4" />
        <Parapet x={-0.08} y={0.635} z={-0.04} w={0.64} d={0.6} h={0.03} c="#f5f5f4" />
        {/* Hose-drying tower with a louvred top and a little pitched cap. */}
        <B wall p={[0.34, 0.02, -0.16]} s={[0.22, 0.95, 0.22]} c={red} />
        <B p={[0.34, 0.5, -0.049]} s={[0.08, 0.14, 0.02]} c={WIN} />
        <B p={[0.34, 0.02, -0.049]} s={[0.09, 0.19, 0.02]} c="#7f1d1d" />
        {[0.76, 0.81, 0.86].map((y) => (
          <B key={y} raw p={[0.34, y, -0.047]} s={[0.12, 0.025, 0.012]} c={DARK} />
        ))}
        <B raw p={[0.34, 0.97, -0.16]} s={[0.26, 0.04, 0.26]} c="#f5f5f4" />
        <Pediment x={0.34} y={1.01} z={-0.16} w={0.26} d={0.26} h={0.09} c="#7f1d1d" />
      </>
    );
  },
  clinic: (seed) => {
    const c = colorsFor(seed);
    const chosen = isChosenScheme(seed);
    const white = chosen ? c.wall : "#f8fafc";
    const side = chosen ? c.facade : "#e2e8f0";
    return (
      <>
        <B raw p={[0, 0, 0]} s={[0.94, 0.02, 0.94]} c={CONCRETE} />
        <B p={[-0.1, 0.02, -0.06]} s={[0.56, 0.46, 0.6]} c={white} />
        <B wall p={[0.24, 0.02, -0.06]} s={[0.3, 0.52, 0.62]} c={side} />
        <GlassDoors x={-0.14} z={0.241} y={0.02} w={0.2} h={0.22} />
        <B raw p={[-0.14, 0.28, 0.32]} s={[0.36, 0.025, 0.18]} c={TRIM} />
        {[-0.3, 0.02].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.4]} s={[0.018, 0.26, 0.018]} c={TRIM} />
        ))}
        <B raw p={[-0.14, 0.37, 0.242]} s={[0.12, 0.04, 0.012]} c="#dc2626" />
        <B raw p={[-0.14, 0.33, 0.242]} s={[0.04, 0.12, 0.012]} c="#dc2626" />
        <WinRow xs={[0.24]} y={0.1} z={0.251} w={0.2} h={0.13} />
        <WinRow xs={[0.24]} y={0.32} z={0.251} w={0.2} h={0.13} />
        <SideRow x={0.391} zs={[-0.22, 0.08]} y={0.1} />
        <SideRow x={0.391} zs={[-0.22, 0.08]} y={0.32} />
        <SideRow x={-0.381} zs={[-0.2, 0.06]} y={0.16} />
        <B raw p={[-0.1, 0.48, -0.06]} s={[0.58, 0.03, 0.62]} c={TRIM} />
        <Parapet x={0.24} y={0.54} z={-0.06} w={0.3} d={0.62} h={0.03} />
        <AcUnit p={[-0.15, 0.51, -0.2]} />
        <B raw p={[0.24, 0.02, 0.36]} s={[0.18, 0.03, 0.05]} c="#78350f" />
      </>
    );
  },
  hospital: (seed) => {
    const c = colorsFor(seed);
    const chosen = isChosenScheme(seed);
    const white = chosen ? c.wall : "#f8fafc";
    const wing = chosen ? c.facade : "#f1f5f9";
    const xs = [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6];
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 1.94]} c={CONCRETE} />
        <B raw p={[0, 0.02, 0.6]} s={[1.3, 0.006, 0.42]} c="#9ca3af" />
        <B wall p={[0, 0.02, -0.3]} s={[1.5, 1.0, 1.0]} c={white} />
        {[0.12, 0.42, 0.72].map((y) => (
          <group key={y}>
            <WinRow xs={y === 0.12 ? [-0.6, -0.36, 0.36, 0.6] : xs} y={y} z={0.201} w={0.15} h={0.16} c="#bae6fd" />
            <WinRow xs={xs} y={y} z={-0.801} w={0.15} h={0.16} c="#bae6fd" />
            <SideRow x={0.751} zs={[-0.6, -0.3, 0]} y={y} w={0.15} h={0.16} />
            <SideRow x={-0.751} zs={[-0.6, -0.3, 0]} y={y} w={0.15} h={0.16} />
            <B raw p={[0, y + 0.21, -0.3]} s={[1.52, 0.02, 1.02]} c="#cbd5e1" />
          </group>
        ))}
        <B wall p={[-0.4, 1.02, -0.3]} s={[0.6, 0.6, 0.8]} c={wing} />
        {[1.12, 1.38].map((y) => (
          <group key={y}>
            {/* The top row leaves the middle free for the red cross. */}
            <WinRow xs={y > 1.2 ? [-0.58, -0.22] : [-0.58, -0.4, -0.22]} y={y} z={0.101} w={0.12} c="#bae6fd" />
            <SideRow x={-0.701} zs={[-0.5, -0.3, -0.1]} y={y} />
          </group>
        ))}
        <B raw p={[-0.4, 1.4, 0.112]} s={[0.2, 0.06, 0.02]} c="#dc2626" />
        <B raw p={[-0.4, 1.33, 0.112]} s={[0.06, 0.2, 0.02]} c="#dc2626" />
        <B raw p={[-0.4, 1.62, -0.3]} s={[0.62, 0.03, 0.82]} c={TRIM} />
        <B raw p={[0, 1.02, -0.3]} s={[1.54, 0.03, 1.04]} c={TRIM} />
        {/* Helipad on the low roof. */}
        <B raw p={[0.4, 1.05, -0.3]} s={[0.5, 0.012, 0.5]} c="#64748b" />
        <B raw p={[0.33, 1.06, -0.3]} s={[0.03, 0.004, 0.2]} c={TRIM} />
        <B raw p={[0.47, 1.06, -0.3]} s={[0.03, 0.004, 0.2]} c={TRIM} />
        <B raw p={[0.4, 1.06, -0.3]} s={[0.14, 0.004, 0.03]} c={TRIM} />
        {/* Emergency entrance with a canopy and an ambulance. */}
        <GlassDoors z={0.201} y={0.02} w={0.3} h={0.23} />
        <B raw p={[0, 0.3, 0.4]} s={[0.7, 0.03, 0.4]} c={TRIM} />
        {[-0.32, 0.32].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.58]} s={[0.025, 0.28, 0.025]} c={TRIM} />
        ))}
        <Car p={[0.55, 0.02, 0.62]} c="#f8fafc" />
        <B raw p={[0.55, 0.05, 0.62]} s={[0.104, 0.012, 0.2]} c="#dc2626" />
      </>
    );
  },
  small_factory: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[0.9, 0.02, 0.9]} c={CONCRETE} />
        <B p={[-0.05, 0.02, -0.05]} s={[0.62, 0.36, 0.56]} c={c.siding} />
        {/* Sawtooth roof: three sloped bays with north-light glazing. */}
        {[-0.26, -0.05, 0.16].map((x) => (
          <group key={x}>
            <B roof p={[x + 0.02, 0.43, -0.05]} rot={[0, 0, 0.62]} s={[0.25, 0.022, 0.58]} c={c.roof} />
            <B metal p={[x + 0.095, 0.38, -0.05]} s={[0.012, 0.13, 0.54]} c="#3f5f80" />
          </group>
        ))}
        <RollDoor x={-0.13} z={0.231} w={0.22} h={0.22} />
        <B p={[0.14, 0.02, 0.231]} s={[0.08, 0.17, 0.02]} c="#3f3f46" />
        <WinRow xs={[0.14]} y={0.24} z={0.231} w={0.1} h={0.07} />
        <Stack p={[0.3, 0.02, -0.25]} r={0.055} h={0.75} band={c.accent} />
        <B raw p={[0.33, 0.02, 0.32]} s={[0.12, 0.1, 0.12]} c="#b45309" />
      </>
    );
  },
  warehouse: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 0.96]} c={CONCRETE} />
        <B p={[0, 0.02, -0.1]} s={[1.7, 0.5, 0.62]} c={c.siding} />
        <B raw p={[0, 0.52, -0.1]} s={[1.74, 0.03, 0.66]} c={c.sidingDark} />
        {[-0.5, 0, 0.5].map((x) => (
          <B key={x} raw p={[x, 0.55, -0.1]} s={[0.24, 0.02, 0.4]} c="#bfdbfe" />
        ))}
        {/* Three roll-up doors at ground level under a canopy, and a door for people at the end. */}
        {[-0.5, 0, 0.5].map((x) => (
          <RollDoor key={x} x={x} z={0.211} w={0.3} h={0.3} />
        ))}
        <B raw p={[0, 0.38, 0.29]} s={[1.6, 0.025, 0.18]} c={c.sidingDark} />
        <B p={[-0.78, 0.02, 0.211]} s={[0.09, 0.19, 0.02]} c="#3f3f46" />
        <Truck p={[0.5, 0.02, 0.42]} c={c.accent} />
      </>
    );
  },
  factory: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 1.94]} c={CONCRETE} />
        <B p={[-0.15, 0.02, 0.05]} s={[1.2, 0.68, 1.1]} c={c.siding} />
        {[-0.6, -0.3, 0, 0.3].map((x) => (
          <group key={x}>
            <B roof p={[x + 0.02, 0.78, 0.05]} rot={[0, 0, 0.62]} s={[0.36, 0.025, 1.12]} c={c.roof} />
            <B metal p={[x + 0.13, 0.7, 0.05]} s={[0.012, 0.18, 1.06]} c="#3f5f80" />
          </group>
        ))}
        <B p={[0.6, 0.02, -0.35]} s={[0.6, 0.45, 0.6]} c={c.sidingDark} />
        <Parapet x={0.6} y={0.47} z={-0.35} w={0.6} d={0.6} h={0.03} c="#9ca3af" />
        {[-0.45, 0.05].map((x) => (
          <Stack key={x} p={[x, 0.7, -0.3]} r={0.1} h={0.85} band={c.accent} />
        ))}
        {/* Silos and a pipe bridge to the side block. */}
        {[0.6, 0.84].map((x) => (
          <group key={x}>
            <Cyl p={[x, 0.02, 0.32]} r={0.11} h={0.6} c="#d6d3d1" />
            <mesh geometry={TENT} material={mat("#a8a29e")} position={[x, 0.66, 0.32]} scale={[0.23, 0.12, 0.23]} castShadow />
          </group>
        ))}
        <B raw p={[0.72, 0.4, 0.07]} s={[0.04, 0.04, 0.26]} c="#9ca3af" />
        <B raw p={[0.72, 0.4, 0.21]} s={[0.26, 0.04, 0.04]} c="#9ca3af" />
        <RollDoor x={-0.35} z={0.601} w={0.36} h={0.36} />
        <B p={[0.1, 0.02, 0.601]} s={[0.1, 0.2, 0.02]} c="#3f3f46" />
        <WinRow xs={[0.1, 0.28]} y={0.42} z={0.601} w={0.12} h={0.1} />
        <WinRow xs={[-0.55, -0.15]} y={0.42} z={0.601} w={0.14} h={0.1} />
        <Truck p={[-0.75, 0.02, 0.78]} c={c.accent} />
      </>
    );
  },
  workshop: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 1.94]} c={CONCRETE} />
        <B p={[-0.2, 0.02, -0.15]} s={[1.3, 0.55, 1.2]} c={c.siding} />
        {[-0.68, -0.36, -0.04, 0.28].map((x) => (
          <group key={x}>
            <B roof p={[x + 0.02, 0.64, -0.15]} rot={[0, 0, 0.62]} s={[0.38, 0.025, 1.22]} c={c.sidingDark} />
            <B metal p={[x + 0.14, 0.57, -0.15]} s={[0.012, 0.17, 1.16]} c="#3f5f80" />
          </group>
        ))}
        <RollDoor x={-0.45} z={0.451} w={0.42} h={0.38} />
        <RollDoor x={0.05} z={0.451} w={0.3} h={0.32} />
        <SideRow x={-0.851} zs={[-0.5, -0.15, 0.2]} y={0.25} w={0.16} h={0.1} />
        <SideRow x={0.451} zs={[-0.5, -0.15, 0.2]} y={0.25} w={0.16} h={0.1} />
        <Stack p={[0.3, 0.57, -0.55]} r={0.06} h={0.45} band={c.accent} />
        <B raw p={[0.72, 0.02, 0.55]} s={[0.22, 0.18, 0.22]} c="#b45309" />
        <B raw p={[0.72, 0.2, 0.55]} s={[0.16, 0.14, 0.16]} c="#92400e" />
        <B raw p={[0.55, 0.02, 0.78]} s={[0.2, 0.16, 0.2]} c="#a16207" />
        <B raw p={[0.7, 0.02, 0.15]} s={[0.3, 0.08, 0.14]} c="#a16207" />
      </>
    );
  },
  distribution: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[2.94, 0.02, 2.94]} c="#4b5563" />
        <B p={[0, 0.02, -0.45]} s={[2.6, 0.7, 1.7]} c={c.siding} />
        <B raw p={[0, 0.72, -0.45]} s={[2.64, 0.035, 1.74]} c={c.sidingDark} />
        {[-0.9, -0.3, 0.3, 0.9].map((x) => (
          <B key={x} raw p={[x, 0.755, -0.45]} s={[0.3, 0.02, 1.2]} c="#bfdbfe" />
        ))}
        <AcUnit p={[1.0, 0.755, -1.1]} />
        <AcUnit p={[-1.0, 0.755, -1.1]} />
        {/* Six bays shifted left so the people door at the right end has its own stretch of wall. */}
        {Array.from({ length: 6 }, (_, i) => -1.08 + i * 0.4).map((x) => (
          <RollDoor key={x} x={x} z={0.401} w={0.28} h={0.34} />
        ))}
        <B raw p={[0, 0.44, 0.48]} s={[2.6, 0.025, 0.16]} c={c.sidingDark} />
        <B p={[1.19, 0.02, 0.401]} s={[0.09, 0.19, 0.02]} c="#3f3f46" />
        {[-0.88, -0.08, 0.72].map((x) => (
          <B key={x} raw p={[x, 0.02, 1.0]} s={[0.02, 0.004, 0.7]} c="#facc15" />
        ))}
        <Truck p={[-0.68, 0.02, 0.85]} c={c.accent} long />
        <Truck p={[0.52, 0.02, 0.85]} c="#f8fafc" long />
      </>
    );
  },
  high_school: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 3);
    const xs = [-0.6, -0.4, -0.2, 0.2, 0.4, 0.6];
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 1.94]} c="#86efac" />
        {/* Running track and field out front. */}
        <B raw p={[0, 0.02, 0.45]} s={[1.6, 0.01, 0.7]} c="#c2410c" />
        <B raw p={[0, 0.03, 0.45]} s={[1.3, 0.01, 0.42]} c="#4ade80" />
        <B raw p={[0, 0.042, 0.45]} s={[0.012, 0.002, 0.42]} c={TRIM} />
        {[-0.62, 0.62].map((x) => (
          <B key={x} raw p={[x, 0.04, 0.45]} s={[0.012, 0.08, 0.12]} c={TRIM} />
        ))}
        <B raw p={[0, 0.02, -0.45]} s={[1.64, 0.035, 0.84]} c={FOUND} />
        <B p={[0, 0.055, -0.45]} s={[1.6, 0.6, 0.8]} c={c.facade} />
        {/* Taller entrance block with a pediment, steps and glass doors. */}
        <B p={[0, 0.055, -0.1]} s={[0.4, 0.66, 0.16]} c={c.facade} />
        <Pediment y={0.715} z={-0.1} w={0.44} d={0.18} h={0.1} c={TRIM} />
        <B metal p={[0, 0.055, -0.011]} s={[0.16, 0.24, 0.02]} c="#3f5f80" />
        <B raw p={[0, 0.4, -0.009]} s={[0.24, 0.06, 0.012]} c={c.band} />
        <Letters y={0.415} z={-0.002} n={4} gap={0.05} w={0.03} h={0.03} />
        <Steps z={-0.02} w={0.3} n={2} rise={0.025} run={0.03} />
        <WinRow xs={xs} y={0.17} z={-0.041} w={0.14} h={0.14} />
        <WinRow xs={xs} y={0.42} z={-0.041} w={0.14} h={0.14} />
        <WinRow xs={[...xs, 0]} y={0.17} z={-0.861} w={0.14} h={0.14} />
        <WinRow xs={[...xs, 0]} y={0.42} z={-0.861} w={0.14} h={0.14} />
        <SideRow x={0.811} zs={[-0.7, -0.45, -0.2]} y={0.17} />
        <SideRow x={0.811} zs={[-0.7, -0.45, -0.2]} y={0.42} />
        <SideRow x={-0.811} zs={[-0.7, -0.45, -0.2]} y={0.17} />
        <SideRow x={-0.811} zs={[-0.7, -0.45, -0.2]} y={0.42} />
        <B raw p={[0, 0.655, -0.45]} s={[1.64, 0.035, 0.84]} c={TRIM} />
        <Parapet y={0.69} z={-0.45} w={1.6} d={0.8} h={0.03} />
        <AcUnit p={[0.5, 0.69, -0.6]} />
        <Cyl p={[-0.85, 0.02, -0.02]} r={0.012} h={0.75} c="#e5e7eb" />
        <B raw p={[-0.79, 0.65, -0.02]} s={[0.12, 0.07, 0.006]} c={c.accent} />
        <B p={[0.25, 0.055, -0.041]} s={[0.1, 0.2, 0.02]} c={door} />
      </>
    );
  },
  library: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 0.96]} c={CONCRETE} />
        <B raw p={[0, 0.02, -0.06]} s={[1.66, 0.06, 0.72]} c="#d6d3d1" />
        <Steps z={0.3} w={0.6} n={3} rise={0.02} run={0.03} />
        <B wall p={[0, 0.08, -0.14]} s={[1.6, 0.46, 0.5]} c="#e7e5e4" />
        {Array.from({ length: 6 }, (_, i) => -0.6 + i * 0.24).map((x) => (
          <group key={x}>
            <B raw p={[x, 0.08, 0.22]} s={[0.075, 0.025, 0.075]} c="#d6d3d1" />
            <Cyl p={[x, 0.105, 0.22]} r={0.028} h={0.38} c="#fafaf9" />
            <B raw p={[x, 0.485, 0.22]} s={[0.075, 0.025, 0.075]} c="#d6d3d1" />
          </group>
        ))}
        <B raw p={[0, 0.51, 0.04]} s={[1.66, 0.07, 0.42]} c="#d6d3d1" />
        <Letters y={0.525} z={0.252} n={7} w={0.04} h={0.04} gap={0.07} c="#57534e" />
        <Pediment y={0.58} z={0.04} w={0.7} d={0.42} h={0.13} c="#d6d3d1" />
        <B roof p={[0, 0.58, -0.14]} s={[1.66, 0.04, 0.54]} c={c.roof} />
        <B p={[0, 0.08, 0.111]} s={[0.14, 0.26, 0.02]} c="#713f12" />
        <WinRow xs={[-0.45, -0.25, 0.25, 0.45]} y={0.17} z={0.111} w={0.1} h={0.22} />
        <SideRow x={0.801} zs={[-0.25, -0.05]} y={0.17} w={0.1} h={0.22} />
        <SideRow x={-0.801} zs={[-0.25, -0.05]} y={0.17} w={0.1} h={0.22} />
      </>
    );
  },
  community: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 3);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 0.96]} c="#86efac" />
        <B raw p={[-0.25, 0.02, -0.08]} s={[1.24, 0.03, 0.66]} c={FOUND} />
        <B p={[-0.25, 0.05, -0.08]} s={[1.2, 0.42, 0.62]} c={c.wall} />
        <Gable x={-0.25} z={-0.08} y={0.47} w={1.2} d={0.62} h={0.24} roof={c.roof} wall={c.wall} />
        <Porch x={-0.25} z={0.28} w={0.4} roof={c.roof} />
        <B p={[-0.25, 0.05, 0.231]} s={[0.16, 0.2, 0.02]} c={door} />
        <WinRow xs={[-0.68, -0.52, 0.02, 0.18]} y={0.17} z={0.231} w={0.11} h={0.16} />
        <B raw p={[-0.25, 0.32, 0.232]} s={[0.4, 0.06, 0.012]} c={c.band} />
        <Letters x={-0.25} y={0.335} z={0.24} n={5} gap={0.06} w={0.035} h={0.03} />
        <SideRow x={0.351} zs={[-0.25, 0.05]} y={0.17} />
        <SideRow x={-0.851} zs={[-0.25, 0.05]} y={0.17} />
        <Chimney p={[-0.6, 0.55, -0.2]} />
        {/* A paved circle with benches and a little garden. */}
        <Cyl p={[0.65, 0.02, 0.1]} r={0.22} h={0.012} c="#e7e5e4" />
        <Cyl p={[0.65, 0.032, 0.1]} r={0.08} h={0.03} c="#166534" />
        {[0.5, 0.8].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.38]} s={[0.18, 0.03, 0.05]} c="#78350f" />
        ))}
      </>
    );
  },
  gym: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 0.96]} c={CONCRETE} />
        <B p={[0, 0.02, -0.08]} s={[1.6, 0.55, 0.62]} c={c.facade} />
        {/* Curved-look roof in three steps, a glass front showing the floor, and a big sign. */}
        <B raw p={[0, 0.57, -0.08]} s={[1.64, 0.03, 0.66]} c={DARK} />
        <B raw p={[0, 0.6, -0.08]} s={[1.5, 0.04, 0.46]} c={DARK} />
        <B raw p={[0, 0.64, -0.08]} s={[1.3, 0.025, 0.22]} c={DARK} />
        <B metal p={[0, 0.02, 0.231]} s={[1.2, 0.36, 0.02]} c={c.glass} />
        {[-0.4, -0.2, 0, 0.2, 0.4].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.243]} s={[0.018, 0.36, 0.01]} c={DARK} />
        ))}
        <B raw p={[0, 0.42, 0.242]} s={[0.66, 0.1, 0.02]} c={c.accent} />
        <Letters y={0.44} z={0.255} n={3} w={0.06} h={0.05} gap={0.12} />
        <B raw p={[-0.16, 0.455, 0.255]} s={[0.05, 0.03, 0.01]} c={DARK} />
        <B raw p={[0.16, 0.455, 0.255]} s={[0.05, 0.03, 0.01]} c={DARK} />
        <AcUnit p={[0.55, 0.57, -0.25]} />
        {[-0.7, 0.6].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.38]} s={[0.12, 0.08, 0.06]} c="#4b5563" />
        ))}
      </>
    );
  },
  museum: (seed) => {
    const c = colorsFor(seed);
    const stone = isChosenScheme(seed) ? c.wall : "#f5f5f4";
    return (
      <>
        <B raw p={[0, 0, 0]} s={[2.94, 0.02, 0.96]} c={CONCRETE} />
        <B raw p={[0, 0.02, -0.08]} s={[2.6, 0.06, 0.74]} c="#e7e5e4" />
        <Steps z={0.29} w={1.0} n={3} rise={0.02} run={0.03} />
        <B wall p={[0, 0.08, -0.16]} s={[2.4, 0.5, 0.5]} c={stone} />
        {Array.from({ length: 10 }, (_, i) => -1.08 + i * 0.24).map((x) => (
          <group key={x}>
            <B raw p={[x, 0.08, 0.2]} s={[0.07, 0.025, 0.07]} c="#e7e5e4" />
            <Cyl p={[x, 0.105, 0.2]} r={0.028} h={0.43} c="#fafaf9" />
            <B raw p={[x, 0.535, 0.2]} s={[0.07, 0.025, 0.07]} c="#e7e5e4" />
          </group>
        ))}
        <B raw p={[0, 0.56, 0.02]} s={[2.5, 0.07, 0.42]} c="#e7e5e4" />
        <B raw p={[0, 0.575, 0.232]} s={[0.4, 0.04, 0.01]} c="#ca8a04" />
        <Pediment y={0.63} z={0.02} w={1.2} d={0.42} h={0.18} c="#e7e5e4" />
        <B roof p={[0, 0.63, -0.16]} s={[2.5, 0.04, 0.54]} c="#d6d3d1" />
        <B p={[0, 0.08, 0.091]} s={[0.2, 0.3, 0.02]} c="#713f12" />
        {/* Banners between the columns and planters at the ends. */}
        {[-0.6, 0.6].map((x) => (
          <B key={x} raw p={[x, 0.22, 0.093]} s={[0.08, 0.24, 0.006]} c={c.accent} />
        ))}
        {[-1.2, 1.2].map((x) => (
          <group key={x}>
            <B raw p={[x, 0.02, 0.38]} s={[0.16, 0.08, 0.16]} c="#a8a29e" />
            <B raw p={[x, 0.1, 0.38]} s={[0.12, 0.06, 0.12]} c="#166534" />
          </group>
        ))}
      </>
    );
  },
  bus_station: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[0.94, 0.02, 0.94]} c="#4b5563" />
        <B raw p={[0, 0.02, 0.32]} s={[0.8, 0.03, 0.14]} c={CONCRETE} />
        <B p={[0, 0.02, -0.3]} s={[0.8, 0.32, 0.26]} c={c.wall} />
        <B metal p={[0, 0.02, -0.169]} s={[0.5, 0.22, 0.02]} c="#3f5f80" />
        <B raw p={[0, 0.26, -0.167]} s={[0.4, 0.05, 0.012]} c={c.band} />
        <Letters y={0.27} z={-0.16} n={5} gap={0.06} w={0.035} h={0.03} />
        {/* A wide platform canopy on slim posts, with benches and a timetable board. */}
        <B raw p={[0, 0.34, -0.06]} s={[0.88, 0.035, 0.66]} c={c.roof} />
        <B raw p={[0, 0.33, 0.27]} s={[0.88, 0.04, 0.012]} c={TRIM} />
        {[-0.4, 0, 0.4].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.22]} s={[0.025, 0.32, 0.025]} c="#94a3b8" />
        ))}
        {[-0.25, 0.25].map((x) => (
          <B key={x} raw p={[x, 0.02, -0.08]} s={[0.22, 0.04, 0.06]} c="#78350f" />
        ))}
        <B raw p={[0.33, 0.05, 0.05]} s={[0.1, 0.16, 0.02]} c={DARK} />
        <B raw p={[0, 0.02, 0.37]} s={[0.5, 0.004, 0.04]} c="#facc15" />
      </>
    );
  },
  parking: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 0.96]} c={CONCRETE} />
        {[0, 0.2, 0.4].map((y, i) => (
          <group key={y}>
            <B raw p={[0, y + 0.02, -0.05]} s={[1.7, 0.035, 0.8]} c="#9ca3af" />
            {/* Spandrel band on every deck edge, with the open storey between. */}
            {y > 0 && <B raw p={[0, y - 0.015, 0.352]} s={[1.7, 0.05, 0.02]} c={i % 2 ? c.wall : "#d6d3d1"} />}
            {y > 0 && <B raw p={[0, y - 0.015, -0.452]} s={[1.7, 0.05, 0.02]} c="#d6d3d1" />}
            {[-0.8, -0.27, 0.27, 0.8].map((x) => (
              <B key={x} raw p={[x, y + 0.055, -0.05]} s={[0.05, 0.145, 0.05]} c="#6b7280" />
            ))}
          </group>
        ))}
        <B raw p={[0, 0.6, -0.05]} s={[1.7, 0.03, 0.8]} c="#9ca3af" />
        <B raw p={[0, 0.63, 0.34]} s={[1.7, 0.06, 0.02]} c="#d6d3d1" />
        {[-0.55, -0.15, 0.3, 0.6, -0.4].map((x, i) => (
          <Car key={i} p={[x, 0.055 + (i % 3) * 0.2, 0.1 - (i % 2) * 0.25]} c={pick(PALETTE.accents, i + 3, 2)} />
        ))}
        {/* Stair and lift tower with a "P" sign. */}
        <B p={[0.86, 0.02, -0.3]} s={[0.16, 0.72, 0.2]} c={c.wall} />
        <B raw p={[0.86, 0.52, -0.199]} s={[0.12, 0.12, 0.012]} c="#2563eb" />
        <B raw p={[0.84, 0.54, -0.191]} s={[0.022, 0.08, 0.004]} c={TRIM} />
        <B raw p={[0.865, 0.6, -0.191]} s={[0.05, 0.02, 0.004]} c={TRIM} />
        <B raw p={[0.865, 0.565, -0.191]} s={[0.05, 0.02, 0.004]} c={TRIM} />
        <B raw p={[0.886, 0.565, -0.191]} s={[0.018, 0.055, 0.004]} c={TRIM} />
      </>
    );
  },
  // ---- More buildings (2026-12): bakery, bookstore, pharmacy, farmers' market, post office, dog park, recycling, solar.
  bakery: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 4);
    return (
      <>
        <B raw p={[0, 0, -0.06]} s={[0.7, 0.025, 0.6]} c={FOUND} />
        <B p={[0, 0.025, -0.06]} s={[0.66, 0.58, 0.56]} c={c.wall} />
        <Gable z={-0.06} y={0.605} w={0.66} d={0.56} h={0.2} roof={c.roof} wall={c.wall} />
        {/* Shop front: a dark base, a wide display window with a centre bar, the door on the right, a striped awning. */}
        <B raw p={[0, 0.025, 0.222]} s={[0.66, 0.035, 0.02]} c={DARK} />
        <B metal p={[-0.1, 0.06, 0.221]} s={[0.36, 0.2, 0.02]} c="#3f5f80" />
        <B raw p={[-0.1, 0.06, 0.232]} s={[0.015, 0.2, 0.006]} c={DARK} />
        <B p={[0.2, 0.025, 0.221]} s={[0.1, 0.23, 0.02]} c={door} />
        <Awning y={0.3} z={0.23} w={0.66} c={c.awning} n={6} />
        {/* Upstairs windows with window boxes. */}
        {[-0.17, 0.17].map((x) => (
          <group key={x}>
            <B p={[x, 0.41, 0.221]} s={[0.12, 0.13, 0.02]} c={WIN} />
            <B raw p={[x, 0.385, 0.24]} s={[0.14, 0.025, 0.035]} c="#b45309" />
            <B raw p={[x, 0.41, 0.245]} s={[0.12, 0.02, 0.025]} c="#dc2626" />
          </group>
        ))}
        {/* A round hanging sign on a bracket, sticking out over the street side. */}
        <B raw p={[-0.29, 0.57, 0.29]} s={[0.012, 0.012, 0.14]} c={DARK} />
        <mesh geometry={DISC} material={mat("#d97706")} position={[-0.29, 0.5, 0.33]} rotation={[0, 0, Math.PI / 2]} scale={[0.11, 0.014, 0.11]} castShadow />
        <mesh geometry={DISC} material={mat("#fde68a")} position={[-0.29, 0.5, 0.33]} rotation={[0, 0, Math.PI / 2]} scale={[0.06, 0.018, 0.06]} />
        <SideRow x={0.331} zs={[-0.15]} y={0.41} w={0.11} h={0.13} />
        <SideRow x={-0.331} zs={[-0.15]} y={0.41} w={0.11} h={0.13} />
        <B p={[0, 0.41, -0.341]} s={[0.12, 0.13, 0.02]} c={WIN} />
        {/* The bread oven's chimney. */}
        <Chimney p={[0.2, 0.62, -0.2]} h={0.3} />
      </>
    );
  },
  bookstore: (seed) => {
    const c = colorsFor(seed);
    const door = pick(PALETTE.doors, seed, 5);
    const front = isChosenScheme(seed) ? c.band : "#1f4d3a";
    return (
      <>
        <B raw p={[0, 0, -0.08]} s={[0.66, 0.025, 0.6]} c={FOUND} />
        <B p={[0, 0.025, -0.08]} s={[0.62, 0.62, 0.56]} c={c.wall} />
        <Gable z={-0.08} y={0.645} w={0.62} d={0.56} h={0.24} roof={c.roof} wall={c.wall} />
        {/* Painted shop front with gold lettering, a bay window of books and a panelled door. */}
        <B raw p={[0, 0.025, 0.205]} s={[0.62, 0.34, 0.015]} c={front} />
        <Letters x={-0.05} y={0.3} z={0.215} n={5} w={0.035} h={0.03} gap={0.055} c="#facc15" />
        <B raw p={[-0.08, 0.06, 0.24]} s={[0.32, 0.025, 0.08]} c={TRIM} />
        <B metal p={[-0.08, 0.085, 0.245]} s={[0.3, 0.17, 0.07]} c="#3f5f80" />
        {[-0.18, -0.08, 0.02].map((x) => (
          <B key={x} raw p={[x, 0.085, 0.281]} s={[0.012, 0.17, 0.004]} c={TRIM} />
        ))}
        <B raw p={[-0.08, 0.255, 0.24]} s={[0.32, 0.025, 0.08]} c={TRIM} />
        <B p={[0.19, 0.025, 0.214]} s={[0.1, 0.23, 0.02]} c={door} />
        {/* Two upstairs windows with white surrounds. */}
        {[-0.15, 0.15].map((x) => (
          <group key={x}>
            <B raw p={[x, 0.42, 0.2]} s={[0.15, 0.17, 0.008]} c={TRIM} />
            <B p={[x, 0.43, 0.201]} s={[0.11, 0.15, 0.02]} c={WIN} />
          </group>
        ))}
        <SideRow x={0.311} zs={[-0.2, 0.02]} y={0.43} w={0.1} h={0.13} />
        <SideRow x={-0.311} zs={[-0.2, 0.02]} y={0.43} w={0.1} h={0.13} />
        <B p={[0, 0.43, -0.361]} s={[0.12, 0.13, 0.02]} c={WIN} />
        <Chimney p={[-0.18, 0.66, -0.24]} h={0.28} />
      </>
    );
  },
  pharmacy: (seed) => {
    const c = colorsFor(seed);
    const green = "#16a34a";
    return (
      <>
        <B raw p={[0, 0, -0.08]} s={[0.76, 0.02, 0.6]} c={CONCRETE} />
        <B p={[0, 0.02, -0.08]} s={[0.72, 0.38, 0.56]} c={c.wall} />
        {/* Glazed front with mullions and glass doors, a white fascia with green letters, a canopy. */}
        <B metal p={[-0.08, 0.02, 0.201]} s={[0.46, 0.26, 0.02]} c="#3f5f80" />
        {[-0.23, -0.08, 0.07].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.212]} s={[0.012, 0.26, 0.004]} c={TRIM} />
        ))}
        <GlassDoors x={0.24} z={0.2} y={0.02} w={0.14} h={0.22} />
        <B raw p={[0, 0.3, 0.205]} s={[0.72, 0.1, 0.012]} c={TRIM} />
        <Letters x={-0.08} y={0.335} z={0.213} n={6} w={0.035} h={0.03} gap={0.05} c={green} />
        <B raw p={[0, 0.28, 0.28]} s={[0.76, 0.02, 0.15]} c={TRIM} />
        {/* Green cross light box on a bracket. */}
        <B raw p={[0.34, 0.33, 0.27]} s={[0.012, 0.012, 0.13]} c={DARK} />
        <B raw p={[0.34, 0.33, 0.3]} s={[0.02, 0.15, 0.15]} c={TRIM} />
        {[0.329, 0.351].map((x) => (
          <group key={x}>
            <B raw p={[x, 0.355, 0.3]} s={[0.006, 0.1, 0.034]} c={green} />
            <B raw p={[x, 0.388, 0.3]} s={[0.006, 0.034, 0.1]} c={green} />
          </group>
        ))}
        {/* Drive-up window on the side under a small canopy. */}
        <SideRow x={0.361} zs={[-0.12]} y={0.11} w={0.12} h={0.11} />
        <B raw p={[0.42, 0.26, -0.12]} s={[0.12, 0.02, 0.22]} c={TRIM} />
        <SideRow x={-0.361} zs={[-0.15]} y={0.12} w={0.14} h={0.12} />
        <Parapet y={0.4} z={-0.08} w={0.72} d={0.56} h={0.04} />
        <AcUnit p={[-0.15, 0.4, -0.22]} />
        <AcUnit p={[0.15, 0.4, -0.2]} />
      </>
    );
  },
  farmers_market: (seed) => {
    const c = colorsFor(seed);
    const wood = "#8b5a2b";
    const produce = ["#dc2626", "#f97316", "#65a30d", "#eab308", "#7c3aed", "#b91c1c"];
    return (
      <>
        <B raw p={[0, 0, 0]} s={[1.94, 0.02, 0.94]} c="#c9b99b" />
        {/* An open timber market hall: posts, a gable roof, a sign hanging under the front eave. */}
        {[-0.75, -0.25, 0.25, 0.75].flatMap((x) =>
          [-0.32, 0.16].map((z) => <B key={`${x}${z}`} raw p={[x, 0.02, z]} s={[0.035, 0.36, 0.035]} c={wood} />),
        )}
        <B raw p={[0, 0.36, 0.16]} s={[1.56, 0.03, 0.035]} c={wood} />
        <B raw p={[0, 0.36, -0.32]} s={[1.56, 0.03, 0.035]} c={wood} />
        <Gable z={-0.08} y={0.39} w={1.6} d={0.56} h={0.18} roof={c.roof} wall={wood} />
        <B raw p={[0, 0.27, 0.165]} s={[0.36, 0.07, 0.012]} c={c.band} />
        <Letters y={0.29} z={0.173} n={6} w={0.035} h={0.03} gap={0.05} />
        {/* Stalls under the roof: tables with crates of produce. */}
        {[-0.5, 0, 0.5].map((x, i) => (
          <group key={x}>
            <B raw p={[x, 0.02, -0.08]} s={[0.36, 0.1, 0.16]} c={wood} />
            {[-0.11, 0, 0.11].map((dx, j) => (
              <group key={dx}>
                <B raw p={[x + dx, 0.12, -0.08]} s={[0.09, 0.03, 0.12]} c="#a16207" />
                <B raw p={[x + dx, 0.15, -0.08]} s={[0.08, 0.012, 0.11]} c={produce[(i * 3 + j) % produce.length]} />
              </group>
            ))}
          </group>
        ))}
        {/* Two stalls out front under striped umbrellas. */}
        {[-0.6, 0.6].map((x, i) => (
          <group key={x}>
            <B raw p={[x, 0.02, 0.36]} s={[0.18, 0.08, 0.1]} c={wood} />
            <B raw p={[x - 0.04, 0.1, 0.36]} s={[0.07, 0.012, 0.08]} c={produce[i + 2]} />
            <B raw p={[x + 0.045, 0.1, 0.36]} s={[0.07, 0.012, 0.08]} c={produce[i]} />
            <B raw p={[x, 0.02, 0.32]} s={[0.012, 0.22, 0.012]} c={DARK} />
            <mesh geometry={TENT} material={mat(i ? c.awning : TRIM)} position={[x, 0.26, 0.32]} scale={[0.22, 0.05, 0.22]} castShadow />
          </group>
        ))}
        <B raw p={[0, 0.02, 0.4]} s={[0.12, 0.14, 0.015]} c="#1f2937" />
      </>
    );
  },
  post_office: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        <B raw p={[0, 0, -0.06]} s={[0.74, 0.03, 0.6]} c={FOUND} />
        <B p={[0, 0.03, -0.06]} s={[0.7, 0.46, 0.56]} c={c.wall} />
        <B raw p={[0, 0.49, -0.06]} s={[0.74, 0.04, 0.6]} c={TRIM} />
        <Roof p={[0, 0.53, -0.06]} s={[0.8, 0.16, 0.64]} c={c.roof} />
        {/* Steps up to a panelled door under a small pediment; tall windows either side; a blue sign band. */}
        <Steps z={0.22} w={0.26} n={2} />
        <B p={[0, 0.04, 0.221]} s={[0.12, 0.22, 0.02]} c="#1e3a5f" />
        <B raw p={[0, 0.26, 0.226]} s={[0.18, 0.02, 0.02]} c={TRIM} />
        <Pediment z={0.226} y={0.28} w={0.2} d={0.02} h={0.05} c={TRIM} />
        <WinRow xs={[-0.22, 0.22]} y={0.1} z={0.221} w={0.12} h={0.2} />
        <B raw p={[0, 0.37, 0.222]} s={[0.56, 0.065, 0.012]} c="#1e3a8a" />
        <Letters y={0.39} z={0.23} n={7} w={0.03} h={0.025} gap={0.06} />
        <SideRow x={0.351} zs={[-0.2, 0.05]} y={0.12} w={0.11} h={0.18} />
        <SideRow x={-0.351} zs={[-0.2, 0.05]} y={0.12} w={0.11} h={0.18} />
        {/* Flag pole, a blue mailbox by the walk and a mail van parked down the side. */}
        <B raw p={[-0.42, 0, 0.3]} s={[0.012, 0.72, 0.012]} c="#d1d5db" />
        <B raw p={[-0.37, 0.61, 0.3]} s={[0.1, 0.065, 0.006]} c="#1d4ed8" />
        <B raw p={[0.2, 0, 0.3]} s={[0.06, 0.1, 0.05]} c="#1d4ed8" />
        <B raw p={[0.2, 0.1, 0.3]} s={[0.064, 0.012, 0.054]} c="#1e3a8a" />
        <Car p={[0.42, 0, -0.08]} c={TRIM} />
      </>
    );
  },
  dog_park: (seed) => {
    const c = colorsFor(seed);
    const post = "#a16207";
    const fence: ReactNode[] = [];
    const e = 0.45;
    for (const y of [0.05, 0.1]) {
      fence.push(<B key={`bk${y}`} raw p={[0, y, -e]} s={[0.9, 0.01, 0.01]} c={post} />);
      fence.push(<B key={`l${y}`} raw p={[-e, y, 0]} s={[0.01, 0.01, 0.9]} c={post} />);
      fence.push(<B key={`r${y}`} raw p={[e, y, 0]} s={[0.01, 0.01, 0.9]} c={post} />);
      // Front: a gate gap in the middle.
      for (const sg of [-1, 1]) fence.push(<B key={`f${y}${sg}`} raw p={[sg * 0.26, y, e]} s={[0.38, 0.01, 0.01]} c={post} />);
    }
    for (const t of [-e, -0.15, 0.15, e]) {
      fence.push(<B key={`pa${t}`} raw p={[t, 0, -e]} s={[0.02, 0.13, 0.02]} c={post} />);
      fence.push(<B key={`pb${t}`} raw p={[-e, 0, t]} s={[0.02, 0.13, 0.02]} c={post} />);
      fence.push(<B key={`pc${t}`} raw p={[e, 0, t]} s={[0.02, 0.13, 0.02]} c={post} />);
    }
    for (const t of [-e, -0.07, 0.07, e]) fence.push(<B key={`pd${t}`} raw p={[t, 0, e]} s={[0.02, 0.13, 0.02]} c={post} />);
    const dog = (x: number, z: number, r: number, col: string) => (
      <group position={[x, 0.012, z]} rotation={[0, r, 0]}>
        <B raw p={[0, 0.025, 0]} s={[0.07, 0.03, 0.03]} c={col} />
        <B raw p={[0.045, 0.04, 0]} s={[0.03, 0.03, 0.026]} c={col} />
        <B raw p={[-0.042, 0.045, 0]} s={[0.012, 0.025, 0.008]} c={col} />
        {[-0.025, 0.025].flatMap((lx) => [-0.01, 0.01].map((lz) => <B key={`${lx}${lz}`} raw p={[lx, 0, lz]} s={[0.008, 0.025, 0.008]} c={col} />))}
      </group>
    );
    return (
      <>
        <B raw p={[0, 0, 0]} s={[0.96, 0.012, 0.96]} c="#4d7c0f" />
        <B raw p={[0, 0.012, 0.3]} s={[0.12, 0.004, 0.3]} c="#d6c7a1" />
        {fence}
        {/* Dog house, agility hurdle and tunnel, a bench, a water fountain, a shade tree and two dogs at play. */}
        <B p={[-0.27, 0.012, -0.26]} s={[0.16, 0.1, 0.14]} c={c.wall} />
        <Gable x={-0.27} z={-0.26} y={0.112} w={0.16} d={0.14} h={0.07} roof={c.roof} wall={c.wall} over={0.02} />
        <B raw p={[-0.27, 0.012, -0.188]} s={[0.05, 0.065, 0.006]} c="#1f2937" />
        {[0.1, 0.3].map((x) => (
          <B key={x} raw p={[x, 0.012, -0.22]} s={[0.012, 0.1, 0.012]} c={TRIM} />
        ))}
        <B raw p={[0.2, 0.08, -0.22]} s={[0.2, 0.012, 0.012]} c={c.awning} />
        <mesh geometry={CYLINDER} material={mat(c.awning)} position={[0.22, 0.05, 0.12]} rotation={[0, 0, Math.PI / 2]} scale={[0.08, 0.24, 0.08]} castShadow />
        <B raw p={[0.28, 0.012, -0.39]} s={[0.18, 0.03, 0.05]} c="#78350f" />
        <B raw p={[0.28, 0.042, -0.41]} s={[0.18, 0.04, 0.01]} c="#78350f" />
        <Cyl p={[-0.36, 0.012, 0.36]} r={0.025} h={0.08} c="#9ca3af" />
        <Tree p={[-0.3, 0.012, 0.1]} s={0.6} crown="#22c55e" />
        {dog(0.05, 0.0, 0.6, "#92400e")}
        {dog(-0.08, -0.12, 2.4, "#f5f5f4")}
      </>
    );
  },
  recycling: (seed) => {
    const c = colorsFor(seed);
    return (
      <>
        {/* Sorting shed with roll-up doors and a green band; colored skips, a conveyor and bales in the yard. */}
        <B p={[-0.35, 0.02, -0.12]} s={[1.1, 0.42, 0.62]} c={c.siding} />
        <B raw p={[-0.35, 0.44, -0.12]} s={[1.14, 0.03, 0.66]} c={c.roof} />
        <RollDoor x={-0.68} z={0.19} w={0.26} h={0.28} />
        <RollDoor x={-0.32} z={0.19} w={0.26} h={0.28} />
        <B p={[0.06, 0.02, 0.191]} s={[0.09, 0.2, 0.02]} c="#3f3f46" />
        <B raw p={[-0.35, 0.35, 0.192]} s={[1.1, 0.06, 0.01]} c="#16a34a" />
        <Letters x={-0.35} y={0.365} z={0.2} n={8} w={0.035} h={0.03} gap={0.06} />
        <SideRow x={-0.901} zs={[-0.25, 0.0]} y={0.22} w={0.12} h={0.1} />
        {[0.42, 0.62, 0.82].map((x, i) => (
          <group key={x}>
            <B raw p={[x, 0.02, 0.22]} s={[0.16, 0.13, 0.26]} c={["#2563eb", "#16a34a", "#eab308"][i]} />
            <B raw p={[x, 0.13, 0.22]} s={[0.13, 0.025, 0.23]} c="#374151" />
          </group>
        ))}
        <B raw p={[0.38, 0.1, -0.15]} rot={[0, 0, 0.35]} s={[0.36, 0.03, 0.12]} c="#4b5563" />
        {[0.24, 0.52].map((x) => (
          <B key={x} raw p={[x, 0.02, -0.15]} s={[0.02, x > 0.4 ? 0.2 : 0.1, 0.1]} c="#9ca3af" />
        ))}
        {[0, 1].flatMap((i) =>
          [0, 1].flatMap((j) =>
            [0, 1].map((k) => (
              <B key={`${i}${j}${k}`} raw p={[0.7 + i * 0.12, 0.02 + k * 0.1, -0.32 + j * 0.13]} s={[0.11, 0.095, 0.12]} c={["#94a3b8", "#a16207", "#60a5fa", "#d6d3d1"][(i + j * 2 + k) % 4]} />
            )),
          ),
        )}
      </>
    );
  },
  solar_farm: (seed) => {
    const c = colorsFor(seed);
    const panel = "#1d3557";
    const rows = [-0.62, -0.17, 0.28];
    const fence: ReactNode[] = [];
    const e = 0.95;
    for (let t = -e; t <= e + 0.001; t += 0.38) {
      fence.push(<B key={`a${t}`} raw p={[t, 0, -e]} s={[0.015, 0.14, 0.015]} c="#9ca3af" />);
      fence.push(<B key={`b${t}`} raw p={[-e, 0, t]} s={[0.015, 0.14, 0.015]} c="#9ca3af" />);
      fence.push(<B key={`c${t}`} raw p={[e, 0, t]} s={[0.015, 0.14, 0.015]} c="#9ca3af" />);
      if (Math.abs(t) > 0.2) fence.push(<B key={`d${t}`} raw p={[t, 0, e]} s={[0.015, 0.14, 0.015]} c="#9ca3af" />);
    }
    for (const y of [0.06, 0.12]) {
      fence.push(<B key={`ra${y}`} raw p={[0, y, -e]} s={[1.9, 0.006, 0.006]} c="#9ca3af" />);
      fence.push(<B key={`rb${y}`} raw p={[-e, y, 0]} s={[0.006, 0.006, 1.9]} c="#9ca3af" />);
      fence.push(<B key={`rc${y}`} raw p={[e, y, 0]} s={[0.006, 0.006, 1.9]} c="#9ca3af" />);
      for (const sg of [-1, 1]) fence.push(<B key={`rd${y}${sg}`} raw p={[sg * 0.57, y, e]} s={[0.76, 0.006, 0.006]} c="#9ca3af" />);
    }
    return (
      <>
        {/* Gravel track from the gate past the panel rows. */}
        <B raw p={[0, 0, 0.62]} s={[0.36, 0.006, 0.66]} c="#b8ad9c" />
        <B raw p={[0, 0, 0.06]} s={[1.8, 0.006, 0.08]} c="#b8ad9c" />
        {rows.flatMap((z) =>
          [-0.47, 0.47].map((x) => (
            <group key={`${x}${z}`}>
              {[-0.3, 0.3].flatMap((dx) => [
                <B key={`f${dx}`} raw p={[x + dx, 0, z + 0.07]} s={[0.02, 0.07, 0.02]} c="#6b7280" />,
                <B key={`b${dx}`} raw p={[x + dx, 0, z - 0.07]} s={[0.02, 0.16, 0.02]} c="#6b7280" />,
              ])}
              {[-0.265, 0, 0.265].map((dx) => (
                <B key={dx} metal p={[x + dx, 0.1, z]} rot={[0.55, 0, 0]} s={[0.25, 0.014, 0.3]} c={panel} />
              ))}
              <B raw p={[x, 0.087, z + 0.003]} rot={[0.55, 0, 0]} s={[0.82, 0.008, 0.31]} c="#cbd5e1" />
            </group>
          )),
        )}
        {/* Inverter hut and a transformer by the gate. */}
        <B p={[0.68, 0, 0.7]} s={[0.26, 0.2, 0.18]} c={c.wall} />
        <B raw p={[0.68, 0.2, 0.7]} s={[0.3, 0.025, 0.22]} c={c.roof} />
        <B p={[0.62, 0, 0.791]} s={[0.07, 0.15, 0.02]} c="#3f3f46" />
        <B raw p={[0.38, 0, 0.74]} s={[0.12, 0.12, 0.1]} c="#64748b" />
        {[-0.03, 0, 0.03].map((dx) => (
          <B key={dx} raw p={[0.38 + dx, 0.02, 0.791]} s={[0.012, 0.08, 0.006]} c="#475569" />
        ))}
        {fence}
      </>
    );
  },
};

/** Top heights of these models, for markers floating above them. */
export const ARCH_HEIGHT: Record<string, number> = {
  house: 0.85, apartments: 2.0, office: 3.5, highrise: 3.8, duplex: 0.85, grocery: 0.75, clothing: 0.75, hotel: 2.6,
  police: 0.7, fire_station: 1.15, hospital: 1.7, small_factory: 0.8, warehouse: 0.6, factory: 1.6, workshop: 0.75,
  high_school: 0.75, library: 0.75, community: 0.75, gym: 0.7, museum: 0.85, parking: 0.75,
  bakery: 0.85, bookstore: 0.95, pharmacy: 0.5, farmers_market: 0.6, post_office: 0.7, dog_park: 0.35, recycling: 0.5,
  solar_farm: 0.35,
};
