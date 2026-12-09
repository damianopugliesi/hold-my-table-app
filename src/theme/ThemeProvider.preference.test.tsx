/**
 * Task 05b-07: ThemeProvider honours the stored preference (ACs 1, 2, 3 of
 * docs/tasks/05b-fixes-07-appearance-theme.md). The preference store is `themePreference` from
 * `./themePreference` (see themePreference.test.ts for its contract). The existing
 * ThemeProvider.test.tsx covers the "system" behaviour and must keep passing.
 *
 * AC 3 ("applied before the first paint"): Jest cannot see a paint. What it can prove is that the
 * very first render already has the stored scheme, i.e. no render with the system scheme comes
 * first. The real first paint is covered by the e2e proposed in the task report.
 */
import { act, render, screen } from "@testing-library/react-native";
import { Appearance, Text } from "react-native";
import type { ColorSchemeName } from "react-native";

import { colors, ThemeProvider, useTheme } from "./index";
import { themePreference } from "./themePreference";

type Listener = (p: { colorScheme: ColorSchemeName }) => void;

let scheme: ColorSchemeName;
let listeners: Listener[];

async function setSystemScheme(next: ColorSchemeName) {
  scheme = next;
  await act(async () => {
    listeners.forEach((l) => l({ colorScheme: next }));
  });
}

beforeEach(() => {
  listeners = [];
  scheme = "light";
  themePreference.set("system");
  jest.spyOn(Appearance, "getColorScheme").mockImplementation(() => scheme);
  jest.spyOn(Appearance, "addChangeListener").mockImplementation((l) => {
    listeners.push(l as Listener);
    return {
      remove: () => {
        listeners = listeners.filter((x) => x !== l);
      },
    };
  });
});

afterEach(() => {
  themePreference.set("system");
  jest.restoreAllMocks();
});

const seen: string[] = [];

function Probe() {
  const theme = useTheme();
  seen.push(theme.scheme);
  return (
    <>
      <Text testID="scheme">{theme.scheme}</Text>
      <Text testID="background">{theme.colors.background}</Text>
    </>
  );
}

const renderProbe = () =>
  render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );

beforeEach(() => {
  seen.length = 0;
});

describe("ThemeProvider with a stored preference", () => {
  it("follows the system by default (system dark)", async () => {
    scheme = "dark";
    await renderProbe();
    expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
  });

  it("dark overrides a light system and ignores later system changes", async () => {
    themePreference.set("dark");
    await renderProbe();
    expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
    expect(screen.getByTestId("background")).toHaveTextContent(colors.dark.background);
    await setSystemScheme("dark");
    await setSystemScheme("light");
    expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
  });

  it("light overrides a dark system and ignores later system changes", async () => {
    scheme = "dark";
    themePreference.set("light");
    await renderProbe();
    expect(screen.getByTestId("scheme")).toHaveTextContent("light");
    expect(screen.getByTestId("background")).toHaveTextContent(colors.light.background);
    await setSystemScheme("light");
    await setSystemScheme("dark");
    expect(screen.getByTestId("scheme")).toHaveTextContent("light");
  });

  it("switches at once when the preference changes while mounted", async () => {
    await renderProbe();
    expect(screen.getByTestId("scheme")).toHaveTextContent("light");
    await act(async () => themePreference.set("dark"));
    expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
    await act(async () => themePreference.set("light"));
    expect(screen.getByTestId("scheme")).toHaveTextContent("light");
  });

  it("going back to system follows the current system scheme, and stays live", async () => {
    themePreference.set("dark");
    await renderProbe();
    await setSystemScheme("light"); // ignored while dark
    expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
    await act(async () => themePreference.set("system"));
    expect(screen.getByTestId("scheme")).toHaveTextContent("light");
    await setSystemScheme("dark");
    expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
  });

  it("never renders the system scheme first when a preference is already stored (no flash)", async () => {
    scheme = "light";
    themePreference.set("dark");
    await renderProbe();
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(["dark"]));
  });
});
