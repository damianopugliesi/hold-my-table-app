/**
 * Task 04-03: Oggi renders the timeline of the mock (e2e/support/mockApi.ts, `GET /dashboard/today`)
 * at 375 and 1280 px, and the shift choice survives a reload (`shift` URL search param).
 *
 * The mock serves lunch, dinner and "Fuori turno" with reservations far in the future (2099), so
 * nothing is "late". The default shift depends on the real clock, so every test picks its shift
 * explicitly (URL or click). Text comes from the Italian locale files; elements by role / testID.
 */
import reservations from "../src/i18n/locales/it/reservations.json";
import { expect, test } from "./support/fixtures";
import { type MockApi, mockReservation } from "./support/mockApi";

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

const rows = (page: import("@playwright/test").Page) =>
  page.getByTestId("today-timeline").getByRole("button");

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
