"use client";
// Dev-only render harness (not shipped): draws a generated city with no database, for graphics comparisons.
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Lot } from "@/lib/roads";

const City3D = dynamic(() => import("../(game)/city/city-3d"), { ssr: false });

const SIZES: Record<string, [number, number]> = {
  cottage: [1, 1], house: [1, 1], suburban: [1, 1], small_cottage: [1, 1], duplex: [2, 1], luxury: [2, 2], highrise: [2, 2],
  office: [2, 2], hotel: [2, 2], mall: [3, 3], cinema: [2, 2], grocery: [2, 1], cafe: [1, 1], restaurant: [1, 1], clothing: [1, 1],
  corner_shop: [1, 1], bank: [1, 1], factory: [2, 2], workshop: [2, 2], warehouse: [2, 1], small_factory: [1, 1], distribution: [3, 3],
  school: [2, 1], high_school: [2, 2], library: [2, 1], university: [3, 3], park: [1, 1], court: [2, 2], garden: [3, 3], pool: [1, 1],
  community: [2, 1], gym: [2, 1], soccer_field: [3, 3], police: [1, 1], fire_station: [1, 1], clinic: [1, 1], hospital: [2, 2],
  city_hall: [2, 2], gas_station: [1, 1], bus_station: [1, 1], parking: [2, 1], clock_tower: [1, 1], fountain: [2, 2], monument: [2, 2],
};
const ZONES: Record<string, string[]> = {
  down: ["highrise", "office", "hotel", "office", "highrise", "bank", "cafe", "restaurant", "cinema", "mall", "city_hall", "fountain", "clock_tower"],
  mid: ["grocery", "cafe", "restaurant", "clothing", "corner_shop", "duplex", "suburban", "hospital", "police", "fire_station", "library", "school", "high_school", "park", "gym", "community", "bus_station", "parking", "monument", "clinic"],
  res: ["cottage", "house", "suburban", "small_cottage", "duplex", "luxury", "park", "court", "pool", "suburban", "house", "garden", "school", "university", "soccer_field"],
  ind: ["factory", "workshop", "warehouse", "small_factory", "distribution", "gas_station"],
};

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

function makeCity(size: number, seed = 7): Lot[] {
  const r = rng(seed);
  const lots: Lot[] = [];
  const taken = new Set<string>();
  const k = (x: number, y: number) => `${x},${y}`;
  const add = (type_id: string, x: number, y: number, w = 1, h = 1) => {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) taken.add(k(x + i, y + j));
    lots.push({ id: `l${lots.length}`, type_id, x, y, w, h, facing: null, color_seed: null });
  };
  const step = 7;
  for (let i = 1; i < size; i += step) for (let t = 0; t < size; t++) {
    const kind = i === 1 + step * Math.floor(size / step / 2) ? "avenue" : "road";
    if (!taken.has(k(t, i))) add(kind, t, i);
    if (!taken.has(k(i, t))) add(kind, i, t);
  }
  // A lake in one corner.
  const lx = size - 12, ly = size - 11;
  for (let x = lx; x < lx + 5; x++) for (let y = ly; y < ly + 4; y++) if (!taken.has(k(x, y)) && (x - lx - 2) ** 2 / 6 + (y - ly - 1.5) ** 2 / 4 < 1.2) add("water", x, y);
  const c = size / 2;
  const fits = (x: number, y: number, w: number, h: number) => {
    if (x + w > size || y + h > size) return false;
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (taken.has(k(x + i, y + j))) return false;
    return true;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (taken.has(k(x, y))) continue;
    const d = Math.hypot(x - c, y - c) / c;
    const zone = x < size * 0.3 && y < size * 0.3 ? "ind" : d < 0.28 ? "down" : d < 0.55 ? "mid" : "res";
    if (r() < (zone === "res" ? 0.12 : 0.05)) { add("tree", x, y); continue; }
    const list = ZONES[zone];
    for (let tries = 0; tries < 4; tries++) {
      const t = list[Math.floor(r() * list.length)];
      let [w, h] = SIZES[t];
      if (r() < 0.5) [w, h] = [h, w];
      if (fits(x, y, w, h)) { add(t, x, y, w, h); break; }
    }
  }
  return lots;
}

export default function Harness() {
  const [q] = useState(() => (typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(location.search)));
  const size = Number(q.get("size") ?? 24);
  const [lots] = useState(() => makeCity(size, Number(q.get("seed") ?? 7)));
  useEffect(() => { (window as unknown as { __lots: number }).__lots = lots.length; }, [lots]);
  const none = new Set<string>();
  return (
    <div data-map style={{ position: "fixed", inset: 0 }}>
      <City3D
        size={size} lots={lots} needsRoad={none} understaffed={none} input="point" ghostDims={null}
        ghostOk={() => true} strokeOk={() => true} strokeColor="build" onTile={() => {}} onStroke={() => {}} onStrokeChange={() => {}}
        showGrid={false}
      />
    </div>
  );
}
