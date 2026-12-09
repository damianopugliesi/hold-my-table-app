import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

import type { components } from "@/api/schema";

type Shift = components["schemas"]["ShiftResponse"];
type Area = components["schemas"]["AreaResponse"];

/** One bookable time of a service date. */
export type Slot = {
  /** Restaurant-local `HH:mm`. */
  time: string;
  /** ISO instant with the restaurant offset of that day (e.g. `2026-12-11T20:00:00.000+01:00`). */
  startAt: string;
  shiftId: string;
  shiftName: string;
};

export type SlotsInput = {
  shifts: Shift[];
  /** Service date, `YYYY-MM-DD`, restaurant-local. */
  date: string;
  /** IANA zone of the restaurant. */
  timeZone: string;
  areas: Area[];
  /** Chosen area kind, `null` for any. */
  areaKind: Area["kind"] | null;
  now: Date;
};

const MINUTES_PER_DAY = 1440;

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** Restaurant-local date of `now`, `YYYY-MM-DD`. */
export function todayInZone(timeZone: string, now: Date): string {
  return format(new TZDate(now, timeZone), "yyyy-MM-dd");
}

/** ISO weekday (1 Monday ... 7 Sunday) of a `YYYY-MM-DD` calendar date. */
function isoWeekday(year: number, month: number, day: number): number {
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/** Minutes after midnight of the service date at which the shift's slots happen. */
function shiftMinutes(shift: Shift): number[] {
  const start = toMinutes(shift.start);
  // Times earlier than the start belong to the next calendar day of a midnight-crossing shift.
  const unwrap = (time: string) => {
    const minutes = toMinutes(time);
    return shift.crossesMidnight && minutes < start ? minutes + MINUTES_PER_DAY : minutes;
  };
  if (shift.seatingMode === "FIXED") return shift.seatings.map(unwrap);
  const last = unwrap(shift.lastSeating);
  const interval = shift.slotInterval ?? 0;
  const result = [start];
  if (interval > 0) {
    for (let minutes = start + interval; minutes <= last; minutes += interval) {
      result.push(minutes);
    }
  }
  return result;
}

function offeredFor(shift: Shift, areas: Area[], areaKind: Area["kind"] | null): boolean {
  if (!shift.active || areaKind === null || !shift.areaId) return shift.active;
  return areas.some((area) => area.id === shift.areaId && area.kind === areaKind);
}

/**
 * The slots of a service date (chapter 05, Slot rules): active shifts of that weekday that fit
 * the area kind, wall-clock times converted in the restaurant zone, sorted, merged by instant,
 * and, for today, without the ones already past.
 */
export function slotsForDay({ shifts, date, timeZone, areas, areaKind, now }: SlotsInput): Slot[] {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = isoWeekday(year, month, day);
  // Only today drops the past; earlier dates are rejected by the form, not here.
  const isToday = date === todayInZone(timeZone, now);
  const byInstant = new Map<number, Slot>();
  for (const shift of shifts) {
    if (shift.dayOfWeek !== weekday || !offeredFor(shift, areas, areaKind)) continue;
    for (const minutes of shiftMinutes(shift)) {
      const dayOffset = Math.floor(minutes / MINUTES_PER_DAY);
      const inDay = minutes % MINUTES_PER_DAY;
      const hours = Math.floor(inDay / 60);
      const mins = inDay % 60;
      const at = new TZDate(year, month - 1, day + dayOffset, hours, mins, 0, 0, timeZone);
      const instant = at.getTime();
      if ((isToday && instant < now.getTime()) || byInstant.has(instant)) continue;
      byInstant.set(instant, {
        time: format(at, "HH:mm"),
        startAt: at.toISOString(),
        shiftId: shift.id,
        shiftName: shift.name,
      });
    }
  }
  return [...byInstant.entries()].sort(([a], [b]) => a - b).map(([, slot]) => slot);
}

export type NoSlotReason = "noShifts" | "allPast" | "areaNotServed";

/**
 * Why a service date has no slot, `null` when it has some (same input as `slotsForDay`):
 * no active shift that weekday, shifts that weekday but none for the area kind, or every
 * slot of today already past.
 */
export function noSlotReason(input: SlotsInput): NoSlotReason | null {
  if (slotsForDay(input).length > 0) return null;
  const [year, month, day] = input.date.split("-").map(Number);
  const weekday = isoWeekday(year, month, day);
  const ofDay = input.shifts.filter((shift) => shift.dayOfWeek === weekday && shift.active);
  if (ofDay.length === 0) return "noShifts";
  if (!ofDay.some((shift) => offeredFor(shift, input.areas, input.areaKind))) {
    return "areaNotServed";
  }
  return "allPast";
}
