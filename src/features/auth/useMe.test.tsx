/**
 * Task 02-07: useMe (docs/architecture.md Query keys: `['me']`).
 *
 * Contract of `src/features/auth/useMe.ts`: named export `useMe()`, a TanStack `useQuery` on
 * `GET /api/v1/manager/me` (through the generated client) with query key exactly `['me']`,
 * returning the usual query result whose `data` is the `MeResponse`. It is `enabled` only while
 * `useSession().status === 'signedIn'`: no request while checking or signed out. Must be used
 * inside the SessionProvider and QueryClientProvider (the root layout provides both).
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse, http } from "msw";
import type { ReactNode } from "react";

import { server } from "@/test/server";
import {
  mockRefreshSignedIn,
  mockRefreshSignedOut,
} from "@/test/sessionHandlers";

import { createQueryClient } from "./queryClient";
import { SessionProvider } from "./SessionProvider";
import { tokenStore } from "./tokenStore";
import { useMe } from "./useMe";
import { useSession } from "./useSession";

const ME_URL = "http://localhost:8080/api/v1/manager/me";
const ME = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "owner@example.test",
  fullName: "Matteo Rossi",
  locale: "it",
  emailVerified: false,
  memberships: [],
};

beforeEach(() => tokenStore.clear("logout"));
afterEach(() => tokenStore.clear("logout"));

function mockMe() {
  const calls: string[] = [];
  server.use(
    http.get(ME_URL, ({ request }) => {
      calls.push(request.headers.get("authorization") ?? "");
      return HttpResponse.json(ME);
    }),
  );
  return calls;
}

function setup() {
  const client = createQueryClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
  return { client, Wrapper };
}

describe("useMe", () => {
  it("signed in: GETs /me with the bearer token and caches it under ['me']", async () => {
    mockRefreshSignedIn();
    const calls = mockMe();
    const { client, Wrapper } = setup();
    const { result, unmount } = await renderHook(
      () => ({ me: useMe(), session: useSession() }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.me.data).toBeDefined());
    expect(result.current.session.status).toBe("signedIn");
    expect(result.current.me.data).toMatchObject({
      email: ME.email,
      emailVerified: false,
    });
    expect(calls).toEqual(["Bearer test-access"]);
    expect(client.getQueryData(["me"])).toMatchObject({ email: ME.email });
    expect(
      client
        .getQueryCache()
        .getAll()
        .map((q) => q.queryKey),
    ).toEqual([["me"]]);
    unmount();
    client.clear();
  });

  it("signed out: no request and no data", async () => {
    mockRefreshSignedOut();
    const calls = mockMe();
    const { client, Wrapper } = setup();
    const { result, unmount } = await renderHook(
      () => ({ me: useMe(), session: useSession() }),
      { wrapper: Wrapper },
    );

    await waitFor(() =>
      expect(result.current.session.status).toBe("signedOut"),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    jest.advanceTimersByTime(1_000);
    expect(calls).toEqual([]);
    expect(result.current.me.data).toBeUndefined();
    expect(result.current.me.fetchStatus).toBe("idle");
    unmount();
    client.clear();
  });

  it("while the session is still being checked: no request", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(
        "http://localhost:8080/api/v1/manager/auth/refresh",
        async () => {
          await gate;
          return HttpResponse.json({
            accessToken: "test-access",
            tokenType: "Bearer",
            expiresIn: 900,
          });
        },
      ),
    );
    const calls = mockMe();
    const { client, Wrapper } = setup();
    const { result, unmount } = await renderHook(
      () => ({ me: useMe(), session: useSession() }),
      { wrapper: Wrapper },
    );

    expect(result.current.session.status).toBe("checking");
    expect(result.current.me.fetchStatus).toBe("idle");
    expect(calls).toEqual([]);
    release();
    await waitFor(() => expect(result.current.me.data).toBeDefined());
    expect(calls).toHaveLength(1);
    unmount();
    client.clear();
  });
});
