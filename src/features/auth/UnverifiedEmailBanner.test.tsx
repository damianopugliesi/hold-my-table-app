/**
 * Task 02-07: UnverifiedEmailBanner (docs/spec.md screen 3; mounted in the shell by task 02-08).
 * Rendered with the real RootLayout (ThemeProvider, i18n, QueryClient, SessionProvider) at "/",
 * signed in (the refresh handler answers 200), `GET /me` answered by MSW.
 *
 * Contract of `src/features/auth/UnverifiedEmailBanner.tsx`:
 *  - named export `UnverifiedEmailBanner`, no props. Reads the user with `useMe()` (./useMe).
 *  - Renders NOTHING (no `unverified-email-banner` testID, no text) while `/me` is loading, when
 *    it failed, and when `me.emailVerified` is true.
 *  - With `emailVerified: false`: container `testID="unverified-email-banner"`, text
 *    `banner.title` ("Verifica il tuo indirizzo e-mail") and `banner.body`, a button named
 *    `banner.resend` (touch target >= sizes.touchTarget). Pressing it posts
 *    `POST /auth/verify-email/resend` with `{ email: me.email }` (exactly the e-mail of /me).
 *  - Confirmation: `banner.resent` inside `testID="unverified-banner-confirmation"`, an ALWAYS
 *    mounted container (while the banner shows) with `accessibilityLiveRegion="polite"`, empty
 *    before success.
 *  - 429 `Retry-After: N`: alert `testID="unverified-banner-error"` (role alert) with
 *    `banner.errors.rateLimited` ({ seconds: N }), stable text; separate non-live
 *    `testID="unverified-banner-cooldown"` with `banner.cooldown` ({ seconds }); the button is
 *    disabled until the wait elapses.
 *  - Network error -> the same alert testID with `banner.errors.offline`; other failures ->
 *    `banner.errors.generic`. The button stays usable.
 *  - Sync double-press guard: two presses in the same tick send exactly one request.
 */
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { HttpResponse, http } from "msw";
import { StyleSheet } from "react-native";

import { i18n, setLanguage } from "@/i18n";
import { server } from "@/test/server";
import { mockRefreshSignedIn, sessionReady } from "@/test/sessionHandlers";
import { sizes } from "@/theme";

import RootLayout from "../../../app/_layout";
import enAuth from "../../i18n/locales/en/auth.json";
import itAuth from "../../i18n/locales/it/auth.json";
import { tokenStore } from "./tokenStore";
import { UnverifiedEmailBanner } from "./UnverifiedEmailBanner";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const ME_URL = "http://localhost:8080/api/v1/manager/me";
const RESEND_URL =
  "http://localhost:8080/api/v1/manager/auth/verify-email/resend";
const ME_EMAIL = "Owner@Example.test";

const translate = i18n.t as unknown as (
  key: string,
  options?: Record<string, unknown>,
) => string;
const t = (key: string, options?: Record<string, unknown>) =>
  translate(`auth:${key}`, options);

const routes = { _layout: RootLayout, index: UnverifiedEmailBanner };

function me(emailVerified: boolean) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    email: ME_EMAIL,
    fullName: "Matteo Rossi",
    locale: "it",
    emailVerified,
    memberships: [],
  };
}
function mockMe(emailVerified: boolean, resolver?: () => Promise<Response>) {
  server.use(
    http.get(ME_URL, resolver ?? (() => HttpResponse.json(me(emailVerified)))),
  );
}
function problem(status: number, code: string, headers: object = {}) {
  return HttpResponse.json(
    { type: "about:blank", title: code, status, code, traceId: "t-1" },
    {
      status,
      headers: { "Content-Type": "application/problem+json", ...headers },
    },
  );
}
const accepted = () => HttpResponse.json({ message: "ok" }, { status: 202 });
type Body = Record<string, unknown>;
function mockResend(
  resolver: () => Response | Promise<Response> = accepted,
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

async function openBanner() {
  mockRefreshSignedIn();
  await renderRouter(routes, { initialUrl: "/" });
  await sessionReady();
}
async function openUnverified() {
  mockMe(false);
  await openBanner();
  await screen.findByTestId("unverified-email-banner");
}
const resendButton = () =>
  screen.getByRole("button", { name: t("banner.resend") });
const region = () => screen.getByTestId("unverified-banner-confirmation");
const isDisabled = (el: { props: { accessibilityState?: unknown } }) =>
  (el.props.accessibilityState as { disabled?: boolean } | undefined)
    ?.disabled === true;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 100; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  });

beforeEach(() => tokenStore.clear("logout"));
afterEach(async () => {
  tokenStore.clear("logout");
  await setLanguage("it");
});

describe("UnverifiedEmailBanner strings", () => {
  const keys = [
    "banner.title",
    "banner.body",
    "banner.resend",
    "banner.resent",
    "banner.cooldown",
    "banner.errors.rateLimited",
    "banner.errors.offline",
    "banner.errors.generic",
  ];

  it.each(["it", "en"])("auth.json (%s) has every banner string", (lng) => {
    for (const key of keys) {
      expect(i18n.exists(key, { ns: "auth", lng })).toBe(true);
      expect(
        translate(`auth:${key}`, { lng, seconds: 5, email: "a@b.co" }).trim(),
      ).not.toBe("");
    }
    expect(
      translate("auth:banner.errors.rateLimited", { lng, seconds: 42 }),
    ).toContain("42");
    expect(translate("auth:banner.cooldown", { lng, seconds: 42 })).toContain(
      "42",
    );
  });

  it("it and en have the same banner keys", () => {
    const flat = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" && v !== null
          ? flat(v, `${p}${k}.`)
          : [`${p}${k}`],
      );
    const pick = (o: object) => (o as { banner?: object }).banner ?? {};
    expect(flat(pick(enAuth)).length).toBeGreaterThan(0);
    expect(flat(pick(enAuth)).sort()).toEqual(flat(pick(itAuth)).sort());
  });

  it("the title reads 'Verifica il tuo indirizzo e-mail' in Italian", () => {
    expect(translate("auth:banner.title", { lng: "it" })).toBe(
      "Verifica il tuo indirizzo e-mail",
    );
  });
});

describe("UnverifiedEmailBanner visibility", () => {
  it("renders for emailVerified: false", async () => {
    await openUnverified();

    expect(screen.getByText(t("banner.title"))).toBeTruthy();
    expect(screen.getByText(t("banner.body"))).toBeTruthy();
    expect(resendButton()).toBeTruthy();
    expect(region().props.accessibilityLiveRegion).toBe("polite");
    expect(region().children).toHaveLength(0);
  });

  it("renders nothing for emailVerified: true", async () => {
    let answered = false;
    mockMe(true, async () => {
      answered = true;
      return HttpResponse.json(me(true));
    });
    await openBanner();
    await act(async () => {
      for (let i = 0; i < 50 && !answered; i += 1) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    });
    await settle();

    expect(answered).toBe(true);
    expect(screen.queryByTestId("unverified-email-banner")).toBeNull();
    expect(screen.queryByText(t("banner.title"))).toBeNull();
    expect(screen.queryByTestId("unverified-banner-confirmation")).toBeNull();
  });

  it("renders nothing while /me is loading", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockMe(false, async () => {
      await gate;
      return HttpResponse.json(me(false));
    });
    await openBanner();
    await settle();

    expect(screen.queryByTestId("unverified-email-banner")).toBeNull();
    expect(screen.queryByText(t("banner.title"))).toBeNull();
    release();
    expect(await screen.findByTestId("unverified-email-banner")).toBeTruthy();
  });

  it("renders nothing when /me fails", async () => {
    mockMe(false, async () => problem(500, "INTERNAL_ERROR"));
    await openBanner();
    await settle();

    expect(screen.queryByTestId("unverified-email-banner")).toBeNull();
    expect(screen.queryByText(t("banner.title"))).toBeNull();
  });

  it("has a resend button with a touch target of at least sizes.touchTarget", async () => {
    await openUnverified();
    const s = StyleSheet.flatten(resendButton().props.style as never) as Record<
      string,
      number | undefined
    >;
    expect(Math.max(s.height ?? 0, s.minHeight ?? 0)).toBeGreaterThanOrEqual(
      sizes.touchTarget,
    );
  });
});

describe("UnverifiedEmailBanner resend", () => {
  it("posts { email: me.email } and confirms in the live region", async () => {
    const calls = mockResend();
    await openUnverified();
    expect(screen.queryByText(t("banner.resent"))).toBeNull();

    await fireEvent.press(resendButton());

    expect(await within(region()).findByText(t("banner.resent"))).toBeTruthy();
    expect(calls).toEqual([{ email: ME_EMAIL }]);
    expect(region().props.accessibilityLiveRegion).toBe("polite");
    expect(screen.getByTestId("unverified-email-banner")).toBeTruthy();
  });

  it("disables the button while in flight and sends one request", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockResend(async () => {
      await gate;
      return accepted();
    });
    await openUnverified();

    await fireEvent.press(resendButton());
    expect(isDisabled(resendButton())).toBe(true);
    await fireEvent.press(resendButton());
    release();
    await within(region()).findByText(t("banner.resent"));
    expect(calls).toHaveLength(1);
  });

  it("two presses in the same tick send exactly one request", async () => {
    const calls = mockResend(() => problem(500, "INTERNAL_ERROR"));
    await openUnverified();

    await act(async () => {
      const button = resendButton();
      await Promise.all([fireEvent.press(button), fireEvent.press(button)]);
    });
    await screen.findByTestId("unverified-banner-error");
    await settle();
    expect(calls).toHaveLength(1);
  });

  it("429: stable alert, separate countdown, button disabled for Retry-After then enabled", async () => {
    const calls = mockResend(() =>
      problem(429, "RATE_LIMITED", { "Retry-After": "20" }),
    );
    await openUnverified();
    await fireEvent.press(resendButton());

    const alertText = t("banner.errors.rateLimited", { seconds: 20 });
    const alert = await screen.findByTestId("unverified-banner-error");
    expect(within(alert).getByText(alertText)).toBeTruthy();
    expect(alert.props.accessibilityRole ?? alert.props.role).toBe("alert");
    expect(region().children).toHaveLength(0);
    expect(isDisabled(resendButton())).toBe(true);

    const cooldown = screen.getByTestId("unverified-banner-cooldown");
    expect(
      within(cooldown).getByText(t("banner.cooldown", { seconds: 20 })),
    ).toBeTruthy();
    expect(
      within(alert).queryByTestId("unverified-banner-cooldown"),
    ).toBeNull();
    for (const prop of ["accessibilityRole", "role"]) {
      expect(cooldown.props[prop]).not.toBe("alert");
    }
    expect(["none", undefined]).toContain(
      cooldown.props.accessibilityLiveRegion,
    );

    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(
      within(screen.getByTestId("unverified-banner-error")).getByText(
        alertText,
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("unverified-banner-cooldown")).getByText(
        t("banner.cooldown", { seconds: 15 }),
      ),
    ).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(14_000);
    });
    expect(isDisabled(resendButton())).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(isDisabled(resendButton())).toBe(false);
    expect(screen.queryByTestId("unverified-banner-cooldown")).toBeNull();
    expect(calls).toHaveLength(1);

    mockResend(accepted, calls);
    await fireEvent.press(resendButton());
    await within(region()).findByText(t("banner.resent"));
    expect(calls).toHaveLength(2);
  });

  it("network error: offline message, button usable", async () => {
    mockResend(() => HttpResponse.error());
    await openUnverified();
    await fireEvent.press(resendButton());

    const alert = await screen.findByTestId("unverified-banner-error");
    expect(within(alert).getByText(t("banner.errors.offline"))).toBeTruthy();
    expect(isDisabled(resendButton())).toBe(false);
    expect(region().children).toHaveLength(0);
  });

  it("500: generic message", async () => {
    mockResend(() => problem(500, "INTERNAL_ERROR"));
    await openUnverified();
    await fireEvent.press(resendButton());

    const alert = await screen.findByTestId("unverified-banner-error");
    expect(within(alert).getByText(t("banner.errors.generic"))).toBeTruthy();
    expect(isDisabled(resendButton())).toBe(false);
  });
});
