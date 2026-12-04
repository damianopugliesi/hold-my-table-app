/**
 * Task 04-05: ActionConfirmSheet, the confirmation of a status action
 * (docs/tasks/04-today-05-detail-actions.md "Confirmation rule" and AC 2, 4; chapter 04 Shared
 * conventions: Status rules, Error mapping). Contract: docs/api-contract/openapi.yaml
 * (`applyReservationAction`, `ReservationActionRequest`: `reason` <= 500, `notifyGuest`).
 *
 * Contract of `src/features/reservations/ActionConfirmSheet.tsx` (named export
 * `ActionConfirmSheet`, reused by task 06):
 *  - Props: `reservation: ReservationItem`, `action: ReservationAction`,
 *    `onDone: (completed: boolean) => void`. The caller mounts it only while the confirmation is
 *    open. `onDone(true)` after a successful action, `onDone(false)` when the user dismisses it
 *    (Annulla, the close button, the scrim, Esc); once per outcome, never on a failure.
 *  - A `FormSheet` (testID `form-sheet`) titled `reservations:actions.<action>.title`
 *    (`role="header"`), a summary with the guest name and the start time in the restaurant zone
 *    (zone from the dashboard cache, else `useRestaurant`), a text input labelled
 *    `reservations:actionForm.reason` (optional, <= 500) with a counter `testID=
 *    "reservation-reason-count"` showing the length and 500, a `Switch` labelled
 *    `reservations:actionForm.notifyGuest` (value true by default) ONLY when `notifiesGuest(action)`
 *    (confirm, reject, cancel), a confirm button `reservations:actions.<action>.confirm` and a
 *    cancel button `reservations:actionForm.cancel`.
 *  - Request (`useReservationAction`): `reason` only when typed (non-empty), `notifyGuest: false`
 *    only when the switch was turned off (left on it is omitted or true), never `notifyGuest` for
 *    `seat`, `unseat`, `complete`, `no-show`. A reason longer than 500 sends nothing and puts
 *    `aria-invalid` on the field; exactly 500 is sent.
 *  - Errors keep the sheet open, the typed text and the switch, and re-enable the buttons: 409
 *    `INVALID_STATE_TRANSITION` -> alert `testID="reservation-form-error"` with
 *    `reservations:errors.INVALID_STATE_TRANSITION`; 400 with `errors[].field` `reason` -> the
 *    message as text and `aria-invalid` on the reason field, no alert; any other 400, 5xx, 429 ->
 *    alert with `common:errors.generic` (5xx also the trace id); 403 -> alert with
 *    `common:errors.FORBIDDEN` and `['me']` invalidated; network error -> `OfflineBanner`
 *    (`common:state.offline`) inside the sheet, no alert.
 *  - Double press (and a repeated Enter in the reason field) sends one request; the confirm button
 *    is disabled while pending and while offline; offline the sheet shows `OfflineBanner`
 *    (`common:state.offline`) so the reason is stated in text; the cancel button stays enabled.
 *  - i18n keys read here: reservations:actions.<action>.{title,confirm}, reservations:actionForm.
 *    {reason,notifyGuest,cancel}, reservations:errors.INVALID_STATE_TRANSITION, common:errors.
 *    {FORBIDDEN,generic}, common:state.offline, common:sheet.close.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";
import { Platform } from "react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { renderWithSession } from "@/test/renderWithSession";
import {
  type ReservationAction,
  type ReservationItem,
  RESERVATION_ID,
  mockReservationAction,
  reservationItem,
} from "@/test/reservationHandlers";
import { mockSetupApi, restaurantFixture } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { ActionConfirmSheet } from "./ActionConfirmSheet";
import { notifiesGuest } from "./status";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const ACTIONS: ReservationAction[] = ["confirm", "reject", "cancel", "no-show", "unseat"];
const NOTIFYING: ReservationAction[] = ["confirm", "reject", "cancel"];
const SILENT: ReservationAction[] = ["no-show", "unseat"];

beforeEach(async () => {
  await setWidth(375);
  mockSetupApi();
});
afterEach(() => {
  onlineManager.setOnline(true);
});

async function renderSheet(
  action: ReservationAction = "confirm",
  item: ReservationItem = reservationItem({ status: "PENDING" }),
) {
  const onDone = jest.fn();
  const view = await renderWithSession(
    <ActionConfirmSheet reservation={item} action={action} onDone={onDone} />,
  );
  await screen.findByTestId("form-sheet");
  return { ...view, onDone };
}

const sheet = () => screen.getByTestId("form-sheet");
const reasonInput = () => within(sheet()).getByLabelText(t("reservations:actionForm.reason"));
const notifySwitch = () => within(sheet()).getByLabelText(t("reservations:actionForm.notifyGuest"));
const confirmButton = (action: ReservationAction) =>
  within(sheet()).getByRole("button", { name: t(`reservations:actions.${action}.confirm`) });
const cancelButton = () =>
  within(sheet()).getByRole("button", { name: t("reservations:actionForm.cancel") });
const gate = () => {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

describe("ActionConfirmSheet content", () => {
  it.each(ACTIONS)("%s: titled by the action, with reason, confirm and cancel", async (action) => {
    await renderSheet(action);
    expect(
      within(sheet()).getByRole("header", { name: t(`reservations:actions.${action}.title`) }),
    ).toBeOnTheScreen();
    expect(reasonInput()).toBeOnTheScreen();
    expect(confirmButton(action)).toBeOnTheScreen();
    expect(cancelButton()).toBeOnTheScreen();
  });

  it.each(NOTIFYING)("%s: has the notify switch, on by default", async (action) => {
    await renderSheet(action);
    expect(notifiesGuest(action as Parameters<typeof notifiesGuest>[0])).toBe(true);
    expect(notifySwitch().props.value).toBe(true);
  });

  it.each(SILENT)("%s: has no notify switch", async (action) => {
    await renderSheet(action, reservationItem({ status: "CONFIRMED" }));
    expect(notifiesGuest(action)).toBe(false);
    expect(within(sheet()).queryByLabelText(t("reservations:actionForm.notifyGuest"))).toBeNull();
  });

  it("starts with an empty reason and a counter at 0 of 500", async () => {
    await renderSheet("cancel");
    expect(reasonInput().props.value ?? "").toBe("");
    const counter = within(sheet()).getByTestId("reservation-reason-count");
    expect(counter).toHaveTextContent("0", { exact: false });
    expect(counter).toHaveTextContent("500", { exact: false });
  });

  it("summarises the guest and the start time in the restaurant zone", async () => {
    // 19:00Z is 20:00 in Europe/Rome.
    expect(restaurantFixture.timezone).toBe("Europe/Rome");
    await renderSheet(
      "cancel",
      reservationItem({
        status: "CONFIRMED",
        startAt: "2026-12-03T19:00:00Z",
        endAt: "2026-12-03T20:30:00Z",
        guest: { fullName: "Mario Bianchi", email: null, phone: null },
        partySize: 4,
      }),
    );
    expect(sheet()).toHaveTextContent("Mario Bianchi", { exact: false });
    await waitFor(() => expect(sheet()).toHaveTextContent("20:00", { exact: false }));
    expect(sheet()).not.toHaveTextContent("19:00", { exact: false });
  });
});

describe("ActionConfirmSheet request (AC 2)", () => {
  it.each(NOTIFYING)(
    "%s with nothing typed sends no reason and does not turn notify off",
    async (action) => {
      const calls = mockReservationAction();
      const { onDone } = await renderSheet(action);
      await fireEvent.press(confirmButton(action));
      await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatchObject({ id: RESERVATION_ID, action });
      expect(calls[0].body?.reason).toBeUndefined();
      expect(calls[0].body?.notifyGuest).not.toBe(false);
      expect(onDone).toHaveBeenCalledTimes(1);
    },
  );

  it.each(NOTIFYING)("%s with a reason and the switch off sends both", async (action) => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet(action);
    await fireEvent.changeText(reasonInput(), "Tavolo non disponibile");
    await fireEvent(notifySwitch(), "valueChange", false);
    expect(notifySwitch().props.value).toBe(false);
    await fireEvent.press(confirmButton(action));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
    expect(calls[0].body).toEqual({ reason: "Tavolo non disponibile", notifyGuest: false });
  });

  it("the switch turned off and back on does not send notifyGuest false", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("reject");
    await fireEvent(notifySwitch(), "valueChange", false);
    await fireEvent(notifySwitch(), "valueChange", true);
    await fireEvent.press(confirmButton("reject"));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls[0].body?.notifyGuest).not.toBe(false);
  });

  it("a reason with the switch on is sent without notifyGuest false", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("confirm");
    await fireEvent.changeText(reasonInput(), "Ok");
    await fireEvent.press(confirmButton("confirm"));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls[0].body?.reason).toBe("Ok");
    expect(calls[0].body?.notifyGuest).not.toBe(false);
  });

  it.each(SILENT)("%s sends the reason but never notifyGuest", async (action) => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet(action, reservationItem({ status: "CONFIRMED" }));
    await fireEvent.changeText(reasonInput(), "Non si è presentato");
    await fireEvent.press(confirmButton(action));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
    expect(calls[0].body).toEqual({ reason: "Non si è presentato" });
    expect(calls[0].body).not.toHaveProperty("notifyGuest");
  });

  it.each(SILENT)("%s without a reason sends no reason and no notifyGuest", async (action) => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet(action, reservationItem({ status: "CONFIRMED" }));
    await fireEvent.press(confirmButton(action));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls[0].body ?? {}).toEqual({});
  });

  it("a reason that was typed and then deleted is not sent", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("cancel", reservationItem({ status: "CONFIRMED" }));
    await fireEvent.changeText(reasonInput(), "Ops");
    await fireEvent.changeText(reasonInput(), "");
    await fireEvent.press(confirmButton("cancel"));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls[0].body?.reason).toBeUndefined();
  });
});

describe("ActionConfirmSheet reason length (AC 2)", () => {
  it("the counter follows the typed length", async () => {
    await renderSheet("cancel", reservationItem({ status: "CONFIRMED" }));
    await fireEvent.changeText(reasonInput(), "x".repeat(12));
    const counter = within(sheet()).getByTestId("reservation-reason-count");
    expect(counter).toHaveTextContent("12", { exact: false });
    expect(counter).toHaveTextContent("500", { exact: false });
  });

  it("exactly 500 characters is sent", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("cancel", reservationItem({ status: "CONFIRMED" }));
    await fireEvent.changeText(reasonInput(), "x".repeat(500));
    expect(reasonInput().props["aria-invalid"]).not.toBe(true);
    await fireEvent.press(confirmButton("cancel"));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
    expect(calls[0].body?.reason).toHaveLength(500);
  });

  it("501 characters sends nothing and marks the field invalid; the sheet stays open", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("cancel", reservationItem({ status: "CONFIRMED" }));
    await fireEvent.changeText(reasonInput(), "x".repeat(501));
    await fireEvent.press(confirmButton("cancel"));
    await waitFor(() => expect(reasonInput().props["aria-invalid"]).toBe(true));
    await settle(20);
    expect(calls).toHaveLength(0);
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
  });

  it("the field is valid again after the text is shortened and then it is sent", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("cancel", reservationItem({ status: "CONFIRMED" }));
    await fireEvent.changeText(reasonInput(), "x".repeat(501));
    await fireEvent.press(confirmButton("cancel"));
    await waitFor(() => expect(reasonInput().props["aria-invalid"]).toBe(true));
    await fireEvent.changeText(reasonInput(), "x".repeat(500));
    await waitFor(() => expect(reasonInput().props["aria-invalid"]).not.toBe(true));
    await fireEvent.press(confirmButton("cancel"));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
    expect(calls).toHaveLength(1);
  });

  it("Enter in the reason field with 501 characters sends nothing", async () => {
    const calls = mockReservationAction();
    await renderSheet("cancel", reservationItem({ status: "CONFIRMED" }));
    await fireEvent.changeText(reasonInput(), "x".repeat(501));
    await fireEvent(reasonInput(), "submitEditing");
    await settle(20);
    expect(calls).toHaveLength(0);
  });
});

describe("ActionConfirmSheet dismissing", () => {
  it("Annulla closes with onDone(false) and sends nothing", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("reject");
    await fireEvent.changeText(reasonInput(), "Meglio di no");
    await fireEvent.press(cancelButton());
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(false);
    await settle(20);
    expect(calls).toHaveLength(0);
  });

  it("the close button closes with onDone(false)", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("reject");
    await fireEvent.press(within(sheet()).getByRole("button", { name: t("common:sheet.close") }));
    expect(onDone).toHaveBeenCalledWith(false);
    await settle(20);
    expect(calls).toHaveLength(0);
  });

  it("the scrim closes with onDone(false)", async () => {
    const { onDone } = await renderSheet("reject");
    await fireEvent.press(screen.getByTestId("form-sheet-scrim"));
    expect(onDone).toHaveBeenCalledWith(false);
  });
});

describe("ActionConfirmSheet errors (Error mapping)", () => {
  async function failWith(answer: Response, action: ReservationAction = "confirm") {
    mockReservationAction(() => answer);
    const view = await renderSheet(action);
    await fireEvent.changeText(reasonInput(), "Motivo");
    await fireEvent.press(confirmButton(action));
    return view;
  }

  const staysOpen = async (onDone: jest.Mock, action: ReservationAction = "confirm") => {
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
    expect(reasonInput().props.value).toBe("Motivo");
    await waitFor(() => expect(isDisabled(confirmButton(action))).toBe(false));
  };

  it("409 INVALID_STATE_TRANSITION: the alert, the sheet and the typed reason stay", async () => {
    const { onDone } = await failWith(problem(409, "INVALID_STATE_TRANSITION"));
    const alert = await within(sheet()).findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:errors.INVALID_STATE_TRANSITION"), {
      exact: false,
    });
    await staysOpen(onDone);
  });

  it("400 on the field `reason`: the message under the field, aria-invalid, no alert", async () => {
    const { onDone } = await failWith(
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "reason", message: "Reason is too long" }],
      }),
    );
    expect(await within(sheet()).findByText("Reason is too long")).toBeOnTheScreen();
    expect(reasonInput().props["aria-invalid"]).toBe(true);
    expect(within(sheet()).queryByTestId("reservation-form-error")).toBeNull();
    await staysOpen(onDone);
  });

  it("400 on another field: the form alert and the reason field is not invalid", async () => {
    const { onDone } = await failWith(
      problem(400, "VALIDATION_ERROR", { errors: [{ field: "notifyGuest", message: "Bad" }] }),
    );
    expect(await within(sheet()).findByTestId("reservation-form-error")).toBeOnTheScreen();
    expect(reasonInput().props["aria-invalid"]).not.toBe(true);
    await staysOpen(onDone);
  });

  it("5xx: the alert with the generic message and the trace id", async () => {
    const { onDone } = await failWith(problem(500, "INTERNAL_ERROR"));
    const alert = await within(sheet()).findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(alert).toHaveTextContent("t-1", { exact: false });
    await staysOpen(onDone);
  });

  it("429 is treated as unknown: the generic alert", async () => {
    const { onDone } = await failWith(problem(429, "RATE_LIMITED"));
    const alert = await within(sheet()).findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    await staysOpen(onDone);
  });

  it("403 FORBIDDEN: the common message and GET /me is fetched again", async () => {
    mockReservationAction(() => problem(403, "FORBIDDEN"));
    const { onDone, client, meCalls } = await renderSheet("reject");
    // `['me']` is not observed here: seed it, then it is either refetched or marked invalidated.
    client.setQueryData(["me"], { seeded: true });
    const before = meCalls.n;
    await fireEvent.changeText(reasonInput(), "Motivo");
    await fireEvent.press(confirmButton("reject"));
    const alert = await within(sheet()).findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.FORBIDDEN"), { exact: false });
    await waitFor(() =>
      expect(client.getQueryState(["me"])?.isInvalidated === true || meCalls.n > before).toBe(true),
    );
    await staysOpen(onDone, "reject");
  });

  it("a network error: the offline banner in the sheet, no alert", async () => {
    const { onDone } = await failWith(HttpResponse.error());
    expect(await within(sheet()).findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(within(sheet()).queryByTestId("reservation-form-error")).toBeNull();
    await staysOpen(onDone);
  });

  it("the notify switch keeps its position after an error and the retry sends it", async () => {
    const calls = mockReservationAction((_call, n) =>
      n === 1 ? problem(500, "INTERNAL_ERROR") : reservationItem({ status: "CONFIRMED" }),
    );
    const { onDone } = await renderSheet("confirm");
    await fireEvent(notifySwitch(), "valueChange", false);
    await fireEvent.press(confirmButton("confirm"));
    await within(sheet()).findByTestId("reservation-form-error");
    expect(notifySwitch().props.value).toBe(false);

    await fireEvent.press(confirmButton("confirm"));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
    expect(calls).toHaveLength(2);
    expect(calls[1].body?.notifyGuest).toBe(false);
  });
});

describe("ActionConfirmSheet pending and offline (AC 4, 5)", () => {
  it("one request for a double press and a repeated Enter; the buttons are disabled while pending", async () => {
    const hold = gate();
    const calls = mockReservationAction(async (call) => {
      await hold.promise;
      return reservationItem({ id: call.id, status: "CONFIRMED" });
    });
    const { onDone } = await renderSheet("confirm");
    await fireEvent.press(confirmButton("confirm"));
    await waitFor(() => expect(isDisabled(confirmButton("confirm"))).toBe(true));

    await fireEvent.press(confirmButton("confirm"));
    await fireEvent(reasonInput(), "submitEditing");
    await fireEvent(reasonInput(), "submitEditing");
    await act(async () => hold.release());
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
    await settle(20);
    expect(calls).toHaveLength(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("Enter in the reason field submits once", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("cancel", reservationItem({ status: "CONFIRMED" }));
    await fireEvent.changeText(reasonInput(), "Motivo");
    await fireEvent(reasonInput(), "submitEditing");
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
    expect(calls).toHaveLength(1);
    expect(calls[0].body?.reason).toBe("Motivo");
  });

  it("offline: the confirm button is disabled, says why, and nothing is sent", async () => {
    onlineManager.setOnline(false);
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("confirm");
    expect(isDisabled(confirmButton("confirm"))).toBe(true);
    expect(within(sheet()).getByText(t("common:state.offline"))).toBeOnTheScreen();
    await fireEvent.press(confirmButton("confirm"));
    await fireEvent(reasonInput(), "submitEditing");
    await settle(20);
    expect(calls).toHaveLength(0);
    expect(onDone).not.toHaveBeenCalled();
    // dismissing is still possible offline
    expect(isDisabled(cancelButton())).toBe(false);
  });

  it("the confirm button is enabled again when the connection returns", async () => {
    onlineManager.setOnline(false);
    await renderSheet("confirm");
    expect(isDisabled(confirmButton("confirm"))).toBe(true);
    await act(async () => onlineManager.setOnline(true));
    expect(isDisabled(confirmButton("confirm"))).toBe(false);
  });
});

const globals = globalThis as unknown as Record<string, unknown>;

// ---- Task 04-09: Esc typed in a text field (web) -------------------------------------------
// react-native-web's TextInput stops `keydown` from bubbling to `document`, so only a
// capture-phase listener (or a handler on the panel) sees Esc typed in a field. The fake
// `document` below records the phase of every keydown listener so the test can deliver the event
// the way the browser does: to the capture listeners only, then to the panel through React.
// (Same helper in the other 04-09 test files: candidate for src/test/ once that is free.)
function installWebDocument() {
  jest.replaceProperty(Platform, "OS", "web");
  const keydown = new Map<unknown, boolean>();
  const { addEventListener, removeEventListener } = EventTarget.prototype;
  const target = Object.assign(new EventTarget(), { activeElement: { focus: jest.fn() } });
  const doc = Object.assign(target, {
    addEventListener(type: string, fn: EventListener, options?: boolean | AddEventListenerOptions) {
      const capture = options === true || (typeof options === "object" && options.capture === true);
      if (type === "keydown") keydown.set(fn, capture);
      addEventListener.call(target, type, fn, options);
    },
    removeEventListener(type: string, fn: EventListener, options?: boolean | EventListenerOptions) {
      if (type === "keydown") keydown.delete(fn);
      removeEventListener.call(target, type, fn, options);
    },
  });
  globals.document = doc;
  globals.window = doc;
  return {
    doc,
    escapeInField: (input: Parameters<typeof fireEvent>[0]) =>
      act(async () => {
        const event = Object.assign(new Event("keydown"), { key: "Escape" });
        keydown.forEach((capture, fn) => capture && (fn as EventListener)(event));
        await fireEvent(input, "keyDown", { nativeEvent: { key: "Escape" }, key: "Escape" });
      }),
  };
}

describe("ActionConfirmSheet Esc typed in the reason field (web, task 04-09)", () => {
  let web: ReturnType<typeof installWebDocument>;

  beforeEach(() => {
    web = installWebDocument();
  });
  afterEach(async () => {
    // The session provider cleans up on `document`: unmount before it goes away.
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  it("closes the confirmation once with onDone(false) and sends nothing", async () => {
    const calls = mockReservationAction();
    const { onDone } = await renderSheet("cancel");
    await fireEvent.changeText(reasonInput(), "Meglio di no");
    await web.escapeInField(reasonInput());
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(false);
    await settle(20);
    expect(calls).toHaveLength(0);
  });

  it("while the request is in flight Esc keeps the sheet; after a failure Esc closes it", async () => {
    const hold = gate();
    mockReservationAction(async () => {
      await hold.promise;
      return problem(500, "INTERNAL_ERROR");
    });
    const { onDone } = await renderSheet("cancel");
    await fireEvent.press(confirmButton("cancel"));
    await web.escapeInField(reasonInput());
    expect(onDone).not.toHaveBeenCalled();

    await act(async () => hold.release());
    await within(sheet()).findByTestId("reservation-form-error");
    expect(onDone).not.toHaveBeenCalled();
    await web.escapeInField(reasonInput());
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(false);
  });
});
