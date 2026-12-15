import { describe, expect, it } from "vitest";
import { isIconName } from "./task-icons";
import { STARTER_TASKS } from "./tutorial";

describe("starter tasks", () => {
  it("have unique keys, valid icons and life areas", () => {
    expect(new Set(STARTER_TASKS.map((t) => t.key)).size).toBe(STARTER_TASKS.length);
    for (const t of STARTER_TASKS) {
      expect(isIconName(t.icon)).toBe(true);
      expect(["health", "work", "knowledge", "personal"]).toContain(t.area);
      expect(t.title.length).toBeLessThanOrEqual(120);
    }
  });
});
