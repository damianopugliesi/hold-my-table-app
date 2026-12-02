/**
 * Task 02-04 (carried from the 02-03 review): extra SessionProvider tests, in their own file so
 * SessionProvider.test.tsx stays untouched.
 *
 * Contract added to `SessionProvider`:
 *  - Minimum delay for the scheduled refresh: the timer is `max(MIN_DELAY, expiresAt - now - 60 s)`
 *    with MIN_DELAY of about 5 s (anything between 3 s and 30 s passes these tests). A token with
 *    a short `expiresIn` (<= 60 s) therefore cannot make the provider refresh in a tight loop.
 *  - Under `<StrictMode>` (effects mounted, unmounted and mounted again) the bootstrap sends
 *    exactly one `POST /auth/refresh`.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse, http as mswHttp } from "msw";
import { StrictMode, type ReactNode } from "react";
import { setTimeout as realSleep } from "node:timers/promises";

import { server } from "@/test/server";

import { SessionProvider } from "./SessionProvider";
import { tokenStore } from "./tokenStore";
import { useSession } from "./useSession";

const REFRESH_URL = "http://localhost:8080/api/v1/manager/auth/refresh";

let refreshCalls = 0;
let queryClient: QueryClient;

function mockRefresh(expiresIn: number) {
  server.use(
    mswHttp.post(REFRESH_URL, () => {
      refreshCalls += 1;
      return HttpResponse.json({
        accessToken: `access-${refreshCalls}`,
        tokenType: "Bearer",
        expiresIn,
      });
    }),
  );
}

function plainWrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
}

function strictWrapper({ children }: { children: ReactNode }) {
  return <StrictMode>{plainWrapper({ children })}</StrictMode>;
}

beforeEach(() => {
  refreshCalls = 0;
  queryClient = new QueryClient();
  tokenStore.clear("logout");
});

afterEach(() => {
  jest.useRealTimers();
  tokenStore.clear("logout");
});

describe("SessionProvider minimum refresh delay", () => {
  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
    });
  });

  it("does not refresh again right away when expiresIn is 30 s (shorter than the 60 s lead)", async () => {
    mockRefresh(30);
    const { result } = await renderHook(() => useSession(), {
      wrapper: plainWrapper,
    });
    await waitFor(() => expect(result.current.status).toBe("signedIn"));
    expect(refreshCalls).toBe(1);

    // Fake clock +1 s, then give the (real) network round trip time to finish.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_000);
      await realSleep(50);
    });
    expect(refreshCalls).toBe(1);
  });

  it("keeps refreshing at a bounded rate over a minute with expiresIn 30 s", async () => {
    mockRefresh(30);
    const { result } = await renderHook(() => useSession(), {
      wrapper: plainWrapper,
    });
    await waitFor(() => expect(result.current.status).toBe("signedIn"));

    for (let second = 0; second < 60; second += 1) {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
        await realSleep(20);
      });
    }

    // 1 bootstrap + at most one refresh per 3 s; without a minimum delay it is about one per step.
    expect(refreshCalls).toBeLessThanOrEqual(21);
    // The session is still being renewed (not stuck) and still signed in.
    expect(refreshCalls).toBeGreaterThanOrEqual(2);
    expect(result.current.status).toBe("signedIn");
  });
});

describe("SessionProvider under StrictMode", () => {
  it("the bootstrap sends exactly one POST /auth/refresh", async () => {
    mockRefresh(900);
    const { result } = await renderHook(() => useSession(), {
      wrapper: strictWrapper,
    });
    await waitFor(() => expect(result.current.status).toBe("signedIn"));
    await act(async () => {
      await realSleep(100);
    });

    expect(refreshCalls).toBe(1);
    expect(result.current.status).toBe("signedIn");
  });
});
