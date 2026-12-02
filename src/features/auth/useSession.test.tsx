/**
 * Task 02-03: useSession.
 *
 * Contract of `src/features/auth/useSession.ts`: named export `useSession()` reading the context
 * of `SessionProvider`; it returns `{ status, signOutReason, signIn, retry }` (see
 * SessionProvider.test.tsx) and THROWS when called outside a `SessionProvider`.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse, http as mswHttp } from "msw";
import type { ReactNode } from "react";

import { server } from "@/test/server";

import { SessionProvider } from "./SessionProvider";
import { tokenStore } from "./tokenStore";
import { useSession } from "./useSession";

beforeEach(() => tokenStore.clear("logout"));
afterEach(() => {
  jest.restoreAllMocks();
  tokenStore.clear("logout");
});

describe("useSession", () => {
  it("throws outside the SessionProvider", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(renderHook(() => useSession())).rejects.toThrow();
  });

  it("exposes status, signOutReason, signIn and retry inside the provider", async () => {
    server.use(
      mswHttp.post("http://localhost:8080/api/v1/manager/auth/refresh", () =>
        HttpResponse.json({
          accessToken: "a",
          tokenType: "Bearer",
          expiresIn: 900,
        }),
      ),
    );
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <SessionProvider>{children}</SessionProvider>
      </QueryClientProvider>
    );

    const { result } = await renderHook(() => useSession(), { wrapper });

    expect(["checking", "signedIn"]).toContain(result.current.status);
    expect(result.current.signOutReason).toBeNull();
    expect(typeof result.current.signIn).toBe("function");
    expect(typeof result.current.retry).toBe("function");
    await waitFor(() => expect(result.current.status).toBe("signedIn"));
  });
});
