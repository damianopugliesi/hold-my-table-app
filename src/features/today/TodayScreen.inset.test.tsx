/**
 * Task 05-09 AC 4. The Oggi content sits above the tab bar, which already pads the bottom
 * safe-area inset (TabBar), so the FAB and the scroll padding must not add it again. Finding:
 * today `TodayScreen` adds `insets.bottom` to the FAB `bottom` and to the content padding, so the
 * gap between the FAB and the tab bar grows by the inset (doubled). These tests read the styles,
 * as the 05-07 tests of the FAB size and clearance do; the real layout is covered in e2e.
 * The safe-area mock is `SafeAreaProvider initialMetrics`, as in TabBar.test.tsx.
 */
import { screen } from "@testing-library/react-native";
import { Slot } from "expo-router";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { renderRoutesWithSession } from "@/test/renderRoutes";
import { dashboardBody, mockDashboard } from "@/test/reservationHandlers";
import { areaFixture, mockSetupApi, tableFixture } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { TodayScreen } from "./TodayScreen";

type Node = { props: Record<string, unknown>; parent: unknown };

function withInset(bottom: number) {
  return function Layout() {
    return (
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 375, height: 812 },
          insets: { top: 0, left: 0, right: 0, bottom },
        }}
      >
        <Slot />
      </SafeAreaProvider>
    );
  };
}

async function measure(bottom: number) {
  await setWidth(375);
  mockSetupApi({ areas: [areaFixture], tables: [tableFixture] });
  mockDashboard(dashboardBody({}, []));
  await renderRoutesWithSession(
    { "(app)/_layout": withInset(bottom), "(app)/index": TodayScreen },
    "/",
  );
  const fab = await screen.findByTestId("today-new-fab");
  const fabBottom = (StyleSheet.flatten(fab.props.style as never) as Record<string, number>).bottom;
  let paddingBottom = 0;
  let node = screen.getByTestId("today-status").parent as Node | null;
  while (node) {
    const style = StyleSheet.flatten(
      (node.props.contentContainerStyle ?? node.props.style) as never,
    ) as Record<string, number> | undefined;
    paddingBottom = Math.max(paddingBottom, style?.paddingBottom ?? 0);
    node = node.parent as Node | null;
  }
  await screen.unmount();
  return { fabBottom, paddingBottom };
}

describe("TodayScreen bottom safe-area inset (05-09 AC 4)", () => {
  it("the FAB offset and the content padding are the same with inset 34 and inset 0", async () => {
    const flat = await measure(0);
    const notched = await measure(34);
    expect(flat.fabBottom).toBeGreaterThan(0);
    expect(notched.fabBottom).toBe(flat.fabBottom);
    expect(notched.paddingBottom).toBe(flat.paddingBottom);
  });
});
