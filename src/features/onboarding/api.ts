import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { components } from "@/api/schema";
import { apiClient } from "@/features/auth/apiClient";
import { problemCode } from "@/features/auth/rateLimit";

export type Onboarding = components["schemas"]["OnboardingResponse"];
export type OnboardingStep = keyof Onboarding["steps"];

const ONBOARDING_KEY = ["restaurant", "onboarding"] as const;
const RESTAURANT_KEY = ["restaurant"] as const;

const STEP_KEYS: readonly OnboardingStep[] = [
  "emailVerified",
  "profile",
  "hasTable",
  "hasShift",
];

/** A non-2xx answer of the API (problem+json already parsed by openapi-fetch). */
export class OnboardingApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly traceId: string | null;
  readonly missingSteps: OnboardingStep[];

  constructor(status: number, body: unknown) {
    super(`API answered ${status}`);
    this.name = "OnboardingApiError";
    this.status = status;
    this.code = problemCode(body);
    const record =
      typeof body === "object" && body !== null
        ? (body as { traceId?: unknown; missingSteps?: unknown })
        : {};
    this.traceId = typeof record.traceId === "string" ? record.traceId : null;
    this.missingSteps = Array.isArray(record.missingSteps)
      ? STEP_KEYS.filter((key) => (record.missingSteps as unknown[]).includes(key))
      : [];
  }
}

/** A failed request that is not an API answer: the device has no connection. */
export function isNetworkError(error: unknown): boolean {
  return error !== null && error !== undefined && !(error instanceof OnboardingApiError);
}

export function traceIdOf(error: unknown): string | undefined {
  return error instanceof OnboardingApiError ? (error.traceId ?? undefined) : undefined;
}

/** `GET /restaurant/onboarding` cached under `['restaurant','onboarding']`. */
export function useOnboarding() {
  return useQuery<Onboarding>({
    queryKey: ONBOARDING_KEY,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        "/api/v1/manager/restaurant/onboarding",
      );
      if (data === undefined) throw new OnboardingApiError(response.status, error);
      return data;
    },
  });
}

/** `POST /restaurant/publish`: refreshes the checklist and the restaurant on success. */
export function usePublish() {
  const queryClient = useQueryClient();
  return useMutation<Onboarding, Error>({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.POST(
        "/api/v1/manager/restaurant/publish",
      );
      if (data === undefined) throw new OnboardingApiError(response.status, error);
      return data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ONBOARDING_KEY }),
        queryClient.invalidateQueries({ queryKey: RESTAURANT_KEY }),
      ]);
    },
  });
}

/**
 * Tab and redirect flags: true only once the checklist loaded and the restaurant is not
 * published. Never while loading, on error or offline (no hard wall on a failed read).
 */
export function useOnboardingNavigation(): {
  showOnboardingTab: boolean;
  redirectToOnboarding: boolean;
} {
  const { data } = useOnboarding();
  const unpublished = data?.published === false;
  return { showOnboardingTab: unpublished, redirectToOnboarding: unpublished };
}
