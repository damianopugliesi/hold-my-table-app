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
 */
import { fireEvent, screen, within } from "@testing-library/react-native";

import { i18n } from "@/i18n";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { type ReservationItem, reservationItem } from "@/test/reservationHandlers";
import {
  counterAreaFixture,
  counterTableFixture,
  mockSetupApi,
  tableFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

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
