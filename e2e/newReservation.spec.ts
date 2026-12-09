/**
 * Task 05-04: the new reservation form at `/reservations/new` in a real browser: a stack screen at
 * 375 px, a dialog at 1280 px. Mock: e2e/support/mockApi.ts (`GET /shifts` through the `shifts`
 * option, `POST /reservations` recorded in `reservationCreateBodies`, the dashboard and the
 * `GET /reservations?q=` search serve what was created, so Oggi and the detail agree).
 *
 * Task 05-05 adds the create failures (`createRefusals` option of the mock, answered one request at a
 * time; a `422` is skipped when the body has `force: true`, as the backend does, E8-7): a `422`
 * offers "Forza le regole", whose one forced retry ends on the detail; a `409` never offers it; at
 * 1280 x 520 the alert of a failed save is brought into view inside the scrolling dialog.
 *
 * What the spec proves (chapter 05 Shared conventions, task AC 1-3, 8):
 *  - a booking for today and a walk-in are saved from the form, the detail of the returned code
 *    opens from the cache (no `GET /reservations?q=`), and after closing it the row is in the Oggi
 *    timeline WITHOUT a page reload (Oggi was loaded before the form was opened, so only the
 *    invalidation of `['dashboard']` can have brought the row; `dashboardCalls` grows);
 *  - 1280 px: ONE named dialog, Oggi stays mounted behind it, focus moves in and Esc brings it back
 *    to the element focused before, Annulla closes it too;
 *  - 375 px: a screen with a header and a back arrow, no dialog; validation marks the fields
 *    `aria-invalid` and sends nothing.
 *
 * The browser clock is fixed (`page.clock.setFixedTime`) at 10:00 Rome time, so the result does not
 * depend on the time of day the suite runs: the mock shift is "Cena" 00:00 to 23:30 every 30
 * minutes, today offers the slots from 10:30 on and the last one is always 23:30. The form is
 * opened with the real entry points of Oggi (`today-new-fab` below 1024 px, `today-new-button`
 * from 1024 px), so the opener is the button that was pressed. Elements by role / testID; copy
 * only from the locale files.
 */
import type { Page } from "@playwright/test";

import reservations from "../src/i18n/locales/it/reservations.json";
import common from "../src/i18n/locales/it/common.json";
import { expect, test } from "./support/fixtures";

const n = reservations.new;
const SHIFT_ID = "cccccccc-0000-4000-8000-0000000000e1";
const allDay = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
  id: `cccccccc-0000-4000-8000-0000000000f${dayOfWeek}`,
  areaId: null,
  name: "Cena",
  dayOfWeek,
  start: "00:00",
  lastSeating: "23:30",
  crossesMidnight: false,
  seatingMode: "ROLLING",
  slotInterval: 30,
  seatings: [],
  durationMin: 90,
  maxCovers: 40,
  active: true,
  version: 1,
}));

test.use({
  shifts: [allDay, { scope: "test" }],
  dashboard: {
    shifts: [{ shiftId: SHIFT_ID, name: "Cena", start: "00:00", lastSeating: "23:30", items: [] }],
  },
});

const rows = (page: Page) =>
  page
    .getByTestId("today-timeline")
    .locator('[data-testid^="today-row-"]:not([data-testid$="-action-slot"])');

/** 10:00 in Rome (UTC+1 in December). */
const FIXED_NOW = new Date("2026-12-03T09:00:00Z");

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

/** Oggi first (so its dashboard is cached), then the form through the entry of Oggi. */
async function openFromOggi(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("today-screen")).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  await page.getByTestId(wide ? "today-new-button" : "today-new-fab").click();
  await expect(page.getByTestId("new-reservation-form")).toBeVisible();
}

const submit = (page: Page, mode: "booking" | "walkIn" = "booking") =>
  page.getByRole("button", { name: n.submit[mode] });
/** Labels may end with the "optional" suffix (05b-03): match by prefix. */
const startingWith = (text: string) =>
  new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
const nameField = (page: Page) => page.getByLabel(startingWith(n.guest.name));
const phoneField = (page: Page) => page.getByLabel(startingWith(n.guest.phone));
const lastSlot = (page: Page) =>
  page.getByTestId("new-reservation-slots").getByRole("radio").last();

test.describe("booking and walk-in appear in Oggi without a reload", () => {
  test("a booking for today at 375 px", async ({ page, api }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openFromOggi(page);
    const dashboardBefore = api.dashboardCalls;

    await lastSlot(page).click();
    await expect(lastSlot(page)).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: n.party.increase }).click();
    await nameField(page).fill("Anna Verdi");
    await phoneField(page).fill("333 123 4567");
    await submit(page).click();

    const detail = page.getByTestId("reservation-detail");
    await expect(detail).toBeVisible();
    await expect(detail).toContainText("Anna Verdi");
    await expect(detail).toContainText(reservations.status.CONFIRMED);
    expect(api.reservationCreateBodies).toHaveLength(1);
    expect(api.reservationCreateBodies[0]).toMatchObject({
      partySize: 3,
      walkIn: false,
      guest: { fullName: "Anna Verdi", phone: "+393331234567" },
    });
    expect(api.reservationCreateBodies[0].force).not.toBe(true);
    expect(api.reservationSearchQueries).toEqual([]);

    await detail.getByRole("button", { name: common.sheet.close }).click();
    await expect(page.getByTestId("today-screen")).toBeVisible();
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText("Anna Verdi");
    expect(api.dashboardCalls).toBeGreaterThan(dashboardBefore);
    expect(api.reservationSearchQueries).toEqual([]);
  });

  test("a walk-in at 1280 px", async ({ page, api }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openFromOggi(page);

    await page
      .getByTestId("new-reservation-mode")
      .getByRole("radio", { name: n.mode.walkIn })
      .click();
    await expect(page.getByTestId("new-reservation-date")).toHaveCount(0);
    await expect(page.getByTestId("new-reservation-slots")).toHaveCount(0);
    await nameField(page).fill("Luca Neri");
    await submit(page, "walkIn").click();

    const detail = page.getByTestId("reservation-detail");
    await expect(detail).toBeVisible();
    await expect(detail).toContainText(reservations.status.SEATED);
    expect(api.reservationCreateBodies).toHaveLength(1);
    expect(api.reservationCreateBodies[0].walkIn).toBe(true);
    expect("startAt" in api.reservationCreateBodies[0]).toBe(false);
    expect(api.reservationSearchQueries).toEqual([]);

    await detail.getByRole("button", { name: common.sheet.close }).click();
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText("Luca Neri");
  });
});

test.describe("dialog at 1280 px", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("one named dialog over Oggi; Esc closes it and focus goes back to the button", async ({
    page,
  }) => {
    await openFromOggi(page);
    const opener = page.getByTestId("today-new-button");

    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toHaveAccessibleName(/\S/);
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog.getByTestId("new-reservation-form")).toBeVisible();
    await expect(page.getByTestId("new-reservation-screen")).toHaveCount(0);
    // Oggi stays mounted behind the dialog.
    await expect(page.getByTestId("today-screen")).toBeAttached();
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("today-screen")).toBeVisible();
    await expect(opener).toBeFocused();
  });

  test("pressing the scrim closes it and focus goes back to the button", async ({ page }) => {
    await openFromOggi(page);
    await page.getByTestId("new-reservation-scrim").click({ position: { x: 4, y: 4 } });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("today-screen")).toBeVisible();
    await expect(page.getByTestId("today-new-button")).toBeFocused();
  });

  test("Annulla closes it", async ({ page }) => {
    await openFromOggi(page);
    await page.getByRole("dialog").getByRole("button", { name: n.cancel }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("today-screen")).toBeVisible();
  });
});

test.describe("screen at 375 px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("has a header and a back arrow, no dialog; the back arrow returns to Oggi", async ({
    page,
  }) => {
    await openFromOggi(page);
    const screenEl = page.getByTestId("new-reservation-screen");
    await expect(screenEl).toBeVisible();
    await expect(screenEl.getByRole("heading", { name: n.title })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await screenEl.getByRole("button", { name: n.back }).click();
    await expect(page.getByTestId("new-reservation-form")).toHaveCount(0);
    await expect(page.getByTestId("today-screen")).toBeVisible();
  });

  test("an empty submit marks the fields invalid and sends nothing", async ({ page, api }) => {
    await openFromOggi(page);
    await submit(page).click();
    await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
    await expect(phoneField(page)).toHaveAttribute("aria-invalid", "true");
    expect(api.reservationCreateBodies).toHaveLength(0);
  });

  test("the slots follow the keyboard: arrow keys move the checked chip", async ({ page }) => {
    await openFromOggi(page);
    const chips = page.getByTestId("new-reservation-slots").getByRole("radio");
    await chips.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(chips.nth(1)).toHaveAttribute("aria-checked", "true");
  });
});

async function fillBooking(page: Page) {
  await lastSlot(page).click();
  await nameField(page).fill("Anna Verdi");
  await phoneField(page).fill("333 123 4567");
}

const failure = (page: Page) => page.getByTestId("new-reservation-form-error");
const forceButton = (page: Page) => page.getByRole("button", { name: n.force });

test.describe("422: Forza le regole (task 05-05)", () => {
  test.use({
    createRefusals: [
      [
        {
          status: 422,
          code: "PARTY_SIZE_NOT_ALLOWED",
          extras: { minPartySize: 1, maxPartySize: 8 },
        },
      ],
      { scope: "test" },
    ],
  });

  for (const width of [375, 1280]) {
    test(`the alert names the range, one forced retry creates it (${width} px)`, async ({
      page,
      api,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openFromOggi(page);
      await fillBooking(page);
      await submit(page).click();

      await expect(failure(page)).toBeVisible();
      await expect(failure(page)).toContainText(
        n.errors.PARTY_SIZE_NOT_ALLOWED.replace("{{min}}", "1").replace("{{max}}", "8"),
      );
      await expect(page.getByRole("alert")).toHaveCount(1);
      await expect(forceButton(page)).toBeVisible();
      expect((await forceButton(page).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(api.reservationCreateBodies).toHaveLength(1);
      expect(api.reservationCreateBodies[0].force).not.toBe(true);
      await expect(nameField(page)).toHaveValue("Anna Verdi");

      await forceButton(page).click();
      const detail = page.getByTestId("reservation-detail");
      await expect(detail).toBeVisible();
      await expect(detail).toContainText("Anna Verdi");
      expect(api.reservationCreateBodies).toHaveLength(2);
      expect(api.reservationCreateBodies[1]).toEqual({
        ...api.reservationCreateBodies[0],
        force: true,
      });
    });
  }

  test("editing a field hides the force button; the next save is not forced", async ({
    page,
    api,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openFromOggi(page);
    await fillBooking(page);
    await submit(page).click();
    await expect(forceButton(page)).toBeVisible();

    await nameField(page).fill("Anna Rossi");
    await expect(forceButton(page)).toHaveCount(0);
    await expect(failure(page)).toHaveCount(0);
    await submit(page).click();
    await expect(page.getByTestId("reservation-detail")).toBeVisible();
    expect(api.reservationCreateBodies).toHaveLength(2);
    expect(api.reservationCreateBodies[1].force).not.toBe(true);
  });
});

test.describe("409: no free seat (task 05-05)", () => {
  test.use({
    createRefusals: [[{ status: 409, code: "SLOT_TAKEN" }], { scope: "test" }],
  });

  for (const width of [375, 1280]) {
    test(`the alert explains it, there is no force button, the input is kept (${width} px)`, async ({
      page,
      api,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openFromOggi(page);
      await fillBooking(page);
      await submit(page).click();

      await expect(failure(page)).toContainText(n.errors.SLOT_TAKEN);
      await expect(page.getByRole("alert")).toHaveCount(1);
      await expect(forceButton(page)).toHaveCount(0);
      await expect(nameField(page)).toHaveValue("Anna Verdi");
      await expect(lastSlot(page)).toHaveAttribute("aria-checked", "true");
      expect(api.reservationCreateBodies).toHaveLength(1);
    });
  }
});

test.describe("the alert is brought into view in the dialog (task 05-05)", () => {
  test.use({
    viewport: { width: 1280, height: 520 },
    createRefusals: [[{ status: 409, code: "SLOT_TAKEN" }], { scope: "test" }],
  });

  test("after a failed save the alert is fully inside the viewport, not hidden under the fold", async ({
    page,
  }) => {
    await openFromOggi(page);
    // Fill from the top of the form so the alert (below the notes) starts out of view.
    await fillBooking(page);
    await page.getByRole("dialog").getByTestId("new-reservation-mode").scrollIntoViewIfNeeded();
    await submit(page).click();
    await expect(failure(page)).toBeVisible();
    await expect(failure(page)).toBeInViewport({ ratio: 1 });
  });
});

// ---------------------------------------------------------------------------------------------
// Task 05-06: unsaved-form guard (AC 4, 6). In-app: FormSheet `new-reservation-unsaved` with
// "Continua a modificare" / "Esci senza salvare" (keys `new.unsaved.stay` / `new.unsaved.leave` of
// reservations.json). Browser: a `beforeunload` listener while the form is dirty.
// The keys `new.unsaved.*` are added with the implementation; until then the key name stands in.
const copy = (n as unknown as { unsaved?: { stay: string; leave: string } }).unsaved ?? {
  stay: "new.unsaved.stay",
  leave: "new.unsaved.leave",
};
const unsaved = (page: Page) => page.getByTestId("new-reservation-unsaved");
const stayButton = (page: Page) => unsaved(page).getByRole("button", { name: copy.stay });
const leaveButton = (page: Page) => unsaved(page).getByRole("button", { name: copy.leave });

/** Records the dialogs the browser raises (accepting them, so the page goes on). */
function recordDialogs(page: Page) {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.type());
    void dialog.accept();
  });
  return dialogs;
}

test.describe("unsaved guard in the app (task 05-06)", () => {
  for (const width of [375, 1280]) {
    test.describe(`${width} px`, () => {
      test.use({ viewport: { width, height: width === 375 ? 812 : 800 } });
      const wide = width >= 1024;

      test("an untouched form leaves at once; switching walk-in and booking does not make it dirty", async ({
        page,
      }) => {
        await openFromOggi(page);
        const modes = page.getByTestId("new-reservation-mode");
        await modes.getByRole("radio", { name: n.mode.walkIn }).click();
        await modes.getByRole("radio", { name: n.mode.booking }).click();
        if (wide) await page.keyboard.press("Escape");
        else await page.getByRole("button", { name: n.back }).click();
        await expect(page.getByTestId("today-screen")).toBeVisible();
        await expect(page.getByTestId("new-reservation-form")).toHaveCount(0);
        await expect(unsaved(page)).toHaveCount(0);
      });

      test("after typing a name leaving asks; Continua a modificare keeps the input", async ({
        page,
      }) => {
        await openFromOggi(page);
        await nameField(page).fill("Anna Verdi");
        if (wide) await page.getByRole("dialog").getByRole("button", { name: n.cancel }).click();
        else await page.getByRole("button", { name: n.back }).click();

        await expect(unsaved(page)).toBeVisible();
        await stayButton(page).click();
        await expect(unsaved(page)).toHaveCount(0);
        await expect(page.getByTestId("new-reservation-form")).toBeVisible();
        await expect(nameField(page)).toHaveValue("Anna Verdi");
      });

      test("Esci senza salvare goes back to Oggi", async ({ page }) => {
        await openFromOggi(page);
        await nameField(page).fill("Anna Verdi");
        if (wide) await page.keyboard.press("Escape");
        else await page.getByRole("button", { name: n.back }).click();
        await expect(unsaved(page)).toBeVisible();
        await leaveButton(page).click();
        await expect(page.getByTestId("new-reservation-form")).toHaveCount(0);
        await expect(page.getByTestId("today-screen")).toBeVisible();
      });

      test("the browser back button asks too", async ({ page }) => {
        await openFromOggi(page);
        await nameField(page).fill("Anna Verdi");
        await page.goBack();
        await expect(unsaved(page)).toBeVisible();
        await expect(page.getByTestId("new-reservation-form")).toBeVisible();
      });

      // Not registered at 1280 px: the dialog covers the sidebar there (a skip would fail the gate).
      if (!wide) {
        test("a tab bar entry asks, and leaving goes to that tab", async ({ page }) => {
          await openFromOggi(page);
          await nameField(page).fill("Anna Verdi");
          await page.getByTestId("tab-bar").getByRole("tab", { name: common.nav.floor }).click();
          await expect(unsaved(page)).toBeVisible();
          await leaveButton(page).click();
          await expect(page.getByTestId("new-reservation-form")).toHaveCount(0);
          await expect(page).toHaveURL(/\/layout$/);
        });
      }

      test("a saved booking opens the detail without asking", async ({ page }) => {
        await openFromOggi(page);
        await fillBooking(page);
        await submit(page).click();
        await expect(page.getByTestId("reservation-detail")).toBeVisible();
        await expect(unsaved(page)).toHaveCount(0);
      });
    });
  }

  test("Esc while the guard is open closes only the guard (1280 px)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openFromOggi(page);
    await nameField(page).fill("Anna Verdi");
    await page.keyboard.press("Escape");
    await expect(unsaved(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(unsaved(page)).toHaveCount(0);
    await expect(page.getByTestId("new-reservation-form")).toBeVisible();
    await expect(nameField(page)).toHaveValue("Anna Verdi");
  });
});

test.describe("unsaved guard in the browser (task 05-06)", () => {
  test("reloading a dirty form raises the browser's beforeunload dialog", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const dialogs = recordDialogs(page);
    await openFromOggi(page);
    // Chromium raises beforeunload only after a user activation, which `fill` does not give.
    await nameField(page).click();
    await nameField(page).pressSequentially("Anna Verdi");
    await expect(nameField(page)).toHaveValue("Anna Verdi");
    await page.reload();
    expect(dialogs).toEqual(["beforeunload"]);
  });

  test("reloading an untouched form raises no dialog", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const dialogs = recordDialogs(page);
    await openFromOggi(page);
    await page.reload();
    await expect(page.getByTestId("new-reservation-form")).toBeVisible();
    expect(dialogs).toEqual([]);
  });

  test("after leaving the form and after a save a reload raises no dialog", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const dialogs = recordDialogs(page);
    await openFromOggi(page);
    await nameField(page).fill("Anna Verdi");
    await page.keyboard.press("Escape");
    await leaveButton(page).click();
    // Oggi stays mounted behind the dialog: only the URL and the form prove the route closed.
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("new-reservation-form")).toBeHidden();
    await expect(page.getByTestId("today-screen")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("today-screen")).toBeVisible();
    expect(dialogs).toEqual([]);

    await page.getByTestId("today-new-button").click();
    await fillBooking(page);
    await submit(page).click();
    await expect(page.getByTestId("reservation-detail")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("reservation-detail")).toBeVisible();
    expect(dialogs).toEqual([]);
  });
});
