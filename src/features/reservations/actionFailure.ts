import { ApiProblemError } from "@/features/setup/apiProblem";

/** How a failed action is shown (chapter 04 Error mapping). */
export type ActionFailure =
  | { kind: "offline" }
  | { kind: "conflict" }
  | { kind: "forbidden" }
  | { kind: "notFound" }
  | { kind: "validation"; reason: string }
  | { kind: "generic"; traceId?: string };

export function classifyActionFailure(error: unknown): ActionFailure {
  if (!(error instanceof ApiProblemError)) return { kind: "offline" };
  if (error.status === 409 && error.code === "INVALID_STATE_TRANSITION") {
    return { kind: "conflict" };
  }
  if (error.status === 403 && error.code === "FORBIDDEN") return { kind: "forbidden" };
  if (error.status === 404) return { kind: "notFound" };
  if (error.status === 400) {
    const reason = error.errors.find((item) => item.field === "reason");
    if (reason !== undefined) return { kind: "validation", reason: reason.message };
  }
  return { kind: "generic", traceId: error.traceId ?? undefined };
}
