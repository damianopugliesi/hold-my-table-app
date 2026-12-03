/**
 * Task 01-05: TanStack Query client defaults.
 *
 * Assumed public API of `src/features/auth/queryClient.ts`:
 *  - `createQueryClient(): QueryClient`  a fresh client per call (tests and the root layout
 *    create their own). Defaults: queries refetch on window focus (no `refetchOnWindowFocus:
 *    false`, stale data is refetched), and NO persistence: nothing is written to browser
 *    storage (ADR / architecture "Server state").
 */
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  useQuery,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse } from "msw";
import type { ReactNode } from "react";

import { apiClient } from "./apiClient";
import { createQueryClient } from "./queryClient";
import { http } from "@/test/http";
import { server } from "@/test/server";

const me = {
  id: "3f0c1f1e-6a54-4c0e-9d3a-0b1f1d2f7a11",
  email: "owner@example.com",
  locale: "it" as const,
  emailVerified: true,
  memberships: [],
};

const clients: QueryClient[] = [];

async function setup() {
  let calls = 0;
  server.use(
    http.get("/api/v1/manager/me", () => {
      calls += 1;
      return HttpResponse.json(me);
    }),
  );
  const client = createQueryClient();
  clients.push(client);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = await renderHook(
    () =>
      useQuery({
        queryKey: ["me"],
        queryFn: async () => {
          const { data } = await apiClient.GET("/api/v1/manager/me");
          return data ?? null;
        },
      }),
    { wrapper },
  );
  return { client, hook, calls: () => calls };
}

describe("createQueryClient", () => {
  afterEach(() => {
    // Clear the 5 min gc timers of the clients created by setup(), they keep Jest workers alive.
    clients.splice(0).forEach((client) => client.clear());
    focusManager.setFocused(undefined);
  });

  it("returns a distinct client on every call", () => {
    expect(createQueryClient()).not.toBe(createQueryClient());
  });

  it("does not disable refetch on window focus", () => {
    const options = createQueryClient().getDefaultOptions().queries;

    expect(options?.refetchOnWindowFocus).not.toBe(false);
  });

  it("refetches stale queries when the window regains focus", async () => {
    const { hook, calls } = await setup();
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    expect(calls()).toBe(1);

    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => expect(calls()).toBe(2));
  });

  it("never writes to browser storage", async () => {
    const setItem = jest.fn();
    const stub = {
      getItem: jest.fn(() => null),
      setItem,
      removeItem: jest.fn(),
    };
    const g = globalThis as unknown as Record<string, unknown>;
    const previous = { local: g.localStorage, session: g.sessionStorage };
    g.localStorage = stub;
    g.sessionStorage = stub;
    try {
      const { hook } = await setup();
      await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    } finally {
      g.localStorage = previous.local;
      g.sessionStorage = previous.session;
    }

    expect(setItem).not.toHaveBeenCalled();
  });
});
