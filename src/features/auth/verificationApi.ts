import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";
import { fieldErrors, parseRetryAfter } from "./rateLimit";

export type VerificationFailure =
  | { kind: "rateLimited"; retryAfterSeconds: number }
  | { kind: "validation"; errors: { field: string; message: string }[] }
  | { kind: "expired" }
  | { kind: "invalid" }
  | { kind: "offline" }
  | { kind: "generic" };

/** Thrown by the register, resend and verify mutations; the screen maps `failure` to a message. */
export type VerificationError = Error & { failure: VerificationFailure };

// A factory, not a class: `instanceof` is unreliable for Error subclasses once transpiled.
function verificationError(failure: VerificationFailure): VerificationError {
  return Object.assign(new Error(failure.kind), { failure });
}

export function isVerificationError(
  error: unknown,
): error is VerificationError {
  return error instanceof Error && "failure" in error;
}

export type RegisterBody = {
  fullName: string;
  email: string;
  password: string;
  restaurantName: string;
  locale: "it" | "en";
};

type Outcome = {
  response: Response;
  error?: unknown;
};

/** Turns a non-2xx answer (or a network failure) into a typed failure. */
function failureFrom({ response, error }: Outcome): VerificationError {
  if (response.status === 429) {
    return verificationError({
      kind: "rateLimited",
      retryAfterSeconds: Math.max(1, parseRetryAfter(response)),
    });
  }
  const errors = fieldErrors(error);
  if (response.status === 400 && errors.length > 0) {
    return verificationError({ kind: "validation", errors });
  }
  return verificationError({ kind: "generic" });
}

async function postRegister(body: RegisterBody): Promise<void> {
  let result;
  try {
    result = await apiClient.POST("/api/v1/manager/auth/register", { body });
  } catch {
    throw verificationError({ kind: "offline" });
  }
  if (!result.response.ok) throw failureFrom(result);
}

async function postResend(body: { email: string }): Promise<void> {
  let result;
  try {
    result = await apiClient.POST("/api/v1/manager/auth/verify-email/resend", {
      body,
    });
  } catch {
    throw verificationError({ kind: "offline" });
  }
  if (!result.response.ok) throw failureFrom(result);
}

async function postVerify(body: { token: string }): Promise<void> {
  let result;
  try {
    result = await apiClient.POST("/api/v1/manager/auth/verify-email", {
      body,
    });
  } catch {
    throw verificationError({ kind: "offline" });
  }
  const { status, ok } = result.response;
  if (ok) return;
  if (status === 410) throw verificationError({ kind: "expired" });
  if (status === 400) throw verificationError({ kind: "invalid" });
  throw verificationError({ kind: "generic" });
}

/** `POST /auth/register`: resolves on 201. Never touches the session. */
export function useRegister() {
  return useMutation<void, VerificationError, RegisterBody>({
    mutationFn: postRegister,
  });
}

/** `POST /auth/verify-email/resend`: resolves on 202. Also used by the verification screen. */
export function useResendVerification() {
  return useMutation<void, VerificationError, { email: string }>({
    mutationFn: postResend,
  });
}

/** Lets the verify screen read the last outcome again after the URL clean-up remounts it. */
export const VERIFY_EMAIL_MUTATION_KEY = ["verify-email"] as const;

/** `POST /auth/verify-email`: resolves on 204 and refreshes `['me']` (the flag changed). */
export function useVerifyEmail() {
  const queryClient = useQueryClient();
  return useMutation<void, VerificationError, { token: string }>({
    mutationKey: VERIFY_EMAIL_MUTATION_KEY,
    mutationFn: postVerify,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
  });
}
