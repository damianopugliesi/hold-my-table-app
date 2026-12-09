import { createContext, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Appearance } from "react-native";

import { colors, motion, radii, sizes, spacing, typography } from "./tokens";
import type { ColorTokens } from "./tokens";
import { themePreference } from "./themePreference";

export type Theme = {
  scheme: "light" | "dark";
  colors: ColorTokens;
  typography: typeof typography;
  spacing: typeof spacing;
  sizes: typeof sizes;
  radii: typeof radii;
  motion: typeof motion;
};

export const ThemeContext = createContext<Theme | null>(null);

function subscribe(onChange: () => void) {
  const subscription = Appearance.addChangeListener(onChange);
  return () => subscription.remove();
}

function getSnapshot() {
  return Appearance.getColorScheme();
}

type Props = { children: ReactNode };

/** Provides the theme following the user's choice (light/dark) or else the system colour scheme; null/unspecified falls back to light. */
export function ThemeProvider({ children }: Props) {
  const system = useSyncExternalStore(subscribe, getSnapshot);
  const preference = useSyncExternalStore(
    themePreference.subscribe,
    themePreference.get,
    themePreference.get,
  );
  const scheme = preference === "system" ? (system === "dark" ? "dark" : "light") : preference;

  const theme = useMemo<Theme>(
    () => ({
      scheme,
      colors: colors[scheme],
      typography,
      spacing,
      sizes,
      radii,
      motion,
    }),
    [scheme],
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
