import { useQuery } from "@tanstack/react-query";

import type { components } from "@/api/schema";
import { apiClient } from "@/features/auth/apiClient";
import { ApiProblemError } from "@/features/setup/apiProblem";

export type Dashboard = components["schemas"]["DashboardResponse"];
export type DashboardShift = Dashboard["shifts"][number];

export const DASHBOARD_KEY = ["dashboard", "today"] as const;
const REFRESH_MS = 30_000;

/**
 * Today's reservations grouped by shift. Refreshed every 30 s while the page is visible, and on
 * focus and reconnect (no `staleTime`, so those refetches are never skipped).
 */
export function useTodayDashboard() {
  return useQuery({
    queryKey: DASHBOARD_KEY,
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async (): Promise<Dashboard> => {
      const result = await apiClient.GET("/api/v1/manager/dashboard/today");
      if (!result.response.ok || result.data === undefined) {
        throw new ApiProblemError(result.response.status, result.error);
      }
      return result.data;
    },
  });
}
