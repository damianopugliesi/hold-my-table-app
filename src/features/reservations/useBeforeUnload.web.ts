import { useEffect } from "react";

/**
 * While `active`, the browser asks before the tab is closed or reloaded: one `beforeunload`
 * listener on `window` that calls `preventDefault()`. Removed when inactive and on unmount.
 */
export function useBeforeUnload(active: boolean): void {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const onBeforeUnload = (event: Event) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);
}
