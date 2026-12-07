import { fieldErrors, problemCode } from "@/features/auth/rateLimit";

/** Onboarding checklist steps, in the order the UI lists them. */
const STEP_KEYS = ["emailVerified", "profile", "hasTable", "hasShift"] as const;
export type ProblemStep = (typeof STEP_KEYS)[number];

/**
 * A non-2xx answer of the API (problem+json already parsed by openapi-fetch).
 *
 * Any error that is not an `ApiProblemError` is treated as a network failure by the setup
 * screens (see `isNetworkError`): the fetch layer rejected, so there is no answer to read.
 */
export class ApiProblemError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly traceId: string | null;
  readonly errors: { field: string; message: string }[];
  readonly missingSteps: ProblemStep[];
  /** The rest of the problem body (e.g. `minPartySize` of a 422), untyped: read with care. */
  readonly extras: Readonly<Record<string, unknown>>;

  constructor(status: number, body: unknown) {
    super(`API answered ${status}`);
    this.name = "ApiProblemError";
    this.status = status;
    this.code = problemCode(body);
    this.errors = fieldErrors(body);
    const record =
      typeof body === "object" && body !== null
        ? (body as { traceId?: unknown; missingSteps?: unknown })
        : {};
    this.traceId = typeof record.traceId === "string" ? record.traceId : null;
    const steps: unknown[] = Array.isArray(record.missingSteps) ? record.missingSteps : [];
    this.missingSteps = STEP_KEYS.filter((key) => steps.includes(key));
    const {
      code: _code,
      traceId: _traceId,
      errors: _errors,
      missingSteps: _steps,
      ...rest
    } = record as Record<string, unknown>;
    this.extras = rest;
  }
}

/** Anything that is not an API answer (fetch rejected): the device has no connection. */
export function isNetworkError(error: unknown): boolean {
  return error !== null && error !== undefined && !(error instanceof ApiProblemError);
}

/** Trace id of a failed request, for the "Codice errore" line. */
export function traceIdOf(error: unknown): string | undefined {
  return error instanceof ApiProblemError ? (error.traceId ?? undefined) : undefined;
}
