/**
 * Task 05-09: tab bar and sidebar go through the navigation guard registry
 * (`registerNavigationGuard`, `requestNavigation` of './navigationGuard'). Own file so the
 * AppShell tests of task 01-06 stay untouched.
 */
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Slot } from "expo-router";
import { Text } from "react-native";

import { ThemeProvider } from "@/theme";
import { setWidth } from "@/test/viewport";

import { AppShell } from "./AppShell";
import { registerNavigationGuard } from "./navigationGuard";

const routes = {
  _layout: () => (
    <ThemeProvider>
      <AppShell>
        <Slot />
      </AppShell>
    </ThemeProvider>
  ),
  index: () => <Text>Page oggi</Text>,
  layout: () => <Text>Page sala</Text>,
};

const unregisters: (() => void)[] = [];
afterEach(() => {
  while (unregisters.length > 0) unregisters.pop()?.();
});

const surfaces = [
  ["tab bar", 390, "tab"],
  ["sidebar", 1280, "link"],
] as const;

describe("AppShell navigation guard (05-09)", () => {
  it.each(surfaces)(
    "a registered guard blocks the %s until it proceeds",
    async (_n, width, role) => {
      await setWidth(width);
      await renderRouter(routes, { initialUrl: "/" });
      const guard = jest.fn();
      unregisters.push(registerNavigationGuard(guard));
      await fireEvent.press(screen.getByRole(role, { name: "Sala" }));
      expect(guard).toHaveBeenCalledWith("/layout", expect.any(Function));
      expect(screen.getByText("Page oggi")).toBeTruthy();
      expect(screen.queryByText("Page sala")).toBeNull();

      await act(async () => guard.mock.calls[0][1]());
      expect(screen.getByText("Page sala")).toBeTruthy();
    },
  );

  it.each(surfaces)("with no guard the %s navigates", async (_n, width, role) => {
    await setWidth(width);
    await renderRouter(routes, { initialUrl: "/" });
    const guard = jest.fn();
    registerNavigationGuard(guard)();
    await fireEvent.press(screen.getByRole(role, { name: "Sala" }));
    expect(guard).not.toHaveBeenCalled();
    expect(screen.getByText("Page sala")).toBeTruthy();
  });
});
