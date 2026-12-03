import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { i18n } from "@/i18n";
import { formatTime } from "@/i18n/format";
import { useTheme } from "@/theme";

import type { CounterOccupancy } from "./dashboard";

type Props = {
  lines: CounterOccupancy[];
  /** IANA time zone of the restaurant. */
  timezone: string;
};

/**
 * Occupancy of the omakase counter, one text line per seating ("Bancone omakase · 19:00 · 8/10
 * posti"). Not pressable: the design chevron has no destination in v1. The numbers are text, so
 * the meaning does not rest on colour (M19).
 */
export function CounterCard({ lines, timezone }: Props) {
  const { t } = useTranslation("today", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();

  if (lines.length === 0) return null;

  const styles = StyleSheet.create({
    card: {
      gap: spacing.gutterSm,
      padding: spacing.gutterMd,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLow,
    },
    line: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm,
      minHeight: sizes.touchTarget,
    },
    text: { ...typography.titleMd, color: colors.onSurface, flexShrink: 1 },
  });

  return (
    <View testID="today-counter" style={styles.card}>
      {lines.map((line, index) => (
        <View
          key={`${line.areaName}-${line.time ?? "none"}-${index}`}
          testID={`today-counter-line-${index}`}
          style={styles.line}
        >
          <Icon name="countertops" size={sizes.iconMd} color={colors.tertiary} />
          <Text style={styles.text}>
            {line.time === null
              ? t("counter.lineNoTime", {
                  area: line.areaName,
                  seats: line.seats,
                  max: line.maxSeats,
                })
              : t("counter.line", {
                  area: line.areaName,
                  time: formatTime(new Date(line.time), timezone),
                  seats: line.seats,
                  max: line.maxSeats,
                })}
          </Text>
        </View>
      ))}
    </View>
  );
}
