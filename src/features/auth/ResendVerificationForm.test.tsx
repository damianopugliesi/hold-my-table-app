/**
 * Task 02-07: ResendVerificationForm (docs/spec.md screen 3, docs/api-contract/notes.md
 * Authentication). Rendered through expo-router's `renderRouter` with the real RootLayout and
 * (auth) layout, signed out, at /verify-email (the form is the only content of the route here).
 *
 * Contract of `src/features/auth/ResendVerificationForm.tsx`:
 *  - named export `ResendVerificationForm`, no props. Uses `useResendVerification` (./verificationApi)
 *    and `useCooldown` (./rateLimit). Used by VerifyEmailScreen on the expired, invalid and
 *    missing-token states.
 *  - E-mail field: TextInput, accessibility label `verifyEmail.resend.emailLabel`.
 *    Submit: role button, name `verifyEmail.resend.submit`; Enter (`submitEditing`) submits too.
 *  - Client validation (no request while invalid): empty / whitespace -> text
 *    `verifyEmail.resend.errors.emailRequired`; malformed -> `verifyEmail.resend.errors.emailInvalid`,
 *    inside `testID="resend-verification-email-error"` (present only while there is an error).
 *    The field has `aria-invalid={true}` while it has an error, not true otherwise. Editing the
 *    field clears the error.
 *  - 202: POST { email } (trimmed, case kept) and the text `verifyEmail.resend.resent` appears
 *    inside `testID="resend-verification-confirmation"`, an ALWAYS mounted container with
 *    `accessibilityLiveRegion="polite"`, EMPTY (no children) before success.
 *  - 429 `Retry-After: N`: alert `testID="resend-verification-error"` (role alert) with
 *    `verifyEmail.resend.errors.rateLimited` ({ seconds: N }) whose text never changes during the
 *    countdown; separate non-live `testID="resend-verification-cooldown"` with
 *    `verifyEmail.resend.cooldown` ({ seconds }) updated each second; the submit button is
 *    disabled (accessibilityState.disabled) until the wait elapses, then enabled again.
 *  - Network error -> the same alert testID with `verifyEmail.resend.errors.offline`; other
 *    failures -> `verifyEmail.resend.errors.generic`. The button stays usable.
 *  - While in flight the button is disabled; two presses (or two Enter) in the same tick send
 *    exactly one request (a ref guard, not only `isPending`).
 *  - Touch targets (button and input) of at least sizes.touchTarget.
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
import { mockRefreshSignedOut, sessionReady } from "@/test/sessionHandlers";
import { sizes } from "@/theme";

import AuthLayout from "../../../app/(auth)/_layout";
import RootLayout from "../../../app/_layout";
import enAuth from "../../i18n/locales/en/auth.json";
import itAuth from "../../i18n/locales/it/auth.json";
import { ResendVerificationForm } from "./ResendVerificationForm";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const RESEND_URL =
  "http://localhost:8080/api/v1/manager/auth/verify-email/resend";
const EMAIL = "Owner@Example.test";

const translate = i18n.t as unknown as (
  key: string,
  options?: Record<string, unknown>,
) => string;
const t = (key: string, options?: Record<string, unknown>) =>
  translate(`auth:${key}`, options);

const routes = {
  _layout: RootLayout,
  "(auth)/_layout": AuthLayout,
  "(auth)/verify-email": ResendVerificationForm,
};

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
const rateLimited = (seconds: string) => () =>
  problem(429, "RATE_LIMITED", { "Retry-After": seconds });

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

async function openForm() {
  mockRefreshSignedOut();
  await renderRouter(routes, { initialUrl: "/verify-email" });
  await sessionReady();
  await screen.findByLabelText(t("verifyEmail.resend.emailLabel"));
}
const emailInput = () =>
  screen.getByLabelText(t("verifyEmail.resend.emailLabel"));
const submitButton = () =>
  screen.getByRole("button", { name: t("verifyEmail.resend.submit") });
const region = () => screen.getByTestId("resend-verification-confirmation");
const isDisabled = (el: { props: { accessibilityState?: unknown } }) =>
  (el.props.accessibilityState as { disabled?: boolean } | undefined)
    ?.disabled === true;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 100; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  });

afterEach(async () => {
  await setLanguage("it");
});

describe("ResendVerificationForm strings", () => {
  const keys = [
    "verifyEmail.resend.emailLabel",
    "verifyEmail.resend.submit",
    "verifyEmail.resend.resent",
    "verifyEmail.resend.cooldown",
    "verifyEmail.resend.errors.emailRequired",
    "verifyEmail.resend.errors.emailInvalid",
    "verifyEmail.resend.errors.rateLimited",
    "verifyEmail.resend.errors.offline",
    "verifyEmail.resend.errors.generic",
  ];

  it.each(["it", "en"])("auth.json (%s) has every resend string", (lng) => {
    for (const key of keys) {
      expect(i18n.exists(key, { ns: "auth", lng })).toBe(true);
      expect(translate(`auth:${key}`, { lng, seconds: 5 }).trim()).not.toBe("");
    }
    expect(
      translate("auth:verifyEmail.resend.errors.rateLimited", {
        lng,
        seconds: 42,
      }),
    ).toContain("42");
    expect(
      translate("auth:verifyEmail.resend.cooldown", { lng, seconds: 42 }),
    ).toContain("42");
  });

  it("it and en have the same verifyEmail.resend keys", () => {
    const flat = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" && v !== null
          ? flat(v, `${p}${k}.`)
          : [`${p}${k}`],
      );
    const pick = (o: object) =>
      (o as unknown as { verifyEmail: { resend?: object } }).verifyEmail
        .resend ?? {};
    expect(flat(pick(enAuth)).length).toBeGreaterThan(0);
    expect(flat(pick(enAuth)).sort()).toEqual(flat(pick(itAuth)).sort());
  });
});

describe("ResendVerificationForm", () => {
  it("renders the e-mail field, the button and an empty polite live region", async () => {
    await openForm();

    expect(emailInput()).toBeTruthy();
    expect(submitButton()).toBeTruthy();
    expect(region().props.accessibilityLiveRegion).toBe("polite");
    expect(region().children).toHaveLength(0);
    expect(screen.queryByText(t("verifyEmail.resend.resent"))).toBeNull();
  });

  it("has touch targets of at least sizes.touchTarget", async () => {
    await openForm();
    for (const el of [emailInput(), submitButton()]) {
      const s = StyleSheet.flatten(el.props.style as never) as Record<
        string,
        number | undefined
      >;
      expect(Math.max(s.height ?? 0, s.minHeight ?? 0)).toBeGreaterThanOrEqual(
        sizes.touchTarget,
      );
    }
  });

  it("202: posts the trimmed e-mail and fills the same live region", async () => {
    const calls = mockResend();
    await openForm();

    await fireEvent.changeText(emailInput(), `  ${EMAIL}  `);
    await fireEvent.press(submitButton());

    expect(
      await within(region()).findByText(t("verifyEmail.resend.resent")),
    ).toBeTruthy();
    expect(calls).toEqual([{ email: EMAIL }]);
    expect(region().props.accessibilityLiveRegion).toBe("polite");
    expect(screen).toHavePathname("/verify-email");
    expect(screen).toHaveSearchParams({});
  });

  it("Enter in the e-mail field submits", async () => {
    const calls = mockResend();
    await openForm();
    await fireEvent.changeText(emailInput(), EMAIL);
    await fireEvent(emailInput(), "submitEditing");

    await within(region()).findByText(t("verifyEmail.resend.resent"));
    expect(calls).toEqual([{ email: EMAIL }]);
  });

  it("empty e-mail: required error, aria-invalid, no request", async () => {
    const calls = mockResend();
    await openForm();
    expect(emailInput().props["aria-invalid"]).not.toBe(true);

    await fireEvent.press(submitButton());
    await settle();

    expect(calls).toEqual([]);
    expect(
      within(screen.getByTestId("resend-verification-email-error")).getByText(
        t("verifyEmail.resend.errors.emailRequired"),
      ),
    ).toBeTruthy();
    expect(emailInput().props["aria-invalid"]).toBe(true);
  });

  it("malformed e-mail: invalid error; editing clears it and a fixed value is sent", async () => {
    const calls = mockResend();
    await openForm();
    await fireEvent.changeText(emailInput(), "not-an-email");
    await fireEvent.press(submitButton());
    await settle();

    expect(calls).toEqual([]);
    expect(
      within(screen.getByTestId("resend-verification-email-error")).getByText(
        t("verifyEmail.resend.errors.emailInvalid"),
      ),
    ).toBeTruthy();
    expect(emailInput().props["aria-invalid"]).toBe(true);

    await fireEvent.changeText(emailInput(), EMAIL);
    expect(screen.queryByTestId("resend-verification-email-error")).toBeNull();
    expect(emailInput().props["aria-invalid"]).not.toBe(true);
    await fireEvent.press(submitButton());
    await within(region()).findByText(t("verifyEmail.resend.resent"));
    expect(calls).toEqual([{ email: EMAIL }]);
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
    await openForm();
    await fireEvent.changeText(emailInput(), EMAIL);
    await fireEvent.press(submitButton());

    expect(isDisabled(submitButton())).toBe(true);
    await fireEvent.press(submitButton());
    release();
    await within(region()).findByText(t("verifyEmail.resend.resent"));
    expect(calls).toHaveLength(1);
  });

  it("two presses in the same tick send exactly one request", async () => {
    const calls = mockResend(() => problem(500, "INTERNAL_ERROR"));
    await openForm();
    await fireEvent.changeText(emailInput(), EMAIL);

    await act(async () => {
      const button = submitButton();
      await Promise.all([fireEvent.press(button), fireEvent.press(button)]);
    });
    await screen.findByTestId("resend-verification-error");
    await settle();
    expect(calls).toHaveLength(1);
  });

  it("two Enter in the same tick send exactly one request", async () => {
    const calls = mockResend(() => problem(500, "INTERNAL_ERROR"));
    await openForm();
    await fireEvent.changeText(emailInput(), EMAIL);

    await act(async () => {
      const onSubmit = emailInput().props.onSubmitEditing as () => void;
      onSubmit();
      onSubmit();
    });
    await screen.findByTestId("resend-verification-error");
    await settle();
    expect(calls).toHaveLength(1);
  });

  it("429: stable alert, separate countdown, button disabled for Retry-After then enabled", async () => {
    const calls = mockResend(rateLimited("20"));
    await openForm();
    await fireEvent.changeText(emailInput(), EMAIL);
    await fireEvent.press(submitButton());

    const alertText = t("verifyEmail.resend.errors.rateLimited", {
      seconds: 20,
    });
    const alert = await screen.findByTestId("resend-verification-error");
    expect(within(alert).getByText(alertText)).toBeTruthy();
    expect(alert.props.accessibilityRole ?? alert.props.role).toBe("alert");
    expect(region().children).toHaveLength(0);
    expect(isDisabled(submitButton())).toBe(true);

    const cooldown = screen.getByTestId("resend-verification-cooldown");
    expect(
      within(cooldown).getByText(
        t("verifyEmail.resend.cooldown", { seconds: 20 }),
      ),
    ).toBeTruthy();
    expect(
      within(alert).queryByTestId("resend-verification-cooldown"),
    ).toBeNull();
    for (const prop of ["accessibilityRole", "role"]) {
      expect(cooldown.props[prop]).not.toBe("alert");
    }
    expect(["none", undefined]).toContain(
      cooldown.props.accessibilityLiveRegion,
    );

    await fireEvent.press(submitButton());
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(
      within(screen.getByTestId("resend-verification-error")).getByText(
        alertText,
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("resend-verification-cooldown")).getByText(
        t("verifyEmail.resend.cooldown", { seconds: 15 }),
      ),
    ).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(14_000);
    });
    expect(isDisabled(submitButton())).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(isDisabled(submitButton())).toBe(false);
    expect(screen.queryByTestId("resend-verification-cooldown")).toBeNull();
    expect(calls).toHaveLength(1);

    mockResend(accepted, calls);
    await fireEvent.press(submitButton());
    await within(region()).findByText(t("verifyEmail.resend.resent"));
    expect(calls).toHaveLength(2);
  });

  it("network error: offline message, button usable, nothing announced as sent", async () => {
    mockResend(() => HttpResponse.error());
    await openForm();
    await fireEvent.changeText(emailInput(), EMAIL);
    await fireEvent.press(submitButton());

    const alert = await screen.findByTestId("resend-verification-error");
    expect(
      within(alert).getByText(t("verifyEmail.resend.errors.offline")),
    ).toBeTruthy();
    expect(isDisabled(submitButton())).toBe(false);
    expect(region().children).toHaveLength(0);
  });

  it("500: generic message", async () => {
    mockResend(() => problem(500, "INTERNAL_ERROR"));
    await openForm();
    await fireEvent.changeText(emailInput(), EMAIL);
    await fireEvent.press(submitButton());

    const alert = await screen.findByTestId("resend-verification-error");
    expect(
      within(alert).getByText(t("verifyEmail.resend.errors.generic")),
    ).toBeTruthy();
    expect(isDisabled(submitButton())).toBe(false);
  });
});
