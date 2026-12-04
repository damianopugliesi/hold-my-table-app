import { useContext } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { Icon } from "./Icon";
import { isNavItemActive, webCurrent } from "./navItems";
import type { NavItem } from "./navItems";

type Props = {
  items: NavItem[];
  pathname: string;
  onNavigate: (route: string) => void;
};

/** Bottom tab bar of the compact layout; honours the bottom safe-area inset when a provider exists. */
export function TabBar({ items, pathname, onNavigate }: Props) {
  const { t } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes } = useTheme();
  const insets = useContext(SafeAreaInsetsContext);

  const styles = StyleSheet.create({
    bar: {
      flexDirection: "row",
      backgroundColor: colors.surfaceContainerLowest,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.outlineVariant,
      paddingTop: spacing.gutterXs,
      paddingBottom: Math.max(spacing.gutterXs, insets?.bottom ?? 0),
    },
    tab: {
      flex: 1,
      minHeight: sizes.touchTarget,
      minWidth: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.gutterXs,
    },
    label: { ...typography.labelSm },
  });

  return (
    <View testID="tab-bar" accessibilityRole="tablist" style={styles.bar}>
      {items.map((item) => {
        const active = isNavItemActive(item, pathname);
        const color = active ? colors.primary : colors.onSurfaceVariant;
        const label = t(item.labelKey);
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            {...webCurrent(active)}
            onPress={() => onNavigate(item.route)}
            style={styles.tab}
          >
            <Icon name={item.icon} size={sizes.iconMd} color={color} />
            <Text style={[styles.label, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
