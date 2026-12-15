"use client";

// Ground details around buildings, drawn in the lot's own frame (the front, +z, faces the road):
//   * houses: a driveway from the road (sometimes with a parked car), bushes and a flower bed;
//   * townhouses and apartments: a front path and low planting;
//   * industry: a concrete pad over the whole lot;
//   * shops and services: a paved forecourt with benches, planters, a lamp post, a bike rack or a sign.
// Everything is low, seeded by the building's id (same layout every visit) and kept to the lot's edges so it never
// pokes through the building.
import type { ReactNode } from "react";
import * as THREE from "three";
import { B, Cyl, leafMat, mat, type V3 } from "./models";
import { FOLIAGE_ON, LEAF_BUSH } from "./foliage";

const SPHERE = new THREE.SphereGeometry(1, 8, 6);

const HOUSES = new Set(["small_cottage", "cottage", "suburban", "luxury"]);
/** Front wall depth and door position of each house model (see models.tsx / models-catalog.tsx). */
const HOUSE_LAYOUT: Record<string, { front: number; door: number; drive: boolean; lawn?: boolean }> = {
  small_cottage: { front: 0.21, door: -0.08, drive: false },
  cottage: { front: 0.25, door: -0.1, drive: false },
  suburban: { front: 0.17, door: -0.11, drive: false },
  luxury: { front: 0.36, door: -0.25, drive: false },
};
/** Townhouse, apartment and high-rise entrances (lot frame): the front walk runs from the door straight to the street. */
const ROW_DOORS: Record<string, { x: number; front: number; w: number }> = {
  house: { x: -0.12, front: 0.37, w: 0.12 },
  apartments: { x: 0, front: 0.67, w: 0.28 },
  highrise: { x: 0, front: 0.57, w: 0.32 },
};
/** Where each small shop's front wall is, so its paved forecourt reaches the building. */
const SHOP_FRONTS: Record<string, number> = {
  corner_shop: 0.26, cafe: 0.15, restaurant: 0.25, clothing: 0.25, bakery: 0.23, bookstore: 0.2, pharmacy: 0.2, post_office: 0.22,
};
const INDUSTRY = new Set(["factory", "small_factory", "warehouse", "workshop", "distribution", "recycling"]);
const SMALL_SHOPS = new Set(["corner_shop", "cafe", "restaurant", "clothing", "bank", "bakery", "bookstore", "pharmacy", "post_office"]);
const BIG_SHOPS = new Set(["office", "cinema", "hotel", "mall"]);

const CONCRETE = "#a8a29e";
const DRIVEWAY = "#8f8a84";
const PAVING = "#d6d3cd";
const BUSH = ["#15803d", "#166534", "#16a34a", "#3f6212"];
/** The same bushes in natural greens (new foliage). */
const NATURAL_BUSH = ["#4a7a2c", "#3b6529", "#5a8a33", "#4c6e26"];
const CARS = ["#dc2626", "#2563eb", "#f8fafc", "#111827", "#9ca3af", "#16a34a", "#eab308"];

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A flat slab on the ground (just above the grass). */
function Slab({ x, z, w, d, c, y = 0.004 }: { x: number; z: number; w: number; d: number; c: string; y?: number }) {
  return <mesh geometry={BOX_GEO} material={mat(c)} position={[x, y, z]} scale={[w, 0.008, d]} receiveShadow />;
}
const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);

function Bush({ p, r, c }: { p: V3; r: number; c: string }) {
  if (FOLIAGE_ON) {
    const g = NATURAL_BUSH[BUSH.indexOf(c)] ?? c;
    return <mesh geometry={LEAF_BUSH} material={leafMat(g)} position={[p[0], r * 0.75, p[2]]} scale={[r * 2.1, r * 1.7, r * 2.1]} rotation-y={p[0] * 7 + p[2] * 3} castShadow />;
  }
  return <mesh geometry={SPHERE} material={mat(c)} position={[p[0], r * 0.8, p[2]]} scale={[r, r * 0.85, r]} castShadow />;
}

function Car({ p, c, along }: { p: V3; c: string; along: "z" | "x" }) {
  const rot = along === "z" ? 0 : Math.PI / 2;
  return (
    <group position={p} rotation-y={rot}>
      <B p={[0, 0.02, 0]} s={[0.13, 0.06, 0.24]} c={c} />
      <B p={[0, 0.08, -0.01]} s={[0.11, 0.05, 0.13]} c="#bfdbfe" />
    </group>
  );
}

function Bench({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <B p={[0, 0.03, 0]} s={[0.16, 0.015, 0.05]} c="#92400e" />
      <B p={[0, 0.045, -0.025]} s={[0.16, 0.04, 0.01]} c="#92400e" />
      <B p={[-0.065, 0, 0]} s={[0.015, 0.03, 0.04]} c="#374151" />
      <B p={[0.065, 0, 0]} s={[0.015, 0.03, 0.04]} c="#374151" />
    </group>
  );
}

function Planter({ p, c }: { p: V3; c: string }) {
  return (
    <group position={p}>
      <B p={[0, 0, 0]} s={[0.08, 0.05, 0.08]} c="#78716c" />
      <Bush p={[0, 0.03, 0]} r={0.045} c={c} />
    </group>
  );
}

function Lamp({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0, 0]} r={0.008} h={0.22} c="#374151" />
      <B p={[0, 0.21, 0]} s={[0.035, 0.02, 0.035]} c="#fef3c7" />
    </group>
  );
}

function Sign({ p, c }: { p: V3; c: string }) {
  return (
    <group position={p}>
      <B p={[0, 0, 0]} s={[0.06, 0.07, 0.015]} c={c} />
      <B p={[0, 0.07, 0]} s={[0.065, 0.006, 0.02]} c="#374151" />
    </group>
  );
}

function BikeRack({ p }: { p: V3 }) {
  return (
    <group position={p}>
      {[-0.04, 0, 0.04].map((x) => (
        <B key={x} p={[x, 0, 0]} s={[0.008, 0.045, 0.05]} c="#64748b" metal />
      ))}
    </group>
  );
}

function TrashCan({ p }: { p: V3 }) {
  return <Cyl p={p} r={0.022} h={0.05} c="#166534" />;
}

/**
 * `lw` × `ld`: the lot's size in its own frame (width across the front, depth from the road back).
 * `join`: townhouse neighbors on the left / right (no planting where walls meet).
 */
export function LotDressing({ typeId, seed, lw, ld }: { typeId: string; seed: number; lw: number; ld: number }) {
  const r = rng(seed * 7 + 3);
  const hx = lw / 2;
  const hz = ld / 2;
  const pickOf = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)];

  if (INDUSTRY.has(typeId)) {
    return (
      <>
        <Slab x={0} z={0} w={lw - 0.04} d={ld - 0.04} c={CONCRETE} />
        {/* Painted bays and a couple of bollards at the entrance. */}
        <Slab x={hx - 0.1} z={hz - 0.12} w={0.14} d={0.012} c="#facc15" y={0.0085} />
        <Cyl p={[-hx + 0.06, 0.008, hz - 0.05]} r={0.012} h={0.05} c="#facc15" />
        <Cyl p={[-hx + 0.16, 0.008, hz - 0.05]} r={0.012} h={0.05} c="#facc15" />
      </>
    );
  }

  if (typeId === "duplex" || typeId === "grocery") {
    // A driveway along the whole front (both duplex homes / the store's entrance), with parked cars on the duplex.
    return (
      <>
        <Slab x={0} z={hz - 0.1} w={lw - 0.06} d={0.18} c={DRIVEWAY} y={0.024} />
        {typeId === "duplex" && (
          <>
            <Bush p={[-hx + 0.08, 0, -hz + 0.09]} r={0.07} c={pickOf(BUSH)} />
            <Bush p={[hx - 0.08, 0, -hz + 0.09]} r={0.07} c={pickOf(BUSH)} />
          </>
        )}
        {typeId === "grocery" && (
          <>
            <Lamp p={[-hx + 0.05, 0.024, hz - 0.04]} />
            <Lamp p={[hx - 0.05, 0.024, hz - 0.04]} />
          </>
        )}
      </>
    );
  }

  if (HOUSES.has(typeId)) {
    // Where each model's front wall and door are (lot frame, +z = road), and whether it gets a driveway here
    // (the Suburban House has its own garage driveway in the model).
    const layout = HOUSE_LAYOUT[typeId] ?? { front: 0.25, door: 0, drive: true };
    const side = r() < 0.5 ? -1 : 1; // which side the driveway runs
    const dx = side * (hx - 0.11);
    const driveStart = layout.front + 0.02; // stops at the front of the house, never under it
    const driveLen = hz - driveStart;
    return (
      <>
        {/* Front walk from the door to the sidewalk. */}
        <Slab x={layout.door} z={(layout.front + hz) / 2} w={0.1} d={hz - layout.front} c={PAVING} y={layout.lawn ? 0.025 : 0.005} />
        {layout.drive && <Slab x={dx} z={driveStart + driveLen / 2} w={0.16} d={driveLen} c={DRIVEWAY} y={layout.lawn ? 0.024 : 0.004} />}
        {layout.drive && driveLen >= 0.28 && r() < 0.6 && <Car p={[dx, 0.008, hz - 0.15]} c={pickOf(CARS)} along="z" />}
        {/* A few bushes: the back corners and the front corner away from the door (never in front of it). */}
        <Bush p={[-hx + 0.09, 0, -hz + 0.09]} r={0.07} c={pickOf(BUSH)} />
        <Bush p={[hx - 0.09, 0, -hz + 0.09]} r={0.065} c={pickOf(BUSH)} />
        {!layout.drive && <Bush p={[layout.door < 0 ? hx - 0.08 : -hx + 0.08, 0, hz - 0.08]} r={0.045} c={pickOf(BUSH)} />}
      </>
    );
  }

  const row = ROW_DOORS[typeId];
  if (row) {
    return (
      <>
        <Slab x={row.x} z={(row.front + hz) / 2} w={row.w} d={hz - row.front} c={PAVING} />
        <Bush p={[-hx + 0.12, 0, hz - 0.07]} r={0.04} c={pickOf(BUSH)} />
        <Bush p={[hx - 0.12, 0, hz - 0.07]} r={0.04} c={pickOf(BUSH)} />
      </>
    );
  }

  if (SMALL_SHOPS.has(typeId)) {
    // Props go where each model leaves room: the café and restaurant have patio tables out front (only planters at the
    // corners), the clothing store has its sign on the right (props on the left only).
    const leftC = pickOf(BUSH);
    const rightC = pickOf(BUSH);
    let props: ReactNode;
    if (typeId === "cafe" || typeId === "restaurant") {
      props = (
        <>
          <Planter p={[-hx + 0.06, 0.008, hz - 0.06]} c={leftC} />
          <Planter p={[hx - 0.06, 0.008, hz - 0.06]} c={rightC} />
        </>
      );
    } else if (typeId === "clothing") {
      props = (
        <>
          <Bench p={[-hx + 0.16, 0.008, hz - 0.06]} />
          <Lamp p={[-hx + 0.04, 0.008, hz - 0.04]} />
        </>
      );
    } else {
      // Left: a bench (and a lamp). Right of the door: one thing (bike rack, or for the shop a sign or bin), then a planter.
      const rightThing = r();
      props = (
        <>
          <Bench p={[-hx + 0.16, 0.008, hz - 0.06]} />
          <Lamp p={[-hx + 0.04, 0.008, hz - 0.04]} />
          {typeId === "corner_shop" && rightThing < 0.4 ? (
            <Sign p={[hx - 0.22, 0.008, hz - 0.05]} c={pickOf(["#f8fafc", "#fde68a", "#fecaca"])} />
          ) : typeId === "corner_shop" && rightThing < 0.7 ? (
            <TrashCan p={[hx - 0.2, 0.008, hz - 0.05]} />
          ) : (
            <BikeRack p={[hx - 0.22, 0.008, hz - 0.06]} />
          )}
          <Planter p={[hx - 0.07, 0.008, hz - 0.07]} c={rightC} />
        </>
      );
    }
    return (
      <>
        <Slab x={0} z={((SHOP_FRONTS[typeId] ?? hz - 0.14) + hz) / 2} w={lw - 0.02} d={hz - (SHOP_FRONTS[typeId] ?? hz - 0.14)} c={PAVING} />
        {props}
      </>
    );
  }

  if (BIG_SHOPS.has(typeId)) {
    // Big shops already have their own parking; add lamp posts and planters at the front corners.
    return (
      <>
        {typeId === "office" && <Slab x={0} z={(0.81 + hz) / 2} w={0.3} d={hz - 0.81} c={PAVING} y={0.02} />}
        <Lamp p={[-hx + 0.05, 0.02, hz - 0.05]} />
        <Lamp p={[hx - 0.05, 0.02, hz - 0.05]} />
        <Planter p={[-hx + 0.15, 0.02, hz - 0.06]} c={pickOf(BUSH)} />
        <Planter p={[hx - 0.15, 0.02, hz - 0.06]} c={pickOf(BUSH)} />
      </>
    );
  }

  return null;
}
