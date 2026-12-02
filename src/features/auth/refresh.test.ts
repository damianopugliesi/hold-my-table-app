/**
 * Task 02-01: single-flight session refresh.
 *
 * Public API expected from `src/features/auth/refresh.ts`:
 *  - `type RefreshResult =
 *       | { kind: 'ok' }                                  // token stored in tokenStore
 *       | { kind: 'unauthorized'; code: string | undefined }  // 401, code = Problem.code
 *       | { kind: 'network' }`   // fetch rejected, or any non-401 failure (429, 5xx): transient
 *  - `refreshSession(): Promise<RefreshResult>`  POST /api/v1/manager/auth/refresh with an empty
 *    body, `X-Client: web` and credentials include (the cookie is the refresh token). On 200 it
 *    stores `accessToken` with `expiresIn` in `tokenStore`. It never clears the store itself:
 *    the middleware does, with the matching reason. Concurrent callers share one in-flight
 *    promise; once it settles, the next call starts a new request.
 *  - `refreshClient`  the openapi-fetch client refresh.ts uses. It is NOT `apiClient` (that would
 *    create the cycle apiClient -> authMiddleware -> refresh -> apiClient): its own
 *    `createClient<paths>` without the auth middleware, same config (base URL from
 *    `getApiBaseUrl()`, `X-Client: web`, `credentials: 'include'`, lazy fetch wrapper).
 *    Tests attach a spy middleware to it to observe the request credentials.
 *  - `setRefreshLock(lock: ((run: () => Promise<RefreshResult>) => Promise<RefreshResult>) | null): void`
 *    hook point for task 02-02 (cross-tab lock). When set, `refreshSession` calls
 *    `lock(run)` once per in-flight refresh and returns whatever it resolves to; `null`
 *    restores the default (run in-tab, no Web API such as navigator.locks).
 */
import { HttpResponse, http as mswHttp } from "msw";

import { server } from "@/test/server";

import {
  refreshClient,
  setRefreshLock,
  refreshSession,
  type RefreshLock,
  type RefreshResult,
} from "./refresh";
import { tokenStore } from "./tokenStore";

const REFRESH_URL = "http://localhost:8080/api/v1/manager/auth/refresh";

function tokens(accessToken: string, expiresIn = 900) {
  return HttpResponse.json({ accessToken, tokenType: "Bearer", expiresIn });
}

function problem(status: number, code: string) {
  return HttpResponse.json(
    { type: "about:blank", title: code, status, code, traceId: "trace-1" },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

describe("refreshSession", () => {
  beforeEach(() => {
    setRefreshLock(null);
    tokenStore.clear("logout");
  });

  afterEach(() => {
    setRefreshLock(null);
    jest.restoreAllMocks();
  });

  it("stores the new token with its expiry and returns ok", async () => {
    jest.spyOn(Date, "now").mockReturnValue(2_000_000);
    server.use(mswHttp.post(REFRESH_URL, () => tokens("fresh-token", 600)));

    const result = await refreshSession();

    expect(result).toEqual({ kind: "ok" });
    expect(tokenStore.get()).toBe("fresh-token");
    expect(tokenStore.getExpiresAt()).toBe(2_000_000 + 600_000);
  });

  it("posts with an empty body, X-Client: web and credentials include, without Authorization", async () => {
    tokenStore.set("old-token", 900);
    let seen: Request | undefined;
    let body = "unset";
    server.use(
      mswHttp.post(REFRESH_URL, async ({ request }) => {
        seen = request.clone();
        body = await request.text();
        return tokens("fresh-token");
      }),
    );
    // MSW cannot see the credentials mode: observe it on the client request instead.
    let credentials: RequestCredentials | undefined;
    const spy = {
      onRequest({ request }: { request: Request }) {
        if (request.url.endsWith("/auth/refresh"))
          credentials = request.credentials;
      },
    };
    refreshClient.use(spy);

    try {
      await refreshSession();
    } finally {
      refreshClient.eject(spy);
    }

    expect(seen?.method).toBe("POST");
    expect(seen?.headers.get("x-client")).toBe("web");
    expect(seen?.headers.get("authorization")).toBeNull();
    expect(body).toBe("");
    expect(credentials).toBe("include");
  });

  it.each(["TOKEN_EXPIRED", "TOKEN_REUSED", "UNAUTHORIZED"])(
    "returns unauthorized with code %s on a 401",
    async (code) => {
      server.use(mswHttp.post(REFRESH_URL, () => problem(401, code)));

      const result = await refreshSession();

      expect(result).toEqual({ kind: "unauthorized", code });
    },
  );

  it("keeps the stored token on a 401 (clearing is the middleware job)", async () => {
    tokenStore.set("old-token", 900);
    server.use(mswHttp.post(REFRESH_URL, () => problem(401, "TOKEN_EXPIRED")));

    await refreshSession();

    expect(tokenStore.get()).toBe("old-token");
  });

  it("returns unauthorized with an undefined code when the 401 body is not a Problem", async () => {
    server.use(
      mswHttp.post(
        REFRESH_URL,
        () => new HttpResponse("nope", { status: 401 }),
      ),
    );

    const result = await refreshSession();

    expect(result).toEqual({ kind: "unauthorized", code: undefined });
  });

  it("returns network and keeps the token when the request fails", async () => {
    tokenStore.set("old-token", 900);
    server.use(mswHttp.post(REFRESH_URL, () => HttpResponse.error()));

    const result = await refreshSession();

    expect(result).toEqual({ kind: "network" });
    expect(tokenStore.get()).toBe("old-token");
  });

  it.each([429, 500, 503])(
    "returns network and keeps the token on a %i",
    async (status) => {
      tokenStore.set("old-token", 900);
      server.use(
        mswHttp.post(REFRESH_URL, () =>
          problem(status, status === 429 ? "RATE_LIMITED" : "INTERNAL_ERROR"),
        ),
      );

      const result = await refreshSession();

      expect(result).toEqual({ kind: "network" });
      expect(tokenStore.get()).toBe("old-token");
    },
  );

  it("shares one request between concurrent callers", async () => {
    let calls = 0;
    server.use(
      mswHttp.post(REFRESH_URL, async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return tokens("shared-token");
      }),
    );

    const results = await Promise.all([
      refreshSession(),
      refreshSession(),
      refreshSession(),
      refreshSession(),
      refreshSession(),
    ]);

    expect(calls).toBe(1);
    expect(results).toEqual(Array(5).fill({ kind: "ok" }));
    expect(tokenStore.get()).toBe("shared-token");
  });

  it("starts a new request once the previous one has settled", async () => {
    let calls = 0;
    server.use(
      mswHttp.post(REFRESH_URL, () => {
        calls += 1;
        return tokens(`token-${calls}`);
      }),
    );

    await refreshSession();
    await refreshSession();

    expect(calls).toBe(2);
    expect(tokenStore.get()).toBe("token-2");
  });

  it("allows a new refresh after a failed one", async () => {
    let calls = 0;
    server.use(
      mswHttp.post(REFRESH_URL, () => {
        calls += 1;
        return calls === 1 ? HttpResponse.error() : tokens("recovered");
      }),
    );

    await expect(refreshSession()).resolves.toEqual({ kind: "network" });
    await expect(refreshSession()).resolves.toEqual({ kind: "ok" });
    expect(tokenStore.get()).toBe("recovered");
  });

  describe("refresh lock hook (task 02-02)", () => {
    it("runs in the tab by default, never calling navigator.locks.request", async () => {
      // Node exposes a real navigator.locks: stub it with a spy and restore it afterwards.
      const request = jest.fn();
      const nav = globalThis.navigator as unknown as { locks?: unknown };
      const had = Object.prototype.hasOwnProperty.call(nav, "locks");
      const original = Object.getOwnPropertyDescriptor(nav, "locks");
      Object.defineProperty(nav, "locks", {
        value: { request },
        configurable: true,
      });
      server.use(mswHttp.post(REFRESH_URL, () => tokens("in-tab")));

      try {
        await expect(refreshSession()).resolves.toEqual({ kind: "ok" });
      } finally {
        if (had && original) Object.defineProperty(nav, "locks", original);
        else delete nav.locks;
      }

      expect(request).not.toHaveBeenCalled();
      expect(tokenStore.get()).toBe("in-tab");
    });

    it("wraps the refresh in the registered lock and returns its result", async () => {
      let refreshCalls = 0;
      server.use(
        mswHttp.post(REFRESH_URL, () => {
          refreshCalls += 1;
          return tokens("locked-token");
        }),
      );
      const order: string[] = [];
      const lock = jest.fn(async (run: () => Promise<RefreshResult>) => {
        order.push("lock-acquired");
        const result = await run();
        order.push("lock-released");
        return result;
      });
      setRefreshLock(lock);

      const result = await refreshSession();

      expect(result).toEqual({ kind: "ok" });
      expect(lock).toHaveBeenCalledTimes(1);
      expect(refreshCalls).toBe(1);
      expect(order).toEqual(["lock-acquired", "lock-released"]);
    });

    it("lets the lock skip the request and supply its own result", async () => {
      // 02-02: another tab already refreshed, the lock resolves without a POST.
      const lock = jest.fn(async () => {
        tokenStore.set("from-other-tab", 900);
        return { kind: "ok" } as RefreshResult;
      });
      setRefreshLock(lock);

      const result = await refreshSession();

      expect(result).toEqual({ kind: "ok" });
      expect(tokenStore.get()).toBe("from-other-tab");
    });

    it("calls the lock once for concurrent callers (single-flight stays in front of the lock)", async () => {
      server.use(mswHttp.post(REFRESH_URL, () => tokens("t")));
      const lock = jest.fn((run: () => Promise<RefreshResult>) => run());
      setRefreshLock(lock);

      await Promise.all([refreshSession(), refreshSession(), refreshSession()]);

      expect(lock).toHaveBeenCalledTimes(1);
    });

    it("restores the default when the lock is set to null", async () => {
      const lock = jest.fn((run: () => Promise<RefreshResult>) => run());
      setRefreshLock(lock);
      setRefreshLock(null);
      server.use(mswHttp.post(REFRESH_URL, () => tokens("t")));

      await refreshSession();

      expect(lock).not.toHaveBeenCalled();
    });

    // 02-01 review: RefreshLock is exported and a synchronous throw never escapes.
    it("maps a lock that throws synchronously to network, without a request", async () => {
      let refreshCalls = 0;
      server.use(
        mswHttp.post(REFRESH_URL, () => {
          refreshCalls += 1;
          return tokens("t");
        }),
      );
      const throwing: RefreshLock = () => {
        throw new Error("locks unavailable");
      };
      setRefreshLock(throwing);
      tokenStore.set("kept", 900);

      await expect(refreshSession()).resolves.toEqual({ kind: "network" });

      expect(refreshCalls).toBe(0);
      expect(tokenStore.get()).toBe("kept");
    });

    it("allows a new refresh after the lock threw synchronously", async () => {
      setRefreshLock(() => {
        throw new Error("locks unavailable");
      });
      await refreshSession();
      setRefreshLock(null);
      server.use(mswHttp.post(REFRESH_URL, () => tokens("after")));

      await expect(refreshSession()).resolves.toEqual({ kind: "ok" });
      expect(tokenStore.get()).toBe("after");
    });
  });
});
