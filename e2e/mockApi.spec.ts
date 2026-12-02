/**
 * Task 02-05 (02-04 review): the guard rails of e2e/support/mockApi.ts itself.
 *
 *  - A request to an origin that is neither the app (localhost:5173) nor the API (localhost:8080)
 *    is aborted (the page's fetch rejects) and recorded in `api.externalRequests`.
 *  - Requests to the API origin still reach the mock (unknown endpoint -> 501 + `unhandled`).
 *  - `idle(quietMs, timeoutMs)` rejects with a clear message once `timeoutMs` has passed.
 *
 * Uses `installMockApi` directly (not the auto fixture), because the fixture would fail these
 * tests for the very requests they provoke.
 */
import { expect, test } from "@playwright/test";

import { API_ORIGIN, installMockApi } from "./support/mockApi";

test("aborts and records requests to other origins", async ({
  page,
  context,
}) => {
  const api = await installMockApi(context, { signedIn: false });
  await page.goto("/");

  const outcome = await page.evaluate(async () => {
    try {
      await fetch("https://other-origin.example/leak", {
        method: "POST",
        body: "x",
      });
      return "reached";
    } catch {
      return "aborted";
    }
  });

  expect(outcome).toBe("aborted");
  expect(api.externalRequests).toEqual([
    "POST https://other-origin.example/leak",
  ]);
  expect(api.unhandled).toEqual([]);
});

test("does not treat the app or the API origin as external", async ({
  page,
  context,
}) => {
  const api = await installMockApi(context, { signedIn: false });
  await page.goto("/");

  const status = await page.evaluate(
    async (origin) => (await fetch(`${origin}/api/v1/manager/nothing`)).status,
    API_ORIGIN,
  );

  expect(status).toBe(501);
  expect(api.unhandled).toHaveLength(1);
  expect(api.externalRequests).toEqual([]);
});

test("idle() rejects with a clear error when a refresh stays in flight past the timeout", async ({
  page,
  context,
}) => {
  const api = await installMockApi(context, {
    signedIn: false,
    refreshDelayMs: 3_000,
  });
  await page.goto("/");
  // Fire a refresh by hand and do not wait for the (slow) answer.
  await page.evaluate((origin) => {
    void fetch(`${origin}/api/v1/manager/auth/refresh`, {
      method: "POST",
      headers: { "X-Client": "web" },
      credentials: "include",
    }).catch(() => undefined);
  }, API_ORIGIN);
  await expect.poll(() => api.refreshCalls).toBeGreaterThanOrEqual(1);

  const started = Date.now();
  await expect(api.idle(100, 300)).rejects.toThrow(
    /idle\(\) timed out after 300 ms/,
  );
  expect(Date.now() - started).toBeLessThan(2_000);
});

test("idle() resolves when nothing happens for quietMs", async ({
  context,
}) => {
  const api = await installMockApi(context, { signedIn: false });
  await api.idle(0, 1_000);
});
