/**
 * Task 04-03: ReservationRow (docs/tasks/04-today-03-today-screen.md, chapter 04 Shared
 * conventions: testIDs, i18n, Time).
 *
 * Contract of `src/features/reservations/ReservationRow.tsx` (named export `ReservationRow`):
 *  - Props: `item: ReservationItem`, `now: Date` (for "In ritardo", `isLate(item, now)`),
 *    `timezone: string` (the restaurant zone, for the time), optional `testID` (the screen passes
 *    `today-row-<id>`; the row puts it on the pressable root).
 *  - The whole row is ONE `button` (M16) whose accessible name includes the time (24 h, restaurant
 *    zone, `formatTime`), the guest name and the status label (`reservations:status.<STATUS>`),
 *    plus the "In ritardo" label (`reservations:late`) when late.
 *  - Visible text of the row: time, guest name, party (`reservations:row.party`, `count`), the
 *    `tableLabel` ("T1 · Sala"; a counter shows the area name only) from `useAreas` / `useTables`,
 *    the `StatusChip` (with `late`).
 *  - With `guestNotes`: an element with accessible name `reservations:row.note` (`text` = the
 *    note, i.e. "Nota: <text>", M21); without notes no such element.
 *  - Press: `router.push('/reservations/<code>')`.
 *
 * Task 04-06 (docs/tasks/04-today-06-requests-counter-quick-seat.md AC 3, 4): quick "Arrivato".
 *  - No new prop. From 1024 px of window width, a row of status CONFIRMED or NO_SHOW also has a
 *    second button, a SEPARATE target from the row button (not nested in it, not the same
 *    element), named `reservations:row.arrived` plus the guest name (no status in the name), at
 *    least `sizes.touchTarget` high. Below 1024 px, and on every other status, it does not exist.
 *  - One press runs `seat` through `useReservationAction` (`POST .../seat`, body `{}`) and does
 *    NOT navigate; a second press while the request is pending sends nothing. Disabled
 *    (`accessibilityState.disabled`) while offline or pending. Pressing the row button still
 *    navigates, at every width.
 *  - i18n key read here: reservations:row.arrived (an `Arrivato`-like label; the name also holds
 *    the guest name).
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";

import { StyleSheet } from "react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { nameContaining } from "@/test/names";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import {
  type ReservationItem,
  type ReservationStatus,
  mockReservationAction,
  reservationItem,
} from "@/test/reservationHandlers";
import {
  counterAreaFixture,
  counterTableFixture,
  mockSetupApi,
  tableFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";
import { sizes } from "@/theme";

import { ReservationRow } from "./ReservationRow";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const NOW = new Date("2026-12-03T18:00:00Z");
const TZ = "Europe/Rome";

beforeEach(async () => {
  await setWidth(375);
  mockSetupApi();
});

async function renderRow(item: ReservationItem, now: Date = NOW) {
  function Row() {
    return <ReservationRow item={item} now={now} timezone={TZ} testID="row" />;
  }
  return renderRoutesWithSession(
    { index: Row, "reservations/[code]/index": pageStub("detail") },
    "/",
  );
}

describe("ReservationRow", () => {
  it("is one button named with the time, the guest and the status", async () => {
    await renderRow(reservationItem({ startAt: "2026-12-03T19:00:00Z" }));
    const row = await screen.findByRole("button", {
      name: new RegExp(`20:00.*Mario Bianchi.*${t("reservations:status.CONFIRMED")}`),
    });
    expect(row).toBeOnTheScreen();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByTestId("row")).toBeOnTheScreen();
  });

  it("shows the time in the restaurant zone, party size, table with area and the status", async () => {
    await renderRow(reservationItem({ partySize: 4, startAt: "2026-12-03T19:00:00Z" }));
    const row = await screen.findByTestId("row");
    expect(row).toHaveTextContent("20:00", { exact: false });
    expect(row).toHaveTextContent("Mario Bianchi", { exact: false });
    expect(row).toHaveTextContent(t("reservations:row.party", { count: 4 }), { exact: false });
    expect(await within(row).findByText("T1 · Sala", { exact: false })).toBeOnTheScreen();
    expect(row).toHaveTextContent(t("reservations:status.CONFIRMED"), { exact: false });
  });

  it("shows only the area name for a counter seat", async () => {
    await renderRow(
      reservationItem({
        tables: [{ id: counterTableFixture.id, label: counterTableFixture.label }],
      }),
    );
    const row = await screen.findByTestId("row");
    expect(
      await within(row).findByText(counterAreaFixture.name, { exact: false }),
    ).toBeOnTheScreen();
    expect(row).not.toHaveTextContent(`${counterTableFixture.label} ·`, { exact: false });
  });

  it("joins several tables", async () => {
    await renderRow(
      reservationItem({
        tables: [
          { id: tableFixture.id, label: "T1" },
          { id: counterTableFixture.id, label: counterTableFixture.label },
        ],
      }),
    );
    const row = await screen.findByTestId("row");
    expect(
      await within(row).findByText(`T1 · Sala + ${counterAreaFixture.name}`, { exact: false }),
    ).toBeOnTheScreen();
  });

  it("tags a confirmed reservation more than 15 minutes past its start as late", async () => {
    // start 19:00Z, now 19:16Z
    await renderRow(
      reservationItem({ startAt: "2026-12-03T19:00:00Z" }),
      new Date("2026-12-03T19:16:00Z"),
    );
    const row = await screen.findByTestId("row");
    expect(row).toHaveTextContent(t("reservations:late"), { exact: false });
    expect(
      screen.getByRole("button", { name: new RegExp(t("reservations:late")) }),
    ).toBeOnTheScreen();
  });

  it("does not tag it exactly 15 minutes past its start", async () => {
    await renderRow(
      reservationItem({ startAt: "2026-12-03T19:00:00Z" }),
      new Date("2026-12-03T19:15:00Z"),
    );
    expect(await screen.findByTestId("row")).not.toHaveTextContent(t("reservations:late"), {
      exact: false,
    });
  });

  it("does not tag a seated reservation, however late", async () => {
    await renderRow(
      reservationItem({ status: "SEATED", startAt: "2026-12-03T19:00:00Z" }),
      new Date("2026-12-03T20:00:00Z"),
    );
    const row = await screen.findByTestId("row");
    expect(row).toHaveTextContent(t("reservations:status.SEATED"), { exact: false });
    expect(row).not.toHaveTextContent(t("reservations:late"), { exact: false });
  });

  it("shows a note icon with an accessible name when there are guest notes", async () => {
    await renderRow(reservationItem({ guestNotes: "Allergia ai crostacei" }));
    await screen.findByTestId("row");
    const label = t("reservations:row.note", { text: "Allergia ai crostacei" });
    expect(label).toContain("Allergia ai crostacei");
    expect(screen.getAllByLabelText(label).length).toBeGreaterThanOrEqual(1);
  });

  it("has no note icon without guest notes", async () => {
    await renderRow(reservationItem({ guestNotes: null }));
    await screen.findByTestId("row");
    const prefix = t("reservations:row.note", { text: "XXXX" }).replace("XXXX", "");
    expect(prefix).not.toBe("");
    expect(screen.queryByLabelText(prefix, { exact: false })).toBeNull();
  });

  it("opens /reservations/<code> when pressed", async () => {
    const { router } = await renderRow(reservationItem({ code: "K7MPQ2" }));
    await fireEvent.press(await screen.findByRole("button", { name: /Mario Bianchi/ }));
    expect(await screen.findByText("Page detail")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/reservations/K7MPQ2");
  });
});

describe("ReservationRow quick Arrivato (task 04-06 AC 3, 4)", () => {
  const arrived = () => t("reservations:row.arrived");
  // The row button's name starts with the time ("20:00, Mario Bianchi, Arrivato" when seated).
  const quick = () =>
    screen
      .queryAllByRole("button", { name: nameContaining(arrived(), "Mario") })
      .find((b) => !/^\d{1,2}:\d{2}/.test(String(b.props.accessibilityLabel))) ?? null;
  const rowButton = () =>
    screen.getByRole("button", {
      name: nameContaining("Mario Bianchi", t("reservations:status.CONFIRMED")),
    });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it.each(["CONFIRMED", "NO_SHOW"] as const)(
    "is present on a %s row at 1024 px",
    async (status) => {
      await setWidth(1024);
      await renderRow(reservationItem({ status }));
      await screen.findByTestId("row");
      expect(quick()).toBeOnTheScreen();
      expect(screen.getAllByRole("button")).toHaveLength(2);
    },
  );

  it.each<ReservationStatus>([
    "PENDING",
    "AWAITING_CARD",
    "SEATED",
    "COMPLETED",
    "REJECTED",
    "EXPIRED",
    "CANCELLED_BY_GUEST",
    "CANCELLED_BY_RESTAURANT",
  ])("is absent on a %s row at 1280 px", async (status) => {
    await setWidth(1280);
    await renderRow(reservationItem({ status }));
    await screen.findByTestId("row");
    expect(quick()).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("is absent below 1024 px and present at exactly 1024 px", async () => {
    await setWidth(1023);
    await renderRow(reservationItem());
    await screen.findByTestId("row");
    expect(quick()).toBeNull();
    await setWidth(1024);
    expect(quick()).toBeOnTheScreen();
  });

  it("is a separate target of at least 44 pt, named with the guest and not with the status", async () => {
    await setWidth(1280);
    await renderRow(reservationItem());
    await screen.findByTestId("row");
    const target = quick() as NonNullable<ReturnType<typeof quick>>;
    expect(String(target.props.accessibilityLabel)).toContain("Mario Bianchi");
    expect(target).not.toBe(rowButton());
    expect(String(target.props.accessibilityLabel)).not.toContain(
      t("reservations:status.CONFIRMED"),
    );
    // not nested in the row button: that would be a button inside a button on the web
    expect(
      within(rowButton()).queryByRole("button", { name: nameContaining(arrived()) }),
    ).toBeNull();
    const style = StyleSheet.flatten(target.props.style) ?? {};
    expect(Number(style.minHeight ?? style.height ?? 0)).toBeGreaterThanOrEqual(sizes.touchTarget);
  });

  it("one press sends one seat request with an empty body and does not navigate", async () => {
    await setWidth(1280);
    const calls = mockReservationAction();
    const { router } = await renderRow(
      reservationItem({ id: "eeeeeeee-0000-4000-8000-0000000000a9" }),
    );
    await screen.findByTestId("row");
    await fireEvent.press(quick() as NonNullable<ReturnType<typeof quick>>);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      id: "eeeeeeee-0000-4000-8000-0000000000a9",
      action: "seat",
      body: {},
    });
    await settle();
    expect(calls).toHaveLength(1);
    expect(router.getPathname()).toBe("/");
    expect(screen.queryByText("Page detail")).toBeNull();
  });

  it("a NO_SHOW row can be seated too (late arrival)", async () => {
    await setWidth(1280);
    const calls = mockReservationAction();
    await renderRow(reservationItem({ status: "NO_SHOW" }));
    await screen.findByTestId("row");
    await fireEvent.press(quick() as NonNullable<ReturnType<typeof quick>>);
    await waitFor(() => expect(calls.map((c) => c.action)).toEqual(["seat"]));
  });

  it("is disabled while the request is pending, so a second press sends nothing", async () => {
    await setWidth(1280);
    let release: () => void = () => undefined;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockReservationAction(async ({ id }) => {
      await hold;
      return reservationItem({ id, status: "SEATED" });
    });
    await renderRow(reservationItem());
    await screen.findByTestId("row");
    await fireEvent.press(quick() as NonNullable<ReturnType<typeof quick>>);
    await waitFor(() => expect(calls).toHaveLength(1));
    await waitFor(() =>
      expect(isDisabled(quick() as NonNullable<ReturnType<typeof quick>>)).toBe(true),
    );
    await fireEvent.press(quick() as NonNullable<ReturnType<typeof quick>>);
    await act(async () => release());
    await settle();
    expect(calls).toHaveLength(1);
  });

  it("is disabled offline and does nothing when pressed", async () => {
    await setWidth(1280);
    onlineManager.setOnline(false);
    const calls = mockReservationAction();
    await renderRow(reservationItem());
    await screen.findByTestId("row");
    expect(isDisabled(quick() as NonNullable<ReturnType<typeof quick>>)).toBe(true);
    await fireEvent.press(quick() as NonNullable<ReturnType<typeof quick>>);
    await settle();
    expect(calls).toHaveLength(0);
  });

  it("the row button still opens the detail at 1280 px, offline too", async () => {
    await setWidth(1280);
    onlineManager.setOnline(false);
    const calls = mockReservationAction();
    const { router } = await renderRow(reservationItem({ code: "K7MPQ2" }));
    await screen.findByTestId("row");
    await fireEvent.press(rowButton());
    expect(await screen.findByText("Page detail")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/reservations/K7MPQ2");
    expect(calls).toHaveLength(0);
  });
});

describe("ReservationRow action slot (task 04-10c)", () => {
  // The slot testID is `<row testID>-action-slot` (the screen passes `today-row-<id>`).
  it.each<ReservationStatus>(["PENDING", "COMPLETED", "SEATED"])(
    "a %s row without the quick action still has the slot at 1280 px, empty",
    async (status) => {
      await setWidth(1280);
      await renderRow(reservationItem({ status }));
      const slot = await screen.findByTestId("row-action-slot");
      expect(within(slot).queryAllByRole("button")).toHaveLength(0);
    },
  );

  it.each(["CONFIRMED", "NO_SHOW"] as const)(
    "a %s row has the quick button inside the slot at 1280 px",
    async (status) => {
      await setWidth(1280);
      await renderRow(reservationItem({ status }));
      const slot = await screen.findByTestId("row-action-slot");
      expect(
        within(slot).getByRole("button", { name: nameContaining(t("reservations:row.arrived")) }),
      ).toBeOnTheScreen();
    },
  );

  it.each<ReservationStatus>(["PENDING", "CONFIRMED"])(
    "a %s row has no slot below 1024 px",
    async (status) => {
      await setWidth(1023);
      await renderRow(reservationItem({ status }));
      await screen.findByTestId("row");
      expect(screen.queryByTestId("row-action-slot")).toBeNull();
    },
  );
});
