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
import type { Sun } from "./day-night";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GFX_MIN_FPS, gfxHigh, gfxSetting, rememberSlowDevice } from "@/lib/graphics";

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
  for (let i = 0; i < 70; i++) {
    const x = r() * n, y = r() * n, rad = 20 + r() * 50;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    const v = r() < 0.5 ? "0,0,0" : "255,255,200";
    grad.addColorStop(0, `rgba(${v},0.07)`);
    grad.addColorStop(1, `rgba(${v},0)`);
    // Drawn at every wrap offset so the pattern tiles without seams.
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      g.save();
      g.translate(dx, dy);
      g.fillStyle = grad;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      g.restore();
    }
  }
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
      <TiltShift2 blur={0.12} taper={0.6} />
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
  const s = useRef({ t0: 0, frames: 0, last: 0, done: false, start: 0 });
  useFrame(() => {
    const st = s.current;
    if (st.done) return;
    const now = performance.now();
    // Only count runs of back-to-back frames (the city renders on demand, so a long gap means nothing changed).
    if (now - st.last > 1000) st.start = now;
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

/** Draws the buildings under the group named "buildings" as instanced meshes; rebuilt whenever `version` changes. */
function Batcher({ version }: { version: unknown }) {
  const { scene, invalidate } = useThree();
  const built = useRef<{ group: THREE.Group; hidden: THREE.Mesh[] } | null>(null);
  useEffect(() => {
    const root = scene.getObjectByName("buildings");
    if (!root) return;
    root.updateMatrixWorld(true);
    const { parts, hidden } = collect(root);
    const group = new THREE.Group();
    group.name = "buildings-batched";
    for (const p of parts.values()) {
      const mesh = new THREE.InstancedMesh(p.geo, p.mat, p.mats.length);
      p.mats.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = p.cast;
      mesh.receiveShadow = true;
      mesh.raycast = () => {}; // taps go to the hidden originals
      group.add(mesh);
    }
    for (const m of hidden) {
      m.visible = false;
      m.userData.batched = true;
    }
    const old = built.current;
    scene.add(group);
    if (old) {
      scene.remove(old.group);
      for (const c of old.group.children) (c as THREE.InstancedMesh).dispose();
    }
    built.current = { group, hidden };
    invalidate();
  }, [scene, invalidate, version]);
  useEffect(
    () => () => {
      const b = built.current;
      if (!b) return;
      scene.remove(b.group);
      for (const c of b.group.children) (c as THREE.InstancedMesh).dispose();
      for (const m of b.hidden) m.visible = true;
      built.current = null;
    },
    [scene],
  );
  return null;
}

export function CityGraphics({ size, version, sun }: { size: number; version: unknown; sun: Sun }) {
  const [high, setHigh] = useState(false);
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHigh(gfxHigh());
    setAuto(gfxSetting() === "auto");
  }, []);
  return (
    <>
      <Atmosphere size={size} post={high} sun={sun} />
      <Batcher version={version} />
      {high && <Post night={sun.night} />}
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
