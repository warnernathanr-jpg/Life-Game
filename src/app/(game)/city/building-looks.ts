// Surface detail for building materials, drawn in the shader from world position (so it needs no UVs, works the same
// on every box size and survives batching into instanced meshes): lap siding on walls, shingle rows on roofs, a window
// grid on tower glass, and darker reflective glass for windows. Lines fade out once they'd be closer than ~2 pixels, so
// a zoomed-out city doesn't shimmer. Only building parts use these (see `BuildingSurfaces` in models.tsx); roads,
// vehicles and markers keep plain materials.
import { createContext } from "react";
import * as THREE from "three";

/** Materials ("mat") and detailed models ("arch") are on; a local /dev-render?real=… can switch them for comparison shots. */
export const REAL: string =
  (typeof window !== "undefined" && window.location.pathname.startsWith("/dev-render")
    ? new URLSearchParams(window.location.search).get("real")
    : null) ?? "mat-arch";
export const REAL_MAT = REAL.includes("mat");
export const REAL_ARCH = REAL.includes("arch");

export type WallKind = "siding" | "brick" | "stucco" | "stone" | "concrete" | "metal";

/** What a building model's boxes look like: null outside buildings. */
export type BuildingLook = { wall: WallKind; wallColors: ReadonlySet<string>; brick: string };
export const BuildingSurfaces = createContext<BuildingLook | null>(null);

export const WIN_COLORS = new Set(["#bfdbfe", "#93c5fd", "#bae6fd"]);

export type SurfaceKind = "wall" | "roof" | "glass" | "win" | "paint" | "leaf" | `wall-${WallKind}`;

const BRICKS = ["#9c4a36", "#a65a3c", "#8a4b3a", "#b0704e", "#7d3f31", "#c08a62"];
const STONE_IDS = new Set(["bank", "city_hall", "library", "museum", "police", "university", "high_school", "clock_tower"]);
const CONCRETE_IDS = new Set(["office", "highrise", "hotel", "hospital", "parking", "cinema", "mall", "airport", "stadium"]);
const METAL_IDS = new Set(["workshop", "warehouse", "factory", "small_factory", "distribution", "gas_station", "bus_station", "recycling"]);
const BRICK_IDS = new Set(["apartments", "house", "school", "fire_station", "corner_shop", "restaurant", "grocery", "community", "gym", "clinic", "bakery", "bookstore", "post_office"]);

function seedPick(seed: number, salt: number) {
  let h = Math.imul(seed ^ Math.imul(salt + 7, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 15;
  return ((h >>> 0) % 1000) / 1000;
}

/** The wall material a building gets: civic stone, towers concrete, industry metal, homes and shops a seeded mix. */
export function wallFor(typeId: string, seed: number): WallKind {
  if (STONE_IDS.has(typeId)) return "stone";
  if (CONCRETE_IDS.has(typeId)) return "concrete";
  if (METAL_IDS.has(typeId)) return "metal";
  if (typeId === "pharmacy") return "stucco";
  const r = seedPick(seed, 1);
  if (BRICK_IDS.has(typeId)) return r < 0.75 ? "brick" : "stucco";
  if (typeId === "luxury") return r < 0.6 ? "stucco" : "stone";
  return r < 0.5 ? "siding" : r < 0.8 ? "brick" : "stucco";
}
export function brickFor(seed: number) {
  return BRICKS[Math.floor(seedPick(seed, 2) * BRICKS.length)];
}

/** Glass materials, so the sky reflection can be handed to them once it exists (graphics.tsx). */
const glassMaterials = new Set<THREE.MeshStandardMaterial>();
let skyEnv: THREE.Texture | null = null;
export function setSkyReflection(tex: THREE.Texture | null) {
  skyEnv = tex;
  for (const m of glassMaterials) {
    m.envMap = tex;
    m.needsUpdate = true;
  }
}

const VERT_DECL = "varying vec3 vBWP;\nvarying vec3 vBWN;\nvarying float vBH;\nvarying vec3 vBC;\n";
const VERT_BODY = `
  vec4 bwp = vec4(transformed, 1.0);
  vec3 bwn = objectNormal;
  vec3 bup = vec3(0.0, 1.0, 0.0);
  #ifdef USE_INSTANCING
    bwp = instanceMatrix * bwp;
    bwn = mat3(instanceMatrix) * bwn;
    bup = mat3(instanceMatrix) * bup;
  #endif
  vBH = length(mat3(modelMatrix) * bup); // the box's height in the world (unit box geometry)
  bwp = modelMatrix * bwp;
  vBWP = bwp.xyz;
  vBWN = normalize(mat3(modelMatrix) * bwn);
  vec4 bc = vec4(0.0, 0.0, 0.0, 1.0);
  #ifdef USE_INSTANCING
    bc = instanceMatrix * bc;
  #endif
  vBC = (modelMatrix * bc).xyz; // the box's centre: one window = one box, lit or not as a whole
`;

const NOISE = `
float bh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bh(i), bh(i + vec2(1, 0)), f.x), mix(bh(i + vec2(0, 1)), bh(i + vec2(1, 1)), f.x), f.y); }
// A thin dark line every \`step\` along v, faded out when lines get closer than ~2 pixels (no shimmer when zoomed out).
float lines(float v, float step, float width) {
  float x = v / step; float fw = fwidth(x);
  float l = smoothstep(1.0 - width - fw, 1.0 - width, fract(x)) * (1.0 - smoothstep(0.25, 0.6, fw));
  return l;
}
`;

/** Ground, paving and planting colors used inside models: no siding lines on these. */
export const PLAIN_COLORS = new Set([
  "#d6d3d1", "#4b5563", "#65a30d", "#4ade80", "#e7e5e4", "#38bdf8", "#4d7c0f", "#22c55e", "#16a34a", "#15803d", "#86efac", "#a3e635",
]);

const BUMP = `
vec3 bldBump(vec3 p, vec3 n, float h) {
  vec3 sx = dFdx(p); vec3 sy = dFdy(p); vec3 r1 = cross(sy, n); vec3 r2 = cross(n, sx);
  float det = dot(sx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
`;

// Weathering on every realistic surface: a darker band near the ground and faint vertical streaks.
const GRIME = `
  float grime = (1.0 - 0.2 * (1.0 - smoothstep(0.0, 0.2, P.y))) * (0.96 + 0.06 * bn(vec2(hz * 18.0, P.y * 2.5)));
  diffuseColor.rgb *= mix(1.0, grime, side);`;

// Leaves: clusters and hollows from 3D noise (blended by the normal, so no stretching on the sides), sunlit tops warmer
// and lighter, undersides and hollows darker, a fine leaf grain up close. Fades to a plain tone when zoomed out.
const LEAF = `
  vec3 N = normalize(vBWN); vec3 P = vBWP;
  vec3 w = abs(N); w /= (w.x + w.y + w.z);
  float n1 = bn(P.xz * 24.0) * w.y + bn(P.xy * 24.0 + 7.0) * w.z + bn(P.zy * 24.0 + 3.0) * w.x;
  float n2 = bn(P.xz * 75.0 + 3.1) * w.y + bn(P.xy * 75.0 + 1.7) * w.z + bn(P.zy * 75.0 + 5.3) * w.x;
  float px = length(fwidth(P));
  float f1 = 1.0 - smoothstep(0.25, 0.6, px * 24.0);
  float f2 = 1.0 - smoothstep(0.25, 0.6, px * 75.0);
  float cl = mix(0.55, smoothstep(0.3, 0.72, n1), f1);
  float up = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = diffuseColor.rgb;
  vec3 lit = base * vec3(1.14, 1.16, 0.84);
  diffuseColor.rgb = mix(base * 0.58, mix(base, lit, up), 0.3 + 0.7 * cl) * (0.93 + 0.14 * (n2 - 0.5) * 2.0 * f2) * mix(0.8, 1.06, up);
  bH = cl * 0.01 * f1 + n2 * 0.003 * f2;`;

function fragReal(kind: SurfaceKind): string | null {
  const common = `vec3 N = normalize(vBWN); vec3 P = vBWP; float side = 1.0 - step(0.5, abs(N.y));
    float hz = abs(N.x) > abs(N.z) ? P.z : P.x;`;
  if (kind === "leaf") return LEAF;
  switch (kind) {
    case "wall-brick":
      return `${common}
        float row = floor(P.y / 0.019);
        float jx = hz + 0.024 * mod(row, 2.0);
        float bf = 1.0 - smoothstep(0.12, 0.3, fwidth(P.y / 0.019));
        float m = max(lines(P.y, 0.019, 0.22), lines(jx, 0.048, 0.1)) * side * bf;
        float var = mix(1.0, mix(0.84, 1.1, bh(vec2(floor(jx / 0.048), row))), bf) * (0.94 + 0.1 * bn(P.xz * 60.0 + P.y * 50.0));
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, var, side), vec3(0.72, 0.69, 0.65), m * 0.8 + 0.12 * (1.0 - bf) * side);
        bH = -m * 0.004;${GRIME}`;
    case "wall-stone":
      return `${common}
        float row = floor(P.y / 0.07);
        float jx = hz + 0.06 * mod(row, 2.0);
        float m = max(lines(P.y, 0.07, 0.07), lines(jx, 0.13, 0.04)) * side;
        float var = mix(0.9, 1.06, bh(vec2(floor(jx / 0.13), row))) * (0.93 + 0.1 * bn(vec2(hz, P.y) * 30.0));
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, var, side), diffuseColor.rgb * 0.72, m);
        bH = -m * 0.004 + 0.0015 * bn(vec2(hz, P.y) * 40.0);${GRIME}`;
    case "wall-stucco":
      return `${common}
        float n1 = bn(vec2(hz, P.y) * 90.0), n2 = bn(vec2(hz, P.y) * 9.0);
        diffuseColor.rgb *= (0.95 + 0.06 * n1) * (0.96 + 0.06 * n2);
        bH = 0.0012 * n1;${GRIME}`;
    case "wall-concrete":
      return `${common}
        float m = max(lines(P.y, 0.24, 0.05), lines(hz, 0.3, 0.035)) * side;
        float var = mix(0.95, 1.04, bh(vec2(floor(hz / 0.3), floor(P.y / 0.24))));
        diffuseColor.rgb *= mix(1.0, var, side) * (1.0 - 0.25 * m) * (0.96 + 0.06 * bn(vec2(hz, P.y) * 50.0));
        bH = -m * 0.004;${GRIME}`;
    case "wall-metal":
      return `${common}
        float fw = fwidth(hz / 0.035);
        float rib = (0.5 + 0.5 * sin(hz / 0.035 * 6.2832)) * (1.0 - smoothstep(0.3, 0.7, fw)) * side;
        diffuseColor.rgb *= (0.9 + 0.14 * rib);
        bH = rib * 0.003;${GRIME}`;
    case "wall-siding":
    case "wall":
      return `${common}
        float tall = step(0.9, vBH);
        float x = P.y / 0.05; float fwx = fwidth(x);
        float lap = fract(x) * (1.0 - smoothstep(0.3, 0.7, fwx)) * (1.0 - tall) * side;
        diffuseColor.rgb *= (0.88 + 0.14 * lap) * (0.96 + 0.06 * bn(vec2(hz, P.y) * 40.0));
        bH = lap * 0.003;${GRIME}`;
    case "paint":
      return `${common}
        diffuseColor.rgb *= 0.97 + 0.05 * bn(vec2(hz, P.y) * 60.0 + P.xz * 20.0);${GRIME}`;
    case "roof":
      return `${common}
        float row = floor(P.y / 0.035);
        float r1 = lines(P.y, 0.035, 0.18);
        float r2 = lines(P.x + P.z + row * 0.03, 0.06, 0.1);
        float tile = mix(0.86, 1.08, bh(vec2(floor((P.x + P.z) / 0.06 + row * 0.5), row)));
        float n = bn(vec2(hz, P.y) * 30.0);
        diffuseColor.rgb *= (1.0 - 0.3 * max(r1, r2 * 0.7)) * (0.9 + 0.14 * n) * tile;
        bH = -max(r1, r2 * 0.6) * 0.004;`;
    default:
      return null;
  }
}

function frag(kind: SurfaceKind): string {
  if (REAL_MAT) {
    const r = fragReal(kind);
    if (r) return r;
  }
  const common = `vec3 N = normalize(vBWN); vec3 P = vBWP; float side = 1.0 - step(0.5, abs(N.y));
    float hz = abs(N.x) > abs(N.z) ? P.z : P.x;`;
  switch (kind) {
    case "leaf":
      return LEAF;
    case "paint":
      return "";
    case "wall":
    default:
      return `${common}
        // Lap siding on low buildings; on tall ones (towers, hospitals) faint floor bands instead.
        float tall = step(0.9, vBH);
        float sid = mix(lines(P.y, 0.05, 0.12), 0.6 * lines(P.y, 0.24, 0.07), tall) * side;
        float speck = bn(vec2(hz, P.y) * 40.0 + P.xz * 3.0);
        diffuseColor.rgb *= (1.0 - 0.16 * sid) * (0.95 + 0.07 * speck);`;
    case "roof": {
      return `${common}
        float row = floor(P.y / 0.04);
        float r1 = lines(P.y, 0.04, 0.16);
        float r2 = lines(P.x + P.z + row * 0.035, 0.07, 0.10) ;
        float n = bn(vec2(hz, P.y) * 22.0);
        diffuseColor.rgb *= (1.0 - 0.22 * max(r1, r2 * 0.7)) * (0.9 + 0.16 * n) * mix(0.93, 1.05, bh(vec2(floor((P.x + P.z) / 0.07 + row * 0.5), row)));`;
    }
    case "glass":
      return `${common}
        float fl = lines(P.y, 0.12, 0.28);
        float mu = lines(hz, 0.1, 0.16);
        float pane = bh(vec2(floor(hz / 0.1), floor(P.y / 0.12)));
        vec3 sky = mix(diffuseColor.rgb * 0.55, vec3(0.80, 0.88, 0.96), 0.18 + 0.2 * step(0.82, pane));
        vec3 g = mix(diffuseColor.rgb, sky, side);
        diffuseColor.rgb = mix(g, vec3(0.88, 0.9, 0.92), max(fl, mu) * side);`;
    case "win":
      return `${common}
        float streak = smoothstep(0.35, 0.5, fract((hz + P.y) * 4.0)) * (1.0 - smoothstep(0.5, 0.65, fract((hz + P.y) * 4.0)));
        diffuseColor.rgb = mix(vec3(0.16, 0.25, 0.36), vec3(0.72, 0.84, 0.94), 0.12 + 0.35 * streak);`;
  }
}

/** How dark it is (0 day … 1 night), shared by every window and glass material; set by day-night.tsx. */
const NIGHT = { value: 0 };
export function setNightLook(night: number) {
  NIGHT.value = night;
  for (const m of glassMaterials) m.envMapIntensity = 1.1 * (1 - 0.85 * night);
}

// After dark, about 6 in 10 windows are lit with a warm light (seeded by each window's position, so the same ones stay
// lit) and glass towers light up floor by floor in patches. Emissive only: no extra lights, no extra draw calls.
const GLOW: Partial<Record<SurfaceKind, string>> = {
  win: `if (uNight > 0.001) {
    float lit = step(0.4, bh(vBC.xz * 3.71 + vec2(vBC.y * 5.3, vBC.y * 1.9)));
    vec3 lamp = mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.82, 0.55), bh(vBC.zx * 2.13 + vBC.y));
    totalEmissiveRadiance += uNight * lit * lamp * 1.7;
  }`,
  glass: `if (uNight > 0.001) {
    vec3 N = normalize(vBWN); vec3 P = vBWP; float side = 1.0 - step(0.5, abs(N.y));
    float hz = abs(N.x) > abs(N.z) ? P.z : P.x;
    vec2 cell = vec2(floor(hz / 0.3), floor(P.y / 0.12));
    float lit = step(0.5, bh(cell + floor(vBC.xz) * 7.1));
    float frame = max(lines(P.y, 0.12, 0.28), lines(hz, 0.1, 0.16));
    vec3 lamp = mix(vec3(1.0, 0.7, 0.36), vec3(0.95, 0.9, 0.8), bh(cell.yx + 3.0));
    totalEmissiveRadiance += uNight * side * lit * (1.0 - frame) * lamp * 1.1;
  }`,
};

/** Give a building material its surface detail. */
export function applySurface(m: THREE.MeshStandardMaterial, kind: SurfaceKind) {
  if (kind === "win" || kind === "glass") {
    m.roughness = REAL_MAT ? 0.08 : 0.2;
    m.metalness = REAL_MAT ? 0.1 : 0.4;
    if (REAL_MAT) {
      m.envMapIntensity = 1.1;
      m.envMap = skyEnv;
      glassMaterials.add(m);
    }
  }
  if (REAL_MAT && kind !== "win" && kind !== "glass") m.roughness = kind === "wall-metal" ? 0.55 : 0.92;
  if (kind === "leaf") m.roughness = 0.8;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace("#include <worldpos_vertex>", `#include <worldpos_vertex>\n${VERT_BODY}`);
    let f = sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\nfloat bH = 0.0;\n{${frag(kind)}}`);
    const glow = GLOW[kind];
    if (glow) {
      sh.uniforms.uNight = NIGHT;
      f = "uniform float uNight;\n" + f.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${glow}`);
    }
    if (REAL_MAT) f = f.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = bldBump(-vViewPosition, normal, bH);");
    sh.fragmentShader = VERT_DECL + NOISE + (REAL_MAT ? BUMP : "") + f;
  };
  m.customProgramCacheKey = () => `bsurf-${REAL}-${kind}`;
}
