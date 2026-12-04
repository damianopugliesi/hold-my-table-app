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
 *
 * Task 04-05 (actions; mock: `POST /reservations/{id}/{action}` applies the contract table,
 * `api.reservationActionCalls` records every request): the buttons of the status, confirming a
 * PENDING item with a reason and "Avvisa l'ospite" off (request body, new chip, live region, Oggi),
 * one press for seat, a double click sends one request, `409` after another actor changed the
 * item (alert, refetch, buttons follow), offline disables the actions (`aria-disabled`, ADR 008),
 * keyboard (Tab through the actions, Enter opens the confirmation, Esc closes ONLY it and the focus
 * returns to the action button), at 375 and 1280 px, light and dark.
 *
 * Dialog expectation (ADR 007, task 04-07): the confirmation `FormSheet` is a second `Modal` over
 * the detail's, so two dialogs coexist in the DOM. The test never counts dialogs while it is open:
 * the confirmation is the dialog named by `actions.<action>.title`, it has `aria-modal="true"` and
 * receives the focus; the detail's dialog stays in the DOM under it. Back to one dialog on close.
 */
import type { Page } from "@playwright/test";

import common from "../src/i18n/locales/it/common.json";
import reservationsLocale from "../src/i18n/locales/it/reservations.json";
import { expect, test } from "./support/fixtures";
import { MOCK_AREA, MOCK_TABLE, mockReservation } from "./support/mockApi";

// The keys of task 04-05 are not typed in the JSON until frontend-dev adds them.
const copy = reservationsLocale as unknown as {
  status: Record<string, string>;
  actions?: Record<string, unknown>;
  actionForm?: Record<string, string>;
};
/** `reservations.actions.<action>.<key>` (or `actions.offline`), failing the test when it is missing. */
function actionText(action: string, key?: string): string {
  const node = copy.actions?.[action];
  const value = key === undefined ? node : (node as Record<string, unknown> | undefined)?.[key];
  if (typeof value !== "string") {
    throw new Error(`missing i18n key reservations.actions.${action}${key ? `.${key}` : ""}`);
  }
  return value;
}
function formText(key: string): string {
  const value = copy.actionForm?.[key];
  if (typeof value !== "string") throw new Error(`missing i18n key reservations.actionForm.${key}`);
  return value;
}

const CODE = "K7MPQ2";
const mario = mockReservation({
  id: "eeeeeeee-0000-4000-8000-000000000001",
  code: CODE,
  partySize: 5,
  // in the past: "No-show" is offered only from start + 15 min (task 04-12)
  startAt: "2000-06-01T17:00:00Z",
  endAt: "2000-06-01T18:30:00Z",
  guest: { fullName: "Mario Bianchi", email: "mario@example.test", phone: "+390212345678" },
  guestNotes: "Allergia ai crostacei",
  internalNotes: "Cliente abituale",
});
const pending = mockReservation({
  id: "eeeeeeee-0000-4000-8000-000000000003",
  code: "PEND01",
  status: "PENDING",
  startAt: "2099-06-01T16:00:00Z",
  endAt: "2099-06-01T17:30:00Z",
  guest: { fullName: "Carla Neri", email: "carla@example.test", phone: "+390212345672" },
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
        items: [mario, anna, pending],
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
      // a CONFIRMED reservation offers exactly seat, no-show and cancel (task 04-05)
      await expect(
        detail.getByTestId("reservation-detail-actions").getByRole("button"),
      ).toHaveCount(3);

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

// ---------------------------------------------------------------------------------------------
// Task 04-05: actions

const actionsOf = (page: Page) => page.getByTestId("reservation-detail-actions");
const actionButton = (page: Page, action: string) =>
  actionsOf(page).getByRole("button", { name: actionText(action, "label") });
const confirmation = (page: Page, action: string) =>
  page.getByRole("dialog", { name: actionText(action, "title") });

async function openRow(page: Page, id: string) {
  await page.goto("/");
  await page.getByTestId(`today-row-${id}`).click();
  await expect(page.getByTestId("reservation-detail")).toBeVisible();
}

for (const scheme of ["light", "dark"] as const) {
  for (const { name, width, height } of [
    { name: "375 px", width: 375, height: 812 },
    { name: "1280 px", width: 1280, height: 800 },
  ]) {
    test.describe(`reservation actions at ${name}, ${scheme}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme: scheme });
      });

      test("offers exactly the actions of the status", async ({ page }) => {
        await openRow(page, pending.id);
        await expect(actionsOf(page).getByRole("button")).toHaveCount(2);
        await expect(actionButton(page, "confirm")).toBeVisible();
        await expect(actionButton(page, "reject")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);

        await openRow(page, mario.id);
        await expect(actionsOf(page).getByRole("button")).toHaveCount(3);
        for (const action of ["seat", "no-show", "cancel"]) {
          await expect(actionButton(page, action)).toBeVisible();
        }
      });

      test("confirms a PENDING reservation with a reason and notify off", async ({ page, api }) => {
        await openRow(page, pending.id);
        await expect(page.getByTestId("today-kpi-pending")).toContainText("1");
        await actionButton(page, "confirm").click();

        const dialog = confirmation(page, "confirm");
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute("aria-modal", "true");
        // the focus moved into the confirmation
        await expect
          .poll(() => dialog.evaluate((el) => el.contains(document.activeElement)))
          .toBe(true);
        // nothing is sent before the confirmation
        expect(api.reservationActionCalls).toEqual([]);

        await dialog.getByLabel(formText("reason")).fill("Tavolo vicino alla finestra");
        const notify = dialog.getByRole("switch", { name: formText("notifyGuest") });
        await expect(notify).toBeChecked();
        await notify.click();
        await expect(notify).not.toBeChecked();
        await dialog.getByRole("button", { name: actionText("confirm", "confirm") }).click();

        await expect(confirmation(page, "confirm")).toHaveCount(0);
        expect(api.reservationActionCalls).toEqual([
          {
            id: pending.id,
            action: "confirm",
            body: { reason: "Tavolo vicino alla finestra", notifyGuest: false },
          },
        ]);
        const detail = page.getByTestId("reservation-detail");
        await expect(detail).toContainText(copy.status.CONFIRMED);
        await expect(detail).not.toContainText(copy.status.PENDING);
        await expect(page.getByTestId("reservation-status")).toContainText(
          actionText("confirm", "done"),
        );
        await expect(page.getByRole("dialog")).toHaveCount(1);
        // the buttons follow the new status; the start is in the future: no No-show yet (04-12)
        await expect(actionsOf(page).getByRole("button")).toHaveCount(2);
        await expect(
          actionsOf(page).getByRole("button", { name: actionText("no-show", "label") }),
        ).toHaveCount(0);

        // Oggi behind it shows the new status without a reload
        await page.getByRole("dialog").getByRole("button", { name: common.sheet.close }).click();
        await expect(page.getByTestId(`today-row-${pending.id}`)).toContainText(
          copy.status.CONFIRMED,
        );
        await expect(page.getByTestId("today-kpi-pending")).toContainText("0");
      });

      test("seat runs on one press, with no confirmation and no body", async ({ page, api }) => {
        await openRow(page, mario.id);
        await actionButton(page, "seat").click();
        await expect(page.getByTestId("reservation-detail")).toContainText(copy.status.SEATED);
        await expect(page.getByTestId("reservation-status")).toContainText(
          actionText("seat", "done"),
        );
        expect(api.reservationActionCalls).toEqual([{ id: mario.id, action: "seat", body: {} }]);
        await expect(actionsOf(page).getByRole("button")).toHaveCount(2);
        await expect(actionButton(page, "complete")).toBeVisible();
        await expect(actionButton(page, "unseat")).toBeVisible();
      });

      test("a double click on the confirm button sends one request", async ({ page, api }) => {
        await openRow(page, mario.id);
        await actionButton(page, "no-show").click();
        const dialog = confirmation(page, "no-show");
        // no notify switch for an action that does not notify the guest
        await expect(dialog.getByRole("switch")).toHaveCount(0);
        await dialog.getByRole("button", { name: actionText("no-show", "confirm") }).dblclick();
        await expect(confirmation(page, "no-show")).toHaveCount(0);
        expect(api.reservationActionCalls).toEqual([{ id: mario.id, action: "no-show", body: {} }]);
      });

      test("409 after another actor changed it: alert, refetch, the buttons follow", async ({
        page,
        api,
      }) => {
        await openRow(page, mario.id);
        // somebody else seats the guest: the mock now holds SEATED
        await page.evaluate(async () => {
          await fetch(
            "http://localhost:8080/api/v1/manager/reservations/eeeeeeee-0000-4000-8000-000000000001/seat",
            {
              method: "POST",
              headers: { Authorization: "Bearer other-device", "content-type": "application/json" },
              body: "{}",
            },
          );
        });
        const dashboardBefore = api.dashboardCalls;
        await actionButton(page, "seat").click();

        await expect(page.getByTestId("reservation-form-error")).toBeVisible();
        await expect(page.getByTestId("reservation-detail")).toContainText(copy.status.SEATED);
        await expect(actionButton(page, "complete")).toBeVisible();
        await expect(
          actionsOf(page).getByRole("button", { name: actionText("seat", "label") }),
        ).toHaveCount(0);
        expect(api.dashboardCalls).toBeGreaterThan(dashboardBefore);
        expect(api.reservationSearchQueries).toContain(CODE);
        expect(api.reservationActionCalls.map((c) => c.action)).toEqual(["seat", "seat"]);
      });

      test("offline disables every action and says why", async ({ page, api }) => {
        await openRow(page, mario.id);
        await page.evaluate(() => window.dispatchEvent(new Event("offline")));
        for (const action of ["seat", "no-show", "cancel"]) {
          await expect(actionButton(page, action)).toHaveAttribute("aria-disabled", "true");
        }
        await expect(actionsOf(page)).toContainText(actionText("offline"));
        await actionButton(page, "cancel").click({ force: true });
        await expect(page.getByRole("dialog", { name: actionText("cancel", "title") })).toHaveCount(
          0,
        );
        expect(api.reservationActionCalls).toEqual([]);

        await page.evaluate(() => window.dispatchEvent(new Event("online")));
        await expect(actionButton(page, "seat")).not.toHaveAttribute("aria-disabled", "true");
      });
    });
  }
}

test.describe("keyboard on the confirmation", () => {
  for (const { name, width, height } of [
    { name: "375 px", width: 375, height: 812 },
    { name: "1280 px", width: 1280, height: 800 },
  ]) {
    test(`Tab through the actions, Enter opens, Esc closes only the confirmation (${name})`, async ({
      page,
      api,
    }) => {
      await page.setViewportSize({ width, height });
      await openRow(page, mario.id);

      await actionButton(page, "seat").focus();
      await expect(actionButton(page, "seat")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(actionButton(page, "no-show")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(actionButton(page, "cancel")).toBeFocused();

      await page.keyboard.press("Enter");
      const dialog = confirmation(page, "cancel");
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      await expect
        .poll(() => dialog.evaluate((el) => el.contains(document.activeElement)))
        .toBe(true);

      await page.keyboard.press("Escape");
      await expect(confirmation(page, "cancel")).toHaveCount(0);
      // the detail is still there, on the same URL, and the focus is back on the button
      await expect(page.getByTestId("reservation-detail")).toBeVisible();
      await expect.poll(pathname(page)).toBe(`/reservations/${CODE}`);
      await expect(actionButton(page, "cancel")).toBeFocused();
      expect(api.reservationActionCalls).toEqual([]);

      // a second Esc closes the detail as before
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect.poll(pathname(page)).toBe("/");
    });
  }

  for (const { name, width, height } of [
    { name: "375 px", width: 375, height: 812 },
    { name: "1280 px", width: 1280, height: 800 },
  ]) {
    test(`Esc typed in the reason field closes only the confirmation (${name}, task 04-09)`, async ({
      page,
      api,
    }) => {
      await page.setViewportSize({ width, height });
      await openRow(page, mario.id);
      await actionButton(page, "cancel").click();

      const dialog = confirmation(page, "cancel");
      const reason = dialog.getByLabel(formText("reason"));
      await reason.fill("Tavolo vicino alla finestra");
      await expect(reason).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(confirmation(page, "cancel")).toHaveCount(0);
      // one Esc: the detail is still there, on the same URL, and the focus is back on the button
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await expect(page.getByTestId("reservation-detail")).toBeVisible();
      await expect.poll(pathname(page)).toBe(`/reservations/${CODE}`);
      await expect(actionButton(page, "cancel")).toBeFocused();
      expect(api.reservationActionCalls).toEqual([]);

      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect.poll(pathname(page)).toBe("/");
    });
  }

  test("at 375 px the confirm button is not covered by the tab bar", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openRow(page, mario.id);
    await actionButton(page, "cancel").click();
    const confirm = confirmation(page, "cancel").getByRole("button", {
      name: actionText("cancel", "confirm"),
    });
    await expect(confirm).toBeVisible();
    await confirm.click({ trial: true });
  });
});
