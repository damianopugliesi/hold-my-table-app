/**
 * Task 05b-02 AC 7: `noSlotReason` (docs/tasks/05b-fixes-02-why-not-bookable.md). Returns
 * "noShifts" | "allPast" | "areaNotServed" | null (null when `slotsForDay` is not empty).
 * Shift rules: backend E4-1, E4-2. Jest runs in America/New_York: instants are for Europe/Rome.
 */
import {
  areaFixture,
  areaShift,
  counterAreaFixture,
  midnightShift,
  outdoorAreaFixture,
  rollingShift,
} from "@/test/setupHandlers";
import type { Area, Shift } from "@/test/setupHandlers";

import { noSlotReason, slotsForDay } from "./slots";

const ROME = "Europe/Rome";
const FRIDAY = "2026-12-11";
const SATURDAY = "2026-12-12";
const LONG_BEFORE = new Date("2026-12-01T10:00:00Z");
const areas: Area[] = [areaFixture, outdoorAreaFixture, counterAreaFixture];

function reason(
  shifts: Shift[],
  date: string,
  extra: { areaKind?: Area["kind"] | null; now?: Date } = {},
) {
  return noSlotReason({
    shifts,
    date,
    timeZone: ROME,
    areas,
    areaKind: extra.areaKind ?? null,
    now: extra.now ?? LONG_BEFORE,
  });
}

describe("noSlotReason", () => {
  it("is null when the day has slots", () => {
    expect(reason([rollingShift()], FRIDAY)).toBeNull();
  });

  it("noShifts: no shift on that weekday", () => {
    expect(reason([rollingShift()], SATURDAY)).toBe("noShifts");
    expect(reason([], FRIDAY)).toBe("noShifts");
  });

  it("noShifts: only inactive shifts on that weekday", () => {
    expect(reason([rollingShift({ active: false })], FRIDAY)).toBe("noShifts");
  });

  it("noShifts wins over the area: other weekdays only, an area chosen", () => {
    expect(reason([rollingShift()], SATURDAY, { areaKind: "OUTDOOR" })).toBe("noShifts");
  });

  it("areaNotServed: shifts of the day exist but none for the chosen kind", () => {
    const shifts = [areaShift(areaFixture.id)];
    expect(reason(shifts, FRIDAY, { areaKind: "OUTDOOR" })).toBe("areaNotServed");
    expect(reason(shifts, FRIDAY, { areaKind: "INDOOR" })).toBeNull();
    expect(reason(shifts, FRIDAY, { areaKind: null })).toBeNull();
  });

  it("an area-limited shift of another weekday does not make it areaNotServed", () => {
    expect(reason([areaShift(areaFixture.id)], SATURDAY, { areaKind: "OUTDOOR" })).toBe("noShifts");
  });

  it("allPast: today, every slot before now", () => {
    const now = new Date("2026-12-11T21:00:00Z"); // 22:00 in Rome, last seating 21:30
    expect(reason([rollingShift()], FRIDAY, { now })).toBe("allPast");
  });

  it("is null today while a slot is still ahead, and for a future date after the last slot", () => {
    const evening = new Date("2026-12-11T19:10:00Z"); // 20:10 in Rome
    expect(reason([rollingShift()], FRIDAY, { now: evening })).toBeNull();
    const late = new Date("2026-12-11T21:00:00Z");
    expect(reason([rollingShift()], "2026-12-18", { now: late })).toBeNull();
  });

  it("allPast counts only the shifts of the chosen kind", () => {
    const shifts = [
      areaShift(areaFixture.id, { start: "18:00", lastSeating: "18:30" }),
      areaShift(outdoorAreaFixture.id, { start: "22:00", lastSeating: "22:30" }),
    ];
    const now = new Date("2026-12-11T19:00:00Z"); // 20:00 in Rome
    expect(reason(shifts, FRIDAY, { areaKind: "INDOOR", now })).toBe("allPast");
    expect(reason(shifts, FRIDAY, { areaKind: "OUTDOOR", now })).toBeNull();
  });

  it("an after-midnight shift still offers its slots late in the evening of its day", () => {
    const now = new Date("2026-12-11T22:10:00Z"); // 23:10 in Rome, slots to 01:00 are ahead
    expect(reason([midnightShift()], FRIDAY, { now })).toBeNull();
  });

  it("an after-midnight shift of Friday gives noShifts on Saturday's service date", () => {
    expect(reason([midnightShift()], SATURDAY)).toBe("noShifts");
  });

  it("is null exactly when slotsForDay is not empty", () => {
    const cases: [Shift[], string, Area["kind"] | null, Date][] = [
      [[rollingShift()], FRIDAY, null, LONG_BEFORE],
      [[rollingShift()], SATURDAY, null, LONG_BEFORE],
      [[areaShift(areaFixture.id)], FRIDAY, "OUTDOOR", LONG_BEFORE],
      [[rollingShift()], FRIDAY, null, new Date("2026-12-11T21:00:00Z")],
    ];
    for (const [shifts, date, areaKind, now] of cases) {
      const input = { shifts, date, timeZone: ROME, areas, areaKind, now };
      expect(noSlotReason(input) === null).toBe(slotsForDay(input).length > 0);
    }
  });
});
