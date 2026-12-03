/**
 * Task 03-13 (QA A-1, A-2, docs/chapters/03-setup-qa-report.md): on a compact window the form
 * sheet covers the whole app, tab bar included, and selected radios are exposed as `aria-checked`.
 * Fake API: e2e/support/mockApi.ts (`POST /areas`, `GET/PUT /restaurant/booking-settings`).
 *
 *  - /layout: open "Aggiungi area", fill the name, a normal Playwright click on "Salva" (it fails
 *    with "intercepts pointer events" while the tab bar paints over the sheet) sends exactly one
 *    `POST /areas`. While the sheet is open, the element at the centre of "Salva" is inside it.
 *  - /settings/rules: the selected option of the confirmation radiogroup has `aria-checked="true"`,
 *    the other "false", and they flip after a click.
 */
import floor from "../src/i18n/locales/it/floor.json";
import settings from "../src/i18n/locales/it/settings.json";
import { expect, test } from "./support/fixtures";

// iphone and android are already compact; this also pins chromium to a phone width.
test.use({ viewport: { width: 375, height: 812 } });

test.describe("area sheet on /layout", () => {
  test("Salva is pressable above the tab bar and creates one area", async ({ page, api }) => {
    await page.goto("/layout");
    await expect(page.getByTestId("floor-screen")).toBeVisible();
    await page.getByRole("button", { name: floor.area.add }).first().click();

    const sheet = page.getByRole("dialog", { name: floor.area.form.createTitle });
    await expect(sheet).toBeVisible();
    await sheet.getByLabel(floor.area.form.name).fill("Terrazza");

    const save = sheet.getByRole("button", { name: floor.form.save, exact: true });
    const centreInsideSave = await save.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return hit !== null && node.contains(hit);
    });
    expect(centreInsideSave, "the element at the centre of Salva is inside Salva").toBe(true);

    await save.click();

    await expect.poll(() => api.areaCreateCalls).toBe(1);
    await expect(sheet).toBeHidden();
    await expect(page.getByText("Terrazza")).toBeVisible();
    expect(api.areaCreateCalls).toBe(1);
  });
});

test.describe("confirmation mode on /settings/rules", () => {
  test("the selected radio has aria-checked true and the choice flips on click", async ({
    page,
  }) => {
    const options = settings.rules.confirmation.options;
    await page.goto("/settings/rules");
    const group = page.getByTestId("rules-confirmation");
    await expect(group).toBeVisible();
    const auto = group.getByRole("radio", { name: options.AUTO });
    const manual = group.getByRole("radio", { name: options.MANUAL });

    await expect(auto).toHaveAttribute("aria-checked", "true");
    await expect(manual).toHaveAttribute("aria-checked", "false");

    await manual.click();

    await expect(manual).toHaveAttribute("aria-checked", "true");
    await expect(auto).toHaveAttribute("aria-checked", "false");
  });
});
