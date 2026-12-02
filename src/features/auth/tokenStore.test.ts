/**
 * Task 02-01: in-memory access token store.
 *
 * Public API expected from `src/features/auth/tokenStore.ts`:
 *  - `type ClearReason = 'logout' | 'expired' | 'reused' | 'remote'`
 *  - `type TokenStoreEvent = { token: string | null; reason: ClearReason | null }`
 *  - `tokenStore.get(): string | null`
 *  - `tokenStore.getExpiresAt(): number | null`  epoch milliseconds = Date.now() at `set` time
 *    + expiresIn * 1000; null when no token. The client never decodes the JWT (ADR 001).
 *  - `tokenStore.set(accessToken: string, expiresIn: number): void`  notifies subscribers with
 *    `{ token: accessToken, reason: null }`.
 *  - `tokenStore.clear(reason: ClearReason): void`  empties token and expiry, notifies
 *    subscribers with `{ token: null, reason }`. Idempotent: on an already empty store it does
 *    nothing and does NOT notify (avoids duplicate redirects).
 *  - `tokenStore.subscribe(listener: (event: TokenStoreEvent) => void): () => void`  returns an
 *    unsubscribe function.
 * Module-level state only: nothing is persisted (ADR 001 point 2).
 */
import { tokenStore, type TokenStoreEvent } from "./tokenStore";

describe("tokenStore", () => {
  beforeEach(() => {
    tokenStore.clear("logout");
  });

  it("starts empty", () => {
    expect(tokenStore.get()).toBeNull();
    expect(tokenStore.getExpiresAt()).toBeNull();
  });

  it("stores the token and computes the expiry time from expiresIn seconds", () => {
    jest.spyOn(Date, "now").mockReturnValue(1_000_000);

    tokenStore.set("token-a", 900);

    expect(tokenStore.get()).toBe("token-a");
    expect(tokenStore.getExpiresAt()).toBe(1_000_000 + 900 * 1000);
    jest.restoreAllMocks();
  });

  it("replaces the token and the expiry on a second set", () => {
    jest.spyOn(Date, "now").mockReturnValueOnce(0).mockReturnValueOnce(5_000);

    tokenStore.set("token-a", 10);
    tokenStore.set("token-b", 20);

    expect(tokenStore.get()).toBe("token-b");
    expect(tokenStore.getExpiresAt()).toBe(5_000 + 20_000);
    jest.restoreAllMocks();
  });

  it("clear empties token and expiry", () => {
    tokenStore.set("token-a", 900);

    tokenStore.clear("expired");

    expect(tokenStore.get()).toBeNull();
    expect(tokenStore.getExpiresAt()).toBeNull();
  });

  it.each(["logout", "expired", "reused", "remote"] as const)(
    "notifies subscribers of a clear with reason %s",
    (reason) => {
      const events: TokenStoreEvent[] = [];
      const unsubscribe = tokenStore.subscribe((event) => events.push(event));
      tokenStore.set("token-a", 900);
      events.length = 0;

      tokenStore.clear(reason);

      expect(events).toEqual([{ token: null, reason }]);
      unsubscribe();
    },
  );

  it("does not notify subscribers when clearing an already empty store", () => {
    const listener = jest.fn();
    const unsubscribe = tokenStore.subscribe(listener);

    tokenStore.clear("remote");
    tokenStore.set("token-a", 900);
    tokenStore.clear("logout");
    tokenStore.clear("expired");

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith({
      token: null,
      reason: "logout",
    });
    unsubscribe();
  });

  it("notifies subscribers of a set with the new token and no reason", () => {
    const events: TokenStoreEvent[] = [];
    const unsubscribe = tokenStore.subscribe((event) => events.push(event));

    tokenStore.set("token-a", 900);

    expect(events).toEqual([{ token: "token-a", reason: null }]);
    unsubscribe();
  });

  it("stops notifying a listener after it unsubscribes", () => {
    const listener = jest.fn();
    const unsubscribe = tokenStore.subscribe(listener);
    unsubscribe();

    tokenStore.set("token-a", 900);
    tokenStore.clear("logout");

    expect(listener).not.toHaveBeenCalled();
  });

  it("notifies every subscriber", () => {
    const first = jest.fn();
    const second = jest.fn();
    const unsubscribeFirst = tokenStore.subscribe(first);
    const unsubscribeSecond = tokenStore.subscribe(second);

    tokenStore.set("token-a", 900);

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    unsubscribeFirst();
    unsubscribeSecond();
  });
});
