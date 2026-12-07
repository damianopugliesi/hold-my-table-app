import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import type { components } from "@/api/schema";
import { apiClient } from "@/features/auth/apiClient";
import { ApiProblemError } from "@/features/setup/apiProblem";
import { DASHBOARD_KEY, type Dashboard } from "@/features/today/api";

import type { ReservationAction, ReservationStatus } from "./status";

export type ReservationItem = components["schemas"]["ReservationItem"];

const BY_CODE_STALE_MS = 30_000;
const byCodeKey = (code: string) => ["reservations", "byCode", code] as const;

/** Resulting status of each action (the `applyReservationAction` table of the contract). */
const TARGET_STATUS: Record<ReservationAction, ReservationStatus> = {
  confirm: "CONFIRMED",
  reject: "REJECTED",
  seat: "SEATED",
  unseat: "CONFIRMED",
  complete: "COMPLETED",
  "no-show": "NO_SHOW",
  cancel: "CANCELLED_BY_RESTAURANT",
};

/**
 * One reservation by its code. `null` data means no item has exactly that code (a result, not an
 * error). Seeded from the dashboard cache, so opening it from Oggi makes no request.
 */
export function useReservationByCode(code: string) {
  const client = useQueryClient();
  const dashboardState = client.getQueryState<Dashboard>(DASHBOARD_KEY);
  const seed = dashboardState?.data?.shifts.flatMap((s) => s.items).find((i) => i.code === code);
  return useQuery({
    queryKey: byCodeKey(code),
    staleTime: BY_CODE_STALE_MS,
    ...(seed ? { initialData: seed, initialDataUpdatedAt: dashboardState?.dataUpdatedAt } : {}),
    queryFn: async (): Promise<ReservationItem | null> => {
      const result = await apiClient.GET("/api/v1/manager/reservations", {
        params: { query: { q: code } },
      });
      if (!result.response.ok) throw new ApiProblemError(result.response.status, result.error);
      return result.data?.items.find((i) => i.code === code) ?? null;
    },
  });
}

export type ReservationActionVariables = {
  id: string;
  code: string;
  action: ReservationAction;
  reason?: string;
  notifyGuest?: boolean;
};

type Snapshot = {
  dashboard: Dashboard | undefined;
  byCode: ReservationItem | null | undefined;
};

const delta = (from: ReservationStatus, to: ReservationStatus, status: ReservationStatus) =>
  (to === status ? 1 : 0) - (from === status ? 1 : 0);

function mapItem(d: Dashboard, id: string, change: (i: ReservationItem) => ReservationItem) {
  return {
    ...d,
    shifts: d.shifts.map((s) => {
      const target = s.items.find((i) => i.id === id);
      if (!target) return s;
      const next = change(target);
      return {
        ...s,
        pending: s.pending + delta(target.status, next.status, "PENDING"),
        seated: s.seated + delta(target.status, next.status, "SEATED"),
        items: s.items.map((i) => (i.id === id ? next : i)),
      };
    }),
  };
}

function setItem(
  client: QueryClient,
  v: ReservationActionVariables,
  apply: Parameters<typeof mapItem>[2],
) {
  client.setQueryData<Dashboard>(DASHBOARD_KEY, (d) => (d ? mapItem(d, v.id, apply) : d));
  client.setQueryData<ReservationItem | null>(byCodeKey(v.code), (i) => (i ? apply(i) : i));
}

/** Applies a status action with an optimistic update, rolled back when the server refuses. */
export function useReservationAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, action, reason, notifyGuest }: ReservationActionVariables) => {
      const body: components["schemas"]["ReservationActionRequest"] = {};
      if (reason !== undefined) body.reason = reason;
      if (notifyGuest !== undefined) body.notifyGuest = notifyGuest;
      const result = await apiClient.POST("/api/v1/manager/reservations/{id}/{action}", {
        params: { path: { id, action } },
        body,
      });
      if (!result.response.ok || result.data === undefined) {
        throw new ApiProblemError(result.response.status, result.error);
      }
      return result.data;
    },
    onMutate: async (v): Promise<Snapshot> => {
      await Promise.all([
        client.cancelQueries({ queryKey: DASHBOARD_KEY }),
        client.cancelQueries({ queryKey: byCodeKey(v.code) }),
      ]);
      const snapshot: Snapshot = {
        dashboard: client.getQueryData<Dashboard>(DASHBOARD_KEY),
        byCode: client.getQueryData<ReservationItem | null>(byCodeKey(v.code)),
      };
      setItem(client, v, (i) => ({ ...i, status: TARGET_STATUS[v.action] }));
      return snapshot;
    },
    onError: (_error, v, snapshot) => {
      if (!snapshot) return;
      if (snapshot.dashboard) client.setQueryData(DASHBOARD_KEY, snapshot.dashboard);
      if (snapshot.byCode !== undefined) client.setQueryData(byCodeKey(v.code), snapshot.byCode);
    },
    onSuccess: (item, v) => setItem(client, v, () => item),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["dashboard"] }),
        client.invalidateQueries({ queryKey: ["reservations"] }),
        client.invalidateQueries({ queryKey: ["calendar"] }),
      ]),
  });
}

export type CreateReservationRequest = components["schemas"]["ManagerCreateReservationRequest"];

/**
 * Creates a manager reservation (not optimistic). On success the item is written to its detail
 * query and the lists are refreshed; on failure nothing is touched.
 */
export function useCreateReservation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateReservationRequest): Promise<ReservationItem> => {
      const result = await apiClient.POST("/api/v1/manager/reservations", { body });
      if (!result.response.ok || result.data === undefined) {
        throw new ApiProblemError(result.response.status, result.error);
      }
      return result.data;
    },
    onSuccess: (item) => {
      const refreshed = Promise.all([
        client.invalidateQueries({ queryKey: ["dashboard"] }),
        client.invalidateQueries({ queryKey: ["reservations"] }),
        client.invalidateQueries({ queryKey: ["calendar"] }),
      ]);
      // After the invalidation (["reservations"] also matches the detail key): the fresh item
      // must not be marked stale, or opening the detail would refetch it.
      client.setQueryData<ReservationItem | null>(byCodeKey(item.code), item);
      return refreshed;
    },
  });
}
