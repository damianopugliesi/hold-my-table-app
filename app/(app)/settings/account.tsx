import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";

import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { LogoutButton } from "@/features/auth/LogoutButton";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

export default function SettingsAccountRoute() {
  const { t } = useTranslation("settings", { i18n });
  const { colors, spacing } = useTheme();
  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    actions: {
      paddingHorizontal: spacing.pageMarginMobile,
      paddingBottom: spacing.pageMarginMobile,
    },
  });
  return (
    <View style={styles.root}>
      <PlaceholderScreen title={t("account.title")} />
      <View style={styles.actions}>
        <LogoutButton />
      </View>
    </View>
  );
}
