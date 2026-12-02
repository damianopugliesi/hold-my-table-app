/**
 * Task 02-04: route guards of app/(app)/_layout.tsx and app/(auth)/_layout.tsx.
 *
 * Lives in src/test/routes because a test file in app/ would become a route.
 *
 * Contract:
 *  - `(app)` layout: with session status `signedOut` it renders `<Redirect>` to
 *    `buildLoginHref(pathname, search, signOutReason)`: `/login?next=<encoded path+search>`,
 *    plus `reason=expired` when the sign-out reason is `expired` or `reused`. No `reason` for
 *    `remote`/none; `logout` redirects to plain `/login` (no next, no reason). The shell and the page are not rendered for a signed-out user.
 *  - `(auth)` layout: with status `signedIn` it redirects to `safeNext(next)` (default "/"),
 *    EXCEPT on `/verify-email`, which stays reachable while signed in. Signed-out users stay on
 *    the (auth) routes (no redirect loop).
 *  - The guards react to the session: a `tokenStore.clear(reason)` while on an (app) route
 *    sends the user to login with `next` = the route they were on.
 *
 * Fixture routes: the (app) pages are in-memory (`/calendar` is a phase 2 route and does not
 * exist in app/, so here it is a fixture page; the real file would fall into +not-found). The
 * login fixture prints `reason:<value|none>`; the rest is asserted with the router matchers.
 */
import { useLocalSearchParams } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { HttpResponse, http } from "msw";
import { Text } from "react-native";

import { tokenStore } from "@/features/auth/tokenStore";
import { server } from "@/test/server";
import { mockMe, sessionReady } from "@/test/sessionHandlers";

import AppLayout from "../../../app/(app)/_layout";
import AuthLayout from "../../../app/(auth)/_layout";
import RootLayout from "../../../app/_layout";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const REFRESH_URL = "http://localhost:8080/api/v1/manager/auth/refresh";

function signedIn() {
  mockMe();
  server.use(
    http.post(REFRESH_URL, () =>
      HttpResponse.json({
        accessToken: "test-access",
        tokenType: "Bearer",
        expiresIn: 900,
      }),
    ),
  );
}

function signedOut() {
  server.use(
    http.post(REFRESH_URL, () =>
      HttpResponse.json(
        {
          type: "about:blank",
          title: "x",
          status: 401,
          code: "UNAUTHORIZED",
          traceId: "t-1",
        },
        {
          status: 401,
          headers: { "Content-Type": "application/problem+json" },
        },
      ),
    ),
  );
}

function LoginFixture() {
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  return (
    <>
      <Text>Page login</Text>
      <Text>{`reason:${reason ?? "none"}`}</Text>
    </>
  );
}

const routes = {
  _layout: RootLayout,
  "(app)/_layout": AppLayout,
  "(auth)/_layout": AuthLayout,
  "(app)/index": () => <Text>Page oggi</Text>,
  "(app)/calendar": () => <Text>Page calendar</Text>,
  "(app)/layout": () => <Text>Page sala</Text>,
  "(app)/settings/rules": () => <Text>Page regole</Text>,
  "(auth)/login": LoginFixture,
  "(auth)/verify-email": () => <Text>Page verify</Text>,
};

beforeEach(() => tokenStore.clear("logout"));
afterEach(() => tokenStore.clear("logout"));

describe("(app) guard, signed out", () => {
  beforeEach(() => signedOut());

  it("redirects /settings/rules?x=1 to login with next", async () => {
    await renderRouter(routes, { initialUrl: "/settings/rules?x=1" });
    await sessionReady();

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({ next: "/settings/rules?x=1" });
    expect(screen.queryByText("Page regole")).toBeNull();
    expect(screen.queryByTestId("tab-bar")).toBeNull();
    expect(screen.queryByTestId("sidebar")).toBeNull();
  });

  it("redirects / to login with next=/", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    await sessionReady();

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({ next: "/" });
  });

  it("leaves /login alone (no redirect loop, no reason)", async () => {
    await renderRouter(routes, { initialUrl: "/login" });
    await sessionReady();

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
  });

  it("leaves /verify-email reachable", async () => {
    await renderRouter(routes, { initialUrl: "/verify-email" });
    await sessionReady();

    expect(await screen.findByText("Page verify")).toBeTruthy();
    expect(screen).toHavePathname("/verify-email");
  });
});

describe("(auth) guard, signed in", () => {
  beforeEach(() => signedIn());

  it("sends /login?next=/calendar to /calendar", async () => {
    await renderRouter(routes, { initialUrl: "/login?next=/calendar" });
    await sessionReady();

    expect(await screen.findByText("Page calendar")).toBeTruthy();
    expect(screen).toHavePathname("/calendar");
    expect(screen.queryByText("Page login")).toBeNull();
  });

  it("keeps the search of next", async () => {
    await renderRouter(routes, {
      initialUrl: "/login?next=%2Fsettings%2Frules%3Fx%3D1",
    });
    await sessionReady();

    expect(await screen.findByText("Page regole")).toBeTruthy();
    expect(screen).toHavePathname("/settings/rules");
    expect(screen).toHaveSearchParams({ x: "1" });
  });

  it("sends /login without next to /", async () => {
    await renderRouter(routes, { initialUrl: "/login" });
    await sessionReady();

    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(screen).toHavePathname("/");
  });

  it("ignores an unsafe next (//evil.example) and goes to /", async () => {
    await renderRouter(routes, { initialUrl: "/login?next=//evil.example" });
    await sessionReady();

    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(screen).toHavePathname("/");
  });

  it("ignores an absolute URL as next and goes to /", async () => {
    await renderRouter(routes, {
      initialUrl: "/login?next=https%3A%2F%2Fevil.example%2Fcalendar",
    });
    await sessionReady();

    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(screen).toHavePathname("/");
  });

  it("sends /login?next=/login to / (no redirect loop)", async () => {
    await renderRouter(routes, { initialUrl: "/login?next=/login" });
    await sessionReady();

    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(screen).toHavePathname("/");
  });

  it("keeps /verify-email reachable (link from the e-mail)", async () => {
    await renderRouter(routes, { initialUrl: "/verify-email" });
    await sessionReady();

    expect(await screen.findByText("Page verify")).toBeTruthy();
    expect(screen).toHavePathname("/verify-email");
  });

  it("does not redirect (app) routes", async () => {
    await renderRouter(routes, { initialUrl: "/layout" });
    await sessionReady();

    expect(await screen.findByText("Page sala")).toBeTruthy();
    expect(screen).toHavePathname("/layout");
  });
});

describe("(app) guard, session ends during use", () => {
  beforeEach(() => signedIn());

  it.each(["expired", "reused"] as const)(
    "a refresh 401 (%s) sends the user to login with the current route and reason=expired",
    async (reason) => {
      await renderRouter(routes, { initialUrl: "/settings/rules?x=1" });
      await sessionReady();
      expect(await screen.findByText("Page regole")).toBeTruthy();

      await act(async () => {
        tokenStore.clear(reason);
      });

      expect(await screen.findByText("Page login")).toBeTruthy();
      expect(screen).toHavePathname("/login");
      expect(screen).toHaveSearchParams({
        next: "/settings/rules?x=1",
        reason: "expired",
      });
    },
  );

  it("a logout goes to plain /login: no next, no reason", async () => {
    await renderRouter(routes, { initialUrl: "/layout" });
    await sessionReady();
    expect(await screen.findByText("Page sala")).toBeTruthy();

    await act(async () => {
      tokenStore.clear("logout");
    });

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
    expect(screen.getByText("reason:none")).toBeTruthy();
  });

  it("a remote sign-out keeps next and adds no reason", async () => {
    await renderRouter(routes, { initialUrl: "/layout" });
    await sessionReady();
    expect(await screen.findByText("Page sala")).toBeTruthy();

    await act(async () => {
      tokenStore.clear("remote");
    });

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({ next: "/layout" });
    expect(screen.getByText("reason:none")).toBeTruthy();
  });
});
