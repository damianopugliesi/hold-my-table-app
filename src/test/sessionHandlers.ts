import { screen, waitFor } from "@testing-library/react-native";

import { HttpResponse, http } from "msw";

import { i18n } from "@/i18n";

import { server } from "./server";

/** Answers the silent refresh with 200 so the session gate lets the route tests through. */
export function mockRefreshSignedIn(): void {
  server.use(
    http.post("http://localhost:8080/api/v1/manager/auth/refresh", () =>
      HttpResponse.json({
        accessToken: "test-access",
        tokenType: "Bearer",
        expiresIn: 900,
      }),
    ),
  );
}

/** Answers the silent refresh with 401: the user is signed out, (auth) routes stay reachable. */
export function mockRefreshSignedOut(): void {
  server.use(
    http.post("http://localhost:8080/api/v1/manager/auth/refresh", () =>
      HttpResponse.json(
        {
          type: "about:blank",
          title: "Unauthorized",
          status: 401,
          code: "UNAUTHORIZED",
          traceId: "t-test",
        },
        {
          status: 401,
          headers: { "Content-Type": "application/problem+json" },
        },
      ),
    ),
  );
}

/** Resolves once the launch screen is gone, i.e. the session bootstrap has answered. */
export async function sessionReady(): Promise<void> {
  await waitFor(() =>
    expect(screen.queryByLabelText(i18n.t("launch.label"))).toBeNull(),
  );
}

export const ME_URL = "http://localhost:8080/api/v1/manager/me";
export const ONBOARDING_URL =
  "http://localhost:8080/api/v1/manager/restaurant/onboarding";

/** The `GET /me` body of a signed-in owner (see `mockMe`). */
export function meBody(emailVerified = true, email = "owner@example.test") {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    email,
    fullName: "Matteo Rossi",
    locale: "it",
    emailVerified,
    memberships: [],
  };
}

/**
 * Answers `GET /me` (the shell now reads it for the e-mail banner and the sidebar footer). Route
 * tests that render the (app) layout call it, because unhandled requests fail the test.
 * It also answers `GET /restaurant/onboarding` with a PUBLISHED restaurant (task 03-04: the shell
 * reads the checklist for the Onboarding tab and the redirect), so existing route tests see no
 * redirect and no extra tab. A later `mockSetupApi({ onboarding })` or `server.use` overrides it.
 */
export function mockMe(
  emailVerified = true,
  email = "owner@example.test",
  resolver?: () => Response | Promise<Response>,
): void {
  server.use(
    http.get(
      ME_URL,
      resolver ?? (() => HttpResponse.json(meBody(emailVerified, email))),
    ),
    http.get(ONBOARDING_URL, () =>
      HttpResponse.json({
        complete: true,
        steps: { profile: true, emailVerified: true, hasTable: true, hasShift: true },
        missingSteps: [],
        published: true,
        publishedAt: "2026-12-01T09:00:00Z",
      }),
    ),
  );
}

/** Like `mockMe` (unverified owner), and returns the `Authorization` header of each request. */
export function mockMeRecordingAuth(): string[] {
  const calls: string[] = [];
  server.use(
    http.get(ME_URL, ({ request }) => {
      calls.push(request.headers.get("authorization") ?? "");
      return HttpResponse.json(meBody(false));
    }),
  );
  return calls;
}
