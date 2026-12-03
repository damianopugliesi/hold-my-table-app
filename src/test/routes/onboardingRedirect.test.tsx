/**
 * Task 03-04: onboarding redirect and Onboarding tab in app/(app)/_layout.tsx (lives in
 * src/test/routes because a test file in app/ would become a route).
 *
 * Contract: the layout calls `useOnboardingNavigation()` (src/features/onboarding/api.ts) and
 *  - passes `showOnboarding={showOnboardingTab}` to AppShell: the Onboarding entry (role tab on a
 *    phone, role link in the sidebar, name `common:nav.onboarding`) exists only while the
 *    checklist loaded and `published` is false;
 *  - on the path `/` (only there) redirects to `/onboarding` when `redirectToOnboarding`. `/layout`,
 *    `/settings/*`, `/reservations/*` and `/onboarding` itself are never redirected; no redirect
 *    while the checklist is loading, failed or offline.
 * The real OnboardingScreen is used for `/onboarding`; the other pages are stubs.
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router as appRouter } from "expo-router";
import { HttpResponse } from "msw";

import { OnboardingScreen } from "@/features/onboarding/OnboardingScreen";
import { i18n } from "@/i18n";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import {
  SETUP_URLS,
  intercept,
  mockSetupApi,
  onboardingCompleteFixture,
  onboardingFixture,
  onboardingPublishedFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import AppLayout from "../../../app/(app)/_layout";

const t = (key: string) => String(i18n.t(key as never));

const routes = {
  "(app)/_layout": AppLayout,
  "(app)/index": pageStub("oggi"),
  "(app)/onboarding": OnboardingScreen,
  "(app)/layout": pageStub("sala"),
  "(app)/settings/index": pageStub("impostazioni"),
  "(app)/settings/rules": pageStub("regole"),
  "(app)/reservations/new": pageStub("nuova"),
};

const open = (url: string, options: Parameters<typeof renderRoutesWithSession>[2] = {}) =>
  renderRoutesWithSession(routes, url, options);

const onboardingTab = () => screen.queryByRole("tab", { name: t("common:nav.onboarding") });

beforeEach(async () => {
  await setWidth(390);
});

describe("redirect to /onboarding", () => {
  it("sends an unpublished restaurant from / to /onboarding", async () => {
    mockSetupApi({ onboarding: onboardingFixture });
    const { router } = await open("/");
    expect(await screen.findByTestId("onboarding-screen")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/onboarding");
    expect(screen.queryByText("Page oggi")).toBeNull();
  });

  it("does not redirect a published restaurant", async () => {
    mockSetupApi({ onboarding: onboardingPublishedFixture });
    const { router } = await open("/");
    expect(await screen.findByText("Page oggi")).toBeOnTheScreen();
    await settle(20);
    expect(router.getPathname()).toBe("/");
    expect(screen.queryByTestId("onboarding-screen")).toBeNull();
  });

  it.each([
    ["/layout", "Page sala"],
    ["/settings", "Page impostazioni"],
    ["/settings/rules", "Page regole"],
    ["/reservations/new", "Page nuova"],
  ])("never redirects %s, even if unpublished", async (url, page) => {
    const api = mockSetupApi({ onboarding: onboardingFixture });
    const { router } = await open(url);
    expect(await screen.findByText(page)).toBeOnTheScreen();
    await waitFor(() => expect(api.requestsTo("GET", "/restaurant/onboarding")).toHaveLength(1));
    await settle(20);
    expect(screen.getByText(page)).toBeOnTheScreen();
    expect(router.getPathname()).toBe(url);
  });

  it("does not redirect while the checklist is loading, then does once it says unpublished", async () => {
    mockSetupApi({ onboarding: onboardingFixture });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", SETUP_URLS.onboarding, async () => {
      await gate;
      return undefined;
    });
    await open("/");
    await settle(20);
    expect(screen.getByText("Page oggi")).toBeOnTheScreen();
    expect(onboardingTab()).toBeNull();
    release();
    expect(await screen.findByTestId("onboarding-screen")).toBeOnTheScreen();
  });

  it("does not redirect when the checklist failed (5xx)", async () => {
    mockSetupApi({ onboarding: onboardingFixture });
    const calls = intercept("get", SETUP_URLS.onboarding, () => problem(500, "INTERNAL_ERROR"));
    const { router } = await open("/");
    await waitFor(() => expect(calls.n).toBe(1));
    await settle(20);
    expect(screen.getByText("Page oggi")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/");
    expect(onboardingTab()).toBeNull();
  });

  it("does not redirect on a network error", async () => {
    mockSetupApi({ onboarding: onboardingFixture });
    const calls = intercept("get", SETUP_URLS.onboarding, () => HttpResponse.error());
    await open("/");
    await waitFor(() => expect(calls.n).toBe(1));
    await settle(20);
    expect(screen.getByText("Page oggi")).toBeOnTheScreen();
    expect(onboardingTab()).toBeNull();
  });
});

describe("Onboarding tab", () => {
  it("is in the tab bar of a phone while unpublished", async () => {
    mockSetupApi({ onboarding: onboardingFixture });
    await open("/layout");
    expect(await screen.findByRole("tab", { name: t("common:nav.onboarding") })).toBeOnTheScreen();
  });

  it("is in the sidebar of a desktop while unpublished", async () => {
    await setWidth(1280);
    mockSetupApi({ onboarding: onboardingFixture });
    await open("/layout");
    expect(
      await screen.findByRole("link", { name: t("common:nav.onboarding") }),
    ).toBeOnTheScreen();
  });

  it("is not there for a published restaurant", async () => {
    const api = mockSetupApi({ onboarding: onboardingPublishedFixture });
    await open("/layout");
    await screen.findByText("Page sala");
    await waitFor(() => expect(api.requestsTo("GET", "/restaurant/onboarding")).toHaveLength(1));
    await settle(20);
    expect(onboardingTab()).toBeNull();
    expect(screen.queryByRole("link", { name: t("common:nav.onboarding") })).toBeNull();
  });

  it("opens /onboarding from the tab", async () => {
    mockSetupApi({ onboarding: onboardingFixture });
    const { router } = await open("/layout");
    await fireEvent.press(await screen.findByRole("tab", { name: t("common:nav.onboarding") }));
    expect(await screen.findByTestId("onboarding-screen")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/onboarding");
  });

  it("disappears after publishing, and / stays on Oggi", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    const { router } = await open("/");
    expect(await screen.findByTestId("onboarding-screen")).toBeOnTheScreen();
    expect(await screen.findByRole("tab", { name: t("common:nav.onboarding") })).toBeOnTheScreen();

    await fireEvent.press(
      await screen.findByRole("button", { name: t("onboarding:publish.button") }),
    );
    await waitFor(() => expect(onboardingTab()).toBeNull());

    await act(async () => {
      appRouter.navigate("/");
    });
    expect(await screen.findByText("Page oggi")).toBeOnTheScreen();
    await settle(20);
    expect(router.getPathname()).toBe("/");
    expect(screen.queryByTestId("onboarding-screen")).toBeNull();
  });
});
