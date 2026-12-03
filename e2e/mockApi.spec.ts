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

import {
  API_ORIGIN,
  installMockApi,
  MOCK_AREA,
  MOCK_EMAIL,
  MOCK_TABLE,
  mockReservation,
} from "./support/mockApi";

test("aborts and records requests to other origins", async ({ page, context }) => {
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
  expect(api.externalRequests).toEqual(["POST https://other-origin.example/leak"]);
  expect(api.unhandled).toEqual([]);
});

test("does not treat the app or the API origin as external", async ({ page, context }) => {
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
  await expect(api.idle(100, 300)).rejects.toThrow(/idle\(\) timed out after 300 ms/);
  expect(Date.now() - started).toBeLessThan(2_000);
});

test("idle() resolves when nothing happens for quietMs", async ({ context }) => {
  const api = await installMockApi(context, { signedIn: false });
  await api.idle(0, 1_000);
});

test.describe("logout and /me (task 02-08)", () => {
  const LOGOUT = `${API_ORIGIN}/api/v1/manager/auth/logout`;
  const REFRESH = `${API_ORIGIN}/api/v1/manager/auth/refresh`;
  const ME = `${API_ORIGIN}/api/v1/manager/me`;

  type Answer = {
    status: number;
    code?: string;
    email?: string;
    emailVerified?: boolean;
  };

  /** Calls the mock from a page of the app origin, with the browser's cookies. */
  async function call(
    page: import("@playwright/test").Page,
    method: string,
    url: string,
    headers: Record<string, string> = {},
  ): Promise<Answer & { accessToken?: string }> {
    return page.evaluate(
      async ({ method, url, headers }) => {
        const response = await fetch(url, {
          method,
          credentials: "include",
          headers: { "X-Client": "web", ...headers },
        });
        const text = await response.text();
        const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
        return {
          status: response.status,
          code: body.code as string | undefined,
          email: body.email as string | undefined,
          emailVerified: body.emailVerified as boolean | undefined,
          accessToken: body.accessToken as string | undefined,
        };
      },
      { method, url, headers },
    );
  }

  async function onAppOrigin(page: import("@playwright/test").Page) {
    await page.goto("/login"); // any page of the app origin, the fetches are same-site CORS
  }

  test("logout clears the refresh cookie and revokes the family", async ({ page, context }) => {
    const api = await installMockApi(context, { signedIn: true });
    await onAppOrigin(page);
    await api.idle();
    expect((await context.cookies()).some((c) => c.name === "refresh_token")).toBe(true);

    const answer = await call(page, "POST", LOGOUT);

    expect(answer.status).toBe(204);
    expect(api.logoutCalls).toBe(1);
    expect((await context.cookies()).some((c) => c.name === "refresh_token")).toBe(false);
    const refreshed = await call(page, "POST", REFRESH);
    expect(refreshed).toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(api.reusedAnswers).toBe(0);
  });

  test("logout with no cookie is still a 204 and is counted", async ({ page, context }) => {
    const api = await installMockApi(context, { signedIn: false });
    await onAppOrigin(page);

    expect((await call(page, "POST", LOGOUT)).status).toBe(204);
    expect(api.logoutCalls).toBe(1);
  });

  test("GET /me answers the verified mock user with a Bearer token and 401 without", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false });
    await onAppOrigin(page);

    const ok = await call(page, "GET", ME, { Authorization: "Bearer x" });
    expect(ok).toMatchObject({
      status: 200,
      email: MOCK_EMAIL,
      emailVerified: true,
    });
    expect(api.meCalls).toBe(1);

    const denied = await call(page, "GET", ME);
    expect(denied).toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(api.violations).toEqual(["GET /me without a Bearer token"]);
  });

  test("emailVerified: false is honoured by GET /me", async ({ page, context }) => {
    await installMockApi(context, { signedIn: false, emailVerified: false });
    await onAppOrigin(page);

    const me = await call(page, "GET", ME, { Authorization: "Bearer x" });
    expect(me.emailVerified).toBe(false);
  });
});

test.describe("GET /dashboard/today (task 04-03)", () => {
  const get = (page: import("@playwright/test").Page, bearer: boolean) =>
    page.evaluate(
      async ({ origin, bearer }) => {
        const response = await fetch(`${origin}/api/v1/manager/dashboard/today`, {
          headers: bearer ? { Authorization: "Bearer test" } : {},
        });
        return {
          status: response.status,
          body: (await response.json()) as Record<string, unknown>,
        };
      },
      { origin: API_ORIGIN, bearer },
    );

  test("answers today with one empty shift by default and counts the calls", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false });
    await page.goto("/");
    const { status, body } = await get(page, true);
    expect(status).toBe(200);
    expect(body.date).toBe(new Date().toISOString().slice(0, 10));
    expect(body.timezone).toBe("Europe/Rome");
    expect(body.shifts).toEqual([
      expect.objectContaining({ name: "Cena", items: [], reservations: 0, covers: 0 }),
    ]);
    expect(api.dashboardCalls).toBe(1);
    expect(api.unhandled).toEqual([]);
  });

  test("serves the configured groups with counters derived from the items", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, {
      signedIn: false,
      dashboard: {
        timezone: "Europe/London",
        shifts: [
          {
            shiftId: null,
            name: null,
            start: null,
            lastSeating: null,
            items: [
              mockReservation({ partySize: 3 }),
              mockReservation({ id: "eeeeeeee-0000-4000-8000-000000000002", status: "PENDING" }),
            ],
          },
        ],
      },
    });
    await page.goto("/");
    const { body } = await get(page, true);
    expect(body.timezone).toBe("Europe/London");
    expect(body.shifts).toEqual([
      expect.objectContaining({ shiftId: null, reservations: 2, covers: 5, pending: 1, seated: 0 }),
    ]);
    expect(api.dashboardCalls).toBe(1);
  });

  test("refuses a request without a Bearer token and records the violation", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false });
    await page.goto("/");
    expect((await get(page, false)).status).toBe(401);
    expect(api.violations).toEqual(["GET /dashboard/today without a Bearer token"]);
    expect(api.dashboardCalls).toBe(0);
  });
});

test.describe("GET /reservations, GET /restaurant and the floor (task 04-04)", () => {
  const get = (page: import("@playwright/test").Page, path: string, bearer = true) =>
    page.evaluate(
      async ({ origin, path, bearer }) => {
        const response = await fetch(`${origin}/api/v1/manager${path}`, {
          headers: bearer ? { Authorization: "Bearer test" } : {},
        });
        return { status: response.status, body: (await response.json()) as unknown };
      },
      { origin: API_ORIGIN, path, bearer },
    );
  const mario = mockReservation();
  const anna = mockReservation({
    id: "eeeeeeee-0000-4000-8000-000000000002",
    code: "ANNA22",
    guest: { fullName: "Anna Verdi", email: "anna@example.test", phone: "+390212345671" },
  });
  const dashboard = {
    shifts: [{ shiftId: null, name: null, start: null, lastSeating: null, items: [mario, anna] }],
  };
  const codes = (body: unknown) => (body as { items: { code: string }[] }).items.map((i) => i.code);

  test("searches the dashboard items by code, name, e-mail or phone, case-insensitively", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    expect(codes((await get(page, "/reservations")).body)).toEqual(["K7MPQ2", "ANNA22"]);
    expect(codes((await get(page, "/reservations?q=k7mpq2")).body)).toEqual(["K7MPQ2"]);
    expect(codes((await get(page, "/reservations?q=verdi")).body)).toEqual(["ANNA22"]);
    expect(codes((await get(page, "/reservations?q=mario@")).body)).toEqual(["K7MPQ2"]);
    expect(codes((await get(page, "/reservations?q=2345671")).body)).toEqual(["ANNA22"]);
    expect(codes((await get(page, "/reservations?q=ZZZZZZ")).body)).toEqual([]);
    expect(api.reservationSearchQueries).toEqual([
      "",
      "k7mpq2",
      "verdi",
      "mario@",
      "2345671",
      "ZZZZZZ",
    ]);
  });

  test("serves the option `reservations` instead of the dashboard items when given", async ({
    page,
    context,
  }) => {
    await installMockApi(context, { signedIn: false, dashboard, reservations: [anna] });
    await page.goto("/");
    expect(codes((await get(page, "/reservations")).body)).toEqual(["ANNA22"]);
  });

  test("refuses a search without a Bearer token and records the violation", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false });
    await page.goto("/");
    expect((await get(page, "/reservations?q=x", false)).status).toBe(401);
    expect(api.violations).toEqual(["GET /reservations without a Bearer token"]);
    expect(api.reservationSearchQueries).toEqual([]);
  });

  test("answers the restaurant with the dashboard time zone and counts the calls", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, {
      signedIn: false,
      dashboard: { timezone: "Asia/Tokyo" },
    });
    await page.goto("/");
    const { status, body } = await get(page, "/restaurant");
    expect(status).toBe(200);
    expect(body).toEqual(expect.objectContaining({ timezone: "Asia/Tokyo", published: true }));
    expect(api.restaurantCalls).toBe(1);
    expect((await get(page, "/restaurant", false)).status).toBe(401);
    expect(api.violations).toEqual(["GET /restaurant without a Bearer token"]);
  });

  test("areas and tables are empty by default and follow the option `floor`", async ({
    page,
    context,
  }) => {
    await installMockApi(context, { signedIn: false });
    await page.goto("/");
    expect((await get(page, "/areas")).body).toEqual([]);
    expect((await get(page, "/tables")).body).toEqual([]);
    await context.unrouteAll();

    await installMockApi(context, {
      signedIn: false,
      floor: { areas: [MOCK_AREA], tables: [MOCK_TABLE] },
    });
    expect((await get(page, "/areas")).body).toEqual([MOCK_AREA]);
    expect((await get(page, "/tables")).body).toEqual([MOCK_TABLE]);
    expect(MOCK_TABLE.id).toBe(mockReservation().tables[0].id);
    expect(MOCK_TABLE.areaId).toBe(MOCK_AREA.id);
  });
});

test.describe("GET and POST /shifts (task 04-08)", () => {
  const call = (
    page: import("@playwright/test").Page,
    method: "GET" | "POST",
    body?: Record<string, unknown>,
  ) =>
    page.evaluate(
      async ({ origin, method, body }) => {
        const response = await fetch(`${origin}/api/v1/manager/shifts`, {
          method,
          headers: { Authorization: "Bearer test", "content-type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        return { status: response.status, body: (await response.json()) as unknown };
      },
      { origin: API_ORIGIN, method, body },
    );
  const shift = (dayOfWeek: number) => ({
    name: "Cena",
    dayOfWeek,
    start: "19:00",
    lastSeating: "21:30",
    seatingMode: "ROLLING",
    slotInterval: 30,
    active: true,
  });

  test("starts empty, creates shifts and lists them", async ({ page, context }) => {
    const api = await installMockApi(context, { signedIn: false });
    await page.goto("/");
    expect(await call(page, "GET")).toEqual({ status: 200, body: [] });
    const created = await call(page, "POST", shift(2));
    expect(created.status).toBe(201);
    expect(created.body).toEqual(expect.objectContaining({ ...shift(2), version: 0 }));
    expect(((await call(page, "GET")).body as unknown[]).length).toBe(1);
    expect(api.shiftCreateCalls).toBe(1);
    expect(api.unhandled).toEqual([]);
  });

  test("answers 409 SHIFT_OVERLAP for the configured days and creates nothing for them", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false, shiftOverlapDays: [3] });
    await page.goto("/");
    expect((await call(page, "POST", shift(2))).status).toBe(201);
    const refused = await call(page, "POST", shift(3));
    expect(refused.status).toBe(409);
    expect(refused.body).toEqual(expect.objectContaining({ code: "SHIFT_OVERLAP" }));
    expect(((await call(page, "GET")).body as unknown[]).length).toBe(1);
    expect(api.shiftCreateCalls).toBe(2);
  });
});
