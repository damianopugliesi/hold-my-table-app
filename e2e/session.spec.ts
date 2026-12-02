/**
 * Task 02-04: session behaviour in a real browser (ADR 001, ADR 002) against the fake API in
 * e2e/support/mockApi.ts (single-use refresh cookie, TOKEN_REUSED on reuse).
 *
 * Contract for the app:
 *  - Reload on `/`, `/layout`, `/settings` with a valid refresh cookie stays signed in: the user
 *    sees the shell and NEVER the Login screen (no `/login` URL, no "Accedi" heading, not even
 *    for a frame: the launch screen is shown while the silent refresh runs).
 *  - Two pages of one context reloading together both stay signed in (Web Locks serialise the
 *    refresh, BroadcastChannel shares the token) and the mock never answers TOKEN_REUSED.
 *  - No access token in localStorage/sessionStorage, the refresh cookie is HttpOnly.
 *  - Guards: signed out -> `/login?next=<path>`; signed in on `/login?next=<path>` -> `<path>`.
 *
 * "Signed in" here means the silent refresh at load; the Login form itself is task 02-05.
 */
import type { Page } from "@playwright/test";

import { expect, test } from "./support/fixtures";

/** Records every URL the page has been on and whether an "Accedi" element ever rendered. */
async function watchForLogin(page: Page) {
  const urls: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) urls.push(frame.url());
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __sawLogin?: boolean };
    const check = () => {
      for (const el of Array.from(document.querySelectorAll("*"))) {
        if (el.children.length === 0 && el.textContent?.trim() === "Accedi") {
          w.__sawLogin = true;
        }
      }
    };
    new MutationObserver(check).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
  return {
    async expectNeverSeenLogin() {
      expect(
        urls.filter((u) => new URL(u).pathname.startsWith("/login")),
      ).toEqual([]);
      const saw = await page
        .evaluate(
          () =>
            (window as unknown as { __sawLogin?: boolean }).__sawLogin === true,
        )
        .catch(() => false);
      expect(saw, "the Login screen was rendered").toBe(false);
    },
  };
}

test.use({ viewport: { width: 1280, height: 800 } });

test.describe("signed in", () => {
  for (const route of ["/", "/layout", "/settings"]) {
    test(`reload on ${route} stays signed in and never shows Login`, async ({
      page,
      api,
    }) => {
      const watcher = await watchForLogin(page);
      await page.goto(route);
      await expect(page.getByTestId("sidebar")).toBeVisible();
      const pathname = new URL(page.url()).pathname;
      expect(pathname).toBe(route);

      await page.reload();
      await expect(page.getByTestId("sidebar")).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(route);

      await page.reload();
      await expect(page.getByTestId("sidebar")).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(route);

      await watcher.expectNeverSeenLogin();
      expect(api.refreshCalls).toBeGreaterThanOrEqual(3);
      expect(api.reusedAnswers).toBe(0);
    });
  }

  test("two pages reloading at the same time both stay signed in, no TOKEN_REUSED", async ({
    context,
    page,
    api,
  }) => {
    const second = await context.newPage();
    const watchFirst = await watchForLogin(page);
    const watchSecond = await watchForLogin(second);

    await page.goto("/");
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await second.goto("/layout");
    await expect(second.getByTestId("sidebar")).toBeVisible();

    await Promise.all([page.reload(), second.reload()]);
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await expect(second.getByTestId("sidebar")).toBeVisible();
    // The page that lost the lock race may still be rotating the token after it shows the shell
    // (it got the token from the other page): do not reload in the middle of that on purpose.
    await api.idle();

    // And once more, to catch a race that happens only some of the time.
    await Promise.all([page.reload(), second.reload()]);
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await expect(second.getByTestId("sidebar")).toBeVisible();

    await api.idle();
    expect(new URL(page.url()).pathname).toBe("/");
    expect(new URL(second.url()).pathname).toBe("/layout");
    await watchFirst.expectNeverSeenLogin();
    await watchSecond.expectNeverSeenLogin();
    expect(api.reusedAnswers).toBe(0);
  });

  test("no token in localStorage or sessionStorage after sign-in and reload", async ({
    page,
    api,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("sidebar")).toBeVisible();

    expect(api.issuedAccessTokens.length).toBeGreaterThanOrEqual(2);
    const dump = await page.evaluate(() => ({
      local: JSON.stringify(Object.entries(localStorage)),
      session: JSON.stringify(Object.entries(sessionStorage)),
      cookie: document.cookie,
    }));
    for (const store of [dump.local, dump.session]) {
      for (const token of api.issuedAccessTokens) {
        expect(store).not.toContain(token);
      }
      expect(store).not.toMatch(/access|token|bearer|refresh|jwt/i);
      expect(store).not.toContain(api.currentRefreshToken ?? "no-token");
    }
    // The refresh cookie is HttpOnly: JavaScript cannot see it.
    expect(dump.cookie).not.toContain("refresh_token");
  });

  test("signed in on /login?next=/layout lands on /layout", async ({
    page,
  }) => {
    await page.goto("/login?next=%2Flayout");
    await expect(page.getByTestId("sidebar")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/layout");
  });

  test("signed in on /login?next=//evil.example lands on /", async ({
    page,
  }) => {
    await page.goto("/login?next=//evil.example");
    await expect(page.getByTestId("sidebar")).toBeVisible();
    expect(new URL(page.url()).origin).toBe("http://localhost:5173");
    expect(new URL(page.url()).pathname).toBe("/");
  });
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("/settings redirects to /login?next=%2Fsettings and shows no shell", async ({
    page,
    api,
  }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
    await expect(page.getByTestId("sidebar")).toHaveCount(0);
    expect(api.refreshCalls).toBe(1);
    expect(api.reusedAnswers).toBe(0);
  });
});
