import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

type RowKey = "restaurant" | "rules" | "hours" | "floor" | "appearance" | "account";

const ROWS: readonly { key: RowKey; icon: IconName; href: string }[] = [
  { key: "restaurant", icon: "storefront", href: "/settings/restaurant" },
  { key: "rules", icon: "tune", href: "/settings/rules" },
  { key: "hours", icon: "schedule", href: "/settings/hours" },
  { key: "floor", icon: "table_restaurant", href: "/layout" },
  { key: "appearance", icon: "contrast", href: "/settings/appearance" },
  { key: "account", icon: "person", href: "/settings/account" },
];

/** Settings index: a list of sections, each pushing its own screen (design review B7, no tab bar). */
export function SettingsScreen() {
  const { t } = useTranslation("settings", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.pageMarginMobile, gap: spacing.gutterMd },
    title: { ...typography.headlineMd, color: colors.onBackground },
    list: {
      borderRadius: radii.lg,
      backgroundColor: colors.surfaceContainerLowest,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      overflow: "hidden",
    },
    row: {
      minHeight: sizes.touchTarget,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterMd,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm2,
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.outlineVariant },
    label: { ...typography.bodyLg, color: colors.onSurface, flex: 1 },
  });

  return (
    <View testID="settings-screen" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("index.title")}
        </Text>
        <View style={styles.list}>
          {ROWS.map((row, index) => (
            <Pressable
              key={row.key}
              accessibilityRole="button"
              accessibilityLabel={t(`index.rows.${row.key}`)}
              // Typed routes are not generated yet (same cast as AppShell).
              onPress={() => router.push(row.href as never)}
              style={[styles.row, index > 0 && styles.divider]}
            >
              <Icon name={row.icon} color={colors.primary} />
              <Text style={styles.label}>{t(`index.rows.${row.key}`)}</Text>
              <Icon name="chevron_right" color={colors.onSurfaceVariant} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
