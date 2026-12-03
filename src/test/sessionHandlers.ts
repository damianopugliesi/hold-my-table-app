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
