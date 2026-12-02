/**
 * Task 01-06. Assumed API of './TabBar' (named export `TabBar`), presentational:
 *
 *   <TabBar
 *     items: NavItem[]                     from './navItems'
 *     pathname: string                     current route, used with isNavItemActive
 *     onNavigate: (route: string) => void  called with item.route when an entry is pressed
 *   />
 *
 * Decisions (documented for frontend-dev):
 *  - container testID "tab-bar" with accessibilityRole "tablist" and NOT `accessible` (an
 *    accessible View would collapse the tabs into one screen-reader element); every entry is a Pressable with role "tab",
 *    accessibilityLabel = translated label (common:nav.*), visible label text, and
 *    accessibilityState { selected } (true only for the active entry).
 *  - each entry shows a MaterialIcons icon named item.icon.
 *  - each entry has minHeight >= sizes.touchTarget and minWidth >= sizes.touchTarget
 *    (a Pressable is keyboard-focusable on web; `focusable` must not be false).
 *  - bottom padding honours the safe-area inset (react-native-safe-area-context).
 */
import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { sizes } from "@/theme";

import { renderWithTheme } from "../test/renderWithTheme";
import { getNavItems } from "./navItems";
import { TabBar } from "./TabBar";

// The real icon font is not loaded in Jest (glyphs render empty): the icon component is replaced
// by a Text that exposes its glyph name, so the test can assert which MaterialIcons glyph is used.
jest.mock("@expo/vector-icons", () => {
  const { Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    ...jest.requireActual("@expo/vector-icons"),
    MaterialIcons: ({ name }: { name: string }) => (
      <Text testID="icon">{name}</Text>
    ),
  };
});

const frame = { x: 0, y: 0, width: 390, height: 844 };

function renderBar(props: {
  pathname: string;
  onNavigate?: (r: string) => void;
  onboarding?: boolean;
}) {
  return renderWithTheme(
    <SafeAreaProvider
      initialMetrics={{
        frame,
        insets: { top: 0, left: 0, right: 0, bottom: 34 },
      }}
    >
      <TabBar
        items={getNavItems({ showOnboarding: props.onboarding })}
        pathname={props.pathname}
        onNavigate={props.onNavigate ?? jest.fn()}
      />
    </SafeAreaProvider>,
  );
}

describe("TabBar", () => {
  it("renders Oggi, Sala, Impostazioni as tabs in order", async () => {
    await renderBar({ pathname: "/" });
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual([
      "Oggi",
      "Sala",
      "Impostazioni",
    ]);
    expect(screen.getByText("Oggi")).toBeTruthy();
    expect(screen.queryByText("Prenotazioni")).toBeNull();
    expect(screen.queryByText("Calendario")).toBeNull();
  });

  it("shows Onboarding only when the items include it", async () => {
    await renderBar({ pathname: "/", onboarding: true });
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    expect(screen.getByRole("tab", { name: "Onboarding" })).toBeTruthy();
  });

  it("marks only the active entry as selected", async () => {
    await renderBar({ pathname: "/layout" });
    expect(
      screen.getByRole("tab", { name: "Sala", selected: true }),
    ).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Oggi", selected: false }),
    ).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Impostazioni", selected: false }),
    ).toBeTruthy();
  });

  it("keeps the parent entry selected on a nested route", async () => {
    await renderBar({ pathname: "/settings/rules" });
    expect(
      screen.getByRole("tab", { name: "Impostazioni", selected: true }),
    ).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Oggi", selected: false }),
    ).toBeTruthy();
  });

  it("calls onNavigate with the route of the pressed entry", async () => {
    const onNavigate = jest.fn();
    await renderBar({ pathname: "/", onNavigate });
    await fireEvent.press(screen.getByRole("tab", { name: "Impostazioni" }));
    expect(onNavigate).toHaveBeenCalledWith("/settings");
    await fireEvent.press(screen.getByRole("tab", { name: "Sala" }));
    expect(onNavigate).toHaveBeenLastCalledWith("/layout");
  });

  it("uses the MaterialIcons glyph of each item", async () => {
    await renderBar({ pathname: "/" });
    const names = screen.getAllByTestId("icon").map((i) => i.props.children);
    expect(names).toEqual(getNavItems().map((i) => i.icon));
  });

  it("gives every entry a touch target of at least sizes.touchTarget", async () => {
    await renderBar({ pathname: "/" });
    for (const tab of screen.getAllByRole("tab")) {
      const style = StyleSheet.flatten(tab.props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(sizes.touchTarget);
      expect(style.minWidth).toBeGreaterThanOrEqual(sizes.touchTarget);
    }
  });

  it("keeps entries keyboard-focusable", async () => {
    await renderBar({ pathname: "/" });
    for (const tab of screen.getAllByRole("tab")) {
      expect(tab.props.focusable).not.toBe(false);
    }
  });

  it("exposes a tablist container that is not itself accessible", async () => {
    await renderBar({ pathname: "/" });
    const bar = screen.getByTestId("tab-bar");
    expect(bar.props.accessibilityRole).toBe("tablist");
    expect(bar.props.accessible).not.toBe(true);
  });

  it("adds the bottom safe-area inset as padding", async () => {
    await renderBar({ pathname: "/" });
    const style = StyleSheet.flatten(screen.getByTestId("tab-bar").props.style);
    const bottom = style.paddingBottom ?? style.paddingVertical ?? 0;
    expect(bottom).toBeGreaterThanOrEqual(34);
  });
});
