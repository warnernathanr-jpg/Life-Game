// What the iPhone home screen widgets show, worked out from widget_state(). Sent by /api/widget and decoded by
// mobile/ios/App/Widgets/WidgetStore.swift: keep the two in step, and only add fields (old app versions stay around).
import type { MyTaskRow, WidgetStateRow } from "@/lib/database.types";
import { REWARDS } from "@/lib/game";
import { isIconName } from "@/lib/task-icons";
import { TIMES_OF_DAY, todoToday } from "@/lib/tasks";

export type WidgetTask = { id: string; title: string; icon: string; coins: number; slot: string | null; slotLabel: string | null };
export type WidgetView = {
  today: string;
  /** Still to do today, in the app's order (the first few: a widget has room for 3). */
  tasks: WidgetTask[];
  done: number;
  total: number;
  coinsToday: number;
  balance: number;
  focusMinutes: number;
  cityName: string | null;
  population: number;
};

const AREA_ICONS: Record<string, string> = { health: "heart-pulse", work: "briefcase", knowledge: "book-open", personal: "user-round" };
const MAX_TASKS = 6;

function widgetTask(t: MyTaskRow): WidgetTask {
  // A task with times of day is checked off one time at a time: offer the next one.
  const slot = TIMES_OF_DAY.find((x) => t.times_of_day?.includes(x.id) && !(t.slots_done ?? []).includes(x.id));
  return {
    id: t.id,
    title: t.title,
    icon: isIconName(t.icon) ? t.icon : (AREA_ICONS[t.area] ?? "circle-check"),
    coins: REWARDS[t.difficulty],
    slot: slot?.id ?? null,
    slotLabel: slot?.label ?? null,
  };
}

export function widgetView(s: WidgetStateRow): WidgetView {
  const todo = todoToday(s.tasks, s.today);
  const left = new Set(todo.map((t) => t.id));
  const done = s.tasks.filter((t) => t.done_today && !left.has(t.id)).length;
  return {
    today: s.today,
    tasks: todo.slice(0, MAX_TASKS).map(widgetTask),
    done,
    total: done + todo.length,
    coinsToday: Number(s.coins_today),
    balance: Number(s.balance),
    focusMinutes: Number(s.focus_minutes),
    cityName: s.city_name,
    population: Number(s.population),
  };
}
