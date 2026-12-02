/** RFC 9457 Problem parsing (docs/api-contract/notes.md). Branch on `code`, never on text. */
export type ParsedProblem = {
  isProblem: boolean;
  status: number;
  code: string | null;
  traceId: string | null;
  errors: { field: string; message: string }[];
  retryAfterSeconds: number | null;
};

function parseRetryAfter(response: Response): number | null {
  const raw = response.headers.get('Retry-After');
  if (raw === null || !/^\d+$/.test(raw.trim())) return null;
  return Number(raw.trim());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseErrors(value: unknown): { field: string; message: string }[] {
  if (!Array.isArray(value)) return [];
  const out: { field: string; message: string }[] = [];
  for (const item of value) {
    if (isRecord(item) && typeof item.field === 'string' && typeof item.message === 'string') {
      out.push({ field: item.field, message: item.message });
    }
  }
  return out;
}

/** Never throws; clones the response so the caller can still read the body. */
export async function parseProblem(response: Response): Promise<ParsedProblem> {
  const generic: ParsedProblem = {
    isProblem: false,
    status: response.status,
    code: null,
    traceId: null,
    errors: [],
    retryAfterSeconds: parseRetryAfter(response),
  };
  try {
    const body: unknown = await response.clone().json();
    if (!isRecord(body) || typeof body.code !== 'string') return generic;
    return {
      isProblem: true,
      status: typeof body.status === 'number' ? body.status : response.status,
      code: body.code,
      traceId: typeof body.traceId === 'string' ? body.traceId : null,
      errors: parseErrors(body.errors),
      retryAfterSeconds: generic.retryAfterSeconds,
    };
  } catch {
    return generic;
  }
}
