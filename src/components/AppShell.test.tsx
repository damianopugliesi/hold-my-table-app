/**
 * Task 01-06. Assumed API of './AppShell' (named export `AppShell`):
 *
 *   <AppShell
 *     children: ReactNode        the page content
 *     showOnboarding?: boolean   adds the Onboarding entry (default false)
 *     sidebarFooter?: ReactNode  forwarded to Sidebar `footer` (expanded layout only)
 *   />
 *
 * Behaviour:
 *  - reads useBreakpoint(): 'compact' (< 1024) renders children + TabBar (no Sidebar);
 *    'expanded' (>= 1024) renders Sidebar + children (no TabBar). Tab bar is found by testID
 *    "tab-bar" (accessibilityRole "tablist"), sidebar by testID "sidebar" (role "navigation");
 *    neither container is `accessible`.
 *  - reads the current route with expo-router usePathname() and navigates on press with the
 *    expo-router router (so it must be rendered inside a router: tests use renderRouter).
 *  - compact content wrapper is centred (alignSelf/alignItems center or marginHorizontal auto)
 *    with maxWidth === sizes.compactContentMaxWidth (new token, 600) and testID "app-shell-content".
 *    In the expanded layout the content is not limited to 600.
 *
 * Window size is simulated with Dimensions.set as in useBreakpoint.test.ts.
 */
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { Slot } from "expo-router";
import { Dimensions, StyleSheet, Text } from "react-native";

import { sizes } from "@/theme";
import { ThemeProvider } from "@/theme";

import { AppShell } from "./AppShell";

async function setWidth(width: number, height = 800) {
  await act(async () => {
    Dimensions.set({
      window: { width, height, scale: 1, fontScale: 1 },
      screen: { width, height, scale: 1, fontScale: 1 },
    });
  });
}

function shellRoutes(
  props: { showOnboarding?: boolean; sidebarFooter?: React.ReactNode } = {},
) {
  const Layout = () => {
    return (
      <ThemeProvider>
        <AppShell {...props}>
          <Slot />
        </AppShell>
      </ThemeProvider>
    );
  };
  return {
    _layout: Layout,
    index: () => <Text>Page oggi</Text>,
    layout: () => <Text>Page sala</Text>,
    "settings/index": () => <Text>Page impostazioni</Text>,
    "settings/rules": () => <Text>Page regole</Text>,
    onboarding: () => <Text>Page onboarding</Text>,
  };
}

describe("AppShell", () => {
  it("shows the tab bar and not the sidebar at 1023 px", async () => {
    await setWidth(1023);
    await renderRouter(shellRoutes(), { initialUrl: "/" });
    expect(screen.getByTestId("tab-bar")).toBeTruthy();
    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(screen.getByText("Page oggi")).toBeTruthy();
  });

  it("shows the sidebar and not the tab bar at 1024 px", async () => {
    await setWidth(1024);
    await renderRouter(shellRoutes(), { initialUrl: "/" });
    expect(screen.getByTestId("sidebar")).toBeTruthy();
    expect(screen.queryByTestId("tab-bar")).toBeNull();
    expect(screen.getByText("Page oggi")).toBeTruthy();
  });

  it("switches layout when the window crosses the threshold", async () => {
    await setWidth(800);
    await renderRouter(shellRoutes(), { initialUrl: "/" });
    expect(screen.getByTestId("tab-bar")).toBeTruthy();
    await setWidth(1280);
    expect(screen.getByTestId("sidebar")).toBeTruthy();
    expect(screen.queryByTestId("tab-bar")).toBeNull();
  });

  it.each([
    ["compact", 390, "tab"],
    ["expanded", 1280, "link"],
  ] as const)(
    "lists Oggi, Sala, Impostazioni in order (%s)",
    async (_n, width, role) => {
      await setWidth(width);
      await renderRouter(shellRoutes(), { initialUrl: "/" });
      expect(
        screen.getAllByRole(role).map((e) => e.props.accessibilityLabel),
      ).toEqual(["Oggi", "Sala", "Impostazioni"]);
      expect(screen.queryByText("Prenotazioni")).toBeNull();
      expect(screen.queryByText("Calendario")).toBeNull();
    },
  );

  it.each([
    [390, "tab"],
    [1280, "link"],
  ] as const)(
    "shows Onboarding only with showOnboarding (width %s)",
    async (width, role) => {
      await setWidth(width);
      await renderRouter(shellRoutes({ showOnboarding: true }), {
        initialUrl: "/",
      });
      expect(
        screen.getAllByRole(role).map((e) => e.props.accessibilityLabel),
      ).toEqual(["Oggi", "Sala", "Impostazioni", "Onboarding"]);
    },
  );

  it("follows the current route, nested routes included", async () => {
    await setWidth(390);
    await renderRouter(shellRoutes(), { initialUrl: "/settings/rules" });
    expect(screen.getByText("Page regole")).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Impostazioni", selected: true }),
    ).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Oggi", selected: false }),
    ).toBeTruthy();
  });

  it("navigates and updates the selected entry when an entry is pressed (compact)", async () => {
    await setWidth(390);
    await renderRouter(shellRoutes(), { initialUrl: "/" });
    await fireEvent.press(screen.getByRole("tab", { name: "Sala" }));
    expect(screen.getByText("Page sala")).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Sala", selected: true }),
    ).toBeTruthy();
  });

  it("navigates when an entry is pressed (expanded)", async () => {
    await setWidth(1280);
    await renderRouter(shellRoutes(), { initialUrl: "/" });
    await fireEvent.press(screen.getByRole("link", { name: "Impostazioni" }));
    expect(screen.getByText("Page impostazioni")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Impostazioni", selected: true }),
    ).toBeTruthy();
  });

  it("renders sidebarFooter inside the sidebar when expanded", async () => {
    await setWidth(1280);
    await renderRouter(
      shellRoutes({ sidebarFooter: <Text>Utente e logout</Text> }),
      {
        initialUrl: "/",
      },
    );
    expect(
      within(screen.getByTestId("sidebar")).getByText("Utente e logout"),
    ).toBeTruthy();
  });

  it("does not render sidebarFooter in the compact layout", async () => {
    await setWidth(390);
    await renderRouter(
      shellRoutes({ sidebarFooter: <Text>Utente e logout</Text> }),
      {
        initialUrl: "/",
      },
    );
    expect(screen.queryByText("Utente e logout")).toBeNull();
  });

  describe("compact content width", () => {
    it("defines the 600 max width as a theme token", () => {
      expect(sizes.compactContentMaxWidth).toBe(600);
    });

    it("centres the content with max width 600 on wider compact screens", async () => {
      await setWidth(900);
      await renderRouter(shellRoutes(), { initialUrl: "/" });
      const style = StyleSheet.flatten(
        screen.getByTestId("app-shell-content").props.style,
      );
      expect(style.maxWidth).toBe(sizes.compactContentMaxWidth);
      expect(style.width).toBe("100%");
      expect(
        style.alignSelf === "center" ||
          style.marginHorizontal === "auto" ||
          (style.marginLeft === "auto" && style.marginRight === "auto"),
      ).toBe(true);
    });

    it("does not cap the content at 600 in the expanded layout", async () => {
      await setWidth(1280);
      await renderRouter(shellRoutes(), { initialUrl: "/" });
      const style = StyleSheet.flatten(
        screen.getByTestId("app-shell-content").props.style,
      );
      expect(style.maxWidth ?? Infinity).toBeGreaterThan(
        sizes.compactContentMaxWidth,
      );
    });
  });
});
