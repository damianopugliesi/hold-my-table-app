import type { Middleware } from 'openapi-fetch';

import { parseProblem } from './problem';
import { refreshSession } from './refresh';
import { tokenStore } from './tokenStore';

const BASE = '/api/v1/manager/auth';
const NO_AUTH_PATHS = [
  `${BASE}/login`,
  `${BASE}/register`,
  `${BASE}/verify-email`,
  `${BASE}/refresh`,
];

function isAuthEndpoint(request: Request): boolean {
  const { pathname } = new URL(request.url);
  return NO_AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Pristine copy of each in-flight request (body not yet consumed), for the single retry. */
const pending = new Map<string, { copy: Request; hadToken: boolean }>();

export const authMiddleware: Middleware = {
  onRequest({ request, id }) {
    if (isAuthEndpoint(request)) return undefined;
    const token = tokenStore.get();
    pending.set(id, { copy: request.clone(), hadToken: token !== null });
    if (token !== null) request.headers.set('Authorization', `Bearer ${token}`);
    return request;
  },

  async onResponse({ id, response, options }) {
    const entry = pending.get(id);
    pending.delete(id);
    if (response.status !== 401 || !entry || !entry.hadToken) return undefined;

    const result = await refreshSession();
    if (result.kind === 'network') return undefined;
    if (result.kind === 'unauthorized') {
      tokenStore.clear(result.code === 'TOKEN_REUSED' ? 'reused' : 'expired');
      return undefined;
    }

    const token = tokenStore.get();
    if (token === null) return undefined; // cleared meanwhile (logout, other tab)
    const retry = entry.copy;
    retry.headers.set('Authorization', `Bearer ${token}`);
    const doFetch = options.fetch ?? globalThis.fetch;
    const retried = await doFetch(retry);
    if (retried.status === 401) {
      // Even a fresh token is refused: the session is gone.
      const problem = await parseProblem(retried);
      tokenStore.clear(problem.code === 'TOKEN_REUSED' ? 'reused' : 'expired');
    }
    return retried;
  },

  onError({ id }) {
    pending.delete(id);
    return undefined;
  },
};
