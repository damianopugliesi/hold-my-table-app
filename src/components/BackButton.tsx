import { router, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text } from "react-native";

import { Icon } from "@/components/Icon";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

type Props = {
  /** Where to go when there is no history (screen opened directly by URL). */
  fallbackHref: Href;
  label?: string;
};

/** Back control for sub-screens: history back, or replace with `fallbackHref` without history. */
export function BackButton({ fallbackHref, label }: Props) {
  const { t } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes } = useTheme();
  const name = label ?? t("back");

  const styles = StyleSheet.create({
    button: {
      minHeight: sizes.touchTarget,
      minWidth: sizes.touchTarget,
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterXs,
    },
    text: { ...typography.labelLg, color: colors.onSurface },
  });

  const onPress = () => {
    if (router.canGoBack()) router.back();
    else router.replace(fallbackHref);
  };

  return (
    <Pressable
      testID="settings-back"
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      style={styles.button}
    >
      <Icon name="arrow_back" color={colors.onSurface} />
      <Text style={styles.text}>{name}</Text>
    </Pressable>
  );
}
