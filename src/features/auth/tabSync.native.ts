import type { RefreshResult } from './refresh';

/** Native has a single process (ADR 001 point 9): no cross-tab lock, no broadcast. */
export function withRefreshLock(run: () => Promise<RefreshResult>): Promise<RefreshResult> {
  return run();
}
