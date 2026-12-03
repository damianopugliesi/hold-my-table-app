/**
 * Task 04-02, AC 2 and 3. Pure logic of './dashboard' (chapter 04 Shared conventions).
 *
 * Assumed API (`D` = `DashboardResponse`, `S` = one `D.shifts[]` group, `Area` / `Table` =
 * `AreaResponse` / `TableResponse`):
 *  - `shiftOptions(d: D): { value: string; ... }[]`: one per group in `start` order, the group
 *    with `shiftId = null` last; `value` is the `shiftId`, or `"none"` for that group.
 *  - `defaultShift(d: D, now: Date): S | undefined`: the group whose `start` <= now <=
 *    `lastSeating` (restaurant time zone `d.timezone`), else the next one to start, else the last;
 *    the `shiftId = null` group only when it is the only one. `undefined` for no groups.
 *  - `selectShift(d, param: string | null | undefined, now): S | undefined`: the group named by
 *    `param` (`shiftId` or `"none"`) when it exists, otherwise `defaultShift`.
 *  - `timeline(s: S): ReservationItem[]` by `startAt`, then `guest.fullName`; new array.
 *  - `pendingRequests(s: S): ReservationItem[]`: `PENDING` items by `startAt`; new array.
 *  - `counterOccupancy(s, tables, areas): { areaName; time: string | null; seats; maxSeats }[]`:
 *    `time` is the `startAt` string of the group; ordered by time.
 *  - `tableLabel(item, tables, areas): string`.
 */
import type { components } from "@/api/schema";
import {
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  tableFixture,
} from "@/test/setupHandlers";
import {
  dashboardBody,
  dashboardShift,
  reservationItem,
  type ReservationItem,
} from "@/test/reservationHandlers";

import {
  counterOccupancy,
  defaultShift,
  pendingRequests,
  selectShift,
  shiftOptions,
  tableLabel,
  timeline,
} from "./dashboard";

// The device runs in UTC; the restaurant is in Europe/Rome (AC 3).
process.env.TZ = "UTC";

type Table = components["schemas"]["TableResponse"];

const LUNCH_ID = "cccccccc-0000-4000-8000-0000000000a1";
const DINNER_ID = "cccccccc-0000-4000-8000-0000000000a2";

const lunch = dashboardShift({
  shiftId: LUNCH_ID,
  name: "Pranzo",
  start: "12:00",
  lastSeating: "14:30",
});
const dinner = dashboardShift({
  shiftId: DINNER_ID,
  name: "Cena",
  start: "19:00",
  lastSeating: "21:30",
});
const outside = dashboardShift({ shiftId: null, name: null, start: null, lastSeating: null });

// 2026-12-03, Europe/Rome = UTC+1.
const at = (hhmmRome: string) => {
  const [h, m] = hhmmRome.split(":").map(Number);
  return new Date(Date.UTC(2026, 11, 3, h - 1, m));
};

describe("shiftOptions", () => {
  it("lists the shifts in start order with Fuori turno last, whatever the API order", () => {
    const d = dashboardBody({ shifts: [outside, dinner, lunch] });
    expect(shiftOptions(d).map((o) => o.value)).toEqual([LUNCH_ID, DINNER_ID, "none"]);
  });

  it("has no Fuori turno option when no booking is outside the shifts", () => {
    const d = dashboardBody({ shifts: [dinner, lunch] });
    expect(shiftOptions(d).map((o) => o.value)).toEqual([LUNCH_ID, DINNER_ID]);
  });

  it("is only Fuori turno when it is the only group, and empty without groups", () => {
    expect(shiftOptions(dashboardBody({ shifts: [outside] })).map((o) => o.value)).toEqual([
      "none",
    ]);
    expect(shiftOptions(dashboardBody({ shifts: [] }))).toEqual([]);
  });
});

describe("defaultShift", () => {
  const d = dashboardBody({ shifts: [outside, dinner, lunch] });

  it("before the first shift: the next one to start", () => {
    expect(defaultShift(d, at("10:00"))).toBe(lunch);
  });

  it("during a shift: that shift, start and last seating included", () => {
    expect(defaultShift(d, at("13:00"))).toBe(lunch);
    expect(defaultShift(d, at("12:00"))).toBe(lunch);
    expect(defaultShift(d, at("14:30"))).toBe(lunch);
    expect(defaultShift(d, at("19:00"))).toBe(dinner);
    expect(defaultShift(d, at("21:30"))).toBe(dinner);
  });

  it("between shifts: the next one to start", () => {
    expect(defaultShift(d, at("14:31"))).toBe(dinner);
    expect(defaultShift(d, at("16:00"))).toBe(dinner);
  });

  it("after the last shift: the last one, never Fuori turno", () => {
    expect(defaultShift(d, at("21:31"))).toBe(dinner);
    expect(defaultShift(d, at("23:59"))).toBe(dinner);
  });

  it("Fuori turno only when it is the only group", () => {
    const only = dashboardBody({ shifts: [outside] });
    expect(defaultShift(only, at("13:00"))).toBe(outside);
  });

  it("no groups: nothing", () => {
    expect(defaultShift(dashboardBody({ shifts: [] }), at("13:00")) ?? null).toBeNull();
  });
});

describe("defaultShift and the restaurant time zone", () => {
  it("compares in Europe/Rome whatever the device zone (UTC)", () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(0);
    const d = dashboardBody({ shifts: [lunch, dinner] });
    // 13:30Z = 14:30 in Rome: last seating of lunch.
    expect(defaultShift(d, new Date("2026-12-03T13:30:00Z"))).toBe(lunch);
    // 13:45Z = 14:45 in Rome: lunch is over, the next is dinner (read as UTC it would be lunch).
    expect(defaultShift(d, new Date("2026-12-03T13:45:00Z"))).toBe(dinner);
  });

  it("follows the zone of the dashboard, including summer time (UTC+2)", () => {
    const summer = dashboardBody({ date: "2026-07-15", shifts: [lunch, dinner] });
    // 12:30Z = 14:30 in Rome in July: still lunch.
    expect(defaultShift(summer, new Date("2026-07-15T12:30:00Z"))).toBe(lunch);
    expect(defaultShift(summer, new Date("2026-07-15T12:31:00Z"))).toBe(dinner);
  });

  it("uses another zone when the restaurant is elsewhere", () => {
    const ny = dashboardBody({ timezone: "America/New_York", shifts: [lunch, dinner] });
    // 18:00Z = 13:00 in New York (UTC-5): during lunch.
    expect(defaultShift(ny, new Date("2026-12-03T18:00:00Z"))).toBe(lunch);
  });
});

describe("selectShift", () => {
  const d = dashboardBody({ shifts: [lunch, dinner, outside] });

  it("uses the param when it names a shift", () => {
    expect(selectShift(d, DINNER_ID, at("10:00"))).toBe(dinner);
    expect(selectShift(d, LUNCH_ID, at("20:00"))).toBe(lunch);
  });

  it('"none" selects Fuori turno when it exists', () => {
    expect(selectShift(d, "none", at("10:00"))).toBe(outside);
  });

  it("an unknown param falls back to the default", () => {
    expect(selectShift(d, "cccccccc-0000-4000-8000-00000000ffff", at("20:00"))).toBe(dinner);
    expect(selectShift(d, "garbage", at("10:00"))).toBe(lunch);
  });

  it('"none" without a Fuori turno group falls back to the default', () => {
    const withoutOutside = dashboardBody({ shifts: [lunch, dinner] });
    expect(selectShift(withoutOutside, "none", at("20:00"))).toBe(dinner);
  });

  it("no param falls back to the default", () => {
    expect(selectShift(d, undefined, at("20:00"))).toBe(dinner);
    expect(selectShift(d, null, at("10:00"))).toBe(lunch);
  });
});

const item = (
  id: string,
  startAt: string,
  fullName: string,
  status: ReservationItem["status"] = "CONFIRMED",
) =>
  reservationItem({
    id,
    code: id.toUpperCase().padEnd(6, "2").slice(0, 6),
    startAt,
    status,
    guest: { fullName },
  });

describe("timeline", () => {
  it("orders by start time, then by guest name", () => {
    const shift = dashboardShift({}, [
      item("a3", "2026-12-03T20:30:00Z", "Anna"),
      item("a2", "2026-12-03T19:00:00Z", "Zeno"),
      item("a1", "2026-12-03T19:00:00Z", "Bruno"),
      item("a4", "2026-12-03T19:00:00Z", "Alberto"),
    ]);
    expect(timeline(shift).map((i) => i.id)).toEqual(["a4", "a1", "a2", "a3"]);
  });

  it("keeps every status and does not mutate the shift", () => {
    const items = [
      item("b2", "2026-12-03T20:00:00Z", "Bea", "CANCELLED_BY_GUEST"),
      item("b1", "2026-12-03T19:00:00Z", "Carlo", "PENDING"),
    ];
    const shift = dashboardShift({}, items);
    expect(timeline(shift)).toHaveLength(2);
    expect(shift.items.map((i) => i.id)).toEqual(["b2", "b1"]);
  });

  it("is empty for a shift without items", () => {
    expect(timeline(dashboardShift({}, []))).toEqual([]);
  });
});

describe("pendingRequests", () => {
  it("returns only PENDING items, by start time", () => {
    const shift = dashboardShift({}, [
      item("c1", "2026-12-03T21:00:00Z", "A", "PENDING"),
      item("c2", "2026-12-03T19:00:00Z", "B", "CONFIRMED"),
      item("c3", "2026-12-03T19:30:00Z", "C", "PENDING"),
      item("c4", "2026-12-03T19:15:00Z", "D", "REJECTED"),
    ]);
    expect(pendingRequests(shift).map((i) => i.id)).toEqual(["c3", "c1"]);
  });

  it("is empty when nothing is pending", () => {
    expect(pendingRequests(dashboardShift({}, [item("c5", "2026-12-03T19:00:00Z", "E")]))).toEqual(
      [],
    );
  });
});

describe("counterOccupancy", () => {
  const counter10: Table = { ...counterTableFixture, maxSeats: 10 };
  const areas = [areaFixture, counterAreaFixture];
  const tables = [tableFixture, counter10];
  const SEATING_1 = "2026-12-03T18:00:00Z"; // 19:00 Rome
  const SEATING_2 = "2026-12-03T20:15:00Z"; // 21:15 Rome
  const onCounter = (
    id: string,
    startAt: string,
    partySize: number,
    status: ReservationItem["status"] = "CONFIRMED",
  ) =>
    reservationItem({
      id,
      startAt,
      partySize,
      status,
      tables: [{ id: counter10.id, label: counter10.label }],
    });
  const omakase = (items: ReservationItem[]) =>
    dashboardShift({ shiftId: DINNER_ID, name: "Omakase", areaId: counterAreaFixture.id }, items);

  it("groups the seats by seating of an area-scoped omakase shift with two seatings", () => {
    const shift = omakase([
      onCounter("d3", SEATING_2, 6, "PENDING"),
      onCounter("d1", SEATING_1, 4, "CONFIRMED"),
      onCounter("d2", SEATING_1, 3, "SEATED"),
    ]);
    expect(counterOccupancy(shift, tables, areas)).toEqual([
      { areaName: counterAreaFixture.name, time: SEATING_1, seats: 7, maxSeats: 10 },
      { areaName: counterAreaFixture.name, time: SEATING_2, seats: 6, maxSeats: 10 },
    ]);
  });

  it("does not count items that do not occupy seats", () => {
    const shift = omakase([
      onCounter("e1", SEATING_1, 4, "CONFIRMED"),
      onCounter("e2", SEATING_1, 2, "CANCELLED_BY_GUEST"),
      onCounter("e3", SEATING_1, 2, "CANCELLED_BY_RESTAURANT"),
      onCounter("e4", SEATING_1, 1, "REJECTED"),
      onCounter("e5", SEATING_1, 1, "EXPIRED"),
      onCounter("e6", SEATING_1, 1, "NO_SHOW"),
      onCounter("e7", SEATING_1, 1, "COMPLETED"),
      onCounter("e8", SEATING_2, 5, "CANCELLED_BY_GUEST"),
      onCounter("e9", SEATING_1, 1, "AWAITING_CARD"),
    ]);
    expect(counterOccupancy(shift, tables, areas)).toEqual([
      { areaName: counterAreaFixture.name, time: SEATING_1, seats: 5, maxSeats: 10 },
    ]);
  });

  it("one empty entry (time null, 0 seats) when nobody is on the counter", () => {
    expect(counterOccupancy(omakase([]), tables, areas)).toEqual([
      { areaName: counterAreaFixture.name, time: null, seats: 0, maxSeats: 10 },
    ]);
    const onlyCancelled = omakase([onCounter("f1", SEATING_1, 4, "CANCELLED_BY_GUEST")]);
    expect(counterOccupancy(onlyCancelled, tables, areas)).toEqual([
      { areaName: counterAreaFixture.name, time: null, seats: 0, maxSeats: 10 },
    ]);
  });

  it("ignores reservations on tables that are not the counter", () => {
    const shift = omakase([
      reservationItem({
        id: "g1",
        startAt: SEATING_1,
        partySize: 4,
        tables: [{ id: tableFixture.id, label: "T1" }],
      }),
    ]);
    expect(counterOccupancy(shift, tables, areas)).toEqual([
      { areaName: counterAreaFixture.name, time: null, seats: 0, maxSeats: 10 },
    ]);
  });

  it("a shift with no area can use any counter; a shift of another area cannot", () => {
    const anywhere = dashboardShift({ areaId: null }, [onCounter("h1", SEATING_1, 2)]);
    expect(counterOccupancy(anywhere, tables, areas)).toEqual([
      { areaName: counterAreaFixture.name, time: SEATING_1, seats: 2, maxSeats: 10 },
    ]);
    const indoor = dashboardShift({ areaId: areaFixture.id }, [onCounter("h2", SEATING_1, 2)]);
    expect(counterOccupancy(indoor, tables, areas)).toEqual([]);
  });

  it("skips inactive counter tables and layouts without a counter", () => {
    const shift = omakase([onCounter("i1", SEATING_1, 2)]);
    expect(counterOccupancy(shift, [tableFixture, { ...counter10, active: false }], areas)).toEqual(
      [],
    );
    expect(counterOccupancy(shift, [tableFixture], areas)).toEqual([]);
  });
});

describe("tableLabel", () => {
  const areas = [areaFixture, counterAreaFixture];
  const t2: Table = { ...tableFixture, id: "bbbbbbbb-0000-4000-8000-000000000003", label: "T2" };
  const tables = [tableFixture, t2, counterTableFixture];

  it("is the table label and the area name", () => {
    const i = reservationItem({ tables: [{ id: tableFixture.id, label: "T1" }] });
    expect(tableLabel(i, tables, areas)).toBe(`T1 · ${areaFixture.name}`);
  });

  it("joins several tables with ' + '", () => {
    const i = reservationItem({
      tables: [
        { id: tableFixture.id, label: "T1" },
        { id: t2.id, label: "T2" },
      ],
    });
    expect(tableLabel(i, tables, areas)).toBe(
      `T1 · ${areaFixture.name} + T2 · ${areaFixture.name}`,
    );
  });

  it("a counter shows the area name only", () => {
    const i = reservationItem({
      tables: [{ id: counterTableFixture.id, label: counterTableFixture.label }],
    });
    expect(tableLabel(i, tables, areas)).toBe(counterAreaFixture.name);
  });

  it("an unknown table id shows the label only", () => {
    const i = reservationItem({
      tables: [{ id: "bbbbbbbb-0000-4000-8000-0000000000ff", label: "T9" }],
    });
    expect(tableLabel(i, tables, areas)).toBe("T9");
  });

  it("lookups not loaded yet: the labels only", () => {
    const i = reservationItem({ tables: [{ id: tableFixture.id, label: "T1" }] });
    expect(tableLabel(i, [], [])).toBe("T1");
  });
});
