/**
 * Task 01-06. Assumed API of './Sidebar' (named export `Sidebar`), presentational:
 *
 *   <Sidebar
 *     items: NavItem[]                     from './navItems'
 *     pathname: string
 *     onNavigate: (route: string) => void
 *     footer?: ReactNode                   slot at the bottom for user and logout (chapter 02)
 *   />
 *
 * Decisions: the sidebar is a 240 px wide column (sizes.sidebarWidth = 240, new token to add to
 * src/theme/tokens.ts). Entries are Pressables with role "link" (navigation, as opposed to the
 * tab bar's "tab"), accessibilityLabel = translated label, visible label, Material Symbols icon,
 * accessibilityState { selected } for the active one, minHeight >= sizes.touchTarget,
 * keyboard-focusable. The container has testID "sidebar" and accessibilityRole "navigation",
 * and is NOT `accessible` (it would collapse the links into one screen-reader element).
 */
import { fireEvent, screen, within } from "@testing-library/react-native";
import { Platform, StyleSheet, Text } from "react-native";

import glyphMap from "../assets/icons/materialSymbolsOutlined.glyphMap.json";
import { sizes } from "@/theme";

import { renderWithTheme } from "../test/renderWithTheme";
import { getNavItems, isNavItemActive } from "./navItems";
import { Sidebar } from "./Sidebar";

function renderSidebar(props: {
  pathname: string;
  onNavigate?: (r: string) => void;
  onboarding?: boolean;
  footer?: React.ReactNode;
}) {
  return renderWithTheme(
    <Sidebar
      items={getNavItems({ showOnboarding: props.onboarding })}
      pathname={props.pathname}
      onNavigate={props.onNavigate ?? jest.fn()}
      footer={props.footer}
    />,
  );
}

describe("Sidebar", () => {
  it("renders Oggi, Sala, Impostazioni as links in order", async () => {
    await renderSidebar({ pathname: "/" });
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.props.accessibilityLabel)).toEqual(["Oggi", "Sala", "Impostazioni"]);
    expect(screen.queryByText("Prenotazioni")).toBeNull();
    expect(screen.queryByText("Calendario")).toBeNull();
  });

  it("shows Onboarding only when the items include it", async () => {
    await renderSidebar({ pathname: "/", onboarding: true });
    expect(screen.getByRole("link", { name: "Onboarding" })).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(4);
  });

  it("is 240 px wide", async () => {
    await renderSidebar({ pathname: "/" });
    expect(sizes.sidebarWidth).toBe(240);
    const style = StyleSheet.flatten(screen.getByTestId("sidebar").props.style);
    expect(style.width).toBe(sizes.sidebarWidth);
  });

  it("marks the active entry as selected, including on nested routes", async () => {
    await renderSidebar({ pathname: "/settings/rules" });
    expect(screen.getByRole("link", { name: "Impostazioni", selected: true })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Oggi", selected: false })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sala", selected: false })).toBeTruthy();
  });

  it("calls onNavigate with the route of the pressed entry", async () => {
    const onNavigate = jest.fn();
    await renderSidebar({ pathname: "/", onNavigate });
    await fireEvent.press(screen.getByRole("link", { name: "Sala" }));
    expect(onNavigate).toHaveBeenCalledWith("/layout");
  });

  it("renders the footer slot inside the sidebar", async () => {
    await renderSidebar({
      pathname: "/",
      footer: <Text>Mario Rossi</Text>,
    });
    const nav = screen.getByTestId("sidebar");
    expect(within(nav).getByText("Mario Rossi")).toBeTruthy();
  });

  it("has a navigation container that is not itself accessible", async () => {
    await renderSidebar({ pathname: "/" });
    const nav = screen.getByTestId("sidebar");
    expect(nav.props.accessibilityRole).toBe("navigation");
    expect(nav.props.accessible).not.toBe(true);
  });

  it("renders nothing extra without a footer", async () => {
    await renderSidebar({ pathname: "/" });
    expect(screen.queryByText("Mario Rossi")).toBeNull();
  });

  it("renders the Material Symbols glyph of each item (icons are hidden from assistive tech)", async () => {
    await renderSidebar({ pathname: "/" });
    for (const item of getNavItems()) {
      const glyph = String.fromCodePoint((glyphMap as Record<string, number>)[item.icon]);
      expect(screen.getAllByText(glyph, { includeHiddenElements: true })).toHaveLength(1);
    }
  });

  it("gives every entry a touch target of at least sizes.touchTarget and keeps it focusable", async () => {
    await renderSidebar({ pathname: "/" });
    for (const link of screen.getAllByRole("link")) {
      expect(StyleSheet.flatten(link.props.style).minHeight).toBeGreaterThanOrEqual(
        sizes.touchTarget,
      );
      expect(link.props.focusable).not.toBe(false);
    }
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
      await renderSidebar({ pathname });
      const entries = screen.getAllByRole("link");
      const marked = entries.filter((e) => current(e) === "page");
      expect(marked).toHaveLength(1);
      expect(marked[0].props.accessibilityLabel).toBe(active);
      for (const e of entries.filter((x) => x !== marked[0])) {
        expect(current(e)).toBeUndefined();
      }
    });

    it("marks nothing on an unknown route", async () => {
      await renderSidebar({ pathname: "/unknown" });
      expect(screen.getAllByRole("link").filter((e) => current(e) === "page")).toHaveLength(0);
    });

    it("follows isNavItemActive for every item, onboarding included", async () => {
      await renderSidebar({ pathname: "/onboarding", onboarding: true });
      const items = getNavItems({ showOnboarding: true });
      const expected = items.filter((i) => isNavItemActive(i, "/onboarding"));
      const marked = screen.getAllByRole("link").filter((e) => current(e) === "page");
      expect(marked).toHaveLength(expected.length);
      expect(marked[0].props.accessibilityLabel).toBe("Onboarding");
    });

    it("keeps the selected state on the active entry", async () => {
      await renderSidebar({ pathname: "/layout" });
      expect(screen.getByRole("link", { name: "Sala", selected: true })).toBeTruthy();
    });
  });
});
