/**
 * Task 05-04: the new reservation form at `/reservations/new` in a real browser: a stack screen at
 * 375 px, a dialog at 1280 px. Mock: e2e/support/mockApi.ts (`GET /shifts` through the `shifts`
 * option, `POST /reservations` recorded in `reservationCreateBodies`, the dashboard and the
 * `GET /reservations?q=` search serve what was created, so Oggi and the detail agree).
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
 * The mock shift is "Cena" 00:00 to 23:30 every 30 minutes on every day, so today always has a
 * slot until 23:30 Rome time (the form drops the slots already past). The form is opened by a
 * client-side navigation (history.pushState + popstate, no reload) because the "+" of Oggi is
 * task 05-07. Elements by role / testID; copy only from the locale files.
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
  shifts: allDay,
  dashboard: {
    shifts: [{ shiftId: SHIFT_ID, name: "Cena", start: "00:00", lastSeating: "23:30", items: [] }],
  },
});

const rows = (page: Page) =>
  page
    .getByTestId("today-timeline")
    .locator('[data-testid^="today-row-"]:not([data-testid$="-action-slot"])');

/** Oggi first (so its dashboard is cached), then the form by a client-side navigation. */
async function openFromOggi(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("today-screen")).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await page.evaluate(() => {
    window.history.pushState({}, "", "/reservations/new");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByTestId("new-reservation-form")).toBeVisible();
}

const submit = (page: Page, mode: "booking" | "walkIn" = "booking") =>
  page.getByRole("button", { name: n.submit[mode] });
const nameField = (page: Page) => page.getByLabel(n.guest.name, { exact: true });
const phoneField = (page: Page) => page.getByLabel(n.guest.phone, { exact: true });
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

  test("one named dialog over Oggi; Esc closes it and focus goes back", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("today-screen")).toBeVisible();
    const opener = page.getByRole("radio", { name: "Cena" });
    await opener.focus();
    await expect(opener).toBeFocused();
    await page.evaluate(() => {
      window.history.pushState({}, "", "/reservations/new");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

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
