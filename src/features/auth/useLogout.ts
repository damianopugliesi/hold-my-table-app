import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";

import { apiClient } from "./apiClient";
import { parseRetryAfter } from "./rateLimit";
import { tokenStore } from "./tokenStore";

/** The logout request is aborted after this long; the local sign-out then runs as usual. */
export const LOGOUT_TIMEOUT_MS = 10_000;

/** Outcome of `logoutAll`: `signedOut` means the local sign-out has run. */
export type LogoutAllResult =
  | { kind: "signedOut" }
  | { kind: "offline" }
  | { kind: "rateLimited"; retryAfterSeconds: number }
  | { kind: "error" }
  | { kind: "busy" };

/**
 * Signs out: one `POST /auth/logout` (aborted after `LOGOUT_TIMEOUT_MS`), then always (whatever
 * the API answers) clears the token, the query cache and goes to plain `/login`. `logout` never
 * rejects.
 */
export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  // Synchronous guard: `isPending` only updates after React re-renders.
  const inFlight = useRef(false);

  const logout = async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsPending(true);
    // Not `AbortSignal.timeout`: a plain timer is the one fake timers can advance in tests.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOGOUT_TIMEOUT_MS);
    try {
      await apiClient.POST("/api/v1/manager/auth/logout", {
        signal: controller.signal,
      });
    } catch {
      // Network failure or timeout: the user is signed out locally anyway.
    } finally {
      clearTimeout(timer);
    }
    tokenStore.clear("logout");
    queryClient.clear();
    router.replace("/login");
    inFlight.current = false;
    setIsPending(false);
  };

  /**
   * `POST /auth/logout-all`. On `204` or `401` (the session is already gone) the same local
   * sign-out as `logout`; on a network error, `5xx` or `429` the user stays signed in and the
   * outcome is returned so the caller can show it. Never rejects.
   */
  const logoutAll = async (): Promise<LogoutAllResult> => {
    if (inFlight.current) return { kind: "busy" };
    inFlight.current = true;
    setIsPending(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOGOUT_TIMEOUT_MS);
    let result: LogoutAllResult;
    try {
      const { response } = await apiClient.POST("/api/v1/manager/auth/logout-all", {
        signal: controller.signal,
      });
      if (response.ok || response.status === 401) result = { kind: "signedOut" };
      else if (response.status === 429)
        result = { kind: "rateLimited", retryAfterSeconds: parseRetryAfter(response) };
      else result = { kind: "error" };
    } catch {
      result = { kind: "offline" };
    } finally {
      clearTimeout(timer);
    }
    if (result.kind === "signedOut") {
      tokenStore.clear("logout");
      queryClient.clear();
      router.replace("/login");
    }
    inFlight.current = false;
    setIsPending(false);
    return result;
  };

  return { logout, logoutAll, isPending };
}
