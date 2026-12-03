import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

const subscribe = (listener: () => void) => onlineManager.subscribe(listener);
const read = () => onlineManager.isOnline();

/** The online state of TanStack Query, re-rendering when it changes. */
export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
