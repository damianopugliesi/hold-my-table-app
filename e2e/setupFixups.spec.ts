/**
 * Task 04-08 (chapter 03 QA A-3 and A-5, docs/chapters/03-setup-qa-report.md): the browser-only
 * parts. Fake API: e2e/support/mockApi.ts (`POST /areas`, `GET/POST /shifts`, `shiftOverlapDays`).
 *
 *  - A-3, /layout from the empty state: after the first area is created the opener is gone;
 *    `document.activeElement` is inside the new area's row, not `body`.
 *  - A-5, /settings/hours at 1280 x 800 and 375 x 812: a shift saved for Monday and Tuesday with
 *    Tuesday refused (SHIFT_OVERLAP) leaves the sheet open with the alert; the alert is inside the
 *    viewport without scrolling, even when the sheet was scrolled to "Salva", and holds the focus.
 */
import settings from "../src/i18n/locales/it/settings.json";
import floor from "../src/i18n/locales/it/floor.json";
import common from "../src/i18n/locales/it/common.json";
import { expect, test } from "./support/fixtures";

test.describe("A-3: focus after the first area", () => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 375, height: 812 },
  ]) {
    test(`focus is inside the new area row at ${viewport.width} px`, async ({ page, api }) => {
      await page.setViewportSize(viewport);
      await page.goto("/layout");
      await expect(page.getByText(floor.empty.title)).toBeVisible();
      await page.getByRole("button", { name: floor.area.add }).first().click();
      const sheet = page.getByRole("dialog", { name: floor.area.form.createTitle });
      await sheet.getByLabel(floor.area.form.name).fill("Terrazza");
      await sheet.getByRole("button", { name: floor.form.save, exact: true }).click();

      await expect(sheet).toBeHidden();
      const row = page.locator('[data-testid^="floor-area-"]');
      await expect(row).toHaveCount(1);
      await expect(row).toContainText("Terrazza");
      expect(api.areaCreateCalls).toBe(1);

      await expect
        .poll(() =>
          page.evaluate(() => {
            const rowEl = document.querySelector('[data-testid^="floor-area-"]');
            return rowEl !== null && rowEl.contains(document.activeElement);
          }),
        )
        .toBe(true);
    });
  }
});

test.describe("A-5: shift partial failure alert", () => {
  test.use({ shiftOverlapDays: [2] });
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 375, height: 812 },
  ]) {
    test(`the alert is in view and focused at ${viewport.width} x ${viewport.height}`, async ({
      page,
      api,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto("/settings/hours");
      await page.getByRole("button", { name: settings.hours.add }).first().click();
      const sheet = page.getByRole("dialog", { name: settings.hours.form.createTitle });
      await expect(sheet).toBeVisible();
      await sheet.getByLabel(settings.hours.form.name).fill("Cena");
      await sheet.getByRole("checkbox", { name: common.weekdays["1"] }).click();
      await sheet.getByRole("checkbox", { name: common.weekdays["2"] }).click();
      await sheet.getByLabel(settings.hours.form.start).fill("19:00");
      await sheet.getByLabel(settings.hours.form.lastSeating).fill("21:30");

      // Reach "Salva" the way a user does: scroll the sheet's content to the bottom first.
      await sheet.evaluate((root) => {
        for (const el of [root, ...Array.from(root.querySelectorAll("*"))])
          if (el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight;
      });
      const save = sheet.getByRole("button", { name: settings.hours.form.save, exact: true });
      await save.click();

      const alert = page.getByTestId("hours-form-error");
      await expect(alert).toBeVisible();
      expect(api.shiftCreateCalls).toBe(2);
      await expect(alert).toContainText(common.weekdays["2"]);
      // In the viewport without any scrolling by the test (clipping by the sheet counts).
      await expect(alert).toBeInViewport({ ratio: 1 });
      // Announced once: a single alert on the page, and it holds the focus.
      await expect(page.getByRole("alert")).toHaveCount(1);
      await expect
        .poll(() =>
          page.evaluate(() => {
            const el = document.querySelector('[data-testid="hours-form-error"]');
            return el !== null && el.contains(document.activeElement);
          }),
        )
        .toBe(true);
    });
  }
});
