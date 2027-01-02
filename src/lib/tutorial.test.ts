import { describe, expect, it } from "vitest";
import { isIconName } from "./task-icons";
import { DEFAULT_CITY_NAME, STARTER_TASKS, currentStep, tutorialState } from "./tutorial";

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

describe("naming the city", () => {
  const row = { has_task: true, has_checkoff: true, has_road: false, has_home: false, has_resident: false, has_color: false, has_shop: false, hidden: false, claimed: false };
  const stepFor = (name: string, over = {}) => currentStep(tutorialState({ ...row, ...over }, name)!)?.id;

  it("comes after the first check-off and before building", () => {
    expect(stepFor(DEFAULT_CITY_NAME, { has_checkoff: false })).toBe("check");
    expect(stepFor(DEFAULT_CITY_NAME)).toBe("name");
    expect(stepFor("My City")).toBe("name");
    expect(stepFor("Maple Bay")).toBe("road");
  });
});
