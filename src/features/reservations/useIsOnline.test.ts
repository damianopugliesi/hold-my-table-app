/**
 * Task 04-01. Assumed API of './useIsOnline': `useIsOnline(): boolean`, the state of TanStack
 * Query's `onlineManager`, re-rendering when `onlineManager.setOnline` changes it.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";

import { useIsOnline } from "./useIsOnline";

afterEach(() => onlineManager.setOnline(true));

describe("useIsOnline", () => {
  it("is true when the online manager is online", async () => {
    onlineManager.setOnline(true);
    const { result } = await renderHook(() => useIsOnline());
    expect(result.current).toBe(true);
  });

  it("starts false when the manager is offline", async () => {
    onlineManager.setOnline(false);
    const { result } = await renderHook(() => useIsOnline());
    expect(result.current).toBe(false);
  });

  it("follows setOnline in both directions", async () => {
    onlineManager.setOnline(true);
    const { result } = await renderHook(() => useIsOnline());
    await act(async () => onlineManager.setOnline(false));
    expect(result.current).toBe(false);
    await act(async () => onlineManager.setOnline(true));
    expect(result.current).toBe(true);
  });

  it("stops listening after unmount", async () => {
    onlineManager.setOnline(true);
    const { result, unmount } = await renderHook(() => useIsOnline());
    await unmount();
    await act(async () => onlineManager.setOnline(false));
    expect(result.current).toBe(true);
  });
});
