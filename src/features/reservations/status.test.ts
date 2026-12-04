/**
 * Task 04-01. Assumed API of './status' (named exports), rules from docs/chapters/04-today.md
 * "Status rules" and the `applyReservationAction` table of docs/api-contract/openapi.yaml:
 *
 *   availableActions(status: ReservationStatus): ReservationAction[]   (order as in the chapter table)
 *   notifiesGuest(action: ReservationAction): boolean   confirm, reject, cancel only
 *   isLate(item: { status; startAt: string }, now: Date): boolean
 *     CONFIRMED and now > startAt + LATE_AFTER_MIN minutes (strictly)
 *   occupiesSeats(status): boolean   AWAITING_CARD, PENDING, CONFIRMED, SEATED
 *   LATE_AFTER_MIN = 15
 */
import type { ReservationAction, ReservationStatus } from "@/test/reservationHandlers";
import { reservationItem } from "@/test/reservationHandlers";

import {
  LATE_AFTER_MIN,
  availableActions,
  canMarkNoShow,
  isLate,
  notifiesGuest,
  occupiesSeats,
} from "./status";

const ALL_STATUSES: ReservationStatus[] = [
  "AWAITING_CARD",
  "PENDING",
  "CONFIRMED",
  "SEATED",
  "COMPLETED",
  "NO_SHOW",
  "REJECTED",
  "EXPIRED",
  "CANCELLED_BY_GUEST",
  "CANCELLED_BY_RESTAURANT",
];
const ALL_ACTIONS: ReservationAction[] = [
  "confirm",
  "reject",
  "seat",
  "unseat",
  "complete",
  "no-show",
  "cancel",
];

describe("availableActions", () => {
  const table: Record<ReservationStatus, ReservationAction[]> = {
    AWAITING_CARD: [],
    PENDING: ["confirm", "reject"],
    CONFIRMED: ["seat", "no-show", "cancel"],
    SEATED: ["complete", "unseat"],
    COMPLETED: [],
    NO_SHOW: ["seat"],
    REJECTED: [],
    EXPIRED: [],
    CANCELLED_BY_GUEST: [],
    CANCELLED_BY_RESTAURANT: [],
  };

  it.each(ALL_STATUSES)("%s offers exactly the chapter table", (status) => {
    expect([...availableActions(status)].sort()).toEqual([...table[status]].sort());
  });

  it("covers the 10 statuses of the contract", () => {
    expect(ALL_STATUSES).toHaveLength(10);
  });
});

describe("notifiesGuest", () => {
  it.each(ALL_ACTIONS)("%s", (action) => {
    expect(notifiesGuest(action)).toBe(["confirm", "reject", "cancel"].includes(action));
  });
});

describe("isLate", () => {
  const startAt = "2026-12-03T19:00:00Z";
  const at = (minutes: number, seconds = 0) =>
    new Date(Date.parse(startAt) + minutes * 60_000 + seconds * 1000);
  const confirmed = reservationItem({ status: "CONFIRMED", startAt });

  it("LATE_AFTER_MIN is 15", () => {
    expect(LATE_AFTER_MIN).toBe(15);
  });

  it("is false before and exactly at startAt + 15 min", () => {
    expect(isLate(confirmed, at(-10))).toBe(false);
    expect(isLate(confirmed, at(0))).toBe(false);
    expect(isLate(confirmed, at(15))).toBe(false);
  });

  it("is true one minute after the threshold, and one second after it", () => {
    expect(isLate(confirmed, at(16))).toBe(true);
    expect(isLate(confirmed, at(15, 1))).toBe(true);
  });

  it.each(ALL_STATUSES.filter((s) => s !== "CONFIRMED"))("is always false for %s", (status) => {
    expect(isLate(reservationItem({ status, startAt }), at(120))).toBe(false);
  });
});

// Task 04-12: canMarkNoShow(item: { status; startAt }, now: Date): boolean. Backend rule (E8-5,
// ReservationTransitionService): CONFIRMED and now >= startAt + LATE_AFTER_MIN, boundary included
// (unlike isLate, which is strict).
describe("canMarkNoShow (task 04-12)", () => {
  const startAt = "2026-12-03T19:00:00Z";
  const at = (minutes: number, seconds = 0) =>
    new Date(Date.parse(startAt) + minutes * 60_000 + seconds * 1000);
  const confirmed = reservationItem({ status: "CONFIRMED", startAt });

  it("is false in the future, at the start and 14 min 59 s after it", () => {
    expect(canMarkNoShow(confirmed, at(-60))).toBe(false);
    expect(canMarkNoShow(confirmed, at(0))).toBe(false);
    expect(canMarkNoShow(confirmed, at(14, 59))).toBe(false);
  });

  it("is true exactly at start + 15 min (boundary included) and after", () => {
    expect(canMarkNoShow(confirmed, at(15))).toBe(true);
    expect(canMarkNoShow(confirmed, at(15, 1))).toBe(true);
    expect(canMarkNoShow(confirmed, at(180))).toBe(true);
  });

  it("differs from isLate exactly at the boundary", () => {
    expect(isLate(confirmed, at(15))).toBe(false);
    expect(canMarkNoShow(confirmed, at(15))).toBe(true);
  });

  it.each(ALL_STATUSES.filter((s) => s !== "CONFIRMED"))("is always false for %s", (status) => {
    expect(canMarkNoShow(reservationItem({ status, startAt }), at(120))).toBe(false);
  });
});

describe("occupiesSeats", () => {
  const occupying: ReservationStatus[] = ["AWAITING_CARD", "PENDING", "CONFIRMED", "SEATED"];
  it.each(ALL_STATUSES)("%s", (status) => {
    expect(occupiesSeats(status)).toBe(occupying.includes(status));
  });
});
