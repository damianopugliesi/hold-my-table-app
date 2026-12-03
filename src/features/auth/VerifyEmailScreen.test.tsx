/**
 * Task 02-07: VerifyEmailScreen, `useVerifyEmail` and the verify-email route (docs/spec.md screen
 * 3 and open question Q3: the link is assumed to be `/verify-email?token=`; docs/api-contract/
 * notes.md Authentication). Route tests through expo-router's `renderRouter` with the real
 * RootLayout and (auth) layout; /verify-email is reachable signed in and signed out (02-04).
 *
 * Contract of `src/features/auth/VerifyEmailScreen.tsx`:
 *  - named export `VerifyEmailScreen`, no props; `app/(auth)/verify-email.tsx` renders it (one
 *    line, default export `VerifyEmailRoute`). Reads `token` with `useLocalSearchParams`.
 *  - With a token: posts it ONCE on mount (one `POST /auth/verify-email` with `{ token }`), also
 *    under React.StrictMode double effects and re-renders (a ref guard). The token is never
 *    logged (no console.*). After the answer (any outcome) the token is removed from the URL with
 *    `router.replace` (path `/verify-email`, search params `{}`); the screen keeps showing the
 *    outcome (it must NOT fall to the "missing token" state nor post again).
 *  - States, each a container with a testID and a header (`accessibilityRole="header"`) text:
 *      verifying  `verify-email-verifying`  text `verifyEmail.verifying` (request in flight)
 *      verified   `verify-email-verified`   header `verifyEmail.verified.title`, body
 *                 `verifyEmail.verified.body`; signed out: role link named
 *                 `verifyEmail.verified.loginLink` -> /login; signed in: role link named
 *                 `verifyEmail.verified.openLink` -> / (the app, "Oggi")
 *      expired    `verify-email-expired`    (410) header `verifyEmail.expired.title` ("Il link è
 *                 scaduto o già usato") + body `verifyEmail.expired.body` + the resend form
 *      invalid    `verify-email-invalid`    (400) header `verifyEmail.invalid.title` + body
 *                 `verifyEmail.invalid.body` + the resend form
 *      missing    `verify-email-missing`    (no token, or an empty one) header
 *                 `verifyEmail.missing.title` + body `verifyEmail.missing.body` + the resend form,
 *                 and NO request to verify-email
 *      offline    `verify-email-offline`    (network error) alert with `verifyEmail.errors.offline`
 *                 and a button named `verifyEmail.retry` that posts the SAME token again (kept in
 *                 component state: the URL no longer has it). The generic error has no retry.
 *      error      `verify-email-error`      (any other failure, e.g. 500) alert with
 *                 `verifyEmail.errors.generic`
 *    "the resend form" is `ResendVerificationForm` (see its test): it is inside the container.
 *    The existing `verifyEmail.title` key stays in auth.json (route title).
 *  - A successful verification (204) invalidates `['me']` (see the probe test below).
 *
 * Contract of `useVerifyEmail` in `./verificationApi`: `useMutation<void, VerificationError,
 * { token: string }>` posting `{ token }` to `/api/v1/manager/auth/verify-email`; resolves on 204;
 * rejects with `failure.kind` `expired` (410), `invalid` (400), `offline` (network error) or
 * `generic` (anything else). `VerificationFailure` gains `{ kind: "expired" }` and
 * `{ kind: "invalid" }`. On success it invalidates the query key `['me']`.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { router as expoRouter } from "expo-router";
import { HttpResponse, http } from "msw";
import { StrictMode, type ReactNode } from "react";
import { Text } from "react-native";

import { i18n, setLanguage } from "@/i18n";
import { server } from "@/test/server";
import {
  mockMe,
  mockRefreshSignedIn,
  mockRefreshSignedOut,
  sessionReady,
} from "@/test/sessionHandlers";
import { settle } from "@/test/act";
import { mockResend } from "@/test/authHandlers";
import { problem } from "@/test/problem";

import AppLayout from "../../../app/(app)/_layout";
import AuthLayout from "../../../app/(auth)/_layout";
import VerifyEmailRoute from "../../../app/(auth)/verify-email";
import RootLayout from "../../../app/_layout";
import enAuth from "../../i18n/locales/en/auth.json";
import itAuth from "../../i18n/locales/it/auth.json";
import { createQueryClient } from "./queryClient";
import { tokenStore } from "./tokenStore";
import { useMe } from "./useMe";
import { VerifyEmailScreen } from "./VerifyEmailScreen";
import { useVerifyEmail } from "./verificationApi";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const VERIFY_URL = "http://localhost:8080/api/v1/manager/auth/verify-email";
const ME_URL = "http://localhost:8080/api/v1/manager/me";
const TOKEN = "tok-secret-abc123";

const translate = i18n.t as unknown as (
  key: string,
  options?: Record<string, unknown>,
) => string;
const t = (key: string, options?: Record<string, unknown>) =>
  translate(`auth:${key}`, options);

const baseRoutes = {
  _layout: RootLayout,
  "(auth)/_layout": AuthLayout,
  "(auth)/verify-email": VerifyEmailRoute,
  "(auth)/login": () => <Text>Page login</Text>,
  "(app)/_layout": AppLayout,
  "(app)/index": () => <Text>Page oggi</Text>,
};

const noContent = () => new HttpResponse(null, { status: 204 });

type Body = Record<string, unknown>;
function mockPost(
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
const mockVerify = (
  resolver: () => Response | Promise<Response> = noContent,
  calls: Body[] = [],
) => mockPost(VERIFY_URL, resolver, calls);

let router: Awaited<ReturnType<typeof renderRouter>>;

async function open(
  url: string,
  options: {
    signedIn?: boolean;
    routes?: Record<string, () => ReactNode | null>;
  } = {},
) {
  if (options.signedIn) mockRefreshSignedIn();
  else mockRefreshSignedOut();
  router = await renderRouter(
    (options.routes ?? baseRoutes) as typeof baseRoutes,
    { initialUrl: url },
  );
  await sessionReady();
}

/** Every console method, so a test can prove the token never reaches them. */
function captureConsole() {
  const seen: string[] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      seen.push(
        args
          .map((a) => {
            try {
              return typeof a === "string" ? a : JSON.stringify(a);
            } catch {
              return String(a);
            }
          })
          .join(" "),
      );
    });
  }
  return seen;
}

beforeEach(() => {
  tokenStore.clear("logout");
  mockMe(); // the (app) shell reads /me; tests that probe /me register their own handler later
});
afterEach(async () => {
  jest.restoreAllMocks();
  tokenStore.clear("logout");
  await setLanguage("it");
});

describe("VerifyEmailScreen strings", () => {
  const keys = [
    "verifyEmail.title",
    "verifyEmail.verifying",
    "verifyEmail.verified.title",
    "verifyEmail.verified.body",
    "verifyEmail.verified.loginLink",
    "verifyEmail.verified.openLink",
    "verifyEmail.expired.title",
    "verifyEmail.expired.body",
    "verifyEmail.invalid.title",
    "verifyEmail.invalid.body",
    "verifyEmail.missing.title",
    "verifyEmail.missing.body",
    "verifyEmail.errors.offline",
    "verifyEmail.errors.generic",
    "verifyEmail.retry",
  ];

  it.each(["it", "en"])("auth.json (%s) has every verify string", (lng) => {
    for (const key of keys) {
      expect(i18n.exists(key, { ns: "auth", lng })).toBe(true);
      expect(translate(`auth:${key}`, { lng }).trim()).not.toBe("");
    }
  });

  it("it and en have the same verifyEmail keys (resend included)", () => {
    const flat = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" && v !== null
          ? flat(v, `${p}${k}.`)
          : [`${p}${k}`],
      );
    expect(flat(enAuth.verifyEmail).length).toBeGreaterThan(5);
    expect(flat(enAuth.verifyEmail).sort()).toEqual(
      flat(itAuth.verifyEmail).sort(),
    );
  });

  it("the expired title reads 'Il link è scaduto o già usato' in Italian", () => {
    expect(translate("auth:verifyEmail.expired.title", { lng: "it" })).toBe(
      "Il link è scaduto o già usato",
    );
  });
});

describe("VerifyEmailScreen with a token", () => {
  it("is exported and the route renders it", async () => {
    expect(typeof VerifyEmailScreen).toBe("function");
    mockVerify();
    await open(`/verify-email?token=${TOKEN}`);

    expect(await screen.findByTestId("verify-email-verified")).toBeTruthy();
  });

  it("sends exactly one POST with { token } while verifying, then shows the verified state", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockVerify(async () => {
      await gate;
      return noContent();
    });
    await open("/verify-email?token=abc");

    const verifying = await screen.findByTestId("verify-email-verifying");
    expect(
      within(verifying).getByText(t("verifyEmail.verifying")),
    ).toBeTruthy();
    expect(screen.queryByTestId("verify-email-missing")).toBeNull();
    release();

    const verified = await screen.findByTestId("verify-email-verified");
    expect(
      within(verified).getByRole("header", {
        name: t("verifyEmail.verified.title"),
      }),
    ).toBeTruthy();
    expect(
      within(verified).getByText(t("verifyEmail.verified.body")),
    ).toBeTruthy();
    await settle();
    expect(calls).toEqual([{ token: "abc" }]);
    expect(screen.queryByTestId("verify-email-verifying")).toBeNull();
  });

  it("still sends exactly one request under StrictMode double effects", async () => {
    const calls = mockVerify();
    await open("/verify-email?token=abc", {
      routes: {
        ...baseRoutes,
        "(auth)/verify-email": () => (
          <StrictMode>
            <VerifyEmailRoute />
          </StrictMode>
        ),
      } as never,
    });

    await screen.findByTestId("verify-email-verified");
    await settle();
    expect(calls).toEqual([{ token: "abc" }]);
  });

  it("does not post again after the token leaves the URL or on later re-renders", async () => {
    const calls = mockVerify();
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-verified");
    await waitFor(() => expect(screen).toHaveSearchParams({}));

    // Re-render with an unrelated param and then with the same token again.
    await act(async () => {
      expoRouter.setParams({ other: "1" });
    });
    await act(async () => {
      expoRouter.setParams({ token: "abc" });
    });
    await settle();

    expect(calls).toHaveLength(1);
  });

  it("signed out: the verified state links to /login", async () => {
    mockVerify();
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-verified");

    expect(
      screen.queryByRole("link", { name: t("verifyEmail.verified.openLink") }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole("link", { name: t("verifyEmail.verified.loginLink") }),
    );
    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(screen).toHavePathname("/login");
  });

  it("signed in: stays on the screen (no redirect) and the verified state links to /", async () => {
    mockVerify();
    await open("/verify-email?token=abc", { signedIn: true });
    await screen.findByTestId("verify-email-verified");

    expect(screen).toHavePathname("/verify-email");
    expect(
      screen.queryByRole("link", { name: t("verifyEmail.verified.loginLink") }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole("link", { name: t("verifyEmail.verified.openLink") }),
    );
    expect(await screen.findByText("Page oggi")).toBeTruthy();
    expect(screen).toHavePathname("/");
  });

  it("removes the token from the URL after use and keeps the verified state", async () => {
    mockVerify();
    await open(`/verify-email?token=${TOKEN}`);
    await screen.findByTestId("verify-email-verified");

    await waitFor(() => expect(screen).toHaveSearchParams({}));
    expect(screen).toHavePathname("/verify-email");
    expect(router.getPathnameWithParams()).toBe("/verify-email");
    expect(JSON.stringify(router.getSearchParams())).not.toContain("token");
    expect(JSON.stringify(router.getSearchParams())).not.toContain(TOKEN);
    await settle();
    expect(screen.getByTestId("verify-email-verified")).toBeTruthy();
    expect(screen.queryByTestId("verify-email-missing")).toBeNull();
  });

  it("410: expired state with the resend form; resend posts { email } and confirms; token removed", async () => {
    const verifyCalls = mockVerify(() => problem(410, "TOKEN_EXPIRED"));
    const resendCalls = mockResend();
    await open(`/verify-email?token=${TOKEN}`);

    const expired = await screen.findByTestId("verify-email-expired");
    expect(
      within(expired).getByRole("header", {
        name: t("verifyEmail.expired.title"),
      }),
    ).toBeTruthy();
    expect(
      within(expired).getByText(t("verifyEmail.expired.body")),
    ).toBeTruthy();
    expect(screen.queryByTestId("verify-email-verified")).toBeNull();
    await waitFor(() => expect(screen).toHaveSearchParams({}));
    expect(screen.getByTestId("verify-email-expired")).toBeTruthy();

    const email = within(expired).getByLabelText(
      t("verifyEmail.resend.emailLabel"),
    );
    await fireEvent.changeText(email, "owner@example.test");
    await fireEvent.press(
      within(expired).getByRole("button", {
        name: t("verifyEmail.resend.submit"),
      }),
    );
    expect(
      await within(
        screen.getByTestId("resend-verification-confirmation"),
      ).findByText(t("verifyEmail.resend.resent")),
    ).toBeTruthy();
    expect(resendCalls).toEqual([{ email: "owner@example.test" }]);
    expect(verifyCalls).toHaveLength(1);
  });

  it("400: invalid state with the resend form", async () => {
    const calls = mockVerify(() => problem(400, "VALIDATION_ERROR"));
    await open("/verify-email?token=abc");

    const invalid = await screen.findByTestId("verify-email-invalid");
    expect(
      within(invalid).getByRole("header", {
        name: t("verifyEmail.invalid.title"),
      }),
    ).toBeTruthy();
    expect(
      within(invalid).getByText(t("verifyEmail.invalid.body")),
    ).toBeTruthy();
    expect(
      within(invalid).getByLabelText(t("verifyEmail.resend.emailLabel")),
    ).toBeTruthy();
    expect(screen.queryByTestId("verify-email-expired")).toBeNull();
    await waitFor(() => expect(screen).toHaveSearchParams({}));
    expect(calls).toHaveLength(1);
  });

  it("500: generic error alert, no resend form, token removed", async () => {
    mockVerify(() => problem(500, "INTERNAL_ERROR"));
    await open("/verify-email?token=abc");

    const error = await screen.findByTestId("verify-email-error");
    expect(error.props.accessibilityRole ?? error.props.role).toBe("alert");
    expect(
      within(error).getByText(t("verifyEmail.errors.generic")),
    ).toBeTruthy();
    expect(screen.queryByTestId("verify-email-verified")).toBeNull();
    expect(screen.queryByTestId("verify-email-expired")).toBeNull();
    await waitFor(() => expect(screen).toHaveSearchParams({}));
    expect(screen.getByTestId("verify-email-error")).toBeTruthy();
  });

  it("network error: offline alert", async () => {
    const calls = mockVerify(() => HttpResponse.error());
    await open("/verify-email?token=abc");

    const offline = await screen.findByTestId("verify-email-offline");
    expect(offline.props.accessibilityRole ?? offline.props.role).toBe("alert");
    expect(
      within(offline).getByText(t("verifyEmail.errors.offline")),
    ).toBeTruthy();
    expect(screen.queryByTestId("verify-email-error")).toBeNull();
    await settle();
    expect(calls).toHaveLength(1);
  });

  it("offline has a retry button; the generic error has none", async () => {
    mockVerify(() => HttpResponse.error());
    await open("/verify-email?token=abc");
    const offline = await screen.findByTestId("verify-email-offline");
    expect(
      within(offline).getByRole("button", { name: t("verifyEmail.retry") }),
    ).toBeTruthy();
  });

  it("generic error: no retry button", async () => {
    mockVerify(() => problem(500, "INTERNAL_ERROR"));
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-error");
    expect(
      screen.queryByRole("button", { name: t("verifyEmail.retry") }),
    ).toBeNull();
  });

  it("offline, retry, 204: posts the same token once more and shows verified", async () => {
    const calls = mockVerify(() => HttpResponse.error());
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-offline");
    await waitFor(() => expect(screen).toHaveSearchParams({}));

    mockVerify(noContent, calls);
    await fireEvent.press(
      screen.getByRole("button", { name: t("verifyEmail.retry") }),
    );

    expect(await screen.findByTestId("verify-email-verified")).toBeTruthy();
    await settle();
    expect(calls).toEqual([{ token: "abc" }, { token: "abc" }]);
    expect(screen.queryByTestId("verify-email-offline")).toBeNull();
    expect(screen).toHaveSearchParams({});
  });

  it("offline, retry, 410: expired state with the resend form", async () => {
    const calls = mockVerify(() => HttpResponse.error());
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-offline");

    mockVerify(() => problem(410, "TOKEN_EXPIRED"), calls);
    await fireEvent.press(
      screen.getByRole("button", { name: t("verifyEmail.retry") }),
    );

    const expired = await screen.findByTestId("verify-email-expired");
    expect(
      within(expired).getByLabelText(t("verifyEmail.resend.emailLabel")),
    ).toBeTruthy();
    expect(calls).toHaveLength(2);
    expect(screen.queryByTestId("verify-email-offline")).toBeNull();
  });

  it("offline, retry, offline again: stays offline and can retry again", async () => {
    const calls = mockVerify(() => HttpResponse.error());
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-offline");

    await fireEvent.press(
      screen.getByRole("button", { name: t("verifyEmail.retry") }),
    );
    await settle();
    expect(screen.getByTestId("verify-email-offline")).toBeTruthy();
    expect(calls).toHaveLength(2);

    mockVerify(noContent, calls);
    await fireEvent.press(
      screen.getByRole("button", { name: t("verifyEmail.retry") }),
    );
    await screen.findByTestId("verify-email-verified");
    expect(calls).toHaveLength(3);
  });

  it("two retry presses in the same tick send exactly one extra request", async () => {
    const calls = mockVerify(() => HttpResponse.error());
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-offline");

    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockVerify(async () => {
      await gate;
      return noContent();
    }, calls);
    const button = screen.getByRole("button", {
      name: t("verifyEmail.retry"),
    });
    // Two presses in the same tick, inside ONE act (overlapping fireEvent calls would break
    // React's act environment): the real handler runs twice before React re-renders.
    await act(async () => {
      // The host element carries no onPress: Pressable exposes the press as onClick, which
      // runs the real onPress handler.
      const onClick = button.props.onClick as (event: object) => void;
      const event = {
        stopPropagation: () => undefined,
        preventDefault: () => undefined,
      };
      onClick(event);
      onClick(event);
    });
    await act(async () => {
      release();
    });
    await screen.findByTestId("verify-email-verified");
    await settle();
    expect(calls).toHaveLength(2);
  });

  it("never logs the token", async () => {
    const seen = captureConsole();
    mockVerify();
    await open(`/verify-email?token=${TOKEN}`);
    await screen.findByTestId("verify-email-verified");
    await settle();
    expect(seen.filter((line) => line.includes(TOKEN))).toEqual([]);
  });

  it("never logs the token when the request fails", async () => {
    const seen = captureConsole();
    mockVerify(() => problem(410, "TOKEN_EXPIRED"));
    await open(`/verify-email?token=${TOKEN}`);
    await screen.findByTestId("verify-email-expired");
    await settle();
    expect(seen.filter((line) => line.includes(TOKEN))).toEqual([]);
  });
});

describe("VerifyEmailScreen without a token", () => {
  it("shows the resend form directly and makes no verify-email request", async () => {
    const verifyCalls = mockVerify();
    const resendCalls = mockResend();
    await open("/verify-email");

    const missing = await screen.findByTestId("verify-email-missing");
    expect(
      within(missing).getByRole("header", {
        name: t("verifyEmail.missing.title"),
      }),
    ).toBeTruthy();
    expect(
      within(missing).getByText(t("verifyEmail.missing.body")),
    ).toBeTruthy();
    expect(screen.queryByTestId("verify-email-verifying")).toBeNull();
    await settle();
    expect(verifyCalls).toEqual([]);

    await fireEvent.changeText(
      within(missing).getByLabelText(t("verifyEmail.resend.emailLabel")),
      "owner@example.test",
    );
    await fireEvent.press(
      within(missing).getByRole("button", {
        name: t("verifyEmail.resend.submit"),
      }),
    );
    await within(
      screen.getByTestId("resend-verification-confirmation"),
    ).findByText(t("verifyEmail.resend.resent"));
    expect(resendCalls).toEqual([{ email: "owner@example.test" }]);
    expect(verifyCalls).toEqual([]);
  });

  it("an empty token counts as missing", async () => {
    const verifyCalls = mockVerify();
    await open("/verify-email?token=");

    expect(await screen.findByTestId("verify-email-missing")).toBeTruthy();
    await settle();
    expect(verifyCalls).toEqual([]);
  });

  it("is reachable signed in too", async () => {
    mockVerify();
    await open("/verify-email", { signedIn: true });

    expect(await screen.findByTestId("verify-email-missing")).toBeTruthy();
    expect(screen).toHavePathname("/verify-email");
  });
});

describe("a successful verification invalidates ['me']", () => {
  it("refetches GET /me, observed by a useMe probe on the same client", async () => {
    let meCalls = 0;
    server.use(
      http.get(ME_URL, () => {
        meCalls += 1;
        return HttpResponse.json({
          id: "11111111-1111-4111-8111-111111111111",
          email: "owner@example.test",
          fullName: "Matteo Rossi",
          locale: "it",
          // The first answer is the stale one; every later one is verified.
          emailVerified: meCalls > 1,
          memberships: [],
        });
      }),
    );
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockVerify(async () => {
      await gate;
      return noContent();
    });
    function MeProbe() {
      const { data } = useMe();
      return (
        <Text testID="me-probe">
          {data === undefined ? "none" : `verified:${data.emailVerified}`}
        </Text>
      );
    }
    await open("/verify-email?token=abc", {
      signedIn: true,
      routes: {
        ...baseRoutes,
        "(auth)/verify-email": () => (
          <>
            <VerifyEmailRoute />
            <MeProbe />
          </>
        ),
      } as never,
    });

    await waitFor(() =>
      expect(screen.getByTestId("me-probe").children.join("")).toBe(
        "verified:false",
      ),
    );
    expect(meCalls).toBe(1);

    release();
    await screen.findByTestId("verify-email-verified");
    await waitFor(() =>
      expect(screen.getByTestId("me-probe").children.join("")).toBe(
        "verified:true",
      ),
    );
    expect(meCalls).toBe(2);
  });

  it("a failed verification does not refetch /me", async () => {
    let meCalls = 0;
    server.use(
      http.get(ME_URL, () => {
        meCalls += 1;
        return HttpResponse.json({
          id: "11111111-1111-4111-8111-111111111111",
          email: "owner@example.test",
          fullName: null,
          locale: "it",
          emailVerified: false,
          memberships: [],
        });
      }),
    );
    mockVerify(() => problem(410, "TOKEN_EXPIRED"));
    function MeProbe() {
      const { data } = useMe();
      return (
        <Text testID="me-probe">{data === undefined ? "none" : "ok"}</Text>
      );
    }
    await open("/verify-email?token=abc", {
      signedIn: true,
      routes: {
        ...baseRoutes,
        "(auth)/verify-email": () => (
          <>
            <VerifyEmailRoute />
            <MeProbe />
          </>
        ),
      } as never,
    });

    await screen.findByTestId("verify-email-expired");
    await settle();
    expect(meCalls).toBe(1);
  });
});

describe("useVerifyEmail", () => {
  function wrapperFor() {
    const client = createQueryClient();
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { client, Wrapper };
  }

  it("posts { token } and resolves on 204; invalidates ['me']", async () => {
    const calls = mockVerify();
    const { client, Wrapper } = wrapperFor();
    client.setQueryData(["me"], { emailVerified: false });
    const { result, unmount } = await renderHook(() => useVerifyEmail(), {
      wrapper: Wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({ token: "abc" });
    });
    expect(calls).toEqual([{ token: "abc" }]);
    expect(client.getQueryState(["me"])?.isInvalidated).toBe(true);
    unmount();
    client.clear();
  });

  it("rejects with expired (410), invalid (400), offline and generic failures, without invalidating", async () => {
    const { client, Wrapper } = wrapperFor();
    client.setQueryData(["me"], { emailVerified: false });
    const { result, unmount } = await renderHook(() => useVerifyEmail(), {
      wrapper: Wrapper,
    });
    const attempt = async (resolver: () => Response, kind: string) => {
      mockVerify(resolver);
      await act(async () => {
        await expect(
          result.current.mutateAsync({ token: "abc" }),
        ).rejects.toMatchObject({ failure: { kind } });
      });
    };

    await attempt(() => problem(410, "TOKEN_EXPIRED"), "expired");
    await attempt(() => problem(400, "VALIDATION_ERROR"), "invalid");
    await attempt(() => HttpResponse.error(), "offline");
    await attempt(() => problem(500, "INTERNAL_ERROR"), "generic");
    expect(client.getQueryState(["me"])?.isInvalidated).toBe(false);
    unmount();
    client.clear();
  });
});

describe("the verify-email outcome does not outlive the screen (02b-05)", () => {
  it("leaving mid-request, the answer arriving later, then opening /verify-email without a token shows 'missing'", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = mockVerify(async () => {
      await gate;
      return noContent();
    });
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-verifying");
    expect(calls).toHaveLength(1);

    // A real unmount: another route replaces the screen while the POST is pending.
    await act(async () => {
      expoRouter.replace("/login");
    });
    await screen.findByText("Page login");
    expect(screen.queryByTestId("verify-email-verifying")).toBeNull();

    release();
    await settle();

    await act(async () => {
      expoRouter.replace("/verify-email");
    });

    expect(await screen.findByTestId("verify-email-missing")).toBeTruthy();
    expect(screen.queryByTestId("verify-email-verified")).toBeNull();
    await settle();
    expect(calls).toHaveLength(1);
  });

  it("leaving mid-request, a late 204 still refreshes ['me'] (the invalidation survives the unmount)", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockVerify(async () => {
      await gate;
      return noContent();
    });
    await open("/verify-email?token=abc", { signedIn: true });
    await screen.findByTestId("verify-email-verifying");

    // Count GET /me from here on (registered after open, so it takes precedence).
    let meRequests = 0;
    mockMe(false, "owner@example.test", () => {
      meRequests += 1;
      return HttpResponse.json({
        id: "11111111-1111-4111-8111-111111111111",
        email: "owner@example.test",
        fullName: "Matteo Rossi",
        locale: "it",
        emailVerified: false,
        memberships: [],
      });
    });

    // Leave to the app shell, which observes ['me'].
    await act(async () => {
      expoRouter.replace("/");
    });
    await screen.findByText("Page oggi");
    await waitFor(() => expect(meRequests).toBeGreaterThanOrEqual(1));
    await settle();
    const before = meRequests;

    release();
    await settle();

    await waitFor(() => expect(meRequests).toBeGreaterThan(before));
  });

  it("same, when the abandoned request fails: no stale error on the next visit", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockVerify(async () => {
      await gate;
      return problem(410, "TOKEN_EXPIRED");
    });
    await open("/verify-email?token=abc");
    await screen.findByTestId("verify-email-verifying");

    await act(async () => {
      expoRouter.replace("/login");
    });
    await screen.findByText("Page login");
    release();
    await settle();

    await act(async () => {
      expoRouter.replace("/verify-email");
    });

    expect(await screen.findByTestId("verify-email-missing")).toBeTruthy();
    expect(screen.queryByTestId("verify-email-expired")).toBeNull();
  });

  it("the URL clean-up remount still shows the outcome without a second post", async () => {
    const calls = mockVerify();
    await open("/verify-email?token=abc");

    expect(await screen.findByTestId("verify-email-verified")).toBeTruthy();
    await waitFor(() => expect(screen).toHaveSearchParams({}));
    await settle();

    expect(screen.getByTestId("verify-email-verified")).toBeTruthy();
    expect(calls).toHaveLength(1);
  });
});
