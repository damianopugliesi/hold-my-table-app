/**
 * Task 01-05: PlaceholderScreen.
 *
 * Assumed public API of `src/components/PlaceholderScreen.tsx`:
 *  - `PlaceholderScreen({ title }: { title: string })`  the title is ALREADY translated by the
 *    route (routes call `useTranslation` and pass `t('nav.today')`), because shared components
 *    stay free of feature knowledge. It renders the title as visible text, styled with theme
 *    tokens, inside ThemeProvider.
 */
import { render, screen } from "@testing-library/react-native";

import { i18n } from "@/i18n";
import { ThemeProvider } from "@/theme";

import { PlaceholderScreen } from "./PlaceholderScreen";

describe("PlaceholderScreen", () => {
  it("renders the given title", async () => {
    await render(
      <ThemeProvider>
        <PlaceholderScreen title={i18n.t("nav.floor")} />
      </ThemeProvider>,
    );

    expect(screen.getByText("Sala")).toBeTruthy();
  });

  it("renders a different title", async () => {
    await render(
      <ThemeProvider>
        <PlaceholderScreen title="Impostazioni" />
      </ThemeProvider>,
    );

    expect(screen.getByText("Impostazioni")).toBeTruthy();
  });
});
