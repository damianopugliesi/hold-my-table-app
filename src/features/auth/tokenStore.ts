/**
 * In-memory access token store (ADR 001 point 2): module-level state only, nothing is
 * persisted. The expiry is computed from `expiresIn`; the client never decodes the JWT.
 * Native will use expo-secure-store behind the same interface (ADR 001 point 9).
 */
export type ClearReason = "logout" | "expired" | "reused" | "remote";

export type TokenStoreEvent = { token: string | null; reason: ClearReason | null };

type Listener = (event: TokenStoreEvent) => void;

let token: string | null = null;
let expiresAt: number | null = null;
const listeners = new Set<Listener>();

function notify(event: TokenStoreEvent): void {
  for (const listener of [...listeners]) listener(event);
}

export const tokenStore = {
  get(): string | null {
    return token;
  },

  /** Epoch milliseconds at which the token expires, null when there is no token. */
  getExpiresAt(): number | null {
    return expiresAt;
  },

  set(accessToken: string, expiresIn: number): void {
    token = accessToken;
    expiresAt = Date.now() + expiresIn * 1000;
    notify({ token: accessToken, reason: null });
  },

  /** Idempotent: on an empty store nothing happens and nobody is notified. */
  clear(reason: ClearReason): void {
    if (token === null) return;
    token = null;
    expiresAt = null;
    notify({ token: null, reason });
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
