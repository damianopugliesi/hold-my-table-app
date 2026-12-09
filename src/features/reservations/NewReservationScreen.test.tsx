/**
 * Task 05-04: NewReservationScreen (docs/tasks/05-new-reservation-04-form-screen.md AC 1-3, 7, 8;
 * chapter 05 Shared conventions: Server state, Presentation, testIDs).
 *
 * Assumed API of `./NewReservationScreen` (named export `NewReservationScreen`, no props; the route
 * `app/(app)/reservations/new.tsx` renders it). Tests mount it as the route `reservations/new` next
 * to `reservations/[code]/index` (`ReservationDetailScreen`) and an `index` (a page stub, or
 * `TodayScreen` for AC 3) in an in-memory router, so how the real layout overlays Oggi is not
 * tested here (it is in e2e/newReservation.spec.ts).
 *  - Lookups: `useShifts`, `useAreas`, `useTables`, `useRestaurant`. While one is pending
 *    `LoadingState` (`progressbar`); when one fails `ErrorState` (`common:state.error`, button
 *    `common:state.retry` refetches); no form until all four are there. Offline: `OfflineBanner`
 *    (`common:state.offline`). The form gets `timezone` / `defaultLocale` from `GET /restaurant`.
 *  - < 1024 px: container `new-reservation-screen` with a header named `new.title` (role header)
 *    and a back button (`new.back`); no `new-reservation-dialog`. >= 1024 px: ONE `role="dialog"`
 *    with a name, testID `new-reservation-dialog`, holding the form, with "Annulla" (`new.cancel`)
 *    and the submit in its footer; no `new-reservation-screen`. Esc (document keydown, as the
 *    detail), Annulla and the back button close; focus moves in on open and goes back to the
 *    element focused before it opened. The scrim (`new-reservation-scrim`, as the detail's) closes it;
 *    the form is untouched, so no unsaved guard (task 06).
 *  - Close: `router.back()` when it can go back, else `router.replace('/')`.
 *  - On save: `router.replace('/reservations/<code>')`; the detail is seeded from the cache, so no
 *    `GET /reservations?q=` is made. `['dashboard']` is refetched (task 05-02), so Oggi shows the
 *    new row without reload.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router as expoRouter } from "expo-router";
import { Platform } from "react-native";

import { i18n } from "@/i18n";
import { settle } from "@/test/act";
import { spyOnFocus } from "@/test/focusSpy";
import { nameContaining, nameStarting } from "@/test/names";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import {
  type ReservationItem,
  createdItem,
  dashboardBody,
  mockCreateReservation,
  mockDashboard,
  mockReservationSearch,
} from "@/test/reservationHandlers";
import {
  SETUP_URLS,
  type Role,
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  intercept,
  mockSetupApi,
  rollingShift,
  tableFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { TodayScreen } from "../today/TodayScreen";
import { NewReservationScreen } from "./NewReservationScreen";
import { ReservationDetailScreen } from "./ReservationDetailScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));
const globals = globalThis as unknown as Record<string, unknown>;

// Thursday 2026-12-03, 19:10 in Rome (UTC+1).
const NOW = new Date("2026-12-03T18:10:00Z");
const SHIFTS = [rollingShift({ dayOfWeek: 4 }), rollingShift({ dayOfWeek: 5 })];

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  await setWidth(375);
  mockSetupApi({
    shifts: SHIFTS,
    areas: [areaFixture, counterAreaFixture],
    tables: [tableFixture, counterTableFixture],
  });
  mockDashboard(dashboardBody({}, []));
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

const routes = {
  index: pageStub("Oggi"),
  "reservations/new": NewReservationScreen,
  "reservations/[code]/index": ReservationDetailScreen,
};

/** Oggi first, then the new reservation on top of it (history: back goes to Oggi). */
async function openFromOggi(
  r: Record<string, React.ComponentType> = routes,
  options: { roles?: Role } = {},
) {
  const view = await renderRoutesWithSession(r, "/", options);
  await act(async () => expoRouter.push("/reservations/new"));
  await screen.findByTestId("new-reservation-form");
  return view;
}
/** A direct load: nothing to go back to. */
async function openDirect(options: { roles?: Role } = {}) {
  const view = await renderRoutesWithSession(routes, "/reservations/new", options);
  await screen.findByTestId("new-reservation-form");
  return view;
}

const submit = (mode: "booking" | "walkIn" = "booking") =>
  screen.getByRole("button", { name: t(`reservations:new.submit.${mode}`) });
const nameInput = () => screen.getByLabelText(nameStarting(t("reservations:new.guest.name")));
const numberInput = () =>
  within(screen.getByTestId("new-reservation-phone")).getByLabelText(
    nameStarting(t("reservations:new.guest.phone")),
  );

/** Today (the form's default date): 20:00, party 2, name and phone. */
async function fillBookingForToday() {
  await fireEvent.press(screen.getByTestId("new-reservation-slot-2000"));
  await fireEvent.changeText(nameInput(), "Anna Verdi");
  await fireEvent.changeText(numberInput(), "333 123 4567");
}
async function fillWalkIn() {
  await fireEvent.press(
    within(screen.getByTestId("new-reservation-mode")).getByRole("radio", {
      name: t("reservations:new.mode.walkIn"),
    }),
  );
  await fireEvent.changeText(nameInput(), "Luca");
}

describe("NewReservationScreen save (AC 1, 2)", () => {
  it("a booking opens the detail of the returned code from the cache, with no GET /reservations", async () => {
    const search = mockReservationSearch();
    const bodies = mockCreateReservation((body) => createdItem(body, { code: "N3WR5V" }));
    const view = await openFromOggi();
    await fillBookingForToday();
    await fireEvent.press(submit());

    const detail = await screen.findByTestId("reservation-detail");
    expect(bodies).toHaveLength(1);
    expect(detail).toHaveTextContent("N3WR5V", { exact: false });
    expect(detail).toHaveTextContent("Anna Verdi", { exact: false });
    expect(view.router.getPathname()).toBe("/reservations/N3WR5V");
    expect(screen.queryByTestId("new-reservation-form")).toBeNull();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(search.calls).toBe(0);
  });

  it("a walk-in opens the detail as Arrivato", async () => {
    const bodies = mockCreateReservation((body) => createdItem(body, { code: "W4LK1N" }));
    await openFromOggi();
    await fillWalkIn();
    await fireEvent.press(submit("walkIn"));

    const detail = await screen.findByTestId("reservation-detail");
    expect(bodies[0].walkIn).toBe(true);
    expect(within(detail).getByText(t("reservations:status.SEATED"))).toBeOnTheScreen();
  });

  it("a failure keeps the form open on the same route", async () => {
    mockCreateReservation(() => problem(500, "INTERNAL_ERROR"));
    const view = await openFromOggi();
    await fillBookingForToday();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    expect(view.router.getPathname()).toBe("/reservations/new");
    expect(screen.queryByTestId("reservation-detail")).toBeNull();
  });
});

describe("NewReservationScreen and Oggi (AC 3)", () => {
  const todayRoutes = { ...routes, index: TodayScreen };

  async function saveAndGoBackToOggi(fill: () => Promise<void>, mode: "booking" | "walkIn") {
    let saved: ReservationItem | null = null;
    mockDashboard((call) => dashboardBody({}, call > 1 && saved !== null ? [saved] : []));
    mockCreateReservation((body) => {
      saved = createdItem(body, {
        id: "eeeeeeee-0000-4000-8000-0000000000f1",
        code: "N3WR5V",
        startAt: body.startAt ?? "2026-12-03T18:10:00Z",
      });
      return saved;
    });
    await renderRoutesWithSession(todayRoutes, "/");
    await screen.findByTestId("today-screen");
    expect(screen.queryByTestId("today-row-eeeeeeee-0000-4000-8000-0000000000f1")).toBeNull();
    await act(async () => expoRouter.push("/reservations/new"));
    await screen.findByTestId("new-reservation-form");
    await fill();
    await fireEvent.press(submit(mode));
    await screen.findByTestId("reservation-detail");
    await fireEvent.press(screen.getByRole("button", { name: t("common:sheet.close") }));
    return screen.findByTestId("today-row-eeeeeeee-0000-4000-8000-0000000000f1");
  }

  it("a booking for today is in the timeline after the save, without a reload", async () => {
    const row = await saveAndGoBackToOggi(fillBookingForToday, "booking");
    expect(row).toHaveTextContent("Anna Verdi", { exact: false });
  });

  it("a walk-in is in the timeline after the save, without a reload", async () => {
    const row = await saveAndGoBackToOggi(fillWalkIn, "walkIn");
    expect(row).toHaveTextContent("Luca", { exact: false });
  });
});

describe("NewReservationScreen lookups (AC 7)", () => {
  const lookups = [
    ["shifts", SETUP_URLS.shifts],
    ["areas", SETUP_URLS.areas],
    ["tables", SETUP_URLS.tables],
    ["restaurant", SETUP_URLS.restaurant],
  ] as const;

  it.each(lookups)("shows a loading state while GET /%s is pending", async (_name, url) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", url, async () => {
      await gate;
      return undefined;
    });
    await renderRoutesWithSession(routes, "/reservations/new");
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-form")).toBeNull();

    await act(async () => release());
    expect(await screen.findByTestId("new-reservation-form")).toBeOnTheScreen();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it.each(lookups)(
    "GET /%s failing shows the error and Riprova loads the form",
    async (_n, url) => {
      const calls = intercept("get", url, ({ n }) =>
        n === 1 ? problem(500, "INTERNAL_ERROR") : undefined,
      );
      await renderRoutesWithSession(routes, "/reservations/new");
      expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
      expect(screen.queryByTestId("new-reservation-form")).toBeNull();

      await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
      expect(await screen.findByTestId("new-reservation-form")).toBeOnTheScreen();
      expect(calls.n).toBeGreaterThanOrEqual(2);
      expect(screen.queryByText(t("common:state.error"))).toBeNull();
    },
  );

  it("offline shows the banner and keeps the form", async () => {
    await openDirect();
    expect(screen.queryByText(t("common:state.offline"))).toBeNull();
    await act(async () => onlineManager.setOnline(false));
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.getByTestId("new-reservation-form")).toBeOnTheScreen();
    await act(async () => onlineManager.setOnline(true));
    await waitFor(() => expect(screen.queryByText(t("common:state.offline"))).toBeNull());
  });

  it.each(["MANAGER", "STAFF"] as const)("%s can submit", async (role) => {
    const bodies = mockCreateReservation((body) => createdItem(body, { code: "R0L3S1" }));
    await openDirect({ roles: role });
    await fillBookingForToday();
    await fireEvent.press(submit());
    await screen.findByTestId("reservation-detail");
    expect(bodies).toHaveLength(1);
  });
});

describe("NewReservationScreen below 1024 px (AC 8)", () => {
  it("is the screen with a header and a back arrow, not a dialog", async () => {
    await openFromOggi();
    expect(screen.getByTestId("new-reservation-screen")).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-dialog")).toBeNull();
    expect(
      within(screen.getByTestId("new-reservation-screen")).getByRole("header", {
        name: t("reservations:new.title"),
      }),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("new-reservation-screen")).getByTestId("new-reservation-form"),
    ).toBeOnTheScreen();
  });

  it("the back arrow goes back to Oggi", async () => {
    await openFromOggi();
    await fireEvent.press(screen.getByRole("button", { name: t("reservations:new.back") }));
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-form")).toBeNull();
  });

  it("after a direct load the back arrow lands on /", async () => {
    const view = await openDirect();
    await fireEvent.press(screen.getByRole("button", { name: t("reservations:new.back") }));
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(view.router.getPathname()).toBe("/");
  });

  it("the lookup states have a way out too", async () => {
    intercept("get", SETUP_URLS.shifts, () => problem(500, "INTERNAL_ERROR"));
    await renderRoutesWithSession(routes, "/reservations/new");
    await screen.findByText(t("common:state.error"));
    await fireEvent.press(screen.getByRole("button", { name: t("reservations:new.back") }));
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
  });
});

// ---------------------------------------------------------------------------------------------
describe("NewReservationScreen create failures (task 05-05)", () => {
  const tableOption = (label: string) =>
    within(screen.getByTestId("new-reservation-table")).getByRole("radio", {
      name: nameContaining(label),
    });
  const forceName = () => t("reservations:new.force");

  it("422 then Forza le regole: one forced request equal to the first, then the detail opens", async () => {
    const bodies = mockCreateReservation((body, n) =>
      n === 1
        ? problem(422, "PARTY_SIZE_NOT_ALLOWED", { minPartySize: 1, maxPartySize: 8 })
        : createdItem(body, { code: "F0RC3D" }),
    );
    const view = await openFromOggi();
    await fillBookingForToday();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    expect(view.router.getPathname()).toBe("/reservations/new");

    await fireEvent.press(screen.getByRole("button", { name: forceName() }));
    const detail = await screen.findByTestId("reservation-detail");
    expect(detail).toHaveTextContent("F0RC3D", { exact: false });
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual({ ...bodies[0], force: true });
    expect(view.router.getPathname()).toBe("/reservations/F0RC3D");
  });

  it("404 with a chosen table refetches /tables, clears the choice and drops the vanished table", async () => {
    const api = mockSetupApi({
      shifts: SHIFTS,
      areas: [areaFixture, counterAreaFixture],
      tables: [tableFixture, counterTableFixture],
    });
    mockCreateReservation(() => problem(404, "NOT_FOUND"));
    await openFromOggi();
    await fillBookingForToday();
    await fireEvent.press(tableOption("T1"));
    expect(tableOption("T1")).toBeChecked();
    const before = api.requestsTo("GET", "/tables").length;

    // Someone deletes the table while the form is open.
    api.state.tables.splice(
      api.state.tables.findIndex((table) => table.id === tableFixture.id),
      1,
    );
    await fireEvent.press(submit());

    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:new.errors.NOT_FOUND"), { exact: false });
    await waitFor(() => expect(api.requestsTo("GET", "/tables").length).toBeGreaterThan(before));
    await waitFor(() =>
      expect(
        within(screen.getByTestId("new-reservation-table")).queryByRole("radio", {
          name: nameContaining("T1"),
        }),
      ).toBeNull(),
    );
    expect(
      within(screen.getByTestId("new-reservation-table")).getByRole("radio", {
        name: t("reservations:new.table.any"),
      }),
    ).toBeChecked();
    expect(screen.queryByRole("button", { name: forceName() })).toBeNull();
  });

  it("403 shows the common message and refetches /me", async () => {
    mockCreateReservation(() => problem(403, "FORBIDDEN"));
    const view = await openFromOggi();
    await fillBookingForToday();
    const before = view.meCalls.n;
    await fireEvent.press(submit());

    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.FORBIDDEN"), { exact: false });
    await waitFor(() => expect(view.meCalls.n).toBeGreaterThan(before));
    expect(screen.queryByRole("button", { name: forceName() })).toBeNull();
  });

  it("500 shows the generic message with the trace id and stays on the form", async () => {
    mockCreateReservation(() => problem(500, "INTERNAL_ERROR", { traceId: "trace-screen-500" }));
    const view = await openFromOggi();
    await fillBookingForToday();
    await fireEvent.press(submit());
    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(alert).toHaveTextContent("trace-screen-500", { exact: false });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(view.router.getPathname()).toBe("/reservations/new");
  });

  it("409 keeps the form open without force and a network error shows the offline banner", async () => {
    mockCreateReservation((_body, n) => (n === 1 ? problem(409, "SLOT_TAKEN") : Response.error()));
    await openFromOggi();
    await fillBookingForToday();
    await fireEvent.press(submit());
    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:new.errors.SLOT_TAKEN"), { exact: false });
    expect(screen.queryByRole("button", { name: forceName() })).toBeNull();

    await fireEvent.press(submit());
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-form-error")).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByTestId("new-reservation-form")).toBeOnTheScreen();
  });
});

describe("NewReservationScreen from 1024 px on the web (AC 8)", () => {
  let doc: EventTarget & { activeElement: { focus: jest.Mock } | null };

  beforeEach(async () => {
    jest.replaceProperty(Platform, "OS", "web");
    doc = Object.assign(new EventTarget(), { activeElement: { focus: jest.fn() } });
    globals.document = doc;
    globals.window = doc;
    await setWidth(1280);
  });
  afterEach(async () => {
    // The session provider cleans up on `document`: unmount before it goes away.
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  const dialog = () => screen.getByRole("dialog");
  async function pressEscape() {
    await fireEvent(dialog(), "keyDown", { nativeEvent: { key: "Escape" }, key: "Escape" });
    await act(async () => {
      doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
    });
  }

  it("is ONE named dialog holding the form, not the phone screen", async () => {
    await openFromOggi();
    expect(screen.queryAllByRole("dialog", { includeHiddenElements: true })).toHaveLength(1);
    expect(dialog()).toHaveAccessibleName();
    expect(within(dialog()).getByTestId("new-reservation-form")).toBeOnTheScreen();
    expect(screen.getByTestId("new-reservation-dialog")).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-screen")).toBeNull();
    const props = dialog().props as Record<string, unknown>;
    expect(props["aria-modal"] === true || props.accessibilityViewIsModal === true).toBe(true);
  });

  it("has Annulla and the submit in the dialog", async () => {
    await openFromOggi();
    expect(
      within(dialog()).getByRole("button", { name: t("reservations:new.cancel") }),
    ).toBeOnTheScreen();
    expect(
      within(dialog()).getByRole("button", { name: t("reservations:new.submit.booking") }),
    ).toBeOnTheScreen();
  });

  it("Esc closes it and lands back on Oggi", async () => {
    await openFromOggi();
    await pressEscape();
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a key other than Esc does not close it", async () => {
    await openFromOggi();
    await fireEvent(dialog(), "keyDown", { nativeEvent: { key: "a" }, key: "a" });
    await act(async () => {
      doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "a" }));
    });
    expect(screen.getByTestId("new-reservation-form")).toBeOnTheScreen();
  });

  it("pressing the scrim closes it", async () => {
    await openFromOggi();
    await fireEvent.press(screen.getByTestId("new-reservation-scrim"));
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Annulla closes it", async () => {
    await openFromOggi();
    await fireEvent.press(
      within(dialog()).getByRole("button", { name: t("reservations:new.cancel") }),
    );
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("after a direct load Esc lands on /", async () => {
    const view = await openDirect();
    await pressEscape();
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(view.router.getPathname()).toBe("/");
  });

  it("moves focus in on open and back to the opener on close", async () => {
    const focus = await spyOnFocus();
    const opener = { focus: jest.fn() };
    doc.activeElement = opener;
    await openFromOggi();
    expect(focus.focused().length).toBeGreaterThan(0);
    expect(opener.focus).not.toHaveBeenCalled();

    // The element focused inside the dialog must not be mistaken for the opener.
    doc.activeElement = { focus: jest.fn() };
    await pressEscape();
    await screen.findByText("Page Oggi");
    expect(opener.focus).toHaveBeenCalled();
  });

  it("saves from the dialog and opens the detail", async () => {
    mockCreateReservation((body) => createdItem(body, { code: "D1AL0G" }));
    await openFromOggi();
    // The web chips are Views with onClick / onKeyDown only (task 05-03): select with Enter.
    await fireEvent(screen.getByTestId("new-reservation-slot-2000"), "keyDown", {
      key: "Enter",
      preventDefault: jest.fn(),
      nativeEvent: { key: "Enter" },
    });
    await fireEvent.changeText(nameInput(), "Anna Verdi");
    await fireEvent.changeText(numberInput(), "333 123 4567");
    await fireEvent.press(
      within(dialog()).getByRole("button", { name: t("reservations:new.submit.booking") }),
    );
    expect(await screen.findByTestId("reservation-detail")).toHaveTextContent("D1AL0G", {
      exact: false,
    });
    await settle();
  });
});

// ---------------------------------------------------------------------------------------------
// Task 05-05 (AC 1, 5): what the failures do to the data the screen owns. The form only receives
// `tables` as a prop, so refetching `['tables']` and `['me']` is seen here, on the network.
