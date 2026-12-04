import { Platform } from "react-native";

import type { IconName } from "./Icon";

export type NavItemKey = "today" | "floor" | "settings" | "onboarding";

export type NavItem = {
  key: NavItemKey;
  route: "/" | "/layout" | "/settings" | "/onboarding";
  // Namespace common
  labelKey: "nav.today" | "nav.floor" | "nav.settings" | "nav.onboarding";
  icon: IconName;
};

const PHASE_1_ITEMS: NavItem[] = [
  { key: "today", route: "/", labelKey: "nav.today", icon: "today" },
  { key: "floor", route: "/layout", labelKey: "nav.floor", icon: "table_restaurant" },
  { key: "settings", route: "/settings", labelKey: "nav.settings", icon: "settings" },
];

const ONBOARDING_ITEM: NavItem = {
  key: "onboarding",
  route: "/onboarding",
  labelKey: "nav.onboarding",
  icon: "checklist",
};

/** Phase 1 entries in order; Onboarding is appended only when requested. */
export function getNavItems(options: { showOnboarding?: boolean } = {}): NavItem[] {
  return options.showOnboarding ? [...PHASE_1_ITEMS, ONBOARDING_ITEM] : [...PHASE_1_ITEMS];
}

function stripTrailingSlash(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

/** '/' is active only on the root; other routes on the exact path and nested ones. */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
  const current = stripTrailingSlash(pathname);
  if (item.route === "/") return current === "/";
  return current === item.route || current.startsWith(`${item.route}/`);
}

/** Web only: react-native-web forwards `aria-current` to the DOM (ADR 008). */
export function webCurrent(active: boolean): { "aria-current"?: "page" } {
  return active && Platform.OS === "web" ? { "aria-current": "page" } : {};
}
