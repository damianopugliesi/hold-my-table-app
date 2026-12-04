/**
 * Task 04-05: ReservationActions, the buttons of the detail
 * (docs/tasks/04-today-05-detail-actions.md AC 1, 2, 4, 5; chapter 04 Shared conventions: Status
 * rules, Error mapping). Contract: docs/api-contract/openapi.yaml (`applyReservationAction`).
 *
 * Contract of `src/features/reservations/ReservationActions.tsx` (named export
 * `ReservationActions`):
 *  - Props: `reservation: ReservationItem`, `onDone?: (action: ReservationAction) => void`, called
 *    once after a SUCCESSFUL action (one press or through the confirmation), never on a failure or
 *    when the confirmation is dismissed. Uses `useReservationAction`.
 *  - Renders one `button` per `availableActions(reservation.status)`, named
 *    `reservations:actions.<action>.label`, and nothing for a status without actions.
 *  - `seat` and `complete` run on one press (no sheet). `confirm`, `reject`, `cancel`, `no-show`
 *    and `unseat` open `ActionConfirmSheet` (`FormSheet`, testID `form-sheet`) and send nothing
 *    until its confirm button is pressed (the sheet itself is covered by ActionConfirmSheet.test).
 *  - All buttons are disabled (`accessibilityState.disabled`) while an action is pending and
 *    while offline (`useIsOnline`); while offline the reason is exposed as a text
 *    `reservations:actions.offline` inside the component (not colour only).
 *  - A failed one-press action: ONE alert `testID="reservation-form-error"` in the component
 *    (409 `reservations:errors.INVALID_STATE_TRANSITION`, 403 `common:errors.FORBIDDEN` and
 *    `['me']` invalidated, other 4xx / 5xx `common:errors.generic` plus the trace id), a network
 *    error shows `OfflineBanner` (`common:state.offline`); the buttons are enabled again.
 *  - i18n keys read here: reservations:actions.<action>.{label,title,confirm}, reservations:
 *    actions.offline, reservations:errors.INVALID_STATE_TRANSITION, common:errors.{FORBIDDEN,
 *    generic}, common:state.offline (tests never read their copy).
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";
import { useState } from "react";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { renderWithSession } from "@/test/renderWithSession";
import {
  type ReservationAction,
  type ReservationItem,
  type ReservationStatus,
  RESERVATION_ID,
  mockReservationAction,
  reservationItem,
} from "@/test/reservationHandlers";
import { mockSetupApi } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { availableActions } from "./status";
import { ReservationActions } from "./ReservationActions";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const label = (action: ReservationAction) => t(`reservations:actions.${action}.label`);
const confirmName = (action: ReservationAction) => t(`reservations:actions.${action}.confirm`);

const STATUSES: ReservationStatus[] = [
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

beforeEach(async () => {
  await setWidth(375);
  mockSetupApi();
});
afterEach(() => {
  onlineManager.setOnline(true);
});

// reservationItem() starts at 19:00Z; the default clock is 20 minutes later, so "No-show" is allowed.
const START = Date.parse(reservationItem().startAt);
const minutesAfterStart = (minutes: number) => new Date(START + minutes * 60_000);
const AFTER_GRACE = minutesAfterStart(20);

async function renderActions(item: ReservationItem = reservationItem(), now: Date = AFTER_GRACE) {
  const onDone = jest.fn();
  const view = await renderWithSession(
    <ReservationActions reservation={item} now={now} onDone={onDone} />,
  );
  return { ...view, onDone };
}

// Stands in for the refetch of the detail: the host swaps the reservation without remounting, and
// the providers of renderWithSession stay (rerender would drop them).
async function renderReloadable(item: ReservationItem) {
  let reload: (next: ReservationItem) => void = () => undefined;
  function Host() {
    const [current, setCurrent] = useState(item);
    reload = setCurrent;
    return <ReservationActions reservation={current} now={AFTER_GRACE} />;
  }
  const view = await renderWithSession(<Host />);
  return { ...view, reload: (next: ReservationItem) => act(async () => reload(next)) };
}

const button = (action: ReservationAction) => screen.getByRole("button", { name: label(action) });
const sheet = () => screen.getByTestId("form-sheet");
const gate = () => {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

describe("ReservationActions buttons by status (AC 1)", () => {
  it.each(STATUSES)("%s offers exactly the actions of the contract table", async (status) => {
    await renderActions(reservationItem({ status }));
    const expected = availableActions(status);
    expect(screen.queryAllByRole("button")).toHaveLength(expected.length);
    for (const action of expected) expect(button(action)).toBeOnTheScreen();
  });

  it("the expected sets are the contract table (guards status.ts against drift)", () => {
    // docs/api-contract/openapi.yaml, applyReservationAction.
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
    for (const status of STATUSES) {
      expect([...availableActions(status)].sort()).toEqual([...table[status]].sort());
    }
  });

  it("a status without actions renders no button and no alert", async () => {
    await renderActions(reservationItem({ status: "COMPLETED" }));
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByTestId("reservation-form-error")).toBeNull();
    expect(screen.queryByTestId("form-sheet")).toBeNull();
  });
});

describe("ReservationActions No-show grace period (task 04-12 AC 1)", () => {
  const confirmed = () => reservationItem({ status: "CONFIRMED" });
  const names = () => screen.getAllByRole("button").map((b) => b.props.accessibilityLabel);

  it.each([
    ["in the future", -120],
    ["at the start", 0],
    ["14 min 59 s after the start", 14.9833333],
  ])("a CONFIRMED reservation %s offers seat and cancel but no No-show", async (_name, min) => {
    await renderActions(confirmed(), minutesAfterStart(min));
    expect(button("seat")).toBeOnTheScreen();
    expect(button("cancel")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: label("no-show") })).toBeNull();
    expect(screen.queryAllByRole("button")).toHaveLength(2);
    expect(names()).not.toContain(label("no-show"));
  });

  it.each([
    ["exactly 15 minutes after the start", 15],
    ["an hour after the start", 60],
  ])("shows No-show %s", async (_name, min) => {
    await renderActions(confirmed(), minutesAfterStart(min));
    expect(button("no-show")).toBeOnTheScreen();
    expect(screen.queryAllByRole("button")).toHaveLength(3);
  });

  it("does not offer No-show on a NO_SHOW reservation (only seat)", async () => {
    await renderActions(reservationItem({ status: "NO_SHOW" }), AFTER_GRACE);
    expect(screen.queryAllByRole("button")).toHaveLength(1);
    expect(button("seat")).toBeOnTheScreen();
  });

  it("the other statuses keep the contract actions whatever the clock", async () => {
    await renderActions(reservationItem({ status: "PENDING" }), minutesAfterStart(-120));
    expect(button("confirm")).toBeOnTheScreen();
    expect(button("reject")).toBeOnTheScreen();
  });
});

describe("ReservationActions one press and confirmation (AC 2)", () => {
  it.each([
    ["seat", "CONFIRMED"],
    ["seat", "NO_SHOW"],
    ["complete", "SEATED"],
  ] as const)("%s from %s runs on one press, no sheet", async (action, status) => {
    const calls = mockReservationAction();
    const { onDone } = await renderActions(reservationItem({ status }));
    await fireEvent.press(button(action));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(action));
    expect(screen.queryByTestId("form-sheet")).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0].id).toBe(RESERVATION_ID);
    expect(calls[0].action).toBe(action);
    // no reason and no notifyGuest are sent when nothing was asked
    expect(calls[0].body ?? {}).toEqual({});
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["confirm", "PENDING"],
    ["reject", "PENDING"],
    ["cancel", "CONFIRMED"],
    ["no-show", "CONFIRMED"],
    ["unseat", "SEATED"],
  ] as const)(
    "%s from %s opens the confirmation and sends nothing before it",
    async (action, status) => {
      const calls = mockReservationAction();
      const { onDone } = await renderActions(reservationItem({ status }));
      await fireEvent.press(button(action));
      expect(await screen.findByTestId("form-sheet")).toBeOnTheScreen();
      await settle(20);
      expect(calls).toHaveLength(0);
      expect(onDone).not.toHaveBeenCalled();

      await fireEvent.press(within(sheet()).getByRole("button", { name: confirmName(action) }));
      await waitFor(() => expect(onDone).toHaveBeenCalledWith(action));
      expect(calls).toHaveLength(1);
      expect(calls[0].action).toBe(action);
      expect(screen.queryByTestId("form-sheet")).toBeNull();
    },
  );

  it("dismissing the confirmation sends nothing and does not call onDone", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderActions(reservationItem({ status: "CONFIRMED" }));
    await fireEvent.press(button("cancel"));
    await screen.findByTestId("form-sheet");
    await fireEvent.press(within(sheet()).getByRole("button", { name: t("common:sheet.close") }));
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    await settle(20);
    expect(calls).toHaveLength(0);
    expect(onDone).not.toHaveBeenCalled();
    expect(button("cancel")).toBeOnTheScreen();
  });

  it("only one confirmation is open at a time", async () => {
    await renderActions(reservationItem({ status: "CONFIRMED" }));
    await fireEvent.press(button("cancel"));
    await screen.findByTestId("form-sheet");
    expect(screen.getAllByTestId("form-sheet")).toHaveLength(1);
  });
});

describe("ReservationActions pending state (AC 4)", () => {
  it("one press sends one request, all buttons are disabled while it is pending", async () => {
    const hold = gate();
    const calls = mockReservationAction(async (call) => {
      await hold.promise;
      return reservationItem({ id: call.id, status: "SEATED" });
    });
    const { onDone } = await renderActions(reservationItem({ status: "CONFIRMED" }));
    await fireEvent.press(button("seat"));
    await waitFor(() => expect(isDisabled(button("seat"))).toBe(true));
    expect(isDisabled(button("no-show"))).toBe(true);
    expect(isDisabled(button("cancel"))).toBe(true);

    await fireEvent.press(button("seat"));
    await fireEvent.press(button("no-show"));
    await fireEvent.press(button("seat"));
    await act(async () => hold.release());
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    await settle(20);
    expect(calls).toHaveLength(1);
  });

  it("the buttons are enabled again after a failure", async () => {
    mockReservationAction(() => problem(500, "INTERNAL_ERROR"));
    await renderActions(reservationItem({ status: "CONFIRMED" }));
    await fireEvent.press(button("seat"));
    await screen.findByTestId("reservation-form-error");
    expect(isDisabled(button("seat"))).toBe(false);
    expect(isDisabled(button("no-show"))).toBe(false);
    expect(isDisabled(button("cancel"))).toBe(false);
  });
});

describe("ReservationActions offline (AC 5)", () => {
  it("disables every action and says why in text", async () => {
    onlineManager.setOnline(false);
    const calls = mockReservationAction();
    await renderActions(reservationItem({ status: "CONFIRMED" }));
    for (const action of ["seat", "no-show", "cancel"] as const) {
      expect(isDisabled(button(action))).toBe(true);
    }
    expect(screen.getByText(t("reservations:actions.offline"))).toBeOnTheScreen();

    await fireEvent.press(button("seat"));
    await fireEvent.press(button("cancel"));
    await settle(20);
    expect(calls).toHaveLength(0);
    expect(screen.queryByTestId("form-sheet")).toBeNull();
  });

  it("shows no offline reason and enabled buttons while online", async () => {
    await renderActions(reservationItem({ status: "CONFIRMED" }));
    expect(screen.queryByText(t("reservations:actions.offline"))).toBeNull();
    expect(isDisabled(button("seat"))).toBe(false);
  });

  it("enables the actions again when the connection returns", async () => {
    onlineManager.setOnline(false);
    await renderActions(reservationItem({ status: "CONFIRMED" }));
    expect(isDisabled(button("seat"))).toBe(true);
    await act(async () => onlineManager.setOnline(true));
    expect(isDisabled(button("seat"))).toBe(false);
    expect(screen.queryByText(t("reservations:actions.offline"))).toBeNull();
  });

  it("a status without actions shows no offline reason", async () => {
    onlineManager.setOnline(false);
    await renderActions(reservationItem({ status: "COMPLETED" }));
    expect(screen.queryByText(t("reservations:actions.offline"))).toBeNull();
  });
});

describe("ReservationActions errors of a one-press action (Error mapping)", () => {
  const seat = () => renderActions(reservationItem({ status: "CONFIRMED" }));

  it("409 INVALID_STATE_TRANSITION: one alert with the 'changed meanwhile' message", async () => {
    const { onDone } = await seat();
    mockReservationAction(() => problem(409, "INVALID_STATE_TRANSITION"));
    await fireEvent.press(button("seat"));
    const alert = await screen.findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:errors.INVALID_STATE_TRANSITION"), {
      exact: false,
    });
    expect(screen.getAllByTestId("reservation-form-error")).toHaveLength(1);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("403 FORBIDDEN: the common message and GET /me is fetched again", async () => {
    mockReservationAction(() => problem(403, "FORBIDDEN"));
    const { client, meCalls } = await seat();
    // `['me']` is not observed here: seed it, then it is either refetched or marked invalidated.
    client.setQueryData(["me"], { seeded: true });
    const before = meCalls.n;
    await fireEvent.press(button("seat"));
    const alert = await screen.findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.FORBIDDEN"), { exact: false });
    await waitFor(() =>
      expect(client.getQueryState(["me"])?.isInvalidated === true || meCalls.n > before).toBe(true),
    );
  });

  it("5xx: an alert with the generic message and the trace id", async () => {
    mockReservationAction(() => problem(500, "INTERNAL_ERROR"));
    await seat();
    await fireEvent.press(button("seat"));
    const alert = await screen.findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(alert).toHaveTextContent("t-1", { exact: false });
  });

  it("a 400 without a field error: the form alert", async () => {
    mockReservationAction(() => problem(400, "VALIDATION_ERROR"));
    await seat();
    await fireEvent.press(button("seat"));
    expect(await screen.findByTestId("reservation-form-error")).toBeOnTheScreen();
  });

  it("429 is treated as unknown: the generic alert", async () => {
    mockReservationAction(() => problem(429, "RATE_LIMITED"));
    await seat();
    await fireEvent.press(button("seat"));
    const alert = await screen.findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
  });

  it("a network error shows the offline banner and no alert", async () => {
    mockReservationAction(() => HttpResponse.error());
    const { onDone } = await seat();
    await fireEvent.press(button("seat"));
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-form-error")).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    expect(isDisabled(button("seat"))).toBe(false);
  });

  it("keeps the alert when the reservation reloaded after a 409 has no actions left (task 04-12 AC 2)", async () => {
    const item = reservationItem({ status: "CONFIRMED" });
    mockReservationAction(() => problem(409, "INVALID_STATE_TRANSITION"));
    const { reload } = await renderReloadable(item);
    await fireEvent.press(button("seat"));
    await screen.findByTestId("reservation-form-error");

    // the refetch brings the item back as cancelled from another device: no actions any more
    await reload(reservationItem({ status: "CANCELLED_BY_RESTAURANT" }));
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(t("reservations:errors.INVALID_STATE_TRANSITION"), {
      exact: false,
    });
    expect(screen.getByTestId("reservation-form-error")).toBe(alert);
  });

  it("keeps the generic alert and its trace id when no actions are left", async () => {
    mockReservationAction(() => problem(500, "INTERNAL_ERROR"));
    const { reload } = await renderReloadable(reservationItem({ status: "CONFIRMED" }));
    await fireEvent.press(button("seat"));
    await screen.findByTestId("reservation-form-error");
    await reload(reservationItem({ status: "COMPLETED" }));
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByRole("alert")).toHaveTextContent("t-1", { exact: false });
  });

  it("a new press clears the previous alert and can succeed", async () => {
    mockReservationAction((_call, n) =>
      n === 1 ? problem(500, "INTERNAL_ERROR") : reservationItem({ status: "SEATED" }),
    );
    const { onDone } = await seat();
    await fireEvent.press(button("seat"));
    await screen.findByTestId("reservation-form-error");
    await fireEvent.press(button("seat"));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith("seat"));
    await waitFor(() => expect(screen.queryByTestId("reservation-form-error")).toBeNull());
  });
});
