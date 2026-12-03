/**
 * Task 03-04: onboarding redirect and Onboarding tab in a real browser, against the fake API in
 * e2e/support/mockApi.ts (`published` option: default true; false = profile and e-mail done, no
 * table, no shift).
 *
 * Contract for the app (texts from src/i18n/locales/it: common.json `nav.onboarding`,
 * onboarding.json `steps.<key>.title`):
 *  - An unpublished owner signs in on /login and lands on /onboarding (the redirect from `/`),
 *    sees the checklist (testID `onboarding-screen`, steps `onboarding-step-<key>`) and the
 *    Onboarding entry in the sidebar.
 *  - `/layout` (and any path other than `/`) is not redirected while unpublished.
 *  - A published restaurant stays on `/` and shows no Onboarding entry.
 */
import common from "../src/i18n/locales/it/common.json";
import { MOCK_EMAIL, MOCK_PASSWORD, MOCK_RESTAURANT_NAME } from "./support/mockApi";
import auth from "../src/i18n/locales/it/auth.json";
import { expect, test } from "./support/fixtures";

const login = auth.login as unknown as Record<string, string>;

test.use({ viewport: { width: 1280, height: 800 } });

test.describe("unpublished restaurant", () => {
  test.use({ published: false, signedIn: false });

  test("owner signs in, lands on /onboarding and sees the Onboarding tab", async ({
    page,
    api,
  }) => {
    await page.goto("/login");
    await page.getByLabel(login.emailLabel).fill(MOCK_EMAIL);
    await page.getByLabel(login.passwordLabel, { exact: true }).fill(MOCK_PASSWORD);
    await page.getByRole("button", { name: login.submit }).click();

    await expect(page.getByTestId("onboarding-screen")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/onboarding");
    await expect(page.getByText(MOCK_RESTAURANT_NAME)).toBeVisible();
    for (const key of ["emailVerified", "profile", "hasTable", "hasShift"]) {
      await expect(page.getByTestId(`onboarding-step-${key}`)).toBeVisible();
    }
    await expect(
      page
        .getByTestId("sidebar")
        .getByRole("link", { name: common.nav.onboarding }),
    ).toBeVisible();
    expect(api.onboardingCalls).toBeGreaterThanOrEqual(1);
    expect(api.publishCalls).toBe(0);
  });
});

test.describe("unpublished restaurant, signed in", () => {
  test.use({ published: false });

  test("/layout is not redirected and keeps the Onboarding tab", async ({ page }) => {
    await page.goto("/layout");
    await expect(page.getByTestId("floor-screen")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/layout");
    await expect(
      page.getByTestId("sidebar").getByRole("link", { name: common.nav.onboarding }),
    ).toBeVisible();
  });
});

test.describe("published restaurant", () => {
  test("stays on / and shows no Onboarding tab", async ({ page, api }) => {
    await page.goto("/");
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await expect.poll(() => api.onboardingCalls).toBeGreaterThanOrEqual(1);
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(
      page.getByTestId("sidebar").getByRole("link", { name: common.nav.onboarding }),
    ).toHaveCount(0);
  });
});
