/**
 * Task 01-06. Assumed API of './navItems':
 *
 *   type NavItemKey = 'today' | 'floor' | 'settings' | 'onboarding'
 *   type NavItem = {
 *     key: NavItemKey
 *     route: '/' | '/layout' | '/settings' | '/onboarding'
 *     labelKey: 'nav.today' | 'nav.floor' | 'nav.settings' | 'nav.onboarding'   // namespace common
 *     icon: keyof typeof MaterialIcons.glyphMap                                 // a valid glyph
 *   }
 *   getNavItems(options?: { showOnboarding?: boolean }): NavItem[]
 *     phase 1 entries in order: today '/', floor '/layout', settings '/settings';
 *     the onboarding entry '/onboarding' is appended only when showOnboarding is true.
 *   isNavItemActive(item: NavItem, pathname: string): boolean
 *     '/' is active only for the exact pathname '/'; any other route is active for the exact
 *     pathname and for nested ones ('/settings/rules'), but not for look-alike prefixes
 *     ('/settingsfoo'). A trailing slash is ignored.
 */
import fs from "node:fs";
import path from "node:path";

import { Platform } from "react-native";

import { i18n } from "@/i18n";

import glyphMap from "../assets/icons/materialSymbolsOutlined.glyphMap.json";
import { getNavItems, isNavItemActive, webCurrent } from "./navItems";

describe("getNavItems", () => {
  it("returns Oggi, Sala, Impostazioni in order with their routes", () => {
    const items = getNavItems();
    expect(items.map((i) => i.key)).toEqual(["today", "floor", "settings"]);
    expect(items.map((i) => i.route)).toEqual(["/", "/layout", "/settings"]);
    expect(items.map((i) => i.labelKey)).toEqual(["nav.today", "nav.floor", "nav.settings"]);
  });

  it("labels resolve from the common namespace", () => {
    expect(
      getNavItems()
        .map((i) => i.labelKey)
        .map((k) => i18n.t(k as never)),
    ).toEqual(["Oggi", "Sala", "Impostazioni"]);
  });

  it("adds Onboarding last only when showOnboarding is true", () => {
    expect(getNavItems({ showOnboarding: false }).map((i) => i.key)).toEqual([
      "today",
      "floor",
      "settings",
    ]);
    const items = getNavItems({ showOnboarding: true });
    expect(items.map((i) => i.key)).toEqual(["today", "floor", "settings", "onboarding"]);
    expect(items[3].route).toBe("/onboarding");
    expect(items[3].labelKey).toBe("nav.onboarding");
  });

  it("has no Prenotazioni or Calendario entry", () => {
    const keys = getNavItems({ showOnboarding: true }).map((i) => `${i.key}${i.route}`);
    expect(keys.join()).not.toMatch(/reservation|calendar|prenotaz|calendario/i);
  });

  it("gives every entry a glyph of the Material Symbols Outlined map", () => {
    for (const item of getNavItems({ showOnboarding: true })) {
      expect(Object.keys(glyphMap)).toContain(item.icon);
    }
  });

  it("uses the Material Symbols (snake case) names", () => {
    expect(getNavItems({ showOnboarding: true }).map((i) => i.icon)).toEqual([
      "today",
      "table_restaurant",
      "settings",
      "checklist",
    ]);
  });
});

describe("shell sources", () => {
  // ADR 004 point 4 (amended 2026-12-03): no MaterialIcons left in the shell.
  it.each(["navItems.ts", "TabBar.tsx", "Sidebar.tsx"])("%s does not use MaterialIcons", (file) => {
    const source = fs.readFileSync(path.join(__dirname, file), "utf8");
    expect(source).not.toMatch(/MaterialIcons/);
  });

  it.each(["TabBar.tsx", "Sidebar.tsx"])("%s renders the Icon wrapper", (file) => {
    const source = fs.readFileSync(path.join(__dirname, file), "utf8");
    expect(source).toMatch(/from ['"]\.\/Icon['"]/);
  });
});

describe("isNavItemActive", () => {
  const [today, floor, settings] = getNavItems();

  it("matches the exact route", () => {
    expect(isNavItemActive(floor, "/layout")).toBe(true);
    expect(isNavItemActive(settings, "/settings")).toBe(true);
  });

  it("matches nested routes", () => {
    expect(isNavItemActive(settings, "/settings/rules")).toBe(true);
    expect(isNavItemActive(floor, "/layout/tables/3")).toBe(true);
  });

  it("keeps Oggi active only on the root", () => {
    expect(isNavItemActive(today, "/")).toBe(true);
    expect(isNavItemActive(today, "/settings")).toBe(false);
    expect(isNavItemActive(today, "/layout")).toBe(false);
  });

  it("does not match look-alike prefixes or other entries", () => {
    expect(isNavItemActive(settings, "/settingsfoo")).toBe(false);
    expect(isNavItemActive(settings, "/layout")).toBe(false);
  });

  it("ignores a trailing slash", () => {
    expect(isNavItemActive(settings, "/settings/")).toBe(true);
  });
});

describe("webCurrent", () => {
  // ADR 008: typed web aria props, `aria-current="page"` only for the active entry, web only.
  afterEach(() => jest.restoreAllMocks());

  it("on web returns aria-current=page when active", () => {
    jest.replaceProperty(Platform, "OS", "web");
    expect(webCurrent(true)).toEqual({ "aria-current": "page" });
  });

  it("on web returns no props when not active", () => {
    jest.replaceProperty(Platform, "OS", "web");
    expect(webCurrent(false)).toEqual({});
  });

  it.each(["ios", "android"] as const)("on %s returns nothing even when active", (os) => {
    jest.replaceProperty(Platform, "OS", os);
    expect(webCurrent(true)).toEqual({});
    expect(webCurrent(false)).toEqual({});
  });
});
