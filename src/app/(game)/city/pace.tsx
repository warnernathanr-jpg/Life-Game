"use client";

// When the 3D city draws. Everything that moves by itself (cars, water, clouds, rides) asks for its next frame through
// useAmbient() instead of invalidate():
// - Not while the map can't be seen or the page is being scrolled: nothing is drawn then at all.
// - On phones and tablets at the idle rate (30 a second, see lib/pace.ts) rather than the screen's full rate, which
//   halves the work. While a finger moves the map everything runs at the full rate.
// PaceWatch lowers the resolution when the phone can't keep up and raises it again later.
import { advance, useFrame, useThree, type RootState } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { PaceKeeper, type FrameKind } from "@/lib/pace";
import { liveGfxHigh, subscribeGfx } from "@/lib/graphics";

/** Phones and tablets (touch is the main pointer). */
export const isCoarse = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

const motion = { on: true };
export const isMoving = () => motion.on;

const pace = {
  /** Milliseconds between idle frames; 0 = every screen refresh (computers). */
  interval: 0,
  /** Full rate for now, while Auto measures the phone's speed (SpeedCheck in graphics.tsx). */
  full: false,
  last: -Infinity,
  kind: null as FrameKind | null,
  /** When a finger last moved the map. */
  draggedAt: -Infinity,
  scale: 1,
};

export function setFullRate(on: boolean) {
  pace.full = on;
}

/** A finger just moved the map: everything runs at the full rate until shortly after it stops. */
export function markDrag() {
  pace.draggedAt = performance.now();
}
const DRAG_TAIL = 250;
const dragging = () => performance.now() - pace.draggedAt < DRAG_TAIL;

let waiting: (() => RootState) | null = null;
let timer = 0;

/** requestAnimationFrame runs every screen refresh; a frame is due a little early, as drawing starts late in a refresh. */
const SLACK = 6;

function tick(now: number) {
  timer = 0;
  const get = waiting;
  if (!get || !motion.on) {
    waiting = null;
    return;
  }
  if (now - pace.last < pace.interval - SLACK) {
    timer = requestAnimationFrame(tick);
    return;
  }
  waiting = null;
  const state = get();
  // Skip when a frame is on its way anyway (its parts ask again then), or the map is gone.
  if (!state.internal.active || state.internal.frames > 0) return;
  pace.kind = "idle";
  advance(now, true, state); // draws right now: invalidate() would wait one more refresh
}

/** Asks for the next frame of something that moves by itself. */
export function useAmbient(): () => void {
  const get = useThree((s) => s.get);
  return useCallback(() => {
    if (!motion.on) return; // MotionGate draws again when the map is back
    if (!pace.interval || pace.full || dragging()) return get().invalidate();
    waiting = get;
    timer ||= requestAnimationFrame(tick);
  }, [get]);
}

/** Stops the city's own motion while the map is off screen, covered, in the background, or the page is scrolling. */
export function MotionGate({ covered }: { covered: boolean }) {
  const { gl, invalidate } = useThree();
  const state = useRef({ visible: true, scrolling: false, covered });
  const update = useCallback(() => {
    const s = state.current;
    const was = motion.on;
    motion.on = s.visible && !s.scrolling && !s.covered && document.visibilityState === "visible";
    if (motion.on && !was) invalidate();
  }, [invalidate]);
  useLayoutEffect(() => {
    state.current.covered = covered;
    update();
  }, [covered, update]);
  useLayoutEffect(() => {
    const s = state.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(([e]) => {
      s.visible = e.isIntersecting;
      update();
    });
    io.observe(gl.domElement);
    const onScroll = () => {
      s.scrolling = true;
      update();
      clearTimeout(timer);
      timer = setTimeout(() => {
        s.scrolling = false;
        update();
      }, 250);
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true }); // capture: also scrolling inside the app frame
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      clearTimeout(timer);
      s.scrolling = false;
      window.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("visibilitychange", update);
      motion.on = true;
    };
  }, [gl, update]);
  return null;
}

// Resolution. It's handed to <Canvas dpr> as well as set directly: the canvas puts its own dpr back on every render.
function phoneDpr() {
  const most = Math.min(Math.max(1, window.devicePixelRatio), liveGfxHigh() ? 1.5 : 1);
  return Math.max(0.8, most * pace.scale);
}

/** The pixel ratio to draw at: up to 2 on computers; on phones up to 1.5, or 1 on Standard, less when it struggles. */
export function useCityDpr(coarse: boolean): number | [number, number] {
  const high = useSyncExternalStore(subscribeGfx, liveGfxHigh, () => true);
  void high; // phoneDpr() reads it; subscribing redraws the canvas at the new ratio
  return coarse ? phoneDpr() : [1, 2];
}

/** Phones and tablets: sets the idle rate and steps quality down or up with how well the phone keeps up. */
export function PaceWatch({ adapt, onOut }: { adapt: boolean; onOut: () => void }) {
  const get = useThree((s) => s.get);
  const keeper = useRef<PaceKeeper | null>(null);
  useEffect(() => {
    const k = (keeper.current = new PaceKeeper());
    pace.interval = 1000 / k.now.idleFps;
    pace.scale = 1;
    get().setDpr(phoneDpr());
    return () => {
      keeper.current = null;
      pace.interval = 0;
      pace.scale = 1;
    };
  }, [get]);
  useFrame(() => {
    const now = performance.now();
    const kind: FrameKind | null = dragging() ? "drag" : pace.kind;
    pace.last = now;
    pace.kind = null;
    const k = keeper.current;
    if (!k || !adapt || pace.full) return;
    const change = k.frame(now, kind);
    if (!change) return;
    if (change === "out") return onOut();
    pace.interval = 1000 / k.now.idleFps;
    pace.scale = k.now.scale;
    get().setDpr(phoneDpr()); // before this frame is drawn, so nothing flashes
  }, -1);
  return null;
}
