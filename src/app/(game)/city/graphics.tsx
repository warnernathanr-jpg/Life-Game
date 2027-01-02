"use client";

// How the city is lit and finished:
// - Atmosphere: a sky gradient, distance haze and a soft image-based fill light (also gives glass a little reflection).
// - Batching: every static building part is drawn as one instanced mesh per (shape, material) instead of one draw call
//   per box, so a full 50x50 city goes from ~30,000 draw calls a frame to a few hundred. The original meshes stay in the
//   scene, invisible, so taps still find the building under the finger.
// - Post-processing (when the quality setting allows it): ambient occlusion in corners and under eaves, a little bloom,
//   a miniature tilt-shift focus, a slightly softer grade and a vignette. In auto mode a slow device turns it off.
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, SMAA, TiltShift2, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { setSkyReflection } from "./building-looks";
import { FAR_SHAPE } from "./foliage";
import { findSun, LodInstances } from "./lod";
import { isCoarse, isMoving, PaceWatch, setFullRate } from "./pace";
import type { Sun } from "./day-night";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GFX_MIN_FPS, gfxHigh, gfxSetting, rememberSlowDevice, setLiveGfxHigh } from "@/lib/graphics";

/** Grass with soft light and dark patches and fine speckle; tiles every 4 world units. */
let grass: THREE.CanvasTexture | null = null;
export function grassTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  if (grass) return grass;
  const n = 256;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, n, n);
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // Only fine blade grain here: it repeats every 4 tiles unnoticed. Larger patches come from world-space noise in the
  // ground materials (grass.ts), so they never repeat.
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(0,40,0,0.10)" : "rgba(255,255,220,0.08)";
    g.fillRect(r() * n, r() * n, 1, 1 + r() * 2);
  }
  grass = new THREE.CanvasTexture(c);
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.anisotropy = 4;
  return grass;
}

// Sky colors (top, middle, horizon) by day, at sunrise / sunset and at night; mixed for the time of day.
const SKY: Record<"day" | "gold" | "night", string[]> = {
  day: ["#5aa2e6", "#a9d4f5", "#e8f3fb"],
  gold: ["#6a6fb0", "#ec9a72", "#ffc27a"],
  night: ["#050a1f", "#0c1736", "#1d2b52"],
};
const TMP = [new THREE.Color(), new THREE.Color(), new THREE.Color()];

function skyColors(day: number, gold: number) {
  return [0, 1, 2].map((i) =>
    TMP[i]
      .set(SKY.night[i])
      .lerp(new THREE.Color(SKY.day[i]), day)
      .lerp(new THREE.Color(SKY.gold[i]), gold * (i === 0 ? 0.75 : 0.9))
      .clone(),
  );
}

/** The sky behind the city: a gradient, with a few stars at night. Redrawn when the time of day changes. */
function paintSky(c: HTMLCanvasElement, day: number, gold: number) {
  const g = c.getContext("2d")!;
  const [top, mid, low] = skyColors(day, gold);
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, `#${top.getHexString()}`);
  grad.addColorStop(0.55, `#${mid.getHexString()}`);
  grad.addColorStop(1, `#${low.getHexString()}`);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  const stars = Math.max(0, 1 - day * 3);
  if (stars > 0) {
    let s = 5;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {
      const y = r() * c.height * 0.6;
      g.fillStyle = `rgba(255,255,255,${(0.25 + 0.6 * r()) * stars * (1 - y / (c.height * 0.6))})`;
      g.fillRect(r() * c.width, y, 1, 1);
    }
  }
  return low;
}

function reflectionTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#3d7fd1");
  grad.addColorStop(0.42, "#a7cff2");
  grad.addColorStop(0.5, "#eef6fc");
  grad.addColorStop(0.53, "#8fa07a");
  grad.addColorStop(1, "#4d5a43");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Atmosphere({ size, post, sun }: { size: number; post: boolean; sun: Sun }) {
  const get = useThree((s) => s.get);
  const sky = useRef<{ canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } | null>(null);
  useLayoutEffect(() => {
    const { gl, scene, invalidate } = get(); // read here: the linter won't let hook values be changed
    // With post-processing the tone mapping happens once at the end (ToneMapping effect), never twice.
    gl.toneMapping = post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.95;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    scene.environment = env;
    scene.environmentIntensity = 0.12;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    sky.current = { canvas, tex };
    scene.background = tex;
    // Reflections in building glass: a sky above, a bright horizon and green-grey ground below.
    const refl = reflectionTexture();
    const reflEnv = pmrem.fromEquirectangular(refl).texture;
    refl.dispose();
    setSkyReflection(reflEnv);
    scene.fog = new THREE.Fog("#cfe6f7", size * 1.6 + 25, size * 3.6 + 60);
    invalidate();
    const s = sky.current;
    return () => {
      scene.environment = null;
      scene.background = null;
      scene.fog = null;
      env.dispose();
      s.tex.dispose();
      sky.current = null;
      setSkyReflection(null);
      reflEnv.dispose();
      pmrem.dispose();
    };
  }, [get, size, post]);
  // Sky, haze color, image light and exposure follow the time of day.
  const { day, gold, night } = sun;
  useLayoutEffect(() => {
    const s = sky.current;
    const { gl, scene, invalidate } = get();
    if (!s) return;
    const low = paintSky(s.canvas, day, gold);
    s.tex.needsUpdate = true;
    (scene.fog as THREE.Fog | null)?.color.copy(low);
    scene.environmentIntensity = 0.12 * (1 - 0.6 * night) * (1 - 0.4 * gold);
    gl.toneMappingExposure = 0.95 + 0.15 * night;
    invalidate();
  }, [get, day, gold, night, post, size]);
  // Haze only on the far forest and horizon: it starts just past the city, wherever the camera is.
  useFrame(({ scene, camera }) => {
    const fog = scene.fog as THREE.Fog | null;
    if (!fog) return;
    const d = camera.position.distanceTo(CENTRE.set(size / 2, 0, size / 2));
    fog.near = d + size * 0.6 + 10;
    fog.far = d + size * 2.2 + 60;
  });
  return null;
}
const CENTRE = new THREE.Vector3();

function Post({ night }: { night: number }) {
  // At night lit windows and lamps bloom softly; by day only the brightest highlights do.
  const n = Math.round(night * 10) / 10;
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={1.6} distanceFalloff={0.8} intensity={4} quality="medium" halfRes />
      <Bloom intensity={0.25 + 0.6 * n} luminanceThreshold={0.92 - 0.3 * n} luminanceSmoothing={0.2} mipmapBlur />
      <TiltShift2 blur={0.04} taper={0.6} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <HueSaturation saturation={-0.12} />
      <BrightnessContrast brightness={0.02} contrast={0.08} />
      <Vignette offset={0.3} darkness={0.45} />
      <SMAA />
    </EffectComposer>
  );
}

/**
 * Auto mode: while the city animates (cars, rides), measure the frame rate over a couple of seconds once the scene has
 * settled. Too slow → the effects go off and the device is remembered as "standard".
 */
function SpeedCheck({ onSlow }: { onSlow: () => void }) {
  // Phones normally draw the moving city at a lower rate; measuring needs the full one.
  useEffect(() => {
    setFullRate(true);
    return () => setFullRate(false);
  }, []);
  const s = useRef({ t0: 0, frames: 0, last: 0, done: false, start: 0, first: 0, slow: 0, wasMoving: false });
  useFrame(() => {
    const st = s.current;
    if (st.done) return;
    const now = performance.now();
    st.first ||= now;
    const gap = now - st.last;
    const steady = st.wasMoving && isMoving();
    st.wasMoving = isMoving();
    // Only count runs of back-to-back frames (the city renders on demand, so a long gap means nothing changed)...
    if (gap > 1000) {
      // ...unless the city was animating all along: then the gap was one very slow frame (a struggling phone). Three
      // of those after the first few seconds (shader compiles) are enough.
      if (steady && now - st.first > 4000 && ++st.slow >= 3) {
        st.done = true;
        setFullRate(false);
        onSlow();
        return;
      }
      st.start = now;
    }
    st.last = now;
    if (now - st.start < 1500) {
      // Skip shader compiles and the first moments after a pause.
      st.t0 = now;
      st.frames = 0;
      return;
    }
    st.frames++;
    const elapsed = now - st.t0;
    if (elapsed > 2500) {
      st.done = true;
      setFullRate(false);
      if ((st.frames * 1000) / elapsed < GFX_MIN_FPS) onSlow();
    }
  });
  return null;
}

type Part = { geo: THREE.BufferGeometry; mat: THREE.Material; mats: THREE.Matrix4[]; cast: boolean };

/** Collects the static meshes under `root` (skipping subtrees marked userData.noBatch) grouped by shape and material. */
function collect(root: THREE.Object3D) {
  const parts = new Map<string, Part>();
  const hidden: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    if (o.userData.noBatch) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && (m.visible || m.userData.batched) && !Array.isArray(m.material)) {
      const mat = m.material as THREE.Material;
      if (!mat.transparent) {
        const k = `${m.geometry.uuid}|${mat.uuid}`;
        let p = parts.get(k);
        if (!p) parts.set(k, (p = { geo: m.geometry, mat, mats: [], cast: false }));
        p.mats.push(m.matrixWorld.clone());
        p.cast ||= m.castShadow;
        hidden.push(m);
      }
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return { parts, hidden };
}

function thaw(objects: THREE.Object3D[]) {
  for (const o of objects) {
    o.matrixAutoUpdate = true;
    o.matrixWorldAutoUpdate = true;
    for (const k of ["updateMatrixWorld", "raycast"] as const) if (Object.prototype.hasOwnProperty.call(o, k)) delete (o as Partial<THREE.Object3D>)[k];
  }
}

const skipUpdate = () => {};
const LOT_TOP = 12; // above the tallest model and its markers

/**
 * Freezes every subtree under `o` that holds only batched (hidden) meshes: its matrices stay as they are and the
 * per-frame matrix pass doesn't even walk into it. Subtrees with moving parts (userData.noBatch) are left alone, and
 * so are their ancestors. Returns whether `o` itself is all static; frozen objects are added to `out` for thawing.
 */
function freezeStatic(o: THREE.Object3D, out: THREE.Object3D[]): boolean {
  if (o.userData.noBatch) return false;
  const m = o as THREE.Mesh;
  let all = m.isMesh ? !!m.userData.batched && !m.visible : true;
  const kids: THREE.Object3D[] = [];
  for (const c of o.children) {
    if (freezeStatic(c, out)) kids.push(c);
    else all = false;
  }
  if (all && (m.isMesh || o.children.length > 0)) return true; // the caller freezes the largest static subtree
  freeze(kids, out);
  return false;
}

function freeze(list: THREE.Object3D[], out: THREE.Object3D[]) {
  for (const k of list) {
    k.matrixAutoUpdate = false;
    k.matrixWorldAutoUpdate = false;
    k.updateMatrixWorld = skipUpdate;
    out.push(k);
  }
}

/** Draws the buildings under the group named "buildings" as instanced meshes; rebuilt whenever `version` changes. */
function Batcher({ version }: { version: unknown }) {
  const { scene, invalidate } = useThree();
  const built = useRef<{ group: THREE.Group; lod: LodInstances; hidden: THREE.Mesh[]; frozen: THREE.Object3D[] } | null>(null);
  useEffect(() => {
    const root = scene.getObjectByName("buildings");
    if (!root) return;
    // Thaw what the last build froze, so moved or changed parts get fresh matrices before they're collected again.
    if (built.current) {
      thaw(built.current.hidden);
      thaw(built.current.frozen);
    }
    root.updateMatrixWorld(true);
    const { parts, hidden } = collect(root);
    const lod = new LodInstances(
      [...parts.values()].map((p) => ({ geo: p.geo, mat: p.mat, mats: p.mats, cast: p.cast, far: FAR_SHAPE.get(p.geo) })),
      { name: "buildings-batched" }, // taps go to the hidden originals
    );
    const group = lod.group;
    for (const m of hidden) {
      m.visible = false;
      m.userData.batched = true;
      // The hidden originals only serve taps and never move until the next rebuild: skip their per-frame matrix
      // updates (a 50x50 city has ~75,000 of them, which cost more than the drawing on a phone's CPU).
      m.matrixAutoUpdate = false;
      m.matrixWorldAutoUpdate = false;
    }
    const frozen: THREE.Object3D[] = [];
    if (freezeStatic(root, frozen)) freeze(root.children, frozen); // everything static: freeze each lot
    // Taps and drags raycast every hidden part of every building; let each lot first check the ray against a box
    // around its footprint, so a ray only looks inside the few lots it passes over.
    for (const lot of root.children) {
      const { w, h } = lot.userData as { w?: number; h?: number };
      if (!w || !h) continue;
      const p = lot.position;
      const box = new THREE.Box3(new THREE.Vector3(p.x - w / 2 - 0.3, -0.5, p.z - h / 2 - 0.3), new THREE.Vector3(p.x + w / 2 + 0.3, LOT_TOP, p.z + h / 2 + 0.3));
      lot.raycast = (rc: THREE.Raycaster) => (rc.ray.intersectsBox(box) ? undefined : false) as unknown as void;
      frozen.push(lot);
    }
    const old = built.current;
    scene.add(group);
    if (old) {
      scene.remove(old.group);
      old.lod.dispose();
    }
    built.current = { group, lod, hidden, frozen };
    invalidate();
  }, [scene, invalidate, version]);
  useLodUpdates(() => built.current?.lod);
  useEffect(
    () => () => {
      const b = built.current;
      if (!b) return;
      scene.remove(b.group);
      b.lod.dispose();
      thaw(b.hidden);
      thaw(b.frozen);
      for (const m of b.hidden) m.visible = true;
      built.current = null;
    },
    [scene],
  );
  return null;
}

/**
 * Keeps a LodInstances set matched to the camera: called every frame, it only does work when a part of the map changes
 * how much detail it shows. Kept shadows are redrawn then, since what's drawn changed.
 */
export function useLodUpdates(get: () => LodInstances | null | undefined) {
  const sun = useRef<{ scene: THREE.Scene | null; light: THREE.DirectionalLight | null }>({ scene: null, light: null });
  const px = useRef(new THREE.Vector2());
  useFrame(({ camera, gl, scene }) => {
    const lod = get();
    if (!lod) return;
    if (sun.current.scene !== scene || !sun.current.light?.parent) sun.current = { scene, light: findSun(scene) };
    gl.getDrawingBufferSize(px.current);
    if (lod.update(camera, px.current.y, sun.current.light) && !gl.shadowMap.autoUpdate) gl.shadowMap.needsUpdate = true;
  });
}

/**
 * Standard quality, and every phone: the city's shadows are drawn once and kept until something is built, moved or removed, instead of
 * every frame (on a big city that's about as much work as drawing the city itself). Moving things (cars, buses, rides,
 * markers) don't cast shadows here, so none get frozen on the road.
 */
function StaticShadows({ version }: { version: unknown }) {
  const get = useThree((s) => s.get);
  const refresh = useRef(0);
  useEffect(() => {
    const { gl } = get(); // read here: the linter won't let hook values be changed
    gl.shadowMap.autoUpdate = false;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [get]);
  useEffect(() => {
    // A few frames, so parts that fill their instances in their own effects (trees, rocks, the batch) are all in.
    refresh.current = 3;
    get().invalidate();
  }, [version, get]);
  useFrame(() => {
    if (refresh.current <= 0) return;
    refresh.current--;
    const { gl, scene, invalidate } = get();
    stripMovingShadows(scene, false);
    gl.shadowMap.needsUpdate = true;
    if (refresh.current > 0) invalidate();
  });
  return null;
}

function stripMovingShadows(o: THREE.Object3D, moving: boolean) {
  if (moving) o.castShadow = false;
  const next = moving || !!o.userData.noBatch || !!o.userData.moving;
  for (const c of o.children) stripMovingShadows(c, next);
}

export function CityGraphics({ size, version, sun }: { size: number; version: unknown; sun: Sun }) {
  const [high, setHigh] = useState<boolean | null>(null);
  const [auto, setAuto] = useState(false);
  const [coarse] = useState(isCoarse);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHigh(gfxHigh());
    setAuto(gfxSetting() === "auto");
  }, []);
  useEffect(() => {
    if (high === null) return;
    setLiveGfxHigh(high); // also sets the resolution (useCityDpr)
  }, [high]);
  return (
    <>
      {high !== null && <Atmosphere size={size} post={high} sun={sun} />}
      <Batcher version={version} />
      {(high === false || coarse) && <StaticShadows version={version} />}
      {high && <Post night={sun.night} />}
      {coarse && high !== null && (
        // On its way down the steps the effects are the last thing to go, and only for this visit: a phone that got hot isn't
        // a slow phone.
        <PaceWatch key={String(high)} adapt={auto || !high} onOut={() => high && setHigh(false)} />
      )}
      {high && auto && (
        <SpeedCheck
          onSlow={() => {
            rememberSlowDevice();
            setHigh(false);
          }}
        />
      )}
    </>
  );
}
