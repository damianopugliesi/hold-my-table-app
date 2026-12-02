import { z } from "zod";

/**
 * Mirrors `LoginRequest` (docs/api-contract/openapi.yaml). Every message is a key of the `auth`
 * i18n namespace. The e-mail is trimmed; the password never is.
 */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "login.errors.emailRequired")
    .pipe(
      z
        .string()
        .max(254, "login.errors.emailTooLong")
        .email("login.errors.emailInvalid"),
    ),
  password: z
    .string()
    .min(1, "login.errors.passwordRequired")
    .max(128, "login.errors.passwordTooLong"),
});

export type LoginValues = z.infer<typeof loginSchema>;
