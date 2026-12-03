/**
 * Task 01-05: app/+not-found.tsx.
 *
 * Assumed behaviour (default export `NotFound`): inside the root layout, shows the i18n texts
 * `common:notFound.title`, `common:notFound.message` and a link with `common:notFound.home`
 * (reworded by this task to "Vai a Oggi") pointing to `/`. Tests live in src/test/routes
 * because a `*.test.tsx` inside `app/` would become a route.
 *
 * `expo-font` is mocked at module boundary only to make the fonts "loaded" (native loader,
 * not an API hook).
 */
import { Text } from "react-native";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";

import NotFound from "../../../app/+not-found";
import RootLayout from "../../../app/_layout";

import { mockRefreshSignedIn, sessionReady } from "@/test/sessionHandlers";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const routes = {
  _layout: RootLayout,
  index: () => <Text>Home screen</Text>,
  "+not-found": NotFound,
};

beforeEach(() => mockRefreshSignedIn());

describe("+not-found", () => {
  it("shows the translated not-found texts for an unknown URL", async () => {
    await renderRouter(routes, { initialUrl: "/does/not/exist" });
    await sessionReady();

    expect(screen.getByText("Pagina non trovata")).toBeTruthy();
    expect(screen.getByText("La pagina che cerchi non esiste.")).toBeTruthy();
  });

  it("names the Oggi screen in the home link", async () => {
    await renderRouter(routes, { initialUrl: "/does/not/exist" });
    await sessionReady();

    expect(screen.getByText("Vai a Oggi")).toBeTruthy();
    expect(screen.queryByText("Torna alla home")).toBeNull();
  });

  it("navigates to / when the link is pressed", async () => {
    await renderRouter(routes, { initialUrl: "/does/not/exist" });
    await sessionReady();

    fireEvent.press(screen.getByText("Vai a Oggi"));

    expect(await screen.findByText("Home screen")).toBeTruthy();
    expect(screen).toHavePathname("/");
  });
});
