import type { components, operations } from "@/api/schema";

export type ReservationStatus = components["schemas"]["ReservationStatus"];
export type ReservationAction =
  operations["applyReservationAction"]["parameters"]["path"]["action"];

/** Minutes after `startAt` from which a confirmed reservation counts as late. */
export const LATE_AFTER_MIN = 15;

// The `applyReservationAction` table of the contract.
const ACTIONS: Record<ReservationStatus, ReservationAction[]> = {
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

const NOTIFYING: ReservationAction[] = ["confirm", "reject", "cancel"];
const OCCUPYING: ReservationStatus[] = ["AWAITING_CARD", "PENDING", "CONFIRMED", "SEATED"];

export function availableActions(status: ReservationStatus): ReservationAction[] {
  return ACTIONS[status];
}

/** Actions that e-mail the guest. */
export function notifiesGuest(action: ReservationAction): boolean {
  return NOTIFYING.includes(action);
}

/** "In ritardo": confirmed and strictly more than 15 minutes after the start. */
export function isLate(item: { status: ReservationStatus; startAt: string }, now: Date): boolean {
  if (item.status !== "CONFIRMED") return false;
  return now.getTime() > Date.parse(item.startAt) + LATE_AFTER_MIN * 60_000;
}

/** "No-show" is accepted by the backend from `startAt` + the grace period (inclusive). */
export function canMarkNoShow(
  item: { status: ReservationStatus; startAt: string },
  now: Date,
): boolean {
  if (item.status !== "CONFIRMED") return false;
  return now.getTime() >= Date.parse(item.startAt) + LATE_AFTER_MIN * 60_000;
}

export function occupiesSeats(status: ReservationStatus): boolean {
  return OCCUPYING.includes(status);
}
