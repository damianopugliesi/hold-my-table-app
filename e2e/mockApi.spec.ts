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

  test("starts empty with `shifts: []`, creates shifts and lists them", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false, shifts: [] });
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
    const api = await installMockApi(context, {
      signedIn: false,
      shifts: [],
      shiftOverlapDays: [3],
    });
    await page.goto("/");
    expect((await call(page, "POST", shift(2))).status).toBe(201);
    const refused = await call(page, "POST", shift(3));
    expect(refused.status).toBe(409);
    expect(refused.body).toEqual(expect.objectContaining({ code: "SHIFT_OVERLAP" }));
    expect(((await call(page, "GET")).body as unknown[]).length).toBe(1);
    expect(api.shiftCreateCalls).toBe(2);
  });
});

test.describe("default shifts and POST /reservations (task 05-04)", () => {
  type Page = import("@playwright/test").Page;
  const send = (page: Page, method: "GET" | "POST", path: string, body?: unknown, auth = true) =>
    page.evaluate(
      async ({ origin, method, path, body, auth }) => {
        const response = await fetch(`${origin}/api/v1/manager${path}`, {
          method,
          headers: {
            ...(auth ? { Authorization: "Bearer test" } : {}),
            "content-type": "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        return {
          status: response.status,
          body: (await response.json()) as Record<string, unknown>,
        };
      },
      { origin: API_ORIGIN, method, path, body, auth },
    );
  const booking = {
    startAt: "2099-06-01T17:00:00Z",
    partySize: 4,
    guest: { fullName: "Anna Verdi", email: null, phone: "+393331234567" },
    preferredArea: "INDOOR",
    walkIn: false,
    force: false,
    guestNotes: "Birthday",
    internalNotes: null,
    locale: "it",
  };

  test("GET /shifts defaults to one ROLLING dinner on each day of the week", async ({
    page,
    context,
  }) => {
    await installMockApi(context, { signedIn: false });
    await page.goto("/");
    const shifts = (await send(page, "GET", "/shifts")).body as unknown as {
      dayOfWeek: number;
      seatingMode: string;
      start: string;
      lastSeating: string;
      slotInterval: number;
    }[];
    expect(shifts.map((s) => s.dayOfWeek)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(shifts[0]).toMatchObject({
      seatingMode: "ROLLING",
      start: "19:00",
      lastSeating: "21:30",
      slotInterval: 30,
    });
  });

  test("GET /shifts serves the option `shifts`", async ({ page, context }) => {
    await installMockApi(context, { signedIn: false, shifts: [{ id: "x", name: "Solo" }] });
    await page.goto("/");
    expect((await send(page, "GET", "/shifts")).body).toEqual([{ id: "x", name: "Solo" }]);
  });

  test("POST /reservations answers 201 built from the body and records it", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false });
    await page.goto("/");
    const created = await send(page, "POST", "/reservations", booking);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      status: "CONFIRMED",
      source: "MANAGER",
      partySize: 4,
      startAt: booking.startAt,
      endAt: "2099-06-01T18:30:00.000Z",
      guest: { fullName: "Anna Verdi", email: "", phone: "+393331234567" },
      guestNotes: "Birthday",
      tables: [{ id: MOCK_TABLE.id, label: MOCK_TABLE.label }],
    });
    expect(String(created.body.code)).toMatch(/^N3W\d{3}$/);
    expect(api.reservationCreateBodies).toEqual([booking]);
  });

  test("createRefusals: a 422 refuses the first request with its extras, force lifts it", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, {
      signedIn: false,
      createRefusals: [
        {
          status: 422,
          code: "PARTY_SIZE_NOT_ALLOWED",
          extras: { minPartySize: 1, maxPartySize: 8 },
        },
      ],
    });
    await page.goto("/");
    const refused = await send(page, "POST", "/reservations", booking);
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({
      code: "PARTY_SIZE_NOT_ALLOWED",
      minPartySize: 1,
      maxPartySize: 8,
    });
    const forced = await send(page, "POST", "/reservations", { ...booking, force: true });
    expect(forced.status).toBe(201);
    expect(api.reservationCreateBodies).toEqual([booking, { ...booking, force: true }]);
  });

  test("createRefusals: a 409 applies even to a forced request; null accepts; the end creates", async ({
    page,
    context,
  }) => {
    await installMockApi(context, {
      signedIn: false,
      createRefusals: [{ status: 409, code: "SLOT_TAKEN" }, null],
    });
    await page.goto("/");
    expect((await send(page, "POST", "/reservations", { ...booking, force: true })).status).toBe(
      409,
    );
    expect((await send(page, "POST", "/reservations", booking)).status).toBe(201);
    expect((await send(page, "POST", "/reservations", booking)).status).toBe(201);
  });

  test("a walk-in is SEATED and starts now", async ({ page, context }) => {
    await installMockApi(context, { signedIn: false });
    await page.goto("/");
    const before = Date.now();
    const { startAt, walkIn, ...rest } = booking;
    void startAt;
    void walkIn;
    const created = await send(page, "POST", "/reservations", { ...rest, walkIn: true });
    expect(created.body.status).toBe("SEATED");
    expect(Date.parse(String(created.body.startAt))).toBeGreaterThanOrEqual(before - 1000);
  });

  test("the created reservation is in the dashboard and in the search, with distinct codes", async ({
    page,
    context,
  }) => {
    await installMockApi(context, { signedIn: false });
    await page.goto("/");
    const first = await send(page, "POST", "/reservations", booking);
    const second = await send(page, "POST", "/reservations", {
      ...booking,
      guest: { ...booking.guest, fullName: "Luca Neri" },
    });
    expect(first.body.code).not.toBe(second.body.code);
    const dashboard = (await send(page, "GET", "/dashboard/today")).body as unknown as {
      shifts: { reservations: number; covers: number; items: { code: string }[] }[];
    };
    expect(dashboard.shifts[0].items.map((i) => i.code)).toEqual([
      first.body.code,
      second.body.code,
    ]);
    expect(dashboard.shifts[0]).toMatchObject({ reservations: 2, covers: 8 });
    const found = (await send(page, "GET", `/reservations?q=${String(second.body.code)}`))
      .body as unknown as { items: { code: string }[] };
    expect(found.items.map((i) => i.code)).toEqual([second.body.code]);
  });

  test("without a Bearer token it is a violation answered 401", async ({ page, context }) => {
    const api = await installMockApi(context, { signedIn: false });
    await page.goto("/");
    expect((await send(page, "POST", "/reservations", booking, false)).status).toBe(401);
    expect(api.violations).toEqual(["POST /reservations without a Bearer token"]);
  });
});

test.describe("POST /reservations/{id}/{action} (task 04-05)", () => {
  type Page = import("@playwright/test").Page;
  const send = (page: Page, id: string, action: string, body?: Record<string, unknown>) =>
    page.evaluate(
      async ({ origin, id, action, body }) => {
        const response = await fetch(`${origin}/api/v1/manager/reservations/${id}/${action}`, {
          method: "POST",
          headers: { Authorization: "Bearer test", "content-type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        return {
          status: response.status,
          body: (await response.json()) as Record<string, unknown>,
        };
      },
      { origin: API_ORIGIN, id, action, body },
    );
  const get = (page: Page, path: string) =>
    page.evaluate(
      async ({ origin, path }) => {
        const response = await fetch(`${origin}/api/v1/manager${path}`, {
          headers: { Authorization: "Bearer test" },
        });
        return (await response.json()) as Record<string, unknown>;
      },
      { origin: API_ORIGIN, path },
    );
  const pending = mockReservation({
    id: "eeeeeeee-0000-4000-8000-0000000000a1",
    status: "PENDING",
    // in the past: once confirmed it may be marked no-show (task 04-12)
    startAt: "2000-06-01T16:00:00Z",
    endAt: "2000-06-01T17:30:00Z",
  });
  const confirmed = mockReservation({
    id: "eeeeeeee-0000-4000-8000-0000000000a2",
    code: "ANNA22",
    status: "CONFIRMED",
    // in the past: the backend refuses no-show before start + 15 min (task 04-12)
    startAt: "2000-06-01T17:00:00Z",
    endAt: "2000-06-01T18:30:00Z",
  });
  const dashboard = {
    shifts: [
      { shiftId: null, name: null, start: null, lastSeating: null, items: [pending, confirmed] },
    ],
  };
  const shiftOf = (body: Record<string, unknown>) =>
    (
      body.shifts as { pending: number; seated: number; items: { id: string; status: string }[] }[]
    )[0];

  // [action, id, status it starts from, status it leads to]
  const allowed: [string, typeof pending, string][] = [
    ["confirm", pending, "CONFIRMED"],
    ["reject", pending, "REJECTED"],
    ["cancel", pending, "CANCELLED_BY_RESTAURANT"],
    ["seat", confirmed, "SEATED"],
    ["no-show", confirmed, "NO_SHOW"],
    ["cancel", confirmed, "CANCELLED_BY_RESTAURANT"],
  ];
  for (const [action, item, to] of allowed) {
    test(`${action} on ${item.status} answers the item as ${to} with version + 1`, async ({
      page,
      context,
    }) => {
      await installMockApi(context, { signedIn: false, dashboard });
      await page.goto("/");
      const { status, body } = await send(page, item.id, action);
      expect(status).toBe(200);
      expect(body).toEqual(expect.objectContaining({ id: item.id, status: to, version: 2 }));
    });
  }

  test("the chain seat, unseat, seat, complete, and no-show then seat, follow the table", async ({
    page,
    context,
  }) => {
    await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    const statuses = async (id: string, action: string) =>
      (await send(page, id, action)).body.status;
    expect(await statuses(confirmed.id, "seat")).toBe("SEATED");
    expect(await statuses(confirmed.id, "unseat")).toBe("CONFIRMED");
    expect(await statuses(confirmed.id, "seat")).toBe("SEATED");
    expect(await statuses(confirmed.id, "complete")).toBe("COMPLETED");
    expect(await statuses(pending.id, "confirm")).toBe("CONFIRMED");
    expect(await statuses(pending.id, "no-show")).toBe("NO_SHOW");
    expect(await statuses(pending.id, "seat")).toBe("SEATED");
  });

  test("a forbidden transition is 409 INVALID_STATE_TRANSITION and changes nothing", async ({
    page,
    context,
  }) => {
    await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    for (const [id, action] of [
      [pending.id, "seat"],
      [pending.id, "complete"],
      [pending.id, "no-show"],
      [confirmed.id, "confirm"],
      [confirmed.id, "reject"],
      [confirmed.id, "unseat"],
      [confirmed.id, "complete"],
    ]) {
      const refused = await send(page, id, action);
      expect(refused.status, `${action} on ${id}`).toBe(409);
      expect(refused.body).toEqual(expect.objectContaining({ code: "INVALID_STATE_TRANSITION" }));
    }
    const after = shiftOf(await get(page, "/dashboard/today"));
    expect(after.items.map((i) => i.status)).toEqual(["PENDING", "CONFIRMED"]);
  });

  test("no-show before start + 15 min is 409 INVALID_STATE_TRANSITION and changes nothing (task 04-12)", async ({
    page,
    context,
  }) => {
    const future = mockReservation({ id: "eeeeeeee-0000-4000-8000-0000000000a3", code: "FUT001" });
    await installMockApi(context, {
      signedIn: false,
      dashboard: {
        shifts: [{ shiftId: null, name: null, start: null, lastSeating: null, items: [future] }],
      },
    });
    await page.goto("/");
    const refused = await send(page, future.id, "no-show");
    expect(refused.status).toBe(409);
    expect(refused.body).toEqual(expect.objectContaining({ code: "INVALID_STATE_TRANSITION" }));
    const after = shiftOf(await get(page, "/dashboard/today"));
    expect(after.items.map((i) => i.status)).toEqual(["CONFIRMED"]);
  });

  test("a terminal status refuses every action", async ({ page, context }) => {
    await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    expect((await send(page, pending.id, "reject")).status).toBe(200);
    for (const action of ["confirm", "reject", "seat", "unseat", "complete", "no-show", "cancel"]) {
      expect((await send(page, pending.id, action)).status, action).toBe(409);
    }
  });

  test("an unknown id or action is 404 NOT_FOUND", async ({ page, context }) => {
    await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    const unknownId = await send(page, "eeeeeeee-0000-4000-8000-0000000000ff", "confirm");
    expect(unknownId.status).toBe(404);
    expect(unknownId.body).toEqual(expect.objectContaining({ code: "NOT_FOUND" }));
    expect((await send(page, pending.id, "teleport")).status).toBe(404);
  });

  test("a reason over 500 characters is 400 VALIDATION_ERROR on `reason`; 500 is accepted", async ({
    page,
    context,
  }) => {
    await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    const refused = await send(page, pending.id, "confirm", { reason: "x".repeat(501) });
    expect(refused.status).toBe(400);
    expect(refused.body).toEqual(
      expect.objectContaining({
        code: "VALIDATION_ERROR",
        errors: [expect.objectContaining({ field: "reason" })],
      }),
    );
    expect((await send(page, pending.id, "confirm", { reason: "x".repeat(500) })).status).toBe(200);
  });

  test("the new status is served by the dashboard (counters follow) and by the search", async ({
    page,
    context,
  }) => {
    await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    const before = shiftOf(await get(page, "/dashboard/today"));
    expect([before.pending, before.seated]).toEqual([1, 0]);

    await send(page, pending.id, "confirm");
    await send(page, confirmed.id, "seat");
    const after = shiftOf(await get(page, "/dashboard/today"));
    expect(after.items.map((i) => i.status)).toEqual(["CONFIRMED", "SEATED"]);
    expect([after.pending, after.seated]).toEqual([0, 1]);
    const found = (await get(page, "/reservations?q=ANNA22")).items as { status: string }[];
    expect(found.map((i) => i.status)).toEqual(["SEATED"]);
    // the options themselves are not mutated: a new install starts from the original statuses
    expect(pending.status).toBe("PENDING");
    expect(confirmed.status).toBe("CONFIRMED");
  });

  test("explicit counters of a shift move by the difference the actions make", async ({
    page,
    context,
  }) => {
    await installMockApi(context, {
      signedIn: false,
      dashboard: {
        shifts: [
          {
            shiftId: null,
            name: null,
            start: null,
            lastSeating: null,
            items: [pending, confirmed],
            pending: 4,
            seated: 2,
          },
        ],
      },
    });
    await page.goto("/");
    await send(page, pending.id, "confirm");
    await send(page, confirmed.id, "seat");
    const after = shiftOf(await get(page, "/dashboard/today"));
    expect([after.pending, after.seated]).toEqual([3, 3]);
  });

  test("records every call with its body, refused ones included, and keeps no body when none", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    await send(page, pending.id, "confirm", { reason: "Tavolo vicino", notifyGuest: false });
    await send(page, confirmed.id, "confirm"); // 409
    await send(page, confirmed.id, "seat");
    expect(api.reservationActionCalls).toEqual([
      {
        id: pending.id,
        action: "confirm",
        body: { reason: "Tavolo vicino", notifyGuest: false },
      },
      { id: confirmed.id, action: "confirm", body: undefined },
      { id: confirmed.id, action: "seat", body: undefined },
    ]);
    expect(api.unhandled).toEqual([]);
  });

  test("refuses an action without a Bearer token and records the violation", async ({
    page,
    context,
  }) => {
    const api = await installMockApi(context, { signedIn: false, dashboard });
    await page.goto("/");
    const status = await page.evaluate(
      async ({ origin, id }) =>
        (
          await fetch(`${origin}/api/v1/manager/reservations/${id}/confirm`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{}",
          })
        ).status,
      { origin: API_ORIGIN, id: pending.id },
    );
    expect(status).toBe(401);
    expect(api.violations).toEqual(["POST /reservations/{id}/{action} without a Bearer token"]);
  });
});
