/**
 * Task 01-02. Assumed public API, imported from './index':
 *
 *   <ThemeProvider>{children}</ThemeProvider>   no required props; follows the system colour
 *                                               scheme (React Native useColorScheme / Appearance).
 *                                               A null/unspecified system scheme falls back to light.
 *   useTheme(): Theme = {
 *     scheme: 'light' | 'dark';
 *     colors: ColorTokens (colors.light or colors.dark);
 *     typography, spacing, sizes, radii, motion   // same objects as exported by tokens.ts
 *   }
 *   Must be called inside ThemeProvider. The theme re-renders consumers when the system scheme
 *   changes at run time (Appearance change listener).
 *
 * The system scheme is simulated by spying on Appearance.getColorScheme and capturing the
 * listener registered through Appearance.addChangeListener.
 */
import { act, render, screen } from "@testing-library/react-native";
import { Appearance, Text } from "react-native";
import type { ColorSchemeName } from "react-native";

import { colors, radii, spacing, ThemeProvider, typography, useTheme } from "./index";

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
  jest.restoreAllMocks();
});

function Probe() {
  const theme = useTheme();
  return (
    <>
      <Text testID="scheme">{theme.scheme}</Text>
      <Text testID="background">{theme.colors.background}</Text>
      <Text testID="primary">{theme.colors.primary}</Text>
      <Text testID="scrim">{theme.colors.scrim}</Text>
    </>
  );
}

async function renderProbe() {
  return await render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
}

describe("ThemeProvider / useTheme", () => {
  it("returns the dark palette when the system scheme is dark", async () => {
    scheme = "dark";
    await renderProbe();
    expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
    expect(screen.getByTestId("background")).toHaveTextContent("#121316");
    expect(screen.getByTestId("primary")).toHaveTextContent("#ACCBE0");
    expect(screen.getByTestId("scrim")).toHaveTextContent("#090A0DCC");
  });

  it("returns the light palette when the system scheme is light", async () => {
    scheme = "light";
    await renderProbe();
    expect(screen.getByTestId("scheme")).toHaveTextContent("light");
    expect(screen.getByTestId("background")).toHaveTextContent("#FAF9FA");
    expect(screen.getByTestId("primary")).toHaveTextContent("#203E4F");
    expect(screen.getByTestId("scrim")).toHaveTextContent("#FFFFFFCC");
  });

  it("falls back to light when the system scheme is unknown", async () => {
    scheme = "unspecified" as ColorSchemeName;
    await renderProbe();
    expect(screen.getByTestId("scheme")).toHaveTextContent("light");
    expect(screen.getByTestId("background")).toHaveTextContent("#FAF9FA");
  });

  it("updates when the system scheme changes at run time (light -> dark -> light)", async () => {
    scheme = "light";
    await renderProbe();
    expect(screen.getByTestId("background")).toHaveTextContent("#FAF9FA");

    await setSystemScheme("dark");
    expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
    expect(screen.getByTestId("background")).toHaveTextContent("#121316");

    await setSystemScheme("light");
    expect(screen.getByTestId("scheme")).toHaveTextContent("light");
    expect(screen.getByTestId("background")).toHaveTextContent("#FAF9FA");
  });

  it("exposes the same palette objects as the tokens", async () => {
    scheme = "dark";
    function Capture() {
      const theme = useTheme();
      return <Text testID="theme">{JSON.stringify(theme)}</Text>;
    }
    await render(
      <ThemeProvider>
        <Capture />
      </ThemeProvider>,
    );
    const theme = JSON.parse(screen.getByTestId("theme").props.children as string);
    expect(theme.colors).toEqual(colors.dark);
    expect(theme.typography).toEqual(typography);
    expect(theme.spacing).toEqual(spacing);
    expect(theme.radii).toEqual(radii);
    expect(theme.sizes.touchTarget).toBeGreaterThanOrEqual(44);
    expect(theme.motion.stateChange.duration).toBe(100);
  });

  it("renders its children", async () => {
    await render(
      <ThemeProvider>
        <Text>hello</Text>
      </ThemeProvider>,
    );
    expect(screen.getByText("hello")).toBeOnTheScreen();
  });
});
