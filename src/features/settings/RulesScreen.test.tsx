/**
 * Task 05b-04: RulesScreen, section "Conferma" as ONE switch saved at once
 * (docs/tasks/05b-fixes-04-rules-switch.md, ACs 1-6; chapter 05b Shared conventions;
 * docs/architecture.md, Error handling). It REPLACES the task 03-05 tests of the segmented control
 * with "Salva modifiche" / "Annulla" bar, which the chapter removes.
 *
 * Contract of `src/features/settings/RulesScreen.tsx` (named export `RulesScreen`, no props):
 *  - Root `testID="rules-screen"`, header `settings:rules.title`, section title
 *    `settings:rules.confirmation.title`. Only this section exists (no textbox).
 *  - OWNER: a `Switch` `testID="rules-auto-confirm"`, role `switch`, accessible name
 *    `settings:rules.confirmation.switchLabel`, on for AUTO and off for MANUAL (AC 1, 6). The helper
 *    text follows the state: `settings:rules.confirmation.helperOn` / `helperOff`. No radio, no
 *    radiogroup, no save / cancel / "unsaved" text, ever (AC 3).
 *  - Toggling sends ONE `PUT /restaurant/booking-settings` (body: all settings as read, new
 *    `confirmationMode` AUTO on / MANUAL off, the version read), at once (AC 2). While saving the
 *    switch shows the new value and is disabled (also while offline). On 200 the polite live region
 *    `testID="rules-status"` shows `settings:rules.confirmation.statusOn` / `statusOff` (AC 3).
 *  - Failure: the switch goes back to the server value (AC 4) with the form alert
 *    `testID="rules-form-error"` (role alert): 409 `common:errors.CONCURRENT_MODIFICATION` (settings
 *    read again, next toggle uses the new version); 403 `ReadOnlyNotice` and `/me` read again;
 *    422 / 5xx `common:errors.generic` + traceId; network error `OfflineBanner`.
 *  - Loading, read error, offline and role-loading states as before; non-OWNER (AC 5): ReadOnlyNotice
 *    and the current mode as text `settings:rules.confirmation.options.<MODE>`, no switch.
 * New keys (it and en, `settings.json`): rules.confirmation.{switchLabel,helperOn,helperOff,
 * statusOn,statusOff}.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { SETUP_URLS, bookingSettingsFixture, intercept, mockSetupApi } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { RulesScreen } from "./RulesScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const open = (options: Parameters<typeof renderRoutesWithSession>[2] = {}) =>
  renderRoutesWithSession(
    { index: pageStub("oggi"), "settings/rules": RulesScreen },
    "/settings/rules",
    options,
  );

const switchName = () => t("settings:rules.confirmation.switchLabel");
const theSwitch = () => screen.getByRole("switch", { name: switchName() });
const querySwitches = () => screen.queryAllByRole("switch");
// A RN Switch host exposes `disabled` as a prop; a custom wrapper may use accessibilityState.
const switchDisabled = (el: { props: { disabled?: unknown; accessibilityState?: unknown } }) =>
  el.props.disabled === true || isDisabled(el);
const isOn = (el: { props: { value?: unknown; accessibilityState?: unknown } }) =>
  typeof el.props.value === "boolean"
    ? el.props.value
    : (el.props.accessibilityState as { checked?: boolean } | undefined)?.checked === true;
const helper = (on: boolean) =>
  t(on ? "settings:rules.confirmation.helperOn" : "settings:rules.confirmation.helperOff");
const status = (on: boolean) =>
  t(on ? "settings:rules.confirmation.statusOn" : "settings:rules.confirmation.statusOff");
const noBar = () => {
  expect(screen.queryByRole("button", { name: t("settings:rules.actions.save") })).toBeNull();
  expect(screen.queryByRole("button", { name: t("settings:rules.actions.cancel") })).toBeNull();
  expect(screen.queryByText(t("settings:rules.unsaved"))).toBeNull();
};
const roleOf = (el: { props: { accessibilityRole?: string; role?: string } }) =>
  el.props.accessibilityRole ?? el.props.role;
const putsOf = (api: ReturnType<typeof mockSetupApi>) =>
  api.requestsTo("PUT", "/restaurant/booking-settings");

async function openLoaded(options: Parameters<typeof renderRoutesWithSession>[2] = {}) {
  const view = await open(options);
  await screen.findByRole("switch", { name: switchName() });
  return view;
}

// 05b-09: the switch is the app's ToggleSwitch (a pressable), so toggling is a press.
async function toggle(_value: boolean) {
  await fireEvent.press(theSwitch());
}

function gate() {
  let release: () => void = () => {};
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release: () => release() };
}

const MANUAL_SETTINGS = { ...bookingSettingsFixture, confirmationMode: "MANUAL" as const };

beforeEach(async () => {
  await setWidth(375);
});

afterEach(async () => {
  await act(async () => {
    onlineManager.setOnline(true);
  });
});

describe("RulesScreen content", () => {
  it.each([375, 1280])("shows the switch on for AUTO, no save bar, at %i px", async (width) => {
    await setWidth(width);
    mockSetupApi();
    await openLoaded();
    expect(screen.getByTestId("rules-screen")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: t("settings:rules.title") })).toBeOnTheScreen();
    expect(screen.getByText(t("settings:rules.confirmation.title"))).toBeOnTheScreen();
    expect(screen.getByTestId("rules-auto-confirm")).toBeOnTheScreen();
    expect(isOn(theSwitch())).toBe(true);
    expect(screen.getByText(helper(true))).toBeOnTheScreen();
    expect(screen.queryByText(helper(false))).toBeNull();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.queryByTestId("rules-confirmation")).toBeNull();
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    noBar();
  });

  it("is off with the off helper when the server says MANUAL", async () => {
    mockSetupApi({ bookingSettings: MANUAL_SETTINGS });
    await openLoaded();
    expect(isOn(theSwitch())).toBe(false);
    expect(screen.getByText(helper(false))).toBeOnTheScreen();
    expect(screen.queryByText(helper(true))).toBeNull();
  });

  it("renders in the dark scheme", async () => {
    mockSetupApi();
    await openLoaded({ scheme: "dark" });
    expect(screen.getByTestId("rules-screen")).toBeOnTheScreen();
  });

  it("has an always-mounted, empty, polite live region that is not an alert", async () => {
    mockSetupApi();
    await openLoaded();
    const region = screen.getByTestId("rules-status");
    expect(region.props.accessibilityLiveRegion).toBe("polite");
    expect(region.children).toHaveLength(0);
    expect(roleOf(region)).not.toBe("alert");
    expect(screen.queryByTestId("rules-form-error")).toBeNull();
  });

  it("renders only the confirmation section (no other rules)", async () => {
    mockSetupApi();
    await openLoaded();
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("RulesScreen states", () => {
  it("shows loading with the container already there", async () => {
    mockSetupApi();
    const held = gate();
    intercept("get", SETUP_URLS.bookingSettings, async () => {
      await held.promise;
      return undefined;
    });
    await open();
    expect(screen.getByTestId("rules-screen")).toBeOnTheScreen();
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    expect(querySwitches()).toHaveLength(0);
    held.release();
    await screen.findByRole("switch", { name: switchName() });
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the error state with the trace id and retries", async () => {
    mockSetupApi();
    const calls = intercept("get", SETUP_URLS.bookingSettings, ({ n }) =>
      n === 1 ? problem(500, "INTERNAL_ERROR", { traceId: "trace-rules-1" }) : undefined,
    );
    await open();
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(screen.getByText(/trace-rules-1/)).toBeOnTheScreen();
    expect(querySwitches()).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
    await screen.findByRole("switch", { name: switchName() });
    expect(calls.n).toBe(2);
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("shows the offline banner when the read fails on the network", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.bookingSettings, () => HttpResponse.error());
    await open();
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(querySwitches()).toHaveLength(0);
  });

  it("offline: banner, the switch is disabled and nothing is sent", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await act(async () => {
      onlineManager.setOnline(false);
    });
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(switchDisabled(theSwitch())).toBe(true);
    expect(isOn(theSwitch())).toBe(true);
    await toggle(false);
    await settle(20);
    expect(putsOf(api)).toHaveLength(0);
    expect(isOn(theSwitch())).toBe(true);

    await act(async () => {
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(switchDisabled(theSwitch())).toBe(false));
  });

  it("shows no switch or read-only notice while the role is loading", async () => {
    mockSetupApi();
    const meGate = gate();
    await open({ meGate: meGate.promise });
    await settle(20);
    expect(screen.getByTestId("rules-screen")).toBeOnTheScreen();
    expect(querySwitches()).toHaveLength(0);
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    meGate.release();
    expect(await screen.findByRole("switch", { name: switchName() })).toBeOnTheScreen();
  });
});

describe("RulesScreen save at once", () => {
  it("toggling off sends one PUT at once with the read version, then announces it", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await toggle(false);

    const region = screen.getByTestId("rules-status");
    expect(await within(region).findByText(status(false))).toBeOnTheScreen();
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toEqual({ ...bookingSettingsFixture, confirmationMode: "MANUAL" });
    expect(isOn(theSwitch())).toBe(false);
    expect(screen.getByText(helper(false))).toBeOnTheScreen();
    expect(screen.queryByTestId("rules-form-error")).toBeNull();
    expect(region.props.accessibilityLiveRegion).toBe("polite");
    noBar();
  });

  it("toggling on sends AUTO and announces it", async () => {
    const api = mockSetupApi({ bookingSettings: MANUAL_SETTINGS });
    await openLoaded();
    await toggle(true);
    expect(
      await within(screen.getByTestId("rules-status")).findByText(status(true)),
    ).toBeOnTheScreen();
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toMatchObject({ confirmationMode: "AUTO" });
    expect(isOn(theSwitch())).toBe(true);
    expect(screen.getByText(helper(true))).toBeOnTheScreen();
    noBar();
  });

  it("keeps non-default values as read and sends the new version on the next toggle", async () => {
    const custom = {
      ...bookingSettingsFixture,
      paymentPolicy: "CARD_GUARANTEE" as const,
      noShowFeeCents: 2500,
      reminderChannels: ["EMAIL", "SMS"] as ("EMAIL" | "SMS")[],
      reminderOffsetsMin: [60, 1440],
      version: 7,
    };
    const api = mockSetupApi({ bookingSettings: custom });
    await openLoaded();
    await toggle(false);
    await screen.findByText(status(false));
    await waitFor(() =>
      expect(api.requestsTo("GET", "/restaurant/booking-settings")).toHaveLength(2),
    );
    await waitFor(() => expect(switchDisabled(theSwitch())).toBe(false));

    await toggle(true);
    await waitFor(() => expect(putsOf(api)).toHaveLength(2));
    expect(putsOf(api)[0]?.body).toEqual({ ...custom, confirmationMode: "MANUAL" });
    expect(putsOf(api)[1]?.body).toEqual({ ...custom, confirmationMode: "AUTO", version: 8 });
  });

  it("while saving the switch shows the new value, is disabled, and a second toggle is ignored", async () => {
    mockSetupApi();
    const held = gate();
    const calls = intercept("put", SETUP_URLS.bookingSettings, async () => {
      await held.promise;
      return undefined;
    });
    await openLoaded();
    await toggle(false);
    expect(isOn(theSwitch())).toBe(false);
    expect(switchDisabled(theSwitch())).toBe(true);
    await toggle(true);
    held.release();
    await screen.findByText(status(false));
    expect(calls.n).toBe(1);
    expect(isOn(theSwitch())).toBe(false);
    await waitFor(() => expect(switchDisabled(theSwitch())).toBe(false));
  });
});

describe("RulesScreen server errors", () => {
  it("409: switch back to the server value, conflict alert, settings read again, next toggle uses the new version", async () => {
    const api = mockSetupApi({ bookingSettings: { ...MANUAL_SETTINGS, version: 2 } });
    intercept("put", SETUP_URLS.bookingSettings, ({ n }) => {
      if (n !== 1) return undefined;
      // Another device saved first: still MANUAL on the server, other rule changed, version 3.
      api.state.bookingSettings = { ...api.state.bookingSettings, maxPartySize: 12, version: 3 };
      return problem(409, "CONCURRENT_MODIFICATION");
    });
    await openLoaded();
    expect(isOn(theSwitch())).toBe(false);
    await toggle(true);

    const alert = await screen.findByTestId("rules-form-error");
    expect(roleOf(alert)).toBe("alert");
    expect(within(alert).getByText(t("common:errors.CONCURRENT_MODIFICATION"))).toBeOnTheScreen();
    await waitFor(() =>
      expect(api.requestsTo("GET", "/restaurant/booking-settings")).toHaveLength(2),
    );
    await waitFor(() => expect(isOn(theSwitch())).toBe(false));
    expect(screen.getByText(helper(false))).toBeOnTheScreen();
    expect(within(screen.getByTestId("rules-status")).queryByText(status(true))).toBeNull();
    await waitFor(() => expect(switchDisabled(theSwitch())).toBe(false));

    await toggle(true);
    await within(screen.getByTestId("rules-status")).findByText(status(true));
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toMatchObject({
      confirmationMode: "AUTO",
      maxPartySize: 12,
      version: 3,
    });
    expect(screen.queryByTestId("rules-form-error")).toBeNull();
  });

  it("403: read-only notice, /me read again, switch back to the server value", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.bookingSettings, () => problem(403, "FORBIDDEN"));
    const { meCalls } = await openLoaded();
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    expect(meCalls.n).toBe(1);
    await toggle(false);
    await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
    await waitFor(() => expect(meCalls.n).toBeGreaterThanOrEqual(2));
  });

  it.each([
    [
      "422 payment code",
      () => problem(422, "PAYMENT_NOT_CONFIGURED", { traceId: "trace-rules-422" }),
      "trace-rules-422",
    ],
    [
      "500",
      () => problem(500, "INTERNAL_ERROR", { traceId: "trace-rules-500" }),
      "trace-rules-500",
    ],
  ])(
    "%s: generic alert with the trace id, switch back to the server value, can retry",
    async (_name, answer, traceId) => {
      const api = mockSetupApi();
      intercept("put", SETUP_URLS.bookingSettings, ({ n }) => (n === 1 ? answer() : undefined));
      await openLoaded();
      await toggle(false);

      const alert = await screen.findByTestId("rules-form-error");
      expect(roleOf(alert)).toBe("alert");
      expect(within(alert).getByText(t("common:errors.generic"))).toBeOnTheScreen();
      expect(alert).toHaveTextContent(traceId, { exact: false });
      await waitFor(() => expect(isOn(theSwitch())).toBe(true));
      expect(switchDisabled(theSwitch())).toBe(false);
      expect(within(screen.getByTestId("rules-status")).queryByText(status(false))).toBeNull();

      await toggle(false);
      await within(screen.getByTestId("rules-status")).findByText(status(false));
      expect(screen.queryByTestId("rules-form-error")).toBeNull();
      expect(putsOf(api)).toHaveLength(1);
    },
  );

  it("network error on save: offline banner, switch back to the server value", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.bookingSettings, () => HttpResponse.error());
    await openLoaded();
    await toggle(false);

    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    await waitFor(() => expect(isOn(theSwitch())).toBe(true));
    expect(within(screen.getByTestId("rules-status")).queryByText(status(false))).toBeNull();
  });
});

describe("RulesScreen read-only", () => {
  it.each(["MANAGER", "STAFF"] as const)(
    "%s sees the mode as text, no switch, no save",
    async (role) => {
      const api = mockSetupApi({
        bookingSettings: { ...bookingSettingsFixture, confirmationMode: "MANUAL" },
      });
      await open({ roles: role });
      expect(
        await screen.findByText(t("settings:rules.confirmation.options.MANUAL")),
      ).toBeOnTheScreen();
      expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen();
      expect(screen.queryByText(t("settings:rules.confirmation.options.AUTO"))).toBeNull();
      expect(screen.queryByTestId("rules-auto-confirm")).toBeNull();
      expect(querySwitches()).toHaveLength(0);
      expect(screen.queryAllByRole("radio")).toHaveLength(0);
      noBar();
      await settle(20);
      expect(putsOf(api)).toHaveLength(0);
    },
  );

  it("shows the automatic mode as text for a read-only user", async () => {
    mockSetupApi();
    await open({ roles: "STAFF" });
    expect(
      await screen.findByText(t("settings:rules.confirmation.options.AUTO")),
    ).toBeOnTheScreen();
  });
});
