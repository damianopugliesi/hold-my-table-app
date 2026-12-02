/**
 * Cross-tab sync for web (ADR 001 points 7 and 8): a Web Locks mutex around the refresh and a
 * BroadcastChannel carrying new access tokens and sign-outs to every other tab.
 *
 * Ordering note: browsers do not guarantee that a `token` message arrives before the next lock
 * holder starts. That is acceptable: the refresh cookie jar is shared, so a late tab only does
 * one extra sequential rotation, never TOKEN_REUSED.
 */
import type { RefreshResult } from './refresh';
import { tokenStore } from './tokenStore';
import type { ClearReason } from './tokenStore';

const CHANNEL_NAME = 'hmt-auth';
const LOCK_NAME = 'hmt-auth-refresh';

const channel: BroadcastChannel | null =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * True after a local `logout` clear until this tab stores a token itself: a refresh finishing in
 * another tab must not bring the session back here (the other tabs get `signed-out` anyway).
 */
let ignoreRemoteTokens = false;
let applyingRemote = false;

function handleMessage(data: unknown): void {
  if (!isRecord(data)) return;
  if (
    data.type === 'token' &&
    !ignoreRemoteTokens &&
    typeof data.accessToken === 'string' &&
    data.accessToken !== '' &&
    typeof data.expiresIn === 'number' &&
    Number.isFinite(data.expiresIn)
  ) {
    applyingRemote = true;
    try {
      tokenStore.set(data.accessToken, data.expiresIn);
    } finally {
      applyingRemote = false;
    }
  } else if (data.type === 'signed-out') {
    tokenStore.clear('remote');
  }
}

if (channel) {
  channel.addEventListener('message', (event: MessageEvent<unknown>) => handleMessage(event.data));
  tokenStore.subscribe(({ token, reason }) => {
    if (token !== null) {
      if (!applyingRemote) ignoreRemoteTokens = false; // a local sign-in re-enables token messages
      return;
    }
    if (reason === 'logout') ignoreRemoteTokens = true;
    if (token !== null || reason === null || reason === 'remote') return;
    const message: { type: 'signed-out'; reason: ClearReason } = { type: 'signed-out', reason };
    channel.postMessage(message);
  });
}

function broadcastToken(): void {
  const accessToken = tokenStore.get();
  const expiresAt = tokenStore.getExpiresAt();
  if (!channel || accessToken === null || expiresAt === null) return;
  const expiresIn = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
  channel.postMessage({ type: 'token', accessToken, expiresIn });
}

export function withRefreshLock(run: () => Promise<RefreshResult>): Promise<RefreshResult> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!channel) return run();
  if (!locks) {
    // No mutex, but other tabs still learn about the new token.
    return run().then((result) => {
      if (result.kind === 'ok') broadcastToken();
      return result;
    });
  }

  const before = tokenStore.get();
  return locks.request(LOCK_NAME, async (): Promise<RefreshResult> => {
    const current = tokenStore.get();
    if (current !== null && current !== before) return { kind: 'ok' };
    const result = await run();
    if (result.kind === 'ok') broadcastToken();
    return result;
  });
}
