import { ApiProblemError } from "@/features/setup/apiProblem";

import { classifyCreateFailure } from "./createFailure";

/**
 * Task 05-02, AC 3. Error mapping table of docs/chapters/05-new-reservation.md; problem bodies
 * from `createManagerReservation` (docs/api-contract/openapi.yaml).
 *
 * Assumed API of './createFailure':
 *   classifyCreateFailure(error: unknown): CreateFailure
 *   CreateFailure =
 *     | { kind: "offline" }
 *     | { kind: "validation"; errors: { field: string; message: string }[] }
 *     | { kind: "slotTaken" }
 *     | { kind: "rule"; code: "SLOT_NOT_BOOKABLE" | "PARTY_SIZE_NOT_ALLOWED" | "OUTSIDE_BOOKING_WINDOW";
 *         minPartySize?: number; maxPartySize?: number; lastBookableDate?: string }
 *     | { kind: "forbidden" } | { kind: "notFound" }
 *     | { kind: "generic"; traceId?: string }
 * Extras are read from the problem body given to `ApiProblemError`; absent extras are undefined.
 */
const problem = (status: number, extra: Record<string, unknown> = {}) =>
  new ApiProblemError(status, { status, ...extra });

describe("classifyCreateFailure", () => {
  it("maps 400 VALIDATION_ERROR to validation with every field error, in order", () => {
    const errors = [
      { field: "guest.phone", message: "must match E.164" },
      { field: "startAt", message: "must not be null" },
      { field: "somethingNew", message: "unknown to the form" },
    ];
    expect(classifyCreateFailure(problem(400, { code: "VALIDATION_ERROR", errors }))).toEqual({
      kind: "validation",
      errors,
    });
  });

  it("maps a 400 without field errors and without VALIDATION_ERROR to generic", () => {
    expect(classifyCreateFailure(problem(400, { code: "BAD_REQUEST", traceId: "t-400" }))).toEqual({
      kind: "generic",
      traceId: "t-400",
    });
  });

  it("maps 409 SLOT_TAKEN to slotTaken", () => {
    expect(classifyCreateFailure(problem(409, { code: "SLOT_TAKEN" }))).toEqual({
      kind: "slotTaken",
    });
  });

  it("does not treat a 409 with another code as slotTaken", () => {
    expect(classifyCreateFailure(problem(409, { code: "OTHER", traceId: "t-409" }))).toEqual({
      kind: "generic",
      traceId: "t-409",
    });
  });

  it("maps 422 SLOT_NOT_BOOKABLE to rule with no extras", () => {
    expect(classifyCreateFailure(problem(422, { code: "SLOT_NOT_BOOKABLE" }))).toEqual({
      kind: "rule",
      code: "SLOT_NOT_BOOKABLE",
    });
  });

  it("maps 422 PARTY_SIZE_NOT_ALLOWED to rule with minPartySize and maxPartySize", () => {
    expect(
      classifyCreateFailure(
        problem(422, { code: "PARTY_SIZE_NOT_ALLOWED", minPartySize: 2, maxPartySize: 10 }),
      ),
    ).toEqual({ kind: "rule", code: "PARTY_SIZE_NOT_ALLOWED", minPartySize: 2, maxPartySize: 10 });
  });

  it("maps 422 OUTSIDE_BOOKING_WINDOW to rule with lastBookableDate", () => {
    expect(
      classifyCreateFailure(
        problem(422, {
          code: "OUTSIDE_BOOKING_WINDOW",
          lastBookableDate: "2027-01-17",
          bookingWindowDays: 60,
        }),
      ),
    ).toEqual({ kind: "rule", code: "OUTSIDE_BOOKING_WINDOW", lastBookableDate: "2027-01-17" });
  });

  it("ignores an extra of the wrong type", () => {
    expect(
      classifyCreateFailure(
        problem(422, { code: "PARTY_SIZE_NOT_ALLOWED", minPartySize: "2", maxPartySize: 10 }),
      ),
    ).toEqual({ kind: "rule", code: "PARTY_SIZE_NOT_ALLOWED", maxPartySize: 10 });
  });

  it("maps a 422 with an unknown code to generic with the trace id", () => {
    expect(classifyCreateFailure(problem(422, { code: "NEW_RULE", traceId: "t-422" }))).toEqual({
      kind: "generic",
      traceId: "t-422",
    });
  });

  it("maps 404 to notFound", () => {
    expect(classifyCreateFailure(problem(404, { code: "NOT_FOUND" }))).toEqual({
      kind: "notFound",
    });
  });

  it("maps 403 FORBIDDEN to forbidden", () => {
    expect(classifyCreateFailure(problem(403, { code: "FORBIDDEN" }))).toEqual({
      kind: "forbidden",
    });
  });

  it("does not treat a 403 with another code as forbidden", () => {
    expect(classifyCreateFailure(problem(403, { code: "OTHER", traceId: "t-403" }))).toEqual({
      kind: "generic",
      traceId: "t-403",
    });
  });

  it("maps a network error (not an API answer) to offline", () => {
    expect(classifyCreateFailure(new TypeError("Failed to fetch"))).toEqual({ kind: "offline" });
  });

  it("maps 429 to generic with the trace id", () => {
    expect(classifyCreateFailure(problem(429, { code: "RATE_LIMITED", traceId: "t-429" }))).toEqual(
      { kind: "generic", traceId: "t-429" },
    );
  });

  it("maps a 5xx to generic with the trace id", () => {
    expect(classifyCreateFailure(problem(503, { code: "UNAVAILABLE", traceId: "t-503" }))).toEqual({
      kind: "generic",
      traceId: "t-503",
    });
  });

  it("maps an unknown status to generic and leaves the trace id undefined when absent", () => {
    expect(classifyCreateFailure(problem(418))).toEqual({ kind: "generic", traceId: undefined });
  });
});
