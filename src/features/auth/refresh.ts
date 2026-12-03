import createClient from "openapi-fetch";

import type { paths } from "@/api/schema";

import { getApiBaseUrl } from "./baseUrl";
import { withRefreshLock } from "./tabSync";
import { tokenStore } from "./tokenStore";

export type RefreshResult =
  { kind: "ok" } | { kind: "unauthorized"; code: string | undefined } | { kind: "network" };

export type RefreshLock = (run: () => Promise<RefreshResult>) => Promise<RefreshResult>;

let lock: RefreshLock | null = withRefreshLock;
let inFlight: Promise<RefreshResult> | null = null;

/**
 * Replaces the cross-tab lock (default: `withRefreshLock` from './tabSync'). `null` means no lock: run in the tab.
 */
export function setRefreshLock(next: RefreshLock | null): void {
  lock = next;
}

/**
 * Dedicated client without the auth middleware: the refresh call must never carry a bearer
 * token nor trigger a refresh itself. Not `apiClient` (that would create an import cycle).
 */
export const refreshClient = createClient<paths>({
  baseUrl: getApiBaseUrl(),
  headers: { "X-Client": "web" },
  credentials: "include",
  // Resolved per request so MSW can patch globalThis.fetch after import.
  fetch: (request) => globalThis.fetch(request),
});

async function runRefresh(): Promise<RefreshResult> {
  try {
    const { data, error, response } = await refreshClient.POST("/api/v1/manager/auth/refresh");
    if (data) {
      tokenStore.set(data.accessToken, data.expiresIn);
      return { kind: "ok" };
    }
    if (response.status === 401) {
      // openapi-fetch already consumed the body: the typed `error` carries the Problem.
      return {
        kind: "unauthorized",
        code: typeof error?.code === "string" ? error.code : undefined,
      };
    }
    // 429, 5xx and anything else: transient, the session may still be valid.
    return { kind: "network" };
  } catch {
    return { kind: "network" };
  }
}

/** Single-flight: concurrent callers share one promise; the next call after it settles starts anew. */
export function refreshSession(): Promise<RefreshResult> {
  if (inFlight) return inFlight;
  const current = lock;
  // A synchronous throw from the lock must map to `network`, never escape.
  const run = current ? Promise.resolve().then(() => current(runRefresh)) : runRefresh();
  const promise = run
    .catch((): RefreshResult => ({ kind: "network" }))
    .finally(() => {
      if (inFlight === promise) inFlight = null;
    });
  inFlight = promise;
  return promise;
}
