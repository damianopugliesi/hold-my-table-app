/**
 * Task 04-04: ReservationDetailScreen (docs/tasks/04-today-04-detail-view.md AC 1-5; chapter 04
 * Shared conventions: server state, error mapping, testIDs). Contract: docs/api-contract/openapi.yaml
 * (`listManagerReservations`, `getTodayDashboard`), ADR 007 (FormSheet in Modal).
 *
 * Contract of `src/features/reservations/ReservationDetailScreen.tsx` (named export
 * `ReservationDetailScreen`, no props; the route `app/(app)/reservations/[code]/index.tsx` renders
 * it). Tests mount it as the route `reservations/[code]/index` next to `TodayScreen` as `index`
 * in an in-memory router, so how the real layout overlays Oggi is not tested here (frontend-dev's
 * choice, task "Mechanism").
 *  - Reads `code` from the route, `useReservationByCode(code)`. Time zone: the dashboard cache
 *    (`['dashboard','today']`), else `GET /restaurant` (`useRestaurant`). Content: `ReservationDetail`
 *    (`item`, `now`, `timezone`), container `reservation-detail`.
 *  - Presentation, below 1024 px a bottom sheet with `testID="reservation-detail-sheet"` and a
 *    scrim `reservation-detail-scrim` (pressing it closes); from 1024 px a side panel with
 *    `testID="reservation-detail-panel"`, `sizes.detailPanelWidth` wide (style `width`), no scrim
 *    test. Exactly one of the two exists. On the web it is ONE `role="dialog"` with a non-empty
 *    accessible name, containing the content; Esc (keydown on the dialog or on `document`) and the
 *    close button (named `common:sheet.close`) close it; on open focus moves into it
 *    (`.focus()` on a host element), on close `.focus()` is called on the element that was
 *    `document.activeElement` when it opened (the row that was pressed).
 *  - Close: `router.back()` when there is history, otherwise `router.replace('/')`.
 *  - States, inside the same sheet / panel with the close button: loading `LoadingState`;
 *    `data === null` or a 404 -> container `reservation-not-found` with ONE `role="link"` to
 *    Oggi (`/`); other failure -> `ErrorState` (`common:state.error`, trace id, Riprova refetches);
 *    offline -> `OfflineBanner` (`common:state.offline`) above the cached item.
 *  - Task 04-05 (actions, see the describe blocks at the end): `ReservationDetail` mounts the
 *    actions; an optimistic status change shows in the chip before the response and in Oggi after
 *    closing; errors and rollback follow the chapter Error mapping; with the confirmation open on
 *    the web, Esc closes ONLY the confirmation (the detail's own Esc listener must not close the
 *    detail), and focus returns to the action button that opened it.
 *  - i18n keys read here: common:sheet.close, common:state.{loading,error,retry,traceId,offline};
 *    reservations:detail.*, reservations:errors.NOT_FOUND (tests never read their copy).
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse, http } from "msw";
import { Platform, StyleSheet } from "react-native";

import { i18n } from "@/i18n";
import { settle } from "@/test/act";
import { spyOnFocus } from "@/test/focusSpy";
import { problem } from "@/test/problem";
import { renderRoutesWithSession } from "@/test/renderRoutes";
import {
  ACTION_TARGET_STATUS,
  type ReservationItem,
  RESERVATION_ID,
  RESERVATION_URLS,
  dashboardBody,
  mockDashboard,
  mockReservationAction,
  mockReservationSearch,
  reservationItem,
} from "@/test/reservationHandlers";
import { server } from "@/test/server";
import { mockSetupApi, restaurantFixture, tableFixture } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";
import { sizes } from "@/theme";

import { TodayScreen } from "../today/TodayScreen";
import { ReservationDetailScreen } from "./ReservationDetailScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const CODE = "K7MPQ2";
const globals = globalThis as unknown as Record<string, unknown>;

// 19:00Z = 20:00 in Rome, 14:00 in New York, 04:00 (next day) in Tokyo.
const item = reservationItem({
  id: RESERVATION_ID,
  code: CODE,
  partySize: 5,
  startAt: "2026-12-03T19:00:00Z",
  endAt: "2026-12-03T20:30:00Z",
  guest: { fullName: "Mario Bianchi", email: "mario@example.test", phone: "+390212345678" },
  tables: [{ id: tableFixture.id, label: "T1" }],
  guestNotes: "Allergia ai crostacei",
  internalNotes: "Cliente abituale",
});
const other = reservationItem({
  id: "eeeeeeee-0000-4000-8000-000000000002",
  code: "K7MPQ3",
  guest: { fullName: "Altro Cliente", email: null, phone: null },
});

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-03T18:10:00Z"));
  await setWidth(375);
  mockSetupApi();
  mockDashboard(dashboardBody({}, [item]));
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

const routes = { index: TodayScreen, "reservations/[code]/index": ReservationDetailScreen };

const openFromToday = async () => {
  const view = await renderRoutesWithSession(routes, "/");
  await fireEvent.press(await screen.findByTestId(`today-row-${item.id}`));
  await screen.findByTestId("reservation-detail");
  return view;
};
const loadDirect = (code = CODE) => renderRoutesWithSession(routes, `/reservations/${code}`);
const found = () => mockReservationSearch(() => ({ items: [other, item] }));
const closeButton = () => screen.getByRole("button", { name: t("common:sheet.close") });

describe("ReservationDetailScreen requests (AC 1)", () => {
  it("opened from an Oggi row makes no GET /reservations", async () => {
    const search = found();
    await openFromToday();
    expect(screen.getByTestId("reservation-detail")).toHaveTextContent("Mario Bianchi", {
      exact: false,
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });
    expect(search.calls).toBe(0);
  });

  it("a direct load makes exactly one GET /reservations?q=<code> and keeps only the exact code", async () => {
    const search = found();
    await loadDirect();
    const detail = await screen.findByTestId("reservation-detail");
    expect(detail).toHaveTextContent("Mario Bianchi", { exact: false });
    expect(detail).not.toHaveTextContent("Altro Cliente", { exact: false });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });
    expect(search.queries).toEqual([CODE]);
  });

  it("shows a loading state while the code is being fetched", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(RESERVATION_URLS.search, async () => {
        await gate;
        return HttpResponse.json({ items: [item] });
      }),
    );
    await loadDirect();
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-detail")).toBeNull();
    await act(async () => release());
    await screen.findByTestId("reservation-detail");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("uses the dashboard time zone when opened from Oggi", async () => {
    mockDashboard(dashboardBody({ timezone: "Asia/Tokyo" }, [item]));
    await openFromToday();
    expect(screen.getByTestId("reservation-detail")).toHaveTextContent(/04:00\s*[–-]\s*05:30/, {
      exact: false,
    });
  });

  it("reads the time zone from GET /restaurant on a direct load", async () => {
    const api = mockSetupApi({
      restaurant: { ...restaurantFixture, timezone: "America/New_York" },
    });
    found();
    await loadDirect();
    const detail = await screen.findByTestId("reservation-detail");
    await waitFor(() => expect(detail).toHaveTextContent(/14:00\s*[–-]\s*15:30/, { exact: false }));
    expect(api.requestsTo("GET", "/restaurant").length).toBeGreaterThanOrEqual(1);
  });

  it("shows the table and area names (GET /areas, GET /tables)", async () => {
    found();
    await loadDirect();
    expect(await screen.findByText(/T1 · Sala/)).toBeOnTheScreen();
  });
});

describe("ReservationDetailScreen states (AC 4)", () => {
  it("an unknown code shows the not-found state with a link to Oggi", async () => {
    const search = mockReservationSearch(() => ({ items: [] }));
    await loadDirect("ZZZZZZ");
    const notFound = await screen.findByTestId("reservation-not-found");
    expect(screen.queryByTestId("reservation-detail")).toBeNull();
    expect(search.queries).toEqual(["ZZZZZZ"]);

    await fireEvent.press(within(notFound).getByRole("link"));
    expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-not-found")).toBeNull();
  });

  it("a search hit with another code does not count as found", async () => {
    mockReservationSearch(() => ({ items: [other] }));
    await loadDirect(CODE);
    expect(await screen.findByTestId("reservation-not-found")).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-detail")).toBeNull();
  });

  it("a 404 NOT_FOUND shows the not-found state, not the error state", async () => {
    mockReservationSearch(() => problem(404, "NOT_FOUND"));
    await loadDirect();
    expect(await screen.findByTestId("reservation-not-found")).toBeOnTheScreen();
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("the not-found state can be closed", async () => {
    mockReservationSearch(() => ({ items: [] }));
    await loadDirect("ZZZZZZ");
    await screen.findByTestId("reservation-not-found");
    await fireEvent.press(closeButton());
    expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
  });

  it("a 5xx shows the error with the trace id and Riprova refetches", async () => {
    const search = mockReservationSearch((_q, n) =>
      n === 1 ? problem(500, "INTERNAL_ERROR") : { items: [item] },
    );
    await loadDirect();
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(screen.getByText(/t-1/)).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-detail")).toBeNull();
    expect(screen.queryByTestId("reservation-not-found")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
    await waitFor(() => expect(search.calls).toBe(2));
    expect(await screen.findByTestId("reservation-detail")).toBeOnTheScreen();
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("the error state can be closed", async () => {
    mockReservationSearch(() => problem(500, "INTERNAL_ERROR"));
    await loadDirect();
    await screen.findByText(t("common:state.error"));
    await fireEvent.press(closeButton());
    expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
  });

  it("offline shows the banner and keeps the cached item", async () => {
    found();
    await openFromToday();
    expect(screen.queryByText(t("common:state.offline"))).toBeNull();

    await act(async () => onlineManager.setOnline(false));
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.getByTestId("reservation-detail")).toHaveTextContent("Mario Bianchi", {
      exact: false,
    });
    expect(screen.queryByText(t("common:state.error"))).toBeNull();

    await act(async () => onlineManager.setOnline(true));
    await waitFor(() => expect(screen.queryByText(t("common:state.offline"))).toBeNull());
  });
});

describe("ReservationDetailScreen closing (AC 2, 5)", () => {
  it("after a direct load the close button lands on /", async () => {
    found();
    await loadDirect();
    await screen.findByTestId("reservation-detail");
    await fireEvent.press(closeButton());
    expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-detail")).toBeNull();
  });

  it("opened from Oggi, the close button goes back to Oggi", async () => {
    await openFromToday();
    await fireEvent.press(closeButton());
    expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-detail")).toBeNull();
  });

  it("the scrim of the bottom sheet closes it", async () => {
    await openFromToday();
    await fireEvent.press(screen.getByTestId("reservation-detail-scrim"));
    expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
  });

  it("pressing inside the content does not close it", async () => {
    await openFromToday();
    await fireEvent.press(screen.getByTestId("reservation-detail"));
    expect(screen.getByTestId("reservation-detail")).toBeOnTheScreen();
  });
});

describe("ReservationDetailScreen presentation", () => {
  it("is a bottom sheet below 1024 px", async () => {
    await setWidth(375);
    await openFromToday();
    expect(screen.getByTestId("reservation-detail-sheet")).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-detail-panel")).toBeNull();
  });

  it("is a side panel of sizes.detailPanelWidth from 1024 px", async () => {
    await setWidth(1280);
    await openFromToday();
    const panel = screen.getByTestId("reservation-detail-panel");
    expect(StyleSheet.flatten(panel.props.style)).toMatchObject({ width: sizes.detailPanelWidth });
    expect(screen.queryByTestId("reservation-detail-sheet")).toBeNull();
    expect(within(panel).getByTestId("reservation-detail")).toBeOnTheScreen();
  });

  it("switches between sheet and panel when the window is resized", async () => {
    await setWidth(375);
    await openFromToday();
    await setWidth(1280);
    expect(await screen.findByTestId("reservation-detail-panel")).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-detail-sheet")).toBeNull();
    expect(screen.getByTestId("reservation-detail")).toBeOnTheScreen();
  });
});

describe("ReservationDetailScreen on the web (AC 2)", () => {
  let doc: EventTarget & { activeElement: { focus: jest.Mock } | null };

  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", "web");
    doc = Object.assign(new EventTarget(), { activeElement: { focus: jest.fn() } });
    globals.document = doc;
    globals.window = doc;
  });
  afterEach(async () => {
    // The session provider cleans up on `document`: unmount before it goes away.
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  async function pressEscape() {
    await fireEvent(screen.getByRole("dialog"), "keyDown", {
      nativeEvent: { key: "Escape" },
      key: "Escape",
    });
    await act(async () => {
      doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
    });
  }

  describe.each([375, 1280])("at %i px", (width) => {
    beforeEach(async () => {
      await setWidth(width);
    });

    it("is one dialog with a name, holding the content", async () => {
      await openFromToday();
      const dialogs = screen.queryAllByRole("dialog", { includeHiddenElements: true });
      expect(dialogs).toHaveLength(1);
      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveAccessibleName();
      expect(within(dialog).getByTestId("reservation-detail")).toBeOnTheScreen();
      const props = dialog.props as Record<string, unknown>;
      expect(props["aria-modal"] === true || props.accessibilityViewIsModal === true).toBe(true);
    });

    it("Esc closes it and lands back on Oggi", async () => {
      await openFromToday();
      await pressEscape();
      expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("the close button closes it", async () => {
      await openFromToday();
      await fireEvent.press(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: t("common:sheet.close"),
        }),
      );
      expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
    });

    it("Esc after a direct load lands on /", async () => {
      found();
      await loadDirect();
      await screen.findByTestId("reservation-detail");
      await pressEscape();
      expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
    });

    it("a key other than Esc does not close it", async () => {
      await openFromToday();
      await fireEvent(screen.getByRole("dialog"), "keyDown", {
        nativeEvent: { key: "a" },
        key: "a",
      });
      await act(async () => {
        doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "a" }));
      });
      expect(screen.getByTestId("reservation-detail")).toBeOnTheScreen();
    });

    it("the not-found state is a named dialog too", async () => {
      mockReservationSearch(() => ({ items: [] }));
      await loadDirect("ZZZZZZ");
      const notFound = await screen.findByTestId("reservation-not-found");
      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveAccessibleName();
      expect(within(dialog).getByTestId("reservation-not-found")).toBe(notFound);
    });

    it("moves focus in on open and back to the opener on close", async () => {
      const focus = await spyOnFocus();
      const opener = { focus: jest.fn() };
      doc.activeElement = opener;
      await openFromToday();
      expect(focus.focused().length).toBeGreaterThan(0);
      expect(opener.focus).not.toHaveBeenCalled();

      // The element focused inside the dialog must not be mistaken for the opener.
      doc.activeElement = { focus: jest.fn() };
      await pressEscape();
      await screen.findByTestId("today-screen");
      expect(opener.focus).toHaveBeenCalled();
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Task 04-05: actions in the detail, opened from Oggi (the cache is seeded from the dashboard).

const actionLabel = (action: string) => t(`reservations:actions.${action}.label`);
const actionConfirm = (action: string) => t(`reservations:actions.${action}.confirm`);
const statusLabel = (status: string) => t(`reservations:status.${status}`);
const actionsSlot = () => screen.getByTestId("reservation-detail-actions");
const actionButton = (action: string) =>
  within(actionsSlot()).getByRole("button", { name: actionLabel(action) });
// A confirmation sheet hides the detail behind it from the queries, but it is still mounted.
const hidden = { includeHiddenElements: true } as const;
const chip = (status: string) =>
  within(screen.getByTestId("reservation-detail", hidden)).queryByText(statusLabel(status), hidden);
const gate = () => {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};
const sheet = () => screen.getByTestId("form-sheet");

/** A backend that remembers the status: the dashboard and the search follow the actions. */
function backend(initial: ReservationItem) {
  let current = initial;
  const dashboard = mockDashboard(() => dashboardBody({}, [current]));
  const search = mockReservationSearch(() => ({ items: [current] }));
  const apply = (status: ReservationItem["status"]) => {
    current = { ...current, status };
    return current;
  };
  return { dashboard, search, apply, set: (i: ReservationItem) => (current = i) };
}

describe("ReservationDetailScreen actions (04-05 AC 1)", () => {
  it("shows the buttons of the status of the opened reservation", async () => {
    await openFromToday();
    expect(within(actionsSlot()).getAllByRole("button")).toHaveLength(3);
    for (const action of ["seat", "no-show", "cancel"]) {
      expect(actionButton(action)).toBeOnTheScreen();
    }
  });

  it("shows them after a direct load too", async () => {
    found();
    await loadDirect();
    await screen.findByTestId("reservation-detail");
    expect(within(actionsSlot()).getAllByRole("button")).toHaveLength(3);
  });
});

describe("ReservationDetailScreen optimistic update (04-05 AC 3, 6)", () => {
  it("one-press seat: the chip changes before the response, the live region announces it after", async () => {
    const be = backend(item);
    const hold = gate();
    const calls = mockReservationAction(async ({ action }) => {
      await hold.promise;
      return be.apply(ACTION_TARGET_STATUS[action]);
    });
    await openFromToday();
    expect(chip("CONFIRMED")).toBeOnTheScreen();

    await fireEvent.press(actionButton("seat"));
    await waitFor(() => expect(chip("SEATED")).toBeOnTheScreen());
    expect(chip("CONFIRMED")).toBeNull();
    expect(calls).toHaveLength(1);
    expect(screen.getByTestId("reservation-status")).toBeEmptyElement();

    await act(async () => hold.release());
    await waitFor(() =>
      expect(screen.getByTestId("reservation-status")).toHaveTextContent(
        t("reservations:actions.seat.done"),
        { exact: false },
      ),
    );
    expect(chip("SEATED")).toBeOnTheScreen();
    // the buttons follow the new status
    await waitFor(() => expect(within(actionsSlot()).getAllByRole("button")).toHaveLength(2));
    expect(actionButton("complete")).toBeOnTheScreen();
    expect(actionButton("unseat")).toBeOnTheScreen();
  });

  it("through the confirmation: the chip changes before the response, the sheet closes on success", async () => {
    const pending = { ...item, status: "PENDING" as const };
    const be = backend(pending);
    const hold = gate();
    const calls = mockReservationAction(async ({ action }) => {
      await hold.promise;
      return be.apply(ACTION_TARGET_STATUS[action]);
    });
    await openFromToday();
    expect(chip("PENDING")).toBeOnTheScreen();

    await fireEvent.press(actionButton("confirm"));
    await screen.findByTestId("form-sheet");
    await fireEvent.changeText(
      within(sheet()).getByLabelText(t("reservations:actionForm.reason")),
      "Benvenuto",
    );
    await fireEvent(
      within(sheet()).getByLabelText(t("reservations:actionForm.notifyGuest")),
      "valueChange",
      false,
    );
    await fireEvent.press(within(sheet()).getByRole("button", { name: actionConfirm("confirm") }));

    await waitFor(() => expect(chip("CONFIRMED")).toBeOnTheScreen());
    expect(chip("PENDING")).toBeNull();
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen(); // not closed before the answer

    await act(async () => hold.release());
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ id: item.id, action: "confirm" });
    expect(calls[0].body).toEqual({ reason: "Benvenuto", notifyGuest: false });
    expect(chip("CONFIRMED")).toBeOnTheScreen();
    expect(screen.getByTestId("reservation-status")).toHaveTextContent(
      t("reservations:actions.confirm.done"),
      { exact: false },
    );
  });

  it("after success the item is fetched again and the dashboard is stale: Oggi loads it when shown again", async () => {
    // The test router unmounts Oggi behind the detail (in the app it stays mounted), so the
    // dashboard refetch is asserted when Oggi comes back, not while only the detail is mounted.
    const be = backend(item);
    mockReservationAction(({ action }) => be.apply(ACTION_TARGET_STATUS[action]));
    await openFromToday();
    const dashboardBefore = be.dashboard.n;
    await fireEvent.press(actionButton("seat"));
    await waitFor(() => expect(be.search.calls).toBeGreaterThanOrEqual(1));
    await waitFor(() =>
      expect(screen.getByTestId("reservation-status")).toHaveTextContent(
        t("reservations:actions.seat.done"),
        { exact: false },
      ),
    );
    await fireEvent.press(closeButton());
    await screen.findByTestId(`today-row-${item.id}`);
    await waitFor(() => expect(be.dashboard.n).toBeGreaterThan(dashboardBefore));
    await waitFor(() => expect(be.search.calls).toBeGreaterThanOrEqual(1));
  });

  it("Oggi shows the new status and counters when the detail is closed, no reload", async () => {
    const be = backend(item);
    mockReservationAction(({ action }) => be.apply(ACTION_TARGET_STATUS[action]));
    await openFromToday();
    await fireEvent.press(actionButton("seat"));
    await waitFor(() =>
      expect(screen.getByTestId("reservation-status")).toHaveTextContent(
        t("reservations:actions.seat.done"),
        { exact: false },
      ),
    );
    await fireEvent.press(closeButton());
    const row = await screen.findByTestId(`today-row-${item.id}`);
    expect(within(row).getByText(statusLabel("SEATED"))).toBeOnTheScreen();
    expect(within(row).queryByText(statusLabel("CONFIRMED"))).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId("today-kpi-seated")).toHaveTextContent("1", { exact: false }),
    );
  });

  it("a PENDING request: the pending counter of Oggi goes down after confirm", async () => {
    const pending = { ...item, status: "PENDING" as const };
    const be = backend(pending);
    mockReservationAction(({ action }) => be.apply(ACTION_TARGET_STATUS[action]));
    await openFromToday();
    await fireEvent.press(actionButton("confirm"));
    await fireEvent.press(
      within(await screen.findByTestId("form-sheet")).getByRole("button", {
        name: actionConfirm("confirm"),
      }),
    );
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    await fireEvent.press(closeButton());
    const kpi = await screen.findByTestId("today-kpi-pending");
    await waitFor(() => expect(kpi).toHaveTextContent("0", { exact: false }));
    expect(
      within(screen.getByTestId(`today-row-${item.id}`)).getByText(statusLabel("CONFIRMED")),
    ).toBeOnTheScreen();
  });
});

describe("ReservationDetailScreen action errors (04-05 AC 3, Error mapping)", () => {
  it("409 on a one-press action: rolls back, alert, refetches and follows the refetched status", async () => {
    const be = backend(item);
    mockReservationAction(() => {
      // somebody else seated the guest in the meantime
      be.set({ ...item, status: "SEATED" });
      return problem(409, "INVALID_STATE_TRANSITION");
    });
    await openFromToday();
    const dashboardBefore = be.dashboard.n;
    await fireEvent.press(actionButton("seat"));

    const alert = await screen.findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:errors.INVALID_STATE_TRANSITION"), {
      exact: false,
    });
    expect(screen.getByTestId("reservation-status")).toBeEmptyElement();
    await waitFor(() => expect(be.search.calls).toBeGreaterThanOrEqual(1));
    // the refetched item is SEATED: the chip and the buttons follow it
    await waitFor(() => expect(chip("SEATED")).toBeOnTheScreen());
    await waitFor(() => expect(within(actionsSlot()).queryAllByRole("button")).toHaveLength(2));
    expect(actionButton("complete")).toBeOnTheScreen();
    expect(within(actionsSlot()).queryByRole("button", { name: actionLabel("seat") })).toBeNull();
    // Oggi (unmounted by the test router) loads the invalidated dashboard when it is shown again
    await fireEvent.press(closeButton());
    const row = await screen.findByTestId(`today-row-${item.id}`);
    await waitFor(() => expect(be.dashboard.n).toBeGreaterThan(dashboardBefore));
    await waitFor(() => expect(within(row).getByText(statusLabel("SEATED"))).toBeOnTheScreen());
  });

  it("409 when the item did not change: the chip is back on the old status", async () => {
    backend(item);
    const hold = gate();
    mockReservationAction(async () => {
      await hold.promise;
      return problem(409, "INVALID_STATE_TRANSITION");
    });
    await openFromToday();
    await fireEvent.press(actionButton("seat"));
    await waitFor(() => expect(chip("SEATED")).toBeOnTheScreen());
    await act(async () => hold.release());
    await screen.findByTestId("reservation-form-error");
    await waitFor(() => expect(chip("CONFIRMED")).toBeOnTheScreen());
    expect(chip("SEATED")).toBeNull();
  });

  it("409 through the confirmation: the alert is in the open sheet, the chip is rolled back", async () => {
    const pending = { ...item, status: "PENDING" as const };
    const be = backend(pending);
    mockReservationAction(() => {
      be.set({ ...item, status: "REJECTED" });
      return problem(409, "INVALID_STATE_TRANSITION");
    });
    await openFromToday();
    await fireEvent.press(actionButton("confirm"));
    await screen.findByTestId("form-sheet");
    await fireEvent.press(within(sheet()).getByRole("button", { name: actionConfirm("confirm") }));
    const alert = await within(sheet()).findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:errors.INVALID_STATE_TRANSITION"), {
      exact: false,
    });
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
    expect(chip("CONFIRMED")).toBeNull();
    await waitFor(() => expect(be.search.calls).toBeGreaterThanOrEqual(1));
  });

  it("404 on the action: the detail shows its not-found state and the sheet is gone", async () => {
    backend(item);
    mockReservationSearch(() => ({ items: [] }));
    mockReservationAction(() => problem(404, "NOT_FOUND"));
    await openFromToday();
    await fireEvent.press(actionButton("cancel"));
    await screen.findByTestId("form-sheet");
    await fireEvent.press(within(sheet()).getByRole("button", { name: actionConfirm("cancel") }));
    expect(await screen.findByTestId("reservation-not-found")).toBeOnTheScreen();
    expect(screen.queryByTestId("form-sheet")).toBeNull();
    expect(screen.queryByTestId("reservation-detail")).toBeNull();
    expect(within(screen.getByTestId("reservation-not-found")).getByRole("link")).toBeOnTheScreen();
  });

  it("404 on a one-press action: the same not-found state", async () => {
    backend(item);
    mockReservationSearch(() => ({ items: [] }));
    mockReservationAction(() => problem(404, "NOT_FOUND"));
    await openFromToday();
    await fireEvent.press(actionButton("seat"));
    expect(await screen.findByTestId("reservation-not-found")).toBeOnTheScreen();
  });

  it("400 on `reason` through the confirmation: the field is invalid, the chip is rolled back", async () => {
    backend(item);
    mockReservationAction(() =>
      problem(400, "VALIDATION_ERROR", { errors: [{ field: "reason", message: "Too long" }] }),
    );
    await openFromToday();
    await fireEvent.press(actionButton("cancel"));
    await screen.findByTestId("form-sheet");
    await fireEvent.changeText(
      within(sheet()).getByLabelText(t("reservations:actionForm.reason")),
      "Motivo",
    );
    await fireEvent.press(within(sheet()).getByRole("button", { name: actionConfirm("cancel") }));
    expect(await within(sheet()).findByText("Too long")).toBeOnTheScreen();
    expect(
      within(sheet()).getByLabelText(t("reservations:actionForm.reason")).props["aria-invalid"],
    ).toBe(true);
    await waitFor(() => expect(chip("CONFIRMED")).toBeOnTheScreen());
    expect(chip("CANCELLED_BY_RESTAURANT")).toBeNull();
  });

  it("403: rolls back, shows the common message and fetches /me again", async () => {
    backend(item);
    mockReservationAction(() => problem(403, "FORBIDDEN"));
    const { client, meCalls } = await openFromToday();
    // `['me']` is not observed here: seed it, then it is either refetched or marked invalidated.
    client.setQueryData(["me"], { seeded: true });
    const before = meCalls.n;
    await fireEvent.press(actionButton("seat"));
    const alert = await screen.findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.FORBIDDEN"), { exact: false });
    await waitFor(() =>
      expect(client.getQueryState(["me"])?.isInvalidated === true || meCalls.n > before).toBe(true),
    );
    await waitFor(() => expect(chip("CONFIRMED")).toBeOnTheScreen());
  });

  it("5xx: rolls back and shows the alert with the trace id", async () => {
    backend(item);
    mockReservationAction(() => problem(500, "INTERNAL_ERROR"));
    await openFromToday();
    await fireEvent.press(actionButton("seat"));
    const alert = await screen.findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent("t-1", { exact: false });
    await waitFor(() => expect(chip("CONFIRMED")).toBeOnTheScreen());
    expect(chip("SEATED")).toBeNull();
    expect(screen.getByTestId("reservation-detail")).toBeOnTheScreen();
  });

  it("a network error: rolls back and shows the offline banner, the detail stays", async () => {
    backend(item);
    mockReservationAction(() => HttpResponse.error());
    await openFromToday();
    await fireEvent.press(actionButton("seat"));
    expect((await screen.findAllByText(t("common:state.offline"))).length).toBeGreaterThanOrEqual(
      1,
    );
    await waitFor(() => expect(chip("CONFIRMED")).toBeOnTheScreen());
    expect(chip("SEATED")).toBeNull();
    expect(screen.getByTestId("reservation-detail")).toBeOnTheScreen();
    expect(screen.queryByTestId("reservation-not-found")).toBeNull();
  });

  it("after a failure the same action can be pressed again and succeeds", async () => {
    const be = backend(item);
    const calls = mockReservationAction((_c, n) =>
      n === 1 ? problem(500, "INTERNAL_ERROR") : be.apply("SEATED"),
    );
    await openFromToday();
    await fireEvent.press(actionButton("seat"));
    await screen.findByTestId("reservation-form-error");
    await fireEvent.press(actionButton("seat"));
    await waitFor(() =>
      expect(screen.getByTestId("reservation-status")).toHaveTextContent(
        t("reservations:actions.seat.done"),
        { exact: false },
      ),
    );
    expect(calls).toHaveLength(2);
  });
});

describe("ReservationDetailScreen offline and double press (04-05 AC 4, 5)", () => {
  it("offline: every action is disabled, the banner and the reason are shown, nothing is sent", async () => {
    backend(item);
    const calls = mockReservationAction();
    await openFromToday();
    await act(async () => onlineManager.setOnline(false));
    expect(await screen.findAllByText(t("common:state.offline"))).not.toHaveLength(0);
    for (const action of ["seat", "no-show", "cancel"]) {
      expect(actionButton(action).props.accessibilityState).toMatchObject({ disabled: true });
    }
    expect(within(actionsSlot()).getByText(t("reservations:actions.offline"))).toBeOnTheScreen();
    await fireEvent.press(actionButton("seat"));
    await fireEvent.press(actionButton("cancel"));
    await settle(20);
    expect(calls).toHaveLength(0);
    expect(screen.queryByTestId("form-sheet")).toBeNull();

    await act(async () => onlineManager.setOnline(true));
    await waitFor(() =>
      expect(actionButton("seat").props.accessibilityState).not.toMatchObject({ disabled: true }),
    );
  });

  it("a double press on a one-press action sends one request and disables the buttons meanwhile", async () => {
    const be = backend(item);
    const hold = gate();
    const calls = mockReservationAction(async () => {
      await hold.promise;
      return be.apply("SEATED");
    });
    await openFromToday();
    await fireEvent.press(actionButton("seat"));
    await waitFor(() =>
      expect(actionButton("seat").props.accessibilityState).toMatchObject({ disabled: true }),
    );
    expect(actionButton("cancel").props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(actionButton("seat"));
    await fireEvent.press(actionButton("cancel"));
    await act(async () => hold.release());
    await waitFor(() =>
      expect(screen.getByTestId("reservation-status")).toHaveTextContent(
        t("reservations:actions.seat.done"),
        { exact: false },
      ),
    );
    await settle(20);
    expect(calls).toHaveLength(1);
    expect(screen.queryByTestId("form-sheet")).toBeNull();
  });
});

describe("ReservationDetailScreen confirmation on the web (04-05 AC 7)", () => {
  let doc: EventTarget & { activeElement: { focus: jest.Mock } | null };

  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", "web");
    doc = Object.assign(new EventTarget(), { activeElement: { focus: jest.fn() } });
    globals.document = doc;
    globals.window = doc;
  });
  afterEach(async () => {
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  const pressEscape = () =>
    act(async () => {
      doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
    });

  describe.each([375, 1280])("at %i px", (width) => {
    beforeEach(async () => {
      await setWidth(width);
    });

    it("the confirmation is a named dialog; Esc closes it only, the detail stays", async () => {
      const calls = mockReservationAction();
      await openFromToday();
      await fireEvent.press(actionButton("cancel"));
      const title = t("reservations:actions.cancel.title");
      const dialog = await screen.findByRole("dialog", { name: title });
      expect(dialog).toBeOnTheScreen();
      const props = dialog.props as Record<string, unknown>;
      expect(props["aria-modal"] === true || props.accessibilityViewIsModal === true).toBe(true);

      await pressEscape();
      await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
      expect(screen.getByTestId("reservation-detail")).toBeOnTheScreen();
      expect(screen.queryByTestId("today-screen")).toBeNull();
      expect(actionButton("cancel")).toBeOnTheScreen();
      await settle(20);
      expect(calls).toHaveLength(0);
    });

    it("focus returns to the element that opened the confirmation, the detail's opener is untouched", async () => {
      await openFromToday();
      const detailOpener = doc.activeElement;
      const trigger = { focus: jest.fn() };
      doc.activeElement = trigger; // the action button has the focus when it is pressed
      await fireEvent.press(actionButton("cancel"));
      await screen.findByTestId("form-sheet");
      expect(trigger.focus).not.toHaveBeenCalled();

      doc.activeElement = { focus: jest.fn() }; // the focus moved into the sheet
      await pressEscape();
      await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
      expect(trigger.focus).toHaveBeenCalled();
      expect(detailOpener?.focus).not.toHaveBeenCalled();
    });

    it("a second Esc, with no confirmation open, closes the detail", async () => {
      await openFromToday();
      await fireEvent.press(actionButton("cancel"));
      await screen.findByTestId("form-sheet");
      await pressEscape();
      await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
      await pressEscape();
      expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
    });

    it("Esc after a failed confirmation also closes only the confirmation", async () => {
      mockReservationAction(() => problem(500, "INTERNAL_ERROR"));
      await openFromToday();
      await fireEvent.press(actionButton("cancel"));
      await screen.findByTestId("form-sheet");
      await fireEvent.press(within(sheet()).getByRole("button", { name: actionConfirm("cancel") }));
      await within(sheet()).findByTestId("reservation-form-error");
      await pressEscape();
      await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
      expect(screen.getByTestId("reservation-detail")).toBeOnTheScreen();
      await waitFor(() => expect(chip("CONFIRMED")).toBeOnTheScreen());
    });
  });
});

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

describe("ReservationDetailScreen Esc typed in the confirmation's reason field (web, task 04-09)", () => {
  let web: ReturnType<typeof installWebDocument>;

  beforeEach(() => {
    web = installWebDocument();
  });
  afterEach(async () => {
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  describe.each([375, 1280])("at %i px", (width) => {
    beforeEach(async () => {
      await setWidth(width);
    });

    it("one Esc closes only the confirmation, the detail stays; the next Esc closes the detail", async () => {
      const calls = mockReservationAction();
      await openFromToday();
      await fireEvent.press(actionButton("cancel"));
      await screen.findByTestId("form-sheet");
      const reason = () => within(sheet()).getByLabelText(t("reservations:actionForm.reason"));
      await fireEvent.changeText(reason(), "Meglio di no");

      await web.escapeInField(reason());
      await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
      expect(screen.getByTestId("reservation-detail")).toBeOnTheScreen();
      expect(screen.queryByTestId("today-screen")).toBeNull();
      expect(actionButton("cancel")).toBeOnTheScreen();
      await settle(20);
      expect(calls).toHaveLength(0);

      await act(async () => {
        web.doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
      });
      expect(await screen.findByTestId("today-screen")).toBeOnTheScreen();
    });
  });
});
