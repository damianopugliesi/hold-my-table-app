import { z } from "zod";

/** i18n keys (namespace `settings`) used as issue messages. */
export const restaurantMessageKeys = [
  "restaurant.errors.nameRequired",
  "restaurant.errors.nameTooLong",
  "restaurant.errors.phoneRequired",
  "restaurant.errors.phoneInvalid",
  "restaurant.errors.addressLineRequired",
  "restaurant.errors.addressLineTooLong",
  "restaurant.errors.cityRequired",
  "restaurant.errors.cityTooLong",
  "restaurant.errors.postalCodeRequired",
  "restaurant.errors.postalCodeTooLong",
] as const;

export type RestaurantMessageKey = (typeof restaurantMessageKeys)[number];

export function isRestaurantMessageKey(value: unknown): value is RestaurantMessageKey {
  return restaurantMessageKeys.some((key) => key === value);
}

const E164 = /^\+[1-9][0-9]{6,14}$/;

/** Trimmed, required (whitespace only counts as empty), then the contract maximum. */
const text = (max: number, required: RestaurantMessageKey, tooLong: RestaurantMessageKey) =>
  z.string().trim().min(1, required).pipe(z.string().max(max, tooLong));

/**
 * Mirrors `UpdateRestaurantRequest` (docs/api-contract/openapi.yaml) for the five fields of the
 * `profile` onboarding step, all required to complete it. The phone accepts spaces and returns
 * the stripped E.164 value.
 */
export const restaurantSchema = z.object({
  name: text(120, "restaurant.errors.nameRequired", "restaurant.errors.nameTooLong"),
  phone: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(
      z.string().superRefine((value, ctx) => {
        if (value === "")
          ctx.addIssue({ code: "custom", message: "restaurant.errors.phoneRequired" });
        else if (!E164.test(value))
          ctx.addIssue({ code: "custom", message: "restaurant.errors.phoneInvalid" });
      }),
    ),
  addressLine: text(
    200,
    "restaurant.errors.addressLineRequired",
    "restaurant.errors.addressLineTooLong",
  ),
  city: text(100, "restaurant.errors.cityRequired", "restaurant.errors.cityTooLong"),
  postalCode: text(
    20,
    "restaurant.errors.postalCodeRequired",
    "restaurant.errors.postalCodeTooLong",
  ),
});

export type RestaurantValues = z.infer<typeof restaurantSchema>;
