import { Platform } from "react-native";

export type ThemePreference = "system" | "light" | "dark";

const KEY = "hmt-theme";

const isPreference = (value: unknown): value is ThemePreference =>
  value === "system" || value === "light" || value === "dark";

// Decided once at load, like the stored value.
const isWeb = Platform.OS === "web";

/** Web only; a missing or throwing storage (private mode) means no stored choice. */
function storage(): Storage | undefined {
  if (!isWeb) return undefined;
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function read(): ThemePreference {
  try {
    const stored = storage()?.getItem(KEY);
    return isPreference(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

let current: ThemePreference = read();
const listeners = new Set<() => void>();

/**
 * Device theme choice (task 05b-07). Read synchronously once at module load so the first render
 * already has it. Web keeps it in localStorage; native in memory only.
 */
export const themePreference = {
  get: (): ThemePreference => current,
  set(next: ThemePreference) {
    current = next;
    try {
      storage()?.setItem(KEY, next);
    } catch {
      // Storage unavailable: the choice stays in memory.
    }
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
