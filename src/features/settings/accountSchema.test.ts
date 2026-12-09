/**
 * Task 05b-05: `src/features/settings/accountSchema.ts` (docs/tasks/05b-fixes-05-account-profile.md,
 * AC 3; `UpdateProfileRequest.fullName` maxLength 120 in docs/api-contract/openapi.yaml).
 *
 * Contract:
 *  - named export `accountSchema`: zod object `{ fullName: string }`, trimmed first; whitespace
 *    only counts as empty; required; at most 120 characters (after trimming).
 *  - Issue `message` is an i18n key of the `settings` namespace, `path` is `fullName`:
 *    `account.profile.errors.nameRequired` / `account.profile.errors.nameTooLong`.
 */
import { accountSchema } from "./accountSchema";

function issues(value: unknown) {
  const result = accountSchema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

describe("accountSchema", () => {
  it("accepts a name and trims it", () => {
    const result = accountSchema.safeParse({ fullName: "  Matteo Rossi  " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual({ fullName: "Matteo Rossi" });
  });

  it.each(["", "   ", "\t\n"])("rejects %j as required", (fullName) => {
    expect(issues({ fullName })).toEqual([
      { path: "fullName", message: "account.profile.errors.nameRequired" },
    ]);
  });

  it("accepts exactly 120 characters and rejects 121", () => {
    expect(accountSchema.safeParse({ fullName: "a".repeat(120) }).success).toBe(true);
    expect(issues({ fullName: "a".repeat(121) })).toEqual([
      { path: "fullName", message: "account.profile.errors.nameTooLong" },
    ]);
  });

  it("counts the length after trimming", () => {
    expect(accountSchema.safeParse({ fullName: ` ${"a".repeat(120)} ` }).success).toBe(true);
  });
});
