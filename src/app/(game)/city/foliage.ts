// Shapes and colors for trees, bushes and grass. Every tree in the game (tree tiles, parks, lots, the forest past the
// edge) is built from these few shared geometries, so they batch into a handful of draw calls.
//
// Crowns are clumps of leafy lobes (not one ball): each lobe is a slightly bumpy low-poly sphere, and their normals lean
// toward the crown's centre so the whole clump is lit as one soft mass. Conifers are stacked tiers with ragged rims.
// Leaf detail (darker hollows, sunlit tops, small leaf clusters) is drawn in the shader ("leaf" in building-looks.ts).
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** "real" (soft leafy crowns + leaf shader), "shape" (clumped faceted crowns only) or "none" (the old balls and cones). */
export const FOLIAGE: string =
  (typeof window !== "undefined" && window.location.pathname.startsWith("/dev-render")
    ? new URLSearchParams(window.location.search).get("tree")
    : null) ?? "real";
export const FOLIAGE_ON = FOLIAGE !== "none";
export const FOLIAGE_SOFT = FOLIAGE === "real";

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

type Lobe = [x: number, y: number, z: number, r: number];

/** A clump of bumpy lobes. Normals blend each lobe's own with the clump's (soft) or stay faceted. */
function clump(lobes: Lobe[], soft: boolean, bump = 0.16): THREE.BufferGeometry {
  const parts = lobes.map(([cx, cy, cz, r], li) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const nor = g.getAttribute("normal") as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // Same corner → same push (the geometry repeats corners per face), so no cracks open up.
      const k = 1 - bump / 2 + bump * hash(Math.round(v.x * 1000) + li * 13, Math.round(v.y * 1000), Math.round(v.z * 1000));
      v.multiplyScalar(k);
      pos.setXYZ(i, v.x + cx, v.y + cy, v.z + cz);
      if (soft) {
        n.set(v.x, v.y, v.z).normalize().multiplyScalar(0.45).add(new THREE.Vector3(v.x + cx, v.y + cy * 0.6, v.z + cz).normalize().multiplyScalar(0.55)).normalize();
        nor.setXYZ(i, n.x, n.y, n.z);
      }
    }
    if (!soft) g.computeVertexNormals();
    g.deleteAttribute("uv");
    return g;
  });
  return mergeGeometries(parts)!;
}

/** Around a ring: n lobes at radius d and height y. */
function ring(n: number, d: number, y: number, r: number, turn = 0): Lobe[] {
  return Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return [Math.cos(a) * d, y + (i % 2 ? 0.04 : -0.03), Math.sin(a) * d, r * (i % 2 ? 0.92 : 1)] as Lobe;
  });
}

/** A broadleaf crown about as big as the old one (radius ~0.5, centred on 0). */
function broadleaf(soft: boolean) {
  return clump([[0, -0.02, 0, 0.33], ...ring(5, 0.22, -0.06, 0.24, 0.3), ...ring(3, 0.12, 0.17, 0.22, 1.1)], soft);
}
/** A taller, narrower crown (poplar / young tree), same bounding size. */
function tallCrown(soft: boolean) {
  return clump([[0, -0.12, 0, 0.27], [0.05, 0.12, -0.03, 0.24], [-0.06, 0.3, 0.04, 0.18], ...ring(4, 0.15, -0.18, 0.18, 0.7), ...ring(3, 0.12, 0.08, 0.17, 0.2)], soft);
}
/** A small bush: a few low lobes. */
function bushShape(soft: boolean) {
  return clump([[0, 0, 0, 0.32], ...ring(4, 0.24, -0.08, 0.24, 0.5)], soft, 0.2);
}

/** A conifer: four stacked tiers, narrower going up, with uneven drooping rims (height 1, centred on 0 like a cone). */
function fir(): THREE.BufferGeometry {
  const tiers = [
    [0.5, -0.5, 0.42],
    [0.4, -0.27, 0.38],
    [0.3, -0.04, 0.34],
    [0.19, 0.18, 0.32],
  ];
  const parts = tiers.map(([r, y0, h], t) => {
    const g = new THREE.ConeGeometry(r, h, 9, 1, false);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < 0) {
        // Rim: sag a little between "branches" and vary the reach.
        const a = Math.atan2(pos.getZ(i), pos.getX(i));
        const k = 1 + 0.12 * Math.sin(a * 9 + t * 1.7);
        pos.setXYZ(i, pos.getX(i) * k, y - 0.03 * (1 - Math.cos(a * 9 + t)), pos.getZ(i) * k);
      }
    }
    g.translate(0, y0 + h / 2, 0);
    g.deleteAttribute("uv");
    g.computeVertexNormals();
    return g;
  });
  return mergeGeometries(parts)!;
}

/** A grass tuft: a few thin blades leaning out (height 1, base at -0.5 like the old cone). */
function grass(): THREE.BufferGeometry {
  const blades = Array.from({ length: 5 }, (_, i) => {
    const g = new THREE.ConeGeometry(0.16, 1, 3, 1, true);
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const lean = i === 0 ? 0 : 0.32;
    g.translate(0, 0.5, 0);
    g.scale(1, 0.75 + 0.3 * hash(i, 1, 2), 1);
    g.rotateX(lean);
    g.rotateY(a);
    g.translate(Math.cos(a) * 0.12, -0.5, Math.sin(a) * 0.12);
    g.deleteAttribute("uv");
    return g;
  });
  const g = mergeGeometries(blades)!;
  g.computeVertexNormals();
  return g;
}

const OLD_CROWN = new THREE.IcosahedronGeometry(0.5, 0);
const OLD_PINE = new THREE.ConeGeometry(0.5, 1, 7);

export const LEAF_CROWN = FOLIAGE_ON ? broadleaf(FOLIAGE_SOFT) : OLD_CROWN;
export const LEAF_TALL = FOLIAGE_ON ? tallCrown(FOLIAGE_SOFT) : OLD_CROWN;
export const LEAF_BUSH = FOLIAGE_ON ? bushShape(FOLIAGE_SOFT) : OLD_CROWN;
export const FIR = FOLIAGE_ON ? fir() : OLD_PINE;
export const TRUNK = new THREE.CylinderGeometry(FOLIAGE_ON ? 0.32 : 0.5, 0.5, 1, 6);
export const GRASS = FOLIAGE_ON ? grass() : new THREE.ConeGeometry(0.5, 1, 4);

/** Natural leaf greens (deep summer to fresh spring) and conifer greens. */
export const LEAF_GREENS = ["#4a7a2c", "#5a8a33", "#3d6b29", "#6b9140", "#557a2a", "#78983c", "#466f35"];
export const FIR_GREENS = ["#2f5a34", "#36633a", "#294d32", "#3b5f2e"];
export const BIRCH_GREEN = "#8bab47";
export const BARK = "#5b4330";
export const BIRCH_BARK = "#e7e2d6";

/** The natural green to use for a tree: the old bright crown colors are mapped onto the natural set, varied by `seed`. */
export function leafGreen(crown: string | undefined, seed: number): string {
  if (!FOLIAGE_ON) return crown ?? "#22c55e";
  if (crown === "#a3e635" || crown === "#86efac") return BIRCH_GREEN;
  return LEAF_GREENS[Math.floor(hash(seed, 3, 7) * LEAF_GREENS.length)];
}
export function firGreen(seed: number): string {
  return FOLIAGE_ON ? FIR_GREENS[Math.floor(hash(seed, 5, 1) * FIR_GREENS.length)] : "#166534";
}
/** A stable number from a position (trees have no id of their own). */
export function seedOf(x: number, y: number, z: number, s = 1) {
  return Math.floor(hash(x * 13.1, y * 7.7 + s, z * 5.3) * 1e6);
}

/** A low-poly stand-in with the same outline as `g`, smoothly lit: a ball for leafy crowns, a cone for conifers. */
function simpleShape(g: THREE.BufferGeometry, cone: boolean): THREE.BufferGeometry {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const s = b.getSize(new THREE.Vector3());
  const c = b.getCenter(new THREE.Vector3());
  let out: THREE.BufferGeometry = cone ? new THREE.ConeGeometry(0.5, 1, 7, 1, true) : new THREE.IcosahedronGeometry(0.5, 0);
  out.deleteAttribute("uv");
  out.deleteAttribute("normal");
  out = mergeVertices(out);
  out.scale(s.x, s.y, s.z);
  out.translate(c.x, c.y, c.z);
  out.computeVertexNormals();
  return out;
}

/** Simpler shapes drawn instead of the full ones far from the camera (lod.ts). */
export const FAR_SHAPE = new Map<THREE.BufferGeometry, THREE.BufferGeometry>(
  FOLIAGE_ON
    ? [
        [LEAF_CROWN, simpleShape(LEAF_CROWN, false)],
        [LEAF_TALL, simpleShape(LEAF_TALL, false)],
        [LEAF_BUSH, simpleShape(LEAF_BUSH, false)],
        [FIR, simpleShape(FIR, true)],
      ]
    : [],
);
