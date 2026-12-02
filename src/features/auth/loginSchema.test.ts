/**
 * Task 02-05: `src/features/auth/loginSchema.ts`.
 *
 * Contract:
 *  - named export `loginSchema`: a zod object schema mirroring `LoginRequest`
 *    (docs/api-contract/openapi.yaml): `{ email: string, password: string }`.
 *  - `email`: required (non-empty), valid e-mail format, at most 254 characters.
 *  - `password`: required (non-empty), at most 128 characters. It is NOT trimmed and has no
 *    other rule (a password made of spaces is a valid, non-empty password).
 *  - Every issue's `message` is an i18n key of the `auth` namespace, so the screen can show
 *    `t(issue.message)`:
 *      email empty -> `login.errors.emailRequired`, malformed -> `login.errors.emailInvalid`,
 *      longer than 254 -> `login.errors.emailTooLong`, password empty ->
 *      `login.errors.passwordRequired`, longer than 128 -> `login.errors.passwordTooLong`.
 *    The issue `path` is `['email']` or `['password']`.
 */
import { i18n } from "@/i18n";

import { loginSchema } from "./loginSchema";

function issues(value: unknown) {
  const result = loginSchema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map((i) => ({
    path: i.path.join("."),
    message: i.message,
  }));
}

describe("loginSchema", () => {
  it("accepts a valid e-mail and a password", () => {
    const result = loginSchema.safeParse({
      email: "manager@example.test",
      password: "correct horse battery staple",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        email: "manager@example.test",
        password: "correct horse battery staple",
      });
    }
  });

  it("accepts an e-mail of exactly 254 characters and a password of exactly 128", () => {
    const local = "a".repeat(64);
    const domain = `${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(57)}.com`;
    const email = `${local}@${domain}`;
    expect(email).toHaveLength(254);
    expect(issues({ email, password: "p".repeat(128) })).toEqual([]);
  });

  it("does not trim or restrict the password", () => {
    expect(issues({ email: "a@b.co", password: "   " })).toEqual([]);
  });

  it("rejects an empty e-mail with emailRequired", () => {
    expect(issues({ email: "", password: "x" })).toEqual([
      { path: "email", message: "login.errors.emailRequired" },
    ]);
  });

  it.each(["not-an-email", "a@", "@b.co", "a b@c.co", "a@b"])(
    "rejects the malformed e-mail %p with emailInvalid",
    (email) => {
      expect(issues({ email, password: "x" })).toEqual([
        { path: "email", message: "login.errors.emailInvalid" },
      ]);
    },
  );

  it("rejects an e-mail longer than 254 characters with emailTooLong", () => {
    const email = `${"a".repeat(250)}@b.co`;
    expect(email.length).toBeGreaterThan(254);
    const found = issues({ email, password: "x" });
    expect(found.map((i) => i.message)).toContain("login.errors.emailTooLong");
    expect(found.every((i) => i.path === "email")).toBe(true);
  });

  it("rejects an empty password with passwordRequired", () => {
    expect(issues({ email: "a@b.co", password: "" })).toEqual([
      { path: "password", message: "login.errors.passwordRequired" },
    ]);
  });

  it("rejects a password longer than 128 characters with passwordTooLong", () => {
    expect(issues({ email: "a@b.co", password: "p".repeat(129) })).toEqual([
      { path: "password", message: "login.errors.passwordTooLong" },
    ]);
  });

  it("reports both fields when both are empty", () => {
    expect(
      issues({ email: "", password: "" })
        .map((i) => i.path)
        .sort(),
    ).toEqual(["email", "password"]);
  });

  it("every message key exists in the auth namespace (it and en)", () => {
    for (const lng of ["it", "en"]) {
      for (const key of [
        "emailRequired",
        "emailInvalid",
        "emailTooLong",
        "passwordRequired",
        "passwordTooLong",
      ]) {
        const full = `login.errors.${key}`;
        expect(i18n.exists(full, { ns: "auth", lng })).toBe(true);
      }
    }
  });
});
