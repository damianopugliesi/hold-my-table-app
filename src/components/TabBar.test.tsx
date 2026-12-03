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
 *  - each entry shows a Material Symbols icon named item.icon.
 *  - each entry has minHeight >= sizes.touchTarget and minWidth >= sizes.touchTarget
 *    (a Pressable is keyboard-focusable on web; `focusable` must not be false).
 *  - bottom padding honours the safe-area inset (react-native-safe-area-context).
 */
import { fireEvent, screen } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import glyphMap from "../assets/icons/materialSymbolsOutlined.glyphMap.json";
import { sizes } from "@/theme";

import { renderWithTheme } from "../test/renderWithTheme";
import { getNavItems, isNavItemActive } from "./navItems";
import { TabBar } from "./TabBar";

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
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(["Oggi", "Sala", "Impostazioni"]);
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
    expect(screen.getByRole("tab", { name: "Sala", selected: true })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Oggi", selected: false })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Impostazioni", selected: false })).toBeTruthy();
  });

  it("keeps the parent entry selected on a nested route", async () => {
    await renderBar({ pathname: "/settings/rules" });
    expect(screen.getByRole("tab", { name: "Impostazioni", selected: true })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Oggi", selected: false })).toBeTruthy();
  });

  it("calls onNavigate with the route of the pressed entry", async () => {
    const onNavigate = jest.fn();
    await renderBar({ pathname: "/", onNavigate });
    await fireEvent.press(screen.getByRole("tab", { name: "Impostazioni" }));
    expect(onNavigate).toHaveBeenCalledWith("/settings");
    await fireEvent.press(screen.getByRole("tab", { name: "Sala" }));
    expect(onNavigate).toHaveBeenLastCalledWith("/layout");
  });

  it("renders the Material Symbols glyph of each item (icons are hidden from assistive tech)", async () => {
    await renderBar({ pathname: "/" });
    for (const item of getNavItems()) {
      const glyph = String.fromCodePoint((glyphMap as Record<string, number>)[item.icon]);
      expect(screen.getAllByText(glyph, { includeHiddenElements: true })).toHaveLength(1);
    }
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

  describe("web current page", () => {
    beforeEach(() => {
      jest.replaceProperty(Platform, "OS", "web");
    });
    afterEach(() => jest.restoreAllMocks());

    const current = (el: { props: object }) =>
      (el.props as Record<string, unknown>)["aria-current"];

    it.each([
      ["/", "Oggi"],
      ["/layout", "Sala"],
      ["/settings", "Impostazioni"],
      ["/settings/rules", "Impostazioni"],
    ])("on %s only %s has aria-current=page", async (pathname, active) => {
      await renderBar({ pathname });
      const entries = screen.getAllByRole("tab");
      const marked = entries.filter((e) => current(e) === "page");
      expect(marked).toHaveLength(1);
      expect(marked[0].props.accessibilityLabel).toBe(active);
      for (const e of entries.filter((x) => x !== marked[0])) {
        expect(current(e)).toBeUndefined();
      }
    });

    it("marks nothing on an unknown route", async () => {
      await renderBar({ pathname: "/unknown" });
      expect(screen.getAllByRole("tab").filter((e) => current(e) === "page")).toHaveLength(0);
    });

    it("follows isNavItemActive for every item, onboarding included", async () => {
      await renderBar({ pathname: "/onboarding", onboarding: true });
      const items = getNavItems({ showOnboarding: true });
      const expected = items.filter((i) => isNavItemActive(i, "/onboarding"));
      const marked = screen.getAllByRole("tab").filter((e) => current(e) === "page");
      expect(marked).toHaveLength(expected.length);
      expect(marked[0].props.accessibilityLabel).toBe("Onboarding");
    });

    it("keeps the selected state on the active entry", async () => {
      await renderBar({ pathname: "/layout" });
      expect(screen.getByRole("tab", { name: "Sala", selected: true })).toBeTruthy();
    });
  });
});
