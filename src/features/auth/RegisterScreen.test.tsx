/**
 * Task 02-06: RegisterScreen, verificationApi, registerSchema and the register route
 * (docs/spec.md screen 2 and Users: sign-up by direct link only; docs/api-contract/notes.md
 * Authentication). Same approach as LoginScreen.test.tsx: expo-router's `renderRouter` with the
 * real RootLayout and (auth) layout, MSW for the network (the refresh handler answers 401: the
 * user is signed out). There is no stitch design: the layout reuses the login one.
 *
 * Contract of `src/features/auth/RegisterScreen.tsx`:
 *  - named export `RegisterScreen`, no props. `app/(auth)/register.tsx` renders it (one line).
 *    Login must stay without a link to it (LoginScreen.test.tsx).
 *  - Form (labels from auth.json, namespace `auth`, found by accessibility label):
 *      full name        `register.fullNameLabel`        TextInput
 *      e-mail           `register.emailLabel`           TextInput
 *      password         `register.passwordLabel`        TextInput, `secureTextEntry` until toggled
 *      restaurant name  `register.restaurantNameLabel`  TextInput
 *      toggle           role button, label `register.showPassword` / `register.hidePassword`
 *      submit           role button, name `register.submit`
 *    Title: `register.title` with `accessibilityRole="header"`. Enter (`submitEditing`) on the
 *    restaurant name or password input submits.
 *  - Client validation with `registerSchema` (./registerSchema): no request while invalid.
 *    Field errors are text inside `testID="register-fullName-error"`, `register-email-error`,
 *    `register-password-error`, `register-restaurantName-error` (present only while that field
 *    has an error), text = `t(issue.message)` (keys `register.errors.*`, see
 *    registerSchema.test.ts). Server messages that are not i18n keys are shown verbatim.
 *    A field with an error has `aria-invalid={true}` (not true otherwise); editing the field
 *    clears its server error.
 *  - Submit calls `useRegister()` (./verificationApi, a TanStack `useMutation`) ->
 *    `POST /api/v1/manager/auth/register` with JSON body exactly
 *    `{ fullName, email, password, restaurantName, locale }`: e-mail trimmed, password as typed,
 *    `locale` = the active i18n language (`i18n.language`: "it" or "en").
 *      * 201 -> success state (replaces the form; no password field left):
 *          container `testID="register-success"`, a header `register.success.title`, a text
 *          `t("register.success.body", { email })` containing the typed (trimmed) e-mail, a
 *          button named `register.success.resend`, and a link (role link) named
 *          `register.success.loginLink` that goes to /login. The text is the same whether or not
 *          the account existed (the API always answers 201; the app never branches on it).
 *          The e-mail is kept in component state only: the router pathname stays /register and
 *          there are no search params.
 *      * 400 VALIDATION_ERROR `errors: [{ field, message }]`: for fullName, email, password and
 *        restaurantName the server `message` goes in the matching field error; values kept; no
 *        form-level message. `errors[]` only on unknown fields -> form-level generic.
 *      * 429 `Retry-After: N`: alert `testID="register-form-error"` (role alert) with
 *        `register.errors.rateLimited` ({ seconds: N }) whose text NEVER changes during the
 *        countdown; separate non-live `testID="register-cooldown"` with `register.cooldown`
 *        ({ seconds }), outside the alert. Submit disabled (`accessibilityState.disabled`) until
 *        it ends. Missing / non-numeric / negative Retry-After -> 30 seconds. Unmounting leaves
 *        no timer.
 *      * network error -> form-level `register.errors.offline`, values kept, submit enabled.
 *      * any other failure (500, a 4xx that is not 400 / 429) -> form-level
 *        `register.errors.generic`.
 *      * form-level message = role alert `testID="register-form-error"`.
 *    While in flight submit is disabled; two submissions in the same tick send ONE request.
 *  - Resend (success state): press `register.success.resend` ->
 *    `useResendVerification()` -> `POST /api/v1/manager/auth/verify-email/resend` with body
 *    exactly `{ email }` (the trimmed typed e-mail).
 *      * 202 -> text `register.success.resent` ("E-mail inviata") visible.
 *      * 429 `Retry-After: N` -> alert `testID="register-resend-error"` (role alert, stable text
 *        `register.errors.rateLimited` with { seconds: N }), separate non-live
 *        `testID="register-resend-cooldown"` with `register.cooldown`; the resend button is
 *        disabled for N seconds, then enabled again.
 *      * network error -> `register.errors.offline` in `register-resend-error`; other failures
 *        -> `register.errors.generic` there. The button stays usable (enabled).
 *      * While in flight the button is disabled; two presses in the same tick send ONE request.
 *  - Touch targets: submit, toggle, the four inputs, the resend button have height/minHeight >=
 *    sizes.touchTarget in their style (toggle also width/minWidth).
 *  - auth.json (it AND en) has under `register.`: title, fullNameLabel, emailLabel,
 *    passwordLabel, restaurantNameLabel, showPassword, hidePassword, submit, cooldown
 *    ({{seconds}}), errors.{fullNameRequired, fullNameTooLong, restaurantNameRequired,
 *    restaurantNameTooLong, emailRequired, emailInvalid, emailTooLong, passwordRequired,
 *    rateLimited ({{seconds}}), offline, generic} and success.{title, body ({{email}}), resend,
 *    resent, loginLink}.
 *
 * Contract of `src/features/auth/verificationApi.ts` (named exports):
 *  - `useRegister()`: `useMutation`, variables = the full register body `{ fullName, email,
 *    password, restaurantName, locale }` (locale `"it" | "en"`); resolves on 201.
 *  - `useResendVerification()`: `useMutation`, variables `{ email: string }`, resolves on 202.
 *    Reused by 02-07, so it must not depend on the register screen.
 *  - Both reject with an Error that has `failure`, like useLogin:
 *      `{ kind: "rateLimited", retryAfterSeconds }` (Retry-After seconds, default 30, min 1),
 *      `{ kind: "validation", errors: { field, message }[] }`, `{ kind: "offline" }`,
 *      `{ kind: "generic" }`. Branching on the problem `code` / status only, never on text.
 *  - They never touch the session and never log the e-mail or the password.
 */
import { renderHook, waitFor } from "@testing-library/react-native";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { QueryClientProvider } from "@tanstack/react-query";
import { HttpResponse, http } from "msw";
import type { ReactNode } from "react";
import { StyleSheet, Text } from "react-native";

import { i18n, setLanguage } from "@/i18n";
import { server } from "@/test/server";
import { mockRefreshSignedOut, sessionReady } from "@/test/sessionHandlers";
import { sizes } from "@/theme";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { accepted, mockResend } from "@/test/authHandlers";
import { problem } from "@/test/problem";

import AuthLayout from "../../../app/(auth)/_layout";
import RegisterRoute from "../../../app/(auth)/register";
import RootLayout from "../../../app/_layout";
import enAuth from "../../i18n/locales/en/auth.json";
import itAuth from "../../i18n/locales/it/auth.json";
import { createQueryClient } from "./queryClient";
import { RegisterScreen } from "./RegisterScreen";
import { useRegister, useResendVerification } from "./verificationApi";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const REGISTER_URL = "http://localhost:8080/api/v1/manager/auth/register";
const FULL_NAME = "Matteo Rossi";
const EMAIL = "Owner@Example.test";
const PASSWORD = "  Str0ng!passw0rd  ";
const RESTAURANT = "Sushiko";

// Loosely typed on purpose: the keys do not exist in the typed resources until the task is done.
const translate = i18n.t as unknown as (
  key: string,
  options?: Record<string, unknown>,
) => string;
const t = (key: string, options?: Record<string, unknown>) =>
  translate(`auth:${key}`, options);

const routes = {
  _layout: RootLayout,
  "(auth)/_layout": AuthLayout,
  "(auth)/register": RegisterRoute,
  "(auth)/login": () => <Text>Page login</Text>,
};

type Body = Record<string, unknown>;

function mockEndpoint(
  url: string,
  resolver: () => Response | Promise<Response>,
  calls: Body[] = [],
): Body[] {
  server.use(
    http.post(url, async ({ request }) => {
      calls.push((await request.json()) as Body);
      return resolver();
    }),
  );
  return calls;
}
const mockRegister = (
  resolver: () => Response | Promise<Response> = created,
  calls: Body[] = [],
) => mockEndpoint(REGISTER_URL, resolver, calls);

function created() {
  return HttpResponse.json({ message: "ok" }, { status: 201 });
}
const rateLimited =
  (seconds = "30") =>
  () =>
    problem(429, "RATE_LIMITED", { headers: { "Retry-After": seconds } });

let router: Awaited<ReturnType<typeof renderRouter>>;

async function openRegister() {
  mockRefreshSignedOut();
  router = await renderRouter(routes, { initialUrl: "/register" });
  await sessionReady();
  await screen.findByLabelText(t("register.fullNameLabel"));
}

const fullNameInput = () => screen.getByLabelText(t("register.fullNameLabel"));
const emailInput = () => screen.getByLabelText(t("register.emailLabel"));
const passwordInput = () => screen.getByLabelText(t("register.passwordLabel"));
const restaurantInput = () =>
  screen.getByLabelText(t("register.restaurantNameLabel"));
const submitButton = () =>
  screen.getByRole("button", { name: t("register.submit") });
const resendButton = () =>
  screen.getByRole("button", { name: t("register.success.resend") });

async function fill(
  values: Partial<{
    fullName: string;
    email: string;
    password: string;
    restaurantName: string;
  }> = {},
) {
  const v = {
    fullName: FULL_NAME,
    email: EMAIL,
    password: PASSWORD,
    restaurantName: RESTAURANT,
    ...values,
  };
  await fireEvent.changeText(fullNameInput(), v.fullName);
  await fireEvent.changeText(emailInput(), v.email);
  await fireEvent.changeText(passwordInput(), v.password);
  await fireEvent.changeText(restaurantInput(), v.restaurantName);
}

async function submit() {
  await fireEvent.press(submitButton());
}

/** Fills, submits and waits for the success state (register answers 201). */
async function registerOk(email = EMAIL) {
  await openRegister();
  await fill({ email });
  await submit();
  await screen.findByTestId("register-success");
}

afterEach(async () => {
  await setLanguage("it");
});

describe("RegisterScreen content", () => {
  it("is exported and the register route renders the form", async () => {
    expect(typeof RegisterScreen).toBe("function");
    await openRegister();

    expect(
      screen.getByRole("header", { name: t("register.title") }),
    ).toBeTruthy();
    expect(fullNameInput()).toBeTruthy();
    expect(emailInput()).toBeTruthy();
    expect(passwordInput()).toBeTruthy();
    expect(restaurantInput()).toBeTruthy();
    expect(submitButton()).toBeTruthy();
    expect(screen.queryByTestId("register-success")).toBeNull();
  });

  it("hides the password by default and the toggle shows and hides it", async () => {
    await openRegister();
    expect(passwordInput().props.secureTextEntry).toBe(true);

    await fireEvent.press(
      screen.getByRole("button", { name: t("register.showPassword") }),
    );
    expect(passwordInput().props.secureTextEntry).toBe(false);

    await fireEvent.press(
      screen.getByRole("button", { name: t("register.hidePassword") }),
    );
    expect(passwordInput().props.secureTextEntry).toBe(true);
  });

  it("has touch targets of at least sizes.touchTarget", async () => {
    await openRegister();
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
    for (const el of [
      submitButton(),
      fullNameInput(),
      emailInput(),
      passwordInput(),
      restaurantInput(),
    ]) {
      expect(dims(el).h).toBeGreaterThanOrEqual(min);
    }
    const toggle = screen.getByRole("button", {
      name: t("register.showPassword"),
    });
    expect(dims(toggle).h).toBeGreaterThanOrEqual(min);
    expect(dims(toggle).w).toBeGreaterThanOrEqual(min);
  });
});

describe("RegisterScreen strings", () => {
  const keys = [
    "register.title",
    "register.fullNameLabel",
    "register.emailLabel",
    "register.passwordLabel",
    "register.restaurantNameLabel",
    "register.showPassword",
    "register.hidePassword",
    "register.submit",
    "register.cooldown",
    "register.errors.fullNameRequired",
    "register.errors.fullNameTooLong",
    "register.errors.restaurantNameRequired",
    "register.errors.restaurantNameTooLong",
    "register.errors.emailRequired",
    "register.errors.emailInvalid",
    "register.errors.emailTooLong",
    "register.errors.passwordRequired",
    "register.errors.rateLimited",
    "register.errors.offline",
    "register.errors.generic",
    "register.success.title",
    "register.success.body",
    "register.success.resend",
    "register.success.resent",
    "register.success.loginLink",
  ];

  it.each(["it", "en"])("auth.json (%s) has every register string", (lng) => {
    for (const key of keys) {
      expect(i18n.exists(key, { ns: "auth", lng })).toBe(true);
      expect(
        translate(`auth:${key}`, { lng, seconds: 5, email: "a@b.co" }).trim(),
      ).not.toBe("");
    }
    expect(
      translate("auth:register.errors.rateLimited", { lng, seconds: 42 }),
    ).toContain("42");
    expect(translate("auth:register.cooldown", { lng, seconds: 42 })).toContain(
      "42",
    );
    expect(
      translate("auth:register.success.body", { lng, email: "x@y.test" }),
    ).toContain("x@y.test");
  });

  it("it and en have the same register keys", () => {
    const flat = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" && v !== null
          ? flat(v, `${p}${k}.`)
          : [`${p}${k}`],
      );
    expect(flat(enAuth.register).sort()).toEqual(flat(itAuth.register).sort());
  });

  it("the confirmation reads 'E-mail inviata' in Italian", () => {
    expect(translate("auth:register.success.resent", { lng: "it" })).toMatch(
      /^E-mail inviata/,
    );
  });
});

describe("RegisterScreen submit, success", () => {
  it("posts every field with the trimmed e-mail and locale it, then shows the success state", async () => {
    const calls = mockRegister();
    await registerOk(`  ${EMAIL}  `);

    expect(calls).toEqual([
      {
        fullName: FULL_NAME,
        email: EMAIL,
        password: PASSWORD,
        restaurantName: RESTAURANT,
        locale: "it",
      },
    ]);
    const success = screen.getByTestId("register-success");
    expect(
      within(success).getByText(t("register.success.body", { email: EMAIL })),
    ).toBeTruthy();
    expect(
      within(success).getByRole("header", {
        name: t("register.success.title"),
      }),
    ).toBeTruthy();
    expect(
      within(success).getByRole("button", {
        name: t("register.success.resend"),
      }),
    ).toBeTruthy();
    expect(
      within(success).getByRole("link", {
        name: t("register.success.loginLink"),
      }),
    ).toBeTruthy();
    // The form is gone, the password with it.
    expect(screen.queryByLabelText(t("register.passwordLabel"))).toBeNull();
    expect(screen.queryByLabelText(t("register.fullNameLabel"))).toBeNull();
  });

  it("sends the active language as locale (en)", async () => {
    await setLanguage("en");
    const calls = mockRegister();
    await registerOk();

    expect(calls).toHaveLength(1);
    expect(calls[0]?.locale).toBe("en");
  });

  it("keeps the e-mail out of the URL", async () => {
    mockRegister();
    await registerOk();

    expect(screen).toHavePathname("/register");
    expect(screen).toHaveSearchParams({});
    expect(router.getPathnameWithParams()).toBe("/register");
    expect(router.getPathnameWithParams()).not.toContain("example");
    expect(JSON.stringify(router.getSearchParams())).not.toContain("example");
  });

  it("the link to login goes to /login", async () => {
    mockRegister();
    await registerOk();

    await fireEvent.press(
      screen.getByRole("link", { name: t("register.success.loginLink") }),
    );
    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
  });

  it("submits with Enter from the restaurant name field", async () => {
    const calls = mockRegister();
    await openRegister();
    await fill();
    await fireEvent(restaurantInput(), "submitEditing");

    expect(await screen.findByTestId("register-success")).toBeTruthy();
    expect(calls).toHaveLength(1);
  });

  it("disables submit while in flight and sends one request", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockRegister(async () => {
      await gate;
      return created();
    });
    await openRegister();
    await fill();
    await submit();

    expect(isDisabled(submitButton())).toBe(true);
    await submit();
    await fireEvent(restaurantInput(), "submitEditing");
    release();
    expect(await screen.findByTestId("register-success")).toBeTruthy();
    expect(calls).toHaveLength(1);
  });

  it("two submissions in the same tick send exactly one request", async () => {
    const calls = mockRegister(() => problem(500, "INTERNAL_ERROR"));
    await openRegister();
    await fill();

    await act(async () => {
      const onSubmit = restaurantInput().props.onSubmitEditing as () => void;
      onSubmit();
      onSubmit();
    });

    expect(await screen.findByText(t("register.errors.generic"))).toBeTruthy();
    await settle();
    expect(calls).toHaveLength(1);
  });
});

describe("RegisterScreen submit, errors", () => {
  it("400: server messages on the matching fields, including the password rules", async () => {
    mockRegister(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [
          {
            field: "password",
            message: "must contain at least one digit and one symbol",
          },
          { field: "email", message: "must be a well-formed email address" },
          { field: "fullName", message: "size must be at most 120" },
          { field: "restaurantName", message: "must not be blank" },
        ],
      }),
    );
    await openRegister();
    await fill();
    await submit();

    expect(
      within(await screen.findByTestId("register-password-error")).getByText(
        "must contain at least one digit and one symbol",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("register-email-error")).getByText(
        "must be a well-formed email address",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("register-fullName-error")).getByText(
        "size must be at most 120",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("register-restaurantName-error")).getByText(
        "must not be blank",
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("register-form-error")).toBeNull();
    expect(fullNameInput().props.value).toBe(FULL_NAME);
    expect(emailInput().props.value).toBe(EMAIL);
    expect(passwordInput().props.value).toBe(PASSWORD);
    expect(restaurantInput().props.value).toBe(RESTAURANT);
    expect(isDisabled(submitButton())).toBe(false);
    expect(screen).toHavePathname("/register");
  });

  it("400 on the password only leaves the other fields clean and marks it invalid", async () => {
    mockRegister(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "password", message: "too weak" }],
      }),
    );
    await openRegister();
    await fill();
    await submit();

    await within(
      await screen.findByTestId("register-password-error"),
    ).findByText("too weak");
    expect(screen.queryByTestId("register-email-error")).toBeNull();
    expect(screen.queryByTestId("register-fullName-error")).toBeNull();
    expect(screen.queryByTestId("register-restaurantName-error")).toBeNull();
    expect(passwordInput().props["aria-invalid"]).toBe(true);
    expect(emailInput().props["aria-invalid"]).not.toBe(true);

    await fireEvent.changeText(passwordInput(), "other");
    expect(screen.queryByTestId("register-password-error")).toBeNull();
    expect(passwordInput().props["aria-invalid"]).not.toBe(true);
  });

  it("400 with errors[] only on unknown fields shows the generic form message", async () => {
    mockRegister(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "locale", message: "unexpected" }],
      }),
    );
    await openRegister();
    await fill();
    await submit();

    const alert = await screen.findByTestId("register-form-error");
    expect(within(alert).getByText(t("register.errors.generic"))).toBeTruthy();
    expect(alert.props.accessibilityRole ?? alert.props.role).toBe("alert");
    expect(screen.queryByTestId("register-password-error")).toBeNull();
    expect(screen.queryByText("unexpected")).toBeNull();
  });

  it("429: stable alert, separate countdown, submit disabled until it elapses", async () => {
    const calls = mockRegister(rateLimited("30"));
    await openRegister();
    await fill();
    await submit();

    const alertText = t("register.errors.rateLimited", { seconds: 30 });
    const alert = await screen.findByTestId("register-form-error");
    expect(within(alert).getByText(alertText)).toBeTruthy();
    expect(alert.props.accessibilityRole ?? alert.props.role).toBe("alert");
    expect(screen.getAllByText(alertText)).toHaveLength(1);
    expect(isDisabled(submitButton())).toBe(true);
    expect(emailInput().props.value).toBe(EMAIL);
    expect(passwordInput().props.value).toBe(PASSWORD);

    const cooldown = screen.getByTestId("register-cooldown");
    expect(
      within(cooldown).getByText(t("register.cooldown", { seconds: 30 })),
    ).toBeTruthy();
    expect(within(alert).queryByTestId("register-cooldown")).toBeNull();
    for (const prop of ["accessibilityRole", "role"]) {
      expect(cooldown.props[prop]).not.toBe("alert");
    }
    expect(["none", undefined]).toContain(
      cooldown.props.accessibilityLiveRegion,
    );

    await submit();
    await fireEvent(restaurantInput(), "submitEditing");

    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(
      within(screen.getByTestId("register-form-error")).getByText(alertText),
    ).toBeTruthy();
    expect(
      screen.queryByText(t("register.errors.rateLimited", { seconds: 25 })),
    ).toBeNull();
    expect(
      within(screen.getByTestId("register-cooldown")).getByText(
        t("register.cooldown", { seconds: 25 }),
      ),
    ).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(24_000);
    });
    expect(isDisabled(submitButton())).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(isDisabled(submitButton())).toBe(false);
    expect(screen.queryByTestId("register-cooldown")).toBeNull();
    expect(calls).toHaveLength(1);

    mockRegister(created, calls);
    await submit();
    expect(await screen.findByTestId("register-success")).toBeTruthy();
    expect(calls).toHaveLength(2);
  });

  it.each([
    ["no Retry-After", undefined],
    ["a non-numeric Retry-After", "soon"],
    ["a negative Retry-After", "-3"],
  ])("429 with %s waits 30 seconds", async (_name, header) => {
    mockRegister(() =>
      problem(
        429,
        "RATE_LIMITED",
        header === undefined ? {} : { headers: { "Retry-After": header } },
      ),
    );
    await openRegister();
    await fill();
    await submit();

    await screen.findByTestId("register-form-error");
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
    mockRegister(rateLimited("30"));
    await openRegister();
    await fill();
    await submit();
    await screen.findByTestId("register-cooldown");

    await screen.unmount();
    // Past the 5 minutes react-query keeps a finished mutation (its own gc timer).
    await act(async () => {
      jest.advanceTimersByTime(10 * 60_000);
    });

    expect(jest.getTimerCount()).toBe(0);
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("network error: offline message, every value kept, can retry", async () => {
    const calls = mockRegister(() => HttpResponse.error());
    await openRegister();
    await fill();
    await submit();

    const alert = await screen.findByTestId("register-form-error");
    expect(within(alert).getByText(t("register.errors.offline"))).toBeTruthy();
    expect(fullNameInput().props.value).toBe(FULL_NAME);
    expect(emailInput().props.value).toBe(EMAIL);
    expect(passwordInput().props.value).toBe(PASSWORD);
    expect(restaurantInput().props.value).toBe(RESTAURANT);
    expect(isDisabled(submitButton())).toBe(false);
    expect(calls).toHaveLength(1);
    expect(screen.queryByTestId("register-success")).toBeNull();
  });

  it.each([
    ["500", () => problem(500, "INTERNAL_ERROR")],
    ["409", () => problem(409, "CONFLICT")],
  ])("%s: generic message, values kept", async (_name, answer) => {
    mockRegister(answer);
    await openRegister();
    await fill();
    await submit();

    expect(await screen.findByText(t("register.errors.generic"))).toBeTruthy();
    expect(emailInput().props.value).toBe(EMAIL);
    expect(passwordInput().props.value).toBe(PASSWORD);
  });
});

describe("RegisterScreen client validation", () => {
  async function expectNoRequest(values: Parameters<typeof fill>[0]) {
    const calls = mockRegister();
    await openRegister();
    await fill(values);
    await submit();
    await settle();
    expect(calls).toEqual([]);
    expect(screen).toHavePathname("/register");
    return calls;
  }

  it("empty form: all four field errors, no request", async () => {
    const calls = mockRegister();
    await openRegister();
    await submit();
    await settle();

    expect(calls).toEqual([]);
    const text = (id: string, key: string) =>
      expect(within(screen.getByTestId(id)).getByText(t(key))).toBeTruthy();
    text("register-fullName-error", "register.errors.fullNameRequired");
    text("register-email-error", "register.errors.emailRequired");
    text("register-password-error", "register.errors.passwordRequired");
    text(
      "register-restaurantName-error",
      "register.errors.restaurantNameRequired",
    );
    expect(fullNameInput().props["aria-invalid"]).toBe(true);
    expect(emailInput().props["aria-invalid"]).toBe(true);
    expect(passwordInput().props["aria-invalid"]).toBe(true);
    expect(restaurantInput().props["aria-invalid"]).toBe(true);
  });

  it("malformed e-mail: emailInvalid only", async () => {
    await expectNoRequest({ email: "not-an-email" });
    expect(
      within(screen.getByTestId("register-email-error")).getByText(
        t("register.errors.emailInvalid"),
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("register-fullName-error")).toBeNull();
    expect(screen.queryByTestId("register-password-error")).toBeNull();
    expect(screen.queryByTestId("register-restaurantName-error")).toBeNull();
  });

  it("names longer than 120 characters: too-long messages, no request", async () => {
    await expectNoRequest({
      fullName: "n".repeat(121),
      restaurantName: "r".repeat(121),
    });
    expect(
      within(screen.getByTestId("register-fullName-error")).getByText(
        t("register.errors.fullNameTooLong"),
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("register-restaurantName-error")).getByText(
        t("register.errors.restaurantNameTooLong"),
      ),
    ).toBeTruthy();
  });

  it("names of exactly 120 characters and a one-character password are accepted", async () => {
    const calls = mockRegister();
    await openRegister();
    await fill({
      fullName: "n".repeat(120),
      restaurantName: "r".repeat(120),
      password: "x",
    });
    await submit();

    expect(await screen.findByTestId("register-success")).toBeTruthy();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.password).toBe("x");
  });

  it("empty password: passwordRequired only", async () => {
    await expectNoRequest({ password: "" });
    expect(
      within(screen.getByTestId("register-password-error")).getByText(
        t("register.errors.passwordRequired"),
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("register-email-error")).toBeNull();
  });

  it("a fixed form can then be submitted", async () => {
    const calls = mockRegister();
    await openRegister();
    await fill({ email: "bad", fullName: "" });
    await submit();
    await screen.findByTestId("register-email-error");

    await fill();
    await submit();

    expect(await screen.findByTestId("register-success")).toBeTruthy();
    expect(calls).toHaveLength(1);
  });
});

describe("RegisterScreen resend", () => {
  it("posts { email } and confirms with 'E-mail inviata'", async () => {
    mockRegister();
    const resends = mockResend();
    await registerOk(`  ${EMAIL}  `);

    expect(screen.queryByText(t("register.success.resent"))).toBeNull();
    await fireEvent.press(resendButton());

    expect(await screen.findByText(t("register.success.resent"))).toBeTruthy();
    expect(resends).toEqual([{ email: EMAIL }]);
    expect(screen).toHavePathname("/register");
    expect(screen).toHaveSearchParams({});
  });

  it("has an always-mounted, empty, polite live region (not an alert) filled on success", async () => {
    mockRegister();
    mockResend();
    await registerOk();

    const region = () => screen.getByTestId("register-resend-status");
    expect(region().props.accessibilityLiveRegion).toBe("polite");
    expect(region().children).toHaveLength(0);
    for (const prop of ["accessibilityRole", "role"]) {
      expect(region().props[prop]).not.toBe("alert");
    }

    await fireEvent.press(resendButton());

    expect(
      await within(region()).findByText(t("register.success.resent")),
    ).toBeTruthy();
    expect(region().props.accessibilityLiveRegion).toBe("polite");
  });

  it("keeps the live region empty when the resend fails", async () => {
    mockRegister();
    mockResend(() => problem(500, "INTERNAL_ERROR"));
    await registerOk();
    await fireEvent.press(resendButton());
    await screen.findByTestId("register-resend-error");

    expect(screen.getByTestId("register-resend-status").children).toHaveLength(
      0,
    );
  });

  it("disables the button while in flight and sends one request", async () => {
    mockRegister();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const resends = mockResend(async () => {
      await gate;
      return accepted();
    });
    await registerOk();

    await fireEvent.press(resendButton());
    expect(isDisabled(resendButton())).toBe(true);
    await fireEvent.press(resendButton());
    release();
    await screen.findByText(t("register.success.resent"));
    expect(resends).toHaveLength(1);
  });

  it("two presses in the same tick send exactly one request", async () => {
    mockRegister();
    const resends = mockResend(() => problem(500, "INTERNAL_ERROR"));
    await registerOk();

    await act(async () => {
      // Both presses start before React can re-render the disabled state.
      const button = resendButton();
      await Promise.all([fireEvent.press(button), fireEvent.press(button)]);
    });
    await screen.findByTestId("register-resend-error");
    await settle();
    expect(resends).toHaveLength(1);
  });

  it("429: stable alert, separate countdown, button disabled for Retry-After then enabled", async () => {
    mockRegister();
    const resends = mockResend(rateLimited("20"));
    await registerOk();
    await fireEvent.press(resendButton());

    const alertText = t("register.errors.rateLimited", { seconds: 20 });
    const alert = await screen.findByTestId("register-resend-error");
    expect(within(alert).getByText(alertText)).toBeTruthy();
    expect(alert.props.accessibilityRole ?? alert.props.role).toBe("alert");
    expect(screen.queryByText(t("register.success.resent"))).toBeNull();
    expect(isDisabled(resendButton())).toBe(true);

    const cooldown = screen.getByTestId("register-resend-cooldown");
    expect(
      within(cooldown).getByText(t("register.cooldown", { seconds: 20 })),
    ).toBeTruthy();
    expect(within(alert).queryByTestId("register-resend-cooldown")).toBeNull();
    for (const prop of ["accessibilityRole", "role"]) {
      expect(cooldown.props[prop]).not.toBe("alert");
    }
    expect(["none", undefined]).toContain(
      cooldown.props.accessibilityLiveRegion,
    );

    await fireEvent.press(resendButton());
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(
      within(screen.getByTestId("register-resend-error")).getByText(alertText),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("register-resend-cooldown")).getByText(
        t("register.cooldown", { seconds: 15 }),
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
    expect(screen.queryByTestId("register-resend-cooldown")).toBeNull();
    expect(resends).toHaveLength(1);

    mockResend(accepted, resends);
    await fireEvent.press(resendButton());
    expect(await screen.findByText(t("register.success.resent"))).toBeTruthy();
    expect(resends).toHaveLength(2);
  });

  it("network error: offline message in the resend alert, button usable", async () => {
    mockRegister();
    mockResend(() => HttpResponse.error());
    await registerOk();
    await fireEvent.press(resendButton());

    const alert = await screen.findByTestId("register-resend-error");
    expect(within(alert).getByText(t("register.errors.offline"))).toBeTruthy();
    expect(isDisabled(resendButton())).toBe(false);
    expect(screen.queryByText(t("register.success.resent"))).toBeNull();
  });

  it("500: generic message in the resend alert", async () => {
    mockRegister();
    mockResend(() => problem(500, "INTERNAL_ERROR"));
    await registerOk();
    await fireEvent.press(resendButton());

    const alert = await screen.findByTestId("register-resend-error");
    expect(within(alert).getByText(t("register.errors.generic"))).toBeTruthy();
    expect(isDisabled(resendButton())).toBe(false);
  });

  it("the resend button has a touch target of at least sizes.touchTarget", async () => {
    mockRegister();
    await registerOk();
    const s = StyleSheet.flatten(resendButton().props.style as never) as Record<
      string,
      number | undefined
    >;
    expect(Math.max(s.height ?? 0, s.minHeight ?? 0)).toBeGreaterThanOrEqual(
      sizes.touchTarget,
    );
  });
});

describe("verificationApi hooks", () => {
  function wrapperFor() {
    const client = createQueryClient();
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { client, Wrapper };
  }

  it("useResendVerification posts { email } and resolves on 202", async () => {
    const calls = mockResend();
    const { client, Wrapper } = wrapperFor();
    const { result, unmount } = await renderHook(
      () => useResendVerification(),
      {
        wrapper: Wrapper,
      },
    );

    await act(async () => {
      await result.current.mutateAsync({ email: "a@b.co" });
    });
    expect(calls).toEqual([{ email: "a@b.co" }]);
    unmount();
    client.clear();
  });

  it("useResendVerification rejects with a rateLimited failure carrying Retry-After", async () => {
    mockResend(rateLimited("7"));
    const { client, Wrapper } = wrapperFor();
    const { result, unmount } = await renderHook(
      () => useResendVerification(),
      {
        wrapper: Wrapper,
      },
    );

    await act(async () => {
      await expect(
        result.current.mutateAsync({ email: "a@b.co" }),
      ).rejects.toMatchObject({
        failure: { kind: "rateLimited", retryAfterSeconds: 7 },
      });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    unmount();
    client.clear();
  });

  it("useRegister rejects with offline on a network error and validation on a 400", async () => {
    const { client, Wrapper } = wrapperFor();
    const { result, unmount } = await renderHook(() => useRegister(), {
      wrapper: Wrapper,
    });
    const body = {
      fullName: FULL_NAME,
      email: "a@b.co",
      password: "x",
      restaurantName: RESTAURANT,
      locale: "it" as const,
    };

    mockRegister(() => HttpResponse.error());
    await act(async () => {
      await expect(result.current.mutateAsync(body)).rejects.toMatchObject({
        failure: { kind: "offline" },
      });
    });

    mockRegister(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "password", message: "too weak" }],
      }),
    );
    await act(async () => {
      await expect(result.current.mutateAsync(body)).rejects.toMatchObject({
        failure: {
          kind: "validation",
          errors: [{ field: "password", message: "too weak" }],
        },
      });
    });
    unmount();
    client.clear();
  });
});
