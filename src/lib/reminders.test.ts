import { describe, expect, it } from "vitest";
import { dailyBonus, reminderMessage } from "./reminders";

describe("daily bonus", () => {
  it("grows 5 a day played from 10 and stops at 30", () => {
    expect([0, 1, 2, 3, 4, 5, 40].map(dailyBonus)).toEqual([10, 15, 20, 25, 30, 30, 30]);
  });
});

describe("reminder text", () => {
  it("uses the city name only when given, and the bonus", () => {
    expect(reminderMessage(20, "Maple Bay", 0.5).body).toBe("Maple Bay could use a new building. One task today earns +20 bonus coins.");
    expect(reminderMessage(20, null, 0.5).body).toContain("Your city could use");
    expect(reminderMessage(15, null, 0).body).toBe("Your city is waiting. Check off one task today for +15 bonus coins.");
    expect(reminderMessage(15, null, 0.999).body).toContain("+15 daily bonus");
    expect(reminderMessage(15, null, 0).title).toBe("LifeCity");
  });
});
