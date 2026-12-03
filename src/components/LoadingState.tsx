import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

const BLOCKS = [1, 2, 3] as const;

/** Skeleton placeholder announced as "loading"; the pulse stops under reduced motion. */
export function LoadingState() {
  const { t } = useTranslation("common", { i18n });
  const { colors, spacing, radii, sizes, motion } = useTheme();
  const [reduceMotion, setReduceMotion] = useState(false);
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.5,
          duration: motion.surfaceEnter.duration * 4,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: motion.surfaceEnter.duration * 4,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, opacity, motion]);

  const styles = StyleSheet.create({
    root: { padding: spacing.pageMarginMobile, gap: spacing.gutterSm2 },
    block: {
      height: sizes.touchTarget,
      borderRadius: radii.default,
      backgroundColor: colors.surfaceContainerHigh,
    },
  });

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("state.loading")}
      style={styles.root}
    >
      {BLOCKS.map((n) => (
        <Animated.View key={n} testID="loading-skeleton" style={[styles.block, { opacity }]} />
      ))}
    </View>
  );
}
