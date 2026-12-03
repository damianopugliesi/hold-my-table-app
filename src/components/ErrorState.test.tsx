/**
 * Task 01-04. Assumed API of './ErrorState':
 *
 *   <ErrorState onRetry={() => void} traceId?: string />
 *   - Shows i18n common:state.error ("Si è verificato un errore").
 *   - Button (accessibilityRole "button", accessibilityLabel and text = common:state.retry
 *     "Riprova") calling onRetry on press; min height and min width >= sizes.touchTarget.
 *   - When traceId is given, shows a text containing common:state.traceId ("Codice errore")
 *     and the id; nothing about trace when omitted.
 */
import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { sizes } from "../theme";
import { renderWithTheme } from "../test/renderWithTheme";
import { ErrorState } from "./ErrorState";

afterEach(() => jest.restoreAllMocks());

describe("ErrorState", () => {
  it("shows the generic error message", async () => {
    await renderWithTheme(<ErrorState onRetry={jest.fn()} />);
    expect(screen.getByText("Si è verificato un errore")).toBeOnTheScreen();
  });

  it("calls onRetry when Riprova is pressed", async () => {
    const onRetry = jest.fn();
    await renderWithTheme(<ErrorState onRetry={onRetry} />);
    fireEvent.press(screen.getByRole("button", { name: "Riprova" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows the trace id when given", async () => {
    await renderWithTheme(<ErrorState onRetry={jest.fn()} traceId="trace-abc-123" />);
    expect(screen.getByText(/Codice errore/)).toBeOnTheScreen();
    expect(screen.getByText(/trace-abc-123/)).toBeOnTheScreen();
  });

  it("does not show a trace line without traceId", async () => {
    await renderWithTheme(<ErrorState onRetry={jest.fn()} />);
    expect(screen.queryByText(/Codice errore/)).toBeNull();
  });

  it("has a retry button with a touch target of at least sizes.touchTarget", async () => {
    await renderWithTheme(<ErrorState onRetry={jest.fn()} />);
    const style = StyleSheet.flatten(screen.getByRole("button", { name: "Riprova" }).props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(sizes.touchTarget);
    expect(style.minWidth).toBeGreaterThanOrEqual(sizes.touchTarget);
  });

  it.each(["light", "dark"] as const)("renders in the %s scheme", async (scheme) => {
    await renderWithTheme(<ErrorState onRetry={jest.fn()} traceId="t1" />, scheme);
    expect(screen.getByText("Si è verificato un errore")).toBeOnTheScreen();
  });
});
