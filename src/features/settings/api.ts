import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { components } from "@/api/schema";
import { apiClient } from "@/features/auth/apiClient";
// Shared error class: floor and onboarding each have a copy, a fix-up task will extract one.
import { ApiProblemError } from "@/features/setup/apiProblem";

type Schemas = components["schemas"];
export type Restaurant = Schemas["ManagerRestaurantResponse"];
export type BookingSettings = Schemas["BookingSettingsResponse"];
export type ConfirmationMode = BookingSettings["confirmationMode"];
export type RestaurantEdits = Pick<
  Schemas["UpdateRestaurantRequest"],
  "name" | "phone" | "addressLine" | "city" | "postalCode"
>;

export const RESTAURANT_KEY = ["restaurant"] as const;
export const BOOKING_SETTINGS_KEY = ["restaurant", "booking-settings"] as const;
const STALE_TIME_MS = 60 * 1000;
const ONBOARDING_KEY = ["restaurant", "onboarding"] as const;

/**
 * A rejected `fetch` (no connection) becomes a plain `Error` with no status: the TypeError of the
 * fetch layer can come from another realm and fail `instanceof Error` checks.
 */
async function send<T extends { response: Response; error?: unknown }>(
  request: Promise<T>,
): Promise<T> {
  try {
    return await request;
  } catch (cause) {
    throw new Error("network request failed", { cause });
  }
}

function failIfRejected(result: { response: Response; error?: unknown }): void {
  if (!result.response.ok) throw new ApiProblemError(result.response.status, result.error);
}

/**
 * `GET /restaurant`, cached as the raw body under `['restaurant']` (`useRole` shares the key and
 * the shape). `enabled` lets a screen hold the request until the role is known.
 */
export function useRestaurant(enabled = true) {
  return useQuery<Restaurant>({
    queryKey: RESTAURANT_KEY,
    enabled,
    // Fresh long enough for `useRole`'s own observer to reuse this read (one GET, not two).
    staleTime: STALE_TIME_MS,
    queryFn: async () => {
      const result = await send(apiClient.GET("/api/v1/manager/restaurant"));
      failIfRejected(result);
      if (result.data === undefined) throw new ApiProblemError(result.response.status, undefined);
      return result.data;
    },
  });
}

/**
 * `PUT /restaurant`: the whole resource back, the five edited fields replaced. The rest and the
 * `version` come from the last read in the cache. Settles once the active reads are refreshed.
 */
export function useUpdateRestaurant() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (edits: RestaurantEdits): Promise<Restaurant> => {
      const current = client.getQueryData<Restaurant>(RESTAURANT_KEY);
      if (current === undefined) throw new Error("restaurant not loaded");
      const body: Schemas["UpdateRestaurantRequest"] = {
        name: edits.name,
        slug: current.slug,
        timezone: current.timezone,
        phone: edits.phone,
        email: current.email,
        addressLine: edits.addressLine,
        city: edits.city,
        postalCode: edits.postalCode,
        countryCode: current.countryCode,
        defaultLocale: current.defaultLocale,
        supportedLocales: current.supportedLocales,
        version: current.version,
      };
      const result = await send(apiClient.PUT("/api/v1/manager/restaurant", { body }));
      failIfRejected(result);
      if (result.data === undefined) throw new ApiProblemError(result.response.status, undefined);
      return result.data;
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: RESTAURANT_KEY, exact: true }),
        client.invalidateQueries({ queryKey: ONBOARDING_KEY }),
      ]);
    },
  });
}

/** `GET /restaurant/booking-settings` under `['restaurant','booking-settings']`. */
export function useBookingSettings() {
  return useQuery<BookingSettings>({
    queryKey: BOOKING_SETTINGS_KEY,
    queryFn: async () => {
      const result = await send(apiClient.GET("/api/v1/manager/restaurant/booking-settings"));
      failIfRejected(result);
      if (result.data === undefined) throw new ApiProblemError(result.response.status, undefined);
      return result.data;
    },
  });
}

/**
 * `PUT /restaurant/booking-settings`: every field of the last read, only `confirmationMode`
 * replaced (the response carries no extra fields the request lacks).
 */
export function useUpdateConfirmationMode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (confirmationMode: ConfirmationMode): Promise<BookingSettings> => {
      const current = client.getQueryData<BookingSettings>(BOOKING_SETTINGS_KEY);
      if (current === undefined) throw new Error("booking settings not loaded");
      const body: Schemas["UpdateBookingSettingsRequest"] = { ...current, confirmationMode };
      const result = await send(
        apiClient.PUT("/api/v1/manager/restaurant/booking-settings", { body }),
      );
      failIfRejected(result);
      if (result.data === undefined) throw new ApiProblemError(result.response.status, undefined);
      return result.data;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: BOOKING_SETTINGS_KEY, exact: true }),
  });
}
