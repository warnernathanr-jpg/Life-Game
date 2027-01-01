import { describe, expect, it } from "vitest";
import { isNativeUserAgent } from "./native-ua";
import { planReminders } from "./native-reminders";

const days = (now: Date, list: Date[]) =>
  list.map((d) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000));

describe("iPhone reminders", () => {
  const morning = new Date(2027, 0, 30, 8, 15);
  it("starts today when nothing is done and the hour is still ahead", () => {
    const plan = planReminders(morning, 18, false);
    expect(days(morning, plan)).toEqual([0, 1, 2, 9, 16, 23, 30, 37]);
    expect(plan.every((d) => d.getHours() === 18 && d.getMinutes() === 0)).toBe(true);
  });
  it("skips today once a task is checked off, or when the hour has passed", () => {
    expect(days(morning, planReminders(morning, 18, true))[0]).toBe(1);
    const evening = new Date(2027, 0, 30, 18, 0);
    expect(days(evening, planReminders(evening, 18, false))[0]).toBe(1);
  });
  it("only the app's own user agent counts as the app", () => {
    expect(isNativeUserAgent("Mozilla/5.0 (iPhone) AppleWebKit/605 LifeCityApp/1.0")).toBe(true);
    expect(isNativeUserAgent("Mozilla/5.0 (iPhone) AppleWebKit/605 Safari/604")).toBe(false);
    expect(isNativeUserAgent(null)).toBe(false);
  });
});
