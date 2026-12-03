import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/theme";

type Props = {
  title: string;
  message?: string;
  icon?: ReactNode;
  action?: { label: string; onPress: () => void };
};

/** Empty list/screen: optional icon, title, message and action. Strings come from the caller. */
export function EmptyState({ title, message, icon, action }: Props) {
  const { colors, typography, spacing, sizes, radii } = useTheme();

  const styles = StyleSheet.create({
    root: { alignItems: "center", padding: spacing.pageMarginMobile, gap: spacing.gutterSm2 },
    title: { ...typography.headlineSm, color: colors.onSurface, textAlign: "center" },
    message: { ...typography.bodyMd, color: colors.onSurfaceVariant, textAlign: "center" },
    button: {
      minHeight: sizes.touchTarget,
      minWidth: sizes.touchTarget,
      paddingHorizontal: spacing.gutterLg,
      borderRadius: radii.default,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    buttonText: { ...typography.labelLg, color: colors.onPrimary },
  });

  return (
    <View style={styles.root}>
      {icon ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {icon}
        </View>
      ) : null}
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={styles.button}
        >
          <Text style={styles.buttonText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
