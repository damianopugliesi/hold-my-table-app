/**
 * Test helpers: MSW handlers and response builders for the manager auth endpoints (refresh,
 * logout, verify-email resend). Session bootstrap shortcuts live in `sessionHandlers.ts`.
 */
import { HttpResponse, http } from "msw";

import { server } from "./server";

const BASE = "http://localhost:8080/api/v1/manager";
export const REFRESH_URL = `${BASE}/auth/refresh`;
export const LOGOUT_URL = `${BASE}/auth/logout`;
export const RESEND_URL = `${BASE}/auth/verify-email/resend`;

type Resolver = () => Response | Promise<Response>;
type Body = Record<string, unknown>;

/** A 200 token-pair body, as answered by login and refresh. */
export function tokens(accessToken = "access-1", expiresIn = 900) {
  return HttpResponse.json({ accessToken, tokenType: "Bearer", expiresIn });
}

/** The 202 answer of the resend-verification endpoint. */
export const accepted = () =>
  HttpResponse.json({ message: "ok" }, { status: 202 });

/** Number of refresh requests received; the resolver gets the 1-based call number. */
export const refreshCalls = { n: 0 };

/** Registers a refresh handler that counts its calls in `refreshCalls.n`. */
export function mockRefresh(
  resolver: (callNumber: number) => Response | Promise<Response>,
): void {
  server.use(
    http.post(REFRESH_URL, () => {
      refreshCalls.n += 1;
      return resolver(refreshCalls.n);
    }),
  );
}

/** Registers a logout handler (204 by default); returns a counter of the calls received. */
export function mockLogout(
  resolver: Resolver = () => new HttpResponse(null, { status: 204 }),
) {
  const calls = { n: 0 };
  server.use(
    http.post(LOGOUT_URL, async () => {
      calls.n += 1;
      return resolver();
    }),
  );
  return calls;
}

/** Registers a resend handler (202 by default); `calls` collects the JSON bodies received. */
export function mockResend(
  resolver: Resolver = accepted,
  calls: Body[] = [],
): Body[] {
  server.use(
    http.post(RESEND_URL, async ({ request }) => {
      calls.push((await request.json()) as Body);
      return resolver();
    }),
  );
  return calls;
}
