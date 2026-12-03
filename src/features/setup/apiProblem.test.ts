/**
 * Task 03-08b: shared API problem error (docs/tasks/03-setup-08b-api-problem-error.md).
 *
 * Contract of `src/features/setup/apiProblem.ts`:
 *  - `new ApiProblemError(status, body)`: `status`, `code` (problemCode(body)), `traceId`
 *    (string or null), `errors` (fieldErrors(body)), `missingSteps` (onboarding steps of the body
 *    in the fixed order emailVerified, profile, hasTable, hasShift; unknown values dropped; [] when
 *    absent or not an array), `message` "API answered <status>", an `Error` subclass.
 *  - `isNetworkError(e)`: true for anything not an ApiProblemError, except null/undefined.
 *  - `traceIdOf(e)`: the traceId of an ApiProblemError, undefined otherwise or when it has none.
 *  - Single source: `@/features/floor/api` and `@/features/onboarding/api` do not re-export the
 *    three names (task 03-10b); `@/features/onboarding/api` throws the shared class.
 */
import { fieldErrors, problemCode } from "@/features/auth/rateLimit";
import * as floorApi from "@/features/floor/api";
import * as onboardingApi from "@/features/onboarding/api";

import { ApiProblemError, isNetworkError, traceIdOf } from "./apiProblem";

describe("ApiProblemError", () => {
  it("is an Error with the status in its message", () => {
    const error = new ApiProblemError(503, null);
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(ApiProblemError);
    expect(error.message).toBe("API answered 503");
    expect(error.status).toBe(503);
  });

  it("reads code, traceId and field errors of a problem+json body", () => {
    const body = {
      code: "VALIDATION_ERROR",
      traceId: "trace-1",
      errors: [
        { field: "name", message: "too long" },
        { field: 3, message: "ignored" },
      ],
    };
    const error = new ApiProblemError(400, body);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.traceId).toBe("trace-1");
    expect(error.errors).toEqual([{ field: "name", message: "too long" }]);
    expect(error.code).toBe(problemCode(body));
    expect(error.errors).toEqual(fieldErrors(body));
  });

  it("keeps the onboarding missing steps in checklist order and drops unknown ones", () => {
    const error = new ApiProblemError(409, {
      code: "ONBOARDING_INCOMPLETE",
      missingSteps: ["hasShift", "bogus", "profile", 7],
    });
    expect(error.missingSteps).toEqual(["profile", "hasShift"]);
  });

  it.each([null, undefined, "boom", 42, [], {}, { missingSteps: "profile" }])(
    "falls back to empty values for the body %p",
    (body) => {
      const error = new ApiProblemError(500, body);
      expect(error.code).toBeNull();
      expect(error.traceId).toBeNull();
      expect(error.errors).toEqual([]);
      expect(error.missingSteps).toEqual([]);
    },
  );

  it("ignores a traceId or code that is not a string", () => {
    const error = new ApiProblemError(500, { code: 5, traceId: 9 });
    expect(error.code).toBeNull();
    expect(error.traceId).toBeNull();
  });
});

describe("isNetworkError", () => {
  it("is false for an API answer", () => {
    expect(isNetworkError(new ApiProblemError(500, null))).toBe(false);
  });

  it.each([new TypeError("Failed to fetch"), new Error("x"), "offline", 0])(
    "is true for %p, which is not an API answer",
    (error) => {
      expect(isNetworkError(error)).toBe(true);
    },
  );

  it("is false without an error", () => {
    expect(isNetworkError(null)).toBe(false);
    expect(isNetworkError(undefined)).toBe(false);
  });
});

describe("traceIdOf", () => {
  it("returns the trace id of an API answer", () => {
    expect(traceIdOf(new ApiProblemError(500, { traceId: "abc" }))).toBe("abc");
  });

  it("is undefined without a trace id or for other errors", () => {
    expect(traceIdOf(new ApiProblemError(500, {}))).toBeUndefined();
    expect(traceIdOf(new TypeError("Failed to fetch"))).toBeUndefined();
    expect(traceIdOf(null)).toBeUndefined();
  });
});

describe("single source of the problem error", () => {
  it.each([
    ["floor/api", floorApi],
    ["onboarding/api", onboardingApi],
  ])("%s does not re-export the shared class and helpers", (_name, module) => {
    const exported = module as Record<string, unknown>;
    expect(exported.ApiProblemError).toBeUndefined();
    expect(exported.isNetworkError).toBeUndefined();
    expect(exported.traceIdOf).toBeUndefined();
  });
});
