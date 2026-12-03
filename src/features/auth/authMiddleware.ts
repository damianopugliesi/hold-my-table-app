import type { Middleware } from "openapi-fetch";

import { parseProblem } from "./problem";
import { refreshSession } from "./refresh";
import { tokenStore } from "./tokenStore";

const BASE = "/api/v1/manager/auth";
const NO_AUTH_PATHS = [
  `${BASE}/login`,
  `${BASE}/register`,
  `${BASE}/verify-email`,
  `${BASE}/refresh`,
  // Contract: `security: []`. Logout is best effort and never triggers a refresh or a retry.
  `${BASE}/logout`,
  `${BASE}/logout-all`,
];

function isAuthEndpoint(request: Request): boolean {
  const { pathname } = new URL(request.url);
  return NO_AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Pristine copy of each in-flight request (body not yet consumed), for the single retry. */
const pending = new Map<string, { copy: Request; sentToken: string | null }>();

async function retryWith(
  retry: Request,
  token: string,
  fetchFn: typeof globalThis.fetch | undefined,
): Promise<Response> {
  retry.headers.set("Authorization", `Bearer ${token}`);
  const doFetch = fetchFn ?? globalThis.fetch;
  const retried = await doFetch(retry);
  if (retried.status === 401) {
    // Even a fresh token is refused: the session is gone.
    const problem = await parseProblem(retried);
    tokenStore.clear(problem.code === "TOKEN_REUSED" ? "reused" : "expired");
  }
  return retried;
}

export const authMiddleware: Middleware = {
  onRequest({ request, id }) {
    if (isAuthEndpoint(request)) return undefined;
    const token = tokenStore.get();
    pending.set(id, { copy: request.clone(), sentToken: token });
    if (token !== null) request.headers.set("Authorization", `Bearer ${token}`);
    return request;
  },

  async onResponse({ id, response, options }) {
    const entry = pending.get(id);
    pending.delete(id);
    if (response.status !== 401 || !entry || entry.sentToken === null) return undefined;

    const current = tokenStore.get();
    if (current !== null && current !== entry.sentToken) {
      // Refreshed meanwhile (this or another tab): retry once, no refresh call.
      return retryWith(entry.copy, current, options.fetch);
    }

    const result = await refreshSession();
    if (result.kind === "network") return undefined;
    if (result.kind === "unauthorized") {
      tokenStore.clear(result.code === "TOKEN_REUSED" ? "reused" : "expired");
      return undefined;
    }

    const token = tokenStore.get();
    if (token === null) return undefined; // cleared meanwhile (logout, other tab)
    return retryWith(entry.copy, token, options.fetch);
  },

  onError({ id }) {
    pending.delete(id);
    return undefined;
  },
};
