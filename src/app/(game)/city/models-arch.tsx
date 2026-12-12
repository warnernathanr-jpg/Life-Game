"use client";

// Detailed models (replacing the simpler ones in models.tsx / models-catalog.tsx where a type has one here): Gable roofs
// with overhangs, fascia boards and gutters, stone foundations, porches, shutters, chimneys with caps, balconies,
// cornices, parapets, striped awnings and rooftop equipment. Built from shared shapes, so batching still applies.
import type { ReactNode } from "react";
import * as THREE from "three";
import { B, Cyl, PALETTE, TENT, colorsFor, mat, pick, type V3 } from "./models";

const WIN = "#bfdbfe";
const TRIM = "#f8fafc";
const FOUND = "#8d8379";
const CONCRETE = "#d6d3d1";
const DARK = "#374151";
const LAWN = "#65a30d";
const BRICK = "#8a4b3a";

/** A triangular prism, ridge along x, base centred: x and z in [-0.5, 0.5], y in [-0.5, 0.5] (apex at the top). */
const PRISM = (() => {
  const a = [-0.5, -0.5, -0.5], b = [-0.5, -0.5, 0.5], c = [-0.5, 0.5, 0];
  const d = [0.5, -0.5, -0.5], e = [0.5, -0.5, 0.5], f = [0.5, 0.5, 0];
  const tris = [a, c, b, d, e, f, a, b, e, a, e, d, b, c, f, b, f, e, a, d, f, a, f, c];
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
        <B p={[0, 0, 0]} s={[0.94, 0.02, 0.94]} c={LAWN} />
        <B raw p={[-0.08, 0.02, -0.06]} s={[0.6, 0.035, 0.5]} c={FOUND} />
        <B p={[-0.08, 0.055, -0.06]} s={[0.56, 0.34, 0.46]} c={c.wall} />
        <Gable x={-0.08} z={-0.06} y={0.395} w={0.56} d={0.46} h={0.22} roof={c.roof} wall={c.wall} />
        {/* Attached garage with its own lower roof and a panelled door. */}
        <B p={[0.3, 0.02, -0.04]} s={[0.26, 0.26, 0.4]} c={c.facade} />
        <Gable x={0.3} z={-0.04} y={0.28} w={0.26} d={0.4} h={0.12} roof={c.roof} wall={c.facade} over={0.03} />
        <B raw p={[0.3, 0.02, 0.161]} s={[0.2, 0.17, 0.02]} c="#e5e7eb" />
        {[0.06, 0.1, 0.14].map((y) => (
          <B key={y} raw p={[0.3, 0.02 + y, 0.172]} s={[0.2, 0.006, 0.006]} c="#9ca3af" />
        ))}
        <B raw p={[0.3, 0.02, 0.335]} s={[0.22, 0.008, 0.33]} c={CONCRETE} />
        {/* Front door under a small portico, shuttered windows on both floors. */}
        <B p={[-0.14, 0.055, 0.171]} s={[0.1, 0.18, 0.02]} c={door} />
        <B raw p={[-0.14, 0.26, 0.21]} s={[0.18, 0.02, 0.09]} c={c.roof} />
        {[-0.2, -0.08].map((x) => (
          <B key={x} raw p={[x, 0.02, 0.245]} s={[0.018, 0.24, 0.018]} c={TRIM} />
        ))}
        <ShutterWin x={-0.3} y={0.15} z={0.171} w={0.1} h={0.1} shutter={door} />
        <ShutterWin x={0.06} y={0.15} z={0.171} w={0.07} h={0.1} shutter={door} />
        <SideWin x={-0.361} y={0.15} z={-0.06} />
        <B p={[-0.08, 0.15, -0.291]} s={[0.12, 0.1, 0.02]} c={WIN} />
        <Chimney p={[-0.3, 0.42, -0.16]} />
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
        {/* Little dormer on the front slope. */}
        <B p={[0.12, 0.6, 0.12]} s={[0.12, 0.1, 0.1]} c={c.wall} />
        <B raw p={[0.12, 0.62, 0.171]} s={[0.07, 0.06, 0.012]} c="#3f5f80" />
        <B roof p={[0.12, 0.7, 0.12]} s={[0.15, 0.025, 0.13]} c={c.roof} />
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
        <B raw p={[0, 0.05, 0.662]} s={[0.28, 0.22, 0.02]} c="#3f5f80" />
        <B raw p={[0, 0.3, 0.74]} s={[0.4, 0.025, 0.18]} c={DARK} />
        {[-0.5, -0.25, 0.25, 0.5].map((x) => (
          <B key={`g${x}`} p={[x, 0.11, 0.661]} s={[0.16, 0.12, 0.02]} c={WIN} />
        ))}
        {/* Three floors: windows all round, balconies with glass rails on the front. */}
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
            {[-0.365, 0.365].map((x) => (
              <group key={`bal${x}`}>
                <B raw p={[x, y, 0.72]} s={[0.36, 0.025, 0.14]} c={CONCRETE} />
                <B raw p={[x, y + 0.025, 0.785]} s={[0.36, 0.08, 0.01]} c="#93c5fd" />
                <B raw p={[x, y + 0.1, 0.785]} s={[0.36, 0.012, 0.014]} c={DARK} />
              </group>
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
        {/* Sign band with "lettering". */}
        <B raw p={[0, 0.3, 0.262]} s={[0.62, 0.09, 0.02]} c={c.band} />
        {[-0.21, -0.12, -0.03, 0.06, 0.15].map((x) => (
          <B key={x} raw p={[x, 0.32, 0.274]} s={[0.05, 0.045, 0.006]} c={TRIM} />
        ))}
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
        <B raw p={[0, 0.29, 0.152]} s={[0.5, 0.07, 0.02]} c={c.band} />
        <Awning y={0.25} z={0.16} w={0.68} c={c.awning} n={5} />
        {/* Patio: two round tables with umbrellas. */}
        {[-0.2, 0.15].map((x) => (
          <group key={x}>
            <Cyl p={[x, 0, 0.36]} r={0.05} h={0.08} c={TRIM} />
            <B raw p={[x, 0.08, 0.36]} s={[0.01, 0.14, 0.01]} c={DARK} />
            <mesh geometry={TENT} material={mat(c.awning)} position={[x, 0.245, 0.36]} scale={[0.2, 0.05, 0.2]} castShadow />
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
        <B raw p={[0, 0, 0]} s={[1.5, 0.12, 1.5]} c={CONCRETE} />
        <B p={[0, 0.12, 0]} s={[1.1, 3.1, 1.1]} c={c.wall} />
        {/* Corner columns and a stone base storey. */}
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => (
          <B key={`${a}${b}`} raw p={[a * 0.54, 0.12, b * 0.54]} s={[0.08, 3.1, 0.08]} c={TRIM} />
        ))}
        <B raw p={[0, 0.12, 0]} s={[1.12, 0.2, 1.12]} c="#a8a29e" />
        <B raw p={[0, 0.12, 0.562]} s={[0.4, 0.17, 0.02]} c="#3f5f80" />
        {floors.map((y, i) => (
          <group key={y}>
            <B p={[0, y, 0.552]} s={[0.9, 0.12, 0.02]} c={c.glass} metal />
            <B p={[0, y, -0.552]} s={[0.9, 0.12, 0.02]} c={c.glass} metal />
            <B p={[0.552, y, 0]} s={[0.02, 0.12, 0.9]} c={c.glass} metal />
            <B p={[-0.552, y, 0]} s={[0.02, 0.12, 0.9]} c={c.glass} metal />
            {i % 2 === 1 && (
              <>
                <B raw p={[0, y - 0.025, 0.62]} s={[0.5, 0.02, 0.12]} c={CONCRETE} />
                <B raw p={[0, y - 0.005, 0.675]} s={[0.5, 0.07, 0.008]} c="#93c5fd" />
              </>
            )}
          </group>
        ))}
        <B raw p={[0, 3.22, 0]} s={[1.18, 0.06, 1.18]} c={TRIM} />
        <B p={[0, 3.28, 0]} s={[0.6, 0.18, 0.6]} c={c.roof} />
        <WaterTank p={[0.35, 3.28, -0.3]} />
        <AcUnit p={[-0.35, 3.28, 0.3]} />
        <Cyl p={[0.2, 3.46, 0.2]} r={0.02} h={0.4} c="#e5e7eb" />
      </>
    );
  },
};

/** Top heights of these models, for markers floating above them. */
export const ARCH_HEIGHT: Record<string, number> = { house: 0.85, apartments: 2.0, office: 3.5, highrise: 3.8 };
