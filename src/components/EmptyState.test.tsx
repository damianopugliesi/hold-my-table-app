/**
 * Task 01-04. Assumed API of './EmptyState':
 *
 *   <EmptyState
 *     title: string                              required, shown as given
 *     message?: string                           shown when given
 *     icon?: ReactNode                           decorative, hidden from screen readers
 *     action?: { label: string; onPress: () => void }
 *   />
 *   - Action renders a button (accessibilityRole "button", accessibilityLabel = label) only when
 *     `action` is passed; pressing it calls onPress; min height/width >= sizes.touchTarget.
 *   - Callers pass already-translated strings (i18n is the caller's job); the component has no
 *     built-in default text.
 */
import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { sizes } from "../theme";
import { renderWithTheme } from "../test/renderWithTheme";
import { EmptyState } from "./EmptyState";

afterEach(() => jest.restoreAllMocks());

describe("EmptyState", () => {
  it("shows the title and message", async () => {
    await renderWithTheme(
      <EmptyState title="Nessuna prenotazione" message="Oggi è tutto libero" />,
    );
    expect(screen.getByText("Nessuna prenotazione")).toBeOnTheScreen();
    expect(screen.getByText("Oggi è tutto libero")).toBeOnTheScreen();
  });

  it("works with the title only and shows no button", async () => {
    await renderWithTheme(<EmptyState title="Nessun elemento da mostrare" />);
    expect(screen.getByText("Nessun elemento da mostrare")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the action only when passed and calls it on press", async () => {
    const onPress = jest.fn();
    await renderWithTheme(<EmptyState title="Vuoto" action={{ label: "Aggiungi", onPress }} />);
    const button = screen.getByRole("button", { name: "Aggiungi" });
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    const style = StyleSheet.flatten(button.props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(sizes.touchTarget);
    expect(style.minWidth).toBeGreaterThanOrEqual(sizes.touchTarget);
  });

  it.each(["light", "dark"] as const)("renders in the %s scheme", async (scheme) => {
    await renderWithTheme(<EmptyState title="Vuoto" message="msg" />, scheme);
    expect(screen.getByText("Vuoto")).toBeOnTheScreen();
  });
});
