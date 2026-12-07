import type { ReactNode } from "react";
import { router, usePathname } from "expo-router";
import { StyleSheet, View } from "react-native";

import { useBreakpoint, useTheme } from "@/theme";

import { getNavItems } from "./navItems";
import { requestNavigation } from "./navigationGuard";
import { Sidebar } from "./Sidebar";
import { TabBar } from "./TabBar";

type Props = {
  children: ReactNode;
  showOnboarding?: boolean;
  /** Forwarded to the sidebar footer (expanded layout only). */
  sidebarFooter?: ReactNode;
};

/** Responsive shell: bottom tab bar below 1024 px, left sidebar from 1024 px. */
export function AppShell({ children, showOnboarding = false, sidebarFooter }: Props) {
  const breakpoint = useBreakpoint();
  const pathname = usePathname();
  const { colors, sizes } = useTheme();
  const items = getNavItems({ showOnboarding });
  const expanded = breakpoint === "expanded";

  const styles = StyleSheet.create({
    root: {
      flex: 1,
      flexDirection: expanded ? "row" : "column",
      backgroundColor: colors.background,
    },
    content: { flex: 1 },
    contentCompact: {
      width: "100%",
      maxWidth: sizes.compactContentMaxWidth,
      alignSelf: "center",
    },
  });

  // The cast goes away when Expo Router typed routes are generated (typedRoutes is not enabled yet).
  const navigate = (route: string) =>
    requestNavigation(route, () => router.navigate(route as never));

  return (
    <View style={styles.root}>
      {expanded ? (
        <Sidebar items={items} pathname={pathname} onNavigate={navigate} footer={sidebarFooter} />
      ) : null}
      <View testID="app-shell-content" style={[styles.content, !expanded && styles.contentCompact]}>
        {children}
      </View>
      {expanded ? null : <TabBar items={items} pathname={pathname} onNavigate={navigate} />}
    </View>
  );
}
