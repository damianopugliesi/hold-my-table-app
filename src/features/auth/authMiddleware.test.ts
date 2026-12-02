/**
 * Task 02-01: auth middleware registered on `apiClient`.
 *
 * Public API expected from `src/features/auth/authMiddleware.ts`:
 *  - `authMiddleware`  an `openapi-fetch` `Middleware` (`onRequest` + `onResponse`) that
 *    `src/features/auth/apiClient.ts` registers with `apiClient.use(authMiddleware)` at module
 *    load, so these tests go through `apiClient` only.
 *
 * Behaviour:
 *  - `onRequest`: adds `Authorization: Bearer <token>` when `tokenStore.get()` is set, except on
 *    `/api/v1/manager/auth/login`, `/auth/register`, `/auth/verify-email` (and
 *    `/auth/verify-email/resend`) and `/auth/refresh`.
 *  - `onResponse`: on `401` from any other endpoint calls `refreshSession()` (single-flight) and,
 *    on `ok`, retries the original request ONCE with the new token and returns that response.
 *    A second 401, or a refresh result `unauthorized`, clears the store and returns the 401.
 *    Auth endpoints (list above) never trigger a refresh.
 *  - Clear reasons: refresh `TOKEN_REUSED` -> 'reused'; `TOKEN_EXPIRED` -> 'expired';
 *    `UNAUTHORIZED` (or a missing code) -> 'expired'; a second 401 after a successful refresh
 *    -> 'expired'.
 *  - A 401 when the store had NO token at request time: no refresh, the 401 is returned
 *    unchanged (bootstrap refresh is SessionProvider's job, 02-03; avoids refresh storms
 *    after logout).
 *  - refresh `network` (also 429 and 5xx on refresh): the store is NOT cleared; the original 401 is returned; no retry.
 *  - Never writes to localStorage, sessionStorage or document.cookie; never passes a token or
 *    Authorization value to console.*.
 */
import { HttpResponse, http as mswHttp } from "msw";

import { server } from "@/test/server";

import { apiClient } from "./apiClient";
import { setRefreshLock, type RefreshLock } from "./refresh";
import { tokenStore, type TokenStoreEvent } from "./tokenStore";

const BASE = "http://localhost:8080/api/v1/manager";

const me = {
  id: "3f0c1f1e-6a54-4c0e-9d3a-0b1f1d2f7a11",
  email: "owner@example.com",
  locale: "it",
  emailVerified: true,
  memberships: [],
};

function tokens(accessToken: string, expiresIn = 900) {
  return HttpResponse.json({ accessToken, tokenType: "Bearer", expiresIn });
}

function problem(status: number, code: string) {
  return HttpResponse.json(
    { type: "about:blank", title: code, status, code, traceId: "trace-1" },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

/** GET /me answers 200 only to `Bearer <accepted>`, 401 otherwise; records every call. */
function protectedMe(accepted: string, seenAuth: (string | null)[]) {
  return mswHttp.get(`${BASE}/me`, ({ request }) => {
    const auth = request.headers.get("authorization");
    seenAuth.push(auth);
    return auth === `Bearer ${accepted}`
      ? HttpResponse.json(me)
      : problem(401, "UNAUTHORIZED");
  });
}

function counted(handlerBody: () => Response, counter: { n: number }) {
  return () => {
    counter.n += 1;
    return handlerBody();
  };
}

describe("authMiddleware on apiClient", () => {
  let events: TokenStoreEvent[];
  let unsubscribe: () => void;

  beforeEach(() => {
    setRefreshLock(null);
    tokenStore.clear("logout");
    events = [];
    unsubscribe = tokenStore.subscribe((event) => events.push(event));
  });

  afterEach(() => {
    unsubscribe();
    setRefreshLock(null);
    jest.restoreAllMocks();
  });

  describe("Authorization header", () => {
    it("sends Authorization: Bearer <token> when the store has a token", async () => {
      tokenStore.set("access-1", 900);
      const seen: (string | null)[] = [];
      server.use(protectedMe("access-1", seen));

      const { data, error } = await apiClient.GET("/api/v1/manager/me");

      expect(error).toBeUndefined();
      expect(data?.email).toBe("owner@example.com");
      expect(seen).toEqual(["Bearer access-1"]);
    });

    it("sends no Authorization header when the store is empty", async () => {
      let auth: string | null = "unset";
      server.use(
        mswHttp.get(`${BASE}/me`, ({ request }) => {
          auth = request.headers.get("authorization");
          return HttpResponse.json(me);
        }),
      );

      await apiClient.GET("/api/v1/manager/me");

      expect(auth).toBeNull();
    });

    it("keeps X-Client: web on authenticated requests", async () => {
      tokenStore.set("access-1", 900);
      let client: string | null = null;
      server.use(
        mswHttp.get(`${BASE}/me`, ({ request }) => {
          client = request.headers.get("x-client");
          return HttpResponse.json(me);
        }),
      );

      await apiClient.GET("/api/v1/manager/me");

      expect(client).toBe("web");
    });

    it.each([
      ["POST", "/auth/login", { email: "a@b.it", password: "pw" }],
      [
        "POST",
        "/auth/register",
        {
          email: "a@b.it",
          password: "Passw0rd!x",
          fullName: "A",
          restaurantName: "R",
          locale: "it",
        },
      ],
      ["POST", "/auth/verify-email", { token: "abc" }],
      ["POST", "/auth/verify-email/resend", { email: "a@b.it" }],
      ["POST", "/auth/refresh", {}],
    ])("never sends Authorization to %s %s", async (method, path, body) => {
      tokenStore.set("access-1", 900);
      let auth: string | null = "unset";
      server.use(
        mswHttp.post(`${BASE}${path}`, ({ request }) => {
          auth = request.headers.get("authorization");
          return path === "/auth/login" || path === "/auth/refresh"
            ? tokens("x")
            : new HttpResponse(null, {
                status: path.endsWith("resend") ? 202 : 204,
              });
        }),
      );

      // Typed paths differ per endpoint: go through the client with a loose call.
      const call = apiClient as unknown as {
        POST: (path: string, init: { body: unknown }) => Promise<unknown>;
      };
      expect(method).toBe("POST");
      await call.POST(`/api/v1/manager${path}`, { body });

      expect(auth).toBeNull();
    });
  });

  describe("401 handling", () => {
    it("refreshes once and retries once with the new token; the caller gets the 200", async () => {
      tokenStore.set("stale", 900);
      const seen: (string | null)[] = [];
      const refreshes = { n: 0 };
      server.use(
        protectedMe("fresh", seen),
        mswHttp.post(
          `${BASE}/auth/refresh`,
          counted(() => tokens("fresh", 900), refreshes),
        ),
      );

      const { data, error, response } =
        await apiClient.GET("/api/v1/manager/me");

      expect(error).toBeUndefined();
      expect(response.status).toBe(200);
      expect(data?.email).toBe("owner@example.com");
      expect(refreshes.n).toBe(1);
      expect(seen).toEqual(["Bearer stale", "Bearer fresh"]);
      expect(tokenStore.get()).toBe("fresh");
    });

    it("retries a request with a JSON body with the same body", async () => {
      tokenStore.set("stale", 900);
      const bodies: unknown[] = [];
      const auths: (string | null)[] = [];
      server.use(
        mswHttp.post(`${BASE}/areas`, async ({ request }) => {
          auths.push(request.headers.get("authorization"));
          bodies.push(await request.json());
          return request.headers.get("authorization") === "Bearer fresh"
            ? HttpResponse.json({ id: "a1" }, { status: 201 })
            : problem(401, "UNAUTHORIZED");
        }),
        mswHttp.post(`${BASE}/auth/refresh`, () => tokens("fresh")),
      );

      const { response } = await apiClient.POST("/api/v1/manager/areas", {
        body: { name: "Terrace", kind: "OUTDOOR" } as never,
      });

      expect(response.status).toBe(201);
      expect(auths).toEqual(["Bearer stale", "Bearer fresh"]);
      expect(bodies).toEqual([
        { name: "Terrace", kind: "OUTDOOR" },
        { name: "Terrace", kind: "OUTDOOR" },
      ]);
    });

    it("does not refresh or retry on a non-401 error", async () => {
      tokenStore.set("access-1", 900);
      const refreshes = { n: 0 };
      const calls = { n: 0 };
      server.use(
        mswHttp.get(
          `${BASE}/me`,
          counted(() => problem(403, "FORBIDDEN"), calls),
        ),
        mswHttp.post(
          `${BASE}/auth/refresh`,
          counted(() => tokens("x"), refreshes),
        ),
      );

      const { response } = await apiClient.GET("/api/v1/manager/me");

      expect(response.status).toBe(403);
      expect(refreshes.n).toBe(0);
      expect(calls.n).toBe(1);
      expect(tokenStore.get()).toBe("access-1");
    });

    it("does not refresh on a 401 from login (wrong credentials)", async () => {
      const refreshes = { n: 0 };
      server.use(
        mswHttp.post(`${BASE}/auth/login`, () =>
          problem(401, "INVALID_CREDENTIALS"),
        ),
        mswHttp.post(
          `${BASE}/auth/refresh`,
          counted(() => tokens("x"), refreshes),
        ),
      );

      const { response, error } = await apiClient.POST(
        "/api/v1/manager/auth/login",
        {
          body: { email: "a@b.it", password: "wrong" },
        },
      );

      expect(response.status).toBe(401);
      expect((error as { code?: string } | undefined)?.code).toBe(
        "INVALID_CREDENTIALS",
      );
      expect(refreshes.n).toBe(0);
    });

    it("five concurrent 401s cause exactly one POST /auth/refresh", async () => {
      tokenStore.set("stale", 900);
      const seen: (string | null)[] = [];
      const refreshes = { n: 0 };
      server.use(
        protectedMe("fresh", seen),
        mswHttp.post(`${BASE}/auth/refresh`, async () => {
          refreshes.n += 1;
          await new Promise((resolve) => setTimeout(resolve, 30));
          return tokens("fresh");
        }),
      );

      const results = await Promise.all(
        Array.from({ length: 5 }, () => apiClient.GET("/api/v1/manager/me")),
      );

      expect(refreshes.n).toBe(1);
      expect(results.map((r) => r.response.status)).toEqual([
        200, 200, 200, 200, 200,
      ]);
      expect(seen.filter((auth) => auth === "Bearer fresh")).toHaveLength(5);
      expect(seen.filter((auth) => auth === "Bearer stale")).toHaveLength(5);
    });

    it.each([
      ["TOKEN_EXPIRED", "expired"],
      ["TOKEN_REUSED", "reused"],
      ["UNAUTHORIZED", "expired"],
    ] as const)(
      "refresh 401 %s clears the store with reason %s; the original 401 is returned, no loop",
      async (code, reason) => {
        tokenStore.set("stale", 900);
        events.length = 0;
        const meCalls = { n: 0 };
        const refreshes = { n: 0 };
        server.use(
          mswHttp.get(
            `${BASE}/me`,
            counted(() => problem(401, "UNAUTHORIZED"), meCalls),
          ),
          mswHttp.post(
            `${BASE}/auth/refresh`,
            counted(() => problem(401, code), refreshes),
          ),
        );

        const { response, error } = await apiClient.GET("/api/v1/manager/me");

        expect(response.status).toBe(401);
        expect((error as { code?: string } | undefined)?.code).toBe(
          "UNAUTHORIZED",
        );
        expect(meCalls.n).toBe(1);
        expect(refreshes.n).toBe(1);
        expect(tokenStore.get()).toBeNull();
        expect(events).toEqual([{ token: null, reason }]);
      },
    );

    it("five concurrent 401s with a failing refresh: one refresh, one clear, five 401s", async () => {
      tokenStore.set("stale", 900);
      events.length = 0;
      const refreshes = { n: 0 };
      server.use(
        mswHttp.get(`${BASE}/me`, () => problem(401, "UNAUTHORIZED")),
        mswHttp.post(`${BASE}/auth/refresh`, async () => {
          refreshes.n += 1;
          await new Promise((resolve) => setTimeout(resolve, 20));
          return problem(401, "TOKEN_REUSED");
        }),
      );

      const results = await Promise.all(
        Array.from({ length: 5 }, () => apiClient.GET("/api/v1/manager/me")),
      );

      expect(results.map((r) => r.response.status)).toEqual([
        401, 401, 401, 401, 401,
      ]);
      expect(refreshes.n).toBe(1);
      expect(events).toEqual([{ token: null, reason: "reused" }]);
    });

    it("a second 401 after a successful refresh clears the store and does not loop", async () => {
      tokenStore.set("stale", 900);
      events.length = 0;
      const meCalls = { n: 0 };
      const refreshes = { n: 0 };
      server.use(
        mswHttp.get(
          `${BASE}/me`,
          counted(() => problem(401, "UNAUTHORIZED"), meCalls),
        ),
        mswHttp.post(
          `${BASE}/auth/refresh`,
          counted(() => tokens("fresh"), refreshes),
        ),
      );

      const { response } = await apiClient.GET("/api/v1/manager/me");

      expect(response.status).toBe(401);
      expect(meCalls.n).toBe(2);
      expect(refreshes.n).toBe(1);
      expect(tokenStore.get()).toBeNull();
      expect(events.at(-1)).toEqual({ token: null, reason: "expired" });
    });

    it("a network error on refresh keeps the token, returns the original 401 and does not retry", async () => {
      tokenStore.set("stale", 900);
      events.length = 0;
      const meCalls = { n: 0 };
      server.use(
        mswHttp.get(
          `${BASE}/me`,
          counted(() => problem(401, "UNAUTHORIZED"), meCalls),
        ),
        mswHttp.post(`${BASE}/auth/refresh`, () => HttpResponse.error()),
      );

      const { response } = await apiClient.GET("/api/v1/manager/me");

      expect(response.status).toBe(401);
      expect(meCalls.n).toBe(1);
      expect(tokenStore.get()).toBe("stale");
      expect(events).toEqual([]);
    });

    it.each([429, 500])(
      "a %i on refresh keeps the token, does not retry and returns the original 401",
      async (status) => {
        tokenStore.set("stale", 900);
        events.length = 0;
        const meCalls = { n: 0 };
        server.use(
          mswHttp.get(
            `${BASE}/me`,
            counted(() => problem(401, "UNAUTHORIZED"), meCalls),
          ),
          mswHttp.post(`${BASE}/auth/refresh`, () =>
            problem(status, status === 429 ? "RATE_LIMITED" : "INTERNAL_ERROR"),
          ),
        );

        const { response } = await apiClient.GET("/api/v1/manager/me");

        expect(response.status).toBe(401);
        expect(meCalls.n).toBe(1);
        expect(tokenStore.get()).toBe("stale");
        expect(events).toEqual([]);
      },
    );

    it("does not refresh on a 401 when the store had no token at request time", async () => {
      const meCalls = { n: 0 };
      const refreshes = { n: 0 };
      server.use(
        mswHttp.get(
          `${BASE}/me`,
          counted(() => problem(401, "UNAUTHORIZED"), meCalls),
        ),
        mswHttp.post(
          `${BASE}/auth/refresh`,
          counted(() => tokens("x"), refreshes),
        ),
      );

      const { response } = await apiClient.GET("/api/v1/manager/me");

      expect(response.status).toBe(401);
      expect(meCalls.n).toBe(1);
      expect(refreshes.n).toBe(0);
      expect(tokenStore.get()).toBeNull();
      expect(events).toEqual([]);
    });

    // 02-01 review (done in 02-02): the token that was sent is compared with the store on 401.
    it("retries once with a newer token already in the store, without calling refresh", async () => {
      tokenStore.set("old", 900);
      const seen: (string | null)[] = [];
      const refreshes = { n: 0 };
      server.use(
        mswHttp.get(`${BASE}/me`, ({ request }) => {
          const auth = request.headers.get("authorization");
          seen.push(auth);
          if (auth === "Bearer old") {
            // Another request or tab refreshed while this one was in flight.
            tokenStore.set("newer", 900);
            return problem(401, "UNAUTHORIZED");
          }
          return auth === "Bearer newer"
            ? HttpResponse.json(me)
            : problem(401, "UNAUTHORIZED");
        }),
        mswHttp.post(
          `${BASE}/auth/refresh`,
          counted(() => tokens("must-not-be-used"), refreshes),
        ),
      );

      const { response, data } = await apiClient.GET("/api/v1/manager/me");

      expect(response.status).toBe(200);
      expect(data?.email).toBe("owner@example.com");
      expect(refreshes.n).toBe(0);
      expect(seen).toEqual(["Bearer old", "Bearer newer"]);
      expect(tokenStore.get()).toBe("newer");
    });

    it("clears with reason expired and does not loop when the newer token is refused too", async () => {
      tokenStore.set("old", 900);
      events.length = 0;
      const seen: (string | null)[] = [];
      const refreshes = { n: 0 };
      server.use(
        mswHttp.get(`${BASE}/me`, ({ request }) => {
          const auth = request.headers.get("authorization");
          seen.push(auth);
          if (auth === "Bearer old") tokenStore.set("newer", 900);
          return problem(401, "UNAUTHORIZED");
        }),
        mswHttp.post(
          `${BASE}/auth/refresh`,
          counted(() => tokens("x"), refreshes),
        ),
      );

      const { response } = await apiClient.GET("/api/v1/manager/me");

      expect(response.status).toBe(401);
      expect(seen).toEqual(["Bearer old", "Bearer newer"]);
      expect(refreshes.n).toBe(0);
      expect(tokenStore.get()).toBeNull();
      expect(events.at(-1)).toEqual({ token: null, reason: "expired" });
    });

    it("uses the registered refresh lock when it refreshes", async () => {
      tokenStore.set("stale", 900);
      const seen: (string | null)[] = [];
      const lock = jest.fn<ReturnType<RefreshLock>, Parameters<RefreshLock>>(
        (run) => run(),
      );
      setRefreshLock(lock);
      server.use(
        protectedMe("fresh", seen),
        mswHttp.post(`${BASE}/auth/refresh`, () => tokens("fresh")),
      );

      const { response } = await apiClient.GET("/api/v1/manager/me");

      expect(response.status).toBe(200);
      expect(lock).toHaveBeenCalledTimes(1);
    });
  });

  describe("no browser storage and no logging of tokens", () => {
    type Mutable = Record<string, unknown>;
    const g = globalThis as unknown as Mutable;
    const saved: Record<string, PropertyDescriptor | undefined> = {};
    let storageWrites: string[];

    function fakeStorage(name: string) {
      const write = (op: string) => () => {
        storageWrites.push(`${name}.${op}`);
      };
      return {
        getItem: () => null,
        key: () => null,
        length: 0,
        setItem: write("setItem"),
        removeItem: write("removeItem"),
        clear: write("clear"),
      };
    }

    beforeEach(() => {
      storageWrites = [];
      for (const name of ["localStorage", "sessionStorage", "document"]) {
        saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
      }
      Object.defineProperty(globalThis, "localStorage", {
        value: fakeStorage("localStorage"),
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, "sessionStorage", {
        value: fakeStorage("sessionStorage"),
        configurable: true,
        writable: true,
      });
      const doc: Mutable = (g.document as Mutable | undefined) ?? {};
      Object.defineProperty(doc, "cookie", {
        configurable: true,
        get: () => "",
        set: (value: string) => {
          storageWrites.push(`document.cookie=${value}`);
        },
      });
      Object.defineProperty(globalThis, "document", {
        value: doc,
        configurable: true,
        writable: true,
      });
    });

    afterEach(() => {
      for (const name of ["localStorage", "sessionStorage", "document"]) {
        const original = saved[name];
        if (original) Object.defineProperty(globalThis, name, original);
        else delete g[name];
      }
    });

    it("writes nothing to localStorage, sessionStorage or document.cookie across set, refresh, retry and clear", async () => {
      tokenStore.set("stale", 900);
      server.use(
        protectedMe("fresh", []),
        mswHttp.post(`${BASE}/auth/refresh`, () => tokens("fresh")),
      );
      await apiClient.GET("/api/v1/manager/me");
      tokenStore.clear("logout");

      tokenStore.set("stale-2", 900);
      server.use(
        mswHttp.get(`${BASE}/me`, () => problem(401, "UNAUTHORIZED")),
        mswHttp.post(`${BASE}/auth/refresh`, () =>
          problem(401, "TOKEN_EXPIRED"),
        ),
      );
      await apiClient.GET("/api/v1/manager/me");

      expect(storageWrites).toEqual([]);
    });

    it("never passes a token or Authorization value to console.*", async () => {
      const spies = (["log", "info", "warn", "error", "debug"] as const).map(
        (method) =>
          jest.spyOn(console, method).mockImplementation(() => undefined),
      );
      tokenStore.set("secret-stale-token", 900);
      server.use(
        protectedMe("secret-fresh-token", []),
        mswHttp.post(`${BASE}/auth/refresh`, () =>
          tokens("secret-fresh-token"),
        ),
      );
      await apiClient.GET("/api/v1/manager/me");
      server.use(
        mswHttp.get(`${BASE}/me`, () => problem(401, "UNAUTHORIZED")),
        mswHttp.post(`${BASE}/auth/refresh`, () =>
          problem(401, "TOKEN_REUSED"),
        ),
      );
      await apiClient.GET("/api/v1/manager/me");
      tokenStore.clear("logout");

      const logged = spies
        .flatMap((spy) => spy.mock.calls)
        .map((args) => {
          try {
            return JSON.stringify(args);
          } catch {
            return String(args);
          }
        });
      for (const line of logged) {
        expect(line).not.toContain("secret-stale-token");
        expect(line).not.toContain("secret-fresh-token");
        expect(line.toLowerCase()).not.toContain("bearer ");
      }
    });
  });
});
