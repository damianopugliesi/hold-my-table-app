/**
 * Task 05b-07: theme choice (Aspetto) in a real browser (docs/tasks/05b-fixes-07-appearance-theme.md,
 * ACs 2, 3, 4, 5, 7). Fake API: e2e/support/mockApi.ts (signed in, as the other specs).
 *
 * Contract: /settings/appearance shows a group `appearance-theme` with three radios in the order
 * Sistema, Chiaro, Scuro (found by index, so the copy is not dictated); the checked one has
 * `aria-checked="true"`. The choice is kept in `localStorage["hmt-theme"]` as "system" | "light" |
 * "dark" and applied before the first paint. Dark app background is #121316, light is #FAF9FA
 * (docs/design/tokens.md).
 *
 * "No flash": an init script records every non-transparent background colour painted by any
 * element on each animation frame from the start of the document; the opposite theme's
 * `background` must never appear.
 *
 * Each test has its own browser context, so localStorage starts empty; afterEach clears it anyway.
 */
import { expect, test } from "./support/fixtures";

const DARK_BG = "rgb(18, 19, 22)";
const LIGHT_BG = "rgb(250, 249, 250)";
const KEY = "hmt-theme";

type Choice = "system" | "light" | "dark";
const INDEX: Record<Choice, number> = { system: 0, light: 1, dark: 2 };

const option = (page: import("@playwright/test").Page, choice: Choice) =>
  page.getByTestId("appearance-theme").getByRole("radio").nth(INDEX[choice]);

/** Seeds the stored choice before the app runs and records painted backgrounds. */
async function seedAndRecord(page: import("@playwright/test").Page, choice: Choice) {
  await page.addInitScript(
    ([key, value]) => {
      localStorage.setItem(key, value);
      const w = window as unknown as { __bgs: Set<string> };
      w.__bgs = new Set();
      const sample = () => {
        for (const el of Array.from(document.querySelectorAll("*"))) {
          const bg = getComputedStyle(el).backgroundColor;
          if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") w.__bgs.add(bg);
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    },
    [KEY, choice],
  );
}

const painted = (page: import("@playwright/test").Page) =>
  page.evaluate(() => Array.from((window as unknown as { __bgs: Set<string> }).__bgs));

const stored = (page: import("@playwright/test").Page) =>
  page.evaluate((key) => localStorage.getItem(key), KEY);

test.afterEach(async ({ page }) => {
  await page.evaluate(() => localStorage.clear()).catch(() => undefined);
});

for (const width of [375, 1280]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("a stored dark choice on a light system never paints the light background", async ({
      page,
      api,
    }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await seedAndRecord(page, "dark");
      await page.goto("/settings/appearance");
      await expect(page.getByTestId("appearance-screen")).toBeVisible();
      await expect(option(page, "dark")).toHaveAttribute("aria-checked", "true");
      await api.idle();
      const colours = await painted(page);
      expect(colours).toContain(DARK_BG);
      expect(colours).not.toContain(LIGHT_BG);
    });

    test("a stored light choice on a dark system never paints the dark background", async ({
      page,
      api,
    }) => {
      await page.emulateMedia({ colorScheme: "dark" });
      await seedAndRecord(page, "light");
      await page.goto("/settings/appearance");
      await expect(page.getByTestId("appearance-screen")).toBeVisible();
      await expect(option(page, "light")).toHaveAttribute("aria-checked", "true");
      await api.idle();
      const colours = await painted(page);
      expect(colours).toContain(LIGHT_BG);
      expect(colours).not.toContain(DARK_BG);
    });

    test("default is Sistema and follows the system scheme, live", async ({ page, api }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto("/settings/appearance");
      await expect(page.getByTestId("appearance-screen")).toBeVisible();
      await expect(option(page, "system")).toHaveAttribute("aria-checked", "true");
      await expect(option(page, "light")).toHaveAttribute("aria-checked", "false");
      await expect(option(page, "dark")).toHaveAttribute("aria-checked", "false");
      await page.emulateMedia({ colorScheme: "dark" });
      await expect(page.getByTestId("appearance-screen")).toHaveCSS("background-color", DARK_BG);
      await api.idle();
    });

    test("choosing Scuro switches at once, survives a reload and ignores the system", async ({
      page,
      api,
    }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto("/settings/appearance");
      const screen = page.getByTestId("appearance-screen");
      await expect(screen).toHaveCSS("background-color", LIGHT_BG);

      await option(page, "dark").click();
      await expect(option(page, "dark")).toHaveAttribute("aria-checked", "true");
      await expect(option(page, "system")).toHaveAttribute("aria-checked", "false");
      await expect(screen).toHaveCSS("background-color", DARK_BG);
      expect(await stored(page)).toBe("dark");

      await page.reload();
      await expect(page.getByTestId("appearance-screen")).toHaveCSS("background-color", DARK_BG);
      await expect(option(page, "dark")).toHaveAttribute("aria-checked", "true");

      await page.emulateMedia({ colorScheme: "dark" });
      await page.emulateMedia({ colorScheme: "light" });
      await expect(page.getByTestId("appearance-screen")).toHaveCSS("background-color", DARK_BG);

      await option(page, "system").click();
      await expect(option(page, "system")).toHaveAttribute("aria-checked", "true");
      await expect(page.getByTestId("appearance-screen")).toHaveCSS("background-color", LIGHT_BG);
      await api.idle();
    });

    test("every option is at least 44 px tall", async ({ page, api }) => {
      await page.goto("/settings/appearance");
      await expect(page.getByTestId("appearance-screen")).toBeVisible();
      for (const choice of ["system", "light", "dark"] as const) {
        const box = await option(page, choice).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
      await api.idle();
    });

    test("a second page of the same browser picks the choice up on its next load", async ({
      context,
      page,
      api,
    }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto("/settings/appearance");
      await option(page, "dark").click();
      await expect(page.getByTestId("appearance-screen")).toHaveCSS("background-color", DARK_BG);

      const second = await context.newPage();
      await second.emulateMedia({ colorScheme: "light" });
      await second.goto("/settings/appearance");
      await expect(second.getByTestId("appearance-screen")).toHaveCSS("background-color", DARK_BG);
      await expect(option(second, "dark")).toHaveAttribute("aria-checked", "true");
      await api.idle();
    });
  });
}
