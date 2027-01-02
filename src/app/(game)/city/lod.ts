// Level of detail for the big instanced meshes (the batched buildings and the forest).
//
// Every instance is filed under an 8x8-tile area of the map and a size class (tiny, small, the rest). Each frame the
// areas are checked against the camera:
// - Areas well off screen are not drawn at all (an area stays in while its shadow could still fall into view).
// - Far from the camera, tiny parts (window frames, sills, signs, grass tufts) and then small parts (bushes, lamps,
//   awnings) are left out once they would be only a couple of pixels big; big parts stay.
// - Far away, tree crowns are drawn as simple low-poly shapes instead of their full leafy clumps.
// Close up nothing changes. The work only happens when an area changes state, not every frame: each mesh's instances are
// sorted by area and size class, so filling a mesh is a few block copies.
import * as THREE from "three";
import { isCoarse } from "./pace";

/** /dev-render?lod=off draws everything, for before/after comparisons. */
const LOD_OFF =
  typeof window !== "undefined" && window.location.pathname.startsWith("/dev-render") && new URLSearchParams(window.location.search).get("lod") === "off";

/** Width of one area, in tiles. */
const AREA = 8;
/** Parts smaller than these (in world units, their longest side) are "tiny" and "small". */
const TINY = 0.12;
const SMALL = 0.25;
/** A part is left out once it would be drawn smaller than this many pixels across. */
const DROP_PX = 2.5;
/** Trees switch to the simple shape below this many pixels across. */
const SIMPLE_TREE_PX = 14;
/** The same on phones and tablets: their pixels are smaller, so the change shows later. */
const SIMPLE_TREE_PX_TOUCH = 20;
/** Typical tree crown width, for the switch distance. */
const CROWN = 0.6;
/** Areas keep more detail until they are this much further than the switch distance (no flicker at the edge). */
const HYSTERESIS = 1.12;

export type LodPart = {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  /** World matrices, one per instance. */
  mats: THREE.Matrix4[];
  colors?: THREE.Color[];
  cast?: boolean;
  receive?: boolean;
  /** A simpler shape for far away (tree crowns). */
  far?: THREE.BufferGeometry | null;
};

type Entry = {
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh | null;
  src: Float32Array;
  colors: Float32Array | null;
  /** Areas this part has instances in, and for each: [start of tiny, start of small, start of big, end] (instances). */
  areas: Int32Array;
  offs: Int32Array;
};

type Area = { box: THREE.Box3; reach: THREE.Box3; state: number };

const frustum = new THREE.Frustum();
const projView = new THREE.Matrix4();
const camPos = new THREE.Vector3();
const lightDir = new THREE.Vector3();
const tmpBox = new THREE.Box3();
const size = new THREE.Vector3();

export class LodInstances {
  readonly group = new THREE.Group();
  private entries: Entry[] = [];
  private areas: Area[] = [];
  private shadowDir = new THREE.Vector2();

  constructor(parts: Iterable<LodPart>, private opts: { name?: string; raycast?: boolean } = {}) {
    if (opts.name) this.group.name = opts.name;
    const areaIndex = new Map<string, number>();
    const areaOf = (x: number, z: number, top: number) => {
      const ax = Math.floor(x / AREA);
      const az = Math.floor(z / AREA);
      const k = `${ax},${az}`;
      let i = areaIndex.get(k);
      if (i === undefined) {
        i = this.areas.length;
        areaIndex.set(k, i);
        const box = new THREE.Box3(new THREE.Vector3(ax * AREA, 0, az * AREA), new THREE.Vector3((ax + 1) * AREA, 0.5, (az + 1) * AREA));
        this.areas.push({ box, reach: box.clone(), state: -2 });
      }
      const a = this.areas[i].box;
      a.max.y = Math.max(a.max.y, top);
      return i;
    };
    for (const p of parts) {
      const n = p.mats.length;
      if (!n) continue;
      if (!p.geo.boundingBox) p.geo.computeBoundingBox();
      const gb = p.geo.boundingBox!;
      gb.getSize(size);
      // Every instance: its area, its size class and how high it reaches (for the area's box).
      const bucket = new Int32Array(n); // area * 3 + size class
      for (let i = 0; i < n; i++) {
        const e = p.mats[i].elements;
        const sy = Math.hypot(e[4], e[5], e[6]);
        const s = Math.max(Math.hypot(e[0], e[1], e[2]) * size.x, sy * size.y, Math.hypot(e[8], e[9], e[10]) * size.z);
        const cls = s < TINY ? 0 : s < SMALL ? 1 : 2;
        bucket[i] = areaOf(e[12], e[14], e[13] + Math.max(gb.max.y, 0) * sy) * 3 + cls;
      }
      // Counting sort by area, then size class.
      const start = new Int32Array(this.areas.length * 3 + 1);
      for (let i = 0; i < n; i++) start[bucket[i] + 1]++;
      for (let b = 0; b < this.areas.length * 3; b++) start[b + 1] += start[b];
      const at = start.slice();
      const src = new Float32Array(n * 16);
      const colors = p.colors ? new Float32Array(n * 3) : null;
      for (let i = 0; i < n; i++) {
        const j = at[bucket[i]]++;
        p.mats[i].toArray(src, j * 16);
        if (colors) p.colors![i].toArray(colors, j * 3);
      }
      const areaList: number[] = [];
      const offs: number[] = [];
      for (let a = 0; a < this.areas.length; a++) {
        if (start[a * 3 + 3] === start[a * 3]) continue;
        areaList.push(a);
        offs.push(start[a * 3], start[a * 3 + 1], start[a * 3 + 2], start[a * 3 + 3]);
      }
      const make = (geo: THREE.BufferGeometry) => {
        const m = new THREE.InstancedMesh(geo, p.mat, n);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (colors) {
          m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
          m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        }
        m.count = 0;
        m.visible = false;
        m.frustumCulled = false; // whole areas are culled here instead
        m.castShadow = !!p.cast;
        m.receiveShadow = p.receive ?? true;
        if (!opts.raycast) m.raycast = () => {};
        this.group.add(m);
        return m;
      };
      this.entries.push({ near: make(p.geo), far: p.far ? make(p.far) : null, src, colors, areas: Int32Array.from(areaList), offs: Int32Array.from(offs) });
    }
  }

  /**
   * Checks the areas against the camera and refills the meshes if any area changed. Returns true when something
   * changed (kept shadows then need redrawing).
   */
  update(camera: THREE.Camera, heightPx: number, light?: THREE.DirectionalLight | null): boolean {
    if (LOD_OFF) {
      if (this.areas[0]?.state === 0) return false;
      this.showAll();
      return true;
    }
    const persp = camera as THREE.PerspectiveCamera;
    camera.updateMatrixWorld();
    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projView);
    camPos.setFromMatrixPosition(camera.matrixWorld);
    // How many pixels one world unit covers at distance 1.
    const k = persp.isPerspectiveCamera ? heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2))) : Infinity;
    const dTiny = (TINY * k) / DROP_PX;
    const dSmall = (SMALL * k) / DROP_PX;
    const dTree = (CROWN * k) / (isCoarse() ? SIMPLE_TREE_PX_TOUCH : SIMPLE_TREE_PX);
    // Shadows: an area just off screen can still throw a shadow into view, so its reach is stretched away from the sun.
    let sx = 0;
    let sz = 0;
    let slope = 0;
    if (light) {
      lightDir.subVectors(light.position, light.target.position);
      const flat = Math.hypot(lightDir.x, lightDir.z);
      if (lightDir.y > 0.05 && flat > 1e-6) {
        sx = -lightDir.x / flat;
        sz = -lightDir.z / flat;
        slope = flat / lightDir.y; // ground length of the shadow per unit of height
      }
    }
    if (this.shadowDir.x !== sx * slope || this.shadowDir.y !== sz * slope) {
      this.shadowDir.set(sx * slope, sz * slope);
      for (const a of this.areas) {
        const len = Math.min(a.box.max.y * slope, 30);
        a.reach.copy(a.box).expandByPoint(tmpBox.min.set(a.box.min.x + sx * len, 0, a.box.min.z + sz * len)).expandByPoint(tmpBox.max.set(a.box.max.x + sx * len, 0, a.box.max.z + sz * len));
        a.reach.expandByScalar(0.5);
      }
    }
    let changed = false;
    for (const a of this.areas) {
      let state = -1; // off screen
      if (frustum.intersectsBox(a.reach)) {
        const d = a.box.distanceToPoint(camPos);
        const was = a.state;
        // state: lowest size class drawn (0-2) + 3 if trees are simple
        const minCls = d < dTiny * (was >= 0 && was % 3 === 0 ? HYSTERESIS : 1) ? 0 : d < dSmall * (was >= 0 && was % 3 <= 1 ? HYSTERESIS : 1) ? 1 : 2;
        const simple = d > dTree * (was >= 3 ? 1 : HYSTERESIS);
        state = minCls + (simple ? 3 : 0);
      }
      if (state !== a.state) {
        a.state = state;
        changed = true;
      }
    }
    if (changed) this.fill();
    return changed;
  }

  /** Draw everything (for views that aren't checked, e.g. before the first update). */
  showAll() {
    for (const a of this.areas) a.state = 0;
    this.fill();
  }

  private fill() {
    for (const e of this.entries) {
      let nNear = 0;
      let nFar = 0;
      const near = e.near.instanceMatrix.array as Float32Array;
      const far = e.far ? (e.far.instanceMatrix.array as Float32Array) : null;
      const nearC = e.near.instanceColor ? (e.near.instanceColor.array as Float32Array) : null;
      const farC = e.far?.instanceColor ? (e.far.instanceColor.array as Float32Array) : null;
      for (let i = 0; i < e.areas.length; i++) {
        const state = this.areas[e.areas[i]].state;
        if (state < 0) continue;
        const from = e.offs[i * 4 + (state % 3)];
        const to = e.offs[i * 4 + 3];
        if (to <= from) continue;
        const toFar = far && state >= 3;
        const dst = toFar ? far : near;
        const at = toFar ? nFar : nNear;
        dst.set(e.src.subarray(from * 16, to * 16), at * 16);
        if (e.colors) (toFar ? farC : nearC)?.set(e.colors.subarray(from * 3, to * 3), at * 3);
        if (toFar) nFar += to - from;
        else nNear += to - from;
      }
      this.commit(e.near, nNear);
      if (e.far) this.commit(e.far, nFar);
    }
  }

  private commit(m: THREE.InstancedMesh, n: number) {
    m.count = n;
    m.visible = n > 0;
    if (!n) return;
    m.instanceMatrix.clearUpdateRanges();
    m.instanceMatrix.addUpdateRange(0, n * 16);
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) {
      m.instanceColor.clearUpdateRanges();
      m.instanceColor.addUpdateRange(0, n * 3);
      m.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    for (const e of this.entries) {
      e.near.dispose();
      e.far?.dispose();
    }
    this.group.clear();
  }
}

/** The scene's shadow-casting sun, if any. */
export function findSun(scene: THREE.Scene): THREE.DirectionalLight | null {
  let sun: THREE.DirectionalLight | null = null;
  scene.traverse((o) => {
    const l = o as THREE.DirectionalLight;
    if (!sun && l.isDirectionalLight && l.castShadow) sun = l;
  });
  return sun;
}
