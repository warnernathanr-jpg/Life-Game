// How hard the 3D city works on phones and tablets, so they stay cool and smooth (used by city/pace.tsx; no three.js here).
//   - While nothing but the city itself moves (cars, water, clouds) it draws at a lower rate than while a finger moves the map.
//   - If the phone can't keep up, it goes down a step: a little less resolution, then also a lower idle rate. Once it has kept
//     up for a while it goes back up a step, waiting longer each time that turns out to be too early.

export type PaceStep = {
  /** Frames per second while only the city itself moves. */
  idleFps: number;
  /** Share of the usual resolution. */
  scale: number;
};

/** Whole fractions of 60 Hz (30, 20), so the motion stays even. */
export const PACE_STEPS: PaceStep[] = [
  { idleFps: 30, scale: 1 },
  { idleFps: 30, scale: 0.8 },
  { idleFps: 20, scale: 0.67 },
];

/** Frames further apart than this (ms) say nothing about speed: the finger rested, or the app was in the background. */
const MAX_GAP = 400;
/** A verdict needs this many frames (or, on a very slow phone, this many ms of them). */
const WINDOW = 40;
const WINDOW_MS = 2500;
/** While dragging, a typical frame slower than this (ms, about 36 fps) is struggling. */
const DRAG_SLOW = 28;
/** While idle, a typical frame this much later than asked for is struggling. */
const IDLE_LATE = 1.35;
/** Keeping up for this long (ms) earns a step back up; doubled, up to the maximum, each time that was too early. */
const RECOVER_MS = 30_000;
const RECOVER_MAX_MS = 480_000;

export type FrameKind = "drag" | "idle";

/** Watches how evenly frames arrive and decides the step. Pure bookkeeping: times come in from outside. */
export class PaceKeeper {
  step = 0;
  private gaps: Record<FrameKind, number[]> = { drag: [], idle: [] };
  private last: { at: number; kind: FrameKind | null } = { at: -Infinity, kind: null };
  private goodFor = 0;
  private recoverMs = RECOVER_MS;
  private steppedUp = false;

  get now(): PaceStep {
    return PACE_STEPS[this.step];
  }

  /**
   * A frame was drawn at `at` (ms): because a finger moved the map ("drag"), at the idle rate ("idle"), or for some other
   * reason (null, not counted). Returns what to change, if anything; "out" means it still struggles on the last step.
   */
  frame(at: number, kind: FrameKind | null): "down" | "up" | "out" | null {
    const gap = at - this.last.at;
    const same = kind !== null && this.last.kind === kind;
    this.last = { at, kind };
    if (!same || gap <= 0 || gap > MAX_GAP) return null;
    const list = this.gaps[kind];
    list.push(gap);
    const total = list.reduce((s, g) => s + g, 0);
    if (list.length < WINDOW && total < WINDOW_MS) return null;
    const typical = [...list].sort((a, b) => a - b)[list.length >> 1];
    list.length = 0;
    const slow = kind === "drag" ? typical > DRAG_SLOW : typical > (1000 / this.now.idleFps) * IDLE_LATE;
    if (slow) {
      this.goodFor = 0;
      if (this.steppedUp) this.recoverMs = Math.min(RECOVER_MAX_MS, this.recoverMs * 2);
      this.steppedUp = false;
      if (this.step === PACE_STEPS.length - 1) return "out";
      this.change(1);
      return "down";
    }
    if (this.step === 0) return null;
    this.goodFor += total;
    if (this.goodFor < this.recoverMs) return null;
    this.goodFor = 0;
    this.steppedUp = true;
    this.change(-1);
    return "up";
  }

  private change(by: 1 | -1) {
    this.step += by;
    this.gaps = { drag: [], idle: [] };
    this.last = { at: -Infinity, kind: null };
  }
}
