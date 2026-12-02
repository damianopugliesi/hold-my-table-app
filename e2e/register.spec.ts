/**
 * Task 02-06: signing up through the Sign-up screen in a real browser, signed out, against the
 * fake API in e2e/support/mockApi.ts (register -> 201, resend -> 202, password "weak" -> 400).
 *
 * Contract for the app (texts from src/i18n/locales/it/auth.json, keys `register.*`; the field
 * labels, button names and the success texts are those described in
 * src/features/auth/RegisterScreen.test.tsx):
 *  - `/register` is reachable signed out and shows the form (no redirect to /login).
 *  - Filling the four fields and pressing `register.submit` posts
 *    `{ fullName, email, password, restaurantName, locale: "it" }` and shows the success state
 *    with the typed e-mail; the URL stays `/register` with no query string and no hash.
 *  - Pressing `register.success.resend` posts `{ email }` and shows `register.success.resent`.
 *  - A 400 on the password shows the server message under the password field and keeps the values.
 *  - The success link `register.success.loginLink` goes to `/login`.
 */
import it from "../src/i18n/locales/it/auth.json";
import {
  MOCK_WEAK_PASSWORD,
  MOCK_WEAK_PASSWORD_MESSAGE,
} from "./support/mockApi";
import { expect, test } from "./support/fixtures";

// Loosely typed: the keys do not exist in auth.json until the task is done.
type Text = Record<string, string> & {
  errors: Record<string, string>;
  success: Record<string, string>;
};
const text = it.register as unknown as Text;

test("auth.json has the register strings the form needs", () => {
  for (const key of [
    "fullNameLabel",
    "emailLabel",
    "passwordLabel",
    "restaurantNameLabel",
    "submit",
  ] as const) {
    expect(text[key], `auth.json register.${key}`).toBeTruthy();
  }
  for (const key of ["body", "resend", "resent", "loginLink"] as const) {
    expect(
      text.success?.[key],
      `auth.json register.success.${key}`,
    ).toBeTruthy();
  }
});

test.use({ viewport: { width: 1280, height: 800 }, signedIn: false });

const EMAIL = "owner@example.test";

async function fillForm(
  page: import("@playwright/test").Page,
  password = "Str0ng!passw0rd",
) {
  await page.getByLabel(text.fullNameLabel).fill("Matteo Rossi");
  await page.getByLabel(text.emailLabel).fill(EMAIL);
  await page.getByLabel(text.passwordLabel, { exact: true }).fill(password);
  await page.getByLabel(text.restaurantNameLabel).fill("Sushiko");
}

test("signed-out user signs up, sees the check-your-inbox state and resends", async ({
  page,
  api,
}) => {
  await page.goto("/register");
  expect(new URL(page.url()).pathname).toBe("/register");

  await fillForm(page);
  await page.getByRole("button", { name: text.submit }).click();

  await expect(
    page.getByText(text.success.body.replace("{{email}}", EMAIL)),
  ).toBeVisible();
  expect(api.registerBodies).toEqual([
    {
      fullName: "Matteo Rossi",
      email: EMAIL,
      password: "Str0ng!passw0rd",
      restaurantName: "Sushiko",
      locale: "it",
    },
  ]);
  const url = new URL(page.url());
  expect(url.pathname).toBe("/register");
  expect(url.search).toBe("");
  expect(url.hash).toBe("");

  await page.getByRole("button", { name: text.success.resend }).click();
  await expect(page.getByText(text.success.resent)).toBeVisible();
  expect(api.resendBodies).toEqual([{ email: EMAIL }]);

  await page.getByRole("link", { name: text.success.loginLink }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("a 400 on the password shows the server message and keeps the values", async ({
  page,
  api,
}) => {
  await page.goto("/register");
  await fillForm(page, MOCK_WEAK_PASSWORD);
  await page.getByRole("button", { name: text.submit }).click();

  await expect(page.getByText(MOCK_WEAK_PASSWORD_MESSAGE)).toBeVisible();
  await expect(page.getByLabel(text.emailLabel)).toHaveValue(EMAIL);
  await expect(page.getByLabel(text.restaurantNameLabel)).toHaveValue(
    "Sushiko",
  );
  expect(api.registerBodies).toEqual([]);
  expect(new URL(page.url()).pathname).toBe("/register");
});
