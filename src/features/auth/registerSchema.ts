import { z } from "zod";

/** i18n keys (namespace `auth`) used as issue messages. */
export const registerMessageKeys = [
  "register.errors.fullNameRequired",
  "register.errors.fullNameTooLong",
  "register.errors.restaurantNameRequired",
  "register.errors.restaurantNameTooLong",
  "register.errors.emailRequired",
  "register.errors.emailInvalid",
  "register.errors.emailTooLong",
  "register.errors.passwordRequired",
] as const;

export type RegisterMessageKey = (typeof registerMessageKeys)[number];

export function isRegisterMessageKey(
  value: unknown,
): value is RegisterMessageKey {
  return registerMessageKeys.some((key) => key === value);
}

const name = (required: RegisterMessageKey, tooLong: RegisterMessageKey) =>
  z.string().trim().min(1, required).pipe(z.string().max(120, tooLong));

/**
 * Mirrors `RegisterRequest` (docs/api-contract/openapi.yaml) for the typed fields; `locale` is
 * added by the screen. Names and e-mail are trimmed (whitespace only counts as empty). The
 * password is only "required" and never trimmed: strength rules belong to the server.
 */
export const registerSchema = z.object({
  fullName: name(
    "register.errors.fullNameRequired",
    "register.errors.fullNameTooLong",
  ),
  email: z
    .string()
    .trim()
    .min(1, "register.errors.emailRequired")
    .pipe(
      z
        .string()
        .max(254, "register.errors.emailTooLong")
        .email("register.errors.emailInvalid"),
    ),
  password: z.string().min(1, "register.errors.passwordRequired"),
  restaurantName: name(
    "register.errors.restaurantNameRequired",
    "register.errors.restaurantNameTooLong",
  ),
});

export type RegisterValues = z.infer<typeof registerSchema>;
