import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

export default function NotFound() {
  const { t } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes } = useTheme();

  const styles = StyleSheet.create({
    root: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.pageMarginMobile,
      gap: spacing.gutterMd,
      backgroundColor: colors.background,
    },
    title: { ...typography.headlineMd, color: colors.onBackground, textAlign: "center" },
    message: { ...typography.bodyLg, color: colors.onSurfaceVariant, textAlign: "center" },
    link: {
      minHeight: sizes.touchTarget,
      minWidth: sizes.touchTarget,
      justifyContent: "center",
    },
    linkText: { ...typography.labelLg, color: colors.primary },
  });

  return (
    <View style={styles.root}>
      <Text accessibilityRole="header" style={styles.title}>
        {t("notFound.title")}
      </Text>
      <Text style={styles.message}>{t("notFound.message")}</Text>
      <Link href="/" asChild>
        <Pressable accessibilityRole="link" style={styles.link}>
          <Text style={styles.linkText}>{t("notFound.home")}</Text>
        </Pressable>
      </Link>
    </View>
  );
}
