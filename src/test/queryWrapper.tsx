/**
 * Test helper: a QueryClient that never retries or garbage-collects (no timer left after unmount)
 * and the `wrapper` for `renderHook` / `render` that provides it. Use it for hooks that only need
 * a QueryClientProvider. Screens use `renderWithSession` / `renderRoutesWithSession` instead.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

export function createQueryWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}
