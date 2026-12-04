import { render } from "@testing-library/react-native";
import type { ComponentType, ReactElement, ReactNode } from "react";
import { Appearance } from "react-native";

import { ThemeProvider } from "../theme";

/**
 * Renders `ui` inside ThemeProvider with the system colour scheme forced to `scheme`.
 * The Appearance spy is restored by jest restoreMocks / the caller's afterEach.
 */
export async function renderWithTheme(
  ui: ReactElement,
  scheme: "light" | "dark" = "light",
  inner?: ComponentType<{ children: ReactNode }>,
) {
  jest.spyOn(Appearance, "getColorScheme").mockReturnValue(scheme);
  // wrapper (not an inline element) so that rerender() keeps the provider.
  // `inner` (optional) is rendered inside ThemeProvider, also kept by rerender().
  const Inner = inner;
  const Wrapper = Inner
    ? ({ children }: { children: ReactNode }) => (
        <ThemeProvider>
          <Inner>{children}</Inner>
        </ThemeProvider>
      )
    : ThemeProvider;
  return render(ui, { wrapper: Wrapper });
}
