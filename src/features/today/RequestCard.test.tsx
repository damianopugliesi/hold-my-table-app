/**
 * Task 04-06: RequestCard, one "Da confermare" card of Oggi
 * (docs/tasks/04-today-06-requests-counter-quick-seat.md AC 1, 4; chapter 04 Shared conventions).
 *
 * Contract of `src/features/today/RequestCard.tsx` (named export `RequestCard`):
 *  - Props: `item: ReservationItem` (a PENDING reservation), `timezone: string` (restaurant zone,
 *    for the time), `onDone?: (action: ReservationAction) => void`, called once after a SUCCESSFUL
 *    confirm / reject (never when the sheet is dismissed or the action fails).
 *  - Root `testID="today-request-<item.id>"`. Visible text: guest name, party
 *    (`reservations:row.party`, `count`) and the time (`formatTime`, restaurant zone, 24 h).
 *  - Exactly three buttons: "Conferma" and "Rifiuta" (`reservations:actions.confirm.label` /
 *    `reject.label`) whose accessible names also contain the guest name (the card is repeated),
 *    and the card body, a button whose name contains the guest name and neither action label;
 *    pressing it runs `router.push('/reservations/<code>')`.
 *  - Conferma / Rifiuta mount `ActionConfirmSheet` (`form-sheet`) for that action; nothing is
 *    sent until the sheet's confirm button is pressed. Both are disabled (`accessibilityState`)
 *    while offline (`useIsOnline`) and do nothing when pressed.
 *  - i18n keys read here: reservations:row.party, reservations:actions.{confirm,reject}.{label,
 *    title,confirm}, reservations:actionForm.cancel (tests never read their copy).
 */
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { nameContaining } from "@/test/names";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import {
  type ReservationAction,
  type ReservationItem,
  mockDashboard,
  mockReservationAction,
  reservationItem,
} from "@/test/reservationHandlers";
import { mockSetupApi } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { RequestCard } from "./RequestCard";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));
const label = (action: ReservationAction) => t(`reservations:actions.${action}.label`);

const GUEST = "Giulia Ferretti";
const ITEM = reservationItem({
  id: "eeeeeeee-0000-4000-8000-0000000000f1",
  code: "REQ001",
  status: "PENDING",
  partySize: 4,
  startAt: "2026-12-03T19:30:00Z", // 20:30 in Europe/Rome
  guest: { fullName: GUEST, email: "g@example.test", phone: "+390212345600" },
});

beforeEach(async () => {
  await setWidth(375);
  mockSetupApi();
  mockDashboard();
});
afterEach(() => {
  onlineManager.setOnline(true);
});

async function renderCard(item: ReservationItem = ITEM) {
  const onDone = jest.fn();
  function Card() {
    return <RequestCard item={item} timezone="Europe/Rome" onDone={onDone} />;
  }
  const view = await renderRoutesWithSession(
    { index: Card, "reservations/[code]/index": pageStub("detail") },
    "/",
  );
  const card = await screen.findByTestId(`today-request-${item.id}`);
  return { ...view, onDone, card };
}

const action = (card: ReturnType<typeof within>, name: ReservationAction) =>
  card.getByRole("button", { name: nameContaining(label(name), GUEST) });
const body = (card: ReturnType<typeof within>) =>
  card.getAllByRole("button").find((b) => {
    const name = String(b.props.accessibilityLabel ?? "");
    return !name.includes(label("confirm")) && !name.includes(label("reject"));
  });
const sheet = () => screen.getByTestId("form-sheet");

describe("RequestCard content", () => {
  it("shows the guest, the party and the time in the restaurant zone", async () => {
    const { card } = await renderCard();
    expect(card).toHaveTextContent(GUEST, { exact: false });
    expect(card).toHaveTextContent(t("reservations:row.party", { count: 4 }), { exact: false });
    expect(card).toHaveTextContent("20:30", { exact: false });
  });

  it("has Conferma and Rifiuta named with the guest and a body button", async () => {
    const { card } = await renderCard();
    const root = within(card);
    expect(root.getAllByRole("button")).toHaveLength(3);
    expect(action(root, "confirm")).toBeOnTheScreen();
    expect(action(root, "reject")).toBeOnTheScreen();
    expect(body(root)).toBeDefined();
    expect(String(body(root)?.props.accessibilityLabel)).toContain(GUEST);
  });
});

describe("RequestCard body", () => {
  it("opens /reservations/<code> and sends nothing", async () => {
    const calls = mockReservationAction();
    const { card, router } = await renderCard();
    const target = body(within(card));
    expect(target).toBeDefined();
    await fireEvent.press(target as NonNullable<typeof target>);
    expect(await screen.findByText("Page detail")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/reservations/REQ001");
    expect(calls).toHaveLength(0);
    expect(screen.queryByTestId("form-sheet")).toBeNull();
  });
});

describe("RequestCard Conferma / Rifiuta", () => {
  it.each(["confirm", "reject"] as const)(
    "%s opens the confirmation sheet and sends nothing before it is confirmed",
    async (name) => {
      const calls = mockReservationAction();
      const { card, onDone } = await renderCard();
      await fireEvent.press(action(within(card), name));
      const dialog = await screen.findByTestId("form-sheet");
      expect(within(dialog).getByText(t(`reservations:actions.${name}.title`))).toBeOnTheScreen();
      expect(within(dialog).getByText(GUEST)).toBeOnTheScreen();
      await settle();
      expect(calls).toHaveLength(0);
      expect(onDone).not.toHaveBeenCalled();
    },
  );

  it.each(["confirm", "reject"] as const)(
    "%s: confirming sends one request, closes the sheet and reports onDone",
    async (name) => {
      const calls = mockReservationAction();
      const { card, onDone } = await renderCard();
      await fireEvent.press(action(within(card), name));
      await screen.findByTestId("form-sheet");
      await fireEvent.press(
        within(sheet()).getByRole("button", { name: t(`reservations:actions.${name}.confirm`) }),
      );
      await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
      expect(calls.map((c) => ({ id: c.id, action: c.action }))).toEqual([
        { id: ITEM.id, action: name },
      ]);
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(name);
    },
  );

  it("dismissing the sheet sends nothing and does not report", async () => {
    const calls = mockReservationAction();
    const { card, onDone } = await renderCard();
    await fireEvent.press(action(within(card), "confirm"));
    await screen.findByTestId("form-sheet");
    await fireEvent.press(
      within(sheet()).getByRole("button", { name: t("reservations:actionForm.cancel") }),
    );
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    expect(calls).toHaveLength(0);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("a 409 keeps the sheet open with the alert and does not report", async () => {
    mockReservationAction(() => problem(409, "INVALID_STATE_TRANSITION"));
    const { card, onDone } = await renderCard();
    await fireEvent.press(action(within(card), "confirm"));
    await screen.findByTestId("form-sheet");
    await fireEvent.press(
      within(sheet()).getByRole("button", { name: t("reservations:actions.confirm.confirm") }),
    );
    const alert = await within(sheet()).findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:errors.INVALID_STATE_TRANSITION"), {
      exact: false,
    });
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("RequestCard offline (AC 4)", () => {
  it("disables Conferma and Rifiuta, which then open nothing; the body still works", async () => {
    onlineManager.setOnline(false);
    const calls = mockReservationAction();
    const { card } = await renderCard();
    const root = within(card);
    expect(isDisabled(action(root, "confirm"))).toBe(true);
    expect(isDisabled(action(root, "reject"))).toBe(true);
    await fireEvent.press(action(root, "confirm"));
    await fireEvent.press(action(root, "reject"));
    await settle();
    expect(screen.queryByTestId("form-sheet")).toBeNull();
    expect(calls).toHaveLength(0);
    expect(isDisabled(body(root) as NonNullable<ReturnType<typeof body>>)).toBe(false);
  });
});
