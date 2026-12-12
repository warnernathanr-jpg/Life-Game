// Surface detail for building materials, drawn in the shader from world position (so it needs no UVs, works the same
// on every box size and survives batching into instanced meshes): lap siding on walls, shingle rows on roofs, a window
// grid on tower glass, and darker reflective glass for windows. Lines fade out once they'd be closer than ~2 pixels, so
// a zoomed-out city doesn't shimmer. Only building parts use these (see `BuildingSurfaces` in models.tsx); roads,
// vehicles and markers keep plain materials.
import { createContext } from "react";
import * as THREE from "three";

/** True inside a building model: its boxes get surface detail and framed windows / doors. */
export const BuildingSurfaces = createContext(false);

export const WIN_COLORS = new Set(["#bfdbfe", "#93c5fd", "#bae6fd"]);

export type SurfaceKind = "wall" | "roof" | "glass" | "win";

const VERT_DECL = "varying vec3 vBWP;\nvarying vec3 vBWN;\nvarying float vBH;\n";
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

function frag(kind: SurfaceKind): string {
  const common = `vec3 N = normalize(vBWN); vec3 P = vBWP; float side = 1.0 - step(0.5, abs(N.y));
    float hz = abs(N.x) > abs(N.z) ? P.z : P.x;`;
  switch (kind) {
    case "wall":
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

/** Give a building material its surface detail. */
export function applySurface(m: THREE.MeshStandardMaterial, kind: SurfaceKind) {
  if (kind === "win" || kind === "glass") {
    m.roughness = 0.2;
    m.metalness = 0.4;
  }
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace("#include <worldpos_vertex>", `#include <worldpos_vertex>\n${VERT_BODY}`);
    sh.fragmentShader =
      VERT_DECL + NOISE + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n{${frag(kind)}}`);
  };
  m.customProgramCacheKey = () => `bsurf-${kind}`;
}
