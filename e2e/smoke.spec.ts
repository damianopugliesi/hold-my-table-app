/**
 * Task 01-07 smoke tests (web, ADR 002). Assumes the (app) shell exposes testIDs "tab-bar" and
 * "sidebar" (RNW renders them as data-testid) and that `/` is the Oggi placeholder inside the
 * shell. Chapter 02 guards redirect `/` for signed-out users: these tests run with the signed-in
 * fixture (e2e/support/fixtures.ts, mocked API with a valid refresh cookie).
 */
import { expect, test } from "./support/fixtures";

test.describe("compact (375 px)", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("shows the tab bar and no sidebar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("tab-bar")).toBeVisible();
    await expect(page.getByTestId("sidebar")).toHaveCount(0);
  });
});

test.describe("expanded (1280 px)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("shows the sidebar and no tab bar", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await expect(page.getByTestId("tab-bar")).toHaveCount(0);
  });

  // Carried from the 01-06 review. The outline check is browser-default :focus-visible and may
  // be brittle across engines; it accepts outline or box-shadow.
  test("Tab reaches the sidebar entries in order with a visible focus outline", async ({
    page,
  }) => {
    await page.goto("/");
    const sidebar = page.getByTestId("sidebar");
    await expect(sidebar).toBeVisible();

    for (const name of ["Oggi", "Sala", "Impostazioni"]) {
      await page.keyboard.press("Tab");
      const focused = page.locator(":focus");
      await expect(focused).toHaveAccessibleName(name);
      await expect(sidebar.locator(":focus")).toHaveCount(1);
      const visible = await focused.evaluate((el) => {
        const s = getComputedStyle(el);
        const outline =
          s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
        const shadow = s.boxShadow !== "none" && s.boxShadow !== "";
        return outline || shadow;
      });
      expect(visible).toBe(true);
    }
  });
});
