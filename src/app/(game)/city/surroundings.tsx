"use client";

// The land around the world (at least 50 wide), so the city sits in rolling wooded hills that fade into the haze instead of floating
// as a square: one height-field mesh (vertex colors over the lawn's grass texture) plus instanced trees on the near
// slopes. /dev-render?land=none hides it, for before/after shots.
import { useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { liveGfxHigh, subscribeGfx } from "@/lib/graphics";
import * as THREE from "three";
import { worldSize } from "@/lib/game";
import { FAR_SHAPE, FIR, FIR_GREENS, LEAF_CROWN, LEAF_GREENS, TRUNK } from "./foliage";
import { grassTexture, useLodUpdates } from "./graphics";
import { LodInstances, type LodPart } from "./lod";
import { leafMat, mat } from "./models";
import { withGrassVariation } from "./grass";

const SHOW = !(typeof window !== "undefined" && window.location.pathname.startsWith("/dev-render")
  && new URLSearchParams(window.location.search).get("land") === "none");

// Smooth value noise and fractal sums of it (deterministic, so the landscape is the same every visit).
function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x: number, y: number, oct = 4) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * noise(x * f, y * f); f *= 2.03; amp *= 0.5; }
  return v / (1 - Math.pow(0.5, oct));
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const C = {
  meadow: new THREE.Color("#86a865"), // the far lawn's color, so the ground runs on without a seam
  forest: new THREE.Color("#3f6430"),
  forestDark: new THREE.Color("#2f4f2b"),
};

const EXTENT = 360; // texture scale reference
const SEGS = 160;
/** The grid is stretched outward: about 2 units per segment near the world, much coarser far away, out to ±1,050. */
const stretch = (t: number) => Math.sign(t) * (150 * Math.abs(t) + 900 * Math.abs(t) ** 4);

type Tree = { x: number; z: number; y: number; s: number; fir: boolean; c: string };

function build(cx: number, cz: number, world: number) {
  const H = world / 2; // half the world's width
  const g = new THREE.PlaneGeometry(2, 2, SEGS, SEGS).rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = stretch(pos.getX(i)), z = stretch(pos.getZ(i));
    pos.setX(i, x); pos.setZ(i, z);
    uv.setXY(i, x / EXTENT + 0.5, 0.5 - z / EXTENT);
  }
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  const trees: Tree[] = [];
  const heightAt = (x: number, z: number) => {
    // Distance past the world's edge (a rounded square), 0 inside.
    const dx = Math.max(0, Math.abs(x) - H), dz = Math.max(0, Math.abs(z) - H);
    const e = Math.hypot(dx, dz);
    const u = (x + 500) / 40, v = (z + 500) / 40;
    return smooth(0, 18, e) * (1 + 7 * fbm(u * 1.4, v * 1.4)) + smooth(25, 90, e) * 9 * fbm(u * 0.6 + 4, v * 0.6);
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h - 0.03);
    const dx = Math.max(0, Math.abs(x) - H), dz = Math.max(0, Math.abs(z) - H);
    const e = Math.hypot(dx, dz);
    const n = fbm(x / 6 + 30, z / 6, 3);
    col.copy(C.meadow).lerp(n > 0.5 ? C.forest : C.forestDark, smooth(2, 30, e) * (0.45 + 0.25 * n));
    colors.set([col.r, col.g, col.b], i * 3);
  }
  // Trees scattered over the near slopes, thinning out with distance, so the forest past the hedge carries on uphill.
  for (let i = 0; i < 1100; i++) {
    const a = hash2(i, 1.3) * Math.PI * 2;
    const r = H + 0.5 + Math.pow(hash2(i, 2.7), 1.6) * 24;
    // A point on a rounded square of "radius" r around the world.
    const c = Math.cos(a), sn = Math.sin(a), k = Math.max(Math.abs(c), Math.abs(sn));
    const x = (c / k) * r * (0.8 + 0.2 * k) + (hash2(i, 5.1) - 0.5) * 3, z = (sn / k) * r * (0.8 + 0.2 * k) + (hash2(i, 6.3) - 0.5) * 3;
    if (Math.abs(x) < H + 0.3 && Math.abs(z) < H + 0.3) continue;
    const h = heightAt(x, z);
    const slope = Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
    if (slope > 1.1 || h > 12) continue;
    const fir = hash2(i, 8) < 0.4;
    const pal = fir ? FIR_GREENS : LEAF_GREENS;
    trees.push({ x: x + cx, z: z + cz, y: h - 0.08, s: 0.9 + hash2(i, 9) * 1.1, fir, c: pal[Math.floor(hash2(i, 10) * pal.length)] });
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.translate(cx, 0, cz);
  return { geometry: g, trees };
}

/** The hills' material: the lawn's grass texture over the vertex colors, and its own, lighter haze. */
function terrainMaterial() {
  const t = grassTexture()?.clone() ?? null;
  if (t) { t.repeat.set(EXTENT / 4, EXTENT / 4); t.needsUpdate = true; }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: t });
  // Distant land keeps more of its color than the scene's haze allows, so far ridges still read against the sky, and
  // fades out fully before the camera's far plane.
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <fog_fragment>", "#ifdef USE_FOG\n  float fogFactor = max( 0.5 * smoothstep( fogNear + 30.0, fogFar + 220.0, vFogDepth ), smoothstep( 320.0, 480.0, vFogDepth ) );\n  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif");
  };
  return withGrassVariation(m);
}

/** The trees' parts (fir tiers, broadleaf crowns, trunks), with a green per tree. Off-screen ones are skipped and far ones simplified (lod.ts). */
function treeParts(trees: Tree[]): LodPart[] {
  const up = new THREE.Vector3(0, 1, 0);
  const at = (list: Tree[], y: number, sx: number, sy: number) =>
    list.map((t) =>
      new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y + y * t.s, t.z), new THREE.Quaternion().setFromAxisAngle(up, t.x * 3.7), new THREE.Vector3(sx * t.s, sy * t.s, sx * t.s)),
    );
  const colors = (list: Tree[]) => list.map((t) => new THREE.Color(t.c));
  const firs = trees.filter((t) => t.fir);
  const leafy = trees.filter((t) => !t.fir);
  const leaves = leafMat("#ffffff");
  return [
    { geo: FIR, mat: leaves, mats: at(firs, 0.42, 0.34, 0.6), colors: colors(firs), receive: false, far: FAR_SHAPE.get(FIR) },
    { geo: LEAF_CROWN, mat: leaves, mats: at(leafy, 0.34, 0.42, 0.36), colors: colors(leafy), receive: false, far: FAR_SHAPE.get(LEAF_CROWN) },
    { geo: TRUNK, mat: mat("#5b4330"), mats: at(trees, 0.13, 0.08, 0.26), receive: false },
  ];
}

function HillTrees({ trees }: { trees: Tree[] }) {
  const lod = useMemo(() => new LodInstances(treeParts(trees)), [trees]);
  useLayoutEffect(() => () => lod.dispose(), [lod]);
  useLodUpdates(() => lod);
  return <primitive object={lod.group} />;
}

export function Surroundings({ size }: { size: number }) {
  const cx = size / 2, cz = size / 2;
  const world = worldSize(size);
  const scene = useMemo(() => {
    if (!SHOW) return null;
    const { geometry, trees } = build(cx, cz, world);
    return { geometry, material: terrainMaterial(), trees };
  }, [cx, cz, world]);
  // Standard quality (older phones) leaves out the ~1,000 trees on the slopes.
  const high = useSyncExternalStore(subscribeGfx, liveGfxHigh, () => true);
  if (!scene) return null;
  return (
    <group userData={{ noBatch: true }}>
      <mesh geometry={scene.geometry} material={scene.material} receiveShadow raycast={() => null} />
      {high && <HillTrees trees={scene.trees} />}
    </group>
  );
}
