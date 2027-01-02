import { describe, expect, it } from "vitest";
import type { MyTaskRow } from "./database.types";
import { widgetView } from "./widget";

const task = (o: Partial<MyTaskRow>): MyTaskRow =>
  ({ id: "t", title: "Walk", area: "health", difficulty: "easy", repeat: "daily", icon: null, archived_at: null, due_date: null, done: false,
    done_today: false, scheduled_today: true, times_of_day: null, slots_done: [], ...o }) as MyTaskRow;
const view = (tasks: MyTaskRow[]) =>
  widgetView({ today: "2027-01-02", tasks, balance: 120, coins_today: 20, focus_minutes: 0, city_name: null, population: 4 });

describe("widgetView", () => {
  it("lists what's left today and counts what's done", () => {
    const v = view([
      task({ id: "a", done: true, done_today: true }),
      task({ id: "b", icon: "footprints" }),
      task({ id: "c", scheduled_today: false }),
      task({ id: "d", repeat: "once", due_date: "2027-01-09" }),
      task({ id: "e", repeat: "times_per_week", done_today: true }),
      task({ id: "f", repeat: "once", done: true }),
    ]);
    expect(v.tasks.map((t) => t.id)).toEqual(["b"]);
    expect([v.done, v.total]).toEqual([2, 3]);
    expect(v.tasks[0]).toMatchObject({ icon: "footprints", coins: 10, slot: null });
  });
  it("offers the next time of day, and keeps the task until every time is done", () => {
    const v = view([task({ times_of_day: ["morning", "night"], slots_done: ["morning"], done_today: true })]);
    expect(v.tasks[0]).toMatchObject({ slot: "night", slotLabel: "Night", icon: "heart-pulse" });
    expect([v.done, v.total]).toEqual([0, 1]);
  });
  it("sends at most 6 tasks but counts them all", () => {
    const v = view(Array.from({ length: 9 }, (_, i) => task({ id: String(i) })));
    expect([v.tasks.length, v.total]).toEqual([6, 9]);
  });
});
