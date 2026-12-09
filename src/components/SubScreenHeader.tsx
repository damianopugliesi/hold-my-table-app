import type { Href } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/BackButton";
import { useTheme } from "@/theme";

type Props = {
  fallbackHref: Href;
  title: string;
  /** Optional node at the end of the row (e.g. an action button). */
  trailing?: ReactNode;
};

/** Sub-screen header: back arrow, title and optional trailing node on one row. */
export function SubScreenHeader({ fallbackHref, title, trailing }: Props) {
  const { colors, typography, spacing } = useTheme();

  const styles = StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: spacing.gutterSm },
    title: { ...typography.headlineSm, color: colors.onBackground, flex: 1, flexShrink: 1 },
  });

  return (
    <View testID="sub-screen-header" style={styles.row}>
      <BackButton fallbackHref={fallbackHref} />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {trailing}
    </View>
  );
}
