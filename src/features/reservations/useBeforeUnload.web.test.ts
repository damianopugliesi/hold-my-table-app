/**
 * Task 05-06 (AC 4): `useBeforeUnload(active: boolean): void` in
 * `src/features/reservations/useBeforeUnload.web.ts` (the native twin `useBeforeUnload.ts` is a
 * no-op with the same signature). While `active`, one `beforeunload` listener is registered on
 * `window` and calls `preventDefault()` on the event (the browser shows its own prompt). It is
 * removed when `active` turns false and on unmount; nothing is registered while inactive.
 */
import { renderHook } from "@testing-library/react-native";

import { installWebDocument } from "@/test/webKeyboard";

import { useBeforeUnload } from "./useBeforeUnload.web";

const globals = globalThis as unknown as Record<string, unknown>;

let win: EventTarget;
let added: EventListenerOrEventListenerObject[];
let removed: EventListenerOrEventListenerObject[];

beforeEach(() => {
  const { doc } = installWebDocument();
  win = doc;
  added = [];
  removed = [];
  const { addEventListener, removeEventListener } = doc;
  doc.addEventListener = ((type: string, fn: EventListener, options?: boolean) => {
    if (type === "beforeunload") added.push(fn);
    addEventListener.call(doc, type, fn, options);
  }) as typeof doc.addEventListener;
  doc.removeEventListener = ((type: string, fn: EventListener, options?: boolean) => {
    if (type === "beforeunload") removed.push(fn);
    removeEventListener.call(doc, type, fn, options);
  }) as typeof doc.removeEventListener;
});
afterEach(() => {
  delete globals.document;
  delete globals.window;
  jest.restoreAllMocks();
});

/** Fires a cancelable `beforeunload` and tells whether a listener called `preventDefault()`. */
function unload(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  win.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("useBeforeUnload (web)", () => {
  it("registers nothing and lets the page unload while inactive", async () => {
    await renderHook(() => useBeforeUnload(false));
    expect(added).toHaveLength(0);
    expect(unload()).toBe(false);
  });

  it("while active a beforeunload is prevented, with one listener", async () => {
    await renderHook(() => useBeforeUnload(true));
    expect(added).toHaveLength(1);
    expect(unload()).toBe(true);
  });

  it("removes the listener when it becomes inactive and registers it again when active", async () => {
    const { rerender } = await renderHook(
      (props: { active: boolean }) => useBeforeUnload(props.active),
      {
        initialProps: { active: true },
      },
    );
    expect(unload()).toBe(true);

    await rerender({ active: false });
    expect(removed).toContain(added[0]);
    expect(unload()).toBe(false);

    await rerender({ active: true });
    expect(unload()).toBe(true);
    expect(added.length - removed.length).toBe(1);
  });

  it("removes the listener on unmount", async () => {
    const { unmount } = await renderHook(() => useBeforeUnload(true));
    await unmount();
    expect(removed).toContain(added[0]);
    expect(unload()).toBe(false);
  });

  it("does not stack listeners across re-renders with the same value", async () => {
    const { rerender } = await renderHook(
      (props: { active: boolean }) => useBeforeUnload(props.active),
      {
        initialProps: { active: true },
      },
    );
    await rerender({ active: true });
    await rerender({ active: true });
    expect(added.length - removed.length).toBe(1);
  });
});
