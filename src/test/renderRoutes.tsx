/**
 * Test helper: boots expo-router with `routes` (in-memory screens) under a test root layout that
 * provides the theme, a QueryClient that never retries or garbage-collects, the session and the
 * session gate, signed in with `GET /me` answered for `roles` (see `mockMeWithRole`). Use it to
 * test a screen together with its navigation (links, `router.push`) and with the (app) layout.
 * Call `mockSetupApi` for the endpoints the screens read. Routes named `_layout` are yours to add
 * (e.g. `"(app)/_layout": AppLayout`); the root layout is provided here.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderRouter } from "expo-router/testing-library";
import { Slot } from "expo-router";
import type { ComponentType } from "react";
import { Appearance, Text } from "react-native";

import { SessionGate } from "@/features/auth/SessionGate";
import { SessionProvider } from "@/features/auth/SessionProvider";
import { tokenStore } from "@/features/auth/tokenStore";
import { ThemeProvider } from "@/theme";

import { ME_URL, mockRefreshSignedIn, sessionReady } from "./sessionHandlers";
import { type Role, intercept, mockMeWithRole } from "./setupHandlers";

/** An in-memory screen that prints `Page <label>`, to see where a navigation ended. */
export function pageStub(label: string): ComponentType {
  return function PageStub() {
    return <Text>{`Page ${label}`}</Text>;
  };
}

export async function renderRoutesWithSession(
  routes: Record<string, ComponentType>,
  initialUrl: string,
  options: {
    roles?: Role | Role[];
    scheme?: "light" | "dark";
    meGate?: Promise<unknown>;
  } = {},
) {
  tokenStore.clear("logout");
  mockRefreshSignedIn();
  const meCalls = mockMeWithRole(options.roles ?? "OWNER");
  if (options.meGate) {
    const gate = options.meGate;
    intercept("get", ME_URL, async () => {
      await gate;
      return undefined;
    });
  }
  jest
    .spyOn(Appearance, "getColorScheme")
    .mockReturnValue(options.scheme ?? "light");
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
  function TestRoot() {
    return (
      <ThemeProvider>
        <QueryClientProvider client={client}>
          <SessionProvider>
            <SessionGate>
              <Slot />
            </SessionGate>
          </SessionProvider>
        </QueryClientProvider>
      </ThemeProvider>
    );
  }
  const router = await renderRouter(
    { _layout: TestRoot, ...routes },
    { initialUrl },
  );
  await sessionReady();
  return { router, client, meCalls };
}
