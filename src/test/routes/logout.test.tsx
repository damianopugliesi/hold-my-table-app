/**
 * Task 02-08: logout and the e-mail banner in the (app) shell, through the real layouts.
 *
 * Contract:
 *  - `app/(app)/_layout.tsx` passes `<AccountFooter/>` as `sidebarFooter` to `AppShell` and renders
 *    `<UnverifiedEmailBanner/>` above the content, inside `testID="app-shell-content"`, in both
 *    layouts. The banner shows for `/me` `emailVerified: false` and not for `true`.
 *  - Expanded (>= 1024): the sidebar contains `testID="account-footer"` with the user's e-mail
 *    (`testID="account-footer-email"`, hidden while /me loads) and the "Esci" button (role button).
 *    Compact: no sidebar, no footer; the tab bar has no "Esci".
 *  - `app/(app)/settings/account.tsx` keeps the "Account" header and renders `<LogoutButton/>`
 *    (so compact users can sign out). In the expanded layout the page may show it too.
 *  - Pressing "Esci" (either one) posts `POST /auth/logout` once and leaves the user on plain
 *    `/login` (no `next`, no `reason`), with no shell. Also when the API fails.
 *
 * `/settings/account` is the REAL route file; the other (app) pages are fixtures. The login
 * fixture prints `reason:<value|none>`.
 */
import { useLocalSearchParams } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { HttpResponse, http } from "msw";
import { Dimensions, StyleSheet, Text } from "react-native";

import { tokenStore } from "@/features/auth/tokenStore";
import { server } from "@/test/server";
import {
  mockMe,
  mockRefreshSignedIn,
  sessionReady,
} from "@/test/sessionHandlers";
import { sizes } from "@/theme";

import AccountRoute from "../../../app/(app)/settings/account";
import AppLayout from "../../../app/(app)/_layout";
import AuthLayout from "../../../app/(auth)/_layout";
import RootLayout from "../../../app/_layout";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const LOGOUT_URL = "http://localhost:8080/api/v1/manager/auth/logout";
const ME_URL = "http://localhost:8080/api/v1/manager/me";
const EMAIL = "owner@example.test";

async function setWidth(width: number) {
  await act(async () => {
    Dimensions.set({
      window: { width, height: 800, scale: 1, fontScale: 1 },
      screen: { width, height: 800, scale: 1, fontScale: 1 },
    });
  });
}

function LoginFixture() {
  const { reason, next } = useLocalSearchParams<{
    reason?: string;
    next?: string;
  }>();
  return (
    <>
      <Text>Page login</Text>
      <Text>{`reason:${reason ?? "none"} next:${next ?? "none"}`}</Text>
    </>
  );
}

const routes = {
  _layout: RootLayout,
  "(app)/_layout": AppLayout,
  "(auth)/_layout": AuthLayout,
  "(app)/index": () => <Text>Page oggi</Text>,
  "(app)/settings/account": AccountRoute,
  "(auth)/login": LoginFixture,
};

function mockLogout(
  resolver: () => Response | Promise<Response> = () =>
    new HttpResponse(null, { status: 204 }),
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

async function open(url: string) {
  mockRefreshSignedIn();
  await renderRouter(routes, { initialUrl: url });
  await sessionReady();
}

const settle = () =>
  act(async () => {
    for (let i = 0; i < 50; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  });

const heightOf = (el: { props: { style?: unknown } }) => {
  const s = StyleSheet.flatten(el.props.style as never) as Record<
    string,
    number | undefined
  >;
  return Math.max(s?.height ?? 0, s?.minHeight ?? 0);
};

beforeEach(() => {
  tokenStore.clear("logout");
  mockMe(true, EMAIL);
});
afterEach(() => tokenStore.clear("logout"));

describe("expanded layout (1280)", () => {
  beforeEach(async () => {
    await setWidth(1280);
  });

  it("shows the user's e-mail and Esci in the sidebar footer", async () => {
    await open("/");
    const sidebar = screen.getByTestId("sidebar");

    expect(await within(sidebar).findByText(EMAIL)).toBeTruthy();
    const footer = within(sidebar).getByTestId("account-footer");
    expect(within(footer).getByTestId("account-footer-email")).toBeTruthy();
    const logout = within(footer).getByRole("button", { name: "Esci" });
    expect(heightOf(logout)).toBeGreaterThanOrEqual(sizes.touchTarget);
    expect(screen.getAllByRole("button", { name: "Esci" })).toHaveLength(1);
  });

  it("hides the e-mail while /me loads, Esci is already there", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(ME_URL, async () => {
        await gate;
        return HttpResponse.json({
          id: "11111111-1111-4111-8111-111111111111",
          email: EMAIL,
          locale: "it",
          emailVerified: true,
          memberships: [],
        });
      }),
    );
    await open("/");
    await settle();

    expect(screen.queryByText(EMAIL)).toBeNull();
    expect(screen.getByRole("button", { name: "Esci" })).toBeTruthy();
    release();
    expect(await screen.findByText(EMAIL)).toBeTruthy();
  });

  it("Esci in the footer posts logout once and lands on plain /login without the shell", async () => {
    const calls = mockLogout();
    await open("/");
    await screen.findByText(EMAIL);

    await fireEvent.press(screen.getByRole("button", { name: "Esci" }));

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(1);
    expect(tokenStore.get()).toBeNull();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
    expect(screen.getByText("reason:none next:none")).toBeTruthy();
    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(screen.queryByText(EMAIL)).toBeNull();
  });

  it("Esci signs out even when the API answers 500", async () => {
    mockLogout(() =>
      HttpResponse.json(
        {
          type: "about:blank",
          title: "x",
          status: 500,
          code: "INTERNAL_ERROR",
          traceId: "t",
        },
        {
          status: 500,
          headers: { "Content-Type": "application/problem+json" },
        },
      ),
    );
    await open("/");
    await screen.findByText(EMAIL);

    await fireEvent.press(screen.getByRole("button", { name: "Esci" }));

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
    expect(tokenStore.get()).toBeNull();
  });

  it("signs out from /settings/account to plain /login (no next)", async () => {
    mockLogout();
    await open("/settings/account");
    const sidebar = screen.getByTestId("sidebar");
    await within(sidebar).findByText(EMAIL);

    await fireEvent.press(
      within(sidebar).getByRole("button", { name: "Esci" }),
    );

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
  });
});

describe("compact layout (390)", () => {
  beforeEach(async () => {
    await setWidth(390);
  });

  it("has no sidebar footer and no Esci on the home screen", async () => {
    await open("/");
    await screen.findByText("Page oggi");
    await settle();

    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(screen.queryByTestId("account-footer")).toBeNull();
    expect(screen.queryByRole("button", { name: "Esci" })).toBeNull();
  });

  it("shows Account with the Esci button, reachable by role with a 44 pt target", async () => {
    await open("/settings/account");

    expect(screen.getByRole("header", { name: "Account" })).toBeTruthy();
    const content = screen.getByTestId("app-shell-content");
    const logout = within(content).getByRole("button", { name: "Esci" });
    expect(heightOf(logout)).toBeGreaterThanOrEqual(sizes.touchTarget);
    expect(screen.queryByTestId("account-footer")).toBeNull();
  });

  it("Esci on Account posts logout once and lands on plain /login", async () => {
    const calls = mockLogout();
    await open("/settings/account");

    await fireEvent.press(screen.getByRole("button", { name: "Esci" }));

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(1);
    expect(tokenStore.get()).toBeNull();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
    expect(screen.getByText("reason:none next:none")).toBeTruthy();
    expect(screen.queryByTestId("tab-bar")).toBeNull();
  });

  it("Esci on Account still signs out on a network error", async () => {
    mockLogout(() => HttpResponse.error());
    await open("/settings/account");

    await fireEvent.press(screen.getByRole("button", { name: "Esci" }));

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHaveSearchParams({});
    expect(tokenStore.get()).toBeNull();
  });
});

describe.each([
  ["expanded", 1280],
  ["compact", 390],
] as const)("unverified e-mail banner in the %s shell", (_name, width) => {
  beforeEach(async () => {
    await setWidth(width);
  });

  it("appears above the content for an unverified user", async () => {
    mockMe(false, EMAIL);
    await open("/");

    const banner = await screen.findByTestId("unverified-email-banner");
    expect(
      within(screen.getByTestId("app-shell-content")).getByTestId(
        "unverified-email-banner",
      ),
    ).toBe(banner);
    expect(screen.getByText("Page oggi")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Invia di nuovo l'e-mail" }),
    ).toBeTruthy();
  });

  it("is absent for a verified user", async () => {
    mockMe(true, EMAIL);
    await open("/");
    await screen.findByText("Page oggi");
    await settle();

    expect(screen.queryByTestId("unverified-email-banner")).toBeNull();
  });

  it("is gone after logout", async () => {
    mockMe(false, EMAIL);
    mockLogout();
    await open("/settings/account");
    await screen.findByTestId("unverified-email-banner");

    // Expanded /settings/account has two Esci buttons (footer and page): scope to the content.
    await fireEvent.press(
      within(screen.getByTestId("app-shell-content")).getByRole("button", {
        name: "Esci",
      }),
    );

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen.queryByTestId("unverified-email-banner")).toBeNull();
  });
});

describe("second press", () => {
  beforeEach(async () => {
    await setWidth(1280);
  });

  it("a second press on Esci while the first is in flight sends one request", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockLogout(async () => {
      await gate;
      return new HttpResponse(null, { status: 204 });
    });
    await open("/");
    await screen.findByText(EMAIL);
    const button = screen.getByRole("button", { name: "Esci" });

    await fireEvent.press(button);
    await fireEvent.press(button); // sequential acts: no overlapping act()
    release();
    await screen.findByText("Page login");

    expect(calls.n).toBe(1);
  });
});
