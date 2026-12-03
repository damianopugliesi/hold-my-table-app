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
 *  - i18n keys read here: today:shift.none, today:kpi.{reservations,covers,pending,seated},
 *    today:updatedAt, today:empty.{noShifts,timeline}; reservations:status.*, reservations:late;
 *    common:state.{loading,error,retry,traceId,offline}.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse, http } from "msw";
import { Text } from "react-native";
import { useLocalSearchParams } from "expo-router";

import { i18n } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { renderRoutesWithSession } from "@/test/renderRoutes";
import {
  type DashboardBody,
  type DashboardResolver,
  type DashboardShift,
  type ReservationItem,
  RESERVATION_URLS,
  dashboardBody,
  dashboardShift,
  mockDashboard,
  reservationItem,
} from "@/test/reservationHandlers";
import { server } from "@/test/server";
import { mockSetupApi } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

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
    .getAllByTestId(/^today-row-/)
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
