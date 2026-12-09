/**
 * Task 05b-06: ChangePasswordForm (docs/tasks/05b-fixes-06-change-password.md, ACs 1-5; chapter
 * 05b Shared conventions: Errors, testIDs). Backend rules: `POST /api/v1/manager/me/password`
 * takes `ChangePasswordRequest` {currentPassword, newPassword[, refreshToken]} and answers 204,
 * 400 VALIDATION_ERROR (wrong current password = field `currentPassword`), 401, 500
 * (docs/api-contract/openapi.yaml, `changePassword`). 429 + Retry-After is backlog E1-7 / BD-13
 * (docs/notes/backend-defects.md), not in our contract copy. The web client sends no
 * `refreshToken`: the HttpOnly cookie keeps the session (openapi description).
 *
 * Contract of `src/features/settings/ChangePasswordForm.tsx` (named export, no props):
 *  - Root `testID="account-password"` (a section, no own data fetch).
 *  - Inputs `testID="account-current-password"` and `testID="account-new-password"`, both
 *    `secureTextEntry` by default; show / hide buttons `testID="account-current-password-toggle"`
 *    and `testID="account-new-password-toggle"` (role button) flip `secureTextEntry` of THEIR input.
 *  - Submit: button named `settings:account.password.submit`.
 *  - Field errors in `testID="account-current-password-error"` / `account-new-password-error`
 *    (and `aria-invalid` on the input); `settings:account.password.errors.required` for an empty field.
 *  - Form-level failures in `testID="account-password-form-error"` (role alert).
 *  - Success: element with role `status` (`testID="account-password-status"`) with
 *    `settings:account.password.success`.
 *  - 429: the alert says the wait ONCE (`settings:account.password.errors.rateLimited`, `{seconds}`),
 *    submit disabled until Retry-After elapses (useCooldown), values kept.
 *  - Strings (it and en) in settings.json under `account.password.`: success, submit,
 *    errors.{required,rateLimited,generic}.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse, http } from "msw";
import { StyleSheet } from "react-native";

import { tokenStore } from "@/features/auth/tokenStore";
import { i18n } from "@/i18n";
import { sizes } from "@/theme";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { renderWithSession } from "@/test/renderWithSession";
import { server } from "@/test/server";

import { ChangePasswordForm } from "./ChangePasswordForm";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const PASSWORD_URL = "http://localhost:8080/api/v1/manager/me/password";
const CURRENT = "  Old pass 1! ";
const NEXT = "  New pass 2! ";

type Body = Record<string, unknown>;

/** Registers `POST /me/password` (204 by default); returns the recorded bodies. */
function mockChangePassword(
  resolver: (body: Body) => Response | Promise<Response> = () =>
    new HttpResponse(null, { status: 204 }),
) {
  const bodies: Body[] = [];
  server.use(
    http.post(PASSWORD_URL, async ({ request }) => {
      const body = (await request.json()) as Body;
      bodies.push(body);
      return resolver(body);
    }),
  );
  return bodies;
}

const open = () => renderWithSession(<ChangePasswordForm />);

const currentInput = () => screen.getByTestId("account-current-password");
const newInput = () => screen.getByTestId("account-new-password");
const submitButton = () =>
  within(screen.getByTestId("account-password")).getByRole("button", {
    name: t("settings:account.password.submit"),
  });
const fill = async (current = CURRENT, next = NEXT) => {
  await fireEvent.changeText(currentInput(), current);
  await fireEvent.changeText(newInput(), next);
};
const submit = async () => {
  await fireEvent.press(submitButton());
};
const heightOf = (el: { props: { style?: unknown } }) => {
  const s = StyleSheet.flatten(el.props.style as never) as Record<string, number | undefined>;
  return Math.max(s?.height ?? 0, s?.minHeight ?? 0);
};

beforeEach(() => {
  onlineManager.setOnline(true);
});
afterEach(() => {
  onlineManager.setOnline(true);
  tokenStore.clear("logout");
});

describe("ChangePasswordForm strings", () => {
  it.each(["it", "en"])("settings.json (%s) has the password keys", (lng) => {
    for (const key of [
      "account.password.success",
      "account.password.submit",
      "account.password.errors.required",
      "account.password.errors.rateLimited",
      "account.password.errors.generic",
    ]) {
      expect(i18n.exists(key, { ns: "settings", lng })).toBe(true);
    }
  });
});

describe("ChangePasswordForm fields (AC 1)", () => {
  it("renders the section with two masked inputs and a toggle for each", async () => {
    await open();
    expect(screen.getByTestId("account-password")).toBeTruthy();
    expect(currentInput().props.secureTextEntry).toBe(true);
    expect(newInput().props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByTestId("account-current-password-toggle"));
    expect(currentInput().props.secureTextEntry).toBe(false);
    expect(newInput().props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByTestId("account-new-password-toggle"));
    expect(newInput().props.secureTextEntry).toBe(false);
    await fireEvent.press(screen.getByTestId("account-current-password-toggle"));
    expect(currentInput().props.secureTextEntry).toBe(true);
  });

  it.each([
    ["current empty", "", NEXT, "account-current-password-error"],
    ["new empty", CURRENT, "", "account-new-password-error"],
  ])("%s: required error under that field, nothing sent", async (_n, current, next, errorId) => {
    const bodies = mockChangePassword();
    await open();
    await fill(current, next);
    await submit();
    const error = await screen.findByTestId(errorId);
    expect(within(error).getByText(t("settings:account.password.errors.required"))).toBeTruthy();
    await settle();
    expect(bodies).toHaveLength(0);
  });

  it("both empty: both fields flagged", async () => {
    mockChangePassword();
    await open();
    await submit();
    expect(await screen.findByTestId("account-current-password-error")).toBeTruthy();
    expect(screen.getByTestId("account-new-password-error")).toBeTruthy();
    expect(currentInput().props["aria-invalid"]).toBe(true);
    expect(newInput().props["aria-invalid"]).toBe(true);
  });

  it("a whitespace-only password is not empty: the client check is 'required' only", async () => {
    const bodies = mockChangePassword();
    await open();
    await fill("   ", "  ");
    await submit();
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ currentPassword: "   ", newPassword: "  " });
  });

  it("buttons and inputs are at least the touch target high", async () => {
    await open();
    for (const el of [
      currentInput(),
      newInput(),
      submitButton(),
      screen.getByTestId("account-current-password-toggle"),
      screen.getByTestId("account-new-password-toggle"),
    ]) {
      expect(heightOf(el)).toBeGreaterThanOrEqual(sizes.touchTarget);
    }
  });
});

describe("ChangePasswordForm success (AC 2)", () => {
  it("sends exactly {currentPassword, newPassword} untrimmed, clears the fields, says so in a status region", async () => {
    const bodies = mockChangePassword();
    await open();
    await fill();
    await submit();
    const status = await screen.findByRole("status");
    expect(within(status).getByText(t("settings:account.password.success"))).toBeTruthy();
    expect(bodies).toEqual([{ currentPassword: CURRENT, newPassword: NEXT }]);
    expect(bodies[0]).not.toHaveProperty("refreshToken");
    expect(currentInput().props.value ?? "").toBe("");
    expect(newInput().props.value ?? "").toBe("");
    expect(tokenStore.get()).not.toBeNull();
    expect(screen.queryByTestId("account-password-form-error")).toBeNull();
  });

  it("typing again removes the success message", async () => {
    mockChangePassword();
    await open();
    await fill();
    await submit();
    await screen.findByRole("status");
    await fireEvent.changeText(currentInput(), "x");
    expect(screen.queryByText(t("settings:account.password.success"))).toBeNull();
  });

  it("sends one request for two submissions in the same tick", async () => {
    const bodies = mockChangePassword();
    await open();
    await fill();
    await act(async () => {
      fireEvent(newInput(), "submitEditing");
      fireEvent(newInput(), "submitEditing");
    });
    await settle();
    expect(bodies).toHaveLength(1);
  });

  it("disables submit while pending", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    mockChangePassword(async () => {
      await gate;
      return new HttpResponse(null, { status: 204 });
    });
    await open();
    await fill();
    await submit();
    await waitFor(() => expect(isDisabled(submitButton())).toBe(true));
    await act(async () => release());
    await screen.findByRole("status");
    expect(isDisabled(submitButton())).toBe(false);
  });
});

describe("ChangePasswordForm 400 (AC 3)", () => {
  it("currentPassword: the server message as is under the current password, values kept", async () => {
    mockChangePassword(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "currentPassword", message: "Server: wrong current" }],
      }),
    );
    await open();
    await fill();
    await submit();
    const error = await screen.findByTestId("account-current-password-error");
    expect(within(error).getByText("Server: wrong current")).toBeTruthy();
    expect(currentInput().props["aria-invalid"]).toBe(true);
    expect(screen.queryByTestId("account-new-password-error")).toBeNull();
    expect(currentInput().props.value).toBe(CURRENT);
    expect(newInput().props.value).toBe(NEXT);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("newPassword: the server message as is under the new password; editing clears it", async () => {
    mockChangePassword(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "newPassword", message: "Server: too weak" }],
      }),
    );
    await open();
    await fill();
    await submit();
    const error = await screen.findByTestId("account-new-password-error");
    expect(within(error).getByText("Server: too weak")).toBeTruthy();
    expect(screen.queryByTestId("account-current-password-error")).toBeNull();
    expect(newInput().props.value).toBe(NEXT);
    await fireEvent.changeText(newInput(), "better");
    expect(screen.queryByTestId("account-new-password-error")).toBeNull();
  });

  it("a 500 shows the generic form alert and keeps the values", async () => {
    mockChangePassword(() => problem(500, "INTERNAL_ERROR"));
    await open();
    await fill();
    await submit();
    const alert = await screen.findByTestId("account-password-form-error");
    expect(within(alert).getByText(t("settings:account.password.errors.generic"))).toBeTruthy();
    expect(currentInput().props.value).toBe(CURRENT);
    expect(newInput().props.value).toBe(NEXT);
  });
});

describe("ChangePasswordForm 429 (AC 4, BD-13)", () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("one alert with the wait, submit disabled until Retry-After elapses, nothing sent meanwhile", async () => {
    const bodies = mockChangePassword(() =>
      problem(429, "RATE_LIMITED", { headers: { "Retry-After": "30" } }),
    );
    await open();
    await fill();
    await submit();
    const alertText = t("settings:account.password.errors.rateLimited", { seconds: 30 });
    const alert = await screen.findByTestId("account-password-form-error");
    expect(within(alert).getByText(alertText)).toBeTruthy();
    expect(isDisabled(submitButton())).toBe(true);
    expect(currentInput().props.value).toBe(CURRENT);
    expect(newInput().props.value).toBe(NEXT);

    await submit();
    await fireEvent(newInput(), "submitEditing");
    await act(async () => {
      jest.advanceTimersByTime(29_000);
    });
    expect(isDisabled(submitButton())).toBe(true);
    expect(bodies).toHaveLength(1);

    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(isDisabled(submitButton())).toBe(false);
  });

  it("without a usable Retry-After the wait is 30 seconds", async () => {
    mockChangePassword(() => problem(429, "RATE_LIMITED"));
    await open();
    await fill();
    await submit();
    await screen.findByTestId("account-password-form-error");
    await act(async () => {
      jest.advanceTimersByTime(29_000);
    });
    expect(isDisabled(submitButton())).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(isDisabled(submitButton())).toBe(false);
  });
});

describe("ChangePasswordForm offline (AC 5)", () => {
  it("a network error shows the offline banner and keeps the fields", async () => {
    mockChangePassword(() => HttpResponse.error());
    await open();
    await fill();
    await submit();
    expect(await screen.findByText(t("common:state.offline"))).toBeTruthy();
    expect(currentInput().props.value).toBe(CURRENT);
    expect(newInput().props.value).toBe(NEXT);
    expect(screen.queryByRole("status")).toBeNull();
    expect(isDisabled(submitButton())).toBe(false);
  });
});
