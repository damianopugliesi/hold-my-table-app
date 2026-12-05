/**
 * Task 01-07: phase 1 route placeholders, rendered from the REAL app/ directory.
 *
 * Assumed API:
 *  - route files exist exactly as listed in the task: app/(auth)/{_layout,login,register,
 *    verify-email}, app/(app)/{index,onboarding,layout}, app/(app)/reservations/{new,[code]/index},
 *    app/(app)/settings/{index,restaurant,rules,hours,account}; app/index.tsx is deleted
 *    (it would duplicate "/").
 *  - each screen renders <PlaceholderScreen title={t(...)}/> (header role) with the Italian title.
 *  - (auth) routes render without AppShell; (app) routes render inside it (testIDs "tab-bar" on a
 *    phone, "sidebar" on a desktop).
 *  - "/reservations/K7M2QX" is the real ReservationDetailScreen (task 04-04): checked in its own
 *    block with the search and setup handlers, by testID (`reservation-detail` or
 *    `reservation-not-found`), no title asserted. The `code` param is verified through the router
 *    state (getSearchParams), so the dynamic segment must be named [code].
 *  - "/" is the real TodayScreen (task 04-03, testID "today-screen"), checked in its own block with
 *    the dashboard and setup handlers; it is not a placeholder any more.
 *  - phase 2 paths (e.g. /calendar) fall into app/+not-found.tsx.
 *
 * `expo-font` is mocked at module boundary only to make the fonts "loaded".
 */
import { renderRouter, screen } from "expo-router/testing-library";

import {
  mockMe,
  mockRefreshSignedIn,
  mockRefreshSignedOut,
  sessionReady,
} from "@/test/sessionHandlers";
import { mockDashboard, mockReservationSearch, reservationItem } from "@/test/reservationHandlers";
import { mockSetupApi } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const authRoutes: [string, string][] = [
  ["/login", "Accedi"],
  ["/register", "Registrati"],
  ["/verify-email", "Verifica e-mail"],
];

const appRoutes: [string, string][] = [["/settings/account", "Account"]];

beforeEach(() => {
  mockRefreshSignedIn();
  mockMe();
});

describe("phase 1 routes", () => {
  beforeEach(async () => {
    await setWidth(390);
  });

  describe.each([...authRoutes, ...appRoutes])("%s", (url, title) => {
    it(`shows "${title}"`, async () => {
      // (auth) routes are for signed-out users (02-04 guard), (app) routes for signed-in ones.
      if (authRoutes.some(([authUrl]) => authUrl === url)) mockRefreshSignedOut();
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(screen.getByRole("header", { name: title })).toBeTruthy();
    });
  });

  describe.each(authRoutes)("%s (auth)", (url) => {
    beforeEach(() => mockRefreshSignedOut());

    it("renders without the shell", async () => {
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(screen.queryByTestId("tab-bar")).toBeNull();
      expect(screen.queryByTestId("sidebar")).toBeNull();
      expect(screen.queryByTestId("app-shell-content")).toBeNull();
    });
  });

  describe.each(appRoutes)("%s (app)", (url) => {
    it("renders inside the tab bar shell on a phone", async () => {
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(screen.getByTestId("tab-bar")).toBeTruthy();
      expect(screen.getByTestId("app-shell-content")).toBeTruthy();
    });

    it("renders inside the sidebar shell on a desktop", async () => {
      await setWidth(1280);
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(screen.getByTestId("sidebar")).toBeTruthy();
      expect(screen.queryByTestId("tab-bar")).toBeNull();
    });
  });

  // Task 04-03: "/" is the real Today screen, no longer a placeholder.
  describe("/ (today screen)", () => {
    beforeEach(() => {
      mockSetupApi();
      mockDashboard();
    });

    it("renders the today screen inside the tab bar shell on a phone", async () => {
      await renderRouter("./app", { initialUrl: "/" });
      await sessionReady();
      expect(await screen.findByTestId("today-screen")).toBeTruthy();
      expect(screen.getByTestId("tab-bar")).toBeTruthy();
      expect(screen.getByTestId("app-shell-content")).toBeTruthy();
    });

    it("renders the today screen inside the sidebar shell on a desktop", async () => {
      await setWidth(1280);
      await renderRouter("./app", { initialUrl: "/" });
      await sessionReady();
      expect(await screen.findByTestId("today-screen")).toBeTruthy();
      expect(screen.getByTestId("sidebar")).toBeTruthy();
      expect(screen.queryByTestId("tab-bar")).toBeNull();
    });
  });

  // Task 03-06: /layout is the real floor screen, no longer a placeholder.
  describe("/layout (floor screen)", () => {
    beforeEach(() => {
      mockSetupApi();
    });

    it("renders the floor screen inside the tab bar shell on a phone", async () => {
      await renderRouter("./app", { initialUrl: "/layout" });
      await sessionReady();
      expect(await screen.findByTestId("floor-screen")).toBeTruthy();
      expect(screen.getByTestId("tab-bar")).toBeTruthy();
      expect(screen.getByTestId("app-shell-content")).toBeTruthy();
    });

    it("renders the floor screen inside the sidebar shell on a desktop", async () => {
      await setWidth(1280);
      await renderRouter("./app", { initialUrl: "/layout" });
      await sessionReady();
      expect(await screen.findByTestId("floor-screen")).toBeTruthy();
      expect(screen.getByTestId("sidebar")).toBeTruthy();
      expect(screen.queryByTestId("tab-bar")).toBeNull();
    });
  });

  // Tasks 03-04, 03-05, 03-07: these are real screens, no longer placeholders.
  describe.each([
    ["/onboarding", "onboarding-screen", "Onboarding"],
    ["/settings", "settings-screen", "Impostazioni"],
    ["/settings/restaurant", "restaurant-screen", "Locale"],
    ["/settings/rules", "rules-screen", "Regole di prenotazione"],
    ["/settings/hours", "hours-screen", "Orari e chiusure"],
  ])("%s (real screen)", (url, testID, title) => {
    beforeEach(() => {
      mockSetupApi();
    });

    it("shows the screen with its header inside the tab bar shell on a phone", async () => {
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(await screen.findByTestId(testID)).toBeTruthy();
      expect(screen.getByRole("header", { name: title })).toBeTruthy();
      expect(screen.getByTestId("tab-bar")).toBeTruthy();
      expect(screen.getByTestId("app-shell-content")).toBeTruthy();
    });

    it("shows the screen inside the sidebar shell on a desktop", async () => {
      await setWidth(1280);
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(await screen.findByTestId(testID)).toBeTruthy();
      expect(screen.getByTestId("sidebar")).toBeTruthy();
      expect(screen.queryByTestId("tab-bar")).toBeNull();
    });
  });

  // Task 04-04: the detail route is the real ReservationDetailScreen, no longer a placeholder.
  describe("/reservations/K7M2QX (detail screen)", () => {
    const url = "/reservations/K7M2QX";

    beforeEach(() => {
      mockSetupApi();
      mockReservationSearch(() => ({ items: [reservationItem({ code: "K7M2QX" })] }));
    });

    it("renders the detail inside the tab bar shell on a phone", async () => {
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(await screen.findByTestId("reservation-detail")).toBeTruthy();
      expect(screen.getByTestId("tab-bar")).toBeTruthy();
      expect(screen.getByTestId("app-shell-content")).toBeTruthy();
    });

    it("renders the detail inside the sidebar shell on a desktop", async () => {
      await setWidth(1280);
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(await screen.findByTestId("reservation-detail")).toBeTruthy();
      expect(screen.getByTestId("sidebar")).toBeTruthy();
      expect(screen.queryByTestId("tab-bar")).toBeNull();
    });

    it("renders the not-found state inside the shell when no reservation has the code", async () => {
      mockReservationSearch(() => ({ items: [] }));
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(await screen.findByTestId("reservation-not-found")).toBeTruthy();
      expect(screen.getByTestId("app-shell-content")).toBeTruthy();
    });

    it("passes code = K7M2QX to the detail route", async () => {
      const router = await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(await screen.findByTestId("reservation-detail")).toBeTruthy();
      expect(router.getSearchParams()).toMatchObject({ code: "K7M2QX" });
    });
  });

  // Task 05-04: /reservations/new is the real form screen (stack screen on a phone, dialog on a
  // desktop), no longer a placeholder. Its own behaviour: NewReservationScreen.test.tsx.
  describe("/reservations/new (form screen)", () => {
    beforeEach(() => {
      mockSetupApi();
      mockDashboard();
    });

    it("renders the form as a screen with the title header on a phone", async () => {
      await renderRouter("./app", { initialUrl: "/reservations/new" });
      await sessionReady();
      expect(await screen.findByTestId("new-reservation-screen")).toBeTruthy();
      expect(await screen.findByTestId("new-reservation-form")).toBeTruthy();
      expect(screen.getByRole("header", { name: "Nuova prenotazione" })).toBeTruthy();
      expect(screen.queryByTestId("new-reservation-dialog")).toBeNull();
    });

    it("renders the form as a dialog on a desktop", async () => {
      await setWidth(1280);
      await renderRouter("./app", { initialUrl: "/reservations/new" });
      await sessionReady();
      expect(await screen.findByTestId("new-reservation-dialog")).toBeTruthy();
      expect(await screen.findByTestId("new-reservation-form")).toBeTruthy();
      expect(screen.queryByTestId("new-reservation-screen")).toBeNull();
    });
  });

  it("shows not-found for a phase 2 path", async () => {
    await renderRouter("./app", { initialUrl: "/calendar" });
    await sessionReady();
    expect(screen.getByText("Pagina non trovata")).toBeTruthy();
    expect(screen.getByText("Vai a Oggi")).toBeTruthy();
    expect(screen.queryByTestId("tab-bar")).toBeNull();
  });

  it.each(["/reset-password", "/reservations", "/reservations/K7M2QX/edit", "/settings/widget"])(
    "shows not-found for %s",
    async (url) => {
      await renderRouter("./app", { initialUrl: url });
      await sessionReady();
      expect(screen.getByText("Pagina non trovata")).toBeTruthy();
    },
  );
});
