/**
 * Slot rules of the new reservation (chapter 05, Shared conventions, Slot rules; backend E4-1,
 * E4-2, E4-6). Jest runs in America/New_York: every instant below is computed for Europe/Rome.
 */
import {
  areaFixture,
  areaShift,
  counterAreaFixture,
  fixedShift,
  midnightShift,
  outdoorAreaFixture,
  rollingShift,
} from "@/test/setupHandlers";
import type { Area, Shift } from "@/test/setupHandlers";

import { slotsForDay, todayInZone } from "./slots";

const ROME = "Europe/Rome";
const FRIDAY = "2026-12-11";
const NOW_LONG_BEFORE = new Date("2026-12-01T10:00:00Z");
const aperitivo: Area = {
  ...areaFixture,
  id: "aaaaaaaa-0000-4000-8000-0000000000a1",
  name: "Aperitivo",
};
const areas: Area[] = [aperitivo, outdoorAreaFixture, counterAreaFixture];

function slots(
  shifts: Shift[],
  date: string,
  extra: { areaKind?: Area["kind"] | null; now?: Date; timeZone?: string } = {},
) {
  return slotsForDay({
    shifts,
    date,
    timeZone: extra.timeZone ?? ROME,
    areas,
    areaKind: extra.areaKind ?? null,
    now: extra.now ?? NOW_LONG_BEFORE,
  });
}

const times = (list: { time: string }[]) => list.map((s) => s.time);
const instants = (list: { startAt: string }[]) =>
  list.map((s) => new Date(s.startAt).toISOString());

describe("slotsForDay: ROLLING and FIXED", () => {
  it("ROLLING 19:00-21:30 every 30 min gives 6 slots, the last seating included", () => {
    const result = slots([rollingShift()], FRIDAY);
    expect(times(result)).toEqual(["19:00", "19:30", "20:00", "20:30", "21:00", "21:30"]);
    expect(result[0]).toMatchObject({ shiftName: "Cena" });
  });

  it("each slot carries the id and the name of its shift", () => {
    const shift = rollingShift({ name: "Pranzo" });
    for (const slot of slots([shift], FRIDAY)) {
      expect(slot.shiftId).toBe(shift.id);
      expect(slot.shiftName).toBe("Pranzo");
    }
  });

  it("gives nothing on another weekday", () => {
    expect(slots([rollingShift()], "2026-12-12")).toEqual([]);
    expect(slots([rollingShift()], "2026-12-10")).toEqual([]);
  });

  it("gives nothing for an inactive shift", () => {
    expect(slots([rollingShift({ active: false })], FRIDAY)).toEqual([]);
  });

  it("a ROLLING shift with no slotInterval gives its start only", () => {
    expect(times(slots([rollingShift({ slotInterval: null })], FRIDAY))).toEqual(["19:00"]);
  });

  it("FIXED gives exactly the seatings", () => {
    const result = slots([fixedShift()], FRIDAY);
    expect(times(result)).toEqual(["19:00", "21:15"]);
    expect(instants(result)).toEqual(["2026-12-11T18:00:00.000Z", "2026-12-11T20:15:00.000Z"]);
  });

  it("gives nothing without shifts", () => {
    expect(slots([], FRIDAY)).toEqual([]);
  });
});

describe("slotsForDay: shift crossing midnight", () => {
  it("00:00-01:00 slots start on the next calendar day but belong to the Friday service date", () => {
    const result = slots([midnightShift()], FRIDAY);
    expect(times(result)).toEqual(["22:00", "22:30", "23:00", "23:30", "00:00", "00:30", "01:00"]);
    const local = (t: string) => result.find((s) => s.time === t)?.startAt ?? "";
    expect(local("23:30")).toMatch(/^2026-12-11T23:30:00(\.000)?\+01:00$/);
    expect(local("00:00")).toMatch(/^2026-12-12T00:00:00(\.000)?\+01:00$/);
    expect(local("01:00")).toMatch(/^2026-12-12T01:00:00(\.000)?\+01:00$/);
    expect(instants(result)).toEqual([
      "2026-12-11T21:00:00.000Z",
      "2026-12-11T21:30:00.000Z",
      "2026-12-11T22:00:00.000Z",
      "2026-12-11T22:30:00.000Z",
      "2026-12-11T23:00:00.000Z",
      "2026-12-11T23:30:00.000Z",
      "2026-12-12T00:00:00.000Z",
    ]);
  });

  it("the Saturday service date does not offer the after-midnight slots of Friday's shift", () => {
    expect(slots([midnightShift()], "2026-12-12")).toEqual([]);
  });
});

describe("slotsForDay: Europe/Rome daylight saving", () => {
  const dinner = (dayOfWeek: number) => [rollingShift({ dayOfWeek })];

  it("19:00 on 2027-03-28 (CEST, after the change) is 17:00Z; on 2027-03-27 (CET) 18:00Z", () => {
    expect(instants(slots(dinner(7), "2027-03-28")).slice(0, 1)).toEqual([
      "2027-03-28T17:00:00.000Z",
    ]);
    expect(instants(slots(dinner(6), "2027-03-27")).slice(0, 1)).toEqual([
      "2027-03-27T18:00:00.000Z",
    ]);
  });

  it("19:00 on 2026-10-25 (CET, after the change) is 18:00Z; on 2026-10-24 (CEST) 17:00Z", () => {
    expect(instants(slots(dinner(7), "2026-10-25")).slice(0, 1)).toEqual([
      "2026-10-25T18:00:00.000Z",
    ]);
    expect(instants(slots(dinner(6), "2026-10-24")).slice(0, 1)).toEqual([
      "2026-10-24T17:00:00.000Z",
    ]);
  });

  it("the offset is in the startAt string, so it follows the day", () => {
    expect(slots(dinner(7), "2027-03-28")[0].startAt).toMatch(/\+02:00$/);
    expect(slots(dinner(6), "2027-03-27")[0].startAt).toMatch(/\+01:00$/);
  });

  it("a midnight-crossing shift on the night of the March change gives the right instants", () => {
    // Saturday 2027-03-27 22:00 -> 04:00 every 3 h: the clocks jump at 02:00 on Sunday.
    const night = [midnightShift({ dayOfWeek: 6, lastSeating: "04:00", slotInterval: 180 })];
    const result = slots(night, "2027-03-27");
    expect(times(result)).toEqual(["22:00", "01:00", "04:00"]);
    expect(instants(result)).toEqual([
      "2027-03-27T21:00:00.000Z",
      "2027-03-28T00:00:00.000Z",
      "2027-03-28T02:00:00.000Z",
    ]);
  });

  it("a midnight-crossing shift on the night of the October change gives the right instants", () => {
    // Saturday 2026-10-24 22:00 -> 04:00 every 3 h: the clocks go back at 03:00 on Sunday.
    const night = [midnightShift({ dayOfWeek: 6, lastSeating: "04:00", slotInterval: 180 })];
    const result = slots(night, "2026-10-24");
    expect(times(result)).toEqual(["22:00", "01:00", "04:00"]);
    expect(instants(result)).toEqual([
      "2026-10-24T20:00:00.000Z",
      "2026-10-24T23:00:00.000Z",
      "2026-10-25T03:00:00.000Z",
    ]);
  });

  it("a ROLLING slot in the spring-forward gap moves to the next valid wall time", () => {
    // Sunday 2027-03-28: at 02:00 the clocks jump to 03:00, so 02:30 does not exist.
    const gap = [rollingShift({ dayOfWeek: 7, start: "02:30", lastSeating: "02:30" })];
    const result = slots(gap, "2027-03-28");
    expect(times(result)).toEqual(["03:30"]);
    expect(result[0].startAt).toMatch(/^2027-03-28T03:30:00(\.000)?\+02:00$/);
    expect(instants(result)).toEqual(["2027-03-28T01:30:00.000Z"]);
  });

  it("a gap slot merges with a real 03:30 slot into one slot", () => {
    const shifts = [
      rollingShift({ dayOfWeek: 7, start: "02:30", lastSeating: "02:30" }),
      rollingShift({ dayOfWeek: 7, name: "Notte", start: "03:30", lastSeating: "03:30" }),
    ];
    const result = slots(shifts, "2027-03-28");
    expect(times(result)).toEqual(["03:30"]);
    expect(result).toHaveLength(1);
  });

  it("uses the restaurant zone, not the device one: same shift, another zone, another instant", () => {
    const shift = [rollingShift({ slotInterval: null })];
    expect(instants(slots(shift, FRIDAY, { timeZone: ROME }))).toEqual([
      "2026-12-11T18:00:00.000Z",
    ]);
    expect(instants(slots(shift, FRIDAY, { timeZone: "America/Los_Angeles" }))).toEqual([
      "2026-12-12T03:00:00.000Z",
    ]);
    expect(instants(slots(shift, FRIDAY, { timeZone: "UTC" }))).toEqual([
      "2026-12-11T19:00:00.000Z",
    ]);
  });
});

describe("slotsForDay: area filter", () => {
  const limited = [areaShift(aperitivo.id)];

  it("a shift limited to an INDOOR area is offered with kind INDOOR and with no kind", () => {
    expect(slots(limited, FRIDAY, { areaKind: "INDOOR" })).toHaveLength(6);
    expect(slots(limited, FRIDAY, { areaKind: null })).toHaveLength(6);
  });

  it("is not offered with kind OUTDOOR or COUNTER", () => {
    expect(slots(limited, FRIDAY, { areaKind: "OUTDOOR" })).toEqual([]);
    expect(slots(limited, FRIDAY, { areaKind: "COUNTER" })).toEqual([]);
  });

  it("a shift with no area is offered with every kind", () => {
    for (const areaKind of ["INDOOR", "OUTDOOR", "COUNTER", null] as const) {
      expect(slots([rollingShift()], FRIDAY, { areaKind })).toHaveLength(6);
    }
  });

  it("a shift whose area is not among the given areas is not offered with a kind, but is with none", () => {
    const unknown = [areaShift("bbbbbbbb-0000-4000-8000-0000000000ff")];
    for (const areaKind of ["INDOOR", "OUTDOOR", "COUNTER"] as const) {
      expect(slots(unknown, FRIDAY, { areaKind })).toEqual([]);
    }
    expect(slots(unknown, FRIDAY, { areaKind: null })).toHaveLength(6);
  });

  it("an area-limited shift next to an all-areas one: only the all-areas slots for another kind", () => {
    const both = [
      areaShift(aperitivo.id, { start: "22:00", lastSeating: "22:30" }),
      rollingShift(),
    ];
    expect(times(slots(both, FRIDAY, { areaKind: "OUTDOOR" }))).toEqual([
      "19:00",
      "19:30",
      "20:00",
      "20:30",
      "21:00",
      "21:30",
    ]);
    expect(times(slots(both, FRIDAY, { areaKind: "INDOOR" }))).toHaveLength(8);
  });
});

describe("slotsForDay: duplicates and order", () => {
  it("two shifts giving the same instant give one slot", () => {
    const result = slots([rollingShift(), rollingShift({ name: "Cena bis" })], FRIDAY);
    expect(times(result)).toEqual(["19:00", "19:30", "20:00", "20:30", "21:00", "21:30"]);
  });

  it("sorts by startAt whatever the order of the shifts", () => {
    const late = rollingShift({ name: "Tardi", start: "21:00", lastSeating: "22:00" });
    const result = slots([late, rollingShift()], FRIDAY);
    expect(times(result)).toEqual(["19:00", "19:30", "20:00", "20:30", "21:00", "21:30", "22:00"]);
    const sorted = [...instants(result)].sort();
    expect(instants(result)).toEqual(sorted);
  });
});

describe("slotsForDay: today", () => {
  // 2026-12-11 20:10 in Rome is 19:10Z (14:10 in New York).
  const now = new Date("2026-12-11T19:10:00Z");

  it("does not return the slots before now (restaurant time)", () => {
    expect(times(slots([rollingShift()], FRIDAY, { now }))).toEqual(["20:30", "21:00", "21:30"]);
  });

  it("returns every slot of another day", () => {
    expect(slots([rollingShift()], "2026-12-18", { now })).toHaveLength(6);
  });

  it("after the last slot of the day nothing is left", () => {
    const late = new Date("2026-12-11T21:00:00Z");
    expect(slots([rollingShift()], FRIDAY, { now: late })).toEqual([]);
  });
});

describe("todayInZone", () => {
  it("is the restaurant-local date, not the UTC or device one", () => {
    const now = new Date("2026-12-11T23:30:00Z");
    expect(todayInZone(ROME, now)).toBe("2026-12-12");
    expect(todayInZone("UTC", now)).toBe("2026-12-11");
    expect(todayInZone("America/New_York", now)).toBe("2026-12-11");
  });

  it("follows the zone on the other side of midnight too", () => {
    const now = new Date("2026-12-12T03:30:00Z");
    expect(todayInZone("America/Los_Angeles", now)).toBe("2026-12-11");
    expect(todayInZone(ROME, now)).toBe("2026-12-12");
  });

  it("is YYYY-MM-DD with zero padding", () => {
    expect(todayInZone(ROME, new Date("2027-03-05T12:00:00Z"))).toBe("2027-03-05");
  });
});
