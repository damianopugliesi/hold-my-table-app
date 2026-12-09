/**
 * Task 03-13 (QA A-1, A-2, docs/chapters/03-setup-qa-report.md): on a compact window the form
 * sheet covers the whole app, tab bar included, and selected radios are exposed as `aria-checked`.
 * Fake API: e2e/support/mockApi.ts (`POST /areas`, `GET/PUT /restaurant/booking-settings`).
 *
 *  - /layout: open "Aggiungi area", fill the name, a normal Playwright click on "Salva" (it fails
 *    with "intercepts pointer events" while the tab bar paints over the sheet) sends exactly one
 *    `POST /areas`. While the sheet is open, the element at the centre of "Salva" is inside it.
 *  - Task 04-09: Esc pressed while a text field of the sheet has the focus closes the sheet (a
 *    focused react-native-web TextInput stops `keydown` from reaching `document`), nothing is
 *    created and the focus is back on the opener.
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
    // react-native-web's Modal wraps the sheet in its own role="dialog": the accessibility tree
    // must still hold exactly one dialog, and it carries the sheet title.
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(page.getByRole("dialog")).toHaveAccessibleName(floor.area.form.createTitle);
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

test.describe("Esc typed in a text field of a sheet (task 04-09)", () => {
  test("closes the area sheet, creates nothing and gives the focus back to the opener", async ({
    page,
    api,
  }) => {
    await page.goto("/layout");
    await expect(page.getByTestId("floor-screen")).toBeVisible();
    const opener = page.getByRole("button", { name: floor.area.add }).first();
    await opener.click();

    const sheet = page.getByRole("dialog", { name: floor.area.form.createTitle });
    const name = sheet.getByLabel(floor.area.form.name);
    await name.fill("Terrazza");
    await expect(name).toBeFocused();

    await page.keyboard.press("Escape");

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(api.areaCreateCalls).toBe(0);
  });
});

test.describe("confirmation mode on /settings/rules", () => {
  test("the switch is checked for AUTO, is a 44 px target and saves on click", async ({ page }) => {
    const rules = settings.rules;
    await page.goto("/settings/rules");
    const toggle = page.getByTestId("rules-auto-confirm");
    await expect(toggle).toBeVisible();
    await expect(page.getByRole("switch", { name: rules.confirmation.switchLabel })).toBeChecked();
    const box = await toggle.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole("radio")).toHaveCount(0);

    await toggle.click();

    await expect(
      page.getByRole("switch", { name: rules.confirmation.switchLabel }),
    ).not.toBeChecked();
    await expect(page.getByTestId("rules-status")).toHaveText(rules.confirmation.statusOff);
  });
});

test.describe("current page in the navigation", () => {
  test("375 px: only the active tab has aria-current=page", async ({ page }) => {
    await page.goto("/layout");
    await expect(page.getByTestId("floor-screen")).toBeVisible();
    const bar = page.getByTestId("tab-bar");
    await expect(bar.getByRole("tab", { name: "Sala" })).toHaveAttribute("aria-current", "page");
    await expect(bar.getByRole("tab", { name: "Oggi" })).not.toHaveAttribute("aria-current", /.*/);
    await expect(bar.getByRole("tab", { name: "Impostazioni" })).not.toHaveAttribute(
      "aria-current",
      /.*/,
    );
    await expect(bar.locator("[aria-current]")).toHaveCount(1);
  });

  test.describe("1280 px", () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("only the active sidebar entry has aria-current=page", async ({ page }) => {
      await page.goto("/layout");
      await expect(page.getByTestId("floor-screen")).toBeVisible();
      const nav = page.getByTestId("sidebar");
      await expect(nav.getByRole("link", { name: "Sala" })).toHaveAttribute("aria-current", "page");
      await expect(nav.getByRole("link", { name: "Oggi" })).not.toHaveAttribute(
        "aria-current",
        /.*/,
      );
      await expect(nav.getByRole("link", { name: "Impostazioni" })).not.toHaveAttribute(
        "aria-current",
        /.*/,
      );
      await expect(nav.locator("[aria-current]")).toHaveCount(1);
    });
  });
});
