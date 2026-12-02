/**
 * Task 02-05: signing in through the Login form in a real browser, against the fake API in
 * e2e/support/mockApi.ts (its login branch accepts only MOCK_EMAIL / MOCK_PASSWORD).
 *
 * Contract for the app (texts come from src/i18n/locales/it/auth.json, keys `login.*`):
 *  - A signed-out user opening `/settings` is sent to `/login?next=%2Fsettings`, fills the
 *    e-mail and password fields (found by label `login.emailLabel` / `login.passwordLabel`),
 *    presses the button `login.submit` and lands on `/settings` with the app shell visible.
 *  - Wrong credentials keep the user on /login with `login.errors.invalidCredentials` visible,
 *    the e-mail kept and the password cleared; a correct retry then works.
 *  - After signing in the session survives a reload (the mock set the refresh cookie) and no
 *    token ends up in localStorage / sessionStorage.
 *  - Pressing Enter in the password field submits.
 */
import it from "../src/i18n/locales/it/auth.json";
import { MOCK_EMAIL, MOCK_PASSWORD } from "./support/mockApi";
import { expect, test } from "./support/fixtures";

// Loosely typed: the keys do not exist in auth.json until the task is done.
type LoginText = Record<string, string> & { errors: Record<string, string> };
const text = it.login as unknown as LoginText;

test("auth.json has the login strings the form needs", () => {
  for (const key of [
    "emailLabel",
    "passwordLabel",
    "submit",
    "expiredNotice",
  ] as const) {
    expect(text[key], `auth.json login.${key}`).toBeTruthy();
  }
  expect(
    text.errors.invalidCredentials,
    "login.errors.invalidCredentials",
  ).toBeTruthy();
});

test.use({ viewport: { width: 1280, height: 800 }, signedIn: false });

test("signed-out user opens /settings, signs in and returns to /settings", async ({
  page,
  api,
}) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
  await expect(page.getByTestId("sidebar")).toHaveCount(0);

  await page.getByLabel(text.emailLabel).fill(MOCK_EMAIL);
  await page
    .getByLabel(text.passwordLabel, { exact: true })
    .fill(MOCK_PASSWORD);
  await page.getByRole("button", { name: text.submit }).click();

  await expect(page.getByTestId("sidebar")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/settings");
  expect(api.issuedAccessTokens.length).toBeGreaterThanOrEqual(1);

  // The session survives a reload (refresh cookie set by the login answer).
  await page.reload();
  await expect(page.getByTestId("sidebar")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/settings");
  expect(api.reusedAnswers).toBe(0);

  const dump = await page.evaluate(() =>
    JSON.stringify([
      ...Object.entries(localStorage),
      ...Object.entries(sessionStorage),
    ]),
  );
  for (const token of api.issuedAccessTokens) {
    expect(dump).not.toContain(token);
  }
});

test("wrong password shows one message, keeps the e-mail, clears the password; retry works", async ({
  page,
}) => {
  await page.goto("/login?next=%2Fsettings");
  const email = page.getByLabel(text.emailLabel);
  const password = page.getByLabel(text.passwordLabel, { exact: true });

  await email.fill(MOCK_EMAIL);
  await password.fill("wrong password");
  await page.getByRole("button", { name: text.submit }).click();

  await expect(page.getByText(text.errors.invalidCredentials)).toBeVisible();
  await expect(email).toHaveValue(MOCK_EMAIL);
  await expect(password).toHaveValue("");
  expect(new URL(page.url()).pathname).toBe("/login");

  await password.fill(MOCK_PASSWORD);
  await password.press("Enter");

  await expect(page.getByTestId("sidebar")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/settings");
});

test("an expired session redirect shows the notice", async ({ page }) => {
  await page.goto("/login?next=%2Fsettings&reason=expired");
  await expect(page.getByText(text.expiredNotice)).toBeVisible();
});
