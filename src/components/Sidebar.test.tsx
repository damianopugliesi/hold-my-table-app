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
 * tab bar's "tab"), accessibilityLabel = translated label, visible label, MaterialIcons icon,
 * accessibilityState { selected } for the active one, minHeight >= sizes.touchTarget,
 * keyboard-focusable. The container has testID "sidebar" and accessibilityRole "navigation",
 * and is NOT `accessible` (it would collapse the links into one screen-reader element).
 */
import { fireEvent, screen, within } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";

import { sizes } from "@/theme";

import { renderWithTheme } from "../test/renderWithTheme";
import { getNavItems } from "./navItems";
import { Sidebar } from "./Sidebar";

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
    expect(links.map((l) => l.props.accessibilityLabel)).toEqual([
      "Oggi",
      "Sala",
      "Impostazioni",
    ]);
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
    const style = StyleSheet.flatten(
      screen.getByRole("navigation").props.style,
    );
    expect(style.width).toBe(sizes.sidebarWidth);
  });

  it("marks the active entry as selected, including on nested routes", async () => {
    await renderSidebar({ pathname: "/settings/rules" });
    expect(
      screen.getByRole("link", { name: "Impostazioni", selected: true }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Oggi", selected: false }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Sala", selected: false }),
    ).toBeTruthy();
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
    const nav = screen.getByRole("navigation");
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

  it("uses the MaterialIcons glyph of each item", async () => {
    await renderSidebar({ pathname: "/" });
    const names = screen.getAllByTestId("icon").map((i) => i.props.children);
    expect(names).toEqual(getNavItems().map((i) => i.icon));
  });

  it("gives every entry a touch target of at least sizes.touchTarget and keeps it focusable", async () => {
    await renderSidebar({ pathname: "/" });
    for (const link of screen.getAllByRole("link")) {
      expect(
        StyleSheet.flatten(link.props.style).minHeight,
      ).toBeGreaterThanOrEqual(sizes.touchTarget);
      expect(link.props.focusable).not.toBe(false);
    }
  });
});
