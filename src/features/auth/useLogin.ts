import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";

import { apiClient } from "./apiClient";
import type { LoginValues } from "./loginSchema";
import { safeNext } from "./nextParam";
import type { TokenResponse } from "./SessionProvider";
import { useSession } from "./useSession";

export type LoginFailure =
  | { kind: "invalidCredentials" }
  | { kind: "rateLimited"; retryAfterSeconds: number }
  | { kind: "validation"; errors: { field: string; message: string }[] }
  | { kind: "offline" }
  | { kind: "generic" };

/** Thrown by the login mutation; the screen maps `failure` to a message. */
export type LoginError = Error & { failure: LoginFailure };

// A factory, not a class: `instanceof` is unreliable for Error subclasses once transpiled.
function loginError(failure: LoginFailure): LoginError {
  return Object.assign(new Error(failure.kind), { failure });
}

export function isLoginError(error: unknown): error is LoginError {
  return error instanceof Error && "failure" in error;
}

/** Wait used when a 429 carries no usable `Retry-After`. */
const DEFAULT_RETRY_AFTER_SECONDS = 30;

function parseRetryAfter(response: Response): number {
  const raw = response.headers.get("Retry-After")?.trim() ?? "";
  return /^\d+$/.test(raw) ? Number(raw) : DEFAULT_RETRY_AFTER_SECONDS;
}

function problemCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const { code } = error as { code?: unknown };
  return typeof code === "string" ? code : null;
}

/** `errors[]` of a VALIDATION_ERROR problem. openapi-fetch has already consumed the body. */
function fieldErrors(error: unknown): { field: string; message: string }[] {
  const list =
    typeof error === "object" && error !== null
      ? (error as { errors?: unknown }).errors
      : null;
  if (!Array.isArray(list)) return [];
  const out: { field: string; message: string }[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const { field, message } = item as { field?: unknown; message?: unknown };
    if (typeof field === "string" && typeof message === "string")
      out.push({ field, message });
  }
  return out;
}

async function postLogin(values: LoginValues): Promise<TokenResponse> {
  let result;
  try {
    result = await apiClient.POST("/api/v1/manager/auth/login", {
      body: values,
    });
  } catch {
    throw loginError({ kind: "offline" });
  }
  const { data, error, response } = result;
  if (response.ok && data) return data;

  // Only INVALID_CREDENTIALS means wrong e-mail or password; any other 401 is a generic failure.
  if (response.status === 401 && problemCode(error) === "INVALID_CREDENTIALS") {
    throw loginError({ kind: "invalidCredentials" });
  }
  if (response.status === 429) {
    const seconds = parseRetryAfter(response);
    throw loginError({
      kind: "rateLimited",
      retryAfterSeconds: Math.max(1, seconds),
    });
  }
  const errors = fieldErrors(error);
  if (response.status === 400 && errors.length > 0) {
    throw loginError({ kind: "validation", errors });
  }
  throw loginError({ kind: "generic" });
}

/** `POST /auth/login`; on success stores the session and goes to `safeNext(next)`. */
export function useLogin() {
  const { signIn } = useSession();
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string | string[] }>();

  return useMutation<TokenResponse, LoginError, LoginValues>({
    mutationFn: postLogin,
    onSuccess: (tokenResponse) => {
      signIn(tokenResponse);
      // safeNext returns a plain string path; typed routes cannot know it is a valid route.
      router.replace(safeNext(next) as never);
    },
  });
}
