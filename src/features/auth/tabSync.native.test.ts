/**
 * Task 02-02: native implementation of the cross-tab sync is a no-op.
 *
 * Public API expected from `src/features/auth/tabSync.native.ts` (same exports as
 * `tabSync.web.ts`, see the contract in `tabSync.web.test.ts`):
 *  - `withRefreshLock(run: () => Promise<RefreshResult>): Promise<RefreshResult>`
 *    calls `run` exactly once, immediately, and resolves/rejects with whatever it does.
 *    It never touches `navigator.locks` or `BroadcastChannel`, and never reads or writes
 *    `tokenStore` (there is a single process on native, ADR 001 point 9).
 *  - Importing the module has no side effect: it opens no channel and does not subscribe to
 *    `tokenStore` (so `tokenStore.set/clear` behave exactly as before).
 *
 * These tests import `./tabSync.native` explicitly: under jest-expo (ios) the platform
 * resolver would pick this file for `./tabSync` anyway.
 */
import type { RefreshResult } from "./refresh";
import { tokenStore } from "./tokenStore";
import { withRefreshLock } from "./tabSync.native";

describe("tabSync.native", () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const savedChannel = Object.getOwnPropertyDescriptor(
    globalThis,
    "BroadcastChannel",
  );
  let channelCtor: jest.Mock;
  let locksRequest: jest.Mock;
  let navigatorLocksDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    tokenStore.clear("logout");
    channelCtor = jest.fn();
    Object.defineProperty(globalThis, "BroadcastChannel", {
      value: channelCtor,
      configurable: true,
      writable: true,
    });
    locksRequest = jest.fn(() => {
      throw new Error("navigator.locks must not be used on native");
    });
    const nav = g.navigator as object;
    navigatorLocksDescriptor = Object.getOwnPropertyDescriptor(nav, "locks");
    Object.defineProperty(nav, "locks", {
      value: { request: locksRequest },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    const nav = g.navigator as object;
    if (navigatorLocksDescriptor)
      Object.defineProperty(nav, "locks", navigatorLocksDescriptor);
    else delete (nav as Record<string, unknown>).locks;
    if (savedChannel)
      Object.defineProperty(globalThis, "BroadcastChannel", savedChannel);
    else delete g.BroadcastChannel;
  });

  it("runs the function once and returns its result", async () => {
    const run = jest.fn(async (): Promise<RefreshResult> => ({
      kind: "unauthorized",
      code: "X",
    }));

    await expect(withRefreshLock(run)).resolves.toEqual({
      kind: "unauthorized",
      code: "X",
    });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("propagates a rejection of the function", async () => {
    const run = jest.fn(async (): Promise<RefreshResult> => {
      throw new Error("boom");
    });

    await expect(withRefreshLock(run)).rejects.toThrow("boom");
  });

  it("does not use navigator.locks or BroadcastChannel", async () => {
    await withRefreshLock(async () => ({ kind: "ok" }));

    expect(locksRequest).not.toHaveBeenCalled();
    expect(channelCtor).not.toHaveBeenCalled();
  });

  it("does not wait for other callers: two calls run concurrently", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = jest.fn(async (): Promise<RefreshResult> => {
      await gate;
      return { kind: "ok" };
    });
    const second = jest.fn(async (): Promise<RefreshResult> => ({
      kind: "network",
    }));

    const p1 = withRefreshLock(first);
    const p2 = withRefreshLock(second);

    await expect(p2).resolves.toEqual({ kind: "network" });
    expect(first).toHaveBeenCalledTimes(1);
    release();
    await expect(p1).resolves.toEqual({ kind: "ok" });
  });
});
