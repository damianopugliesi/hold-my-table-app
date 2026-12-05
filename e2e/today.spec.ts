/**
 * Task 04-03: Oggi renders the timeline of the mock (e2e/support/mockApi.ts, `GET /dashboard/today`)
 * at 375 and 1280 px, and the shift choice survives a reload (`shift` URL search param).
 *
 * The mock serves lunch, dinner and "Fuori turno" with reservations far in the future (2099), so
 * nothing is "late". The default shift depends on the real clock, so every test picks its shift
 * explicitly (URL or click). Text comes from the Italian locale files; elements by role / testID.
 */
import reservations from "../src/i18n/locales/it/reservations.json";
import today from "../src/i18n/locales/it/today.json";
import { expect, test } from "./support/fixtures";
import { type MockApi, mockReservation } from "./support/mockApi";

// The keys of task 04-06 are not typed in the JSON until frontend-dev adds them.
const copy = reservations as unknown as {
  row: Record<string, string>;
  actions: Record<string, Record<string, string>>;
};
function rowText(key: string): string {
  const value = copy.row[key];
  if (typeof value !== "string") throw new Error(`missing i18n key reservations.row.${key}`);
  return value;
}

const LUNCH = "cccccccc-0000-4000-8000-0000000000a1";
const DINNER = "cccccccc-0000-4000-8000-0000000000a2";
const lunchItem = mockReservation({
  id: "eeeeeeee-0000-4000-8000-000000000011",
  code: "LUNCH1",
  startAt: "2099-06-01T11:30:00Z",
  guest: { fullName: "Luca Pranzi", email: "l@example.test", phone: "+390212345679" },
});
const dinnerEarly = mockReservation({
  id: "eeeeeeee-0000-4000-8000-000000000012",
  code: "EARLY1",
  status: "PENDING",
  partySize: 4,
  startAt: "2099-06-01T17:00:00Z",
  guest: { fullName: "Anna Verdi", email: "a@example.test", phone: "+390212345671" },
});
const dinnerLate = mockReservation({
  id: "eeeeeeee-0000-4000-8000-000000000013",
  code: "LATE02",
  startAt: "2099-06-01T18:30:00Z",
  guest: { fullName: "Mario Bianchi", email: "m@example.test", phone: "+390212345672" },
});

test.use({
  dashboard: {
    shifts: [
      // API order is scrambled: the screen orders lunch, dinner, Fuori turno
      {
        shiftId: DINNER,
        name: "Cena",
        start: "19:00",
        lastSeating: "21:30",
        items: [dinnerLate, dinnerEarly],
      },
      { shiftId: null, name: null, start: null, lastSeating: null, items: [] },
      { shiftId: LUNCH, name: "Pranzo", start: "12:00", lastSeating: "14:00", items: [lunchItem] },
    ],
  },
});

// Task 04-06: at 1280 px a row also has the quick "Arrivato" button, so the rows are found by
// testID (the row button itself), not by counting every button of the timeline.
const rows = (page: import("@playwright/test").Page) =>
  page
    .getByTestId("today-timeline")
    .locator('[data-testid^="today-row-"]:not([data-testid$="-action-slot"])');

async function expectDinnerTimeline(page: import("@playwright/test").Page, api: MockApi) {
  await expect(page.getByTestId("today-screen")).toBeVisible();
  const group = page.getByTestId("today-shifts");
  await expect(group.getByRole("radio", { name: "Cena" })).toHaveAttribute("aria-checked", "true");
  await expect(rows(page)).toHaveCount(2);
  // time order: 19:00 (Anna) before 20:30 (Mario), restaurant zone Europe/Rome (summer: UTC+2)
  await expect(rows(page).nth(0)).toContainText("Anna Verdi");
  await expect(rows(page).nth(0)).toContainText("19:00");
  await expect(rows(page).nth(0)).toContainText(reservations.status.PENDING);
  await expect(rows(page).nth(1)).toContainText("Mario Bianchi");
  await expect(rows(page).nth(1)).toContainText("20:30");
  await expect(rows(page).nth(1)).toContainText(reservations.status.CONFIRMED);
  await expect(page.getByTestId("today-kpi-reservations")).toContainText("2");
  await expect(page.getByTestId("today-kpi-covers")).toContainText("6");
  await expect(page.getByTestId("today-kpi-pending")).toContainText("1");
  await expect(page.getByTestId("today-updated-at")).toBeVisible();
  expect(api.dashboardCalls).toBeGreaterThanOrEqual(1);
}

for (const [label, width, height] of [
  ["375 px", 375, 812],
  ["1280 px", 1280, 800],
] as const) {
  test.describe(`Oggi at ${label}`, () => {
    test.use({ viewport: { width, height } });

    test("renders the shifts, KPIs and timeline of the mock", async ({ page, api }) => {
      await page.goto(`/?shift=${DINNER}`);
      await expectDinnerTimeline(page, api);
      const options = page.getByTestId("today-shifts").getByRole("radio");
      await expect(options).toHaveCount(3);
      await expect(options.nth(0)).toHaveAccessibleName("Pranzo");
      await expect(options.nth(1)).toHaveAccessibleName("Cena");
    });

    test("choosing a shift shows its group and it survives a reload", async ({ page, api }) => {
      await page.goto(`/?shift=${DINNER}`);
      await expect(rows(page)).toHaveCount(2);
      await page.getByTestId("today-shifts").getByRole("radio", { name: "Pranzo" }).click();
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toContainText("Luca Pranzi");
      await expect(page).toHaveURL(new RegExp(`shift=${LUNCH}`));

      await api.idle();
      await page.reload();
      await expect(page.getByTestId("today-shifts")).toBeVisible();
      await expect(
        page.getByTestId("today-shifts").getByRole("radio", { name: "Pranzo" }),
      ).toHaveAttribute("aria-checked", "true");
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toContainText("Luca Pranzi");
    });

    test("a group without reservations shows zero counters and no rows", async ({ page }) => {
      await page.goto("/?shift=none");
      await expect(page.getByTestId("today-kpi-reservations")).toContainText("0");
      await expect(rows(page)).toHaveCount(0);
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Task 04-06: requests to confirm and the quick "Arrivato".
// Anna Verdi (PENDING, 19:00 local) is both a request card and a timeline row; Mario Bianchi is
// CONFIRMED. The mock applies the contract table of `POST /reservations/{id}/{action}`.

const requestCard = (page: import("@playwright/test").Page) =>
  page.getByTestId(`today-request-${dinnerEarly.id}`);
const kpi = (page: import("@playwright/test").Page, name: string) =>
  page.getByTestId(`today-kpi-${name}`);

for (const [label, width, height] of [
  ["375 px", 375, 812],
  ["1280 px", 1280, 800],
] as const) {
  test.describe(`Oggi requests at ${label}`, () => {
    test.use({ viewport: { width, height } });

    test("lists the pending item as a card and keeps it in the timeline", async ({ page }) => {
      await page.goto(`/?shift=${DINNER}`);
      await expect(page.getByTestId("today-requests")).toBeVisible();
      await expect(requestCard(page)).toContainText("Anna Verdi");
      await expect(requestCard(page)).toContainText("19:00");
      await expect(page.getByTestId(`today-row-${dinnerEarly.id}`)).toContainText(
        reservations.status.PENDING,
      );
      // no requests in lunch: the section is gone
      await page.goto(`/?shift=${LUNCH}`);
      await expect(rows(page)).toHaveCount(1);
      await expect(page.getByTestId("today-requests")).toHaveCount(0);
    });

    test("confirms a request from Oggi through the confirmation", async ({ page, api }) => {
      await page.goto(`/?shift=${DINNER}`);
      await expect(kpi(page, "pending")).toContainText("1");
      await requestCard(page)
        .getByRole("button", {
          name: new RegExp(
            `${copy.actions.confirm.label}.*Anna Verdi|Anna Verdi.*${copy.actions.confirm.label}`,
          ),
        })
        .first()
        .click();
      const dialog = page.getByRole("dialog", { name: copy.actions.confirm.title });
      await expect(dialog).toBeVisible();
      expect(api.reservationActionCalls).toEqual([]); // nothing before the confirmation
      await dialog.getByRole("button", { name: copy.actions.confirm.confirm, exact: true }).click();

      await expect(dialog).toHaveCount(0);
      expect(api.reservationActionCalls).toHaveLength(1);
      expect(api.reservationActionCalls[0]).toMatchObject({
        id: dinnerEarly.id,
        action: "confirm",
      });
      await expect(page.getByTestId("today-requests")).toHaveCount(0);
      await expect(kpi(page, "pending")).toContainText("0");
      await expect(page.getByTestId(`today-row-${dinnerEarly.id}`)).toContainText(
        reservations.status.CONFIRMED,
      );
      await expect(page.getByTestId("today-status")).toContainText(copy.actions.confirm.done);
    });

    test("the card body opens the detail", async ({ page }) => {
      await page.goto(`/?shift=${DINNER}`);
      const body = requestCard(page)
        .getByRole("button")
        .filter({
          hasNotText: new RegExp(`${copy.actions.confirm.label}|${copy.actions.reject.label}`),
        });
      await body.first().click();
      await expect(page.getByTestId("reservation-detail")).toBeVisible();
      await expect.poll(() => new URL(page.url()).pathname).toBe("/reservations/EARLY1");
    });
  });
}

test.describe("Oggi quick Arrivato", () => {
  const quick = (page: import("@playwright/test").Page) =>
    page.getByRole("button", {
      name: new RegExp(`^(?!\\d)(?=.*${rowText("arrived")})(?=.*Mario Bianchi)`),
    });

  test("is absent at 375 px", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/?shift=${DINNER}`);
    await expect(rows(page)).toHaveCount(2);
    await expect(quick(page)).toHaveCount(0);
  });

  test("seats a CONFIRMED guest with one click at 1280 px", async ({ page, api }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/?shift=${DINNER}`);
    await expect(rows(page)).toHaveCount(2);
    await expect(kpi(page, "seated")).toContainText("0");
    // only CONFIRMED / NO_SHOW rows have it: the pending one does not
    await expect(quick(page)).toHaveCount(1);
    await quick(page).click();

    const mario = rows(page).nth(1);
    await expect(mario).toContainText(reservations.status.SEATED);
    await expect(kpi(page, "seated")).toContainText("1");
    await expect(page.getByTestId("today-status")).toContainText(copy.actions.seat.done);
    await expect(quick(page)).toHaveCount(0);
    expect(api.reservationActionCalls).toEqual([{ id: dinnerLate.id, action: "seat", body: {} }]);
    // no confirmation was shown and the detail did not open
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("the row still opens the detail at 1280 px", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/?shift=${DINNER}`);
    await page.getByTestId(`today-row-${dinnerLate.id}`).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/reservations/LATE02");
  });
});

// ---------------------------------------------------------------------------------------------
// Task 05-07: the "+" entry. 375 px: FAB above the last row; 1280 px: header button, no FAB.
// `/reservations/new` is the placeholder route until the form lands, so only the path is checked.

test.describe("Oggi new reservation entry", () => {
  test("375 px: the FAB opens /reservations/new and has no header twin", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/?shift=${DINNER}`);
    await expect(rows(page)).toHaveCount(2);
    await expect(page.getByTestId("today-new-button")).toHaveCount(0);
    const fab = page.getByTestId("today-new-fab");
    await expect(fab).toBeVisible();
    await expect(page.getByRole("button", { name: today.new })).toHaveCount(1);
    await fab.click();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/reservations/new");
  });

  test.describe("with a long timeline", () => {
    const many = Array.from({ length: 12 }, (_, n) =>
      mockReservation({
        id: `eeeeeeee-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`,
        code: `LONG${String(n).padStart(2, "0")}`,
        startAt: `2099-06-01T${String(17 + Math.floor(n / 4)).padStart(2, "0")}:${String((n % 4) * 15).padStart(2, "0")}:00Z`,
        guest: { fullName: `Ospite ${n}`, email: `o${n}@example.test`, phone: "+390212345600" },
      }),
    );
    test.use({
      dashboard: {
        shifts: [
          { shiftId: DINNER, name: "Cena", start: "19:00", lastSeating: "21:30", items: many },
        ],
      },
    });

    test("375 px: the FAB does not cover the last timeline row", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`/?shift=${DINNER}`);
      await expect(rows(page)).toHaveCount(many.length);
      const fab = page.getByTestId("today-new-fab");
      await expect(fab).toBeVisible();
      const last = rows(page).last();
      // scroll the nearest scrollable ancestor of the last row to its end (no mouse wheel:
      // mobile WebKit does not support it); the screen must really overflow
      const overflow = await last.evaluate((el) => {
        let node: HTMLElement | null = el.parentElement;
        while (node && node.scrollHeight <= node.clientHeight) node = node.parentElement;
        if (!node) return 0;
        node.scrollTop = node.scrollHeight;
        return node.scrollHeight - node.clientHeight;
      });
      expect(overflow).toBeGreaterThan(0);
      await expect
        .poll(async () => {
          const row = await last.boundingBox();
          const button = await fab.boundingBox();
          if (!row || !button) return false;
          return row.y + row.height <= button.y;
        })
        .toBe(true);
      const button = await fab.boundingBox();
      expect(button?.width).toBeGreaterThanOrEqual(44);
      expect(button?.height).toBeGreaterThanOrEqual(44);
    });
  });

  test("1280 px: the header button opens /reservations/new and there is no FAB", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/?shift=${DINNER}`);
    await expect(rows(page)).toHaveCount(2);
    await expect(page.getByTestId("today-new-fab")).toHaveCount(0);
    const button = page.getByTestId("today-new-button");
    await expect(button).toBeVisible();
    await expect(page.getByRole("button", { name: today.new })).toHaveCount(1);
    await button.click();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/reservations/new");
  });
});
