/**
 * Task 04-04: ReservationDetail, the content of the detail view
 * (docs/tasks/04-today-04-detail-view.md AC 3; chapter 04 Shared conventions: testIDs, i18n, Time).
 *
 * Contract of `src/features/reservations/ReservationDetail.tsx` (named export
 * `ReservationDetail`, content only, no presentation):
 *  - Props: `item: ReservationItem`, `now: Date` (for "In ritardo", `isLate(item, now)`),
 *    `timezone: string` (the restaurant zone). Same trio as `ReservationRow`; the area and table
 *    names come from `useAreas` / `useTables` (`tableLabel`).
 *  - Root `testID="reservation-detail"`. Inside it: the `StatusChip` (status label
 *    `reservations:status.<STATUS>`, plus `reservations:late` when late), the code, the guest name,
 *    the long date (`formatDate`) and `start–end` (`formatTime`, 24 h) in `timezone`, the party
 *    size, `tableLabel` ("T1 · Sala", several joined with " + "), the phone and the e-mail as
 *    links (`role="link"`; pressing opens `tel:<phone>` / `mailto:<email>` through
 *    `Linking.openURL`), the source (`reservations:source.<SOURCE>`), the guest note and the
 *    internal note.
 *  - A field that is absent (null / empty phone, e-mail, notes, no tables) renders nothing: no
 *    text, no link, no empty row.
 *  - `testID="reservation-detail-actions"` holds `ReservationActions` (task 05): the buttons of
 *    `availableActions(item.status)`, nothing for a status without actions.
 *  - An always-mounted polite live region `testID="reservation-status"`
 *    (`accessibilityLiveRegion="polite"`), empty until an action succeeds, then the text
 *    `reservations:actions.<action>.done` of the last successful action (one press or through the
 *    confirmation). It lives in `reservation-detail`, outside the actions slot.
 *  - i18n keys read here: reservations:status.*, reservations:late, reservations:source.*,
 *    reservations:detail.* (labels; tests never read their copy).
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { Linking } from "react-native";

import { i18n } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { problem } from "@/test/problem";
import { renderRoutesWithSession } from "@/test/renderRoutes";
import {
  type ReservationItem,
  mockReservationAction,
  reservationItem,
} from "@/test/reservationHandlers";
import { counterTableFixture, mockSetupApi, tableFixture } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { ReservationDetail } from "./ReservationDetail";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const TZ = "Europe/Rome";
const BEFORE = new Date("2026-12-03T17:00:00Z");

beforeEach(async () => {
  await setWidth(375);
  mockSetupApi();
});

async function renderDetail(item: ReservationItem, now: Date = BEFORE, timezone: string = TZ) {
  function Detail() {
    return <ReservationDetail item={item} now={now} timezone={timezone} />;
  }
  const view = await renderRoutesWithSession({ index: Detail }, "/");
  const root = await screen.findByTestId("reservation-detail");
  return { ...view, root };
}

const full = (overrides: Partial<ReservationItem> = {}) =>
  reservationItem({
    code: "K7MPQ2",
    status: "CONFIRMED",
    source: "WIDGET",
    partySize: 7,
    startAt: "2026-12-03T19:00:00Z", // 20:00 Rome
    endAt: "2026-12-03T20:30:00Z", // 21:30 Rome
    guest: { fullName: "Mario Bianchi", email: "mario@example.test", phone: "+390212345678" },
    guestNotes: "Allergia ai crostacei",
    internalNotes: "Cliente abituale, tavolo vicino alla finestra",
    ...overrides,
  });

describe("ReservationDetail fields (AC 3)", () => {
  it("shows code, guest, party, source, status and both notes", async () => {
    const { root } = await renderDetail(full());
    expect(within(root).getByText("K7MPQ2")).toBeOnTheScreen();
    expect(within(root).getByText("Mario Bianchi")).toBeOnTheScreen();
    expect(root).toHaveTextContent("7", { exact: false });
    expect(root).toHaveTextContent(t("reservations:source.WIDGET"), { exact: false });
    expect(within(root).getByText(t("reservations:status.CONFIRMED"))).toBeOnTheScreen();
    expect(root).toHaveTextContent("Allergia ai crostacei", { exact: false });
    expect(root).toHaveTextContent("Cliente abituale, tavolo vicino alla finestra", {
      exact: false,
    });
  });

  it.each(["WIDGET", "HOSTED_PAGE", "API", "MANAGER"] as const)(
    "labels the %s source",
    async (source) => {
      const { root } = await renderDetail(full({ source }));
      expect(root).toHaveTextContent(t(`reservations:source.${source}`), { exact: false });
    },
  );

  it.each(["PENDING", "SEATED", "NO_SHOW", "CANCELLED_BY_GUEST"] as const)(
    "shows the %s status chip",
    async (status) => {
      const { root } = await renderDetail(full({ status }));
      expect(within(root).getByText(t(`reservations:status.${status}`))).toBeOnTheScreen();
    },
  );

  it("shows 'In ritardo' when a confirmed reservation is more than 15 minutes late", async () => {
    const { root } = await renderDetail(full(), new Date("2026-12-03T19:30:00Z"));
    expect(within(root).getByText(t("reservations:late"))).toBeOnTheScreen();
  });

  it("shows no 'In ritardo' within 15 minutes of the start", async () => {
    const { root } = await renderDetail(full(), new Date("2026-12-03T19:10:00Z"));
    expect(within(root).queryByText(t("reservations:late"))).toBeNull();
  });

  it("shows the date and the start-end times in the restaurant time zone", async () => {
    const { root } = await renderDetail(full(), BEFORE, "America/New_York");
    expect(root).toHaveTextContent(
      formatDate(new Date("2026-12-03T19:00:00Z"), "America/New_York"),
      {
        exact: false,
      },
    );
    expect(root).toHaveTextContent("Giovedì", { exact: false }); // task 04-11
    expect(root).toHaveTextContent(/14:00\s*[–-]\s*15:30/, { exact: false });
    expect(root).not.toHaveTextContent("20:00", { exact: false });
  });

  it("takes the date from the restaurant zone when it differs from the UTC date", async () => {
    // 23:30Z on 3 December is 00:30 on 4 December in Rome and 18:30 on 3 December in New York.
    const item = full({ startAt: "2026-12-03T23:30:00Z", endAt: "2026-12-04T01:00:00Z" });
    const { root } = await renderDetail(item, BEFORE, "Europe/Rome");
    expect(root).toHaveTextContent(formatDate(new Date("2026-12-04T12:00:00Z"), "Europe/Rome"), {
      exact: false,
    });
    expect(root).toHaveTextContent("Venerdì", { exact: false }); // 4 December, task 04-11
    expect(root).toHaveTextContent(/00:30\s*[–-]\s*02:00/, { exact: false });
  });

  it("shows the table and its area, several tables joined, a counter by its area name", async () => {
    const { root } = await renderDetail(
      full({
        tables: [
          { id: tableFixture.id, label: "T1" },
          { id: counterTableFixture.id, label: "Omakase" },
        ],
      }),
    );
    await screen.findByText(/T1 · Sala/);
    expect(root).toHaveTextContent("T1 · Sala + Bancone omakase", { exact: false });
  });

  it("opens tel: and mailto: links", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { root } = await renderDetail(full());
    expect(within(root).getAllByRole("link")).toHaveLength(2);

    await fireEvent.press(within(root).getByText("+390212345678"));
    expect(open).toHaveBeenLastCalledWith("tel:+390212345678");
    await fireEvent.press(within(root).getByText("mario@example.test"));
    expect(open).toHaveBeenLastCalledWith("mailto:mario@example.test");
  });

  it("fills the actions slot with the buttons of the status (task 05)", async () => {
    // 19:20Z is 20 minutes after the start: No-show is allowed (task 04-12)
    const { root } = await renderDetail(
      full({ status: "CONFIRMED" }),
      new Date("2026-12-03T19:20:00Z"),
    );
    const slot = within(root).getByTestId("reservation-detail-actions");
    for (const action of ["seat", "no-show", "cancel"] as const) {
      expect(
        within(slot).getByRole("button", { name: t(`reservations:actions.${action}.label`) }),
      ).toBeOnTheScreen();
    }
    expect(within(slot).getAllByRole("button")).toHaveLength(3);
  });

  it("hides No-show before start + 15 min (task 04-12 AC 1)", async () => {
    const early = await renderDetail(full(), new Date("2026-12-03T19:14:59Z"));
    const slot = within(early.root).getByTestId("reservation-detail-actions");
    expect(within(slot).getAllByRole("button")).toHaveLength(2);
    expect(
      within(slot).queryByRole("button", { name: t("reservations:actions.no-show.label") }),
    ).toBeNull();
    expect(
      within(slot).getByRole("button", { name: t("reservations:actions.seat.label") }),
    ).toBeOnTheScreen();
  });

  it("shows No-show exactly at start + 15 min (task 04-12 AC 1)", async () => {
    const late = await renderDetail(full(), new Date("2026-12-03T19:15:00Z"));
    const slot = within(late.root).getByTestId("reservation-detail-actions");
    expect(
      within(slot).getByRole("button", { name: t("reservations:actions.no-show.label") }),
    ).toBeOnTheScreen();
    expect(within(slot).getAllByRole("button")).toHaveLength(3);
  });

  it("leaves the actions slot empty for a status without actions", async () => {
    const { root } = await renderDetail(full({ status: "COMPLETED" }));
    expect(within(root).getByTestId("reservation-detail-actions")).toBeEmptyElement();
  });
});

describe("ReservationDetail live region (task 05 AC 6)", () => {
  const region = () => screen.getByTestId("reservation-status");
  const press = async (root: ReturnType<typeof within>, action: string) =>
    fireEvent.press(root.getByRole("button", { name: t(`reservations:actions.${action}.label`) }));

  it("is a polite live region, mounted and empty before any action", async () => {
    await renderDetail(full());
    expect(region().props.accessibilityLiveRegion).toBe("polite");
    expect(region()).toBeEmptyElement();
  });

  it("is mounted for a status without actions too", async () => {
    await renderDetail(full({ status: "COMPLETED" }));
    expect(region().props.accessibilityLiveRegion).toBe("polite");
    expect(region()).toBeEmptyElement();
  });

  it("announces the result of a one-press action in the same region", async () => {
    mockReservationAction();
    const { root } = await renderDetail(full({ status: "CONFIRMED" }));
    const before = region();
    await press(within(root), "seat");
    await waitFor(() =>
      expect(region()).toHaveTextContent(t("reservations:actions.seat.done"), { exact: false }),
    );
    expect(region().props.accessibilityLiveRegion).toBe("polite");
    expect(region()).toBe(before);
  });

  it("announces the result of an action confirmed in the sheet once the sheet is closed", async () => {
    mockReservationAction();
    const { root } = await renderDetail(full({ status: "PENDING" }));
    await press(within(root), "confirm");
    const sheet = await screen.findByTestId("form-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: t("reservations:actions.confirm.confirm") }),
    );
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    expect(region()).toHaveTextContent(t("reservations:actions.confirm.done"), { exact: false });
  });

  it("announces nothing when the action fails or the confirmation is dismissed", async () => {
    mockReservationAction(() => problem(500, "INTERNAL_ERROR"));
    const { root } = await renderDetail(full({ status: "CONFIRMED" }));
    await press(within(root), "seat");
    await screen.findByTestId("reservation-form-error");
    expect(region()).toBeEmptyElement();

    await press(within(root), "cancel");
    const sheet = await screen.findByTestId("form-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: t("reservations:actionForm.cancel") }),
    );
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    expect(region()).toBeEmptyElement();
  });
});

describe("ReservationDetail absent fields (AC 3)", () => {
  const bare = () =>
    full({
      guest: { fullName: "Anna Verdi", email: null, phone: null },
      tables: [],
      guestNotes: null,
      internalNotes: null,
    });

  it("renders no link, no table, no notes and no placeholder text", async () => {
    const { root } = await renderDetail(bare());
    expect(within(root).getByText("Anna Verdi")).toBeOnTheScreen();
    expect(within(root).queryAllByRole("link")).toHaveLength(0);
    expect(root).not.toHaveTextContent("Allergia", { exact: false });
    expect(root).not.toHaveTextContent("Cliente abituale", { exact: false });
    expect(root).not.toHaveTextContent("null", { exact: false });
    expect(root).not.toHaveTextContent("undefined", { exact: false });
    expect(root).not.toHaveTextContent("Sala", { exact: false });
  });

  it("an e-mail without a phone shows one link", async () => {
    const { root } = await renderDetail(
      full({ guest: { fullName: "Anna Verdi", email: "a@example.test", phone: null } }),
    );
    expect(within(root).getAllByRole("link")).toHaveLength(1);
    expect(within(root).getByText("a@example.test")).toBeOnTheScreen();
  });

  it("a phone without an e-mail shows one link", async () => {
    const { root } = await renderDetail(
      full({ guest: { fullName: "Anna Verdi", email: null, phone: "+390212345670" } }),
    );
    expect(within(root).getAllByRole("link")).toHaveLength(1);
    expect(within(root).getByText("+390212345670")).toBeOnTheScreen();
  });

  it("an empty-string note counts as absent", async () => {
    const { root } = await renderDetail(full({ guestNotes: "", internalNotes: "" }));
    expect(root).not.toHaveTextContent("Allergia", { exact: false });
    expect(within(root).getByText("Mario Bianchi")).toBeOnTheScreen();
  });

  it("only the guest note shows just that one", async () => {
    const { root } = await renderDetail(full({ internalNotes: null }));
    expect(root).toHaveTextContent("Allergia ai crostacei", { exact: false });
    expect(root).not.toHaveTextContent("Cliente abituale", { exact: false });
  });

  it("only the internal note shows just that one", async () => {
    const { root } = await renderDetail(full({ guestNotes: null }));
    expect(root).toHaveTextContent("Cliente abituale", { exact: false });
    expect(root).not.toHaveTextContent("Allergia", { exact: false });
  });
});
