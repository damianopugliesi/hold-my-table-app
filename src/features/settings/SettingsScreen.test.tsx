/**
 * Task 03-04: settings index (docs/tasks/03-setup-04-onboarding.md, design review B7: a list of
 * sections plus a stack, no top tab bar).
 *
 * Contract of `src/features/settings/SettingsScreen.tsx` (named export `SettingsScreen`, no props;
 * the route `app/(app)/settings/index.tsx` renders it):
 *  - Root `testID="settings-screen"`, a header (role header) with `settings:index.title`.
 *  - Exactly five rows, each an interactive element with role button whose accessible name is
 *    `settings:index.rows.<key>`: restaurant, rules, hours, floor, account,. Pressing a row
 *    pushes `/settings/restaurant`, `/settings/rules`, `/settings/hours`, `/layout`,
 *    `/settings/account`. No Widget or Notifiche row, no tab bar (role tablist), no API call.
 *
 * settings.json keys (it and en): index.title (exists), index.rows.{restaurant,rules,hours,floor,
 * account}.
 */
import { fireEvent, screen } from "@testing-library/react-native";

import { i18n } from "@/i18n";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { setWidth } from "@/test/viewport";

import { SettingsScreen } from "./SettingsScreen";

const t = (key: string) => String(i18n.t(key as never));

const ROWS = [
  ["restaurant", "/settings/restaurant", "Page restaurant"],
  ["rules", "/settings/rules", "Page rules"],
  ["hours", "/settings/hours", "Page hours"],
  ["floor", "/layout", "Page sala"],
  ["account", "/settings/account", "Page account"],
] as const;

const routes = {
  "settings/index": SettingsScreen,
  "settings/restaurant": pageStub("restaurant"),
  "settings/rules": pageStub("rules"),
  "settings/hours": pageStub("hours"),
  "settings/account": pageStub("account"),
  layout: pageStub("sala"),
};

const open = (options: Parameters<typeof renderRoutesWithSession>[2] = {}) =>
  renderRoutesWithSession(routes, "/settings", options);

describe("SettingsScreen", () => {
  it.each([375, 1280])(
    "lists the five sections as buttons with a name, at %i px",
    async (width) => {
      await setWidth(width);
      await open();
      expect(screen.getByTestId("settings-screen")).toBeOnTheScreen();
      expect(screen.getByRole("header", { name: t("settings:index.title") })).toBeOnTheScreen();
      const buttons = screen.getAllByRole("button");
      expect(buttons).toHaveLength(ROWS.length);
      for (const [key] of ROWS) {
        expect(
          screen.getByRole("button", { name: t(`settings:index.rows.${key}`) }),
        ).toBeOnTheScreen();
      }
    },
  );

  it("has no tab bar and no Widget or Notifiche section", async () => {
    await setWidth(375);
    await open();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(5);
  });

  it.each(ROWS)("the %s row opens %s", async (key, path, page) => {
    await setWidth(375);
    const { router } = await open();
    await fireEvent.press(screen.getByRole("button", { name: t(`settings:index.rows.${key}`) }));
    expect(await screen.findByText(page)).toBeOnTheScreen();
    expect(router.getPathname()).toBe(path);
  });

  it("renders in the dark scheme", async () => {
    await setWidth(375);
    await open({ scheme: "dark" });
    expect(screen.getByTestId("settings-screen")).toBeOnTheScreen();
  });

  it("is the same for every role (read-only screens live behind the rows)", async () => {
    await setWidth(375);
    await open({ roles: "STAFF" });
    expect(screen.getAllByRole("button")).toHaveLength(5);
  });
});
