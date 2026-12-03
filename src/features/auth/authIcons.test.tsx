/**
 * Task 03-08: LoginScreen and RegisterScreen use the `Icon` wrapper (Material Symbols Outlined,
 * snake case names) instead of `MaterialIcons` (ADR 004 point 4, amended 2026-12-03).
 * Icons are hidden from assistive tech, so glyphs are found with includeHiddenElements.
 * Contract: brand mark `table_restaurant`; password toggle `visibility` while the password is
 * hidden and `visibility_off` while it is shown. Behaviour is covered by Login/RegisterScreen tests.
 * Note: `visibility` has a different code point in MaterialIcons (e8f4) and Material Symbols (e417).
 */
import fs from "fs";
import path from "path";

import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Text } from "react-native";

import { i18n } from "@/i18n";
import { mockRefreshSignedOut, sessionReady } from "@/test/sessionHandlers";

import AuthLayout from "../../../app/(auth)/_layout";
import LoginRoute from "../../../app/(auth)/login";
import RegisterRoute from "../../../app/(auth)/register";
import RootLayout from "../../../app/_layout";
import glyphMap from "../../assets/icons/materialSymbolsOutlined.glyphMap.json";

jest.mock("expo-font", () => ({
  ...jest.requireActual("expo-font"),
  useFonts: () => [true, null],
}));

const t = (key: string) => String((i18n.t as unknown as (k: string) => string)(`auth:${key}`));
const glyph = (name: string) => String.fromCodePoint((glyphMap as Record<string, number>)[name]);
const glyphs = (name: string) =>
  screen.queryAllByText(glyph(name), { includeHiddenElements: true });

const routes = {
  _layout: RootLayout,
  "(auth)/_layout": AuthLayout,
  "(auth)/login": LoginRoute,
  "(auth)/register": RegisterRoute,
  "(app)/_layout": () => <Text>app</Text>,
};

describe.each([
  ["login", "/login", "login.emailLabel"],
  ["register", "/register", "register.fullNameLabel"],
] as const)("%s icons", (screenName, url, readyLabel) => {
  async function open() {
    mockRefreshSignedOut();
    await renderRouter(routes, { initialUrl: url });
    await sessionReady();
    await screen.findByLabelText(t(readyLabel));
  }

  it("renders the Material Symbols brand mark", async () => {
    await open();
    expect(glyphs("table_restaurant")).toHaveLength(1);
  });

  it("renders the Material Symbols visibility glyphs and swaps them on toggle", async () => {
    await open();
    expect(glyphs("visibility")).toHaveLength(1);
    expect(glyphs("visibility_off")).toHaveLength(0);
    await fireEvent.press(
      screen.getByRole("button", { name: t(`${screenName}.showPassword`) }),
    );
    expect(glyphs("visibility_off")).toHaveLength(1);
    expect(glyphs("visibility")).toHaveLength(0);
  });
});

describe("auth sources", () => {
  it.each(["LoginScreen.tsx", "RegisterScreen.tsx"])("%s does not use MaterialIcons", (file) => {
    const source = fs.readFileSync(path.join(__dirname, file), "utf8");
    expect(source).not.toMatch(/MaterialIcons/);
  });

  it("no production file under src or app uses MaterialIcons", () => {
    const root = path.join(__dirname, "../../..");
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
          if (/MaterialIcons/.test(fs.readFileSync(full, "utf8"))) offenders.push(full);
        }
      }
    };
    walk(path.join(root, "src"));
    walk(path.join(root, "app"));
    expect(offenders).toEqual([]);
  });
});
