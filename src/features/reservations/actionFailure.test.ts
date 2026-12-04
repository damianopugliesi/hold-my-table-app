import { ApiProblemError } from "@/features/setup/apiProblem";

import { classifyActionFailure } from "./actionFailure";

// Task 04-10b: pure move of `classifyActionFailure` out of ActionConfirmSheet.tsx, no behaviour
// change. Error mapping of chapter 04.
const problem = (status: number, extra: Record<string, unknown> = {}) =>
  new ApiProblemError(status, { status, ...extra });

describe("classifyActionFailure", () => {
  it("maps 409 INVALID_STATE_TRANSITION to conflict", () => {
    expect(classifyActionFailure(problem(409, { code: "INVALID_STATE_TRANSITION" }))).toEqual({
      kind: "conflict",
    });
  });

  it("does not treat a 409 with another code as a conflict", () => {
    expect(
      classifyActionFailure(problem(409, { code: "SOMETHING_ELSE", traceId: "t-409" })),
    ).toEqual({
      kind: "generic",
      traceId: "t-409",
    });
  });

  it("maps 404 to notFound", () => {
    expect(classifyActionFailure(problem(404, { code: "NOT_FOUND" }))).toEqual({
      kind: "notFound",
    });
  });

  it("maps 403 FORBIDDEN to forbidden", () => {
    expect(classifyActionFailure(problem(403, { code: "FORBIDDEN" }))).toEqual({
      kind: "forbidden",
    });
  });

  it("does not treat a 403 with another code as forbidden", () => {
    expect(classifyActionFailure(problem(403, { code: "OTHER", traceId: "t-403" }))).toEqual({
      kind: "generic",
      traceId: "t-403",
    });
  });

  it("maps a 400 with a reason field error to validation with the server message", () => {
    const error = problem(400, {
      code: "VALIDATION_ERROR",
      errors: [
        { field: "other", message: "ignored" },
        { field: "reason", message: "Reason is too long" },
      ],
    });
    expect(classifyActionFailure(error)).toEqual({
      kind: "validation",
      reason: "Reason is too long",
    });
  });

  it("maps a 400 without a reason field error to generic with the trace id", () => {
    const error = problem(400, {
      code: "VALIDATION_ERROR",
      traceId: "t-400",
      errors: [{ field: "other", message: "bad" }],
    });
    expect(classifyActionFailure(error)).toEqual({ kind: "generic", traceId: "t-400" });
  });

  it("maps a 400 with no field errors at all to generic", () => {
    expect(classifyActionFailure(problem(400, { traceId: "t-400b" }))).toEqual({
      kind: "generic",
      traceId: "t-400b",
    });
  });

  it("maps a network error (not an API answer) to offline", () => {
    expect(classifyActionFailure(new TypeError("Failed to fetch"))).toEqual({ kind: "offline" });
  });

  it("maps a 5xx to generic with the trace id", () => {
    expect(classifyActionFailure(problem(500, { code: "INTERNAL", traceId: "t-500" }))).toEqual({
      kind: "generic",
      traceId: "t-500",
    });
  });

  it("maps an unknown status to generic and leaves the trace id undefined when absent", () => {
    expect(classifyActionFailure(problem(418))).toEqual({ kind: "generic", traceId: undefined });
  });
});
