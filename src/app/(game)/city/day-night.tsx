"use client";

// Day and night on the player's real clock: the sun rises in the east, crosses the sky and sets in the west (times from
// the date, see lib/sun.ts), the light turns golden around sunrise and sunset, then a cool moonlit night that stays
// bright enough to play. After dark windows light up (about 6 in 10, warm), glass towers glow floor by floor, shop lamps
// and street lights come on and pool light on the road, and car lights glow.
// No real lights are added at night (expensive on phones): everything glows through emissive materials.
import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { isRoadType, roadShape, type Lot } from "@/lib/roads";
import { parseClock, sunNow, type SunState } from "@/lib/sun";
import { setNightLook } from "./building-looks";
import { setCloudLight } from "./clouds";
import { mat, PALETTE } from "./models";

export type Sun = SunState & { minutes: number };

/**
 * The sun right now, checked every minute (and when the app comes back to the front). A `?time=19:30` in the page's
 * address previews another time of day.
 */
export function useSun(): Sun {
  const [override] = useState(() => (typeof window === "undefined" ? null : parseClock(new URLSearchParams(window.location.search).get("time"))));
  const [sun, setSun] = useState<Sun>(() => sunNow(override)); // the 3D city only renders in the browser
  useEffect(() => {
    const tick = () => setSun(sunNow(override));
    tick();
    const id = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [override]);
  return sun;
}

// Window glass colors used outside the detailed building models, and lamp heads; they glow at night.
const WINDOWS = ["#93c5fd", "#bfdbfe", "#bae6fd", "#7dd3fc"];
const LAMPS = ["#fef3c7"];
/** Car taillights (a red no model uses for anything else). */
export const TAIL_COLOR = "#c81e1e";
const WARM = new THREE.Color("#ffd27a");
const SUN_WHITE = new THREE.Color("#fff1dc");
const SUN_GOLD = new THREE.Color("#ff8a3a");
const MOON = new THREE.Color("#a9bdff");
const SKY_DAY = new THREE.Color("#e0f2fe");
const SKY_GOLD = new THREE.Color("#ffb488");
const SKY_NIGHT = new THREE.Color("#7b8fd0");
const GROUND_DAY = new THREE.Color("#4d7c0f");
const GROUND_NIGHT = new THREE.Color("#2a3550");

/** Light on the ponds (their shader is unlit): white by day, warm at sunset, dim blue at night. */
export const WATER_LIGHT = { value: new THREE.Color(1, 1, 1) };
const WATER_GOLD = new THREE.Color(0.95, 0.68, 0.5);
const WATER_NIGHT = new THREE.Color(0.2, 0.24, 0.42);

/** The ground's tile grid: lines are unlit, so they fade at night instead of glowing. */
export const GRID_MAT = new THREE.LineBasicMaterial({ color: "#7cb342", transparent: true, opacity: 0.55 });

function setGlow(night: number) {
  GRID_MAT.opacity = 0.55 * (1 - 0.7 * night);
  setNightLook(night);
  // Glass outside the detailed models (the shiny "metal" glass only; the same colors are used matte elsewhere, e.g. grass).
  for (const [main, top] of PALETTE.glass) {
    for (const c of [main, top]) {
      const m = mat(c, { metal: true });
      m.emissive.copy(WARM);
      m.emissiveIntensity = night * 0.22;
    }
  }
  for (const c of WINDOWS) {
    const m = mat(c);
    m.emissive.copy(WARM);
    m.emissiveIntensity = night * 0.9;
  }
  const tail = mat(TAIL_COLOR);
  tail.emissive.set("#ff2a2a");
  tail.emissiveIntensity = night * 1.4;
  for (const c of LAMPS) {
    const m = mat(c);
    m.emissive.set("#ffe7a3");
    m.emissiveIntensity = night * 1.8;
  }
}

const MIN_SUN = (7 * Math.PI) / 180; // shadows never longer than from a sun 7° up
const MOON_DIR = new THREE.Vector3(-0.45, 0.8, 0.4).normalize(); // high in the south-west, soft shadows

/** The sun (or moon) and the sky light for the time of day. */
export function DayNight({ sun, size }: { sun: Sun; size: number }) {
  const { invalidate } = useThree();
  const hemi = useRef<THREE.HemisphereLight>(null);
  const light = useRef<THREE.DirectionalLight>(null);
  const { day, gold, night, elevation, azimuth } = sun;
  const c = size / 2;
  const dist = size * 0.9 + 30;
  const sunUp = day > 0.05;
  const el = Math.max(MIN_SUN, elevation);
  const dir = sunUp ? new THREE.Vector3(Math.cos(el) * Math.cos(azimuth), Math.sin(el), Math.cos(el) * Math.sin(azimuth)) : MOON_DIR;
  const pos: [number, number, number] = [c + dir.x * dist, dir.y * dist, c + dir.z * dist];

  useLayoutEffect(() => {
    if (hemi.current) {
      hemi.current.intensity = 0.4 + 0.25 * night - 0.12 * gold * day;
      hemi.current.color.copy(SKY_DAY).lerp(SKY_GOLD, gold * 0.8).lerp(SKY_NIGHT, night);
      hemi.current.groundColor.copy(GROUND_DAY).lerp(SUN_GOLD, gold * 0.25).lerp(GROUND_NIGHT, night);
    }
    const l = light.current;
    if (l) {
      // The light's target isn't in the scene, so its matrix must be updated by hand or the sun aims at (0, 0, 0).
      l.target.position.set(c, 0, c);
      l.target.updateMatrixWorld();
      // Same for the shadow camera's bounds: set as props, but only used once the projection is rebuilt.
      l.shadow.camera.updateProjectionMatrix();
      const high = Math.min(1, Math.max(0, (elevation * 180) / Math.PI / 30));
      l.intensity = sunUp ? 2.6 * day * (0.55 + 0.45 * high) + 1.2 * gold * day : 0.7 * night;
      l.color.copy(sunUp ? SUN_WHITE.clone().lerp(SUN_GOLD, gold) : MOON);
    }
    setGlow(night);
    setCloudLight(day, gold);
    WATER_LIGHT.value.setRGB(1, 1, 1).lerp(WATER_GOLD, gold * day).lerp(WATER_NIGHT, night);
    invalidate();
  }, [day, gold, night, elevation, sunUp, c, invalidate]);

  return (
    <>
      <hemisphereLight ref={hemi} args={["#e0f2fe", "#4d7c0f", 0.4]} />
      <directionalLight
        ref={light}
        position={pos}
        intensity={1.6}
        castShadow
        shadow-mapSize={typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? [2048, 2048] : [4096, 4096]}
        shadow-camera-left={-size * 0.78}
        shadow-camera-right={size * 0.78}
        shadow-camera-top={size * 0.78}
        shadow-camera-bottom={-size * 0.78}
        shadow-normalBias={0.02}
        shadow-radius={3}
        shadow-camera-far={dist * 2 + 20}
        shadow-bias={-0.0005}
        target-position={[c, 0, c]}
      />
    </>
  );
}

const POLE = new THREE.CylinderGeometry(0.012, 0.016, 1, 6);
const HEAD = new THREE.BoxGeometry(1, 1, 1);
const POOL = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
const POLE_MAT = new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.6, metalness: 0.3 });
/** A soft round pool of light: bright in the middle, fading to nothing at the edge. */
function poolTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const POOL_MAT = new THREE.MeshBasicMaterial({ color: "#ffcf73", map: poolTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });

/**
 * Street lights along roads (not dirt roads or bridges): every other tile of a straight stretch or a corner, on the
 * curb, alternating sides. Their heads glow after dark and light a pool on the road.
 */
export function StreetLights({ lots, roads, night }: { lots: Lot[]; roads: Set<string>; night: number }) {
  const spots = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    for (const t of lots) {
      if (!isRoadType(t.type_id) || t.type_id === "dirt_road" || t.type_id === "bridge") continue;
      const s = roadShape(t.x, t.y, roads);
      const n = [s.n, s.s, s.e, s.w].filter(Boolean).length;
      if (n > 2) continue; // not in junctions
      const alongX = s.e || s.w;
      if (alongX && (t.x % 2 !== 0)) continue;
      if (!alongX && (t.y % 2 !== 0)) continue;
      const flip = (alongX ? t.x / 2 : t.y / 2) % 2 === 0 ? 1 : -1;
      const off = 0.43 * flip;
      out.push(alongX ? { x: t.x + 0.5, z: t.y + 0.5 + off } : { x: t.x + 0.5 + off, z: t.y + 0.5 });
    }
    return out;
  }, [lots, roads]);

  const poles = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const pools = useRef<THREE.InstancedMesh>(null);
  const { invalidate } = useThree();

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    spots.forEach((p, i) => {
      poles.current?.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0.2, p.z), q, new THREE.Vector3(1, 0.4, 1)));
      heads.current?.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0.41, p.z), q, new THREE.Vector3(0.06, 0.025, 0.06)));
      pools.current?.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0.035, p.z), q, new THREE.Vector3(0.38, 1, 0.38)));
    });
    for (const r of [poles, heads, pools]) {
      if (!r.current) continue;
      r.current.count = spots.length;
      r.current.instanceMatrix.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
    invalidate();
  }, [spots, invalidate]);

  useLayoutEffect(() => {
    const dark = Math.max(0, (night - 0.3) / 0.7);
    POOL_MAT.opacity = 0.6 * dark;
    POOL_MAT.visible = dark > 0.02;
    invalidate();
  }, [night, invalidate]);

  if (spots.length === 0) return null;
  const cap = spots.length;
  return (
    <group>
      <instancedMesh key={`p${cap}`} ref={poles} args={[POLE, POLE_MAT, cap]} castShadow raycast={() => null} />
      <instancedMesh key={`h${cap}`} ref={heads} args={[HEAD, mat("#fef3c7"), cap]} raycast={() => null} />
      <instancedMesh key={`g${cap}`} ref={pools} args={[POOL, POOL_MAT, cap]} raycast={() => null} renderOrder={2} />
    </group>
  );
}
