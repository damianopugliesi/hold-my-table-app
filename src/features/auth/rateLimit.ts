import { useCallback, useEffect, useState } from "react";

/** Wait used when a 429 carries no usable `Retry-After`. */
const DEFAULT_RETRY_AFTER_SECONDS = 30;

/** Seconds from a 429 `Retry-After` header (integer seconds); 30 when missing or unusable. */
export function parseRetryAfter(response: Response): number {
  const raw = response.headers.get("Retry-After")?.trim() ?? "";
  return /^\d+$/.test(raw) ? Number(raw) : DEFAULT_RETRY_AFTER_SECONDS;
}

/** `code` of a problem+json body already parsed by openapi-fetch, or null. */
export function problemCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const { code } = error as { code?: unknown };
  return typeof code === "string" ? code : null;
}

/** `errors[]` of a VALIDATION_ERROR problem. openapi-fetch has already consumed the body. */
export function fieldErrors(
  error: unknown,
): { field: string; message: string }[] {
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

/**
 * Rate-limit wait. `initial` is the seconds announced by a stable alert; `remaining` is the live
 * per-second countdown. Counts down to a deadline, so a throttled timer cannot stretch the wait.
 */
export function useCooldown() {
  const [end, setEnd] = useState<number | null>(null);
  const [initial, setInitial] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (end === null) return undefined;
    const interval = setInterval(() => {
      const left = Math.ceil((end - Date.now()) / 1000);
      if (left <= 0) {
        setEnd(null);
        setInitial(null);
        setRemaining(0);
      } else {
        setRemaining(left);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [end]);

  const start = useCallback((seconds: number) => {
    setInitial(seconds);
    setRemaining(seconds);
    setEnd(Date.now() + seconds * 1000);
  }, []);

  return { initial, remaining, active: remaining > 0, start };
}
