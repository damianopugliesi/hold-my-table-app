import { useQuery } from "@tanstack/react-query";

import type { components } from "@/api/schema";

import { ApiProblemError } from "@/features/setup/apiProblem";

import { apiClient } from "./apiClient";
import { useSession } from "./useSession";

const ME_STALE_TIME_MS = 60_000;

export type Me = components["schemas"]["MeResponse"];

/** `GET /me` cached under `['me']`; it only runs while a session is open. */
export function useMe() {
  const { status } = useSession();
  return useQuery<Me>({
    queryKey: ["me"],
    enabled: status === "signedIn",
    // The profile rarely changes; remounting a screen must not refetch it. A successful
    // verification still refreshes it through `invalidateQueries(['me'])`.
    staleTime: ME_STALE_TIME_MS,
    queryFn: async () => {
      const { data, error, response } = await apiClient.GET("/api/v1/manager/me");
      if (data === undefined) throw new ApiProblemError(response.status, error);
      return data;
    },
  });
}
