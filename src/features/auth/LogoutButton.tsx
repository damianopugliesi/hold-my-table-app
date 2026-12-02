import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text } from "react-native";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { useLogout } from "./useLogout";

/** "Esci" button used by the sidebar footer and by the Account screen. */
export function LogoutButton() {
  const { t } = useTranslation("auth", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const { logout, isPending } = useLogout();

  const styles = StyleSheet.create({
    button: {
      minHeight: sizes.touchTarget,
      alignSelf: "flex-start",
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: isPending ? colors.outlineVariant : colors.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    text: {
      ...typography.labelLg,
      color: isPending ? colors.outline : colors.primary,
    },
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isPending, busy: isPending }}
      disabled={isPending}
      onPress={() => void logout()}
      style={styles.button}
    >
      <Text style={styles.text}>{t("logout.button")}</Text>
    </Pressable>
  );
}
