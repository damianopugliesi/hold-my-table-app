import { ApiProblemError } from "@/features/setup/apiProblem";

export type CreateRuleCode =
  "SLOT_NOT_BOOKABLE" | "PARTY_SIZE_NOT_ALLOWED" | "OUTSIDE_BOOKING_WINDOW";

export type CreateFailure =
  | { kind: "offline" }
  | { kind: "validation"; errors: { field: string; message: string }[] }
  | { kind: "slotTaken" }
  | {
      kind: "rule";
      code: CreateRuleCode;
      minPartySize?: number;
      maxPartySize?: number;
      lastBookableDate?: string;
    }
  | { kind: "forbidden" }
  | { kind: "notFound" }
  | { kind: "generic"; traceId?: string };

const RULE_CODES: readonly string[] = [
  "SLOT_NOT_BOOKABLE",
  "PARTY_SIZE_NOT_ALLOWED",
  "OUTSIDE_BOOKING_WINDOW",
];

/** Turns a failed `POST /reservations` into the kind the form shows (chapter 05, Error mapping). */
export function classifyCreateFailure(error: unknown): CreateFailure {
  if (!(error instanceof ApiProblemError)) return { kind: "offline" };
  const { status, code, extras } = error;
  if (status === 400 && code === "VALIDATION_ERROR" && error.errors.length > 0) {
    return { kind: "validation", errors: error.errors };
  }
  if (status === 409 && code === "SLOT_TAKEN") return { kind: "slotTaken" };
  if (status === 422 && code !== null && RULE_CODES.includes(code)) {
    const failure: CreateFailure = { kind: "rule", code: code as CreateRuleCode };
    if (typeof extras.minPartySize === "number") failure.minPartySize = extras.minPartySize;
    if (typeof extras.maxPartySize === "number") failure.maxPartySize = extras.maxPartySize;
    if (typeof extras.lastBookableDate === "string") {
      failure.lastBookableDate = extras.lastBookableDate;
    }
    return failure;
  }
  if (status === 404) return { kind: "notFound" };
  if (status === 403 && code === "FORBIDDEN") return { kind: "forbidden" };
  return { kind: "generic", traceId: error.traceId ?? undefined };
}
