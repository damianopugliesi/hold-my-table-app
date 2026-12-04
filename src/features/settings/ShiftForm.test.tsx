/**
 * Task 03-07: shift create / edit / delete, driven through `HoursScreen` (OWNER). Design decisions
 * (approved): a shift is created for several days at once (one POST per selected day, sequential,
 * a failed day is reported and the form stays open with the failed days selected); an existing
 * shift is edited one at a time; there is no unsaved-changes guard.
 *
 * Contract of `src/features/settings/ShiftForm.tsx` (internal to the screen; props not dictated):
 *  - Opened in `FormSheet` (testID `form-sheet`): by button `settings:hours.add` (create) or by the
 *    button `settings:hours.shift.edit` of a shift row (edit, fields prefilled). Sheet titles
 *    `settings:hours.form.createTitle` / `editTitle`. Fields (found inside the sheet):
 *      - text input labelled `settings:hours.form.name`;
 *      - group `testID="hours-form-days"` (label `settings:hours.form.days`) with seven checkboxes
 *        named `common:weekdays.<1..7>` (accessibilityState.checked). Create: none checked, any
 *        number can be toggled. Edit: the shift's day is checked and the group is a single choice
 *        (pressing another day moves the check; exactly one day stays checked);
 *      - time inputs labelled `settings:hours.form.start` and `settings:hours.form.lastSeating`,
 *        `HH:mm` 24 h, numeric keyboard (`keyboardType` containing "numeric" / "number", or
 *        `inputMode="numeric"`);
 *      - `SegmentedControl` `testID="hours-form-mode"` (label `settings:hours.form.mode`), radios
 *        `settings:hours.mode.ROLLING` (default) / `FIXED`;
 *      - ROLLING only: `SegmentedControl` `testID="hours-form-interval"` (label
 *        `settings:hours.form.interval`), radios named `settings:hours.form.intervalOption`
 *        (`minutes` 15 / 30 / 45; default 15);
 *      - FIXED only: group `testID="hours-form-seatings"` (label `settings:hours.form.seatings`)
 *        with a time input labelled `settings:hours.form.seatingInput`, a button
 *        `settings:hours.form.addSeating` (adds the typed time to the list and clears the input)
 *        and, for each added time, its `HH:mm` text and a button `settings:hours.form.removeSeating`
 *        (`time`). The ROLLING group is not rendered in FIXED and vice versa;
 *      - text inputs labelled `settings:hours.form.duration` and `settings:hours.form.maxCovers`
 *        (optional, empty = field omitted from the request);
 *      - radiogroup `testID="hours-form-area"` (label `settings:hours.form.area`) with a radio
 *        `settings:hours.form.allAreas` (default, `areaId: null`) and one radio per area (name =
 *        area name, from `useAreas()`);
 *      - a React Native `Switch` labelled `settings:hours.form.active` (default on, `valueChange`);
 *      - buttons `settings:hours.form.save` and `settings:hours.form.cancel`; in edit also
 *        `settings:hours.form.delete`.
 *  - Create: for each selected day in ascending order `POST /shifts` with exactly
 *    `{ areaId, name, dayOfWeek, start, lastSeating, seatingMode, active }` plus, ROLLING:
 *    `slotInterval` (no `seatings` key), FIXED: `seatings` sorted ascending (no `slotInterval`
 *    key), plus `durationMin` / `maxCovers` as numbers only when filled. Start and last seating
 *    are asked in both modes. Name is trimmed. All created: the sheet closes, the list is
 *    refetched, `hours-status` shows `settings:hours.saved`.
 *  - Partial failure (some days answered with an error): the sheet stays open, the created days
 *    are unchecked, the failed days stay checked, every other input is kept; the form alert
 *    `testID="hours-form-error"` (role alert) shows `settings:hours.form.partialFailure` with
 *    `created` and `failed` = the weekday names (`common:weekdays.<n>`, ascending) joined with ", ",
 *    plus the message of the error (`settings:hours.errors.SHIFT_OVERLAP` for 409 SHIFT_OVERLAP,
 *    otherwise as below). Saving again sends POSTs only for the failed days. The created shifts are
 *    already in the list behind (refetch).
 *  - Edit: `PATCH /shifts/{id}` with `version` read with the list plus the edited fields
 *    (`dayOfWeek` is the single selected day). Switching mode FIXED/ROLLING sends the new mode with
 *    its own field and not the other one's. Closes on success.
 *  - Client validation (shiftSchema): no request, the offending field `aria-invalid`
 *    (name, start, lastSeating, duration, maxCovers inputs), the days group / seatings group
 *    show the message text (`settings:hours.errors.daysRequired` / `seatingsRequired`).
 *  - Errors (form-level ones in `testID="hours-form-error"`, sheet stays, input kept):
 *    `400 VALIDATION_ERROR` `errors[]` on `name` -> server message as text, input `aria-invalid`
 *    (unknown field -> form alert); `400 SEATINGS_OVERLAP` -> `settings:hours.errors.SEATINGS_OVERLAP`
 *    as text inside the seatings group, NOT in the form alert (FIXED), the group `aria-invalid`;
 *    `409 SHIFT_OVERLAP` -> `settings:hours.errors.SHIFT_OVERLAP`; `409 CONCURRENT_MODIFICATION` ->
 *    `common:errors.CONCURRENT_MODIFICATION` + refetch, input kept, next save uses the new
 *    `version`; `404` -> sheet closes, list refetched, `common:errors.NOT_FOUND` shown; other
 *    failure -> `common:errors.generic`; network error -> `common:state.offline` banner, sheet
 *    stays.
 *  - Delete (edit sheet): button `settings:hours.form.delete` replaces the sheet content (still one
 *    `form-sheet`) with a confirmation: button `settings:hours.delete.confirm` and
 *    `settings:hours.form.cancel`; nothing is sent before the confirm. Success closes the sheet,
 *    refetches, status `settings:hours.deleted`.
 *  - One request per double press: save and confirm are disabled while pending and a repeated
 *    Enter (`submitEditing`) in the same state sends nothing more.
 */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";
import { Platform } from "react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { spyOnFocus } from "@/test/focusSpy";
import { nameContaining } from "@/test/names";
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

const omakase: Shift = {
  ...shiftFixture,
  id: "cccccccc-0000-4000-8000-000000000002",
  name: "Omakase",
  dayOfWeek: 5,
  start: "19:00",
  lastSeating: "21:15",
  seatingMode: "FIXED",
  slotInterval: null,
  seatings: ["19:00", "21:15"],
  areaId: counterAreaFixture.id,
  durationMin: null,
  maxCovers: null,
};

beforeEach(async () => {
  await setWidth(375);
});

async function renderHours(shifts: Shift[] = [shiftFixture]) {
  const api = mockSetupApi({ shifts });
  const view = await renderWithSession(<HoursScreen />);
  await screen.findByTestId(`hours-shift-${shifts[0].id}`);
  await screen.findByRole("button", { name: t("settings:hours.add") });
  return { api, ...view };
}

const sheet = () => screen.getByTestId("form-sheet");
const input = (key: string) => within(sheet()).getByLabelText(t(`settings:hours.form.${key}`));
const saveButton = () =>
  within(sheet()).getByRole("button", { name: t("settings:hours.form.save") });
const closed = () => waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
const radio = (name: string) => within(sheet()).getByRole("radio", { name });
const checked = (el: { props: { accessibilityState?: unknown } }) =>
  (el.props.accessibilityState as { checked?: boolean } | undefined)?.checked === true;
const dayBox = (n: number) => within(sheet()).getByRole("checkbox", { name: wd(n) });
const checkedDays = () => [1, 2, 3, 4, 5, 6, 7].filter((n) => checked(dayBox(n)));

async function openCreate() {
  await fireEvent.press(screen.getByRole("button", { name: t("settings:hours.add") }));
  await screen.findByTestId("form-sheet");
}

async function openEdit(s: Shift) {
  const row = screen.getByTestId(`hours-shift-${s.id}`);
  await fireEvent.press(within(row).getByRole("button", { name: nameContaining(s.name) }));
  await screen.findByTestId("form-sheet");
}

async function pickDays(...days: number[]) {
  for (const n of days) await fireEvent.press(dayBox(n));
}

async function fillBasics(name = "Brunch", start = "11:00", last = "13:30") {
  await fireEvent.changeText(input("name"), name);
  await fireEvent.changeText(input("start"), start);
  await fireEvent.changeText(input("lastSeating"), last);
}

async function chooseMode(mode: "ROLLING" | "FIXED") {
  await fireEvent.press(radio(t(`settings:hours.mode.${mode}`)));
}

async function addSeating(time: string) {
  await fireEvent.changeText(input("seatingInput"), time);
  await fireEvent.press(
    within(sheet()).getByRole("button", { name: t("settings:hours.form.addSeating") }),
  );
}

const posts = (api: ReturnType<typeof mockSetupApi>) => api.requestsTo("POST", "/shifts");
const dayOf = (r: { body: unknown }) => (r.body as { dayOfWeek: number }).dayOfWeek;

function gated() {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { gate, release: () => release() };
}

describe("create shift: form", () => {
  it("opens an empty sheet with sensible defaults", async () => {
    await renderHours();
    await openCreate();
    expect(within(sheet()).getByText(t("settings:hours.form.createTitle"))).toBeOnTheScreen();
    expect(input("name").props.value ?? "").toBe("");
    expect(input("start").props.value ?? "").toBe("");
    expect(checkedDays()).toEqual([]);
    expect(checked(radio(t("settings:hours.mode.ROLLING")))).toBe(true);
    expect(checked(radio(t("settings:hours.form.intervalOption", { minutes: 15 })))).toBe(true);
    expect(checked(radio(t("settings:hours.form.allAreas")))).toBe(true);
    expect(input("active").props.value).toBe(true);
    expect(within(sheet()).queryByTestId("hours-form-seatings")).toBeNull();
    expect(
      within(sheet()).queryByRole("button", { name: t("settings:hours.form.delete") }),
    ).toBeNull();
  });

  it("labels the time inputs and asks for a numeric keyboard", async () => {
    await renderHours();
    await openCreate();
    for (const key of ["start", "lastSeating"]) {
      const el = input(key);
      const kb = String(el.props.keyboardType ?? "");
      const mode = String(el.props.inputMode ?? "");
      expect(/numeric|number/.test(kb) || mode === "numeric").toBe(true);
    }
    await chooseMode("FIXED");
    const seating = input("seatingInput");
    expect(
      /numeric|number/.test(String(seating.props.keyboardType ?? "")) ||
        seating.props.inputMode === "numeric",
    ).toBe(true);
  });

  it("lists the areas and 'whole venue' in the area picker", async () => {
    await renderHours();
    await openCreate();
    const group = within(sheet()).getByTestId("hours-form-area");
    expect(group.props.accessibilityRole).toBe("radiogroup");
    expect(
      within(group)
        .getAllByRole("radio")
        .map((r) => String(r.props.accessibilityLabel ?? r.props["aria-label"] ?? "")),
    ).toEqual([t("settings:hours.form.allAreas"), areaFixture.name, counterAreaFixture.name]);
  });

  it("shows ROLLING and FIXED fields exclusively", async () => {
    await renderHours();
    await openCreate();
    expect(within(sheet()).getByTestId("hours-form-interval")).toBeOnTheScreen();
    await chooseMode("FIXED");
    expect(within(sheet()).queryByTestId("hours-form-interval")).toBeNull();
    expect(within(sheet()).getByTestId("hours-form-seatings")).toBeOnTheScreen();
    await chooseMode("ROLLING");
    expect(within(sheet()).queryByTestId("hours-form-seatings")).toBeNull();
  });

  it("closes without a request from the close button", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics();
    await fireEvent.press(within(sheet()).getByRole("button", { name: t("common:sheet.close") }));
    await closed();
    expect(posts(api)).toHaveLength(0);
  });
});

describe("create shift: requests", () => {
  it("ROLLING on three days: three POSTs, same body, different dayOfWeek, in order", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics("  Brunch ");
    await pickDays(5, 2, 4);
    await fireEvent.press(radio(t("settings:hours.form.intervalOption", { minutes: 30 })));
    await fireEvent.press(saveButton());
    await closed();
    const sent = posts(api);
    expect(sent).toHaveLength(3);
    expect(sent.map(dayOf)).toEqual([2, 4, 5]);
    for (const day of [2, 4, 5]) {
      expect(sent.find((r) => dayOf(r) === day)?.body).toEqual({
        areaId: null,
        name: "Brunch",
        dayOfWeek: day,
        start: "11:00",
        lastSeating: "13:30",
        seatingMode: "ROLLING",
        slotInterval: 30,
        active: true,
      });
    }
    expect(api.state.shifts.filter((s) => s.name === "Brunch")).toHaveLength(3);
    expect(await screen.findByTestId("hours-status")).toHaveTextContent(t("settings:hours.saved"), {
      exact: false,
    });
  });

  it("sends the optional fields, the area and the inactive flag when set", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics("Pranzo", "12:00", "14:00");
    await pickDays(1);
    await fireEvent.press(radio(t("settings:hours.form.intervalOption", { minutes: 45 })));
    await fireEvent.changeText(input("duration"), "75");
    await fireEvent.changeText(input("maxCovers"), "20");
    await fireEvent.press(radio(counterAreaFixture.name));
    await fireEvent(input("active"), "valueChange", false);
    await fireEvent.press(saveButton());
    await closed();
    expect(posts(api)[0].body).toEqual({
      areaId: counterAreaFixture.id,
      name: "Pranzo",
      dayOfWeek: 1,
      start: "12:00",
      lastSeating: "14:00",
      seatingMode: "ROLLING",
      slotInterval: 45,
      durationMin: 75,
      maxCovers: 20,
      active: false,
    });
  });

  it("FIXED sends the seatings sorted and no interval", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics("Omakase", "19:00", "21:15");
    await pickDays(5);
    await chooseMode("FIXED");
    await addSeating("21:15");
    await addSeating("19:00");
    const group = within(sheet()).getByTestId("hours-form-seatings");
    expect(within(group).getByText("21:15")).toBeOnTheScreen();
    expect(within(group).getByText("19:00")).toBeOnTheScreen();
    expect(input("seatingInput").props.value ?? "").toBe("");
    await fireEvent.press(saveButton());
    await closed();
    expect(posts(api)[0].body).toEqual({
      areaId: null,
      name: "Omakase",
      dayOfWeek: 5,
      start: "19:00",
      lastSeating: "21:15",
      seatingMode: "FIXED",
      seatings: ["19:00", "21:15"],
      active: true,
    });
  });

  it("removes a seating before saving", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics("Omakase", "19:00", "21:15");
    await pickDays(5);
    await chooseMode("FIXED");
    await addSeating("19:00");
    await addSeating("21:15");
    await fireEvent.press(
      within(sheet()).getByRole("button", {
        name: t("settings:hours.form.removeSeating", { time: "21:15" }),
      }),
    );
    expect(within(sheet()).queryByText("21:15")).toBeNull();
    await fireEvent.press(saveButton());
    await closed();
    expect((posts(api)[0].body as { seatings: string[] }).seatings).toEqual(["19:00"]);
  });

  it("sends the requests one after the other", async () => {
    await renderHours();
    const { gate, release } = gated();
    const calls = intercept("post", SETUP_URLS.shifts, async ({ n }) => {
      if (n === 1) await gate;
      return undefined;
    });
    await openCreate();
    await fillBasics();
    await pickDays(1, 2, 3);
    await fireEvent.press(saveButton());
    await settle(30);
    expect(calls.n).toBe(1);
    release();
    await closed();
    expect(calls.n).toBe(3);
  });
});

describe("create shift: several days, partial failure", () => {
  async function failMiddleDay() {
    const view = await renderHours();
    intercept(
      "post",
      SETUP_URLS.shifts,
      ({ n }) => (n === 2 ? problem(409, "SHIFT_OVERLAP") : undefined),
      {
        record: true,
      },
    );
    await openCreate();
    await fillBasics();
    await pickDays(2, 3, 4);
    await fireEvent.press(saveButton());
    return view;
  }

  it("says which days were created and which failed, and stays open with the failed ones selected", async () => {
    const { api } = await failMiddleDay();
    const alert = await within(sheet()).findByTestId("hours-form-error");
    expect(alert).toHaveTextContent(
      t("settings:hours.form.partialFailure", { created: `${wd(2)}, ${wd(4)}`, failed: wd(3) }),
      { exact: false },
    );
    expect(alert).toHaveTextContent(t("settings:hours.errors.SHIFT_OVERLAP"), { exact: false });
    expect(posts(api).map(dayOf)).toEqual([2, 3, 4]);
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
    expect(checkedDays()).toEqual([3]);
    expect(input("name").props.value).toBe("Brunch");
    expect(input("start").props.value).toBe("11:00");
    expect(input("lastSeating").props.value).toBe("13:30");
    expect(isDisabled(saveButton())).toBe(false);
    // The created days are already in the list behind the sheet.
    await waitFor(() =>
      expect(api.state.shifts.filter((s) => s.name === "Brunch")).toHaveLength(2),
    );
    const createdIds = api.state.shifts.filter((s) => s.name === "Brunch").map((s) => s.id);
    for (const id of createdIds)
      expect(
        await screen.findByTestId(`hours-shift-${id}`, { includeHiddenElements: true }),
      ).toBeOnTheScreen();
  });

  // A-5: at 1280 x 800 the alert sat at the top of a scrolled sheet, out of view. Visibility is
  // checked in Playwright (e2e/setupSheets.spec.ts); here: the alert is the focus target (so the
  // browser scrolls it into view) and exactly one alert is announced.
  it("moves focus to the alert and announces it once", async () => {
    const focus = await spyOnFocus();
    await renderHours();
    intercept("post", SETUP_URLS.shifts, ({ n }) =>
      n === 2 ? problem(409, "SHIFT_OVERLAP") : undefined,
    );
    await openCreate();
    await fillBasics();
    await pickDays(2, 3, 4);
    focus.clear();
    await fireEvent.press(saveButton());
    await within(sheet()).findByTestId("hours-form-error");
    await waitFor(() => {
      const targets = focus.focused();
      expect(targets.length).toBeGreaterThan(0);
      expect(targets[targets.length - 1].testID).toBe("hours-form-error");
    });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(within(sheet()).getAllByRole("alert")).toHaveLength(1);
  });

  it("saving again sends only the failed day and then closes", async () => {
    const { api } = await failMiddleDay();
    await within(sheet()).findByTestId("hours-form-error");
    await fireEvent.press(saveButton());
    await closed();
    expect(posts(api).map(dayOf)).toEqual([2, 3, 4, 3]);
    expect(api.state.shifts.filter((s) => s.name === "Brunch")).toHaveLength(3);
  });

  it("a single day refused by SHIFT_OVERLAP shows the form alert and keeps the sheet", async () => {
    await renderHours();
    intercept("post", SETUP_URLS.shifts, () => problem(409, "SHIFT_OVERLAP"));
    await openCreate();
    await fillBasics();
    await pickDays(3);
    await fireEvent.press(saveButton());
    const alert = await within(sheet()).findByTestId("hours-form-error");
    expect(alert).toHaveTextContent(t("settings:hours.errors.SHIFT_OVERLAP"), { exact: false });
    expect(checkedDays()).toEqual([3]);
    expect(input("name").props.value).toBe("Brunch");
  });
});

describe("create shift: errors", () => {
  it("puts SEATINGS_OVERLAP on the seatings field, not in the form alert", async () => {
    await renderHours();
    intercept("post", SETUP_URLS.shifts, () => problem(400, "SEATINGS_OVERLAP"));
    await openCreate();
    await fillBasics("Omakase", "19:00", "20:00");
    await pickDays(5);
    await chooseMode("FIXED");
    await fireEvent.changeText(input("duration"), "120");
    await addSeating("19:00");
    await addSeating("20:00");
    await fireEvent.press(saveButton());
    const group = within(sheet()).getByTestId("hours-form-seatings");
    expect(
      await within(group).findByText(t("settings:hours.errors.SEATINGS_OVERLAP")),
    ).toBeOnTheScreen();
    expect(group.props["aria-invalid"]).toBe(true);
    expect(within(sheet()).queryByTestId("hours-form-error")).toBeNull();
    expect(within(group).getByText("20:00")).toBeOnTheScreen();
    expect(input("duration").props.value).toBe("120");
  });

  it("puts a 400 field error on the name, keeping the input", async () => {
    await renderHours();
    intercept("post", SETUP_URLS.shifts, () =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "name", message: "Name is not allowed" }],
      }),
    );
    await openCreate();
    await fillBasics();
    await pickDays(1);
    await fireEvent.press(saveButton());
    expect(await within(sheet()).findByText("Name is not allowed")).toBeOnTheScreen();
    expect(input("name").props["aria-invalid"]).toBe(true);
    expect(input("name").props.value).toBe("Brunch");
  });

  it("shows a form-level alert for a 400 on an unknown field", async () => {
    await renderHours();
    intercept("post", SETUP_URLS.shifts, () =>
      problem(400, "VALIDATION_ERROR", { errors: [{ field: "whatever", message: "Bad" }] }),
    );
    await openCreate();
    await fillBasics();
    await pickDays(1);
    await fireEvent.press(saveButton());
    expect(await within(sheet()).findByTestId("hours-form-error")).toBeOnTheScreen();
    expect(input("name").props["aria-invalid"]).not.toBe(true);
  });

  it("shows a generic alert on a 500 and keeps the sheet and the input", async () => {
    await renderHours();
    intercept("post", SETUP_URLS.shifts, () => problem(500, "INTERNAL_ERROR"));
    await openCreate();
    await fillBasics();
    await pickDays(1);
    await fireEvent.press(saveButton());
    const alert = await within(sheet()).findByTestId("hours-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(input("name").props.value).toBe("Brunch");
    expect(isDisabled(saveButton())).toBe(false);
  });

  it("shows the offline banner on a network error and keeps the sheet", async () => {
    await renderHours();
    intercept("post", SETUP_URLS.shifts, () => HttpResponse.error());
    await openCreate();
    await fillBasics();
    await pickDays(1);
    await fireEvent.press(saveButton());
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
    expect(input("name").props.value).toBe("Brunch");
  });

  it("sends one request when save is pressed twice and when Enter is repeated", async () => {
    const { api } = await renderHours();
    const { gate, release } = gated();
    intercept("post", SETUP_URLS.shifts, async () => {
      await gate;
      return undefined;
    });
    await openCreate();
    await fillBasics();
    await pickDays(1);
    await fireEvent.press(saveButton());
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
    await fireEvent.press(saveButton());
    await fireEvent(input("name"), "submitEditing");
    await fireEvent(input("name"), "submitEditing");
    release();
    await closed();
    expect(posts(api)).toHaveLength(1);
  });
});

describe("create shift: client validation", () => {
  it("blocks a form without days", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics();
    await fireEvent.press(saveButton());
    expect(
      await within(sheet()).findByText(t("settings:hours.errors.daysRequired")),
    ).toBeOnTheScreen();
    expect(posts(api)).toHaveLength(0);
  });

  it.each([
    ["empty", ""],
    ["blank", "   "],
    ["longer than 40", "x".repeat(41)],
  ])("blocks a name that is %s", async (_l, value) => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics(value);
    await pickDays(1);
    await fireEvent.press(saveButton());
    await waitFor(() => expect(input("name").props["aria-invalid"]).toBe(true));
    expect(posts(api)).toHaveLength(0);
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
  });

  it("accepts a name of exactly 40 characters", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics("x".repeat(40));
    await pickDays(1);
    await fireEvent.press(saveButton());
    await closed();
    expect(posts(api)).toHaveLength(1);
  });

  it.each([
    ["start", "25:00"],
    ["start", "9:00"],
    ["lastSeating", "12:75"],
    ["lastSeating", ""],
  ])("blocks an invalid %s %j", async (field, value) => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics();
    await pickDays(1);
    await fireEvent.changeText(input(field), value);
    await fireEvent.press(saveButton());
    await waitFor(() => expect(input(field).props["aria-invalid"]).toBe(true));
    expect(posts(api)).toHaveLength(0);
  });

  it.each([
    ["duration", "14"],
    ["duration", "721"],
    ["maxCovers", "0"],
  ])("blocks %s %j", async (field, value) => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics();
    await pickDays(1);
    await fireEvent.changeText(input(field), value);
    await fireEvent.press(saveButton());
    await waitFor(() => expect(input(field).props["aria-invalid"]).toBe(true));
    expect(posts(api)).toHaveLength(0);
  });

  it("blocks FIXED without any seating", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics();
    await pickDays(1);
    await chooseMode("FIXED");
    await fireEvent.press(saveButton());
    expect(
      await within(sheet()).findByText(t("settings:hours.errors.seatingsRequired")),
    ).toBeOnTheScreen();
    expect(posts(api)).toHaveLength(0);
  });

  it("accepts a shift that ends after midnight", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fillBasics("Dopocena", "22:00", "01:00");
    await pickDays(6);
    await fireEvent.press(saveButton());
    await closed();
    expect(posts(api)).toHaveLength(1);
  });
});

describe("edit shift", () => {
  it("prefills a ROLLING shift: its day is checked, the single choice moves", async () => {
    await renderHours();
    await openEdit(shiftFixture);
    expect(within(sheet()).getByText(t("settings:hours.form.editTitle"))).toBeOnTheScreen();
    expect(input("name").props.value).toBe("Cena");
    expect(input("start").props.value).toBe("19:00");
    expect(input("lastSeating").props.value).toBe("21:30");
    expect(input("duration").props.value).toBe("90");
    expect(input("maxCovers").props.value).toBe("40");
    expect(input("active").props.value).toBe(true);
    expect(checked(radio(t("settings:hours.mode.ROLLING")))).toBe(true);
    expect(checked(radio(t("settings:hours.form.intervalOption", { minutes: 30 })))).toBe(true);
    expect(checked(radio(t("settings:hours.form.allAreas")))).toBe(true);
    expect(checkedDays()).toEqual([3]);
    await fireEvent.press(dayBox(4));
    expect(checkedDays()).toEqual([4]);
  });

  it("prefills a FIXED shift with its seatings and area", async () => {
    await renderHours([omakase]);
    await openEdit(omakase);
    expect(checked(radio(t("settings:hours.mode.FIXED")))).toBe(true);
    const group = within(sheet()).getByTestId("hours-form-seatings");
    expect(within(group).getByText("19:00")).toBeOnTheScreen();
    expect(within(group).getByText("21:15")).toBeOnTheScreen();
    expect(checked(radio(counterAreaFixture.name))).toBe(true);
    expect(checkedDays()).toEqual([5]);
    expect(
      within(sheet()).getByRole("button", { name: t("settings:hours.form.delete") }),
    ).toBeOnTheScreen();
  });

  it("patches with the version, the edited fields and the single selected day", async () => {
    const { api } = await renderHours();
    await openEdit(shiftFixture);
    await fireEvent.changeText(input("name"), "Cena tardi");
    await fireEvent.press(dayBox(4));
    await fireEvent.press(radio(t("settings:hours.form.intervalOption", { minutes: 15 })));
    // The area is not part of PatchShiftRequest: read-only in edit.
    expect(checked(radio(t("settings:hours.form.allAreas")))).toBe(true);
    for (const name of [
      t("settings:hours.form.allAreas"),
      areaFixture.name,
      counterAreaFixture.name,
    ]) {
      expect(isDisabled(radio(name))).toBe(true);
    }
    await fireEvent(input("active"), "valueChange", false);
    await fireEvent.press(saveButton());
    await closed();
    const patches = api.requestsTo("PATCH", `/shifts/${shiftFixture.id}`);
    expect(patches).toHaveLength(1);
    expect(patches[0].body).toMatchObject({
      name: "Cena tardi",
      dayOfWeek: 4,
      slotInterval: 15,
      active: false,
      version: shiftFixture.version,
    });
    expect(patches[0].body).not.toHaveProperty("areaId");
    expect(patches[0].body).not.toHaveProperty("id");
    expect(patches[0].body).not.toHaveProperty("seatings", ["x"]);
    expect(posts(api)).toHaveLength(0);
    expect(await screen.findByTestId("hours-status")).toHaveTextContent(t("settings:hours.saved"), {
      exact: false,
    });
    await waitFor(() =>
      expect(
        within(screen.getByTestId("hours-day-4")).getByTestId(`hours-shift-${shiftFixture.id}`),
      ).toBeOnTheScreen(),
    );
  });

  it("switching ROLLING to FIXED sends the seatings and no interval", async () => {
    const { api } = await renderHours();
    await openEdit(shiftFixture);
    await chooseMode("FIXED");
    await addSeating("19:00");
    await addSeating("20:45");
    await fireEvent.press(saveButton());
    await closed();
    const [patch] = api.requestsTo("PATCH", `/shifts/${shiftFixture.id}`);
    expect(patch.body).toMatchObject({
      seatingMode: "FIXED",
      seatings: ["19:00", "20:45"],
      version: 1,
    });
    expect(patch.body).not.toHaveProperty("slotInterval");
  });

  it("switching FIXED to ROLLING sends the interval and no seatings", async () => {
    const { api } = await renderHours([omakase]);
    await openEdit(omakase);
    await chooseMode("ROLLING");
    await fireEvent.press(radio(t("settings:hours.form.intervalOption", { minutes: 45 })));
    await fireEvent.press(saveButton());
    await closed();
    const [patch] = api.requestsTo("PATCH", `/shifts/${omakase.id}`);
    expect(patch.body).toMatchObject({ seatingMode: "ROLLING", slotInterval: 45, version: 1 });
    expect(patch.body).not.toHaveProperty("seatings");
  });

  it("edits the seatings of a FIXED shift", async () => {
    const { api } = await renderHours([omakase]);
    await openEdit(omakase);
    await fireEvent.press(
      within(sheet()).getByRole("button", {
        name: t("settings:hours.form.removeSeating", { time: "21:15" }),
      }),
    );
    await addSeating("20:30");
    await fireEvent.press(saveButton());
    await closed();
    const [patch] = api.requestsTo("PATCH", `/shifts/${omakase.id}`);
    expect(patch.body).toMatchObject({ seatings: ["19:00", "20:30"], version: 1 });
    expect(patch.body).not.toHaveProperty("slotInterval");
  });

  it("puts SEATINGS_OVERLAP on the seatings field", async () => {
    await renderHours([omakase]);
    intercept("patch", `${SETUP_URLS.shifts}/:id`, () => problem(400, "SEATINGS_OVERLAP"));
    await openEdit(omakase);
    await addSeating("20:00");
    await fireEvent.press(saveButton());
    const group = within(sheet()).getByTestId("hours-form-seatings");
    expect(
      await within(group).findByText(t("settings:hours.errors.SEATINGS_OVERLAP")),
    ).toBeOnTheScreen();
  });

  it("409 SHIFT_OVERLAP shows the form alert", async () => {
    await renderHours();
    intercept("patch", `${SETUP_URLS.shifts}/:id`, () => problem(409, "SHIFT_OVERLAP"));
    await openEdit(shiftFixture);
    await fireEvent.changeText(input("start"), "18:00");
    await fireEvent.press(saveButton());
    const alert = await within(sheet()).findByTestId("hours-form-error");
    expect(alert).toHaveTextContent(t("settings:hours.errors.SHIFT_OVERLAP"), { exact: false });
    expect(input("start").props.value).toBe("18:00");
  });

  it("409 CONCURRENT_MODIFICATION: message, refetch, input kept, next save uses the new version", async () => {
    const { api } = await renderHours();
    const calls = intercept(
      "patch",
      `${SETUP_URLS.shifts}/:id`,
      ({ n }) => {
        if (n !== 1) return undefined;
        api.state.shifts[0] = { ...api.state.shifts[0], version: 2 };
        return problem(409, "CONCURRENT_MODIFICATION");
      },
      { record: true },
    );
    await openEdit(shiftFixture);
    await fireEvent.changeText(input("name"), "Cena nuova");
    const getsBefore = api.requestsTo("GET", "/shifts").length;
    await fireEvent.press(saveButton());
    const alert = await within(sheet()).findByTestId("hours-form-error");
    expect(alert).toHaveTextContent(t("common:errors.CONCURRENT_MODIFICATION"), { exact: false });
    await waitFor(() =>
      expect(api.requestsTo("GET", "/shifts").length).toBeGreaterThan(getsBefore),
    );
    expect(input("name").props.value).toBe("Cena nuova");

    await fireEvent.press(saveButton());
    await closed();
    expect(calls.n).toBe(2);
    const patches = api.requestsTo("PATCH", `/shifts/${shiftFixture.id}`);
    expect(patches[0].body).toMatchObject({ name: "Cena nuova", version: 1 });
    expect(patches[1].body).toMatchObject({ name: "Cena nuova", version: 2 });
  });

  it("404: closes the sheet, refetches the list and says the shift no longer exists", async () => {
    const { api } = await renderHours();
    intercept("patch", `${SETUP_URLS.shifts}/:id`, () => {
      api.state.shifts.splice(0, 1);
      return problem(404, "NOT_FOUND");
    });
    await openEdit(shiftFixture);
    await fireEvent.changeText(input("name"), "Altro");
    await fireEvent.press(saveButton());
    await closed();
    expect(await screen.findByText(t("common:errors.NOT_FOUND"))).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId(`hours-shift-${shiftFixture.id}`)).toBeNull());
  });

  it("sends one request when save is pressed twice", async () => {
    const { api } = await renderHours();
    const { gate, release } = gated();
    intercept("patch", `${SETUP_URLS.shifts}/:id`, async () => {
      await gate;
      return undefined;
    });
    await openEdit(shiftFixture);
    await fireEvent.changeText(input("name"), "Altro");
    await fireEvent.press(saveButton());
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
    await fireEvent.press(saveButton());
    await fireEvent(input("name"), "submitEditing");
    release();
    await closed();
    expect(api.requestsTo("PATCH", `/shifts/${shiftFixture.id}`)).toHaveLength(1);
  });
});

describe("delete shift", () => {
  const confirmButton = () =>
    within(sheet()).getByRole("button", { name: t("settings:hours.delete.confirm") });

  async function openDelete(s: Shift = shiftFixture) {
    await openEdit(s);
    await fireEvent.press(
      within(sheet()).getByRole("button", { name: t("settings:hours.form.delete") }),
    );
    await within(sheet()).findByRole("button", { name: t("settings:hours.delete.confirm") });
  }

  it("asks for confirmation and sends nothing before it", async () => {
    const { api } = await renderHours();
    await openDelete();
    expect(api.requestsTo("DELETE", `/shifts/${shiftFixture.id}`)).toHaveLength(0);
    await fireEvent.press(
      within(sheet()).getByRole("button", { name: t("settings:hours.form.cancel") }),
    );
    await closed();
    expect(api.requestsTo("DELETE", `/shifts/${shiftFixture.id}`)).toHaveLength(0);
    expect(screen.getByTestId(`hours-shift-${shiftFixture.id}`)).toBeOnTheScreen();
  });

  it("deletes after the confirmation, closes and updates the list", async () => {
    const { api } = await renderHours([shiftFixture, omakase]);
    await openDelete(omakase);
    await fireEvent.press(confirmButton());
    await closed();
    expect(api.requestsTo("DELETE", `/shifts/${omakase.id}`)).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId(`hours-shift-${omakase.id}`)).toBeNull());
    expect(screen.getByTestId(`hours-shift-${shiftFixture.id}`)).toBeOnTheScreen();
    expect(await screen.findByTestId("hours-status")).toHaveTextContent(
      t("settings:hours.deleted"),
      { exact: false },
    );
  });

  it("sends one request when the confirmation is pressed twice", async () => {
    const { api } = await renderHours();
    const { gate, release } = gated();
    intercept("delete", `${SETUP_URLS.shifts}/:id`, async () => {
      await gate;
      return undefined;
    });
    await openDelete();
    await fireEvent.press(confirmButton());
    await waitFor(() => expect(isDisabled(confirmButton())).toBe(true));
    await fireEvent.press(confirmButton());
    release();
    await closed();
    expect(api.requestsTo("DELETE", `/shifts/${shiftFixture.id}`)).toHaveLength(1);
  });

  it("shows a generic alert when the delete fails and keeps the shift", async () => {
    const { api } = await renderHours();
    intercept("delete", `${SETUP_URLS.shifts}/:id`, () => problem(500, "INTERNAL_ERROR"));
    await openDelete();
    await fireEvent.press(confirmButton());
    const alert = await within(sheet()).findByTestId("hours-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(api.state.shifts.map((s) => s.id)).toContain(shiftFixture.id);
  });
});

const globals = globalThis as unknown as Record<string, unknown>;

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

describe("ShiftForm Esc typed in a text field (web, task 04-09)", () => {
  let web: ReturnType<typeof installWebDocument>;

  beforeEach(() => {
    web = installWebDocument();
  });
  afterEach(async () => {
    // The session provider cleans up on `document`: unmount before it goes away.
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  it("closes the sheet without saving", async () => {
    const { api } = await renderHours();
    await openCreate();
    await fireEvent.changeText(input("name"), "Brunch");
    await web.escapeInField(input("name"));
    await closed();
    await settle(20);
    expect(api.requestsTo("POST", "/shifts")).toHaveLength(0);
  });

  it("another key typed in the field keeps the sheet open", async () => {
    await renderHours();
    await openCreate();
    await act(async () => {
      await fireEvent(input("name"), "keyDown", { nativeEvent: { key: "a" }, key: "a" });
    });
    expect(sheet()).toBeOnTheScreen();
  });
});
