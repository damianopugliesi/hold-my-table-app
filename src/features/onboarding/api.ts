import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { components } from "@/api/schema";
import { apiClient } from "@/features/auth/apiClient";
import { ApiProblemError, isNetworkError, traceIdOf } from "@/features/setup/apiProblem";

export type Onboarding = components["schemas"]["OnboardingResponse"];
export type OnboardingStep = keyof Onboarding["steps"];

const ONBOARDING_KEY = ["restaurant", "onboarding"] as const;
const RESTAURANT_KEY = ["restaurant"] as const;

export { ApiProblemError, isNetworkError, traceIdOf };

/** `GET /restaurant/onboarding` cached under `['restaurant','onboarding']`. */
export function useOnboarding() {
  return useQuery<Onboarding>({
    queryKey: ONBOARDING_KEY,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET(
        "/api/v1/manager/restaurant/onboarding",
      );
      if (data === undefined) throw new ApiProblemError(response.status, error);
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
      if (data === undefined) throw new ApiProblemError(response.status, error);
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
