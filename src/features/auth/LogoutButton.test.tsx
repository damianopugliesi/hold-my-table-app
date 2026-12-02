/**
 * Task 02-08: LogoutButton (docs/spec.md screen 13e; used by AccountFooter and /settings/account).
 *
 * CONTRACT of `src/features/auth/LogoutButton.tsx`
 *  - named export `LogoutButton`, no props. Uses `useLogout()` (./useLogout, see its test).
 *  - A button: role `button`, name = `auth:logout.button` ("Esci"; the visible text is its name, so
 *    no extra accessibilityLabel is needed), touch target >= `sizes.touchTarget` (style `minHeight`
 *    or `height`), theme tokens only.
 *  - Pressing it calls `logout()`: one `POST /auth/logout`, token cleared (reason `logout`), cache
 *    cleared, plain `/login`. A double press in the same tick sends one request.
 *  - While the request is in flight the button is disabled and busy:
 *    `accessibilityState` `{ disabled: true, busy: true }`; it keeps the same name.
 *  - Strings: `auth.json` (it and en) has `logout.button`; it is "Esci" in Italian.
 *
 * Rendered with the real RootLayout (providers) at "/", signed in (refresh handler answers 200).
 */
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { HttpResponse, http } from "msw";
import { StyleSheet, Text } from "react-native";

import { i18n, setLanguage } from "@/i18n";
import { server } from "@/test/server";
import { mockRefreshSignedIn, sessionReady } from "@/test/sessionHandlers";
import { sizes } from "@/theme";

import RootLayout from "../../../app/_layout";
import enAuth from "../../i18n/locales/en/auth.json";
import itAuth from "../../i18n/locales/it/auth.json";
import { LogoutButton } from "./LogoutButton";
import { tokenStore } from "./tokenStore";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const LOGOUT_URL = "http://localhost:8080/api/v1/manager/auth/logout";

const routes = {
  _layout: RootLayout,
  index: LogoutButton,
  login: () => <Text>Page login</Text>,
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

async function open() {
  mockRefreshSignedIn();
  await renderRouter(routes, { initialUrl: "/" });
  await sessionReady();
}

const logoutButton = (name = "Esci") => screen.getByRole("button", { name });
const heightOf = (el: { props: { style?: unknown } }) => {
  const s = StyleSheet.flatten(el.props.style as never) as Record<
    string,
    number | undefined
  >;
  return Math.max(s?.height ?? 0, s?.minHeight ?? 0);
};

beforeEach(() => tokenStore.clear("logout"));
afterEach(async () => {
  tokenStore.clear("logout");
  await setLanguage("it");
});

describe("LogoutButton strings", () => {
  it.each(["it", "en"])("auth.json (%s) has logout.button", (lng) => {
    expect(i18n.exists("logout.button", { ns: "auth", lng })).toBe(true);
  });

  it("is 'Esci' in Italian and a non-empty, different string in English", () => {
    const it = (itAuth as unknown as { logout: { button: string } }).logout
      .button;
    const en = (enAuth as unknown as { logout: { button: string } }).logout
      .button;
    expect(it).toBe("Esci");
    expect(en.length).toBeGreaterThan(0);
    expect(en).not.toBe(it);
  });
});

describe("LogoutButton", () => {
  it("is reachable by role and name, with a touch target of at least sizes.touchTarget", async () => {
    await open();
    expect(heightOf(logoutButton())).toBeGreaterThanOrEqual(sizes.touchTarget);
  });

  it("follows the language", async () => {
    await open();
    await act(async () => {
      await setLanguage("en");
    });
    const en = (enAuth as unknown as { logout: { button: string } }).logout
      .button;
    expect(logoutButton(en)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Esci" })).toBeNull();
  });

  it("posts logout once, clears the token and lands on plain /login", async () => {
    const calls = mockLogout();
    await open();

    await fireEvent.press(logoutButton());

    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(1);
    expect(tokenStore.get()).toBeNull();
    expect(screen).toHavePathname("/login");
    expect(screen).toHaveSearchParams({});
  });

  it("is disabled and busy while the request is in flight, and signs out even if it fails", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockLogout(async () => {
      await gate;
      return HttpResponse.json(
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
      );
    });
    await open();

    await fireEvent.press(logoutButton());
    await act(async () => {
      for (let i = 0; i < 20; i += 1)
        await new Promise((resolve) => setImmediate(resolve));
    });

    const state = logoutButton().props.accessibilityState as {
      disabled?: boolean;
      busy?: boolean;
    };
    expect(state.disabled).toBe(true);
    expect(state.busy).toBe(true);
    expect(screen.queryByText("Page login")).toBeNull();

    release();
    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(1);
    expect(tokenStore.get()).toBeNull();
  });

  it("a second press while the first is in flight is a no-op: one request", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockLogout(async () => {
      await gate;
      return new HttpResponse(null, { status: 204 });
    });
    await open();

    await fireEvent.press(logoutButton());
    await fireEvent.press(logoutButton()); // sequential acts: no overlapping act()
    release();
    await screen.findByText("Page login");

    expect(calls.n).toBe(1);
  });
});

describe("test helper self-check", () => {
  it("heightOf reads minHeight and height, and 0 when neither is set", () => {
    expect(heightOf({ props: { style: [{ minHeight: 44 }] } })).toBe(44);
    expect(heightOf({ props: { style: { height: 30 } } })).toBe(30);
    expect(heightOf({ props: { style: { padding: 4 } } })).toBe(0);
    expect(heightOf({ props: {} })).toBe(0);
  });
});
