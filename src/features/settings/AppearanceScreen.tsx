import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/BackButton";
import { SegmentedControl } from "@/components/SegmentedControl";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";
import { themePreference, type ThemePreference } from "@/theme/themePreference";

const VALUES: readonly ThemePreference[] = ["system", "light", "dark"];

/** Aspetto (task 05b-07): the device theme choice, applied at once, no save step, no API call. */
export function AppearanceScreen() {
  const { t } = useTranslation("settings", { i18n });
  const { colors, typography, spacing, sizes } = useTheme();
  const preference = useSyncExternalStore(
    themePreference.subscribe,
    themePreference.get,
    themePreference.get,
  );

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: {
      padding: spacing.pageMarginMobile,
      gap: spacing.gutterMd,
      width: "100%",
      maxWidth: sizes.compactContentMaxWidth,
      alignSelf: "center",
    },
    title: { ...typography.headlineMd, color: colors.onBackground },
  });

  return (
    <View testID="appearance-screen" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <BackButton fallbackHref="/settings" />
        <Text accessibilityRole="header" style={styles.title}>
          {t("appearance.title")}
        </Text>
        <SegmentedControl
          testID="appearance-theme"
          label={t("appearance.theme")}
          options={VALUES.map((value) => ({ value, label: t(`appearance.options.${value}`) }))}
          value={preference}
          onChange={themePreference.set}
        />
      </ScrollView>
    </View>
  );
}
