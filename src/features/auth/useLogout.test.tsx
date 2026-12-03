/**
 * Task 02-08: useLogout (ADR 001 point 8, docs/spec.md screen 13e).
 *
 * CONTRACT of `src/features/auth/useLogout.ts`
 *  - named export `useLogout()`, no arguments, returns `{ logout, isPending }`:
 *      `logout: () => Promise<void>`  never rejects, whatever the API answers;
 *      `isPending: boolean`           true from the call until it has finished.
 *    Must be used inside QueryClientProvider, SessionProvider and the router.
 *  - `logout()` posts `POST /api/v1/manager/auth/logout` EXACTLY ONCE. A second call while the
 *    first is in flight (even in the same tick) is ignored (synchronous guard, a ref: `isPending`
 *    only updates after a re-render).
 *  - Then ALWAYS, whatever the outcome (204, network error, 401, 429, 500):
 *      1. `tokenStore.clear('logout')` (the broadcast to other tabs is tabSync's job);
 *      2. the QueryClient is cleared (a cached `['me']` is gone, `getQueryCache()` is empty);
 *      3. `router.replace('/login')`: plain `/login`, no `next`, no `reason`.
 *    It does not wait for anything but the single request, and does not navigate before the
 *    request has settled.
 *  - Nothing is logged to the console.
 *
 * Harness: a root layout of this test with the same providers as app/_layout.tsx but a QueryClient
 * the test owns, so the cache can be observed. No (app) guard: the redirect asserted here is the
 * hook's own `router.replace`.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { Slot } from "expo-router";
import { HttpResponse } from "msw";
import { I18nextProvider } from "react-i18next";
import { Pressable, Text } from "react-native";

import { i18n } from "@/i18n";
import { mockRefreshSignedIn, sessionReady } from "@/test/sessionHandlers";
import { ThemeProvider } from "@/theme";
import { settle } from "@/test/act";
import { mockLogout } from "@/test/authHandlers";
import { problem } from "@/test/problem";
import { makeLoginFixture } from "@/test/routerFixtures";

import { createQueryClient } from "./queryClient";
import { SessionGate } from "./SessionGate";
import { SessionProvider } from "./SessionProvider";
import { tokenStore, type TokenStoreEvent } from "./tokenStore";
import { useLogout } from "./useLogout";

let client = createQueryClient();

function TestRoot() {
  return (
    <ThemeProvider>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <SessionProvider>
            <SessionGate>
              <Slot />
            </SessionGate>
          </SessionProvider>
        </QueryClientProvider>
      </I18nextProvider>
    </ThemeProvider>
  );
}

function Probe() {
  const { logout, isPending } = useLogout();
  return (
    <>
      <Text>{`pending:${String(isPending)}`}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="probe-logout"
        onPress={() => void logout()}
      >
        <Text>go</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="probe-logout-twice"
        onPress={() => {
          // Same tick, one handler: no overlapping act, unlike Promise.all of two presses.
          void logout();
          void logout();
        }}
      >
        <Text>go twice</Text>
      </Pressable>
    </>
  );
}

const routes = {
  _layout: TestRoot,
  index: Probe,
  login: makeLoginFixture(["next", "reason"]),
};

const button = () => screen.getByRole("button", { name: "probe-logout" });

let events: TokenStoreEvent[];
let unsubscribe: () => void;

async function openSignedIn() {
  mockRefreshSignedIn();
  await renderRouter(routes, { initialUrl: "/" });
  await sessionReady();
  await screen.findByText("pending:false");
  client.setQueryData(["me"], { email: "owner@example.test" });
  events = [];
  unsubscribe = tokenStore.subscribe((event) => events.push(event));
}

beforeEach(() => {
  tokenStore.clear("logout");
  client = createQueryClient();
});
afterEach(() => {
  unsubscribe?.();
  tokenStore.clear("logout");
});

describe("useLogout", () => {
  it("posts logout once, clears the token with reason logout and the cache, lands on plain /login", async () => {
    const calls = mockLogout();
    await openSignedIn();
    expect(client.getQueryData(["me"])).toBeDefined();

    await fireEvent.press(button());

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(1);
    expect(tokenStore.get()).toBeNull();
    expect(events).toEqual([{ token: null, reason: "logout" }]);
    expect(client.getQueryData(["me"])).toBeUndefined();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
    expect(screen.getByText("next:none reason:none")).toBeTruthy();
  });

  it("is pending while the request is in flight and keeps the session until it answers", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockLogout(async () => {
      await gate;
      return new HttpResponse(null, { status: 204 });
    });
    await openSignedIn();

    await fireEvent.press(button());
    await settle(50);

    expect(screen.getByText("pending:true")).toBeTruthy();
    expect(screen.queryByText("Page login")).toBeNull();
    expect(tokenStore.get()).not.toBeNull();
    expect(client.getQueryData(["me"])).toBeDefined();

    release();
    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(tokenStore.get()).toBeNull();
  });

  describe.each([
    ["a network error", () => HttpResponse.error()],
    ["401", () => problem(401, "UNAUTHORIZED")],
    ["429", () => problem(429, "RATE_LIMITED", { "Retry-After": "30" })],
    ["500", () => problem(500, "INTERNAL_ERROR")],
  ] as const)("when the API answers with %s", (_label, resolver) => {
    it("still signs out locally: token, cache and plain /login", async () => {
      const calls = mockLogout(resolver);
      await openSignedIn();

      await fireEvent.press(button());

      expect(await screen.findByText("Page login")).toBeTruthy();
      expect(calls.n).toBe(1);
      expect(tokenStore.get()).toBeNull();
      expect(events).toEqual([{ token: null, reason: "logout" }]);
      expect(client.getQueryData(["me"])).toBeUndefined();
      expect(screen).toHavePathname("/login");
      expect(screen).toHaveSearchParams({});
    });
  });

  it("does not log anything to the console", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) =>
        jest.spyOn(console, method).mockImplementation(() => undefined),
    );
    mockLogout(() => problem(500, "INTERNAL_ERROR"));
    await openSignedIn();

    await fireEvent.press(button());
    await screen.findByText("Page login");

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("sends a double press (same tick) as one request", async () => {
    const calls = mockLogout();
    await openSignedIn();

    await fireEvent.press(
      screen.getByRole("button", { name: "probe-logout-twice" }),
    );
    await screen.findByText("Page login");
    await settle(50);

    expect(calls.n).toBe(1);
    expect(events).toEqual([{ token: null, reason: "logout" }]);
  });

  /**
   * Task 02b-05: the logout request is abandoned after 10 s, then the user is signed out locally as
   * on any failure. The 10 s must be a timer jest fake timers control (`setTimeout` +
   * `AbortController`): `AbortSignal.timeout` is a Node internal timer and would not be advanced.
   */
  describe("useLogout timeout (02b-05)", () => {
    let release: () => void = () => {};

    afterEach(async () => {
      // Lets the hanging MSW handler finish so no request or handler stays open, and drains the
      // sign-out it may still trigger inside act so it cannot leak into the next test.
      await act(async () => {
        release?.();
      });
      await settle(20);
      jest.useRealTimers();
    });

    const advance = (ms: number) =>
      act(async () => {
        jest.advanceTimersByTime(ms);
      });

    function hang() {
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      return mockLogout(async () => {
        await gate;
        return new HttpResponse(null, { status: 204 });
      });
    }

    it("a request that never answers: nothing happens before 10 s, then signs out locally and stops being pending", async () => {
      const calls = hang();
      await openSignedIn();
      jest.useFakeTimers();

      await fireEvent.press(button());
      await settle(20);
      expect(calls.n).toBe(1);

      await advance(9_999);
      await settle(20);
      expect(screen.getByText("pending:true")).toBeTruthy();
      expect(tokenStore.get()).not.toBeNull();
      expect(client.getQueryData(["me"])).toBeDefined();
      expect(screen.queryByText("Page login")).toBeNull();

      await advance(1);
      await settle(20);

      expect(await screen.findByText("Page login")).toBeTruthy();
      // "pending" lives on the index route Probe, which the redirect unmounts: the busy state is
      // asserted above (before 10 s); here the observable outcome is the signed-out state.
      expect(tokenStore.get()).toBeNull();
      expect(events).toEqual([{ token: null, reason: "logout" }]);
      expect(client.getQueryCache().getAll()).toHaveLength(0);
      expect(screen).toHavePathname("/login");
      expect(screen).toHaveSearchParams({});
      expect(calls.n).toBe(1);
    });

    it("a request that answers in time: unchanged, and the timeout timer is cleared", async () => {
      const calls = mockLogout();
      await openSignedIn();
      jest.useFakeTimers();
      const before = jest.getTimerCount();

      await fireEvent.press(button());
      await settle(50);

      expect(await screen.findByText("Page login")).toBeTruthy();
      expect(calls.n).toBe(1);
      expect(tokenStore.get()).toBeNull();
      expect(events).toEqual([{ token: null, reason: "logout" }]);
      // Nothing of the 10 s timer is left: the count is not higher than before the press.
      expect(jest.getTimerCount()).toBeLessThanOrEqual(before);

      // And running the clock past 10 s changes nothing (no second sign-out).
      await advance(20_000);
      expect(events).toHaveLength(1);
      expect(calls.n).toBe(1);
    });

    it("a second press while the hanging request is pending does not restart the timeout", async () => {
      const calls = hang();
      await openSignedIn();
      jest.useFakeTimers();

      await fireEvent.press(button());
      await settle(20);
      await advance(6_000);
      await fireEvent.press(button());
      await advance(4_000);
      await settle(20);

      expect(await screen.findByText("Page login")).toBeTruthy();
      expect(calls.n).toBe(1);
    });
  });
});
