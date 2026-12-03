/**
 * Task 03-02. Assumed API of './Icon' (named export `Icon`):
 *
 *   <Icon name={IconName} size?: number color?: string testID?: string />
 *
 * - IconName = keyof of src/assets/icons/materialSymbolsOutlined.glyphMap.json (snake case).
 * - Built with createIconSet(glyphMap, 'MaterialSymbolsOutlined', <400Regular .ttf>).
 * - Decorative by default: hidden from assistive tech (accessibilityElementsHidden and
 *   importantForAccessibility "no-hide-descendants"), not focusable, not pressable.
 * - Forwards testID to the rendered text.
 */
import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import glyphMap from "../assets/icons/materialSymbolsOutlined.glyphMap.json";
import { renderWithTheme } from "../test/renderWithTheme";
import { Icon } from "./Icon";

const codes = glyphMap as Record<string, number>;
const opts = { includeHiddenElements: true };
const glyphOf = (id: string) =>
  [screen.getByTestId(id, opts).props.children].flat().join("");

describe("Icon", () => {
  it("renders the glyph of the given Material Symbols name", async () => {
    await renderWithTheme(
      <Icon name="table_restaurant" size={24} color="#123456" testID="icon" />,
    );
    const icon = screen.getByTestId("icon", opts);
    expect([icon.props.children].flat().join("")).toBe(
      String.fromCodePoint(codes.table_restaurant),
    );
  });

  it("renders different glyphs for different names", async () => {
    await renderWithTheme(
      <>
        <Icon name="today" testID="a" />
        <Icon name="settings" testID="b" />
      </>,
    );
    expect(glyphOf("a")).toBe(String.fromCodePoint(codes.today));
    expect(glyphOf("b")).toBe(String.fromCodePoint(codes.settings));
  });

  it("uses the Material Symbols Outlined font family", async () => {
    await renderWithTheme(<Icon name="today" testID="icon" />);
    const style = StyleSheet.flatten(
      screen.getByTestId("icon", opts).props.style,
    );
    expect(style.fontFamily).toMatch(/MaterialSymbolsOutlined/);
  });

  it("applies size and color", async () => {
    await renderWithTheme(
      <Icon name="today" size={32} color="#ff0000" testID="icon" />,
    );
    const style = StyleSheet.flatten(
      screen.getByTestId("icon", opts).props.style,
    );
    expect(style.fontSize).toBe(32);
    expect(style.color).toBe("#ff0000");
  });

  it("is hidden from assistive tech by default", async () => {
    await renderWithTheme(<Icon name="today" testID="icon" />);
    // Hidden elements are excluded from default queries.
    expect(screen.queryByTestId("icon")).toBeNull();
    const icon = screen.getByTestId("icon", opts);
    expect(icon.props.accessibilityElementsHidden).toBe(true);
    expect(icon.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("is not focusable, not pressable and has no accessible name", async () => {
    await renderWithTheme(<Icon name="today" testID="icon" />);
    const icon = screen.getByTestId("icon", opts);
    expect(icon.props.focusable).not.toBe(true);
    expect(icon.props.accessible).not.toBe(true);
    expect(icon.props.onPress).toBeUndefined();
    expect(icon.props.accessibilityLabel).toBeUndefined();
    expect(icon.props.accessibilityRole).toBeUndefined();
  });

  it("only accepts names from the glyph map (compile-time)", async () => {
    // @ts-expect-error not a Material Symbols glyph name
    const bad = <Icon name="table-restaurant" />;
    expect(bad).toBeTruthy();
  });
});
