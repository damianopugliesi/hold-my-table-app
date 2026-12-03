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
 *  - i18n keys read here: common:sheet.close, common:state.{loading,error,retry,traceId,offline};
 *    reservations:detail.*, reservations:errors.NOT_FOUND (tests never read their copy).
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse, http } from "msw";
import { Platform, StyleSheet } from "react-native";

import { i18n } from "@/i18n";
import { spyOnFocus } from "@/test/focusSpy";
import { problem } from "@/test/problem";
import { renderRoutesWithSession } from "@/test/renderRoutes";
import {
  RESERVATION_ID,
  RESERVATION_URLS,
  dashboardBody,
  mockDashboard,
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
