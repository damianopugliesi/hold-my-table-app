import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/theme";

import { LogoutButton } from "./LogoutButton";
import { useMe } from "./useMe";

/** Sidebar footer: the signed-in e-mail (once known) and the logout button. */
export function AccountFooter() {
  const { colors, typography, spacing } = useTheme();
  const { data: me } = useMe();

  const styles = StyleSheet.create({
    footer: { gap: spacing.gutterSm },
    email: { ...typography.bodyMd, color: colors.onSurfaceVariant },
  });

  return (
    <View testID="account-footer" style={styles.footer}>
      {me ? (
        <Text
          testID="account-footer-email"
          numberOfLines={1}
          style={styles.email}
        >
          {me.email}
        </Text>
      ) : null}
      <LogoutButton />
    </View>
  );
}
