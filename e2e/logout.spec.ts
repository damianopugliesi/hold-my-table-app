/**
 * Task 02-08: logout from the shell, in a real browser (ADR 001 points 7 and 8; chapter DoD) against
 * the fake API in e2e/support/mockApi.ts.
 *
 * Contract for the app:
 *  - The sidebar (viewport >= 1024) has a footer with the user's e-mail (from GET /me) and a button
 *    named "Esci".
 *  - Pressing it posts `POST /auth/logout` once, clears the token and goes to plain `/login`
 *    (no `next`, no `reason`) where the "Accedi" heading shows.
 *  - Another page of the same context (another tab) goes to Login WITHOUT a reload: the page is
 *    the same document before and after (a window marker survives), and it never calls logout
 *    itself. Its URL keeps the path it was on as `next` (remote sign-out).
 *  - After logout the refresh cookie is gone: a reload stays on Login.
 */
import { expect, test } from "./support/fixtures";
import { MOCK_EMAIL } from "./support/mockApi";

test.use({ viewport: { width: 1280, height: 800 } });

test("logout in one page sends the other page to Login without a reload", async ({
  context,
  page,
  api,
}) => {
  const second = await context.newPage();
  await page.goto("/");
  await expect(page.getByTestId("sidebar")).toBeVisible();
  await second.goto("/layout");
  await expect(second.getByTestId("sidebar")).toBeVisible();
  await api.idle();

  // The footer shows the user, and a marker proves later that `second` was never reloaded.
  await expect(page.getByTestId("account-footer")).toContainText(MOCK_EMAIL);
  await second.evaluate(() => {
    (window as unknown as { __doc?: string }).__doc = "same-document";
  });

  await page.getByRole("button", { name: "Esci" }).click();

  await expect(page).toHaveURL(/\/login$/);
  expect(new URL(page.url()).search).toBe("");
  await expect(page.getByRole("heading", { name: "Accedi" })).toBeVisible();
  await expect(page.getByTestId("sidebar")).toHaveCount(0);

  await expect(second).toHaveURL(/\/login(\?|$)/);
  await expect(second.getByRole("heading", { name: "Accedi" })).toBeVisible();
  await expect(second.getByTestId("sidebar")).toHaveCount(0);
  expect(
    await second.evaluate(
      () => (window as unknown as { __doc?: string }).__doc,
    ),
  ).toBe("same-document");

  expect(api.logoutCalls).toBe(1);
  expect(api.reusedAnswers).toBe(0);
});

test("after logout the session is really gone: a reload stays on Login", async ({
  page,
  api,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("sidebar")).toBeVisible();
  await api.idle();

  await page.getByRole("button", { name: "Esci" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await api.idle();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Accedi" })).toBeVisible();
  await expect(page.getByTestId("sidebar")).toHaveCount(0);

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
  expect(api.logoutCalls).toBe(1);
  expect(api.reusedAnswers).toBe(0);
});

test.describe("compact layout", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("Account has the Esci button and it signs out", async ({
    page,
    api,
  }) => {
    await page.goto("/settings/account");
    await expect(page.getByTestId("tab-bar")).toBeVisible();

    await page.getByRole("button", { name: "Esci" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Accedi" })).toBeVisible();
    expect(api.logoutCalls).toBe(1);
  });
});
