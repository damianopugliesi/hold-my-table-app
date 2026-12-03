/**
 * Test helper: builds an RFC 7807 `application/problem+json` MSW response, the error shape the
 * backend answers with (docs/api-contract/notes.md). `extra.headers` become response headers
 * (e.g. `Retry-After`); every other `extra` key is merged into the JSON body (e.g. `errors`).
 */
import { HttpResponse } from "msw";

export function problem(
  status: number,
  code: string,
  extra: { headers?: Record<string, string>; [key: string]: unknown } = {},
) {
  const { headers, ...body } = extra;
  return HttpResponse.json(
    { type: "about:blank", title: code, status, code, traceId: "t-1", ...body },
    {
      status,
      headers: { "Content-Type": "application/problem+json", ...headers },
    },
  );
}
