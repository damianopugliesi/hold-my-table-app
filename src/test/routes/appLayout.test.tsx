/**
 * Task 01-06: app/(app)/_layout.tsx (lives in src/test/routes, not in app/, because a test
 * file in app/ would become a route).
 *
 * Assumed behaviour of the default export `AppLayout`: renders <AppShell> around the expo-router
 * <Stack/> (no session guard yet, no showOnboarding flag yet). It sits under the root layout
 * (theme + i18n), so these tests wrap it in `app/_layout.tsx`. The (app) pages are in-memory
 * fixtures: app/(app)/index.tsx etc. belong to task 01-07.
 *
 * `expo-font` is mocked at module boundary only to make the fonts "loaded".
 */
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { Dimensions, Text } from "react-native";

import AppLayout from "../../../app/(app)/_layout";
import RootLayout from "../../../app/_layout";

import {
  mockMe,
  mockRefreshSignedIn,
  sessionReady,
} from "@/test/sessionHandlers";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

async function setWidth(width: number) {
  await act(async () => {
    Dimensions.set({
      window: { width, height: 800, scale: 1, fontScale: 1 },
      screen: { width, height: 800, scale: 1, fontScale: 1 },
    });
  });
}

const routes = {
  _layout: RootLayout,
  "(app)/_layout": AppLayout,
  "(app)/index": () => <Text>Page oggi</Text>,
  "(app)/layout": () => <Text>Page sala</Text>,
  "(app)/settings/index": () => <Text>Page impostazioni</Text>,
  "(app)/settings/rules": () => <Text>Page regole</Text>,
};

beforeEach(() => {
  mockRefreshSignedIn();
  mockMe();
});

describe("(app) layout", () => {
  it("wraps the screens in the tab bar on a phone", async () => {
    await setWidth(390);
    await renderRouter(routes, { initialUrl: "/" });
    await sessionReady();
    expect(screen.getByText("Page oggi")).toBeTruthy();
    expect(screen.getByTestId("tab-bar")).toBeTruthy();
    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(
      screen.getByRole("tab", { name: "Oggi", selected: true }),
    ).toBeTruthy();
  });

  it("wraps the screens in the sidebar on a desktop", async () => {
    await setWidth(1280);
    await renderRouter(routes, { initialUrl: "/" });
    await sessionReady();
    expect(screen.getByTestId("sidebar")).toBeTruthy();
    expect(screen.queryByTestId("tab-bar")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Oggi", selected: true }),
    ).toBeTruthy();
  });

  it("does not show the Onboarding entry yet", async () => {
    await setWidth(390);
    await renderRouter(routes, { initialUrl: "/" });
    await sessionReady();
    expect(screen.queryByRole("tab", { name: "Onboarding" })).toBeNull();
  });

  it("navigates between entries and keeps the shell", async () => {
    await setWidth(390);
    await renderRouter(routes, { initialUrl: "/" });
    await sessionReady();
    await fireEvent.press(screen.getByRole("tab", { name: "Sala" }));
    expect(screen.getByText("Page sala")).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Sala", selected: true }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Impostazioni" }));
    expect(screen.getByText("Page impostazioni")).toBeTruthy();
    expect(screen.getByTestId("tab-bar")).toBeTruthy();
  });

  it("keeps Impostazioni selected on a nested settings route", async () => {
    await setWidth(1280);
    await renderRouter(routes, { initialUrl: "/settings/rules" });
    await sessionReady();
    expect(screen.getByText("Page regole")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Impostazioni", selected: true }),
    ).toBeTruthy();
  });
});
