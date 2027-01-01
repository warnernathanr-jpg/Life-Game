import { describe, expect, it } from "vitest";
import { dailyBonus, reminderMessage, reportAlertMessage } from "./reminders";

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

describe("report alert text", () => {
  it("counts reports and never names anyone", () => {
    expect(reportAlertMessage("new", 1, 1)).toEqual({ title: "New player report", body: "Tap to review." });
    expect(reportAlertMessage("new", 1, 3).body).toBe("3 reports are open. Tap to review.");
    expect(reportAlertMessage("new", 2, 2).title).toBe("2 new player reports");
    expect(reportAlertMessage("reminder", 1, 1).body).toContain("A report has been waiting 12 hours");
    expect(reportAlertMessage("reminder", 2, 5).body).toContain("2 reports have");
  });
});
