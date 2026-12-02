/**
 * Task 02-08: AccountFooter, the content of the sidebar footer slot (docs/architecture.md,
 * Responsive shell; docs/spec.md screen 13e).
 *
 * CONTRACT of `src/features/auth/AccountFooter.tsx`
 *  - named export `AccountFooter`, no props. Reads the user with `useMe()` (./useMe).
 *  - Container `testID="account-footer"`. Always contains `LogoutButton` (role button, name
 *    `auth:logout.button` = "Esci", touch target >= sizes.touchTarget).
 *  - The user's e-mail (`me.email`, shown as is) is a Text with `testID="account-footer-email"`.
 *    It is NOT rendered while `/me` is loading, nor when it failed; it appears when it arrives.
 *  - Pressing "Esci" signs out (see useLogout / LogoutButton tests): one POST, plain `/login`.
 *  - Nothing else is required of the footer (no extra strings).
 *
 * Rendered with the real RootLayout at "/", signed in, `GET /me` answered by MSW.
 */
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { HttpResponse, http } from "msw";
import { StyleSheet, Text } from "react-native";

import { server } from "@/test/server";
import {
  ME_URL,
  meBody,
  mockRefreshSignedIn,
  sessionReady,
} from "@/test/sessionHandlers";
import { sizes } from "@/theme";

import RootLayout from "../../../app/_layout";
import { AccountFooter } from "./AccountFooter";
import { tokenStore } from "./tokenStore";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const LOGOUT_URL = "http://localhost:8080/api/v1/manager/auth/logout";
const EMAIL = "Owner@Example.test";

const routes = {
  _layout: RootLayout,
  index: AccountFooter,
  login: () => <Text>Page login</Text>,
};

const settle = () =>
  act(async () => {
    for (let i = 0; i < 50; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  });

async function open(me: () => Response | Promise<Response>) {
  server.use(http.get(ME_URL, me));
  mockRefreshSignedIn();
  await renderRouter(routes, { initialUrl: "/" });
  await sessionReady();
}

const okMe = () => HttpResponse.json(meBody(true, EMAIL));
const logoutButton = () => screen.getByRole("button", { name: "Esci" });

beforeEach(() => tokenStore.clear("logout"));
afterEach(() => tokenStore.clear("logout"));

describe("AccountFooter", () => {
  it("shows the e-mail from /me and the Esci button", async () => {
    await open(okMe);

    expect(await screen.findByText(EMAIL)).toBeTruthy();
    const footer = screen.getByTestId("account-footer");
    expect(within(footer).getByTestId("account-footer-email")).toBeTruthy();
    expect(within(footer).getByText(EMAIL)).toBeTruthy();
    expect(within(footer).getByRole("button", { name: "Esci" })).toBeTruthy();
  });

  it("hides the e-mail while /me is loading but already offers Esci", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await open(async () => {
      await gate;
      return okMe();
    });
    await settle();

    expect(screen.queryByText(EMAIL)).toBeNull();
    expect(screen.queryByTestId("account-footer-email")).toBeNull();
    expect(logoutButton()).toBeTruthy();

    release();
    expect(await screen.findByText(EMAIL)).toBeTruthy();
  });

  it("shows no e-mail when /me fails, and Esci still works", async () => {
    await open(() =>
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
    await settle();

    expect(screen.queryByTestId("account-footer-email")).toBeNull();
    expect(logoutButton()).toBeTruthy();
  });

  it("has an Esci button with a touch target of at least sizes.touchTarget", async () => {
    await open(okMe);
    await screen.findByText(EMAIL);
    const s = StyleSheet.flatten(logoutButton().props.style as never) as Record<
      string,
      number | undefined
    >;
    expect(Math.max(s?.height ?? 0, s?.minHeight ?? 0)).toBeGreaterThanOrEqual(
      sizes.touchTarget,
    );
  });

  it("signs out with one POST and shows plain /login", async () => {
    const calls = { n: 0 };
    server.use(
      http.post(LOGOUT_URL, () => {
        calls.n += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await open(okMe);
    await screen.findByText(EMAIL);

    await fireEvent.press(logoutButton());

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(1);
    expect(tokenStore.get()).toBeNull();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
  });
});
