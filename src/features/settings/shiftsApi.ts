import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import type { components } from "@/api/schema";
import { apiClient } from "@/features/auth/apiClient";
import { ApiProblemError } from "@/features/setup/apiProblem";

type Schemas = components["schemas"];
export type Shift = Schemas["ShiftResponse"];
export type CreateShiftFields = Omit<Schemas["CreateShiftRequest"], "dayOfWeek">;
export type PatchShiftFields = Omit<Schemas["PatchShiftRequest"], "version">;

/** Outcome of one day of a multi-day create. */
export type DayOutcome =
  | { day: number; status: "created"; shift: Shift }
  | { day: number; status: "failed"; error: unknown };

export const SHIFTS_KEY = ["shifts"] as const;
const ONBOARDING_KEY = ["restaurant", "onboarding"] as const;
const STALE_TIME_MS = 5 * 60 * 1000;

function failIfRejected(result: { response: Response; error?: unknown }): void {
  if (!result.response.ok) throw new ApiProblemError(result.response.status, result.error);
}

/** `GET /shifts`, long-lived like the other lookups (areas, tables). */
export function useShifts(enabled = true) {
  return useQuery({
    queryKey: SHIFTS_KEY,
    enabled,
    staleTime: STALE_TIME_MS,
    queryFn: async (): Promise<Shift[]> => {
      const result = await apiClient.GET("/api/v1/manager/shifts");
      failIfRejected(result);
      return result.data ?? [];
    },
  });
}

/** Marks the shifts and the setup checklist stale; settles once the active lists are refetched. */
async function invalidate(client: QueryClient) {
  await Promise.all([
    client.invalidateQueries({ queryKey: [...SHIFTS_KEY] }),
    client.invalidateQueries({ queryKey: [...ONBOARDING_KEY] }),
  ]);
}

/**
 * One `POST` per day, strictly in order. A failure never stops the rest and never rejects: the
 * result lists every day as created or failed. Invalidates when at least one day was created.
 */
export function useCreateShifts() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      days,
      ...fields
    }: { days: number[] } & CreateShiftFields): Promise<DayOutcome[]> => {
      const outcomes: DayOutcome[] = [];
      for (const day of days) {
        try {
          const result = await apiClient.POST("/api/v1/manager/shifts", {
            body: { ...fields, dayOfWeek: day },
          });
          failIfRejected(result);
          if (result.data === undefined)
            throw new ApiProblemError(result.response.status, undefined);
          outcomes.push({ day, status: "created", shift: result.data });
        } catch (error) {
          outcomes.push({ day, status: "failed", error });
        }
      }
      return outcomes;
    },
    onSuccess: async (outcomes) => {
      if (outcomes.some((outcome) => outcome.status === "created")) await invalidate(client);
    },
  });
}

export function usePatchShift() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      version,
      ...fields
    }: { id: string; version: number } & PatchShiftFields) => {
      failIfRejected(
        await apiClient.PATCH("/api/v1/manager/shifts/{id}", {
          params: { path: { id } },
          body: { ...fields, version },
        }),
      );
    },
    onSuccess: () => invalidate(client),
  });
}

export function useDeleteShift() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      failIfRejected(
        await apiClient.DELETE("/api/v1/manager/shifts/{id}", { params: { path: { id } } }),
      );
    },
    onSuccess: () => invalidate(client),
  });
}
