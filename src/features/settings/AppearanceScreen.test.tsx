/**
 * Task 05b-07: Aspetto screen (docs/tasks/05b-fixes-07-appearance-theme.md, ACs 1, 2, 5, 6; chapter
 * 05b Shared conventions: testIDs `appearance-screen`, `appearance-theme`, `settings-back`).
 *
 * Contract of `src/features/settings/AppearanceScreen.tsx` (named export `AppearanceScreen`, no
 * props; route `app/(app)/settings/appearance.tsx` renders it):
 *  - Root `testID="appearance-screen"`, a header (role header) named `settings:appearance.title`.
 *  - `BackButton` (testID `settings-back`, name `common:back`) to `/settings`.
 *  - A SegmentedControl (testID `appearance-theme`, label `settings:appearance.theme`) with three
 *    radios named `settings:appearance.options.{system,light,dark}`; the current preference is
 *    checked; choosing one applies at once (no save button) through `themePreference` and the
 *    ThemeProvider. No API call.
 * The web checks (aria-checked, reload, 375/1280) are in the e2e proposed in the task report.
 */
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import type { ComponentType } from "react";
import { Appearance, StyleSheet, Text } from "react-native";
import type { ColorSchemeName } from "react-native";

import { i18n } from "@/i18n";
import { sizes, useTheme } from "@/theme";
import { themePreference } from "@/theme/themePreference";
import { isDisabled } from "@/test/a11y";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { setWidth } from "@/test/viewport";

import { AppearanceScreen } from "./AppearanceScreen";

const t = (key: string) => String(i18n.t(key as never));
const option = (key: "system" | "light" | "dark") => t(`settings:appearance.options.${key}`);

function SchemeProbe() {
  const { scheme } = useTheme();
  return <Text testID="probe-scheme">{scheme}</Text>;
}

const WithProbe: ComponentType = function WithProbe() {
  return (
    <>
      <SchemeProbe />
      <AppearanceScreen />
    </>
  );
};

const routes = {
  index: pageStub("oggi"),
  "settings/index": pageStub("settings"),
  "settings/appearance": WithProbe,
};

type Listener = (p: { colorScheme: ColorSchemeName }) => void;
let listeners: Listener[];

const open = async (
  options: Parameters<typeof renderRoutesWithSession>[2] = {},
  url = "/settings/appearance",
) => {
  listeners = [];
  jest.spyOn(Appearance, "addChangeListener").mockImplementation((l) => {
    listeners.push(l as Listener);
    return { remove: () => (listeners = listeners.filter((x) => x !== l)) };
  });
  return renderRoutesWithSession(routes, url, options);
};

async function setSystem(next: "light" | "dark") {
  (Appearance.getColorScheme as jest.Mock).mockReturnValue(next);
  await act(async () => {
    listeners.forEach((l) => l({ colorScheme: next }));
  });
}

const radio = (key: "system" | "light" | "dark", checked?: boolean) =>
  screen.getByRole("radio", { name: option(key), ...(checked === undefined ? {} : { checked }) });

const scheme = () => screen.getByTestId("probe-scheme");

beforeEach(async () => {
  themePreference.set("system");
  await setWidth(375);
});

afterEach(() => {
  themePreference.set("system");
  jest.restoreAllMocks();
});

describe("AppearanceScreen", () => {
  it.each([375, 1280])("shows the title, the back button and three options at %i px", async (w) => {
    await setWidth(w);
    await open();
    expect(await screen.findByTestId("appearance-screen")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: t("settings:appearance.title") })).toBeOnTheScreen();
    expect(screen.getByTestId("settings-back")).toBeOnTheScreen();
    const group = screen.getByTestId("appearance-theme");
    expect(within(group).getAllByRole("radio")).toHaveLength(3);
    for (const key of ["system", "light", "dark"] as const) {
      expect(within(group).getByRole("radio", { name: option(key) })).toBeOnTheScreen();
    }
  });

  it("defaults to Sistema and follows the system scheme", async () => {
    await open({ scheme: "dark" });
    expect(radio("system", true)).toBeOnTheScreen();
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(1);
    expect(scheme()).toHaveTextContent("dark");
  });

  it("announces the checked option and moves the check with the choice", async () => {
    await open();
    await fireEvent.press(radio("dark"));
    expect(radio("dark", true)).toBeOnTheScreen();
    expect(radio("system", false)).toBeOnTheScreen();
    expect(radio("light", false)).toBeOnTheScreen();
  });

  it("Scuro switches the open screen at once, with no save step, and ignores the system", async () => {
    await open({ scheme: "light" });
    expect(scheme()).toHaveTextContent("light");
    await fireEvent.press(radio("dark"));
    expect(scheme()).toHaveTextContent("dark");
    expect(themePreference.get()).toBe("dark");
    // Only the back button is a button: no "save" or "apply" control.
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await setSystem("light");
    expect(scheme()).toHaveTextContent("dark");
  });

  it("Chiaro overrides a dark system and ignores later system changes", async () => {
    await open({ scheme: "dark" });
    await fireEvent.press(radio("light"));
    expect(scheme()).toHaveTextContent("light");
    expect(themePreference.get()).toBe("light");
    await setSystem("dark");
    expect(scheme()).toHaveTextContent("light");
  });

  it("Sistema follows the system again, live", async () => {
    await open({ scheme: "light" });
    await fireEvent.press(radio("dark"));
    await setSystem("light");
    expect(scheme()).toHaveTextContent("dark");
    await fireEvent.press(radio("system"));
    expect(scheme()).toHaveTextContent("light");
    expect(themePreference.get()).toBe("system");
    await setSystem("dark");
    expect(scheme()).toHaveTextContent("dark");
  });

  it("shows the stored preference as checked when it opens", async () => {
    themePreference.set("light");
    await open({ scheme: "dark" });
    expect(radio("light", true)).toBeOnTheScreen();
    expect(scheme()).toHaveTextContent("light");
  });

  it("every option has a 44 pt target", async () => {
    await open();
    for (const key of ["system", "light", "dark"] as const) {
      const style = StyleSheet.flatten(radio(key).props.style) as {
        height?: number;
        minHeight?: number;
      };
      expect(Math.max(style.height ?? 0, style.minHeight ?? 0)).toBeGreaterThanOrEqual(
        sizes.touchTarget,
      );
    }
  });

  it.each(["OWNER", "MANAGER", "STAFF"] as const)(
    "%s can change the theme (no read-only mode)",
    async (role) => {
      await open({ roles: role, scheme: "light" });
      expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
      for (const key of ["system", "light", "dark"] as const) {
        expect(isDisabled(radio(key))).toBe(false);
      }
      await fireEvent.press(radio("dark"));
      expect(scheme()).toHaveTextContent("dark");
    },
  );

  it("goes back to the index after arriving from it", async () => {
    await open({}, "/settings");
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    await act(async () => {
      router.push("/settings/appearance" as never);
    });
    await screen.findByTestId("appearance-screen");
    await fireEvent.press(screen.getByRole("button", { name: t("common:back") }));
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    expect(screen.queryByTestId("appearance-screen")).toBeNull();
  });

  it("opens /settings when the screen was opened directly by URL", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId("settings-back"));
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
  });
});
