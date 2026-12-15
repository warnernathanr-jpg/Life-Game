// Graphics quality for the 3D city, remembered on this device.
//   auto      – full polish (ambient occlusion, gentle bloom, miniature focus, soft grade) unless this device is too slow
//               for it, which the city finds out by itself the first time it animates (then it remembers "standard")
//   high      – always full polish
//   standard  – lighting, shadows and sky only (no post-processing): for older phones
export type GfxSetting = "auto" | "high" | "standard";

const KEY = "lifecity.gfx";
const AUTO_KEY = "lifecity.gfx.auto"; // what auto settled on for this device: "standard" after a slow test

function read(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

export function gfxSetting(): GfxSetting {
  const v = read(KEY);
  return v === "high" || v === "standard" ? v : "auto";
}

export function setGfxSetting(v: GfxSetting) {
  try {
    localStorage.setItem(KEY, v);
    if (v === "auto") localStorage.removeItem(AUTO_KEY); // a fresh speed test next time
  } catch {}
}

/** Whether to draw the post-processing effects now. */
export function gfxHigh(): boolean {
  const s = gfxSetting();
  if (s !== "auto") return s === "high";
  return read(AUTO_KEY) !== "standard";
}

/** Called by the city when auto mode finds the device too slow for the effects. */
export function rememberSlowDevice() {
  try {
    localStorage.setItem(AUTO_KEY, "standard");
  } catch {}
}

/** Frames per second below which auto mode turns the effects off. */
export const GFX_MIN_FPS = 40;

// What the city is drawing right now (true = full polish), for parts outside CityGraphics that have a lighter
// standard version (e.g. the trees on the hills). Set by CityGraphics once it has read the setting.
let liveHigh = true;
const listeners = new Set<() => void>();
export function setLiveGfxHigh(v: boolean) {
  if (v === liveHigh) return;
  liveHigh = v;
  for (const l of listeners) l();
}
export function subscribeGfx(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function liveGfxHigh() {
  return liveHigh;
}
