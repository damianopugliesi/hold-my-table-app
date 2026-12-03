import { useQuery } from '@tanstack/react-query';

import { apiClient } from './apiClient';
import { useMe } from './useMe';

export type Role = 'OWNER' | 'MANAGER' | 'STAFF';

type RoleState = { role: Role | undefined; canEdit: boolean; isLoading: boolean };

/**
 * Role of the signed-in user in the current restaurant. One membership: its role. Several:
 * the membership matching `GET /restaurant` (cached under `['restaurant']`, requested only
 * then). Unknown, loading or failed: `role` is undefined and `canEdit` false. Only OWNER edits.
 */
export function useRole(): RoleState {
  const me = useMe();
  const memberships = me.data?.memberships ?? [];
  const several = memberships.length > 1;

  const restaurant = useQuery({
    queryKey: ['restaurant'],
    enabled: several,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/api/v1/manager/restaurant');
      if (data === undefined)
        throw new Error(error === undefined ? 'restaurant failed' : 'restaurant rejected');
      return data;
    },
  });

  let role: Role | undefined;
  if (memberships.length === 1) role = memberships[0]?.role;
  else if (several && restaurant.data !== undefined)
    role = memberships.find((m) => m.restaurantId === restaurant.data.id)?.role;

  // A query that already failed (and is only retrying) is not "loading": the role stays unknown.
  const pending = (q: { isPending: boolean; failureCount: number }) =>
    q.isPending && q.failureCount === 0;
  const isLoading = pending(me) || (several && pending(restaurant));
  return { role, canEdit: role === 'OWNER', isLoading };
}
