/**
 * Task 02-01: RFC 9457 Problem parsing.
 *
 * Public API expected from `src/features/auth/problem.ts`:
 *  - `type ParsedProblem = {
 *       isProblem: boolean;          // false for a non-Problem body (HTML, empty, plain JSON...)
 *       status: number;              // HTTP status of the response (body.status when it is a Problem)
 *       code: string | null;         // Problem.code, null for a non-Problem body
 *       traceId: string | null;
 *       errors: { field: string; message: string }[];  // [] when absent
 *       retryAfterSeconds: number | null;  // Retry-After header in seconds, null when absent/invalid
 *     }`
 *  - `parseProblem(response: Response): Promise<ParsedProblem>`  never throws, never reads the
 *    original body twice (it clones the response, so the caller can still read it).
 * Branching is on `code` only, never on title/detail.
 */
import { parseProblem } from "./problem";

function problemResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 422,
    headers: { "Content-Type": "application/problem+json" },
    ...init,
  });
}

describe("parseProblem", () => {
  it("returns code, status and traceId of a Problem", async () => {
    const result = await parseProblem(
      problemResponse(
        {
          type: "about:blank",
          title: "Nope",
          status: 401,
          code: "TOKEN_REUSED",
          traceId: "abc123",
        },
        { status: 401 },
      ),
    );

    expect(result).toMatchObject({
      isProblem: true,
      status: 401,
      code: "TOKEN_REUSED",
      traceId: "abc123",
      errors: [],
      retryAfterSeconds: null,
    });
  });

  it("returns the field errors of a VALIDATION_ERROR", async () => {
    const errors = [
      {
        field: "guest.phone",
        message: "must be a phone number in E.164 format",
      },
      { field: "partySize", message: "must be greater than 0" },
    ];

    const result = await parseProblem(
      problemResponse(
        {
          title: "Invalid",
          status: 400,
          code: "VALIDATION_ERROR",
          traceId: "t1",
          errors,
        },
        { status: 400 },
      ),
    );

    expect(result.code).toBe("VALIDATION_ERROR");
    expect(result.errors).toEqual(errors);
  });

  it("returns Retry-After in seconds on a 429", async () => {
    const result = await parseProblem(
      problemResponse(
        {
          title: "Slow down",
          status: 429,
          code: "RATE_LIMITED",
          traceId: "t2",
        },
        {
          status: 429,
          headers: {
            "Content-Type": "application/problem+json",
            "Retry-After": "30",
          },
        },
      ),
    );

    expect(result.code).toBe("RATE_LIMITED");
    expect(result.retryAfterSeconds).toBe(30);
  });

  it("returns Retry-After even when the body is not a Problem", async () => {
    const result = await parseProblem(
      new Response("Too many requests", {
        status: 429,
        headers: { "Retry-After": "7" },
      }),
    );

    expect(result.isProblem).toBe(false);
    expect(result.status).toBe(429);
    expect(result.retryAfterSeconds).toBe(7);
  });

  it("ignores a Retry-After that is not a number of seconds", async () => {
    const result = await parseProblem(
      new Response("x", { status: 503, headers: { "Retry-After": "soon" } }),
    );

    expect(result.retryAfterSeconds).toBeNull();
  });

  it("returns a generic result for an HTML body", async () => {
    const result = await parseProblem(
      new Response("<html>Bad gateway</html>", {
        status: 502,
        headers: { "Content-Type": "text/html" },
      }),
    );

    expect(result).toEqual({
      isProblem: false,
      status: 502,
      code: null,
      traceId: null,
      errors: [],
      retryAfterSeconds: null,
    });
  });

  it("returns a generic result for an empty body", async () => {
    const result = await parseProblem(new Response(null, { status: 500 }));

    expect(result).toMatchObject({ isProblem: false, status: 500, code: null });
  });

  it("returns a generic result for JSON that is not a Problem", async () => {
    const result = await parseProblem(
      new Response(JSON.stringify({ message: "boom" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    );

    expect(result).toMatchObject({
      isProblem: false,
      status: 500,
      code: null,
      traceId: null,
    });
  });

  it("does not throw on malformed JSON", async () => {
    const result = await parseProblem(
      new Response("{not json", {
        status: 500,
        headers: { "Content-Type": "application/problem+json" },
      }),
    );

    expect(result).toMatchObject({ isProblem: false, status: 500, code: null });
  });

  it("leaves the body readable for the caller", async () => {
    const response = problemResponse(
      { status: 409, code: "SLOT_TAKEN", traceId: "t3", title: "x" },
      {
        status: 409,
      },
    );

    await parseProblem(response);

    await expect(response.json()).resolves.toMatchObject({
      code: "SLOT_TAKEN",
    });
  });
});
