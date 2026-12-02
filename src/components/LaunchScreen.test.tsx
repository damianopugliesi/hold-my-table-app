/**
 * Task 02-03: LaunchScreen.
 *
 * Contract of `src/components/LaunchScreen.tsx`: named export `LaunchScreen()` without props.
 *  - Token-styled full-screen view (background from the theme), system fonts only, no API calls.
 *  - Shows the app name from i18n key `common:launch.appName` as text.
 *  - Root has `accessibilityLabel` from i18n key `common:launch.label`.
 *  - Both keys are new and must exist in `src/i18n/locales/{it,en}/common.json`.
 *  - It is rendered by the root layout while fonts load too, so it must work without the
 *    I18nextProvider (pass `{ i18n }` to `useTranslation`, as the other shared components do).
 */
import { screen } from "@testing-library/react-native";
import * as fs from "fs";
import * as path from "path";

import { i18n, setLanguage } from "@/i18n";

import { renderWithTheme } from "../test/renderWithTheme";
import { LaunchScreen } from "./LaunchScreen";

type Json = { [key: string]: Json | string };

function common(lng: "it" | "en"): Json {
  const file = path.join(
    __dirname,
    "..",
    "i18n",
    "locales",
    lng,
    "common.json",
  );
  return JSON.parse(fs.readFileSync(file, "utf8")) as Json;
}

function launch(lng: "it" | "en"): { appName: string; label: string } {
  const block = common(lng).launch as Record<string, string> | undefined;
  return { appName: block?.appName ?? "", label: block?.label ?? "" };
}

afterEach(async () => {
  jest.restoreAllMocks();
  await setLanguage("it");
});

describe("LaunchScreen i18n resources", () => {
  it.each(["it", "en"] as const)(
    "common.json (%s) has launch.appName and launch.label",
    (lng) => {
      const { appName, label } = launch(lng);
      expect(appName.trim()).not.toBe("");
      expect(label.trim()).not.toBe("");
    },
  );
});

describe("LaunchScreen", () => {
  it("shows the app name and the accessibility label in Italian", async () => {
    const { appName, label } = launch("it");
    await renderWithTheme(<LaunchScreen />);

    expect(screen.getByText(appName)).toBeOnTheScreen();
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  });

  it('follows the language: English strings after setLanguage("en")', async () => {
    await setLanguage("en");
    const { appName, label } = launch("en");
    await renderWithTheme(<LaunchScreen />);

    expect(screen.getByText(appName)).toBeOnTheScreen();
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
    expect(i18n.language).toBe("en");
  });

  it("renders in the dark scheme too", async () => {
    const { label } = launch("it");
    await renderWithTheme(<LaunchScreen />, "dark");

    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  });
});
