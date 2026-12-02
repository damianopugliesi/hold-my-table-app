/**
 * Task 02-05: LoginScreen, useLogin and the login route (docs/spec.md screen 1,
 * docs/architecture.md Error handling).
 *
 * Everything is rendered through expo-router's `renderRouter` with the real RootLayout
 * (ThemeProvider, i18n, QueryClient, SessionProvider, SessionGate) and the real (app) / (auth)
 * layouts, so navigation and the session are the real ones; only the pages behind the guards are
 * fixtures. Network: MSW (the refresh handler answers 401, the user is signed out).
 *
 * Contract of `src/features/auth/LoginScreen.tsx`:
 *  - named export `LoginScreen`, no props. It reads `next` and `reason` with
 *    `useLocalSearchParams`. `app/(auth)/login.tsx` renders it (one line).
 *  - Fields (found by accessibility label, text from auth.json):
 *      e-mail:   `login.emailLabel`    -> TextInput (value, onChangeText), keyboard e-mail
 *      password: `login.passwordLabel` -> TextInput, `secureTextEntry` true until toggled
 *      toggle:   role button, label `login.showPassword` while hidden and `login.hidePassword`
 *                while visible; pressing it flips `secureTextEntry` on the password input
 *      submit:   role button, name `login.submit`
 *    `submitEditing` (Enter) on the password input submits the form.
 *  - Title: text `login.title` ("Accedi") with `accessibilityRole="header"` (found by role, not
 *    by text, because the submit button may read the same "Accedi").
 *  - `reason=expired` shows the notice `login.expiredNotice` ("Sessione scaduta, accedi di
 *    nuovo"); without it the notice is not rendered.
 *  - No sign-up link and no password-reset link: no text/button named `register.title`
 *    ("Registrati"), "Sign up", or matching /reset|recuper|dimentic|forgot/i.
 *  - Client validation with `loginSchema` (./loginSchema) on submit: no request is sent while
 *    invalid. Field errors are rendered as text inside `testID="login-email-error"` and
 *    `testID="login-password-error"` (each present only while it has an error), text =
 *    `t(issue.message)` (keys `login.errors.*`, see loginSchema.test.ts).
 *  - Submit calls `useLogin()` (./useLogin, a TanStack `useMutation`) -> `POST
 *    /api/v1/manager/auth/login` with JSON body exactly `{ email, password }`.
 *      * 200 TokenResponse: `useSession().signIn(response)`, then navigation to
 *        `safeNext(next)` (default "/"). Session `signedIn` (tokenStore holds the access token).
 *      * 401 with code INVALID_CREDENTIALS: ONE form-level message `login.errors.invalidCredentials`
 *        (role alert, `testID="login-form-error"`), not placed in a field error; password input
 *        cleared, e-mail kept.
 *      * 429 with `Retry-After: N` (seconds): the alert (`login-form-error`, role alert) says ONCE
 *        `login.errors.rateLimited` with `{ seconds: N }` ("Troppi tentativi. Riprova tra circa
 *        {{seconds}} secondi.") and its text NEVER changes while the countdown runs (a live
 *        region that changes every second is noisy for screen readers). The visible countdown is
 *        a separate element `testID="login-cooldown"` with text `login.cooldown` (`{ seconds }`,
 *        e.g. "Riprova tra {{seconds}} s", counting down), NOT an alert and not a live region
 *        (no `accessibilityRole`/`role` alert, no `accessibilityLiveRegion`), and outside the
 *        alert element. Submit is disabled (`accessibilityState.disabled`) until the countdown
 *        ends, then enabled again; the cooldown element goes away. Values are kept. No request
 *        while disabled. Without `Retry-After`, or with one that is not a non-negative integer
 *        ("soon", "-3"), the wait is 30 seconds. Unmounting during the countdown leaves no
 *        timer behind (`jest.getTimerCount()` is 0) and logs no act warning.
 *      * 400 VALIDATION_ERROR with `errors: [{ field, message }]`: for `email` and `password`
 *        the server `message` is shown inside the matching `login-email-error` /
 *        `login-password-error`; values are kept; no form-level message.
 *      * network error (fetch rejects): form-level message `login.errors.offline`; both values
 *        kept; submit enabled again.
 *      * any other failure (e.g. 500, or a 401 whose code is not INVALID_CREDENTIALS such as
 *        UNAUTHORIZED, or a 401 without a Problem body): form-level `login.errors.generic`.
 *      * 400 with `errors[]` only on fields the form does not have: form-level generic.
 *    While the request is in flight submit is disabled (no double submit). Two submissions in the
 *    same tick (Enter twice on the password field, before React re-renders) send exactly ONE
 *    request.
 *  - While a field has an error (client or server) its input has the prop `aria-invalid={true}`
 *    (RNW forwards it to the DOM; RNTL sees it on the host TextInput); when the error clears it
 *    is not true (false or absent). The other input is not invalid.
 *  - Touch targets: submit, toggle and both inputs have height/minHeight >= sizes.touchTarget
 *    (toggle also width/minWidth) in their style.
 *  - auth.json (it AND en) has every key above under `login.`: emailLabel, passwordLabel,
 *    showPassword, hidePassword, submit, expiredNotice, errors.{emailRequired, emailInvalid,
 *    emailTooLong, passwordRequired, passwordTooLong, invalidCredentials, rateLimited (uses
 *    {{seconds}}), offline, generic} and `login.cooldown` (uses {{seconds}}).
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

import { i18n } from "@/i18n";
import { server } from "@/test/server";
import {
  mockMe,
  mockRefreshSignedOut,
  sessionReady,
} from "@/test/sessionHandlers";
import { sizes } from "@/theme";

import AppLayout from "../../../app/(app)/_layout";
import AuthLayout from "../../../app/(auth)/_layout";
import LoginRoute from "../../../app/(auth)/login";
import RootLayout from "../../../app/_layout";
import enAuth from "../../i18n/locales/en/auth.json";
import itAuth from "../../i18n/locales/it/auth.json";
import { LoginScreen } from "./LoginScreen";
import { tokenStore } from "./tokenStore";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const LOGIN_URL = "http://localhost:8080/api/v1/manager/auth/login";
const EMAIL = "manager@example.test";
const PASSWORD = "correct horse battery staple";

// Loosely typed on purpose: the keys do not exist in the typed resources until the task is done.
const translate = i18n.t as unknown as (
  key: string,
  options?: Record<string, unknown>,
) => string;
const t = (key: string, options?: Record<string, unknown>) =>
  translate(`auth:${key}`, options);

const routes = {
  _layout: RootLayout,
  "(app)/_layout": AppLayout,
  "(auth)/_layout": AuthLayout,
  "(app)/index": () => <Text>Page oggi</Text>,
  "(app)/settings/rules": () => <Text>Page regole</Text>,
  "(auth)/login": LoginRoute,
};

function problem(status: number, code: string, extra: object = {}) {
  return HttpResponse.json(
    {
      type: "about:blank",
      title: code,
      status,
      code,
      traceId: "t-1",
      ...extra,
    },
    {
      status,
      headers: {
        "Content-Type": "application/problem+json",
        ...(extra as { headers?: Record<string, string> }).headers,
      },
    },
  );
}

type LoginBody = { email?: string; password?: string };

/** Registers a login handler; `calls` collects the JSON bodies it receives. */
function mockLogin(
  resolver: () => Response | Promise<Response>,
  calls: LoginBody[] = [],
): LoginBody[] {
  server.use(
    http.post(LOGIN_URL, async ({ request }) => {
      calls.push((await request.json()) as LoginBody);
      return resolver();
    }),
  );
  return calls;
}

function tokens() {
  return HttpResponse.json({
    accessToken: "login-access",
    tokenType: "Bearer",
    expiresIn: 900,
  });
}

async function openLogin(url = "/login") {
  mockRefreshSignedOut();
  await renderRouter(routes, { initialUrl: url });
  await sessionReady();
  await screen.findByLabelText(t("login.emailLabel"));
}

const emailInput = () => screen.getByLabelText(t("login.emailLabel"));
const passwordInput = () => screen.getByLabelText(t("login.passwordLabel"));
const submitButton = () =>
  screen.getByRole("button", { name: t("login.submit") });

async function fill(email = EMAIL, password = PASSWORD) {
  await fireEvent.changeText(emailInput(), email);
  await fireEvent.changeText(passwordInput(), password);
}

async function submit() {
  await fireEvent.press(submitButton());
}

const isDisabled = (el: { props: { accessibilityState?: unknown } }) =>
  (el.props.accessibilityState as { disabled?: boolean } | undefined)
    ?.disabled === true;

beforeEach(() => {
  tokenStore.clear("logout");
  mockMe(); // after login the (app) shell reads /me
});
afterEach(() => tokenStore.clear("logout"));

describe("LoginScreen content", () => {
  it("is exported and the login route renders it (title Accedi)", async () => {
    expect(typeof LoginScreen).toBe("function");
    await openLogin();

    expect(screen.getByRole("header", { name: t("login.title") })).toBeTruthy();
    expect(emailInput()).toBeTruthy();
    expect(passwordInput()).toBeTruthy();
    expect(submitButton()).toBeTruthy();
  });

  it("has no sign-up link and no password-reset link", async () => {
    await openLogin();

    expect(screen.queryByText(itAuth.register.title)).toBeNull();
    expect(screen.queryByText(enAuth.register.title)).toBeNull();
    expect(screen.queryByText(/registrati|sign up/i)).toBeNull();
    expect(screen.queryByText(/reset|recuper|dimentic|forgot/i)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(2); // toggle + submit
  });

  it("shows the expired-session notice only with reason=expired", async () => {
    await openLogin("/login?next=%2Fsettings%2Frules&reason=expired");
    expect(screen.getByText(t("login.expiredNotice"))).toBeTruthy();
    expect(t("login.expiredNotice")).toMatch(/^Sessione scaduta/);
  });

  it("shows no notice without reason", async () => {
    await openLogin("/login");
    expect(screen.queryByText(t("login.expiredNotice"))).toBeNull();
  });

  it("hides the password by default and the toggle shows and hides it", async () => {
    await openLogin();
    expect(passwordInput().props.secureTextEntry).toBe(true);

    await fireEvent.press(
      screen.getByRole("button", { name: t("login.showPassword") }),
    );
    expect(passwordInput().props.secureTextEntry).toBe(false);
    expect(
      screen.queryByRole("button", { name: t("login.showPassword") }),
    ).toBeNull();

    await fireEvent.press(
      screen.getByRole("button", { name: t("login.hidePassword") }),
    );
    expect(passwordInput().props.secureTextEntry).toBe(true);
  });

  it("keeps what was typed when the password is toggled", async () => {
    await openLogin();
    await fill();
    await fireEvent.press(
      screen.getByRole("button", { name: t("login.showPassword") }),
    );
    expect(passwordInput().props.value).toBe(PASSWORD);
    expect(emailInput().props.value).toBe(EMAIL);
  });

  it("has touch targets of at least sizes.touchTarget", async () => {
    await openLogin();
    const min = sizes.touchTarget;
    const dims = (el: { props: { style?: unknown } }) => {
      const s = StyleSheet.flatten(el.props.style as never) as Record<
        string,
        number | undefined
      >;
      return {
        h: Math.max(s.height ?? 0, s.minHeight ?? 0),
        w: Math.max(s.width ?? 0, s.minWidth ?? 0),
      };
    };

    expect(dims(submitButton()).h).toBeGreaterThanOrEqual(min);
    expect(dims(emailInput()).h).toBeGreaterThanOrEqual(min);
    expect(dims(passwordInput()).h).toBeGreaterThanOrEqual(min);
    const toggle = screen.getByRole("button", {
      name: t("login.showPassword"),
    });
    expect(dims(toggle).h).toBeGreaterThanOrEqual(min);
    expect(dims(toggle).w).toBeGreaterThanOrEqual(min);
  });
});

describe("LoginScreen strings", () => {
  const keys = [
    "login.title",
    "login.emailLabel",
    "login.passwordLabel",
    "login.showPassword",
    "login.hidePassword",
    "login.submit",
    "login.expiredNotice",
    "login.errors.emailRequired",
    "login.errors.emailInvalid",
    "login.errors.emailTooLong",
    "login.errors.passwordRequired",
    "login.errors.passwordTooLong",
    "login.errors.invalidCredentials",
    "login.errors.rateLimited",
    "login.errors.offline",
    "login.errors.generic",
    "login.cooldown",
  ];

  it.each(["it", "en"])("auth.json (%s) has every login string", (lng) => {
    for (const key of keys) {
      expect(i18n.exists(key, { ns: "auth", lng })).toBe(true);
      expect(translate(`auth:${key}`, { lng, seconds: 5 }).trim()).not.toBe("");
    }
    expect(
      translate("auth:login.errors.rateLimited", { lng, seconds: 42 }),
    ).toContain("42");
    expect(translate("auth:login.cooldown", { lng, seconds: 42 })).toContain(
      "42",
    );
  });

  it("it and en have the same login keys", () => {
    const flat = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" && v !== null
          ? flat(v, `${p}${k}.`)
          : [`${p}${k}`],
      );
    expect(flat(enAuth.login).sort()).toEqual(flat(itAuth.login).sort());
  });
});

describe("LoginScreen submit, success", () => {
  it("posts { email, password } and lands on / without next", async () => {
    const calls = mockLogin(tokens);
    await openLogin();
    await fill();
    await submit();

    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(screen).toHavePathname("/");
    expect(calls).toEqual([{ email: EMAIL, password: PASSWORD }]);
    expect(tokenStore.get()).toBe("login-access");
  });

  it("lands on next, with its search", async () => {
    mockLogin(tokens);
    await openLogin("/login?next=%2Fsettings%2Frules%3Fx%3D1");
    await fill();
    await submit();

    expect(await screen.findByText("Page regole")).toBeTruthy();
    expect(screen).toHavePathname("/settings/rules");
    expect(screen).toHaveSearchParams({ x: "1" });
    expect(tokenStore.get()).toBe("login-access");
  });

  it("ignores an unsafe next and lands on /", async () => {
    mockLogin(tokens);
    await openLogin("/login?next=%2F%2Fevil.example");
    await fill();
    await submit();

    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(screen).toHavePathname("/");
  });

  it("submits with Enter from the password field", async () => {
    const calls = mockLogin(tokens);
    await openLogin();
    await fill();
    await fireEvent(passwordInput(), "submitEditing");

    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(calls).toHaveLength(1);
  });

  it("disables submit while the request is in flight (no double submit)", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockLogin(async () => {
      await gate;
      return tokens();
    });
    await openLogin();
    await fill();
    await submit();

    expect(isDisabled(submitButton())).toBe(true);
    await submit();
    await fireEvent(passwordInput(), "submitEditing");
    release();
    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(calls).toHaveLength(1);
  });
});

describe("LoginScreen submit, errors", () => {
  it("401 INVALID_CREDENTIALS: one form-level message, password cleared, e-mail kept", async () => {
    mockLogin(() => problem(401, "INVALID_CREDENTIALS"));
    await openLogin();
    await fill();
    await submit();

    const message = await screen.findByText(
      t("login.errors.invalidCredentials"),
    );
    expect(message).toBeTruthy();
    expect(
      screen.getAllByText(t("login.errors.invalidCredentials")),
    ).toHaveLength(1);
    expect(
      within(screen.getByTestId("login-form-error")).getByText(
        t("login.errors.invalidCredentials"),
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("login-email-error")).toBeNull();
    expect(screen.queryByTestId("login-password-error")).toBeNull();
    expect(passwordInput().props.value ?? "").toBe("");
    expect(emailInput().props.value).toBe(EMAIL);
    expect(isDisabled(submitButton())).toBe(false);
    expect(screen).toHavePathname("/login");
    expect(tokenStore.get()).toBeNull();
  });

  it("the invalid-credentials message does not say which field is wrong", () => {
    for (const lng of ["it", "en"]) {
      const text = translate("auth:login.errors.invalidCredentials", { lng });
      // It may name both ("e-mail o password"), never only one of them.
      const mentionsEmail = /e-?mail/i.test(text);
      const mentionsPassword = /password/i.test(text);
      expect(mentionsEmail).toBe(mentionsPassword);
    }
  });

  it("clears the message when the user edits a field after a 401", async () => {
    mockLogin(() => problem(401, "INVALID_CREDENTIALS"));
    await openLogin();
    await fill();
    await submit();
    await screen.findByText(t("login.errors.invalidCredentials"));

    await fireEvent.changeText(passwordInput(), "x");
    expect(screen.queryByText(t("login.errors.invalidCredentials"))).toBeNull();
  });

  it("400 with errors[]: messages on the matching fields", async () => {
    mockLogin(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [
          { field: "email", message: "must be a well-formed email address" },
          { field: "password", message: "size must be at most 128" },
        ],
      }),
    );
    await openLogin();
    await fill();
    await submit();

    const emailError = await screen.findByTestId("login-email-error");
    expect(
      within(emailError).getByText("must be a well-formed email address"),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("login-password-error")).getByText(
        "size must be at most 128",
      ),
    ).toBeTruthy();
    expect(
      within(emailError).queryByText("size must be at most 128"),
    ).toBeNull();
    expect(screen.queryByTestId("login-form-error")).toBeNull();
    expect(emailInput().props.value).toBe(EMAIL);
    expect(passwordInput().props.value).toBe(PASSWORD);
  });

  it("400 with an error only on the e-mail leaves the password field clean", async () => {
    mockLogin(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "email", message: "bad e-mail" }],
      }),
    );
    await openLogin();
    await fill();
    await submit();

    await within(await screen.findByTestId("login-email-error")).findByText(
      "bad e-mail",
    );
    expect(screen.queryByTestId("login-password-error")).toBeNull();
  });

  it("network error: offline message, values kept, can retry", async () => {
    const calls = mockLogin(() => HttpResponse.error());
    await openLogin();
    await fill();
    await submit();

    expect(await screen.findByText(t("login.errors.offline"))).toBeTruthy();
    expect(emailInput().props.value).toBe(EMAIL);
    expect(passwordInput().props.value).toBe(PASSWORD);
    expect(isDisabled(submitButton())).toBe(false);
    expect(calls).toHaveLength(1);
    expect(screen).toHavePathname("/login");
  });

  it("500: generic message, values kept", async () => {
    mockLogin(() => problem(500, "INTERNAL_ERROR"));
    await openLogin();
    await fill();
    await submit();

    expect(await screen.findByText(t("login.errors.generic"))).toBeTruthy();
    expect(emailInput().props.value).toBe(EMAIL);
    expect(passwordInput().props.value).toBe(PASSWORD);
  });

  it("429: stable alert, separate countdown, submit disabled until it elapses", async () => {
    const calls = mockLogin(() =>
      problem(429, "RATE_LIMITED", { headers: { "Retry-After": "30" } }),
    );
    await openLogin();
    await fill();
    await submit();

    const alertText = t("login.errors.rateLimited", { seconds: 30 });
    const alert = await screen.findByTestId("login-form-error");
    expect(within(alert).getByText(alertText)).toBeTruthy();
    expect(screen.getAllByText(alertText)).toHaveLength(1);
    expect(isDisabled(submitButton())).toBe(true);
    expect(emailInput().props.value).toBe(EMAIL);
    expect(passwordInput().props.value).toBe(PASSWORD);

    // The countdown is a separate element, not inside the alert and not a live region.
    const cooldown = screen.getByTestId("login-cooldown");
    expect(
      within(cooldown).getByText(t("login.cooldown", { seconds: 30 })),
    ).toBeTruthy();
    expect(within(alert).queryByTestId("login-cooldown")).toBeNull();
    for (const prop of ["accessibilityRole", "role"]) {
      expect(cooldown.props[prop]).not.toBe("alert");
    }
    expect(["none", undefined]).toContain(
      cooldown.props.accessibilityLiveRegion,
    );

    // Pressing or pressing Enter while waiting sends nothing.
    await submit();
    await fireEvent(passwordInput(), "submitEditing");

    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    // The alert text did not change; only the countdown did.
    expect(
      within(screen.getByTestId("login-form-error")).getByText(alertText),
    ).toBeTruthy();
    expect(
      screen.queryByText(t("login.errors.rateLimited", { seconds: 25 })),
    ).toBeNull();
    expect(
      within(screen.getByTestId("login-cooldown")).getByText(
        t("login.cooldown", { seconds: 25 }),
      ),
    ).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(24_000);
    });
    expect(isDisabled(submitButton())).toBe(true);
    expect(
      within(screen.getByTestId("login-form-error")).getByText(alertText),
    ).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(isDisabled(submitButton())).toBe(false);
    expect(screen.queryByTestId("login-cooldown")).toBeNull();
    expect(calls).toHaveLength(1);

    // And it works again afterwards.
    mockLogin(tokens, calls);
    await submit();
    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(calls).toHaveLength(2);
  });

  it.each([
    ["no Retry-After", undefined],
    ["a non-numeric Retry-After", "soon"],
    ["a negative Retry-After", "-3"],
  ])("429 with %s waits 30 seconds", async (_name, header) => {
    mockLogin(() =>
      problem(
        429,
        "RATE_LIMITED",
        header === undefined ? {} : { headers: { "Retry-After": header } },
      ),
    );
    await openLogin();
    await fill();
    await submit();

    await screen.findByTestId("login-form-error");
    expect(isDisabled(submitButton())).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(29_000);
    });
    expect(isDisabled(submitButton())).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(isDisabled(submitButton())).toBe(false);
  });

  it("unmounting during the 429 countdown leaves no timer and no act warning", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockLogin(() =>
      problem(429, "RATE_LIMITED", { headers: { "Retry-After": "30" } }),
    );
    await openLogin();
    await fill();
    await submit();
    await screen.findByTestId("login-cooldown");

    await screen.unmount();
    // Past the 5 minutes react-query keeps a finished mutation (its own gc timer): whatever is
    // still scheduled after that is a leak of the screen (the countdown interval).
    await act(async () => {
      jest.advanceTimersByTime(10 * 60_000);
    });

    expect(jest.getTimerCount()).toBe(0);
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it.each([
    ["UNAUTHORIZED", () => problem(401, "UNAUTHORIZED")],
    [
      "no Problem body",
      () =>
        new HttpResponse("nope", {
          status: 401,
          headers: { "Content-Type": "text/plain" },
        }),
    ],
  ])(
    "401 with %s is a generic failure, not wrong credentials",
    async (_name, answer) => {
      mockLogin(answer);
      await openLogin();
      await fill();
      await submit();

      expect(await screen.findByText(t("login.errors.generic"))).toBeTruthy();
      expect(
        screen.queryByText(t("login.errors.invalidCredentials")),
      ).toBeNull();
      expect(emailInput().props.value).toBe(EMAIL);
      expect(passwordInput().props.value).toBe(PASSWORD);
    },
  );

  it("400 with errors[] only on unknown fields shows the generic form message", async () => {
    mockLogin(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "tenantId", message: "unexpected" }],
      }),
    );
    await openLogin();
    await fill();
    await submit();

    expect(await screen.findByText(t("login.errors.generic"))).toBeTruthy();
    expect(screen.queryByTestId("login-email-error")).toBeNull();
    expect(screen.queryByTestId("login-password-error")).toBeNull();
  });

  it("two submissions in the same tick send exactly one request", async () => {
    // A failing answer on purpose: a wrongly sent second request must not sign in twice.
    const calls = mockLogin(() => problem(500, "INTERNAL_ERROR"));
    await openLogin();
    await fill();

    // Two Enter presses in the same tick, inside one act (overlapping fireEvent calls would
    // break React's act environment for the following tests). The real handler runs twice
    // before React can re-render the disabled state.
    await act(async () => {
      const onSubmit = passwordInput().props.onSubmitEditing as () => void;
      onSubmit();
      onSubmit();
    });

    expect(await screen.findByText(t("login.errors.generic"))).toBeTruthy();
    // Give a (wrongly sent) second request time to arrive and be answered.
    await act(async () => {
      for (let i = 0; i < 100; i += 1) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    });
    expect(calls).toHaveLength(1);
  });
});

describe("LoginScreen aria-invalid", () => {
  const invalid = (el: { props: Record<string, unknown> }) =>
    el.props["aria-invalid"] === true;

  it("marks the field with a client error and clears it when the field is fixed", async () => {
    mockLogin(tokens);
    await openLogin();
    expect(invalid(emailInput())).toBe(false);
    expect(invalid(passwordInput())).toBe(false);

    await fill("not-an-email", PASSWORD);
    await submit();
    await screen.findByTestId("login-email-error");
    expect(invalid(emailInput())).toBe(true);
    expect(invalid(passwordInput())).toBe(false);

    await fill(EMAIL, PASSWORD);
    await submit();
    await screen.findByText("Page oggi");
  });

  it("marks the field with a server error and clears it when the user edits it", async () => {
    mockLogin(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "password", message: "size must be at most 128" }],
      }),
    );
    await openLogin();
    await fill();
    await submit();

    await screen.findByTestId("login-password-error");
    expect(invalid(passwordInput())).toBe(true);
    expect(invalid(emailInput())).toBe(false);

    await fireEvent.changeText(passwordInput(), "other");
    expect(screen.queryByTestId("login-password-error")).toBeNull();
    expect(invalid(passwordInput())).toBe(false);
  });
});

describe("LoginScreen client validation", () => {
  async function expectNoRequest(setup: () => Promise<void>) {
    const calls = mockLogin(tokens);
    await openLogin();
    await setup();
    await submit();
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
    expect(calls).toEqual([]);
    expect(screen).toHavePathname("/login");
  }

  it("empty form: both field errors, no request", async () => {
    await expectNoRequest(async () => {});
    expect(
      within(screen.getByTestId("login-email-error")).getByText(
        t("login.errors.emailRequired"),
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("login-password-error")).getByText(
        t("login.errors.passwordRequired"),
      ),
    ).toBeTruthy();
  });

  it("malformed e-mail: emailInvalid, no request", async () => {
    await expectNoRequest(() => fill("not-an-email", PASSWORD));
    expect(
      within(screen.getByTestId("login-email-error")).getByText(
        t("login.errors.emailInvalid"),
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("login-password-error")).toBeNull();
  });

  it("empty password: passwordRequired, no request", async () => {
    await expectNoRequest(() => fill(EMAIL, ""));
    expect(
      within(screen.getByTestId("login-password-error")).getByText(
        t("login.errors.passwordRequired"),
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("login-email-error")).toBeNull();
  });

  it("Enter on the password field validates too", async () => {
    const calls = mockLogin(tokens);
    await openLogin();
    await fireEvent(passwordInput(), "submitEditing");

    expect(await screen.findByTestId("login-email-error")).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it("a fixed form can then be submitted", async () => {
    const calls = mockLogin(tokens);
    await openLogin();
    await fill("bad", "");
    await submit();
    await screen.findByTestId("login-email-error");

    await fill(EMAIL, PASSWORD);
    await submit();

    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(calls).toEqual([{ email: EMAIL, password: PASSWORD }]);
  });
});
