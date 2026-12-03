/**
 * Task 03-05: RulesScreen, section "Conferma" (docs/tasks/03-setup-05-restaurant-rules.md; chapter
 * 03 Shared conventions; docs/architecture.md, Error handling).
 *
 * Design decision (stitch_design/impostazioni_regole_* and impostazioni_mobile_*): the design
 * edits Regole with a "Salva modifiche" / "Annulla" footer that only appears with unsaved changes
 * ("Modifiche non salvate"); choosing "Automatica" / "Manuale" does not save by itself. So the
 * mode is SAVED WITH A BUTTON, not on change. Only the "Conferma" section exists in this chapter
 * (party size, window, cut-off, duration are out of scope and not rendered).
 *
 * Contract of `src/features/settings/RulesScreen.tsx` (named export `RulesScreen`, no props;
 * `app/(app)/settings/rules.tsx` renders it):
 *  - Root `testID="rules-screen"`, always rendered. A header (role header) named
 *    `settings:rules.title`, a section title text `settings:rules.confirmation.title`.
 *  - Data: `useBookingSettings()` / `useUpdateConfirmationMode()` (./api), role from `useRole()`.
 *    While the role loads: no radio, no save, no ReadOnlyNotice.
 *  - OWNER: `SegmentedControl` with `testID="rules-confirmation"`, label
 *    `settings:rules.confirmation.label`, options named `settings:rules.confirmation.options.AUTO`
 *    and `...options.MANUAL`; the server value is checked. Choosing an option sends nothing.
 *    While the choice differs from the server value ("dirty"): text `settings:rules.unsaved` and the
 *    buttons `settings:rules.actions.save` / `settings:rules.actions.cancel` (role button) are
 *    rendered; when pristine neither button is rendered. Cancel restores the server value, no
 *    request. Save sends ONE `PUT /restaurant/booking-settings` (see api.test.tsx for the body),
 *    disabled while pending (and while offline).
 *  - Success: always-mounted polite live region `testID="rules-status"` (accessibilityLiveRegion
 *    "polite", not an alert, empty until then) shows `settings:rules.saved`; the saved value stays
 *    checked and the buttons disappear (no longer dirty).
 *  - One form alert `testID="rules-form-error"` (role alert), cleared on the next attempt:
 *      409 CONCURRENT_MODIFICATION: `common:errors.CONCURRENT_MODIFICATION`; the settings are read
 *        again and the SERVER value is shown again (the unsaved choice is dropped); the next save
 *        uses the new version;
 *      403 FORBIDDEN: `ReadOnlyNotice` and `['me']` read again;
 *      422 (payment codes), 5xx, unknown: `common:errors.generic` with the traceId; the choice stays
 *        so the user can retry;
 *      network error: `OfflineBanner` (`common:state.offline`), choice kept.
 *  - Loading (progressbar), read error (`ErrorState`, traceId, retry) and offline
 *    (`OfflineBanner`, `onlineManager` too) as in RestaurantScreen.
 *  - Non-OWNER: `ReadOnlyNotice`, the current mode as text (`...options.<MODE>`), no radiogroup,
 *    no radio, no save / cancel.
 *
 * settings.json keys (it and en) under `rules`: title (exists), confirmation.{title,label,
 * options.AUTO,options.MANUAL}, actions.{save,cancel}, unsaved, saved.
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

type Mode = "AUTO" | "MANUAL";

const open = (options: Parameters<typeof renderRoutesWithSession>[2] = {}) =>
  renderRoutesWithSession(
    { index: pageStub("oggi"), "settings/rules": RulesScreen },
    "/settings/rules",
    options,
  );

const radio = (mode: Mode) =>
  screen.getByRole("radio", { name: t(`settings:rules.confirmation.options.${mode}`) });
const queryRadios = () => screen.queryAllByRole("radio");
const saveButton = () => screen.getByRole("button", { name: t("settings:rules.actions.save") });
const querySave = () => screen.queryByRole("button", { name: t("settings:rules.actions.save") });
const queryCancel = () =>
  screen.queryByRole("button", { name: t("settings:rules.actions.cancel") });
const checkedModes = () =>
  (["AUTO", "MANUAL"] as const).filter(
    (mode) => (radio(mode).props.accessibilityState as { checked?: boolean }).checked === true,
  );
const roleOf = (el: { props: { accessibilityRole?: string; role?: string } }) =>
  el.props.accessibilityRole ?? el.props.role;
const putsOf = (api: ReturnType<typeof mockSetupApi>) =>
  api.requestsTo("PUT", "/restaurant/booking-settings");

async function openLoaded(options: Parameters<typeof renderRoutesWithSession>[2] = {}) {
  const view = await open(options);
  await screen.findByTestId("rules-confirmation");
  return view;
}

async function choose(mode: Mode) {
  await fireEvent.press(radio(mode));
}

beforeEach(async () => {
  await setWidth(375);
});

afterEach(async () => {
  await act(async () => {
    onlineManager.setOnline(true);
  });
});

describe("RulesScreen content", () => {
  it.each([375, 1280])(
    "shows the section with the server mode selected at %i px",
    async (width) => {
      await setWidth(width);
      mockSetupApi();
      await openLoaded();
      expect(screen.getByTestId("rules-screen")).toBeOnTheScreen();
      expect(screen.getByRole("header", { name: t("settings:rules.title") })).toBeOnTheScreen();
      expect(screen.getByText(t("settings:rules.confirmation.title"))).toBeOnTheScreen();
      const group = screen.getByTestId("rules-confirmation");
      expect(group.props.accessibilityRole).toBe("radiogroup");
      expect(group.props.accessibilityLabel).toBe(t("settings:rules.confirmation.label"));
      expect(within(group).getAllByRole("radio")).toHaveLength(2);
      expect(checkedModes()).toEqual(["AUTO"]);
      expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    },
  );

  it("selects MANUAL when the server says MANUAL", async () => {
    mockSetupApi({ bookingSettings: { ...bookingSettingsFixture, confirmationMode: "MANUAL" } });
    await openLoaded();
    expect(checkedModes()).toEqual(["MANUAL"]);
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
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("RulesScreen states", () => {
  it("shows loading with the container already there", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", SETUP_URLS.bookingSettings, async () => {
      await gate;
      return undefined;
    });
    await open();
    expect(screen.getByTestId("rules-screen")).toBeOnTheScreen();
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    expect(queryRadios()).toHaveLength(0);
    release();
    await screen.findByTestId("rules-confirmation");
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
    expect(queryRadios()).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
    await screen.findByTestId("rules-confirmation");
    expect(calls.n).toBe(2);
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("shows the offline banner when the read fails on the network", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.bookingSettings, () => HttpResponse.error());
    await open();
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(queryRadios()).toHaveLength(0);
  });

  it("offline: banner, value stays, save disabled and nothing is sent", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await choose("MANUAL");
    await act(async () => {
      onlineManager.setOnline(false);
    });
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(checkedModes()).toEqual(["MANUAL"]);
    expect(isDisabled(saveButton())).toBe(true);
    await fireEvent.press(saveButton());
    await settle(20);
    expect(putsOf(api)).toHaveLength(0);

    await act(async () => {
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
  });

  it("shows no radio, save or read-only notice while the role is loading", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const meGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await open({ meGate });
    await settle(20);
    expect(screen.getByTestId("rules-screen")).toBeOnTheScreen();
    expect(queryRadios()).toHaveLength(0);
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    release();
    expect(await screen.findByTestId("rules-confirmation")).toBeOnTheScreen();
  });
});

describe("RulesScreen save", () => {
  it("choosing an option sends nothing and shows the unsaved changes controls", async () => {
    const api = mockSetupApi();
    await openLoaded();
    expect(querySave()).toBeNull();
    expect(queryCancel()).toBeNull();
    expect(screen.queryByText(t("settings:rules.unsaved"))).toBeNull();

    await choose("MANUAL");
    expect(checkedModes()).toEqual(["MANUAL"]);
    expect(screen.getByText(t("settings:rules.unsaved"))).toBeOnTheScreen();
    expect(saveButton()).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: t("settings:rules.actions.cancel") }),
    ).toBeOnTheScreen();
    await settle(20);
    expect(putsOf(api)).toHaveLength(0);
  });

  it("choosing the server value again is not a change", async () => {
    mockSetupApi();
    await openLoaded();
    await choose("MANUAL");
    await choose("AUTO");
    expect(querySave()).toBeNull();
    expect(screen.queryByText(t("settings:rules.unsaved"))).toBeNull();
  });

  it("save sends one PUT with every other field unchanged and the read version", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await choose("MANUAL");
    await fireEvent.press(saveButton());

    const region = screen.getByTestId("rules-status");
    expect(await within(region).findByText(t("settings:rules.saved"))).toBeOnTheScreen();
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toEqual({ ...bookingSettingsFixture, confirmationMode: "MANUAL" });
    expect(checkedModes()).toEqual(["MANUAL"]);
    expect(querySave()).toBeNull();
    expect(queryCancel()).toBeNull();
    expect(screen.queryByTestId("rules-form-error")).toBeNull();
    expect(region.props.accessibilityLiveRegion).toBe("polite");
  });

  it("keeps non-default values as read and sends the new version on the next save", async () => {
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
    await choose("MANUAL");
    await fireEvent.press(saveButton());
    await screen.findByText(t("settings:rules.saved"));
    await waitFor(() =>
      expect(api.requestsTo("GET", "/restaurant/booking-settings")).toHaveLength(2),
    );

    await choose("AUTO");
    await fireEvent.press(saveButton());
    await waitFor(() => expect(putsOf(api)).toHaveLength(2));
    expect(putsOf(api)[0]?.body).toEqual({ ...custom, confirmationMode: "MANUAL" });
    expect(putsOf(api)[1]?.body).toEqual({ ...custom, confirmationMode: "AUTO", version: 8 });
  });

  it("cancel restores the server value and sends nothing", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await choose("MANUAL");
    await fireEvent.press(screen.getByRole("button", { name: t("settings:rules.actions.cancel") }));
    expect(checkedModes()).toEqual(["AUTO"]);
    expect(querySave()).toBeNull();
    await settle(20);
    expect(putsOf(api)).toHaveLength(0);
  });

  it("disables save while pending and sends one request", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = intercept("put", SETUP_URLS.bookingSettings, async () => {
      await gate;
      return undefined;
    });
    await openLoaded();
    await choose("MANUAL");
    await fireEvent.press(saveButton());
    expect(isDisabled(saveButton())).toBe(true);
    await fireEvent.press(saveButton());
    release();
    await screen.findByText(t("settings:rules.saved"));
    expect(calls.n).toBe(1);
  });
});

describe("RulesScreen server errors", () => {
  it("409: conflict alert, settings read again, the server value shown again, next save uses the new version", async () => {
    const api = mockSetupApi({
      bookingSettings: { ...bookingSettingsFixture, confirmationMode: "MANUAL", version: 2 },
    });
    intercept("put", SETUP_URLS.bookingSettings, ({ n }) => {
      if (n !== 1) return undefined;
      // Another device saved first: still MANUAL on the server, other rule changed, version 3.
      api.state.bookingSettings = {
        ...api.state.bookingSettings,
        maxPartySize: 12,
        version: 3,
      };
      return problem(409, "CONCURRENT_MODIFICATION");
    });
    await openLoaded();
    expect(checkedModes()).toEqual(["MANUAL"]);
    await choose("AUTO");
    await fireEvent.press(saveButton());

    const alert = await screen.findByTestId("rules-form-error");
    expect(roleOf(alert)).toBe("alert");
    expect(within(alert).getByText(t("common:errors.CONCURRENT_MODIFICATION"))).toBeOnTheScreen();
    await waitFor(() =>
      expect(api.requestsTo("GET", "/restaurant/booking-settings")).toHaveLength(2),
    );
    await waitFor(() => expect(checkedModes()).toEqual(["MANUAL"]));
    expect(querySave()).toBeNull();
    expect(
      within(screen.getByTestId("rules-status")).queryByText(t("settings:rules.saved")),
    ).toBeNull();

    await choose("AUTO");
    await fireEvent.press(saveButton());
    await screen.findByText(t("settings:rules.saved"));
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toMatchObject({
      confirmationMode: "AUTO",
      maxPartySize: 12,
      version: 3,
    });
    expect(screen.queryByTestId("rules-form-error")).toBeNull();
  });

  it("403: read-only notice and /me read again", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.bookingSettings, () => problem(403, "FORBIDDEN"));
    const { meCalls } = await openLoaded();
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    expect(meCalls.n).toBe(1);
    await choose("MANUAL");
    await fireEvent.press(saveButton());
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
    "%s: generic alert with the trace id, choice kept, can retry",
    async (_name, answer, traceId) => {
      const api = mockSetupApi();
      intercept("put", SETUP_URLS.bookingSettings, ({ n }) => (n === 1 ? answer() : undefined));
      await openLoaded();
      await choose("MANUAL");
      await fireEvent.press(saveButton());

      const alert = await screen.findByTestId("rules-form-error");
      expect(roleOf(alert)).toBe("alert");
      expect(within(alert).getByText(t("common:errors.generic"))).toBeOnTheScreen();
      expect(alert).toHaveTextContent(traceId, { exact: false });
      expect(checkedModes()).toEqual(["MANUAL"]);
      expect(isDisabled(saveButton())).toBe(false);

      await fireEvent.press(saveButton());
      await screen.findByText(t("settings:rules.saved"));
      expect(screen.queryByTestId("rules-form-error")).toBeNull();
      expect(putsOf(api)).toHaveLength(1);
    },
  );

  it("network error on save: offline banner, choice kept", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.bookingSettings, () => HttpResponse.error());
    await openLoaded();
    await choose("MANUAL");
    await fireEvent.press(saveButton());

    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(checkedModes()).toEqual(["MANUAL"]);
    expect(
      within(screen.getByTestId("rules-status")).queryByText(t("settings:rules.saved")),
    ).toBeNull();
  });
});

describe("RulesScreen read-only", () => {
  it.each(["MANAGER", "STAFF"] as const)(
    "%s sees the mode as text, no radio, no save",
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
      expect(screen.queryByTestId("rules-confirmation")).toBeNull();
      expect(queryRadios()).toHaveLength(0);
      expect(querySave()).toBeNull();
      expect(queryCancel()).toBeNull();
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
