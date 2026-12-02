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
