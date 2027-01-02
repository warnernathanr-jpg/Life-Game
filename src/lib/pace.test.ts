import { describe, expect, it } from "vitest";
import { PACE_STEPS, PaceKeeper, type FrameKind } from "./pace";

/** Feeds `ms` worth of evenly spaced frames and returns the changes that came out. */
function run(k: PaceKeeper, clock: { t: number }, kind: FrameKind | null, gap: number, ms: number) {
  const out: string[] = [];
  for (const end = clock.t + ms; clock.t < end; ) {
    clock.t += gap;
    const r = k.frame(clock.t, kind);
    if (r) out.push(r);
  }
  return out;
}

describe("PaceKeeper", () => {
  it("stays at full quality while the phone keeps up", () => {
    const k = new PaceKeeper();
    const c = { t: 0 };
    expect(run(k, c, "drag", 16.7, 10_000)).toEqual([]);
    expect(run(k, c, "idle", 33.3, 60_000)).toEqual([]);
    expect(k.step).toBe(0);
  });

  it("steps down when dragging is slow, and says so when the last step isn't enough", () => {
    const k = new PaceKeeper();
    const out = run(k, { t: 0 }, "drag", 50, 8_000);
    expect(out.slice(0, 3)).toEqual(["down", "down", "out"]);
    expect(k.now).toEqual(PACE_STEPS[2]);
  });

  it("steps down when it can't hold the idle rate", () => {
    expect(run(new PaceKeeper(), { t: 0 }, "idle", 55, 3_000)).toEqual(["down"]);
  });

  it("ignores pauses, one-off hitches and frames drawn for other reasons", () => {
    const k = new PaceKeeper();
    const c = { t: 0 };
    expect(run(k, c, "drag", 1_000, 60_000)).toEqual([]);
    expect(run(k, c, null, 100, 20_000)).toEqual([]);
    for (let i = 0; i < 20; i++) {
      run(k, c, "drag", 16.7, 400);
      c.t += 200;
    }
    expect(k.step).toBe(0);
  });

  it("goes back up after keeping up, and waits twice as long if that was too early", () => {
    const k = new PaceKeeper();
    const c = { t: 0 };
    run(k, c, "drag", 50, 2_100);
    expect(k.step).toBe(1);
    expect(run(k, c, "idle", 33.3, 28_000)).toEqual([]);
    expect(run(k, c, "idle", 33.3, 5_000)).toEqual(["up"]);
    expect(run(k, c, "drag", 50, 2_200)).toEqual(["down"]);
    expect(run(k, c, "idle", 33.3, 50_000)).toEqual([]);
    expect(run(k, c, "idle", 33.3, 15_000)).toEqual(["up"]);
  });
});
