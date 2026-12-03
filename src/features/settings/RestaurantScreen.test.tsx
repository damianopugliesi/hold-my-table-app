/**
 * Task 03-05: RestaurantScreen (docs/tasks/03-setup-05-restaurant-rules.md; chapter 03 Shared
 * conventions: Roles, Server state, Error mapping, Forms; docs/architecture.md, Error handling).
 * No Locale design exists (review M10): the layout reuses the Regole form (sections, inputs,
 * "Salva modifiche" / "Annulla").
 *
 * Contract of `src/features/settings/RestaurantScreen.tsx` (named export `RestaurantScreen`, no
 * props; `app/(app)/settings/restaurant.tsx` renders it):
 *  - Root `testID="restaurant-screen"`, always rendered. A header (role header) named
 *    `settings:restaurant.title`.
 *  - Data: `useRestaurant()` / `useUpdateRestaurant()` (./api), `restaurantSchema`, role from
 *    `useRole()`. While the role loads no input, no save button and no ReadOnlyNotice are shown.
 *  - Loading: `LoadingState` (progressbar `common:state.loading`). Read error: `ErrorState`
 *    (`common:state.error`, the traceId, button `common:state.retry` refetching). Network error on
 *    the read, or `onlineManager` offline: `OfflineBanner` (`common:state.offline`).
 *  - OWNER form: five TextInputs found by accessibility label `settings:restaurant.form.{name,
 *    phone,addressLine,city,postalCode}`, prefilled from the server. Buttons (role button):
 *    `settings:restaurant.actions.save` (always rendered for the OWNER) and
 *    `settings:restaurant.actions.cancel` (restores the server values, no request). Enter
 *    (`submitEditing`) on the postal code field submits.
 *  - Client validation with `restaurantSchema` (no request while invalid). Field errors: text inside
 *    `testID="restaurant-<field>-error"` (field in name, phone, addressLine, city, postalCode),
 *    text `t("settings:" + issue.message)`; present only while the field has an error; the field has
 *    `aria-invalid={true}`; editing the field clears its error.
 *  - Save: `PUT /restaurant` (see api.test.tsx for the body); the phone is sent stripped of spaces.
 *    Success: the always-mounted live region `testID="restaurant-status"` (accessibilityLiveRegion
 *    "polite", never role alert, empty until then) shows `settings:restaurant.saved`; the form keeps
 *    the saved values; `['restaurant','onboarding']` is invalidated (an observer refetches it).
 *  - One form alert `testID="restaurant-form-error"` (role alert), cleared on the next attempt:
 *      400 VALIDATION_ERROR: `errors[].field` that is one of the five goes to that field
 *        (`restaurant-<field>-error`, server message as is, `aria-invalid`); an `errors[]` with only
 *        unknown fields (e.g. slug) -> form alert `common:errors.generic`; values kept;
 *      409 CONCURRENT_MODIFICATION: form alert `common:errors.CONCURRENT_MODIFICATION`; the
 *        restaurant is read again (`GET /restaurant`); the values the user typed stay in the inputs;
 *        the next save sends the new `version`;
 *      403 FORBIDDEN: `ReadOnlyNotice` (`common:state.readOnly`) and `['me']` is read again;
 *      5xx / unknown: form alert `common:errors.generic` with the traceId; the user can retry;
 *      network error: `OfflineBanner`, values kept.
 *  - One request per use: save disabled (`accessibilityState.disabled`) while pending, and two
 *    submissions in the same tick (`onSubmitEditing` called twice) send ONE request.
 *  - Offline (`onlineManager`): `OfflineBanner` and save disabled.
 *  - Non-OWNER (MANAGER, STAFF): `ReadOnlyNotice` at the top, the five values as text, no input,
 *    no save / cancel (not rendered).
 *  - Inputs and buttons have a height / minHeight >= sizes.touchTarget.
 *
 * settings.json keys (it and en) under `restaurant`: title (exists), form.{name,phone,addressLine,
 * city,postalCode}, actions.{save,cancel}, saved, errors.{nameRequired,nameTooLong,phoneRequired,
 * phoneInvalid,addressLineRequired,addressLineTooLong,cityRequired,cityTooLong,postalCodeRequired,
 * postalCodeTooLong}.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";
import type { ReactElement } from "react";
import { StyleSheet, Text } from "react-native";

import { useOnboarding } from "@/features/onboarding/api";
import { i18n } from "@/i18n";
import { sizes } from "@/theme";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import {
  OTHER_RESTAURANT_ID,
  SETUP_URLS,
  intercept,
  mockSetupApi,
  restaurantFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { RestaurantScreen } from "./RestaurantScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const FIELDS = ["name", "phone", "addressLine", "city", "postalCode"] as const;
type Field = (typeof FIELDS)[number];

/** Shows the onboarding checklist next to the form, as the shell does for the Onboarding tab. */
function OnboardingProbe() {
  const { data } = useOnboarding();
  return (
    <Text testID="onboarding-probe">
      {data === undefined ? "-" : `profile:${data.steps.profile}`}
    </Text>
  );
}
function ScreenWithProbe() {
  return (
    <>
      <RestaurantScreen />
      <OnboardingProbe />
    </>
  );
}

const open = (
  options: Parameters<typeof renderRoutesWithSession>[2] = {},
  screenComponent: () => ReactElement = () => <RestaurantScreen />,
) =>
  renderRoutesWithSession(
    { index: pageStub("oggi"), "settings/restaurant": screenComponent },
    "/settings/restaurant",
    options,
  );

const input = (field: Field) => screen.getByLabelText(t(`settings:restaurant.form.${field}`));
const saveButton = () =>
  screen.getByRole("button", { name: t("settings:restaurant.actions.save") });
const querySave = () =>
  screen.queryByRole("button", { name: t("settings:restaurant.actions.save") });
const cancelButton = () =>
  screen.getByRole("button", { name: t("settings:restaurant.actions.cancel") });
const fieldError = (field: Field) => screen.getByTestId(`restaurant-${field}-error`);
const queryFieldError = (field: Field) => screen.queryByTestId(`restaurant-${field}-error`);
const roleOf = (el: { props: { accessibilityRole?: string; role?: string } }) =>
  el.props.accessibilityRole ?? el.props.role;

async function openLoaded(options: Parameters<typeof renderRoutesWithSession>[2] = {}) {
  const view = await open(options);
  await screen.findByLabelText(t("settings:restaurant.form.name"));
  return view;
}

async function type(field: Field, value: string) {
  await fireEvent.changeText(input(field), value);
}

async function save() {
  await fireEvent.press(saveButton());
}

const putsOf = (api: ReturnType<typeof mockSetupApi>) => api.requestsTo("PUT", "/restaurant");

beforeEach(async () => {
  await setWidth(375);
});

afterEach(async () => {
  await act(async () => {
    onlineManager.setOnline(true);
  });
});

describe("RestaurantScreen content", () => {
  it.each([375, 1280])("shows the header and the five fields prefilled at %i px", async (width) => {
    await setWidth(width);
    mockSetupApi();
    await openLoaded();
    expect(screen.getByTestId("restaurant-screen")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: t("settings:restaurant.title") })).toBeOnTheScreen();
    expect(input("name").props.value).toBe(restaurantFixture.name);
    expect(input("phone").props.value).toBe(restaurantFixture.phone);
    expect(input("addressLine").props.value).toBe(restaurantFixture.addressLine);
    expect(input("city").props.value).toBe(restaurantFixture.city);
    expect(input("postalCode").props.value).toBe(restaurantFixture.postalCode);
    expect(saveButton()).toBeOnTheScreen();
    expect(cancelButton()).toBeOnTheScreen();
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
  });

  it("shows empty inputs for a restaurant with no profile data yet", async () => {
    mockSetupApi({
      restaurant: {
        ...restaurantFixture,
        phone: null,
        addressLine: null,
        city: null,
        postalCode: null,
      },
    });
    await openLoaded();
    for (const field of ["phone", "addressLine", "city", "postalCode"] as const) {
      expect(input(field).props.value ?? "").toBe("");
    }
    expect(input("name").props.value).toBe(restaurantFixture.name);
  });

  it("renders in the dark scheme", async () => {
    mockSetupApi();
    await openLoaded({ scheme: "dark" });
    expect(screen.getByTestId("restaurant-screen")).toBeOnTheScreen();
  });

  it("has touch targets of at least sizes.touchTarget", async () => {
    mockSetupApi();
    await openLoaded();
    const min = sizes.touchTarget;
    const height = (el: { props: { style?: unknown } }) => {
      const s = StyleSheet.flatten(el.props.style as never) as Record<string, number | undefined>;
      return Math.max(s.height ?? 0, s.minHeight ?? 0);
    };
    for (const el of [...FIELDS.map(input), saveButton(), cancelButton()]) {
      expect(height(el)).toBeGreaterThanOrEqual(min);
    }
  });

  it("has an always-mounted, empty, polite live region that is not an alert", async () => {
    mockSetupApi();
    await openLoaded();
    const region = screen.getByTestId("restaurant-status");
    expect(region.props.accessibilityLiveRegion).toBe("polite");
    expect(region.children).toHaveLength(0);
    expect(roleOf(region)).not.toBe("alert");
    expect(screen.queryByTestId("restaurant-form-error")).toBeNull();
  });
});

describe("RestaurantScreen states", () => {
  it("shows loading with the container already there", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", SETUP_URLS.restaurant, async () => {
      await gate;
      return undefined;
    });
    await open();
    expect(screen.getByTestId("restaurant-screen")).toBeOnTheScreen();
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    expect(querySave()).toBeNull();
    release();
    await screen.findByLabelText(t("settings:restaurant.form.name"));
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the error state with the trace id and retries", async () => {
    mockSetupApi();
    const calls = intercept("get", SETUP_URLS.restaurant, ({ n }) =>
      n === 1 ? problem(500, "INTERNAL_ERROR", { traceId: "trace-rest-1" }) : undefined,
    );
    await open();
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(screen.getByText(/trace-rest-1/)).toBeOnTheScreen();
    expect(querySave()).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
    await screen.findByLabelText(t("settings:restaurant.form.name"));
    expect(calls.n).toBe(2);
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("shows the offline banner when the read fails on the network", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.restaurant, () => HttpResponse.error());
    await open();
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(querySave()).toBeNull();
  });

  it("offline: banner, data stays, save disabled", async () => {
    const api = mockSetupApi();
    await openLoaded();
    expect(screen.queryByText(t("common:state.offline"))).toBeNull();
    await act(async () => {
      onlineManager.setOnline(false);
    });
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(input("name").props.value).toBe(restaurantFixture.name);
    expect(isDisabled(saveButton())).toBe(true);
    await save();
    await settle(20);
    expect(putsOf(api)).toHaveLength(0);

    await act(async () => {
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
    expect(screen.queryByText(t("common:state.offline"))).toBeNull();
  });

  it("shares the ['restaurant'] cache with useRole: one GET /restaurant with several memberships", async () => {
    const api = mockSetupApi();
    await openLoaded({ roles: ["OWNER", "STAFF"] });
    await settle(20);
    expect(api.requestsTo("GET", "/restaurant")).toHaveLength(1);
    expect(saveButton()).toBeOnTheScreen();
  });

  it("asks GET /restaurant once with a single membership", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await settle(20);
    expect(api.requestsTo("GET", "/restaurant")).toHaveLength(1);
  });

  it("shows no input, save or read-only notice while the role is loading", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const meGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await open({ meGate });
    await settle(20);
    expect(screen.getByTestId("restaurant-screen")).toBeOnTheScreen();
    expect(screen.queryByLabelText(t("settings:restaurant.form.name"))).toBeNull();
    expect(querySave()).toBeNull();
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    release();
    expect(await screen.findByLabelText(t("settings:restaurant.form.name"))).toBeOnTheScreen();
    expect(saveButton()).toBeOnTheScreen();
  });
});

describe("RestaurantScreen save", () => {
  it("PUTs the whole resource: edited fields, phone without spaces, slug, time zone, country, e-mail, locales and the read version", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await type("name", "Osteria Bianchi");
    await type("phone", "+39 06 1122 3344");
    await type("addressLine", "Via Dante 5");
    await type("city", "Roma");
    await type("postalCode", "00184");
    await save();

    const region = screen.getByTestId("restaurant-status");
    expect(await within(region).findByText(t("settings:restaurant.saved"))).toBeOnTheScreen();
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toEqual({
      name: "Osteria Bianchi",
      slug: restaurantFixture.slug,
      timezone: restaurantFixture.timezone,
      phone: "+390611223344",
      email: restaurantFixture.email,
      addressLine: "Via Dante 5",
      city: "Roma",
      postalCode: "00184",
      countryCode: restaurantFixture.countryCode,
      defaultLocale: restaurantFixture.defaultLocale,
      supportedLocales: restaurantFixture.supportedLocales,
      version: restaurantFixture.version,
    });
    expect(screen.queryByTestId("restaurant-form-error")).toBeNull();
    expect(region.props.accessibilityLiveRegion).toBe("polite");
    expect(roleOf(region)).not.toBe("alert");
  });

  it("saving without changes still sends the prefilled values", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await save();
    await screen.findByText(t("settings:restaurant.saved"));
    expect(putsOf(api)[0]?.body).toMatchObject({
      name: restaurantFixture.name,
      phone: restaurantFixture.phone,
      version: restaurantFixture.version,
    });
  });

  it("keeps the saved values and sends the new version on the next save", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await type("city", "Torino");
    await save();
    await screen.findByText(t("settings:restaurant.saved"));
    await waitFor(() => expect(api.requestsTo("GET", "/restaurant")).toHaveLength(2));
    expect(input("city").props.value).toBe("Torino");

    await type("city", "Genova");
    await save();
    await waitFor(() => expect(putsOf(api)).toHaveLength(2));
    expect(putsOf(api)[1]?.body).toMatchObject({
      city: "Genova",
      version: restaurantFixture.version + 1,
    });
  });

  it("saving refreshes the onboarding checklist", async () => {
    const api = mockSetupApi();
    await open({}, ScreenWithProbe);
    await screen.findByLabelText(t("settings:restaurant.form.name"));
    await waitFor(() => expect(api.requestsTo("GET", "/restaurant/onboarding")).toHaveLength(1));
    await save();
    await screen.findByText(t("settings:restaurant.saved"));
    await waitFor(() => expect(api.requestsTo("GET", "/restaurant/onboarding")).toHaveLength(2));
  });

  it("cancel restores the server values and sends nothing", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await type("name", "Changed");
    await type("phone", "not a phone");
    await fireEvent.press(cancelButton());
    expect(input("name").props.value).toBe(restaurantFixture.name);
    expect(input("phone").props.value).toBe(restaurantFixture.phone);
    await settle(20);
    expect(putsOf(api)).toHaveLength(0);
  });

  it("submits with Enter from the postal code field", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await type("city", "Parma");
    await fireEvent(input("postalCode"), "submitEditing");
    await screen.findByText(t("settings:restaurant.saved"));
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toMatchObject({ city: "Parma" });
  });
});

describe("RestaurantScreen client validation", () => {
  it("empty form: five required messages, aria-invalid, no request", async () => {
    const api = mockSetupApi();
    await openLoaded();
    for (const field of FIELDS) await type(field, "");
    await save();
    await settle(20);

    expect(putsOf(api)).toHaveLength(0);
    for (const field of FIELDS) {
      expect(
        within(fieldError(field)).getByText(t(`settings:restaurant.errors.${field}Required`)),
      ).toBeOnTheScreen();
      expect(input(field).props["aria-invalid"]).toBe(true);
    }
  });

  it("too long values: only the long fields are flagged", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await type("name", "n".repeat(121));
    await type("addressLine", "a".repeat(201));
    await type("city", "c".repeat(101));
    await type("postalCode", "p".repeat(21));
    await save();
    await settle(20);

    expect(putsOf(api)).toHaveLength(0);
    for (const field of ["name", "addressLine", "city", "postalCode"] as const) {
      expect(
        within(fieldError(field)).getByText(t(`settings:restaurant.errors.${field}TooLong`)),
      ).toBeOnTheScreen();
    }
    expect(queryFieldError("phone")).toBeNull();
    expect(input("phone").props["aria-invalid"]).not.toBe(true);
  });

  it("values at the limits are accepted", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await type("name", "n".repeat(120));
    await type("addressLine", "a".repeat(200));
    await type("city", "c".repeat(100));
    await type("postalCode", "p".repeat(20));
    await save();
    await screen.findByText(t("settings:restaurant.saved"));
    expect(putsOf(api)).toHaveLength(1);
  });

  it.each(["0212345678", "+39abc", "+123456"])("phone %s is invalid", async (phone) => {
    const api = mockSetupApi();
    await openLoaded();
    await type("phone", phone);
    await save();
    await settle(20);
    expect(putsOf(api)).toHaveLength(0);
    expect(
      within(fieldError("phone")).getByText(t("settings:restaurant.errors.phoneInvalid")),
    ).toBeOnTheScreen();
    expect(input("phone").props["aria-invalid"]).toBe(true);
    expect(queryFieldError("name")).toBeNull();
  });

  it("editing a field clears its error and a fixed form can be saved", async () => {
    const api = mockSetupApi();
    await openLoaded();
    await type("phone", "abc");
    await type("city", "");
    await save();
    await screen.findByTestId("restaurant-phone-error");
    await type("phone", "+39 02 1234 5678");
    expect(queryFieldError("phone")).toBeNull();
    expect(input("phone").props["aria-invalid"]).not.toBe(true);
    expect(queryFieldError("city")).not.toBeNull();

    await type("city", "Milano");
    await save();
    await screen.findByText(t("settings:restaurant.saved"));
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toMatchObject({ phone: "+390212345678", city: "Milano" });
  });
});

describe("RestaurantScreen server errors", () => {
  it("400: the message goes to the matching field, values kept, no form alert", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, () =>
      problem(400, "VALIDATION_ERROR", {
        errors: [
          { field: "phone", message: "must match the E.164 pattern" },
          { field: "postalCode", message: "size must be at most 20" },
        ],
      }),
    );
    await openLoaded();
    await type("name", "Edited name");
    await save();

    expect(
      within(await screen.findByTestId("restaurant-phone-error")).getByText(
        "must match the E.164 pattern",
      ),
    ).toBeOnTheScreen();
    expect(within(fieldError("postalCode")).getByText("size must be at most 20")).toBeOnTheScreen();
    expect(input("phone").props["aria-invalid"]).toBe(true);
    expect(input("postalCode").props["aria-invalid"]).toBe(true);
    expect(queryFieldError("name")).toBeNull();
    expect(queryFieldError("city")).toBeNull();
    expect(input("name").props["aria-invalid"]).not.toBe(true);
    expect(screen.queryByTestId("restaurant-form-error")).toBeNull();
    expect(input("name").props.value).toBe("Edited name");
    expect(isDisabled(saveButton())).toBe(false);
    expect(
      within(screen.getByTestId("restaurant-status")).queryByText(t("settings:restaurant.saved")),
    ).toBeNull();

    await type("phone", "+390611223344");
    expect(queryFieldError("phone")).toBeNull();
    expect(input("phone").props["aria-invalid"]).not.toBe(true);
  });

  it("400 on a field the form does not have: form alert, no field error", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, () =>
      problem(400, "VALIDATION_ERROR", { errors: [{ field: "slug", message: "already taken" }] }),
    );
    await openLoaded();
    await save();

    const alert = await screen.findByTestId("restaurant-form-error");
    expect(roleOf(alert)).toBe("alert");
    expect(within(alert).getByText(t("common:errors.generic"))).toBeOnTheScreen();
    expect(screen.queryByText("already taken")).toBeNull();
    for (const field of FIELDS) expect(queryFieldError(field)).toBeNull();
  });

  it("409: conflict alert, restaurant read again, typed values kept, the next save uses the new version", async () => {
    const api = mockSetupApi();
    const puts = intercept("put", SETUP_URLS.restaurant, ({ n }) => {
      if (n !== 1) return undefined;
      // Someone else saved in the meantime: a new version and a different city on the server.
      api.state.restaurant = { ...api.state.restaurant, city: "Roma", version: 4 };
      return problem(409, "CONCURRENT_MODIFICATION");
    });
    await openLoaded();
    await type("name", "My new name");
    await save();

    const alert = await screen.findByTestId("restaurant-form-error");
    expect(roleOf(alert)).toBe("alert");
    expect(within(alert).getByText(t("common:errors.CONCURRENT_MODIFICATION"))).toBeOnTheScreen();
    await waitFor(() => expect(api.requestsTo("GET", "/restaurant")).toHaveLength(2));
    await settle(20);
    expect(input("name").props.value).toBe("My new name");
    expect(isDisabled(saveButton())).toBe(false);
    expect(
      within(screen.getByTestId("restaurant-status")).queryByText(t("settings:restaurant.saved")),
    ).toBeNull();

    await save();
    await screen.findByText(t("settings:restaurant.saved"));
    expect(puts.n).toBe(2);
    expect(putsOf(api)).toHaveLength(1);
    expect(putsOf(api)[0]?.body).toMatchObject({ name: "My new name", version: 4 });
    expect(screen.queryByTestId("restaurant-form-error")).toBeNull();
  });

  it("403: read-only notice and /me read again", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, () => problem(403, "FORBIDDEN"));
    const { meCalls } = await openLoaded();
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    expect(meCalls.n).toBe(1);
    await save();
    await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
    await waitFor(() => expect(meCalls.n).toBeGreaterThanOrEqual(2));
  });

  it("5xx: generic alert with the trace id, values kept, can retry", async () => {
    const api = mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, ({ n }) =>
      n === 1 ? problem(500, "INTERNAL_ERROR", { traceId: "trace-put-1" }) : undefined,
    );
    await openLoaded();
    await type("city", "Bari");
    await save();

    const alert = await screen.findByTestId("restaurant-form-error");
    expect(roleOf(alert)).toBe("alert");
    expect(within(alert).getByText(t("common:errors.generic"))).toBeOnTheScreen();
    expect(alert).toHaveTextContent("trace-put-1", { exact: false });
    expect(input("city").props.value).toBe("Bari");
    expect(isDisabled(saveButton())).toBe(false);

    await save();
    await screen.findByText(t("settings:restaurant.saved"));
    expect(screen.queryByTestId("restaurant-form-error")).toBeNull();
    expect(putsOf(api)).toHaveLength(1);
  });

  it("network error on save: offline banner, values kept", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, () => HttpResponse.error());
    await openLoaded();
    await type("city", "Bari");
    await save();

    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(input("city").props.value).toBe("Bari");
    expect(
      within(screen.getByTestId("restaurant-status")).queryByText(t("settings:restaurant.saved")),
    ).toBeNull();
  });
});

describe("RestaurantScreen double submit", () => {
  it("disables save while pending and sends one request", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = intercept("put", SETUP_URLS.restaurant, async () => {
      await gate;
      return undefined;
    });
    await openLoaded();
    await save();
    expect(isDisabled(saveButton())).toBe(true);
    await save();
    await fireEvent(input("postalCode"), "submitEditing");
    release();
    await screen.findByText(t("settings:restaurant.saved"));
    expect(calls.n).toBe(1);
  });

  it("two submissions in the same tick send exactly one request", async () => {
    mockSetupApi();
    const calls = intercept("put", SETUP_URLS.restaurant, () => problem(500, "INTERNAL_ERROR"));
    await openLoaded();
    await act(async () => {
      const onSubmit = input("postalCode").props.onSubmitEditing as () => void;
      onSubmit();
      onSubmit();
    });
    await screen.findByTestId("restaurant-form-error");
    await settle();
    expect(calls.n).toBe(1);
  });
});

describe("RestaurantScreen read-only", () => {
  it.each(["MANAGER", "STAFF"] as const)(
    "%s sees the values as text, no input, no save",
    async (role) => {
      const api = mockSetupApi();
      await open({ roles: role });
      expect(await screen.findByText(restaurantFixture.name ?? "")).toBeOnTheScreen();
      expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen();
      expect(screen.getByText(restaurantFixture.phone ?? "")).toBeOnTheScreen();
      expect(screen.getByText(restaurantFixture.addressLine ?? "")).toBeOnTheScreen();
      expect(screen.getByText(restaurantFixture.city ?? "")).toBeOnTheScreen();
      expect(screen.getByText(restaurantFixture.postalCode ?? "")).toBeOnTheScreen();
      expect(screen.queryByRole("textbox")).toBeNull();
      for (const field of FIELDS) {
        expect(screen.queryByLabelText(t(`settings:restaurant.form.${field}`))).toBeNull();
      }
      expect(querySave()).toBeNull();
      expect(
        screen.queryByRole("button", { name: t("settings:restaurant.actions.cancel") }),
      ).toBeNull();
      await settle(20);
      expect(putsOf(api)).toHaveLength(0);
    },
  );

  it("shows the i18n empty placeholder for an empty value", async () => {
    mockSetupApi({
      restaurant: {
        ...restaurantFixture,
        phone: null,
        addressLine: null,
        city: null,
        postalCode: null,
      },
    });
    await open({ roles: "MANAGER" });
    expect(await screen.findByText(restaurantFixture.name ?? "")).toBeOnTheScreen();
    expect(t("settings:restaurant.emptyValue").trim()).not.toBe("");
    expect(t("settings:restaurant.emptyValue")).not.toBe("settings:restaurant.emptyValue");
    expect(screen.getAllByText(t("settings:restaurant.emptyValue"))).toHaveLength(4);
  });

  it("a MANAGER of the restaurant in use (several memberships) is read-only", async () => {
    mockSetupApi({ restaurant: { ...restaurantFixture, id: OTHER_RESTAURANT_ID } });
    await open({ roles: ["OWNER", "MANAGER"] });
    expect(await screen.findByText(t("common:state.readOnly"))).toBeOnTheScreen();
    expect(querySave()).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
