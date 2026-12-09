/**
 * Task 05b-05: AccountScreen (docs/tasks/05b-fixes-05-account-profile.md, ACs 1-6; chapter 05b
 * User decisions and Shared conventions: Back control, testIDs, Errors, Tests). Backend rules:
 * `PUT /me` takes `UpdateProfileRequest` {fullName <= 120, locale} and answers the `MeResponse`;
 * `POST /auth/logout-all` answers 204, 401, 429 (docs/api-contract/openapi.yaml, `logoutAll`).
 *
 * Contract of `src/features/settings/AccountScreen.tsx` (named export `AccountScreen`, no props;
 * `app/(app)/settings/account.tsx` renders it):
 *  - Root `testID="account-screen"`, always rendered; `<BackButton fallbackHref="/settings" />`
 *    (`testID="settings-back"`) outside the content state switch; a header (role header) named
 *    `settings:account.title`.
 *  - Data: `useMe()`. Loading: `LoadingState`; read error: `ErrorState` (`common:state.error`,
 *    button `common:state.retry`); network error or offline: `OfflineBanner` (`common:state.offline`).
 *  - Profile: the e-mail as text (read-only, no input); the name is the TextInput
 *    `testID="account-name"` (prefilled from `/me`, accessibilityLabel `settings:account.profile.name`);
 *    button `settings:account.profile.save`, disabled (accessibilityState.disabled) while the trimmed
 *    name equals the saved one; error text in `testID="account-name-error"` (and `aria-invalid` on
 *    the input), `testID="account-form-error"` (role alert) for other failures.
 *  - Save: `PUT /me` with `{ fullName: <trimmed>, locale: <locale from /me, unchanged> }`; on 200 the
 *    response is written to the `['me']` cache (every reader of `useMe` shows the new name, no
 *    refetch needed). Empty / whitespace / > 120 -> field error from `accountSchema`
 *    (`t("settings:" + issue.message)`), no request. 400 VALIDATION_ERROR on `fullName` -> the
 *    server message as is under the field. Double submission in one tick sends one request.
 *  - Session: `LogoutButton` (button `auth:logout.button`) and button `testID="account-logout-all"`
 *    named `settings:account.session.logoutAll`. It opens a `FormSheet` (testID `form-sheet`) with the
 *    text `settings:account.session.logoutAllConfirm`, a confirm button
 *    `settings:account.session.logoutAllAction` and a cancel button `settings:account.session.cancel`.
 *    Cancel closes it without a request. Confirm sends ONE `POST /auth/logout-all`:
 *      204 or 401 -> same local sign-out as `logout` (token cleared, cache cleared, `/login`);
 *      network error -> the user stays signed in, the sheet stays open, shows `OfflineBanner`
 *        (`common:state.offline`) and a button `common:state.retry`;
 *      5xx -> stays signed in, alert `testID="account-logout-all-error"` with `common:errors.generic`;
 *      429 -> stays signed in, same alert (rate-limit pattern), confirm disabled while waiting.
 *    Confirm is disabled while the request is pending.
 *  - Buttons and the input have height / minHeight >= sizes.touchTarget.
 *  - Strings (it and en): settings.json `account.title` (exists), `account.profile.{name,save,errors.
 *    {nameRequired,nameTooLong}}`, `account.session.{logoutAll,logoutAllConfirm,logoutAllAction,cancel}`.
 *  - Focus trap and return of the sheet are FormSheet's own (ADR 007, tested in its suite).
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse, http } from "msw";
import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";

import { useMe } from "@/features/auth/useMe";
import { tokenStore } from "@/features/auth/tokenStore";
import { i18n } from "@/i18n";
import { sizes } from "@/theme";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { LOGOUT_URL } from "@/test/authHandlers";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { ME_URL, mockMe } from "@/test/sessionHandlers";
import { server } from "@/test/server";
import { setWidth } from "@/test/viewport";

import { AccountScreen } from "./AccountScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const LOGOUT_ALL_URL = LOGOUT_URL.replace("/auth/logout", "/auth/logout-all");
const EMAIL = "owner@example.test";
const NAME = "Matteo Rossi";

type Body = Record<string, unknown>;

/** Registers `PUT /me` (answers the updated MeResponse); returns the recorded bodies. */
function mockPutMe(resolver?: (body: Body) => Response | Promise<Response>) {
  const bodies: Body[] = [];
  server.use(
    http.put(ME_URL, async ({ request }) => {
      const body = (await request.json()) as Body;
      bodies.push(body);
      if (resolver) return resolver(body);
      return HttpResponse.json({
        id: "11111111-1111-4111-8111-111111111111",
        email: EMAIL,
        emailVerified: true,
        memberships: [],
        ...body,
      });
    }),
  );
  return bodies;
}

/** Registers `POST /auth/logout-all` (204 by default); returns a call counter. */
function mockLogoutAll(
  resolver: () => Response | Promise<Response> = () => new HttpResponse(null, { status: 204 }),
) {
  const calls = { n: 0 };
  server.use(
    http.post(LOGOUT_ALL_URL, async () => {
      calls.n += 1;
      return resolver();
    }),
  );
  return calls;
}

function NameProbe() {
  const { data } = useMe();
  return <Text testID="me-name-probe">{data?.fullName ?? "-"}</Text>;
}
function ScreenWithProbe() {
  return (
    <>
      <AccountScreen />
      <NameProbe />
    </>
  );
}

const open = async (screenComponent: () => React.ReactElement = () => <AccountScreen />) => {
  mockMe(true, EMAIL);
  const rendered = await renderRoutesWithSession(
    {
      index: pageStub("oggi"),
      login: pageStub("login"),
      "settings/index": pageStub("settings"),
      "settings/account": screenComponent,
    },
    "/settings/account",
  );
  return rendered;
};

const nameInput = () => screen.getByTestId("account-name");
const saveButton = () => screen.getByRole("button", { name: t("settings:account.profile.save") });
const logoutAllButton = () => screen.getByTestId("account-logout-all");
const sheet = () => within(screen.getByTestId("form-sheet"));
const confirmButton = () =>
  sheet().getByRole("button", { name: t("settings:account.session.logoutAllAction") });
const heightOf = (el: { props: { style?: unknown } }) => {
  const s = StyleSheet.flatten(el.props.style as never) as Record<string, number | undefined>;
  return Math.max(s?.height ?? 0, s?.minHeight ?? 0);
};

const type = async (value: string) => {
  await fireEvent.changeText(nameInput(), value);
};
const save = async () => {
  await fireEvent.press(saveButton());
};
const openSheet = async () => {
  await fireEvent.press(logoutAllButton());
  await screen.findByTestId("form-sheet");
};
const confirm = async () => {
  await fireEvent.press(confirmButton());
};

beforeEach(async () => {
  onlineManager.setOnline(true);
  await setWidth(1280);
});
afterEach(() => {
  onlineManager.setOnline(true);
  tokenStore.clear("logout");
});

describe("AccountScreen strings", () => {
  it.each(["it", "en"])("settings.json (%s) has the account keys", (lng) => {
    for (const key of [
      "account.profile.name",
      "account.profile.save",
      "account.profile.errors.nameRequired",
      "account.profile.errors.nameTooLong",
      "account.session.logoutAll",
      "account.session.logoutAllConfirm",
      "account.session.logoutAllAction",
      "account.session.cancel",
    ]) {
      expect(i18n.exists(key, { ns: "settings", lng })).toBe(true);
    }
  });
});

describe("AccountScreen profile (AC 1)", () => {
  it("shows the e-mail as text and the name in the input; the placeholder is gone", async () => {
    await open();
    expect(await screen.findByText(EMAIL)).toBeTruthy();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    expect(screen.getByTestId("account-screen")).toBeTruthy();
    expect(screen.getByTestId("settings-back")).toBeTruthy();
    expect(screen.getByRole("header", { name: t("settings:account.title") })).toBeTruthy();
    expect(screen.queryByDisplayValue(EMAIL)).toBeNull();
    expect(screen.getByRole("button", { name: t("auth:logout.button") })).toBeTruthy();
  });

  it("save is disabled until the name changes, and again when it is restored", async () => {
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    expect(isDisabled(saveButton())).toBe(true);
    await type("Marta Bianchi");
    expect(isDisabled(saveButton())).toBe(false);
    await type(NAME);
    expect(isDisabled(saveButton())).toBe(true);
  });
});

describe("AccountScreen save (AC 2, 3)", () => {
  it("sends one PUT /me with the new trimmed name and the unchanged locale, and updates the cache", async () => {
    const bodies = mockPutMe();
    await open(() => <ScreenWithProbe />);
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await type("  Marta Bianchi ");
    await save();
    await waitFor(() =>
      expect(screen.getByTestId("me-name-probe")).toHaveTextContent("Marta Bianchi"),
    );
    expect(bodies).toEqual([{ fullName: "Marta Bianchi", locale: "it" }]);
    await settle();
    expect(bodies).toHaveLength(1);
    expect(isDisabled(saveButton())).toBe(true);
  });

  it("sends one request for two submissions in the same tick", async () => {
    const bodies = mockPutMe();
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await type("Marta Bianchi");
    await act(async () => {
      fireEvent(nameInput(), "submitEditing");
      fireEvent(nameInput(), "submitEditing");
    });
    await settle();
    expect(bodies).toHaveLength(1);
  });

  it.each([
    ["empty", ""],
    ["whitespace", "   "],
  ])("%s name: field error, nothing sent", async (_n, value) => {
    const bodies = mockPutMe();
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await type(value);
    await save();
    const error = await screen.findByTestId("account-name-error");
    expect(within(error).getByText(t("settings:account.profile.errors.nameRequired"))).toBeTruthy();
    expect(nameInput().props["aria-invalid"]).toBe(true);
    await settle();
    expect(bodies).toHaveLength(0);
  });

  it("a name over 120 characters: field error, nothing sent; editing clears the error", async () => {
    const bodies = mockPutMe();
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await type("a".repeat(121));
    await save();
    const error = await screen.findByTestId("account-name-error");
    expect(within(error).getByText(t("settings:account.profile.errors.nameTooLong"))).toBeTruthy();
    expect(bodies).toHaveLength(0);
    await type("Marta");
    expect(screen.queryByTestId("account-name-error")).toBeNull();
  });

  it("400 VALIDATION_ERROR on fullName shows the server message under the field", async () => {
    mockPutMe(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "fullName", message: "Server says no" }],
      }),
    );
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await type("Marta");
    await save();
    const error = await screen.findByTestId("account-name-error");
    expect(within(error).getByText("Server says no")).toBeTruthy();
    expect(nameInput().props.value).toBe("Marta");
    expect(isDisabled(saveButton())).toBe(false);
  });

  it("a 500 shows a form alert with the generic message and keeps the typed name", async () => {
    mockPutMe(() => problem(500, "INTERNAL_ERROR"));
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await type("Marta");
    await save();
    const alert = await screen.findByTestId("account-form-error");
    expect(within(alert).getByText(new RegExp(t("common:errors.generic")))).toBeTruthy();
    expect(nameInput().props.value).toBe("Marta");
  });
});

describe("AccountScreen logout from all devices (AC 4, 5)", () => {
  it("asks for confirmation; Annulla closes the sheet and sends nothing", async () => {
    const calls = mockLogoutAll();
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await openSheet();
    expect(sheet().getByText(t("settings:account.session.logoutAllConfirm"))).toBeTruthy();
    await fireEvent.press(
      sheet().getByRole("button", { name: t("settings:account.session.cancel") }),
    );
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    await settle();
    expect(calls.n).toBe(0);
    expect(screen.getByTestId("account-screen")).toBeTruthy();
  });

  it.each([
    ["204", () => new HttpResponse(null, { status: 204 })],
    ["401", () => problem(401, "UNAUTHORIZED")],
  ])("%s: one request, then the local sign-out and Login", async (_n, resolver) => {
    const calls = mockLogoutAll(resolver);
    const { client } = await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await openSheet();
    await confirm();
    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(1);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it("disables confirm while pending and sends one request for a repeated press", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const calls = mockLogoutAll(async () => {
      await gate;
      return new HttpResponse(null, { status: 204 });
    });
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await openSheet();
    await confirm();
    await waitFor(() => expect(isDisabled(confirmButton())).toBe(true));
    await confirm();
    await act(async () => release());
    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(1);
  });

  it("network error: stays signed in, the sheet says so and offers Riprova", async () => {
    let fail = true;
    const calls = mockLogoutAll(() => {
      if (fail) return HttpResponse.error();
      return new HttpResponse(null, { status: 204 });
    });
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await openSheet();
    await confirm();
    expect(await sheet().findByText(t("common:state.offline"))).toBeTruthy();
    expect(screen.queryByText("Page login")).toBeNull();
    expect(tokenStore.get()).not.toBeNull();
    const retry = sheet().getByRole("button", { name: t("common:state.retry") });
    fail = false;
    await fireEvent.press(retry);
    expect(await screen.findByText("Page login")).toBeTruthy();
    expect(calls.n).toBe(2);
  });

  it("5xx: stays signed in with an alert in the sheet", async () => {
    const calls = mockLogoutAll(() => problem(500, "INTERNAL_ERROR"));
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await openSheet();
    await confirm();
    const alert = await screen.findByTestId("account-logout-all-error");
    expect(within(alert).getByText(new RegExp(t("common:errors.generic")))).toBeTruthy();
    expect(screen.queryByText("Page login")).toBeNull();
    expect(tokenStore.get()).not.toBeNull();
    expect(calls.n).toBe(1);
  });

  it("429: stays signed in, alert shown, confirm disabled while waiting", async () => {
    const calls = mockLogoutAll(() =>
      problem(429, "RATE_LIMITED", { headers: { "Retry-After": "30" } }),
    );
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await openSheet();
    await confirm();
    expect(await screen.findByTestId("account-logout-all-error")).toBeTruthy();
    expect(isDisabled(confirmButton())).toBe(true);
    expect(screen.queryByText("Page login")).toBeNull();
    await confirm();
    await settle();
    expect(calls.n).toBe(1);
  });
});

describe("AccountScreen states and sizes (AC 6)", () => {
  it("read error: ErrorState with retry, back button kept", async () => {
    await renderRoutesWithSession(
      { index: pageStub("oggi"), "settings/account": () => <AccountScreen /> },
      "/",
    );
    server.use(http.get(ME_URL, () => problem(500, "INTERNAL_ERROR")));
    await act(async () => router.push("/settings/account"));
    expect(await screen.findByText(t("common:state.error"))).toBeTruthy();
    expect(screen.getByTestId("settings-back")).toBeTruthy();
    expect(screen.getByRole("button", { name: t("common:state.retry") })).toBeTruthy();
    expect(screen.queryByTestId("account-name")).toBeNull();
  });

  it("network failure on /me: offline banner, not the server-error state", async () => {
    await renderRoutesWithSession(
      { index: pageStub("oggi"), "settings/account": () => <AccountScreen /> },
      "/",
    );
    server.use(http.get(ME_URL, () => HttpResponse.error()));
    await act(async () => router.push("/settings/account"));
    expect(await screen.findByText(t("common:state.offline"))).toBeTruthy();
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("offline: banner shown and save disabled", async () => {
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    await type("Marta");
    await act(async () => onlineManager.setOnline(false));
    expect(await screen.findByText(t("common:state.offline"))).toBeTruthy();
    expect(isDisabled(saveButton())).toBe(true);
  });

  it("buttons and the input are at least the touch target high, and named", async () => {
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    for (const el of [
      nameInput(),
      saveButton(),
      logoutAllButton(),
      screen.getByRole("button", { name: t("auth:logout.button") }),
    ]) {
      expect(heightOf(el)).toBeGreaterThanOrEqual(sizes.touchTarget);
    }
    expect(screen.getByRole("button", { name: t("settings:account.session.logoutAll") })).toBe(
      logoutAllButton(),
    );
    await openSheet();
    for (const name of [
      t("settings:account.session.logoutAllAction"),
      t("settings:account.session.cancel"),
    ]) {
      expect(heightOf(sheet().getByRole("button", { name }))).toBeGreaterThanOrEqual(
        sizes.touchTarget,
      );
    }
  });

  it("mounts the change password section between Profilo and Sessione (05b-06)", async () => {
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    const ids = ["account-name", "account-password", "account-logout-all"];
    const root = screen.root;
    expect(root).not.toBeNull();
    const order = (
      root?.queryAll((n) => typeof n.props.testID === "string" && ids.includes(n.props.testID)) ??
      []
    ).map((n) => n.props.testID as string);
    expect([...new Set(order)]).toEqual(ids);
  });

  it("works at 375 px too", async () => {
    await setWidth(375);
    await open();
    await waitFor(() => expect(nameInput().props.value).toBe(NAME));
    expect(saveButton()).toBeTruthy();
    expect(logoutAllButton()).toBeTruthy();
  });
});
