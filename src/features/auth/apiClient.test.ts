/**
 * Task 01-05: web API client.
 *
 * Assumed public API of `src/features/auth/apiClient.ts`:
 *  - `getApiBaseUrl(): string`  reads `process.env.EXPO_PUBLIC_API_BASE_URL` at call time
 *    (as that literal expression), then `http://localhost:8080` when `__DEV__`, then
 *    `window.location.origin`. It must not throw when `window` is missing (native).
 *  - `apiClient`  the `openapi-fetch` client (`createClient<paths>`) built with
 *    `baseUrl: getApiBaseUrl()`, header `X-Client: web` and `credentials: 'include'`.
 *    No Authorization header and no middleware yet.
 *
 * Not testable in Jest (documented here): that Expo inlines the variable at build time (needs
 * the literal `process.env.EXPO_PUBLIC_API_BASE_URL`, checked in review) and that the variable
 * is unset for the production web export (checked in the e2e/devops build, task 01-07).
 */
import { HttpResponse } from "msw";

import { http } from "@/test/http";
import { server } from "@/test/server";

import { apiClient, getApiBaseUrl } from "./apiClient";

const me = {
  id: "3f0c1f1e-6a54-4c0e-9d3a-0b1f1d2f7a11",
  email: "owner@example.com",
  locale: "it" as const,
  emailVerified: true,
  memberships: [],
};

type GlobalWithDev = { __DEV__?: boolean; window?: unknown };
const g = globalThis as unknown as GlobalWithDev;

describe("apiClient", () => {
  it("sends GET /api/v1/manager/me to the base URL with X-Client: web and credentials include", async () => {
    let seen: Request | undefined;
    // MSW does not hand the credentials mode to handlers (always 'same-origin'), so read it
    // from the Request the client builds, through a middleware.
    let credentials: RequestCredentials | undefined;
    const middleware = {
      onRequest({ request }: { request: Request }) {
        credentials = request.credentials;
      },
    };
    apiClient.use(middleware);
    server.use(
      http.get("/api/v1/manager/me", ({ request }) => {
        seen = request.clone();
        return HttpResponse.json(me);
      }),
    );

    let result;
    try {
      result = await apiClient.GET("/api/v1/manager/me");
    } finally {
      apiClient.eject(middleware);
    }
    const { data, error } = result;

    expect(error).toBeUndefined();
    expect(data?.email).toBe("owner@example.com");
    expect(seen).toBeDefined();
    expect(new URL(seen!.url).origin).toBe(new URL(getApiBaseUrl()).origin);
    expect(new URL(seen!.url).pathname).toBe("/api/v1/manager/me");
    expect(seen!.headers.get("x-client")).toBe("web");
    expect(credentials).toBe("include");
  });

  it("does not send an Authorization header (no token handling yet)", async () => {
    let authorization: string | null = "unset";
    server.use(
      http.get("/api/v1/manager/me", ({ request }) => {
        authorization = request.headers.get("authorization");
        return HttpResponse.json(me);
      }),
    );

    await apiClient.GET("/api/v1/manager/me");

    expect(authorization).toBeNull();
  });

  it("exposes API errors as `error` instead of throwing", async () => {
    server.use(
      http.get("/api/v1/manager/me", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Unauthorized",
            status: 401,
            code: "UNAUTHORIZED" as const,
            traceId: "trace-1",
          },
          { status: 401 },
        ),
      ),
    );

    const { data, error, response } = await apiClient.GET("/api/v1/manager/me");

    expect(data).toBeUndefined();
    expect(error).toBeDefined();
    expect(response.status).toBe(401);
  });
});

describe("getApiBaseUrl", () => {
  const originalEnv = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalDev = g.__DEV__;
  const hadWindow = "window" in g;
  const originalWindow = g.window;

  afterEach(() => {
    if (originalEnv === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
    else process.env.EXPO_PUBLIC_API_BASE_URL = originalEnv;
    g.__DEV__ = originalDev;
    if (hadWindow) g.window = originalWindow;
    else delete g.window;
  });

  it("uses EXPO_PUBLIC_API_BASE_URL when set, even in dev", () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = "https://api.example.test";
    g.__DEV__ = true;

    expect(getApiBaseUrl()).toBe("https://api.example.test");
  });

  it("falls back to http://localhost:8080 in dev when the variable is unset", () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    g.__DEV__ = true;

    expect(getApiBaseUrl()).toBe("http://localhost:8080");
  });

  it("falls back to window.location.origin outside dev when the variable is unset", () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    g.__DEV__ = false;
    g.window = { location: { origin: "https://app.example.test" } };

    expect(getApiBaseUrl()).toBe("https://app.example.test");
  });

  it("does not crash without window (native) outside dev", () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    g.__DEV__ = false;
    delete g.window;

    expect(() => getApiBaseUrl()).not.toThrow();
  });
});
