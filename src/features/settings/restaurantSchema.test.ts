/**
 * Task 03-05: `src/features/settings/restaurantSchema.ts` (docs/tasks/03-setup-05-restaurant-rules.md;
 * limits from `UpdateRestaurantRequest` in docs/api-contract/openapi.yaml; all five fields are
 * required to complete the `profile` onboarding step, spec Q2).
 *
 * Contract:
 *  - named export `restaurantSchema`: zod object of `{ name, phone, addressLine, city, postalCode }`
 *    (all strings). Every string is trimmed first; whitespace only counts as empty.
 *  - name: required, at most 120. addressLine: required, at most 200. city: required, at most 100.
 *    postalCode: required, at most 20.
 *  - phone: required; every whitespace character is removed, then it must match E.164
 *    `^\+[1-9][0-9]{6,14}$`. The parsed data carries the stripped value.
 *  - Issue `message` is an i18n key of the `settings` namespace, `path` the field name:
 *      restaurant.errors.{nameRequired,nameTooLong,phoneRequired,phoneInvalid,addressLineRequired,
 *      addressLineTooLong,cityRequired,cityTooLong,postalCodeRequired,postalCodeTooLong}
 *  - also exports `restaurantMessageKeys` (readonly tuple of those ten keys, without the
 *    `settings:` prefix), the guard `isRestaurantMessageKey(value: unknown): value is ...` and the
 *    type `RestaurantValues = z.infer<typeof restaurantSchema>`.
 */
import { i18n } from "@/i18n";

import {
  isRestaurantMessageKey,
  restaurantMessageKeys,
  restaurantSchema,
} from "./restaurantSchema";

const valid = {
  name: "Trattoria Rossi",
  phone: "+390212345678",
  addressLine: "Via Roma 1",
  city: "Milano",
  postalCode: "20121",
};

function issues(value: unknown) {
  const result = restaurantSchema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

describe("restaurantSchema", () => {
  it("accepts a valid form and returns the five fields", () => {
    const result = restaurantSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(valid);
  });

  it("trims every field", () => {
    const result = restaurantSchema.safeParse({
      name: "  Trattoria Rossi ",
      phone: " +390212345678 ",
      addressLine: " Via Roma 1 ",
      city: " Milano ",
      postalCode: " 20121 ",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(valid);
  });

  it("strips spaces inside the phone number", () => {
    const result = restaurantSchema.safeParse({ ...valid, phone: "+39 02 1234 5678" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.phone).toBe("+390212345678");
  });

  it.each(["name", "phone", "addressLine", "city", "postalCode"] as const)(
    "%s is required (empty and whitespace only)",
    (field) => {
      for (const empty of ["", "   "]) {
        expect(issues({ ...valid, [field]: empty })).toEqual([
          { path: field, message: `restaurant.errors.${field}Required` },
        ]);
      }
    },
  );

  it("reports every missing field of an empty form", () => {
    const all = issues({ name: "", phone: "", addressLine: "", city: "", postalCode: "" });
    expect(all.map((i) => i.path).sort()).toEqual(
      ["addressLine", "city", "name", "phone", "postalCode"].sort(),
    );
  });

  it.each([
    ["name", 120],
    ["addressLine", 200],
    ["city", 100],
    ["postalCode", 20],
  ] as const)("%s accepts %i characters and rejects one more", (field, max) => {
    expect(issues({ ...valid, [field]: "x".repeat(max) })).toEqual([]);
    expect(issues({ ...valid, [field]: "x".repeat(max + 1) })).toEqual([
      { path: field, message: `restaurant.errors.${field}TooLong` },
    ]);
  });

  it.each(["+390212345678", "+1234567", "+123456789012345", "+39 333 123 4567"])(
    "accepts the phone %s",
    (phone) => {
      expect(issues({ ...valid, phone })).toEqual([]);
    },
  );

  it.each([
    ["no plus sign", "390212345678"],
    ["a leading zero after the plus", "+0212345678"],
    ["too short (6 digits)", "+123456"],
    ["too long (16 digits)", "+1234567890123456"],
    ["letters", "+39abc12345678"],
    ["dashes", "+39-02-1234-5678"],
    ["a plus sign only", "+"],
  ])("rejects a phone with %s", (_name, phone) => {
    expect(issues({ ...valid, phone })).toEqual([
      { path: "phone", message: "restaurant.errors.phoneInvalid" },
    ]);
  });

  it("rejects a missing field", () => {
    expect(issues({ ...valid, city: undefined }).map((i) => i.path)).toEqual(["city"]);
  });
});

describe("restaurantMessageKeys", () => {
  it("lists the ten keys and guards them", () => {
    expect(restaurantMessageKeys).toHaveLength(10);
    for (const key of restaurantMessageKeys) expect(isRestaurantMessageKey(key)).toBe(true);
    expect(isRestaurantMessageKey("restaurant.errors.other")).toBe(false);
    expect(isRestaurantMessageKey(undefined)).toBe(false);
  });

  it.each(["it", "en"])("settings.json (%s) has a message for every key", (lng) => {
    for (const key of restaurantMessageKeys) {
      expect(i18n.exists(key, { ns: "settings", lng })).toBe(true);
      expect(String(i18n.t(`settings:${key}` as never, { lng } as never)).trim()).not.toBe("");
    }
  });
});
