/**
 * Task 03-05: server state of the restaurant and the booking settings
 * (docs/tasks/03-setup-05-restaurant-rules.md; contract: docs/api-contract/openapi.yaml,
 * ManagerRestaurantResponse, UpdateRestaurantRequest, BookingSettingsResponse,
 * UpdateBookingSettingsRequest; chapter 03 Shared conventions: whole-resource PUT with the read
 * `version`, mutations not optimistic).
 *
 * Contract of `src/features/settings/api.ts` (named exports, TanStack Query + `apiClient`):
 *  - `useRestaurant()` -> useQuery, key `['restaurant']`, `GET /restaurant`. The cached data is the
 *    raw response body (same key and shape `useRole` caches: it reads `data.id`).
 *  - `useUpdateRestaurant()` -> useMutation. Variables: the edited fields
 *    `{ name, phone, addressLine, city, postalCode }` (already validated and stripped by the
 *    screen). It takes the rest of the resource from the cached `['restaurant']` data (the last
 *    read, so the next save after a conflict reload uses the new `version`) and sends
 *    `PUT /restaurant` with exactly: name, slug, timezone, phone, email, addressLine, city,
 *    postalCode, countryCode, defaultLocale, supportedLocales, version. No id, logoUrl, published
 *    or publishedAt. Resolves with the updated restaurant. On success it invalidates
 *    `['restaurant']` and `['restaurant','onboarding']`.
 *  - `useBookingSettings()` -> useQuery, key `['restaurant','booking-settings']`,
 *    `GET /restaurant/booking-settings`.
 *  - `useUpdateConfirmationMode()` -> useMutation. Variable: `"AUTO" | "MANUAL"`. It takes every
 *    other field from the cached booking settings and sends `PUT /restaurant/booking-settings`
 *    with all fields of the read response, `confirmationMode` replaced, `version` as read.
 *    Resolves with the updated settings. On success it invalidates
 *    `['restaurant','booking-settings']`.
 *  - A failed mutation or read rejects with an Error that `problemCode` and `fieldErrors`
 *    (src/features/auth/rateLimit.ts) can read (`code`, `errors`) and that has `status` (number),
 *    `traceId` (string | null) when the API answered. A network error rejects with an Error that is
 *    not an API answer (no `status`, `problemCode` null).
 * The hooks need only a QueryClientProvider.
 */
import type { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse } from "msw";

import { fieldErrors, problemCode } from "@/features/auth/rateLimit";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { createQueryWrapper } from "@/test/queryWrapper";
import {
  SETUP_URLS,
  bookingSettingsFixture,
  intercept,
  mockSetupApi,
  onboardingFixture,
  restaurantFixture,
} from "@/test/setupHandlers";

import {
  useBookingSettings,
  useRestaurant,
  useUpdateConfirmationMode,
  useUpdateRestaurant,
} from "./api";

const ONBOARDING_KEY = ["restaurant", "onboarding"];
const SETTINGS_KEY = ["restaurant", "booking-settings"];

const edited = {
  name: "Osteria Bianchi",
  phone: "+390611223344",
  addressLine: "Via Dante 5",
  city: "Roma",
  postalCode: "00184",
};

const invalidated = (client: QueryClient, key: string[]) =>
  client.getQueryState(key)?.isInvalidated === true;

async function restaurantHooks() {
  const { client, Wrapper } = createQueryWrapper();
  const view = await renderHook(
    () => ({ read: useRestaurant(), update: useUpdateRestaurant() }),
    { wrapper: Wrapper },
  );
  await waitFor(() => expect(view.result.current.read.isSuccess).toBe(true));
  return { client, ...view };
}

async function settingsHooks() {
  const { client, Wrapper } = createQueryWrapper();
  const view = await renderHook(
    () => ({ read: useBookingSettings(), update: useUpdateConfirmationMode() }),
    { wrapper: Wrapper },
  );
  await waitFor(() => expect(view.result.current.read.isSuccess).toBe(true));
  return { client, ...view };
}

describe("useRestaurant", () => {
  it("reads GET /restaurant under ['restaurant'] as the raw body", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = createQueryWrapper();
    const { result } = await renderHook(() => useRestaurant(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(restaurantFixture);
    expect(client.getQueryData(["restaurant"])).toEqual(restaurantFixture);
    expect(api.requestsTo("GET", "/restaurant")).toHaveLength(1);
  });

  it("exposes a failed read as an error carrying the trace id", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.restaurant, () =>
      problem(500, "INTERNAL_ERROR", { traceId: "trace-h-1" }),
    );
    const { Wrapper } = createQueryWrapper();
    const { result } = await renderHook(() => useRestaurant(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status: 500, traceId: "trace-h-1" });
  });

  it("exposes a network failure as an error that is not an API answer", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.restaurant, () => HttpResponse.error());
    const { Wrapper } = createQueryWrapper();
    const { result } = await renderHook(() => useRestaurant(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(problemCode(result.current.error)).toBeNull();
    expect((result.current.error as { status?: unknown }).status).toBeUndefined();
  });
});

describe("useUpdateRestaurant", () => {
  it("PUTs the whole resource with the edited fields and the read version", async () => {
    const api = mockSetupApi();
    const { result } = await restaurantHooks();
    await act(async () => {
      await result.current.update.mutateAsync(edited);
    });
    const puts = api.requestsTo("PUT", "/restaurant");
    expect(puts).toHaveLength(1);
    expect(puts[0]?.body).toEqual({
      name: edited.name,
      slug: restaurantFixture.slug,
      timezone: restaurantFixture.timezone,
      phone: edited.phone,
      email: restaurantFixture.email,
      addressLine: edited.addressLine,
      city: edited.city,
      postalCode: edited.postalCode,
      countryCode: restaurantFixture.countryCode,
      defaultLocale: restaurantFixture.defaultLocale,
      supportedLocales: restaurantFixture.supportedLocales,
      version: restaurantFixture.version,
    });
  });

  it("keeps a null e-mail and the other locales as read", async () => {
    const api = mockSetupApi({
      restaurant: {
        ...restaurantFixture,
        email: null,
        defaultLocale: "en",
        supportedLocales: ["en", "it"],
        phone: null,
        addressLine: null,
        city: null,
        postalCode: null,
      },
    });
    const { result } = await restaurantHooks();
    await act(async () => {
      await result.current.update.mutateAsync(edited);
    });
    expect(api.requestsTo("PUT", "/restaurant")[0]?.body).toMatchObject({
      email: null,
      defaultLocale: "en",
      supportedLocales: ["en", "it"],
      name: edited.name,
    });
  });

  it("resolves with the updated restaurant", async () => {
    mockSetupApi();
    const { result } = await restaurantHooks();
    let saved: unknown;
    await act(async () => {
      saved = await result.current.update.mutateAsync(edited);
    });
    expect(saved).toMatchObject({ name: edited.name, version: restaurantFixture.version + 1 });
  });

  it("on success refetches ['restaurant'] and invalidates the onboarding checklist, nothing else", async () => {
    const api = mockSetupApi();
    const { client, result } = await restaurantHooks();
    client.setQueryData(ONBOARDING_KEY, onboardingFixture);
    client.setQueryData(["areas"], []);
    await act(async () => {
      await result.current.update.mutateAsync(edited);
    });
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
    expect(invalidated(client, ["areas"])).toBe(false);
    await waitFor(() => expect(api.requestsTo("GET", "/restaurant")).toHaveLength(2));
    await waitFor(() => expect(result.current.read.data?.name).toBe(edited.name));
  });

  it("the next save sends the version of the last read", async () => {
    const api = mockSetupApi();
    const { result } = await restaurantHooks();
    await act(async () => {
      await result.current.update.mutateAsync(edited);
    });
    await waitFor(() =>
      expect(result.current.read.data?.version).toBe(restaurantFixture.version + 1),
    );
    await act(async () => {
      await result.current.update.mutateAsync({ ...edited, city: "Napoli" });
    });
    const puts = api.requestsTo("PUT", "/restaurant");
    expect(puts.map((p) => (p.body as { version: number }).version)).toEqual([
      restaurantFixture.version,
      restaurantFixture.version + 1,
    ]);
  });

  it("does not invalidate anything when the PUT fails", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, () =>
      problem(409, "CONCURRENT_MODIFICATION", { traceId: "trace-h-2" }),
    );
    const { client, result } = await restaurantHooks();
    client.setQueryData(ONBOARDING_KEY, onboardingFixture);
    let caught: unknown;
    await act(async () => {
      caught = await result.current.update.mutateAsync(edited).catch((e: unknown) => e);
    });
    expect(problemCode(caught)).toBe("CONCURRENT_MODIFICATION");
    expect(caught).toMatchObject({ status: 409, traceId: "trace-h-2" });
    expect(invalidated(client, ONBOARDING_KEY)).toBe(false);
  });

  it("a 400 rejects with the field errors", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, () =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "phone", message: "must match the pattern" }],
      }),
    );
    const { result } = await restaurantHooks();
    let caught: unknown;
    await act(async () => {
      caught = await result.current.update.mutateAsync(edited).catch((e: unknown) => e);
    });
    expect(caught).toBeInstanceOf(Error);
    expect(problemCode(caught)).toBe("VALIDATION_ERROR");
    expect(fieldErrors(caught)).toEqual([{ field: "phone", message: "must match the pattern" }]);
  });

  it("a 403 rejects with FORBIDDEN", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, () => problem(403, "FORBIDDEN"));
    const { result } = await restaurantHooks();
    let caught: unknown;
    await act(async () => {
      caught = await result.current.update.mutateAsync(edited).catch((e: unknown) => e);
    });
    expect(problemCode(caught)).toBe("FORBIDDEN");
  });

  it("a network error rejects with an error that is not an API answer", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.restaurant, () => HttpResponse.error());
    const { result } = await restaurantHooks();
    let caught: unknown;
    await act(async () => {
      caught = await result.current.update.mutateAsync(edited).catch((e: unknown) => e);
    });
    expect(caught).toBeInstanceOf(Error);
    expect(problemCode(caught)).toBeNull();
    expect((caught as { status?: unknown }).status).toBeUndefined();
  });
});

describe("useBookingSettings", () => {
  it("reads GET /restaurant/booking-settings under ['restaurant','booking-settings']", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = createQueryWrapper();
    const { result } = await renderHook(() => useBookingSettings(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(bookingSettingsFixture);
    expect(client.getQueryData(SETTINGS_KEY)).toEqual(bookingSettingsFixture);
    expect(api.requestsTo("GET", "/restaurant/booking-settings")).toHaveLength(1);
  });

  it("exposes a failed read as an error", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.bookingSettings, () => problem(500, "INTERNAL_ERROR"));
    const { Wrapper } = createQueryWrapper();
    const { result } = await renderHook(() => useBookingSettings(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useUpdateConfirmationMode", () => {
  it("PUTs every field read, only confirmationMode changed", async () => {
    const api = mockSetupApi();
    const { result } = await settingsHooks();
    await act(async () => {
      await result.current.update.mutateAsync("MANUAL");
    });
    const puts = api.requestsTo("PUT", "/restaurant/booking-settings");
    expect(puts).toHaveLength(1);
    expect(puts[0]?.body).toEqual({ ...bookingSettingsFixture, confirmationMode: "MANUAL" });
  });

  it("keeps non-default values (payment policy, fee, reminders) as read", async () => {
    const custom = {
      ...bookingSettingsFixture,
      confirmationMode: "MANUAL" as const,
      paymentPolicy: "CARD_GUARANTEE" as const,
      noShowFeeCents: 2500,
      reminderChannels: ["EMAIL", "SMS"] as ("EMAIL" | "SMS")[],
      reminderOffsetsMin: [60, 1440],
      maxPartySize: 8,
      version: 7,
    };
    const api = mockSetupApi({ bookingSettings: custom });
    const { result } = await settingsHooks();
    await act(async () => {
      await result.current.update.mutateAsync("AUTO");
    });
    expect(api.requestsTo("PUT", "/restaurant/booking-settings")[0]?.body).toEqual({
      ...custom,
      confirmationMode: "AUTO",
    });
  });

  it("resolves with the updated settings and refetches them", async () => {
    const api = mockSetupApi();
    const { client, result } = await settingsHooks();
    client.setQueryData(["areas"], []);
    let saved: unknown;
    await act(async () => {
      saved = await result.current.update.mutateAsync("MANUAL");
    });
    expect(saved).toMatchObject({
      confirmationMode: "MANUAL",
      version: bookingSettingsFixture.version + 1,
    });
    expect(invalidated(client, ["areas"])).toBe(false);
    await waitFor(() =>
      expect(api.requestsTo("GET", "/restaurant/booking-settings")).toHaveLength(2),
    );
    await waitFor(() => expect(result.current.read.data?.confirmationMode).toBe("MANUAL"));
  });

  it("a 409 rejects with CONCURRENT_MODIFICATION and changes nothing in the cache", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.bookingSettings, () => problem(409, "CONCURRENT_MODIFICATION"));
    const { client, result } = await settingsHooks();
    let caught: unknown;
    await act(async () => {
      caught = await result.current.update.mutateAsync("MANUAL").catch((e: unknown) => e);
    });
    expect(problemCode(caught)).toBe("CONCURRENT_MODIFICATION");
    expect(client.getQueryData(SETTINGS_KEY)).toEqual(bookingSettingsFixture);
    await settle(10);
  });

  it.each([
    [403, "FORBIDDEN"],
    [422, "PAYMENT_NOT_CONFIGURED"],
    [500, "INTERNAL_ERROR"],
  ])("a %s %s rejects with that code", async (status, code) => {
    mockSetupApi();
    intercept("put", SETUP_URLS.bookingSettings, () => problem(status, code));
    const { result } = await settingsHooks();
    let caught: unknown;
    await act(async () => {
      caught = await result.current.update.mutateAsync("MANUAL").catch((e: unknown) => e);
    });
    expect(problemCode(caught)).toBe(code);
    expect(caught).toMatchObject({ status });
  });

  it("a network error rejects with an error that is not an API answer", async () => {
    mockSetupApi();
    intercept("put", SETUP_URLS.bookingSettings, () => HttpResponse.error());
    const { result } = await settingsHooks();
    let caught: unknown;
    await act(async () => {
      caught = await result.current.update.mutateAsync("MANUAL").catch((e: unknown) => e);
    });
    expect(caught).toBeInstanceOf(Error);
    expect((caught as { status?: unknown }).status).toBeUndefined();
  });
});
