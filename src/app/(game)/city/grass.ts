// Natural, non-repeating color variation for every grass surface (your land, the land beyond it, pond banks and the
// hills around the world). The grass texture only carries fine blade grain, which repeats every 4 tiles without being
// noticed; the larger patches come from noise on the world position in the shader, so they never repeat: lush darker
// clumps, sunny yellow-green and dry straw-colored spots of many sizes and shapes, with warped (not round) outlines.
import type * as THREE from "three";

const VERT_DECL = "varying vec3 vGrassW;\n";
const VERT_BODY = "\n  vGrassW = (modelMatrix * vec4(transformed, 1.0)).xyz;";

const FRAG_DECL = /* glsl */ `
varying vec3 vGrassW;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float gFbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) { v += a * gNoise(p); p = r * p * 2.03 + 17.0; a *= 0.5; }
  return v / 0.9375;
}
`;

const FRAG_BODY = /* glsl */ `
  {
    vec2 w = vGrassW.xz;
    // Warp the coordinates with low-frequency noise so patch outlines wander instead of forming blobs.
    vec2 q = w + 4.0 * vec2(gFbm(w * 0.05 + 3.1), gFbm(w * 0.05 + 8.7)) - 2.0;
    float big = gFbm(q * 0.09);           // broad tone drifts across many tiles
    float mid = gFbm(q * 0.3 + 5.0);      // clumps of a tile or two
    float fine = gFbm(q * 0.9 + 31.0);    // small patches
    float small = gNoise(q * 2.3 + 11.0); // tufts
    float lush = smoothstep(0.45, 0.75, mid) * (0.55 + 0.45 * big);
    float sunny = smoothstep(0.5, 0.8, big) * (1.0 - 0.7 * lush);
    float dry = smoothstep(0.66, 0.86, gFbm(q * 0.18 + 23.0));
    float clover = smoothstep(0.62, 0.8, fine) * (1.0 - dry);
    vec3 tint = vec3(1.0);
    tint = mix(tint, vec3(0.56, 0.68, 0.5), lush);            // deeper, bluer green
    tint = mix(tint, vec3(1.2, 1.16, 0.8), sunny * 0.85);   // warm yellow-green
    tint = mix(tint, vec3(1.32, 1.12, 0.66), dry * 0.65);     // straw
    tint = mix(tint, vec3(0.78, 0.86, 0.72), clover * 0.55);   // small darker clumps of many sizes
    tint *= 0.86 + 0.28 * small;
    diffuseColor.rgb *= tint;
  }
`;

/** Adds the world-space grass variation to a standard material; runs after any onBeforeCompile it already has. */
export function withGrassVariation<M extends THREE.MeshStandardMaterial>(m: M): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, renderer) => {
    prev?.call(m, sh, renderer);
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace("#include <worldpos_vertex>", "#include <worldpos_vertex>" + VERT_BODY);
    sh.fragmentShader = FRAG_DECL + sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>" + FRAG_BODY);
  };
  const prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => prevKey() + "|grass";
  m.needsUpdate = true;
  return m;
}
