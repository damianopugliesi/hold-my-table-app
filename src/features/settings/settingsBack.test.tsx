/**
 * Task 05b-01: back control on Locale, Regole and Orari (docs/tasks/05b-fixes-01-settings-back.md,
 * ACs 1, 2, 3, 4; chapter 05b Shared conventions, Back control: testID `settings-back`, placed
 * outside the content state switch). AC 5 (Sala unchanged) has no test: nothing is added there.
 *
 * Each screen renders `<BackButton fallbackHref="/settings" />` (button "Indietro", testID
 * `settings-back`) in every state: loading, read error, offline, read-only.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";
import type { ComponentType } from "react";
import { router } from "expo-router";
import { StyleSheet } from "react-native";

import { i18n } from "@/i18n";
import { sizes } from "@/theme";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { SETUP_URLS, intercept, mockSetupApi } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { HoursScreen } from "./HoursScreen";
import { RestaurantScreen } from "./RestaurantScreen";
import { RulesScreen } from "./RulesScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

type Case = {
  name: string;
  route: string;
  Screen: ComponentType;
  readUrl: string;
  root: string;
  titleKey: string;
};
const CASES: Case[] = [
  {
    name: "Locale",
    route: "restaurant",
    Screen: RestaurantScreen,
    readUrl: SETUP_URLS.restaurant,
    root: "restaurant-screen",
    titleKey: "settings:restaurant.title",
  },
  {
    name: "Regole",
    route: "rules",
    Screen: RulesScreen,
    readUrl: SETUP_URLS.bookingSettings,
    root: "rules-screen",
    titleKey: "settings:rules.title",
  },
  {
    name: "Orari",
    route: "hours",
    Screen: HoursScreen,
    readUrl: SETUP_URLS.shifts,
    root: "hours-screen",
    titleKey: "settings:hours.title",
  },
];

const open = (
  { route, Screen }: Case,
  url = `/settings/${route}`,
  options: Parameters<typeof renderRoutesWithSession>[2] = {},
) =>
  renderRoutesWithSession(
    {
      index: pageStub("oggi"),
      "settings/index": pageStub("settings"),
      [`settings/${route}`]: Screen,
    },
    url,
    options,
  );

const backButton = () => screen.getByRole("button", { name: t("common:back") });

/** Task 05b-11: back button and title header both sit inside the `sub-screen-header` row. */
const expectHeaderRow = (c: Case) => {
  const row = screen.getByTestId("sub-screen-header");
  expect(within(row).getByRole("button", { name: t("common:back") })).toBeOnTheScreen();
  expect(within(row).getByRole("header", { name: t(c.titleKey) })).toBeOnTheScreen();
};

beforeEach(async () => {
  await setWidth(375);
});

afterEach(async () => {
  await act(async () => {
    onlineManager.setOnline(true);
  });
});

describe.each(CASES)("$name back control", (c) => {
  it.each([375, 1280])("is shown at %i px with the 44 pt target", async (width) => {
    await setWidth(width);
    mockSetupApi();
    await open(c);
    const button = await screen.findByTestId("settings-back");
    expect(screen.getByTestId(c.root)).toBeOnTheScreen();
    expect(backButton()).toBeOnTheScreen();
    expectHeaderRow(c);
    const style = StyleSheet.flatten(button.props.style) as { height?: number; minHeight?: number };
    expect(Math.max(style.height ?? 0, style.minHeight ?? 0)).toBeGreaterThanOrEqual(
      sizes.touchTarget,
    );
  });

  it("is shown while loading", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", c.readUrl, async () => {
      await gate;
      return undefined;
    });
    await open(c);
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    expect(backButton()).toBeOnTheScreen();
    expectHeaderRow(c);
    release();
    await act(async () => {
      await gate;
    });
  });

  it("is shown in the error state", async () => {
    mockSetupApi();
    intercept("get", c.readUrl, () => problem(500, "INTERNAL_ERROR", { traceId: "trace-back-1" }));
    await open(c);
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(backButton()).toBeOnTheScreen();
    expectHeaderRow(c);
  });

  it("is shown when the read fails on the network", async () => {
    mockSetupApi();
    intercept("get", c.readUrl, () => HttpResponse.error());
    await open(c);
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(backButton()).toBeOnTheScreen();
    expectHeaderRow(c);
  });

  it("is shown while the device is offline", async () => {
    mockSetupApi();
    await open(c);
    await screen.findByTestId("settings-back");
    await act(async () => {
      onlineManager.setOnline(false);
    });
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(backButton()).toBeOnTheScreen();
    expectHeaderRow(c);
  });

  it("is shown in the read-only view", async () => {
    mockSetupApi();
    await open(c, undefined, { roles: "STAFF" });
    expect(await screen.findByText(t("common:state.readOnly"))).toBeOnTheScreen();
    expect(backButton()).toBeOnTheScreen();
    expectHeaderRow(c);
  });

  it("goes back to the index after arriving from it", async () => {
    mockSetupApi();
    await open(c, "/settings");
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    await act(async () => {
      router.push(`/settings/${c.route}` as never);
    });
    await screen.findByTestId("settings-back");
    await fireEvent.press(backButton());
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    expect(screen.queryByTestId(c.root)).toBeNull();
  });

  it("opens /settings when the screen was opened directly by URL", async () => {
    mockSetupApi();
    await open(c);
    await screen.findByTestId("settings-back");
    expect(router.canGoBack()).toBe(false);
    await fireEvent.press(backButton());
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    expect(screen.queryByTestId(c.root)).toBeNull();
  });
});

describe("Orari header row", () => {
  const hours = CASES.find((c) => c.name === "Orari") as Case;

  it("holds the add-shift button when it is shown", async () => {
    mockSetupApi();
    await open(hours);
    await screen.findByTestId("hours-screen");
    const row = await screen.findByTestId("sub-screen-header");
    expect(
      await within(row).findByRole("button", { name: t("settings:hours.add") }),
    ).toBeOnTheScreen();
    expectHeaderRow(hours);
  });

  it("holds no add-shift button in the read-only view", async () => {
    mockSetupApi();
    await open(hours, undefined, { roles: "STAFF" });
    const row = await screen.findByTestId("sub-screen-header");
    expect(within(row).queryByRole("button", { name: t("settings:hours.add") })).toBeNull();
  });
});
