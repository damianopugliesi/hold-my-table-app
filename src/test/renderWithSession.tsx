/**
 * Test helper: renders `ui` inside ThemeProvider, a QueryClient and a signed-in SessionProvider,
 * with the silent refresh and `GET /me` answered (role per `roles`, see `mockMeWithRole`). Setup
 * screens that call `useRole` need exactly this. Call `mockSetupApi` for the endpoints the screen
 * reads. `meGate` holds the `GET /me` answer back until the promise resolves (loading role).
 * The QueryClient does not retry and never garbage-collects queries or mutations (a mutation's
 * default 5 minute gc timer would keep the Jest worker from exiting).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";

import { SessionProvider } from "@/features/auth/SessionProvider";
import { tokenStore } from "@/features/auth/tokenStore";

import { renderWithTheme } from "./renderWithTheme";
import { ME_URL, mockRefreshSignedIn } from "./sessionHandlers";
import { type Role, intercept, mockMeWithRole } from "./setupHandlers";

export async function renderWithSession(
  ui: ReactElement,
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
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  // Providers go through the render `wrapper`, so rerender() keeps them.
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
  const view = await renderWithTheme(ui, options.scheme, Providers);
  return { ...view, client, meCalls };
}
