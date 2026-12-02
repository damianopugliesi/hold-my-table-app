import { QueryClient } from '@tanstack/react-query';

/**
 * Fresh QueryClient per call. Server state lives in memory only: no persister and no browser
 * storage (docs/architecture.md, Server state). Refetch on window focus stays enabled.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 0, refetchOnWindowFocus: true },
    },
  });
}
