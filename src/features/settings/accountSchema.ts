import { z } from "zod";

/** Mirrors `UpdateProfileRequest.fullName` (docs/api-contract/openapi.yaml): trimmed, 1-120. */
export const accountSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "account.profile.errors.nameRequired")
    .pipe(z.string().max(120, "account.profile.errors.nameTooLong")),
});

/** i18n keys (namespace `settings`) used as issue messages. */
export const accountMessageKeys = [
  "account.profile.errors.nameRequired",
  "account.profile.errors.nameTooLong",
] as const;

export type AccountMessageKey = (typeof accountMessageKeys)[number];

export function isAccountMessageKey(value: unknown): value is AccountMessageKey {
  return accountMessageKeys.some((key) => key === value);
}
