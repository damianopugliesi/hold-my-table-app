import { TZDate } from "@date-fns/tz";

import type { components } from "@/api/schema";
import { occupiesSeats } from "@/features/reservations/status";

import type { Dashboard, DashboardShift } from "./api";

type Area = components["schemas"]["AreaResponse"];
type Table = components["schemas"]["TableResponse"];
type ReservationItem = DashboardShift["items"][number];

/** URL value / option value of the group of bookings outside every shift ("Fuori turno"). */
export const NO_SHIFT_VALUE = "none";

export type ShiftOption = { value: string; shift: DashboardShift };

export type CounterOccupancy = {
  areaName: string;
  /** `startAt` of the seating; null when nobody is on the counter. */
  time: string | null;
  seats: number;
  maxSeats: number;
};

const isOutside = (s: DashboardShift) => s.shiftId == null;
const startOf = (s: DashboardShift) => (s.start ?? "").slice(0, 5);
const lastOf = (s: DashboardShift) => (s.lastSeating ?? s.start ?? "").slice(0, 5);

/** Groups in `start` order, the one without a shift ("Fuori turno") last. */
function orderedShifts(d: Dashboard): DashboardShift[] {
  const named = d.shifts.filter((s) => !isOutside(s));
  const outside = d.shifts.filter(isOutside);
  named.sort((a, b) => startOf(a).localeCompare(startOf(b)));
  return [...named, ...outside];
}

export function shiftOptions(d: Dashboard): ShiftOption[] {
  return orderedShifts(d).map((shift) => ({ value: shift.shiftId ?? NO_SHIFT_VALUE, shift }));
}

/** HH:mm of `now` in the restaurant time zone, whatever the device zone. */
function localTime(now: Date, timezone: string): string {
  const t = new TZDate(now.getTime(), timezone);
  return `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
}

/** The running shift, else the next to start, else the last; "Fuori turno" only when alone. */
export function defaultShift(d: Dashboard, now: Date): DashboardShift | undefined {
  const named = orderedShifts(d).filter((s) => !isOutside(s));
  if (named.length === 0) return d.shifts[0];
  const time = localTime(now, d.timezone);
  return (
    named.find((s) => startOf(s) <= time && time <= lastOf(s)) ??
    named.find((s) => startOf(s) > time) ??
    named[named.length - 1]
  );
}

export function selectShift(
  d: Dashboard,
  param: string | null | undefined,
  now: Date,
): DashboardShift | undefined {
  if (param) {
    const named = shiftOptions(d).find((o) => o.value === param);
    if (named) return named.shift;
  }
  return defaultShift(d, now);
}

export function timeline(shift: DashboardShift): ReservationItem[] {
  return [...shift.items].sort(
    (a, b) =>
      Date.parse(a.startAt) - Date.parse(b.startAt) ||
      a.guest.fullName.localeCompare(b.guest.fullName),
  );
}

export function pendingRequests(shift: DashboardShift): ReservationItem[] {
  return shift.items
    .filter((i) => i.status === "PENDING")
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
}

/** Seats taken per seating on each active counter table the shift can use. */
export function counterOccupancy(
  shift: DashboardShift,
  tables: Table[],
  areas: Area[],
): CounterOccupancy[] {
  const result: CounterOccupancy[] = [];
  const counters = tables.filter(
    (t) => t.kind === "COUNTER" && t.active && (shift.areaId == null || shift.areaId === t.areaId),
  );
  for (const table of counters) {
    const areaName = areas.find((a) => a.id === table.areaId)?.name ?? table.label;
    const seatsByTime = new Map<string, number>();
    for (const item of shift.items) {
      if (!occupiesSeats(item.status) || !item.tables.some((t) => t.id === table.id)) continue;
      seatsByTime.set(item.startAt, (seatsByTime.get(item.startAt) ?? 0) + item.partySize);
    }
    if (seatsByTime.size === 0) {
      result.push({ areaName, time: null, seats: 0, maxSeats: table.maxSeats });
      continue;
    }
    [...seatsByTime.entries()]
      .sort(([a], [b]) => Date.parse(a) - Date.parse(b))
      .forEach(([time, seats]) => result.push({ areaName, time, seats, maxSeats: table.maxSeats }));
  }
  return result;
}

/** `T3 · Sala`; several tables joined with ` + `; a counter shows the area name only. */
export function tableLabel(item: ReservationItem, tables: Table[], areas: Area[]): string {
  return item.tables
    .map((ref) => {
      const table = tables.find((t) => t.id === ref.id);
      if (!table) return ref.label;
      const area = areas.find((a) => a.id === table.areaId)?.name;
      if (!area) return ref.label;
      return table.kind === "COUNTER" ? area : `${ref.label} · ${area}`;
    })
    .join(" + ");
}
