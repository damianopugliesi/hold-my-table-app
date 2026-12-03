/**
 * Task 01-04. Assumed API of './OfflineBanner':
 *
 *   <OfflineBanner offline: boolean />
 *   - offline true: renders a banner (accessibilityRole "alert") with i18n common:state.offline
 *     ("Sei offline. Alcune funzioni non sono disponibili.").
 *   - offline false: renders nothing.
 *   - The component never reads navigator / NetInfo itself; state comes only from the prop.
 */
import { screen } from "@testing-library/react-native";

import { renderWithTheme } from "../test/renderWithTheme";
import { OfflineBanner } from "./OfflineBanner";

const TEXT = "Sei offline. Alcune funzioni non sono disponibili.";

afterEach(() => jest.restoreAllMocks());

describe("OfflineBanner", () => {
  it("is visible when offline", async () => {
    await renderWithTheme(<OfflineBanner offline />);
    expect(screen.getByText(TEXT)).toBeOnTheScreen();
    expect(screen.getByRole("alert")).toBeOnTheScreen();
  });

  it("is hidden when online", async () => {
    await renderWithTheme(<OfflineBanner offline={false} />);
    expect(screen.queryByText(TEXT)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("appears and disappears when the prop changes", async () => {
    const { rerender } = await renderWithTheme(<OfflineBanner offline={false} />);
    expect(screen.queryByText(TEXT)).toBeNull();
    await rerender(<OfflineBanner offline />);
    expect(screen.getByText(TEXT)).toBeOnTheScreen();
    await rerender(<OfflineBanner offline={false} />);
    expect(screen.queryByText(TEXT)).toBeNull();
  });

  it.each(["light", "dark"] as const)("renders in the %s scheme", async (scheme) => {
    await renderWithTheme(<OfflineBanner offline />, scheme);
    expect(screen.getByText(TEXT)).toBeOnTheScreen();
  });
});
