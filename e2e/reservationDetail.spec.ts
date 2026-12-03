/**
 * Task 04-04: the reservation detail at `/reservations/<code>` in a real browser, at 375 px (bottom
 * sheet) and 1280 px (side panel). Mock: e2e/support/mockApi.ts (`GET /dashboard/today`,
 * `GET /reservations?q=`, `GET /restaurant`, `GET /areas` + `GET /tables` through the `floor`
 * option). Reservations are in 2099 so nothing is "late"; the time zone is Europe/Rome (UTC+2 in
 * June), so 17:00Z shows as 19:00.
 *
 * What the spec proves: open from an Oggi row (no `GET /reservations`), dialog semantics, Esc and
 * the close button close it and focus returns to the row, a reload keeps the detail (exactly one
 * `GET /reservations?q=<code>`) and closing after it lands on `/`, an unknown code shows the
 * not-found state with a link to Oggi. Elements by role / testID; copy only from the locale files.
 */
import type { Page } from "@playwright/test";

import common from "../src/i18n/locales/it/common.json";
import { expect, test } from "./support/fixtures";
import { MOCK_AREA, MOCK_TABLE, mockReservation } from "./support/mockApi";

const CODE = "K7MPQ2";
const mario = mockReservation({
  id: "eeeeeeee-0000-4000-8000-000000000001",
  code: CODE,
  partySize: 5,
  startAt: "2099-06-01T17:00:00Z",
  endAt: "2099-06-01T18:30:00Z",
  guest: { fullName: "Mario Bianchi", email: "mario@example.test", phone: "+390212345678" },
  guestNotes: "Allergia ai crostacei",
  internalNotes: "Cliente abituale",
});
const anna = mockReservation({
  id: "eeeeeeee-0000-4000-8000-000000000002",
  code: "ANNA22",
  startAt: "2099-06-01T18:00:00Z",
  endAt: "2099-06-01T19:30:00Z",
  guest: { fullName: "Anna Verdi", email: "anna@example.test", phone: "+390212345671" },
});

test.use({
  dashboard: {
    shifts: [
      {
        shiftId: "cccccccc-0000-4000-8000-0000000000a2",
        name: "Cena",
        start: "19:00",
        lastSeating: "21:30",
        items: [mario, anna],
      },
    ],
  },
  floor: { areas: [MOCK_AREA], tables: [MOCK_TABLE] },
});

const row = (page: Page) => page.getByTestId(`today-row-${mario.id}`);
const pathname = (page: Page) => () => new URL(page.url()).pathname;

async function openFromToday(page: Page) {
  await page.goto("/");
  await expect(row(page)).toBeVisible();
  await row(page).click();
  await expect(page.getByTestId("reservation-detail")).toBeVisible();
}

for (const { name, width, height } of [
  { name: "375 px", width: 375, height: 812 },
  { name: "1280 px", width: 1280, height: 800 },
]) {
  test.describe(`reservation detail at ${name}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height });
    });

    test("opens from an Oggi row as one named dialog without asking the API", async ({
      page,
      api,
    }) => {
      await openFromToday(page);
      await expect.poll(pathname(page)).toBe(`/reservations/${CODE}`);

      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName(/.+/);
      const detail = dialog.getByTestId("reservation-detail");
      await expect(detail).toContainText("Mario Bianchi");
      await expect(detail).toContainText(CODE);
      await expect(detail).toContainText("T1 · Sala");
      await expect(detail).toContainText(/19:00\s*[–-]\s*20:30/);
      await expect(detail).toContainText("Allergia ai crostacei");
      await expect(detail).toContainText("Cliente abituale");
      await expect(detail.getByRole("link", { name: /\+390212345678/ })).toHaveAttribute(
        "href",
        "tel:+390212345678",
      );
      await expect(detail.getByRole("link", { name: /mario@example\.test/ })).toHaveAttribute(
        "href",
        "mailto:mario@example.test",
      );
      await expect(detail.getByTestId("reservation-detail-actions")).toBeEmpty();

      expect(api.reservationSearchQueries).toEqual([]);
    });

    test("Esc closes it and the focus returns to the row", async ({ page }) => {
      await openFromToday(page);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect.poll(pathname(page)).toBe("/");
      await expect(row(page)).toBeVisible();
      await expect(row(page)).toBeFocused();
    });

    test("the close button closes it and the focus returns to the row", async ({ page }) => {
      await openFromToday(page);
      await page.getByRole("dialog").getByRole("button", { name: common.sheet.close }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect.poll(pathname(page)).toBe("/");
      await expect(row(page)).toBeFocused();
    });

    test("a reload keeps the detail with exactly one GET /reservations?q=<code>", async ({
      page,
      api,
    }) => {
      await openFromToday(page);
      expect(api.reservationSearchQueries).toEqual([]);

      await api.idle();
      await page.reload();
      const detail = page.getByRole("dialog").getByTestId("reservation-detail");
      await expect(detail).toContainText("Mario Bianchi");
      // the zone comes from GET /restaurant when the dashboard is not cached
      await expect(detail).toContainText(/19:00\s*[–-]\s*20:30/);
      await expect(detail).toContainText("T1 · Sala");
      expect(api.reservationSearchQueries).toEqual([CODE]);
      expect(api.restaurantCalls).toBeGreaterThanOrEqual(1);

      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect.poll(pathname(page)).toBe("/");
      await expect(page.getByTestId("today-screen")).toBeVisible();
    });

    test("a shared link opens the detail and its close button lands on /", async ({
      page,
      api,
    }) => {
      await page.goto(`/reservations/${CODE}`);
      await expect(page.getByRole("dialog").getByTestId("reservation-detail")).toContainText(
        "Mario Bianchi",
      );
      expect(api.reservationSearchQueries).toEqual([CODE]);
      await page.getByRole("dialog").getByRole("button", { name: common.sheet.close }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect.poll(pathname(page)).toBe("/");
    });

    test("an unknown code shows the not-found state with a link to Oggi", async ({ page, api }) => {
      await page.goto("/reservations/ZZZZZZ");
      const notFound = page.getByRole("dialog").getByTestId("reservation-not-found");
      await expect(notFound).toBeVisible();
      await expect(page.getByTestId("reservation-detail")).toHaveCount(0);
      expect(api.reservationSearchQueries).toEqual(["ZZZZZZ"]);

      await notFound.getByRole("link").click();
      await expect.poll(pathname(page)).toBe("/");
      await expect(page.getByTestId("today-screen")).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  });
}

test.describe("reservation detail presentation", () => {
  test("at 375 px it is a bottom sheet over the tab bar, the scrim closes it", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openFromToday(page);
    const sheet = page.getByTestId("reservation-detail-sheet");
    await expect(sheet).toBeVisible();
    await expect(page.getByTestId("reservation-detail-panel")).toHaveCount(0);
    const box = await sheet.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.width).toBeCloseTo(375, 0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeCloseTo(812, 0);

    // nothing of the app (tab bar) is on top of the sheet: its close button can be clicked
    await page
      .getByRole("dialog")
      .getByRole("button", { name: common.sheet.close })
      .click({ trial: true });

    await page.getByTestId("reservation-detail-scrim").click({ position: { x: 8, y: 8 } });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(pathname(page)).toBe("/");
  });

  test("at 1280 px it is a 420 px side panel on the right and Oggi stays visible", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openFromToday(page);
    const panel = page.getByTestId("reservation-detail-panel");
    await expect(panel).toBeVisible();
    await expect(page.getByTestId("reservation-detail-sheet")).toHaveCount(0);
    const box = await panel.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.width).toBeCloseTo(420, 0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeCloseTo(1280, 0);
    await expect(page.getByTestId("today-screen")).toBeVisible();
    await expect(page.getByTestId(`today-row-${anna.id}`)).toBeVisible();
  });
});
