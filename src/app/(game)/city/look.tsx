"use client";

// Graphics prototypes (dev harness only for now): pick a look with ?look= on /dev-render.
//   classic  – today's rendering
//   light    – lighting & atmosphere: soft sun shadows fitted to the city, sky gradient, image-based light, haze, textured grass
//   post     – light + post-processing: ambient occlusion, gentle bloom, tilt-shift "miniature" focus, vignette
//   fast     – classic look, but static buildings merged into a few big meshes (draw calls for big cities on phones)
import { useThree } from "@react-three/fiber";
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, TiltShift2, ToneMapping, Vignette, SMAA } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useLayoutEffect } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Look = "classic" | "light" | "post" | "fast" | "all";
export const LOOK: Look = (() => {
  if (typeof window === "undefined" || !location.pathname.startsWith("/dev-render")) return "classic";
  return (new URLSearchParams(location.search).get("look") as Look) || "classic";
})();
export const NEW_LIGHT = LOOK === "light" || LOOK === "post" || LOOK === "all";
export const MERGE = LOOK === "fast" || LOOK === "all";

/** Grass with soft light/dark patches and fine speckle, tiled across the land. */
export function grassTexture(): THREE.Texture | null {
  if (!NEW_LIGHT || typeof document === "undefined") return null;
  const n = 256;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, n, n);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = r() * n, y = r() * n, rad = 20 + r() * 50;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    const v = r() < 0.5 ? "0,0,0" : "255,255,200";
    grad.addColorStop(0, `rgba(${v},0.07)`);
    grad.addColorStop(1, `rgba(${v},0)`);
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      g.save(); g.translate(dx, dy); g.fillStyle = grad; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); g.restore();
    }
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(0,40,0,0.10)" : "rgba(255,255,220,0.08)";
    g.fillRect(r() * n, r() * n, 1, 1 + r() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function skyTexture() {
  const c = document.createElement("canvas");
  c.width = 2;
  c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#5aa2e6");
  grad.addColorStop(0.55, "#a9d4f5");
  grad.addColorStop(1, "#e8f3fb");
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sky gradient, image-based light for soft fill and glass reflections, and distance haze. */
function Atmosphere({ size }: { size: number }) {
  const { gl, scene, invalidate } = useThree();
  useLayoutEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.95;
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.12;
    const sky = skyTexture();
    scene.background = sky;
    scene.fog = new THREE.Fog("#cfe6f7", size * 1.6 + 25, size * 3.6 + 60);
    invalidate();
    return () => {
      scene.environment = null;
      scene.background = null;
      scene.fog = null;
      env.dispose();
      sky.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, size, invalidate]);
  return null;
}

/** Ambient occlusion in the corners and under eaves, a little bloom on bright glass, miniature focus, vignette. */
function Post() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={1.6} distanceFalloff={0.8} intensity={4} quality="medium" halfRes />
      <Bloom intensity={0.25} luminanceThreshold={0.92} luminanceSmoothing={0.2} mipmapBlur />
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
 * Merges every static building part (plain meshes under the building groups) into one mesh per material.
 * The originals stay in the scene, invisible, so taps still hit them.
 */
function Merge({ deps }: { deps: unknown }) {
  const { scene, invalidate } = useThree();
  useEffect(() => {
    const t = setTimeout(() => {
      const root = scene.getObjectByName("buildings");
      if (!root) return;
      root.updateMatrixWorld(true);
      const byMat = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean }>();
      const hidden: THREE.Mesh[] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || !m.visible) return;
        if (Array.isArray(m.material)) return;
        const mat = m.material as THREE.Material;
        if (mat.transparent) return;
        const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(k)) geo.deleteAttribute(k);
        if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        geo.applyMatrix4(m.matrixWorld);
        const e = byMat.get(mat) ?? { geos: [], cast: false };
        e.geos.push(geo);
        e.cast ||= m.castShadow;
        byMat.set(mat, e);
        hidden.push(m);
      });
      const group = new THREE.Group();
      group.name = "merged";
      for (const [mat, { geos, cast }] of byMat) {
        const merged = mergeGeometries(geos, false);
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, mat);
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
        mesh.raycast = () => null;
        group.add(mesh);
        geos.forEach((g) => g.dispose());
      }
      for (const m of hidden) m.visible = false;
      scene.add(group);
      invalidate();
      cleanup = () => {
        scene.remove(group);
        group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        for (const m of hidden) m.visible = true;
      };
    }, 500);
    let cleanup = () => {};
    return () => {
      clearTimeout(t);
      cleanup();
    };
  }, [scene, invalidate, deps]);
  return null;
}

/** Dev hook: window.__cam([px,py,pz],[tx,ty,tz]) moves the camera for repeatable comparison shots. */
function DevCam() {
  const { camera, controls, invalidate } = useThree();
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__cam = (p: number[], t: number[]) => {
      camera.position.set(p[0], p[1], p[2]);
      const c = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
      c?.target.set(t[0], t[1], t[2]);
      c?.update();
      invalidate();
    };
  }, [camera, controls, invalidate]);
  return null;
}

export function LookLayer({ size, lots }: { size: number; lots: unknown }) {
  const dev = typeof window !== "undefined" && location.pathname.startsWith("/dev-render");
  return (
    <>
      {dev && <DevCam />}
      {NEW_LIGHT && <Atmosphere size={size} />}
      {MERGE && <Merge deps={lots} />}
      {(LOOK === "post" || LOOK === "all") && <Post />}
    </>
  );
}
