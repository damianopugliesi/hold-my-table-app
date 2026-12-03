import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import type { components } from "@/api/schema";
import { apiClient } from "@/features/auth/apiClient";
import { fieldErrors, problemCode } from "@/features/auth/rateLimit";

type Schemas = components["schemas"];
export type Area = Schemas["AreaResponse"];
export type Table = Schemas["TableResponse"];
export type CreateAreaBody = Schemas["CreateAreaRequest"];
export type CreateTableBody = Schemas["CreateTableRequest"];
type PatchAreaBody = Schemas["PatchAreaRequest"];
type PatchTableBody = Schemas["PatchTableRequest"];

const AREAS_KEY = ["areas"] as const;
const TABLES_KEY = ["tables"] as const;
const ONBOARDING_KEY = ["restaurant", "onboarding"] as const;
const STALE_TIME_MS = 5 * 60 * 1000;

/** A non-2xx answer of the API (problem+json already parsed by openapi-fetch). */
export class ApiProblemError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly traceId: string | null;
  readonly errors: { field: string; message: string }[];

  constructor(status: number, body: unknown) {
    super(`API answered ${status}`);
    this.name = "ApiProblemError";
    this.status = status;
    this.code = problemCode(body);
    const traceId =
      typeof body === "object" && body !== null
        ? (body as { traceId?: unknown }).traceId
        : undefined;
    this.traceId = typeof traceId === "string" ? traceId : null;
    this.errors = fieldErrors(body);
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

/** What the sheets do with the outcome of a save or a delete (the screen owns the list). */
export type SheetCallbacks = {
  onClose: () => void;
  /** The write succeeded: close the sheet and announce it. */
  onDone: (outcome: "saved" | "deleted") => void;
  /** `404`: the item no longer exists: close, refetch, tell the user. */
  onGone: () => void;
  /** `403 FORBIDDEN`: the role changed: show the read-only notice, refresh `/me`. */
  onForbidden: () => void;
  /** A delete was refused (`AREA_IN_USE`, `TABLE_HAS_FUTURE_RESERVATIONS`): close and explain. */
  onRefused: (message: FailureMessageKey) => void;
};

/** i18n keys of the messages a failed write can show in a form alert. */
export type FailureMessageKey =
  | "common:errors.CONCURRENT_MODIFICATION"
  | "common:errors.generic"
  | "floor:errors.AREA_IN_USE"
  | "floor:errors.TABLE_HAS_FUTURE_RESERVATIONS";

export type Failure =
  | { kind: "offline" }
  | { kind: "forbidden" }
  | { kind: "notFound" }
  | { kind: "conflict" }
  | { kind: "futureReservations" }
  | { kind: "areaInUse" }
  | { kind: "validation"; errors: { field: string; message: string }[] }
  | { kind: "generic"; traceId?: string };

/** Maps a rejected mutation to the case the UI handles (docs/architecture.md, Error handling). */
export function classifyFailure(error: unknown): Failure {
  if (!(error instanceof ApiProblemError)) return { kind: "offline" };
  if (error.status === 403 && error.code === "FORBIDDEN") return { kind: "forbidden" };
  if (error.status === 404) return { kind: "notFound" };
  if (error.code === "CONCURRENT_MODIFICATION") return { kind: "conflict" };
  if (error.code === "AREA_IN_USE") return { kind: "areaInUse" };
  if (error.code === "TABLE_HAS_FUTURE_RESERVATIONS") return { kind: "futureReservations" };
  if (error.status === 400 && error.errors.length > 0)
    return { kind: "validation", errors: error.errors };
  return { kind: "generic", traceId: error.traceId ?? undefined };
}

export function failureMessageKey(failure: Failure): FailureMessageKey {
  switch (failure.kind) {
    case "conflict":
      return "common:errors.CONCURRENT_MODIFICATION";
    case "areaInUse":
      return "floor:errors.AREA_IN_USE";
    case "futureReservations":
      return "floor:errors.TABLE_HAS_FUTURE_RESERVATIONS";
    default:
      return "common:errors.generic";
  }
}

function failIfRejected(result: { response: Response; error?: unknown }): void {
  if (!result.response.ok) throw new ApiProblemError(result.response.status, result.error);
}

/** `enabled` lets a screen hold the request until the session is open (default: always on). */
export function useAreas(enabled = true) {
  return useQuery({
    queryKey: AREAS_KEY,
    enabled,
    staleTime: STALE_TIME_MS,
    queryFn: async (): Promise<Area[]> => {
      const result = await apiClient.GET("/api/v1/manager/areas");
      failIfRejected(result);
      return result.data ?? [];
    },
  });
}

export function useTables(enabled = true) {
  return useQuery({
    queryKey: TABLES_KEY,
    enabled,
    staleTime: STALE_TIME_MS,
    queryFn: async (): Promise<Table[]> => {
      const result = await apiClient.GET("/api/v1/manager/tables");
      failIfRejected(result);
      return result.data ?? [];
    },
  });
}

/**
 * Marks the keys stale after a successful write (the setup checklist always follows). The
 * mutation settles once the active lists are refetched, so a sheet closes on fresh data.
 */
async function invalidate(client: QueryClient, own: readonly (readonly string[])[]) {
  await Promise.all(
    [...own, ONBOARDING_KEY].map((key) => client.invalidateQueries({ queryKey: [...key] })),
  );
}

export function useCreateArea() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateAreaBody) => {
      failIfRejected(await apiClient.POST("/api/v1/manager/areas", { body }));
    },
    onSuccess: () => invalidate(client, [AREAS_KEY]),
  });
}

export function usePatchArea() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: { id: string } & PatchAreaBody) => {
      failIfRejected(
        await apiClient.PATCH("/api/v1/manager/areas/{id}", {
          params: { path: { id } },
          body,
        }),
      );
    },
    onSuccess: () => invalidate(client, [AREAS_KEY]),
  });
}

export function useDeleteArea() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      failIfRejected(
        await apiClient.DELETE("/api/v1/manager/areas/{id}", { params: { path: { id } } }),
      );
    },
    onSuccess: () => invalidate(client, [AREAS_KEY, TABLES_KEY]),
  });
}

export function useCreateTable() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateTableBody) => {
      failIfRejected(await apiClient.POST("/api/v1/manager/tables", { body }));
    },
    onSuccess: () => invalidate(client, [TABLES_KEY]),
  });
}

/** `force: true` sends `?force=true` (accept a change that touches future reservations). */
export function usePatchTable() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      force,
      ...body
    }: { id: string; force?: boolean } & PatchTableBody) => {
      failIfRejected(
        await apiClient.PATCH("/api/v1/manager/tables/{id}", {
          params: { path: { id }, query: force === true ? { force: true } : {} },
          body,
        }),
      );
    },
    onSuccess: () => invalidate(client, [TABLES_KEY]),
  });
}

export function useDeleteTable() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      failIfRejected(
        await apiClient.DELETE("/api/v1/manager/tables/{id}", { params: { path: { id } } }),
      );
    },
    onSuccess: () => invalidate(client, [TABLES_KEY]),
  });
}
