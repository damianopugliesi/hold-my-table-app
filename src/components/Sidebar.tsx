import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { PressableProps } from "react-native";
import { useTranslation } from "react-i18next";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { Icon } from "./Icon";
import { isNavItemActive } from "./navItems";
import type { NavItem } from "./navItems";

/** Web only: react-native-web forwards `aria-current` to the DOM (ADR 008). */
const webCurrent = (active: boolean) =>
  (active ? { "aria-current": "page" } : {}) as PressableProps;

type Props = {
  items: NavItem[];
  pathname: string;
  onNavigate: (route: string) => void;
  /** Slot at the bottom for user and logout (chapter 02). */
  footer?: ReactNode;
};

/** Left sidebar of the expanded layout. */
export function Sidebar({ items, pathname, onNavigate, footer }: Props) {
  const { t } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();

  const styles = StyleSheet.create({
    root: {
      width: sizes.sidebarWidth,
      backgroundColor: colors.surfaceContainerLowest,
      borderRightWidth: StyleSheet.hairlineWidth,
      borderRightColor: colors.outlineVariant,
      padding: spacing.gutterMd,
      justifyContent: "space-between",
    },
    list: { gap: spacing.gutterXs },
    item: {
      minHeight: sizes.touchTarget,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm2,
      paddingHorizontal: spacing.gutterSm2,
      borderRadius: radii.default,
    },
    itemActive: { backgroundColor: colors.secondaryContainer },
    label: { ...typography.labelLg },
    footer: { paddingTop: spacing.gutterMd },
  });

  return (
    <View testID="sidebar" accessibilityRole="navigation" style={styles.root}>
      <View style={styles.list}>
        {items.map((item) => {
          const active = isNavItemActive(item, pathname);
          const color = active ? colors.onSecondaryContainer : colors.onSurfaceVariant;
          const label = t(item.labelKey);
          return (
            <Pressable
              key={item.key}
              accessibilityRole="link"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              {...(Platform.OS === "web" ? webCurrent(active) : null)}
              onPress={() => onNavigate(item.route)}
              style={[styles.item, active && styles.itemActive]}
            >
              <Icon name={item.icon} size={sizes.iconMd} color={color} />
              <Text style={[styles.label, { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}
