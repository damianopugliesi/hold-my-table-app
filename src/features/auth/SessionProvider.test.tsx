/**
 * Task 02-03: SessionProvider (session state, bootstrap, refresh scheduling, sign-out).
 *
 * Contract expected from `src/features/auth/SessionProvider.tsx` and `useSession.ts`:
 *  - `SessionProvider({ children })` named export. It needs a TanStack `QueryClientProvider`
 *    above it (it calls `useQueryClient()` to clear the cache). It renders only `children`.
 *  - `useSession()` (named export of `./useSession`) returns
 *      { status: 'checking' | 'signedIn' | 'signedOut' | 'offline',
 *        signOutReason: ClearReason | null,          // from tokenStore: logout|expired|reused|remote
 *        signIn(tokenResponse: { accessToken: string; tokenType?: string; expiresIn: number }): void,
 *        retry(): void }                             // repeats the refresh, status -> checking
 *  - On mount: status `checking` and one `refreshSession()` call. `ok` -> `signedIn`,
 *    `unauthorized` -> `signedOut`, `network` -> `offline`.
 *  - `signIn` stores the token in `tokenStore` (with `expiresIn`) and sets `signedIn`.
 *  - It subscribes to `tokenStore`: any `clear(reason)` while signed in -> `signedOut`,
 *    `signOutReason = reason`, and `queryClient.clear()` (cache empty).
 *  - Scheduling: after a token is stored it refreshes before expiry (a timer, ~60 s ahead,
 *    never below 0). On web, `visibilitychange` to visible (and `focus`) refreshes when the token
 *    is expired or about to expire; nothing happens when it is still fresh or the tab is hidden.
 *    The web guard may be `Platform.OS === 'web'` and/or `typeof document !== 'undefined'`:
 *    the tests satisfy both (Platform.OS 'web' and a global `document`/`window` EventTarget).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse, http as mswHttp } from "msw";
import type { ReactNode } from "react";
import { Platform } from "react-native";

import { server } from "@/test/server";

import { SessionProvider } from "./SessionProvider";
import { tokenStore, type ClearReason } from "./tokenStore";
import { useSession } from "./useSession";

const REFRESH_URL = "http://localhost:8080/api/v1/manager/auth/refresh";

let refreshCalls = 0;
let queryClient: QueryClient;

function tokens(accessToken = "access-1", expiresIn = 900) {
  return HttpResponse.json({ accessToken, tokenType: "Bearer", expiresIn });
}

function unauthorized() {
  return HttpResponse.json(
    {
      type: "about:blank",
      title: "x",
      status: 401,
      code: "TOKEN_EXPIRED",
      traceId: "t-1",
    },
    { status: 401, headers: { "Content-Type": "application/problem+json" } },
  );
}

function mockRefresh(resolver: () => Response | Promise<Response>) {
  server.use(
    mswHttp.post(REFRESH_URL, () => {
      refreshCalls += 1;
      return resolver();
    }),
  );
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
}

async function renderSession() {
  return renderHook(() => useSession(), { wrapper });
}

beforeEach(() => {
  refreshCalls = 0;
  queryClient = new QueryClient();
  tokenStore.clear("logout");
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  tokenStore.clear("logout");
});

describe("SessionProvider bootstrap", () => {
  it("starts in checking and keeps it until the refresh answers", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockRefresh(async () => {
      await gate;
      return tokens();
    });

    const { result } = await renderSession();

    expect(result.current.status).toBe("checking");
    await waitFor(() => expect(refreshCalls).toBe(1));
    expect(result.current.status).toBe("checking");

    release();
    await waitFor(() => expect(result.current.status).toBe("signedIn"));
  });

  it("refresh 200 -> signedIn with the token stored", async () => {
    mockRefresh(() => tokens("access-ok"));

    const { result } = await renderSession();

    await waitFor(() => expect(result.current.status).toBe("signedIn"));
    expect(tokenStore.get()).toBe("access-ok");
    expect(refreshCalls).toBe(1);
  });

  it("refresh 401 -> signedOut", async () => {
    mockRefresh(() => unauthorized());

    const { result } = await renderSession();

    await waitFor(() => expect(result.current.status).toBe("signedOut"));
    expect(tokenStore.get()).toBeNull();
  });

  it("network error -> offline, and retry repeats the refresh", async () => {
    mockRefresh(() => HttpResponse.error());

    const { result } = await renderSession();

    await waitFor(() => expect(result.current.status).toBe("offline"));
    expect(refreshCalls).toBe(1);

    mockRefresh(() => tokens("access-after-retry"));
    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.status).toBe("signedIn"));
    expect(refreshCalls).toBe(2);
    expect(tokenStore.get()).toBe("access-after-retry");
  });

  it("a 5xx on refresh is treated as offline (transient), not as signed out", async () => {
    mockRefresh(() => new HttpResponse(null, { status: 503 }));

    const { result } = await renderSession();

    await waitFor(() => expect(result.current.status).toBe("offline"));
  });

  it("retry on a 401 answer ends in signedOut", async () => {
    mockRefresh(() => HttpResponse.error());
    const { result } = await renderSession();
    await waitFor(() => expect(result.current.status).toBe("offline"));

    mockRefresh(() => unauthorized());
    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.status).toBe("signedOut"));
  });
});

describe("SessionProvider signIn", () => {
  it("signIn stores the token and moves to signedIn", async () => {
    mockRefresh(() => unauthorized());
    const { result } = await renderSession();
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      result.current.signIn({
        accessToken: "fresh-login",
        tokenType: "Bearer",
        expiresIn: 900,
      });
    });

    await waitFor(() => expect(result.current.status).toBe("signedIn"));
    expect(tokenStore.get()).toBe("fresh-login");
    expect(result.current.signOutReason).toBeNull();
  });
});

describe("SessionProvider sign-out", () => {
  const reasons: ClearReason[] = ["logout", "expired", "reused", "remote"];

  it.each(reasons)(
    "tokenStore.clear(%s) -> signedOut with that reason and an empty query cache",
    async (reason) => {
      mockRefresh(() => tokens());
      const { result } = await renderSession();
      await waitFor(() => expect(result.current.status).toBe("signedIn"));
      queryClient.setQueryData(["restaurant"], { name: "Trattoria" });
      queryClient.setQueryData(["reservations", 1], [{ code: "K7M2QX" }]);
      expect(queryClient.getQueryCache().getAll()).toHaveLength(2);

      await act(async () => {
        tokenStore.clear(reason);
      });

      await waitFor(() => expect(result.current.status).toBe("signedOut"));
      expect(result.current.signOutReason).toBe(reason);
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
      expect(queryClient.getQueryData(["restaurant"])).toBeUndefined();
    },
  );

  it("a sign-out does not trigger another refresh request", async () => {
    mockRefresh(() => tokens());
    const { result } = await renderSession();
    await waitFor(() => expect(result.current.status).toBe("signedIn"));

    await act(async () => {
      tokenStore.clear("logout");
    });

    await waitFor(() => expect(result.current.status).toBe("signedOut"));
    expect(refreshCalls).toBe(1);
  });
});

describe("SessionProvider scheduled refresh", () => {
  // Fake only the clock APIs; promises and MSW's I/O keep running.
  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
    });
  });

  it("refreshes before the 900 s token expires, and not immediately", async () => {
    mockRefresh(() => tokens("access-1", 900));
    const { result } = await renderSession();
    await waitFor(() => expect(result.current.status).toBe("signedIn"));
    expect(refreshCalls).toBe(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(600_000);
    });
    expect(refreshCalls).toBe(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(299_000); // 899 s in total, still before expiry
    });
    await waitFor(() => expect(refreshCalls).toBeGreaterThanOrEqual(2));
    expect(result.current.status).toBe("signedIn");
  });

  it("reschedules after each refresh (a second one happens before the next expiry)", async () => {
    mockRefresh(() => tokens("access-1", 900));
    const { result } = await renderSession();
    await waitFor(() => expect(result.current.status).toBe("signedIn"));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(899_000);
    });
    await waitFor(() => expect(refreshCalls).toBeGreaterThanOrEqual(2));
    const afterFirst = refreshCalls;

    await act(async () => {
      await jest.advanceTimersByTimeAsync(899_000);
    });
    await waitFor(() => expect(refreshCalls).toBeGreaterThan(afterFirst));
  });

  it("does not refresh by timer after a sign-out", async () => {
    mockRefresh(() => tokens("access-1", 900));
    const { result } = await renderSession();
    await waitFor(() => expect(result.current.status).toBe("signedIn"));

    await act(async () => {
      tokenStore.clear("logout");
    });
    await waitFor(() => expect(result.current.status).toBe("signedOut"));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_800_000);
    });

    expect(refreshCalls).toBe(1);
  });
});

describe("SessionProvider tab visibility (web)", () => {
  let mounted: { unmount: () => Promise<void> | void } | null = null;
  let doc: EventTarget & { visibilityState: string };
  const globals = globalThis as unknown as Record<string, unknown>;

  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
    });
    jest.replaceProperty(Platform, "OS", "web");
    doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
    globals.document = doc;
    globals.window = doc;
  });

  afterEach(async () => {
    // Unmount while document/window still exist: TanStack's focusManager needs them on cleanup.
    await mounted?.unmount();
    mounted = null;
    delete globals.document;
    delete globals.window;
  });

  async function signedInSession() {
    mockRefresh(() => tokens("access-1", 900));
    const hook = await renderSession();
    mounted = hook;
    await waitFor(() => expect(hook.result.current.status).toBe("signedIn"));
    expect(refreshCalls).toBe(1);
    return hook;
  }

  it("refreshes on visibilitychange to visible when the token has expired", async () => {
    await signedInSession();
    // Move the clock past the expiry without firing the scheduled timer (a sleeping tab).
    jest.setSystemTime(Date.now() + 901_000);

    await act(async () => {
      doc.dispatchEvent(new Event("visibilitychange"));
    });

    await waitFor(() => expect(refreshCalls).toBe(2));
  });

  it("does not refresh on visibilitychange while the token is still fresh", async () => {
    await signedInSession();

    await act(async () => {
      doc.dispatchEvent(new Event("visibilitychange"));
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_000);
    });

    expect(refreshCalls).toBe(1);
  });

  it("does not refresh when the tab becomes hidden", async () => {
    await signedInSession();
    jest.setSystemTime(Date.now() + 901_000);
    doc.visibilityState = "hidden";

    await act(async () => {
      doc.dispatchEvent(new Event("visibilitychange"));
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });

    expect(refreshCalls).toBe(1);
  });

  it("stops listening after unmount", async () => {
    const { unmount } = await signedInSession();
    await unmount();
    mounted = null;
    jest.setSystemTime(Date.now() + 901_000);

    await act(async () => {
      doc.dispatchEvent(new Event("visibilitychange"));
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });

    expect(refreshCalls).toBe(1);
  });
});

describe("SessionProvider refresh of a live session", () => {
  const globals = globalThis as unknown as Record<string, unknown>;

  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
    });
  });

  it("a scheduled refresh answered 401 clears the token with reason expired", async () => {
    mockRefresh(() => tokens("access-1", 900));
    const { result } = await renderSession();
    await waitFor(() => expect(result.current.status).toBe("signedIn"));

    mockRefresh(() => unauthorized());
    await act(async () => {
      await jest.advanceTimersByTimeAsync(899_000);
    });

    await waitFor(() => expect(result.current.status).toBe("signedOut"));
    expect(result.current.signOutReason).toBe("expired");
    expect(tokenStore.get()).toBeNull();
  });

  it("a visibility refresh answered 401 clears the token with reason expired", async () => {
    const doc = Object.assign(new EventTarget(), {
      visibilityState: "visible",
    });
    jest.replaceProperty(Platform, "OS", "web");
    globals.document = doc;
    globals.window = doc;
    mockRefresh(() => tokens("access-1", 900));
    const hook = await renderSession();
    try {
      await waitFor(() => expect(hook.result.current.status).toBe("signedIn"));
      jest.setSystemTime(Date.now() + 901_000);
      mockRefresh(() => unauthorized());

      await act(async () => {
        doc.dispatchEvent(new Event("visibilitychange"));
      });

      await waitFor(() => expect(hook.result.current.status).toBe("signedOut"));
      expect(hook.result.current.signOutReason).toBe("expired");
    } finally {
      await hook.unmount();
      delete globals.document;
      delete globals.window;
    }
  });

  it("a scheduled refresh failing on the network retries after 30 s and the session stays signedIn", async () => {
    mockRefresh(() => tokens("access-1", 900));
    const { result } = await renderSession();
    await waitFor(() => expect(result.current.status).toBe("signedIn"));
    expect(refreshCalls).toBe(1);

    mockRefresh(() => HttpResponse.error());
    await act(async () => {
      await jest.advanceTimersByTimeAsync(840_000); // 60 s before expiry
    });
    await waitFor(() => expect(refreshCalls).toBe(2));
    expect(result.current.status).toBe("signedIn");

    await act(async () => {
      await jest.advanceTimersByTimeAsync(29_000);
    });
    expect(refreshCalls).toBe(2);

    mockRefresh(() => tokens("access-2", 900));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_500);
    });
    await waitFor(() => expect(refreshCalls).toBe(3));
    expect(result.current.status).toBe("signedIn");
    expect(tokenStore.get()).toBe("access-2");
  });
});
