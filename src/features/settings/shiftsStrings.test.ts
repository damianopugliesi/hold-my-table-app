/**
 * Task 03-07: the `settings` strings of the weekly shifts screen exist in Italian and English with
 * the same keys (docs/tasks/03-setup-07-weekly-shifts.md, i18n). Parameters in the comments.
 */
import { i18n } from "@/i18n";

const KEYS = [
  "hours.title",
  "hours.add",
  "hours.closed",
  "hours.empty.title",
  "hours.saved",
  "hours.deleted",
  "hours.shift.edit",
  "hours.shift.every", // {{minutes}}
  "hours.shift.afterMidnight",
  "hours.shift.inactive",
  "hours.mode.ROLLING",
  "hours.mode.FIXED",
  "hours.form.createTitle",
  "hours.form.editTitle",
  "hours.form.name",
  "hours.form.days",
  "hours.form.start",
  "hours.form.lastSeating",
  "hours.form.mode",
  "hours.form.interval",
  "hours.form.intervalOption", // {{minutes}}
  "hours.form.seatings",
  "hours.form.seatingInput",
  "hours.form.addSeating",
  "hours.form.removeSeating", // {{time}}
  "hours.form.duration",
  "hours.form.maxCovers",
  "hours.form.area",
  "hours.form.allAreas",
  "hours.form.active",
  "hours.form.save",
  "hours.form.cancel",
  "hours.form.delete",
  "hours.form.partialFailure", // {{created}} {{failed}}
  "hours.delete.title",
  "hours.delete.confirm",
  "hours.errors.SHIFT_OVERLAP",
  "hours.errors.SEATINGS_OVERLAP",
];

describe.each(["it", "en"])("settings hours strings (%s)", (lng) => {
  it.each(KEYS)("has %s", (key) => {
    expect(i18n.exists(key, { lng, ns: "settings" })).toBe(true);
    expect(
      String(
        i18n.t(
          `settings:${key}` as never,
          { lng, minutes: 1, time: "x", created: "a", failed: "b" } as never,
        ),
      ).length,
    ).toBeGreaterThan(0);
  });

  it("interpolates the parameters", () => {
    const t = (key: string, options: Record<string, unknown>) =>
      String(i18n.t(`settings:${key}` as never, { lng, ...options } as never));
    expect(t("hours.shift.every", { minutes: 15 })).toContain("15");
    expect(t("hours.form.intervalOption", { minutes: 45 })).toContain("45");
    expect(t("hours.form.removeSeating", { time: "21:15" })).toContain("21:15");
    const partial = t("hours.form.partialFailure", { created: "AAA", failed: "BBB" });
    expect(partial).toContain("AAA");
    expect(partial).toContain("BBB");
  });
});
