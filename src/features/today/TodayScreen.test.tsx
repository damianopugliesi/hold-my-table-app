/**
 * Task 04-03: TodayScreen (docs/tasks/04-today-03-today-screen.md AC 1-6; chapter 04 Shared
 * conventions: testIDs, i18n, Time). Contract: docs/api-contract/openapi.yaml (`getTodayDashboard`).
 *
 * Contract of `src/features/today/TodayScreen.tsx` (named export `TodayScreen`, no props; the
 * route `app/(app)/index.tsx` renders it):
 *  - Root `testID="today-screen"`, always rendered. Data: `useTodayDashboard()`; lookups
 *    `useAreas` / `useTables`. Whole screen under the real router (`useLocalSearchParams`,
 *    `router.setParams`).
 *  - Shift selector: `SegmentedControl` `testID="today-shifts"` (radiogroup), one `radio` per
 *    group named by the shift `name`, "Fuori turno" (`shiftId` null) named `today:shift.none`
 *    and last; order = `shiftOptions`. The selected one is `checked`. Selected = URL search param
 *    `shift` (a shift id or `none`) when it names a group, else `defaultShift` with the real
 *    clock. Choosing an option calls `router.setParams({ shift: <value> })`.
 *  - KPI tiles `today-kpi-<reservations|covers|pending|seated>`: text includes the counter of
 *    the selected shift and its label `today:kpi.<name>`.
 *  - Updated: `today-updated-at` has exactly `today:updatedAt` with `time` = `generatedAt` as
 *    HH:mm in the dashboard time zone (never the device clock).
 *  - Header: the long date of `date` (`formatDate`, restaurant zone).
 *  - Timeline: container `today-timeline`; one `ReservationRow` per item with
 *    `testID="today-row-<id>"`, in `timeline()` order; `now` is the current time at each render,
 *    so "In ritardo" appears with the refetch (generatedAt changes every 30 s).
 *  - States: loading `LoadingState`; failure without data `ErrorState` (traceId visible, Riprova
 *    refetches); a failed background refetch keeps the data and shows no ErrorState; no groups
 *    `EmptyState` titled `today:empty.noShifts` (no KPI tiles); selected shift without items
 *    `EmptyState` titled `today:empty.timeline`; offline `OfflineBanner` (`common:state.offline`)
 *    above the cached data.
 *
 * Task 04-06 (docs/tasks/04-today-06-requests-counter-quick-seat.md; see the describe blocks at
 * the end): requests to confirm, counter card, quick "Arrivato", offline.
 *  - Section `today-requests` (absent when the selected shift has no PENDING item) with a header
 *    (`accessibilityRole="header"`) showing the count, and one `RequestCard` (`today-request-<id>`)
 *    per `pendingRequests(shift)` item, in time order. Pending items STAY in the timeline too
 *    (design: "In attesa" row next to the card).
 *  - Counter card `today-counter` (`CounterCard`, lines from `counterOccupancy(shift, tables,
 *    areas)` with `useTables` / `useAreas`), absent when it yields no lines. Both sections exist
 *    at every width (compact above the timeline, expanded in a side column: layout is not tested).
 *  - Always-mounted polite live region `today-status` (`accessibilityLiveRegion="polite"`), empty
 *    at first; after a successful confirm / reject / quick seat it holds
 *    `reservations:actions.<action>.done`; after a FAILED quick seat the mapped error of task 05
 *    (409 `reservations:errors.INVALID_STATE_TRANSITION`, other 4xx / 5xx `common:errors.generic`,
 *    network `common:state.offline`). Errors of Conferma / Rifiuta stay in the confirmation sheet
 *    (task 05 behaviour).
 *  - Optimistic: through `useReservationAction` the card disappears, `today-kpi-pending` and
 *    `today-kpi-seated` move and the timeline chip changes before the response; a failure restores
 *    all of them. The confirmation sheet hides the screen from queries, so these are read with
 *    `includeHiddenElements`.
 *  - i18n keys read here: today:shift.none, today:kpi.{reservations,covers,pending,seated},
 *    today:updatedAt, today:empty.{noShifts,timeline}; reservations:status.*, reservations:late;
 *    common:state.{loading,error,retry,traceId,offline}.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse, http } from "msw";
import { StyleSheet, Text } from "react-native";
import { useLocalSearchParams } from "expo-router";

import { i18n } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { settle } from "@/test/act";
import { nameContaining } from "@/test/names";
import { isDisabled } from "@/test/a11y";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import {
  type DashboardBody,
  type DashboardResolver,
  type DashboardShift,
  type ReservationItem,
  ACTION_TARGET_STATUS,
  RESERVATION_URLS,
  dashboardBody,
  dashboardShift,
  mockDashboard,
  mockReservationAction,
  reservationItem,
} from "@/test/reservationHandlers";
import { server } from "@/test/server";
import {
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  mockSetupApi,
  tableFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";
import { sizes } from "@/theme";

import { TodayScreen } from "./TodayScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const LUNCH_ID = "cccccccc-0000-4000-8000-0000000000a1";
const DINNER_ID = "cccccccc-0000-4000-8000-0000000000a2";
const TABLE_T1 = { id: "bbbbbbbb-0000-4000-8000-000000000001", label: "T1" };
const COUNTER = { id: "bbbbbbbb-0000-4000-8000-000000000002", label: "Omakase" };
const id = (n: number) => `eeeeeeee-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;

// Times are UTC; the restaurant is Europe/Rome (UTC+1 in December).
const lunchItems = [
  reservationItem({
    id: id(1),
    code: "LUNCH1",
    status: "CONFIRMED",
    partySize: 4,
    startAt: "2026-12-03T11:30:00Z",
    guest: { fullName: "Luca Pranzi", email: "l@example.test", phone: "+390212345679" },
  }),
];
const dinnerItems = [
  reservationItem({
    id: id(12),
    code: "LATE02",
    status: "PENDING",
    partySize: 3,
    startAt: "2026-12-03T19:30:00Z",
    guest: { fullName: "Zeta Zanni", email: "z@example.test", phone: "+390212345670" },
    tables: [TABLE_T1],
  }),
  reservationItem({
    id: id(11),
    code: "EARLY1",
    status: "SEATED",
    partySize: 2,
    startAt: "2026-12-03T18:30:00Z",
    guest: { fullName: "Anna Verdi", email: "a@example.test", phone: "+390212345671" },
    tables: [COUNTER],
  }),
  reservationItem({
    id: id(10),
    code: "K7MPQ2",
    status: "CONFIRMED",
    partySize: 2,
    startAt: "2026-12-03T19:00:00Z",
    guest: { fullName: "Mario Bianchi", email: "m@example.test", phone: "+390212345672" },
    tables: [TABLE_T1],
    guestNotes: "Allergia ai crostacei",
  }),
];
const outsideItems = [
  reservationItem({
    id: id(20),
    code: "OUT001",
    status: "CONFIRMED",
    partySize: 2,
    startAt: "2026-12-03T15:30:00Z",
    guest: { fullName: "Olga Orari", email: "o@example.test", phone: "+390212345673" },
  }),
];

function lunch(overrides: Partial<DashboardShift> = {}, items: ReservationItem[] = lunchItems) {
  return dashboardShift(
    {
      shiftId: LUNCH_ID,
      name: "Pranzo",
      start: "12:00",
      lastSeating: "14:00",
      reservations: 5,
      covers: 12,
      pending: 2,
      seated: 3,
      ...overrides,
    },
    items,
  );
}
function dinner(overrides: Partial<DashboardShift> = {}, items: ReservationItem[] = dinnerItems) {
  return dashboardShift(
    {
      shiftId: DINNER_ID,
      name: "Cena",
      start: "19:00",
      lastSeating: "21:30",
      reservations: 11,
      covers: 23,
      pending: 6,
      seated: 4,
      ...overrides,
    },
    items,
  );
}
function outside(items: ReservationItem[] = outsideItems) {
  return dashboardShift(
    { shiftId: null, name: null, start: null, lastSeating: null, areaId: null },
    items,
  );
}
/** API order is scrambled on purpose: the screen orders lunch, dinner, Fuori turno. */
const threeGroups = (overrides: Partial<DashboardBody> = {}) =>
  dashboardBody({ shifts: [dinner(), outside(), lunch()], ...overrides });

const at = (iso: string) => jest.setSystemTime(new Date(iso));
const DINNER_TIME = "2026-12-03T18:10:00Z"; // 19:10 local, dinner is running

beforeEach(async () => {
  jest.useFakeTimers();
  at(DINNER_TIME);
  await setWidth(375);
  mockSetupApi();
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

function Detail() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Text>{`Page detail ${code}`}</Text>;
}

async function renderToday(url = "/") {
  const view = await renderRoutesWithSession(
    { index: TodayScreen, "reservations/[code]/index": Detail },
    url,
  );
  return view;
}

const rowIds = () =>
  within(screen.getByTestId("today-timeline"))
    .getAllByTestId(/^today-row-(?!.*-action-slot$)/)
    .map((el) => String(el.props.testID));

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

describe("TodayScreen shift selector (AC 1)", () => {
  it("lists lunch, dinner and Fuori turno, in that order", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    const group = await screen.findByTestId("today-shifts");
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => r.props.accessibilityLabel)).toEqual([
      "Pranzo",
      "Cena",
      t("today:shift.none"),
    ]);
  });

  it("selects the running shift by default", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    await screen.findByTestId("today-shifts");
    expect(screen.getByRole("radio", { name: "Cena", checked: true })).toBeOnTheScreen();
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(1);
  });

  it("selects the next shift before service", async () => {
    mockDashboard(threeGroups());
    at("2026-12-03T09:00:00Z"); // 10:00 local
    await renderToday();
    await screen.findByTestId("today-shifts");
    expect(screen.getByRole("radio", { name: "Pranzo", checked: true })).toBeOnTheScreen();
  });

  it("selects the last shift after service", async () => {
    mockDashboard(threeGroups());
    at("2026-12-03T22:00:00Z"); // 23:00 local
    await renderToday();
    await screen.findByTestId("today-shifts");
    expect(screen.getByRole("radio", { name: "Cena", checked: true })).toBeOnTheScreen();
  });

  it("?shift=<id> selects that group on load", async () => {
    mockDashboard(threeGroups());
    await renderToday(`/?shift=${LUNCH_ID}`);
    await screen.findByTestId("today-shifts");
    expect(screen.getByRole("radio", { name: "Pranzo", checked: true })).toBeOnTheScreen();
    expect(rowIds()).toEqual([`today-row-${id(1)}`]);
  });

  it("?shift=none selects Fuori turno on load", async () => {
    mockDashboard(threeGroups());
    await renderToday("/?shift=none");
    await screen.findByTestId("today-shifts");
    expect(
      screen.getByRole("radio", { name: t("today:shift.none"), checked: true }),
    ).toBeOnTheScreen();
    expect(rowIds()).toEqual([`today-row-${id(20)}`]);
  });

  it("falls back to the default when ?shift= names no group", async () => {
    mockDashboard(threeGroups());
    await renderToday("/?shift=unknown");
    await screen.findByTestId("today-shifts");
    expect(screen.getByRole("radio", { name: "Cena", checked: true })).toBeOnTheScreen();
  });

  it("choosing an option shows that group and writes it in the URL", async () => {
    mockDashboard(threeGroups());
    const { router } = await renderToday();
    await screen.findByTestId("today-shifts");
    await fireEvent.press(screen.getByRole("radio", { name: "Pranzo" }));
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "Pranzo", checked: true })).toBeOnTheScreen(),
    );
    expect(router.getSearchParams().shift).toBe(LUNCH_ID);
    expect(rowIds()).toEqual([`today-row-${id(1)}`]);

    await fireEvent.press(screen.getByRole("radio", { name: t("today:shift.none") }));
    await waitFor(() => expect(router.getSearchParams().shift).toBe("none"));
    expect(rowIds()).toEqual([`today-row-${id(20)}`]);
  });
});

describe("TodayScreen header and KPIs (AC 2, 5)", () => {
  it("shows the four counters of the selected shift with their labels", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    await screen.findByTestId("today-kpi-covers");
    const expected = { reservations: 11, covers: 23, pending: 6, seated: 4 };
    for (const [name, value] of Object.entries(expected)) {
      const tile = screen.getByTestId(`today-kpi-${name}`);
      expect(tile).toHaveTextContent(String(value), { exact: false });
      expect(tile).toHaveTextContent(t(`today:kpi.${name}`), { exact: false });
    }
  });

  it("follows the shift choice", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    await screen.findByTestId("today-kpi-covers");
    await fireEvent.press(screen.getByRole("radio", { name: "Pranzo" }));
    await waitFor(() =>
      expect(screen.getByTestId("today-kpi-covers")).toHaveTextContent("12", { exact: false }),
    );
    expect(screen.getByTestId("today-kpi-reservations")).toHaveTextContent("5", { exact: false });
    expect(screen.getByTestId("today-kpi-pending")).toHaveTextContent("2", { exact: false });
    expect(screen.getByTestId("today-kpi-seated")).toHaveTextContent("3", { exact: false });
  });

  it("shows today's long date", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    await screen.findByTestId("today-screen");
    await screen.findByTestId("today-shifts");
    const date = formatDate(new Date("2026-12-03T12:00:00Z"), "Europe/Rome");
    expect(screen.getAllByText(date, { exact: false }).length).toBeGreaterThanOrEqual(1);
    // Task 04-11: the date starts with the weekday (3 December 2026 is a Thursday).
    expect(screen.getAllByText(/Giovedì/, { exact: false }).length).toBeGreaterThanOrEqual(1);
  });

  it("shows generatedAt in the restaurant time zone, not the device clock", async () => {
    at("2026-12-03T17:45:00Z");
    mockDashboard(
      threeGroups({ timezone: "America/New_York", generatedAt: "2026-12-03T17:30:00Z" }),
    );
    await renderToday();
    const updated = await screen.findByTestId("today-updated-at");
    expect(updated).toHaveTextContent(t("today:updatedAt", { time: "12:30" }));
  });

  it("shows the new generatedAt after the 30 s refetch", async () => {
    const calls = mockDashboard((n) =>
      threeGroups({ generatedAt: n === 1 ? "2026-12-03T17:30:00Z" : "2026-12-03T17:31:00Z" }),
    );
    await renderToday();
    expect(await screen.findByTestId("today-updated-at")).toHaveTextContent(
      t("today:updatedAt", { time: "18:30" }),
    );
    await advance(30_000);
    await waitFor(() => expect(calls.n).toBe(2));
    await waitFor(() =>
      expect(screen.getByTestId("today-updated-at")).toHaveTextContent(
        t("today:updatedAt", { time: "18:31" }),
      ),
    );
  });
});

describe("TodayScreen timeline (AC 3, 4)", () => {
  it("lists the selected shift's reservations in time order", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    await screen.findByTestId("today-timeline");
    expect(rowIds()).toEqual([`today-row-${id(11)}`, `today-row-${id(10)}`, `today-row-${id(12)}`]);
  });

  it("shows time, guest, table with area, status and note on each row", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    const row = await screen.findByTestId(`today-row-${id(10)}`);
    expect(row).toHaveTextContent("20:00", { exact: false });
    expect(row).toHaveTextContent("Mario Bianchi", { exact: false });
    expect(await within(row).findByText("T1 · Sala", { exact: false })).toBeOnTheScreen();
    expect(row).toHaveTextContent(t("reservations:status.CONFIRMED"), { exact: false });
    expect(
      within(row).getAllByLabelText(t("reservations:row.note", { text: "Allergia ai crostacei" }))
        .length,
    ).toBeGreaterThanOrEqual(1);

    const counter = screen.getByTestId(`today-row-${id(11)}`);
    expect(await within(counter).findByText("Bancone omakase", { exact: false })).toBeOnTheScreen();
    expect(counter).toHaveTextContent(t("reservations:status.SEATED"), { exact: false });
  });

  it("each row is a button", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    await screen.findByTestId("today-timeline");
    expect(
      screen.getByRole("button", {
        name: new RegExp(`Mario Bianchi.*${t("reservations:status.CONFIRMED")}`),
      }),
    ).toBeOnTheScreen();
  });

  it("marks a late reservation after the next 30 s refetch, without a reload", async () => {
    at("2026-12-03T19:10:00Z"); // 10 min after the 19:00Z start: not late yet
    const calls = mockDashboard((n) =>
      threeGroups({ generatedAt: n === 1 ? "2026-12-03T19:10:00Z" : "2026-12-03T19:16:00Z" }),
    );
    await renderToday();
    const row = await screen.findByTestId(`today-row-${id(10)}`);
    expect(row).not.toHaveTextContent(t("reservations:late"), { exact: false });

    at("2026-12-03T19:16:00Z"); // 16 min after the start
    await advance(30_000);
    await waitFor(() => expect(calls.n).toBe(2));
    await waitFor(() =>
      expect(screen.getByTestId(`today-row-${id(10)}`)).toHaveTextContent(t("reservations:late"), {
        exact: false,
      }),
    );
    // only confirmed ones are late: the pending and the seated rows are not
    expect(screen.getByTestId(`today-row-${id(12)}`)).not.toHaveTextContent(
      t("reservations:late"),
      {
        exact: false,
      },
    );
    expect(screen.getByTestId(`today-row-${id(11)}`)).not.toHaveTextContent(
      t("reservations:late"),
      {
        exact: false,
      },
    );
  });

  it("pressing a row opens /reservations/<code>", async () => {
    mockDashboard(threeGroups());
    const { router } = await renderToday();
    await screen.findByTestId("today-timeline");
    await fireEvent.press(screen.getByRole("button", { name: /Mario Bianchi/ }));
    expect(await screen.findByText("Page detail K7MPQ2")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/reservations/K7MPQ2");
  });
});

describe("TodayScreen states (AC 6)", () => {
  it("shows the loading state while the dashboard is pending", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(RESERVATION_URLS.dashboard, async () => {
        await gate;
        return HttpResponse.json(threeGroups());
      }),
    );
    await renderToday();
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("today-screen")).toBeOnTheScreen();
    await act(async () => release());
    await screen.findByTestId("today-shifts");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the error with the trace id, and Riprova refetches", async () => {
    const resolver: DashboardResolver = (n) =>
      n === 1 ? problem(500, "INTERNAL_ERROR") : threeGroups();
    const calls = mockDashboard(resolver);
    await renderToday();
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(screen.getByText(/t-1/)).toBeOnTheScreen();
    expect(screen.queryByTestId("today-shifts")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
    await waitFor(() => expect(calls.n).toBe(2));
    expect(await screen.findByTestId("today-shifts")).toBeOnTheScreen();
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("keeps the data when a background refetch fails", async () => {
    const calls = mockDashboard((n) => (n === 1 ? threeGroups() : problem(500, "INTERNAL_ERROR")));
    await renderToday();
    await screen.findByTestId(`today-row-${id(10)}`);
    await advance(30_000);
    await waitFor(() => expect(calls.n).toBe(2));
    await settle();
    expect(screen.getByTestId(`today-row-${id(10)}`)).toBeOnTheScreen();
    expect(screen.getByTestId("today-shifts")).toBeOnTheScreen();
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
    expect(screen.queryByRole("button", { name: t("common:state.retry") })).toBeNull();
  });

  it("shows an empty state and no KPIs when there are no shifts today", async () => {
    mockDashboard(dashboardBody({ shifts: [] }));
    await renderToday();
    expect(await screen.findByText(t("today:empty.noShifts"))).toBeOnTheScreen();
    expect(screen.queryByTestId("today-kpi-covers")).toBeNull();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("shows an empty state in the timeline when the selected shift has no reservations", async () => {
    mockDashboard(
      dashboardBody({
        shifts: [lunch(), dinner({ reservations: 0, covers: 0, pending: 0, seated: 0 }, [])],
      }),
    );
    await renderToday();
    expect(await screen.findByText(t("today:empty.timeline"))).toBeOnTheScreen();
    expect(screen.queryAllByTestId(/^today-row-/)).toHaveLength(0);
    expect(screen.getByTestId("today-kpi-covers")).toHaveTextContent("0", { exact: false });
    // the selector stays usable
    expect(screen.getByRole("radio", { name: "Cena", checked: true })).toBeOnTheScreen();
  });

  it("shows the offline banner above the cached data", async () => {
    mockDashboard(threeGroups());
    await renderToday();
    await screen.findByTestId(`today-row-${id(10)}`);
    expect(screen.queryByText(t("common:state.offline"))).toBeNull();

    await act(async () => onlineManager.setOnline(false));
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.getByTestId(`today-row-${id(10)}`)).toBeOnTheScreen();

    await act(async () => onlineManager.setOnline(true));
    await waitFor(() => expect(screen.queryByText(t("common:state.offline"))).toBeNull());
  });
});

// ---------------------------------------------------------------------------------------------
// Task 04-06

const hidden = { includeHiddenElements: true } as const;
const label = (action: string) => t(`reservations:actions.${action}.label`);
const confirmName = (action: string) => t(`reservations:actions.${action}.confirm`);
const statusText = (status: string) => t(`reservations:status.${status}`);

const guest = (fullName: string) => ({
  fullName,
  email: "g@example.test",
  phone: "+390212345600",
});
// Dinner, Europe/Rome (UTC+1): 20:15, 20:45, 20:00, 19:30 and a 20:30 no-show / seated pair.
const lorenzo = reservationItem({
  id: id(41),
  code: "REQB02",
  status: "PENDING",
  partySize: 2,
  startAt: "2026-12-03T19:15:00Z",
  guest: guest("Lorenzo Conti"),
});
const giulia = reservationItem({
  id: id(42),
  code: "REQA01",
  status: "PENDING",
  partySize: 4,
  startAt: "2026-12-03T19:45:00Z",
  guest: guest("Giulia Ferretti"),
});
const marco = reservationItem({
  id: id(43),
  code: "CONF03",
  status: "CONFIRMED",
  startAt: "2026-12-03T19:00:00Z",
  guest: guest("Marco Bellini"),
});
const federico = reservationItem({
  id: id(44),
  code: "NOSH04",
  status: "NO_SHOW",
  startAt: "2026-12-03T19:30:00Z",
  guest: guest("Federico Galli"),
});
const sara = reservationItem({
  id: id(45),
  code: "SEAT05",
  status: "SEATED",
  startAt: "2026-12-03T18:30:00Z",
  guest: guest("Sara Lombardi"),
});
const olga = reservationItem({
  id: id(46),
  code: "LUNP06",
  status: "PENDING",
  startAt: "2026-12-03T11:30:00Z",
  guest: guest("Olga Pranzi"),
});

const gate = () => {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

/** A backend that remembers the statuses: the dashboard follows the actions. */
function backend(dinnerList: ReservationItem[], lunchList: ReservationItem[] = []) {
  let current = dinnerList;
  const dashboardCalls = mockDashboard(() =>
    dashboardBody({
      shifts: [
        dashboardShift(
          { shiftId: LUNCH_ID, name: "Pranzo", start: "12:00", lastSeating: "14:00" },
          lunchList,
        ),
        dashboardShift(
          { shiftId: DINNER_ID, name: "Cena", start: "19:00", lastSeating: "21:30" },
          current,
        ),
      ],
    }),
  );
  const apply = (itemId: string, status: ReservationItem["status"]) => {
    current = current.map((i) => (i.id === itemId ? { ...i, status } : i));
    return current.find((i) => i.id === itemId) as ReservationItem;
  };
  return { dashboardCalls, apply };
}

const DINNER_URL = `/?shift=${DINNER_ID}`;
const requests = () => screen.getByTestId("today-requests");
const card = (itemId: string) => screen.getByTestId(`today-request-${itemId}`);
const cardIds = () =>
  within(requests())
    .getAllByTestId(/^today-request-/)
    .map((el) => String(el.props.testID));
const kpi = (name: string) =>
  within(screen.getByTestId(`today-kpi-${name}`, hidden)).getByText(/^\d+$/, hidden);
const chip = (itemId: string, status: string) =>
  within(screen.getByTestId(`today-row-${itemId}`, hidden)).queryByText(statusText(status), hidden);
const statusRegion = () => screen.getByTestId("today-status", hidden);
const sheet = () => screen.getByTestId("form-sheet");
const action = (itemId: string, name: "confirm" | "reject", guestName: string) =>
  within(card(itemId)).getByRole("button", { name: nameContaining(label(name), guestName) });

describe("TodayScreen requests to confirm (04-06 AC 1)", () => {
  it("lists only the PENDING items of the selected shift, in time order, with the count", async () => {
    backend([giulia, marco, lorenzo, sara], [olga]);
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    expect(cardIds()).toEqual([`today-request-${lorenzo.id}`, `today-request-${giulia.id}`]);
    expect(within(requests()).getByRole("header")).toHaveTextContent("2", { exact: false });
    expect(card(lorenzo.id)).toHaveTextContent("Lorenzo Conti", { exact: false });
    expect(card(lorenzo.id)).toHaveTextContent("20:15", { exact: false });
    expect(screen.queryByTestId(`today-request-${marco.id}`)).toBeNull();
    expect(screen.queryByTestId(`today-request-${olga.id}`)).toBeNull();
  });

  it("follows the shift choice", async () => {
    backend([giulia, marco], [olga]);
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    await fireEvent.press(screen.getByRole("radio", { name: "Pranzo" }));
    await waitFor(() => expect(cardIds()).toEqual([`today-request-${olga.id}`]));
  });

  it("keeps the pending items in the timeline as well", async () => {
    backend([giulia, marco]);
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    expect(rowIds()).toEqual([`today-row-${marco.id}`, `today-row-${giulia.id}`]);
  });

  it("hides the section when the shift has no pending item", async () => {
    backend([marco, sara]);
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    expect(screen.queryByTestId("today-requests")).toBeNull();
    expect(screen.queryAllByTestId(/^today-request-/)).toHaveLength(0);
  });

  it("the card body opens the detail", async () => {
    backend([giulia]);
    const { router } = await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    const body = within(card(giulia.id))
      .getAllByRole("button")
      .find((b) => {
        const name = String(b.props.accessibilityLabel);
        return !name.includes(label("confirm")) && !name.includes(label("reject"));
      });
    expect(body).toBeDefined();
    await fireEvent.press(body as NonNullable<typeof body>);
    expect(await screen.findByText("Page detail REQA01")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/reservations/REQA01");
  });

  it("has a polite live region, mounted and empty before any action", async () => {
    backend([giulia]);
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    expect(statusRegion().props.accessibilityLiveRegion).toBe("polite");
    expect(statusRegion()).toBeEmptyElement();
  });

  it("Conferma named with the guest opens the sheet and sends nothing yet", async () => {
    backend([giulia, lorenzo]);
    const calls = mockReservationAction();
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    await fireEvent.press(action(giulia.id, "confirm", "Giulia Ferretti"));
    await screen.findByTestId("form-sheet");
    expect(within(sheet()).getByText("Giulia Ferretti")).toBeOnTheScreen();
    expect(within(sheet()).getByText(t("reservations:actions.confirm.title"))).toBeOnTheScreen();
    await settle();
    expect(calls).toHaveLength(0);
  });

  it("Rifiuta named with the guest opens the reject sheet", async () => {
    backend([giulia, lorenzo]);
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    await fireEvent.press(action(lorenzo.id, "reject", "Lorenzo Conti"));
    await screen.findByTestId("form-sheet");
    expect(within(sheet()).getByText(t("reservations:actions.reject.title"))).toBeOnTheScreen();
    expect(within(sheet()).getByText("Lorenzo Conti")).toBeOnTheScreen();
  });

  it("confirm: the card, the KPI and the chip change before the response, the region announces after", async () => {
    const be = backend([giulia, lorenzo, marco]);
    const hold = gate();
    const calls = mockReservationAction(async ({ id: itemId, action: name }) => {
      await hold.promise;
      return be.apply(itemId, ACTION_TARGET_STATUS[name]);
    });
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    expect(kpi("pending")).toHaveTextContent("2");

    await fireEvent.press(action(giulia.id, "confirm", "Giulia Ferretti"));
    await screen.findByTestId("form-sheet");
    await fireEvent.press(within(sheet()).getByRole("button", { name: confirmName("confirm") }));

    await waitFor(() => expect(chip(giulia.id, "CONFIRMED")).toBeOnTheScreen());
    expect(chip(giulia.id, "PENDING")).toBeNull();
    expect(screen.queryByTestId(`today-request-${giulia.id}`, hidden)).toBeNull();
    expect(screen.getByTestId(`today-request-${lorenzo.id}`, hidden)).toBeOnTheScreen();
    expect(kpi("pending")).toHaveTextContent("1");
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen(); // not closed before the answer
    expect(statusRegion()).toBeEmptyElement();
    expect(calls).toHaveLength(1);

    await act(async () => hold.release());
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(t("reservations:actions.confirm.done"), {
        exact: false,
      }),
    );
    expect(cardIds()).toEqual([`today-request-${lorenzo.id}`]);
    expect(kpi("pending")).toHaveTextContent("1");
    expect(screen.getByTestId(`today-row-${giulia.id}`)).toHaveTextContent(
      statusText("CONFIRMED"),
      { exact: false },
    );
  });

  it("reject: the card goes, the timeline row shows the new status; the last one hides the section", async () => {
    const be = backend([giulia, marco]);
    mockReservationAction(({ id: itemId, action: name }) =>
      be.apply(itemId, ACTION_TARGET_STATUS[name]),
    );
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    await fireEvent.press(action(giulia.id, "reject", "Giulia Ferretti"));
    await screen.findByTestId("form-sheet");
    await fireEvent.press(within(sheet()).getByRole("button", { name: confirmName("reject") }));
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("today-requests")).toBeNull());
    expect(screen.getByTestId(`today-row-${giulia.id}`)).toHaveTextContent(statusText("REJECTED"), {
      exact: false,
    });
    expect(kpi("pending")).toHaveTextContent("0");
    expect(statusRegion()).toHaveTextContent(t("reservations:actions.reject.done"), {
      exact: false,
    });
  });

  it("409: the card, the KPI and the chip are restored and the sheet shows the error", async () => {
    backend([giulia, lorenzo]);
    const hold = gate();
    mockReservationAction(async () => {
      await hold.promise;
      return problem(409, "INVALID_STATE_TRANSITION");
    });
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    await fireEvent.press(action(giulia.id, "confirm", "Giulia Ferretti"));
    await screen.findByTestId("form-sheet");
    await fireEvent.press(within(sheet()).getByRole("button", { name: confirmName("confirm") }));
    await waitFor(() => expect(chip(giulia.id, "CONFIRMED")).toBeOnTheScreen());
    expect(screen.queryByTestId(`today-request-${giulia.id}`, hidden)).toBeNull();
    expect(kpi("pending")).toHaveTextContent("1");

    await act(async () => hold.release());
    const alert = await within(sheet()).findByTestId("reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:errors.INVALID_STATE_TRANSITION"), {
      exact: false,
    });
    expect(screen.getByTestId(`today-request-${giulia.id}`, hidden)).toBeOnTheScreen();
    expect(chip(giulia.id, "PENDING")).toBeOnTheScreen();
    expect(chip(giulia.id, "CONFIRMED")).toBeNull();
    expect(kpi("pending")).toHaveTextContent("2");
    expect(statusRegion()).not.toHaveTextContent(t("reservations:actions.confirm.done"), {
      exact: false,
    });
  });
});

describe("TodayScreen counter card (04-06 AC 2)", () => {
  const OMAKASE_ID = "cccccccc-0000-4000-8000-0000000000b1";
  const counterRef = { id: counterTableFixture.id, label: counterTableFixture.label };
  const seats = (
    itemId: number,
    party: number,
    status: ReservationItem["status"],
    startAt: string,
  ) =>
    reservationItem({
      id: id(itemId),
      code: `CTR${itemId}`,
      status,
      partySize: party,
      startAt,
      guest: guest(`Ospite ${itemId}`),
      tables: [counterRef],
    });
  const AT_1900 = "2026-12-03T18:00:00Z";
  const omakase = (items: ReservationItem[], areaId: string | null = counterAreaFixture.id) =>
    dashboardBody({
      shifts: [
        dashboardShift(
          {
            shiftId: OMAKASE_ID,
            name: "Omakase",
            areaId,
            start: "19:00",
            lastSeating: "21:15",
          },
          items,
        ),
      ],
    });
  const ten = { ...counterTableFixture, maxSeats: 10 };
  const withCounter = () => mockSetupApi({ tables: [tableFixture, ten] });
  const OMAKASE_URL = `/?shift=${OMAKASE_ID}`;

  it("shows one line with 19:00 and 8/10; a cancelled booking is not counted", async () => {
    withCounter();
    mockDashboard(
      omakase([
        seats(51, 5, "CONFIRMED", AT_1900),
        seats(52, 3, "SEATED", AT_1900),
        seats(53, 2, "CANCELLED_BY_GUEST", AT_1900),
      ]),
    );
    await renderToday(OMAKASE_URL);
    const counter = await screen.findByTestId("today-counter");
    expect(within(counter).getAllByTestId(/^today-counter-line-/)).toHaveLength(1);
    expect(counter).toHaveTextContent(counterAreaFixture.name, { exact: false });
    expect(counter).toHaveTextContent("19:00", { exact: false });
    expect(counter).toHaveTextContent("8/10", { exact: false });
    expect(counter).not.toHaveTextContent("21:15", { exact: false });
    expect(counter).not.toHaveTextContent("10/10", { exact: false });
  });

  it("shows one line per seating that has bookings", async () => {
    withCounter();
    mockDashboard(
      omakase([
        seats(54, 4, "CONFIRMED", AT_1900),
        seats(55, 3, "PENDING", "2026-12-03T20:15:00Z"),
      ]),
    );
    await renderToday(OMAKASE_URL);
    await screen.findByTestId("today-counter");
    expect(screen.getByTestId("today-counter-line-0")).toHaveTextContent("4/10", { exact: false });
    expect(screen.getByTestId("today-counter-line-1")).toHaveTextContent("21:15", { exact: false });
    expect(screen.getByTestId("today-counter-line-1")).toHaveTextContent("3/10", { exact: false });
  });

  it("without counter bookings shows one line with the area and 0/10, no time", async () => {
    withCounter();
    mockDashboard(omakase([]));
    await renderToday(OMAKASE_URL);
    const counter = await screen.findByTestId("today-counter");
    expect(within(counter).getAllByTestId(/^today-counter-line-/)).toHaveLength(1);
    expect(counter).toHaveTextContent(counterAreaFixture.name, { exact: false });
    expect(counter).toHaveTextContent("0/10", { exact: false });
    expect(within(counter).queryByText(/\d{1,2}:\d{2}/)).toBeNull();
  });

  it("is not shown for a shift limited to another area", async () => {
    withCounter();
    mockDashboard(omakase([seats(56, 2, "CONFIRMED", AT_1900)], areaFixture.id));
    await renderToday(OMAKASE_URL);
    await screen.findByTestId("today-timeline");
    expect(screen.queryByTestId("today-counter")).toBeNull();
  });

  it("is shown at 1280 px too and is not pressable", async () => {
    await setWidth(1280);
    withCounter();
    mockDashboard(omakase([seats(57, 8, "CONFIRMED", AT_1900)]));
    await renderToday(OMAKASE_URL);
    const counter = await screen.findByTestId("today-counter");
    expect(counter).toHaveTextContent("8/10", { exact: false });
    expect(within(counter).queryAllByRole("button")).toHaveLength(0);
    expect(within(counter).queryAllByRole("link")).toHaveLength(0);
  });
});

describe("TodayScreen quick Arrivato (04-06 AC 3)", () => {
  const arrived = () => t("reservations:row.arrived");
  /** The quick buttons, as opposed to the row buttons whose names start with the time. */
  const quickButtons = () =>
    screen
      .queryAllByRole("button", { name: nameContaining(arrived()) })
      .filter((b) => !/^\d{1,2}:\d{2}/.test(String(b.props.accessibilityLabel)));
  const quickOf = (guestName: string) =>
    quickButtons().find((b) => String(b.props.accessibilityLabel).includes(guestName));
  const all = [giulia, marco, federico, sara];

  it("is absent at 375 px", async () => {
    backend(all);
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    expect(quickButtons()).toHaveLength(0);
  });

  it("is only on the CONFIRMED and NO_SHOW rows at 1280 px", async () => {
    await setWidth(1280);
    backend(all);
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    expect(quickOf("Marco Bellini")).toBeDefined();
    expect(quickOf("Federico Galli")).toBeDefined();
    expect(quickOf("Giulia Ferretti")).toBeUndefined();
    expect(quickOf("Sara Lombardi")).toBeUndefined();
    expect(quickButtons()).toHaveLength(2);
  });

  it("one press: one seat request with an empty body, chip and KPI before the response", async () => {
    await setWidth(1280);
    const be = backend(all);
    const hold = gate();
    const calls = mockReservationAction(async ({ id: itemId, action: name }) => {
      await hold.promise;
      return be.apply(itemId, ACTION_TARGET_STATUS[name]);
    });
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    const seatedBefore = Number(kpi("seated").props.children);
    await fireEvent.press(quickOf("Marco Bellini") as NonNullable<ReturnType<typeof quickOf>>);
    await waitFor(() => expect(chip(marco.id, "SEATED")).toBeOnTheScreen());
    expect(chip(marco.id, "CONFIRMED")).toBeNull();
    expect(Number(kpi("seated").props.children)).toBe(seatedBefore + 1);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({ id: marco.id, action: "seat", body: {} });
    expect(screen.queryByTestId("form-sheet")).toBeNull();
    expect(quickOf("Marco Bellini")).toBeUndefined(); // seated: no quick action any more

    await act(async () => hold.release());
    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(t("reservations:actions.seat.done"), {
        exact: false,
      }),
    );
    await settle();
    expect(calls).toHaveLength(1);
  });

  it("a NO_SHOW row can be seated", async () => {
    await setWidth(1280);
    const be = backend(all);
    const calls = mockReservationAction(({ id: itemId, action: name }) =>
      be.apply(itemId, ACTION_TARGET_STATUS[name]),
    );
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    await fireEvent.press(quickOf("Federico Galli") as NonNullable<ReturnType<typeof quickOf>>);
    await waitFor(() => expect(calls.map((c) => c.action)).toEqual(["seat"]));
    await waitFor(() => expect(chip(federico.id, "SEATED")).toBeOnTheScreen());
  });

  it("409: the chip and the KPI are restored and the live region says why", async () => {
    await setWidth(1280);
    backend(all);
    const hold = gate();
    mockReservationAction(async () => {
      await hold.promise;
      return problem(409, "INVALID_STATE_TRANSITION");
    });
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    const seatedBefore = Number(kpi("seated").props.children);
    await fireEvent.press(quickOf("Marco Bellini") as NonNullable<ReturnType<typeof quickOf>>);
    await waitFor(() => expect(chip(marco.id, "SEATED")).toBeOnTheScreen());
    await act(async () => hold.release());
    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(t("reservations:errors.INVALID_STATE_TRANSITION"), {
        exact: false,
      }),
    );
    expect(statusRegion().props.accessibilityLiveRegion).toBe("polite");
    expect(chip(marco.id, "CONFIRMED")).toBeOnTheScreen();
    expect(Number(kpi("seated").props.children)).toBe(seatedBefore);
    expect(isDisabled(quickOf("Marco Bellini") as NonNullable<ReturnType<typeof quickOf>>)).toBe(
      false,
    );
  });

  it("5xx: the live region shows the generic error", async () => {
    await setWidth(1280);
    backend(all);
    mockReservationAction(() => problem(500, "INTERNAL_ERROR"));
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    await fireEvent.press(quickOf("Marco Bellini") as NonNullable<ReturnType<typeof quickOf>>);
    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(t("common:errors.generic"), { exact: false }),
    );
    expect(chip(marco.id, "CONFIRMED")).toBeOnTheScreen();
  });

  it("a network error shows the offline message in the live region", async () => {
    await setWidth(1280);
    backend(all);
    mockReservationAction(() => HttpResponse.error());
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    await fireEvent.press(quickOf("Marco Bellini") as NonNullable<ReturnType<typeof quickOf>>);
    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(t("common:state.offline"), { exact: false }),
    );
    expect(chip(marco.id, "CONFIRMED")).toBeOnTheScreen();
  });

  it("the row press still opens the detail at 1280 px and sends nothing", async () => {
    await setWidth(1280);
    backend(all);
    const calls = mockReservationAction();
    const { router } = await renderToday(DINNER_URL);
    await screen.findByTestId("today-timeline");
    await fireEvent.press(screen.getByTestId(`today-row-${marco.id}`));
    expect(await screen.findByText("Page detail CONF03")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/reservations/CONF03");
    expect(calls).toHaveLength(0);
  });
});

describe("TodayScreen offline actions (04-06 AC 4)", () => {
  it("disables Conferma, Rifiuta and Arrivato while offline", async () => {
    await setWidth(1280);
    backend([giulia, marco]);
    const calls = mockReservationAction();
    await renderToday(DINNER_URL);
    await screen.findByTestId("today-requests");
    const quick = screen
      .getAllByRole("button", { name: nameContaining(t("reservations:row.arrived"), "Marco") })
      .find((b) => !/^\d{1,2}:\d{2}/.test(String(b.props.accessibilityLabel))) as NonNullable<
      ReturnType<typeof screen.getAllByRole>[number]
    >;
    expect(isDisabled(action(giulia.id, "confirm", "Giulia Ferretti"))).toBe(false);
    expect(isDisabled(quick)).toBe(false);

    await act(async () => onlineManager.setOnline(false));
    await screen.findByText(t("common:state.offline"));
    expect(isDisabled(action(giulia.id, "confirm", "Giulia Ferretti"))).toBe(true);
    expect(isDisabled(action(giulia.id, "reject", "Giulia Ferretti"))).toBe(true);
    expect(isDisabled(quick)).toBe(true);
    await fireEvent.press(quick);
    await fireEvent.press(action(giulia.id, "confirm", "Giulia Ferretti"));
    await settle();
    expect(screen.queryByTestId("form-sheet")).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------
// Task 05-07: "+" on Oggi (docs/tasks/05-new-reservation-07-today-entry.md AC 1-4; chapter 05
// Shared conventions: Presentation, i18n `today.new`, testIDs `today-new-fab` / `today-new-button`).
// < 1024 px: FAB (`today-new-fab`); >= 1024 px: header button (`today-new-button`); never both.
// Both are buttons named `today:new` and push `/reservations/new`.

const NEW_NAME = () => t("today:new");
const fab = () => screen.queryByTestId("today-new-fab");
const headerButton = () => screen.queryByTestId("today-new-button");
const newButtons = () => screen.queryAllByRole("button", { name: NEW_NAME() });

async function renderTodayWithNew(url = "/") {
  return renderRoutesWithSession(
    {
      index: TodayScreen,
      "reservations/[code]/index": Detail,
      "reservations/new": pageStub("new reservation"),
    },
    url,
  );
}

/** Ancestors of a host element, nearest first. */
function ancestors(el: { parent: unknown }) {
  const list: { props: Record<string, unknown>; parent: unknown }[] = [];
  let node = el.parent as { props: Record<string, unknown>; parent: unknown } | null;
  while (node) {
    list.push(node);
    node = node.parent as typeof node | null;
  }
  return list;
}

describe("TodayScreen new reservation entry (05-07 AC 1)", () => {
  it("375 px: the FAB is there and the header button is not", async () => {
    mockDashboard(threeGroups());
    await renderTodayWithNew();
    await screen.findByTestId("today-shifts");
    expect(fab()).toBeOnTheScreen();
    expect(fab()).toHaveAccessibleName(NEW_NAME());
    expect(headerButton()).toBeNull();
    expect(newButtons()).toHaveLength(1);
  });

  it("1280 px: the header button is there and the FAB is not", async () => {
    await setWidth(1280);
    mockDashboard(threeGroups());
    await renderTodayWithNew();
    await screen.findByTestId("today-shifts");
    expect(headerButton()).toBeOnTheScreen();
    expect(headerButton()).toHaveAccessibleName(NEW_NAME());
    expect(fab()).toBeNull();
    expect(newButtons()).toHaveLength(1);
  });

  it("switches entry when the window crosses 1024 px", async () => {
    mockDashboard(threeGroups());
    await renderTodayWithNew();
    await screen.findByTestId("today-shifts");
    expect(fab()).toBeOnTheScreen();
    await setWidth(1024);
    await waitFor(() => expect(headerButton()).toBeOnTheScreen());
    expect(fab()).toBeNull();
    await setWidth(1023);
    await waitFor(() => expect(fab()).toBeOnTheScreen());
    expect(headerButton()).toBeNull();
  });
});

describe("TodayScreen new reservation navigation (05-07 AC 2)", () => {
  it.each([
    ["FAB at 375 px", 375],
    ["header button at 1280 px", 1280],
  ])("pressing the %s opens /reservations/new", async (_name, width) => {
    await setWidth(width);
    mockDashboard(threeGroups());
    const { router } = await renderTodayWithNew();
    await screen.findByTestId("today-shifts");
    expect(router.getPathname()).toBe("/");
    await fireEvent.press(screen.getByRole("button", { name: NEW_NAME() }));
    expect(await screen.findByText("Page new reservation")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/reservations/new");
  });
});

describe("TodayScreen new reservation entry in every state (05-07 AC 1)", () => {
  const widths = [
    ["375 px", 375, "today-new-fab"],
    ["1280 px", 1280, "today-new-button"],
  ] as const;

  describe.each(widths)("at %s", (_label, width, testID) => {
    beforeEach(async () => {
      await setWidth(width);
    });

    it("is shown while loading", async () => {
      server.use(http.get(RESERVATION_URLS.dashboard, () => new Promise(() => undefined)));
      await renderTodayWithNew();
      await screen.findByRole("progressbar", { name: t("common:state.loading") });
      expect(screen.getByTestId(testID)).toBeOnTheScreen();
      expect(newButtons()).toHaveLength(1);
    });

    it("is shown when the dashboard fails", async () => {
      mockDashboard(() => problem(500, "INTERNAL_ERROR"));
      await renderTodayWithNew();
      await screen.findByText(t("common:state.error"));
      expect(screen.getByTestId(testID)).toBeOnTheScreen();
      expect(newButtons()).toHaveLength(1);
    });

    it("is shown when there are no shifts", async () => {
      mockDashboard(dashboardBody({ shifts: [] }));
      await renderTodayWithNew();
      await screen.findByText(t("today:empty.noShifts"));
      expect(screen.getByTestId(testID)).toBeOnTheScreen();
      expect(newButtons()).toHaveLength(1);
    });

    it("is shown and works offline", async () => {
      mockDashboard(threeGroups());
      const { router } = await renderTodayWithNew();
      await screen.findByTestId(`today-row-${id(10)}`);
      await act(async () => onlineManager.setOnline(false));
      await screen.findByText(t("common:state.offline"));
      expect(screen.getByTestId(testID)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: NEW_NAME() }));
      await waitFor(() => expect(router.getPathname()).toBe("/reservations/new"));
    });
  });
});

describe("TodayScreen new reservation entry size and clearance (05-07 AC 3, 4)", () => {
  const dims = (el: { props: { style?: unknown } }) => {
    const style = StyleSheet.flatten(el.props.style as never) as Record<string, number> | undefined;
    return {
      width: style?.width ?? style?.minWidth ?? 0,
      height: style?.height ?? style?.minHeight ?? 0,
    };
  };

  it("the FAB is a button of at least 44 pt (sizes.fab)", async () => {
    mockDashboard(threeGroups());
    await renderTodayWithNew();
    await screen.findByTestId("today-shifts");
    const button = screen.getByRole("button", { name: NEW_NAME() });
    expect(dims(button).width).toBeGreaterThanOrEqual(44);
    expect(dims(button).height).toBeGreaterThanOrEqual(44);
    expect(dims(button).width).toBeGreaterThanOrEqual(sizes.fab);
  });

  it("the header button is at least 44 pt high", async () => {
    await setWidth(1280);
    mockDashboard(threeGroups());
    await renderTodayWithNew();
    await screen.findByTestId("today-shifts");
    expect(dims(screen.getByRole("button", { name: NEW_NAME() })).height).toBeGreaterThanOrEqual(
      44,
    );
  });

  it("pads the scroll content at the bottom by at least the FAB height", async () => {
    mockDashboard(threeGroups());
    await renderTodayWithNew();
    await screen.findByTestId("today-timeline");
    const paddings = ancestors(screen.getByTestId("today-timeline")).map((node) => {
      const style = StyleSheet.flatten(
        (node.props.contentContainerStyle ?? node.props.style) as never,
      ) as Record<string, number> | undefined;
      return style?.paddingBottom ?? style?.padding ?? 0;
    });
    expect(Math.max(...paddings)).toBeGreaterThanOrEqual(sizes.fab);
  });
});
