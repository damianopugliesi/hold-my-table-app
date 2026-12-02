/**
 * Task 02-06: `src/features/auth/registerSchema.ts`.
 *
 * Contract:
 *  - named export `registerSchema`: a zod object schema mirroring `RegisterRequest`
 *    (docs/api-contract/openapi.yaml) for the four typed fields:
 *    `{ fullName, email, password, restaurantName }` (all strings). `locale` is NOT part of the
 *    schema: the screen adds the active i18n language when it posts.
 *  - `fullName` and `restaurantName`: required (non-empty), at most 120 characters.
 *  - `email`: trimmed, then required, at most 254 characters and a valid e-mail format (same
 *    rules as loginSchema).
 *  - `password`: required (non-empty) and nothing else: no client-side strength or length rule
 *    (the rules belong to the server, `@StrongPassword`), and it is NOT trimmed.
 *  - Every issue's `message` is an i18n key of the `auth` namespace, `path` is the field name:
 *      fullName empty        -> `register.errors.fullNameRequired`
 *      fullName > 120        -> `register.errors.fullNameTooLong`
 *      restaurantName empty  -> `register.errors.restaurantNameRequired`
 *      restaurantName > 120  -> `register.errors.restaurantNameTooLong`
 *      email empty           -> `register.errors.emailRequired`
 *      email malformed       -> `register.errors.emailInvalid`
 *      email > 254           -> `register.errors.emailTooLong`
 *      password empty        -> `register.errors.passwordRequired`
 *  - Also exports `registerMessageKeys` (readonly tuple of those eight keys) and the type guard
 *    `isRegisterMessageKey(value: unknown): value is RegisterMessageKey`, like loginSchema.
 */
import { i18n } from "@/i18n";

import {
  isRegisterMessageKey,
  registerMessageKeys,
  registerSchema,
} from "./registerSchema";

const valid = {
  fullName: "Matteo Rossi",
  email: "owner@example.test",
  password: "Str0ng!passw0rd",
  restaurantName: "Sushiko",
};

function issues(value: unknown) {
  const result = registerSchema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map((i) => ({
    path: i.path.join("."),
    message: i.message,
  }));
}

describe("registerSchema", () => {
  it("accepts a valid form and returns the four fields", () => {
    const result = registerSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(valid);
  });

  it("trims the e-mail but not the other fields", () => {
    const result = registerSchema.safeParse({
      ...valid,
      email: "  owner@example.test  ",
      password: "  spaced out  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("owner@example.test");
      expect(result.data.password).toBe("  spaced out  ");
    }
  });

  it("accepts names of exactly 120 characters", () => {
    expect(
      issues({
        ...valid,
        fullName: "n".repeat(120),
        restaurantName: "r".repeat(120),
      }),
    ).toEqual([]);
  });

  it("rejects names longer than 120 characters", () => {
    expect(
      issues({
        ...valid,
        fullName: "n".repeat(121),
        restaurantName: "r".repeat(121),
      }),
    ).toEqual(
      expect.arrayContaining([
        { path: "fullName", message: "register.errors.fullNameTooLong" },
        {
          path: "restaurantName",
          message: "register.errors.restaurantNameTooLong",
        },
      ]),
    );
  });

  it("rejects empty names with the required messages", () => {
    expect(issues({ ...valid, fullName: "" })).toEqual([
      { path: "fullName", message: "register.errors.fullNameRequired" },
    ]);
    expect(issues({ ...valid, restaurantName: "" })).toEqual([
      {
        path: "restaurantName",
        message: "register.errors.restaurantNameRequired",
      },
    ]);
  });

  it("rejects an empty e-mail, also when only spaces", () => {
    for (const email of ["", "   "]) {
      expect(issues({ ...valid, email })).toEqual([
        { path: "email", message: "register.errors.emailRequired" },
      ]);
    }
  });

  it.each(["not-an-email", "a@", "@b.co", "a b@c.co", "a@b"])(
    "rejects the malformed e-mail %p with emailInvalid",
    (email) => {
      expect(issues({ ...valid, email })).toEqual([
        { path: "email", message: "register.errors.emailInvalid" },
      ]);
    },
  );

  it("rejects an e-mail longer than 254 characters with emailTooLong", () => {
    const found = issues({ ...valid, email: `${"a".repeat(250)}@b.co` });
    expect(found.map((i) => i.message)).toContain(
      "register.errors.emailTooLong",
    );
    expect(found.every((i) => i.path === "email")).toBe(true);
  });

  it("rejects an empty password and nothing else about it", () => {
    expect(issues({ ...valid, password: "" })).toEqual([
      { path: "password", message: "register.errors.passwordRequired" },
    ]);
  });

  it("has no client-side password strength or length rule", () => {
    for (const password of ["a", "   ", "p".repeat(1000)]) {
      expect(issues({ ...valid, password })).toEqual([]);
    }
  });

  it("reports every empty field", () => {
    expect(
      issues({ fullName: "", email: "", password: "", restaurantName: "" })
        .map((i) => i.path)
        .sort(),
    ).toEqual(["email", "fullName", "password", "restaurantName"]);
  });

  it("every message key exists in the auth namespace (it and en)", () => {
    expect(registerMessageKeys).toHaveLength(8);
    for (const lng of ["it", "en"]) {
      for (const key of registerMessageKeys) {
        expect(i18n.exists(key, { ns: "auth", lng })).toBe(true);
      }
    }
  });

  it("isRegisterMessageKey accepts only those keys", () => {
    expect(isRegisterMessageKey("register.errors.emailInvalid")).toBe(true);
    expect(isRegisterMessageKey("login.errors.emailInvalid")).toBe(false);
    expect(isRegisterMessageKey("must be a well-formed email")).toBe(false);
    expect(isRegisterMessageKey(undefined)).toBe(false);
  });
});
