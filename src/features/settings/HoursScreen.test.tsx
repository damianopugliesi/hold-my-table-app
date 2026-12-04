/**
 * Task 03-07: HoursScreen, week list and states (docs/tasks/03-setup-07-weekly-shifts.md, chapter 03
 * Shared conventions). The form is covered in ShiftForm.test.tsx, which also renders the screen, so
 * no prop of the form component is dictated.
 *
 * Contract of `src/features/settings/HoursScreen.tsx` (named export `HoursScreen`, no props;
 * `app/(app)/settings/hours.tsx` renders it):
 *  - Root `testID="hours-screen"`, always rendered. A header (role header) named
 *    `settings:hours.title`. Data: `useShifts()` (./shiftsApi), `useAreas()` (floor/api), `useRole()`.
 *  - List (shifts loaded, at least one): seven day sections in ISO order, `testID="hours-day-<1..7>"`
 *    (1 = Monday), each showing the day name `common:weekdays.<n>`; inside, one `testID=
 *    "hours-shift-<id>"` per shift of that dayOfWeek, ordered by `start` (then `lastSeating`). A day
 *    without shifts shows `settings:hours.closed` (days with shifts do not).
 *  - A shift row text includes: the name, `start` and `lastSeating` as `HH:mm`; for ROLLING
 *    `settings:hours.shift.every` (`minutes` = slotInterval); for FIXED every seating time (and not
 *    the interval text); `settings:hours.shift.inactive` only when `active` is false;
 *    `settings:hours.shift.afterMidnight` only when `crossesMidnight` is true; the area name when
 *    `areaId` is set (names from `useAreas()`).
 *  - Loading: `LoadingState` (progressbar named `common:state.loading`). Error (5xx):
 *    `ErrorState` (`common:state.error`, traceId visible, `common:state.retry` refetches). Network
 *    error: `OfflineBanner` (`common:state.offline`). Empty (no shifts): `EmptyState` with title
 *    `settings:hours.empty.title`; the OWNER still gets the add button.
 *  - OWNER: button `settings:hours.add` (screen level) and, inside each shift row, a button
 *    `settings:hours.shift.edit` (exact name, no interpolation). Non-OWNER (or role loading): neither
 *    button is rendered, `ReadOnlyNotice` (`common:state.readOnly`) is shown (not while the role
 *    loads).
 *  - A `403 FORBIDDEN` from a mutation: `ReadOnlyNotice` appears and `['me']` is refetched.
 *  - Success of create / edit: polite live region `testID="hours-status"` (always mounted, empty
 *    until then, `accessibilityLiveRegion` polite) shows `settings:hours.saved`; after a delete
 *    `settings:hours.deleted`.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";

import { i18n } from "@/i18n";
import { settle } from "@/test/act";
import { duplicates, nameContaining, nameStarting } from "@/test/names";
import { problem } from "@/test/problem";
import { renderWithSession } from "@/test/renderWithSession";
import {
  type Shift,
  SETUP_URLS,
  areaFixture,
  counterAreaFixture,
  intercept,
  mockSetupApi,
  shiftFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { HoursScreen } from "./HoursScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const wd = (n: number) => t(`common:weekdays.${n}`);
// Row action names include the shift and day (A-6): match the key's stem, not the whole phrase.
const editStem = nameStarting(t("settings:hours.shift.edit").split("{{")[0]);

const shift = (id: number, over: Partial<Shift>): Shift => ({
  ...shiftFixture,
  id: `cccccccc-0000-4000-8000-0000000000${String(id).padStart(2, "0")}`,
  ...over,
});

const lunchInactive = shift(10, {
  name: "Pranzo",
  dayOfWeek: 2,
  start: "12:00",
  lastSeating: "13:30",
  slotInterval: 15,
  active: false,
});
const dinner = shift(11, {
  name: "Cena",
  dayOfWeek: 2,
  start: "19:00",
  lastSeating: "22:00",
  slotInterval: 15,
});
const omakase = shift(12, {
  name: "Omakase",
  dayOfWeek: 5,
  start: "19:00",
  lastSeating: "21:15",
  seatingMode: "FIXED",
  slotInterval: null,
  seatings: ["19:00", "21:15"],
  areaId: counterAreaFixture.id,
});
const aperitivo = shift(13, {
  name: "Aperitivo",
  dayOfWeek: 5,
  start: "17:30",
  lastSeating: "18:30",
  slotInterval: 30,
  areaId: areaFixture.id,
});
const lateNight = shift(14, {
  name: "Dopocena",
  dayOfWeek: 6,
  start: "22:00",
  lastSeating: "01:00",
  crossesMidnight: true,
  slotInterval: 45,
});
// Deliberately out of order: the screen sorts.
const week = [omakase, dinner, lateNight, aperitivo, lunchInactive];

beforeEach(async () => {
  await setWidth(375);
});

async function openWeek(
  shifts: Shift[] = week,
  roles: Parameters<typeof renderWithSession>[1] = {},
) {
  const api = mockSetupApi({ shifts });
  const view = await renderWithSession(<HoursScreen />, roles);
  return { api, ...view };
}

const day = (n: number) => screen.getByTestId(`hours-day-${n}`);
const row = (s: Shift) => screen.getByTestId(`hours-shift-${s.id}`);
const shiftIdsIn = (el: ReturnType<typeof day>) =>
  within(el)
    .queryAllByTestId(/^hours-shift-/)
    .map((e) => String(e.props.testID));

describe("HoursScreen week", () => {
  it("shows Monday to Sunday in ISO order, each with its name", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    expect(screen.getByTestId("hours-screen")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: t("settings:hours.title") })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^hours-day-\d$/).map((e) => String(e.props.testID))).toEqual(
      [1, 2, 3, 4, 5, 6, 7].map((n) => `hours-day-${n}`),
    );
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      expect(day(n)).toHaveTextContent(t(`common:weekdays.${n}`), { exact: false });
    }
  });

  it("groups shifts by ISO dayOfWeek in start order", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    expect(shiftIdsIn(day(2))).toEqual([
      `hours-shift-${lunchInactive.id}`,
      `hours-shift-${dinner.id}`,
    ]);
    expect(shiftIdsIn(day(5))).toEqual([
      `hours-shift-${aperitivo.id}`,
      `hours-shift-${omakase.id}`,
    ]);
    expect(shiftIdsIn(day(6))).toEqual([`hours-shift-${lateNight.id}`]);
    for (const n of [1, 3, 4, 7]) expect(shiftIdsIn(day(n))).toEqual([]);
  });

  it("shows 'closed' only on the days without shifts", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    for (const n of [1, 3, 4, 7]) {
      expect(day(n)).toHaveTextContent(t("settings:hours.closed"), { exact: false });
    }
    for (const n of [2, 5, 6]) {
      expect(day(n)).not.toHaveTextContent(t("settings:hours.closed"), { exact: false });
    }
  });

  it("describes a ROLLING shift with its times and interval", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    const el = row(dinner);
    expect(el).toHaveTextContent("Cena", { exact: false });
    expect(el).toHaveTextContent("19:00", { exact: false });
    expect(el).toHaveTextContent("22:00", { exact: false });
    expect(el).toHaveTextContent(t("settings:hours.shift.every", { minutes: 15 }), {
      exact: false,
    });
    expect(el).not.toHaveTextContent(t("settings:hours.shift.inactive"), { exact: false });
    expect(el).not.toHaveTextContent(t("settings:hours.shift.afterMidnight"), { exact: false });
  });

  it("describes a FIXED shift with its seating times, the area name and no interval", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${omakase.id}`);
    const el = row(omakase);
    expect(el).toHaveTextContent("Omakase", { exact: false });
    expect(el).toHaveTextContent("19:00", { exact: false });
    expect(el).toHaveTextContent("21:15", { exact: false });
    expect(el).toHaveTextContent(counterAreaFixture.name, { exact: false });
    expect(el).not.toHaveTextContent(t("settings:hours.shift.every", { minutes: 15 }), {
      exact: false,
    });
  });

  it("shows the area name of a ROLLING shift limited to an area", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${aperitivo.id}`);
    expect(row(aperitivo)).toHaveTextContent(areaFixture.name, { exact: false });
    expect(row(dinner)).not.toHaveTextContent(areaFixture.name, { exact: false });
  });

  it("marks an inactive shift", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${lunchInactive.id}`);
    expect(row(lunchInactive)).toHaveTextContent(t("settings:hours.shift.inactive"), {
      exact: false,
    });
    expect(row(dinner)).not.toHaveTextContent(t("settings:hours.shift.inactive"), { exact: false });
  });

  it("shows a shift that ends after midnight as such", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${lateNight.id}`);
    const el = row(lateNight);
    expect(el).toHaveTextContent("22:00", { exact: false });
    expect(el).toHaveTextContent("01:00", { exact: false });
    expect(el).toHaveTextContent(t("settings:hours.shift.afterMidnight"), { exact: false });
  });

  it.each([375, 1280])("renders the week at %i px", async (width) => {
    await setWidth(width);
    await openWeek();
    expect(await screen.findByTestId(`hours-shift-${dinner.id}`)).toBeOnTheScreen();
  });
});

describe("HoursScreen states", () => {
  it("shows the loading state until the list arrives", async () => {
    mockSetupApi({ shifts: week });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", SETUP_URLS.shifts, async () => {
      await gate;
      return undefined;
    });
    await renderWithSession(<HoursScreen />);
    expect(screen.getByTestId("hours-screen")).toBeOnTheScreen();
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    release();
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the error state with the trace id and retries", async () => {
    mockSetupApi({ shifts: week });
    const calls = intercept("get", SETUP_URLS.shifts, ({ n }) =>
      n === 1 ? problem(500, "INTERNAL_ERROR", { traceId: "trace-hours-1" }) : undefined,
    );
    await renderWithSession(<HoursScreen />);
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(screen.getByText(/trace-hours-1/)).toBeOnTheScreen();
    expect(screen.queryByTestId("hours-day-1")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    expect(calls.n).toBe(2);
  });

  it("shows the offline banner on a network error", async () => {
    mockSetupApi({ shifts: week });
    intercept("get", SETUP_URLS.shifts, () => HttpResponse.error());
    await renderWithSession(<HoursScreen />);
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.queryByTestId(`hours-shift-${dinner.id}`)).toBeNull();
  });

  it("shows the empty state with the add button for the OWNER", async () => {
    await openWeek([]);
    expect(await screen.findByText(t("settings:hours.empty.title"))).toBeOnTheScreen();
    await fireEvent.press(await screen.findByRole("button", { name: t("settings:hours.add") }));
    expect(await screen.findByTestId("form-sheet")).toBeOnTheScreen();
  });

  it("shows the empty state to a non-OWNER without add button, with the notice", async () => {
    await openWeek([], { roles: "STAFF" });
    expect(await screen.findByText(t("settings:hours.empty.title"))).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
    expect(screen.queryByRole("button", { name: t("settings:hours.add") })).toBeNull();
  });

  it("has an always-mounted, empty polite status region", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    const status = screen.getByTestId("hours-status");
    expect(status.props.accessibilityLiveRegion).toBe("polite");
    expect(status).not.toHaveTextContent(t("settings:hours.saved"), { exact: false });
  });
});

describe("HoursScreen controls", () => {
  it("an OWNER sees the add button and an edit button on every shift", async () => {
    await openWeek();
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    expect(screen.getByRole("button", { name: t("settings:hours.add") })).toBeOnTheScreen();
    for (const s of week) {
      expect(
        within(row(s)).getByRole("button", { name: nameContaining(s.name) }),
      ).toBeOnTheScreen();
    }
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
  });

  it.each(["MANAGER", "STAFF"] as const)(
    "%s sees the list and the notice, no add, no edit, no sheet",
    async (role) => {
      await openWeek(week, { roles: role });
      await screen.findByTestId(`hours-shift-${dinner.id}`);
      await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
      expect(screen.getByTestId(`hours-shift-${omakase.id}`)).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: t("settings:hours.add") })).toBeNull();
      expect(screen.queryByRole("button", { name: editStem })).toBeNull();
      expect(screen.queryByTestId("form-sheet")).toBeNull();
    },
  );

  it("offers no controls while the role is still loading", async () => {
    mockSetupApi({ shifts: week });
    let release: () => void = () => {};
    const meGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await renderWithSession(<HoursScreen />, { roles: "OWNER", meGate });
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    await settle(20);
    expect(screen.queryByRole("button", { name: t("settings:hours.add") })).toBeNull();
    expect(screen.queryByRole("button", { name: editStem })).toBeNull();
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    release();
    expect(await screen.findByRole("button", { name: t("settings:hours.add") })).toBeOnTheScreen();
  });

  it("a 403 FORBIDDEN from a mutation shows the notice and refetches /me", async () => {
    mockSetupApi({ shifts: week });
    intercept("delete", `${SETUP_URLS.shifts}/:id`, () => problem(403, "FORBIDDEN"));
    const { meCalls } = await renderWithSession(<HoursScreen />);
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    expect(meCalls.n).toBe(1);

    await fireEvent.press(
      within(row(dinner)).getByRole("button", { name: nameContaining(dinner.name) }),
    );
    const sheet = await screen.findByTestId("form-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: t("settings:hours.form.delete") }),
    );
    await fireEvent.press(
      await within(screen.getByTestId("form-sheet")).findByRole("button", {
        name: t("settings:hours.delete.confirm"),
      }),
    );

    await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
    await waitFor(() => expect(meCalls.n).toBeGreaterThanOrEqual(2));
  });
});

describe("HoursScreen row actions (chapter 03 QA A-6)", () => {
  it("names every shift edit button after the shift and its day, with no duplicate", async () => {
    // Same shift name on two days: only the day tells the buttons apart.
    const dinnerWednesday = shift(15, { name: "Cena", dayOfWeek: 3, start: "19:00" });
    const all = [...week, dinnerWednesday];
    await openWeek(all);
    await screen.findByTestId(`hours-shift-${dinner.id}`);
    for (const s of all) {
      expect(
        within(row(s)).getByRole("button", {
          name: nameContaining(s.name, wd(s.dayOfWeek)),
        }),
      ).toBeOnTheScreen();
    }
    const names = screen.getAllByRole("button").map((el) => String(el.props.accessibilityLabel));
    expect(duplicates(names)).toEqual([]);
  });
});
