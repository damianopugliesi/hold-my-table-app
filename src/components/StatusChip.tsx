import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import type { components } from "@/api/schema";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

type Status = components["schemas"]["ReservationStatus"];

type Props = { status: Status; late?: boolean };

/** Reservation status pill (docs/design/tokens.md, "Status → chip mapping"). Not pressable. */
export function StatusChip({ status, late = false }: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { colors, typography, spacing, radii } = useTheme();

  const looks: Record<Status, { bg: string; fg: string; border?: string; strike?: boolean }> = {
    PENDING: {
      bg: colors.statusPendingContainer,
      fg: colors.onStatusPendingContainer,
      border: colors.statusPending,
    },
    AWAITING_CARD: { bg: "transparent", fg: colors.statusPending, border: colors.statusPending },
    CONFIRMED: {
      bg: colors.statusConfirmedContainer,
      fg: colors.onStatusConfirmedContainer,
      border: colors.statusConfirmed,
    },
    SEATED: {
      bg: colors.statusArrivedContainer,
      fg: colors.onStatusArrivedContainer,
      border: colors.statusArrived,
    },
    COMPLETED: { bg: colors.neutral30, fg: colors.neutral90 },
    NO_SHOW: {
      bg: colors.statusNoshowContainer,
      fg: colors.onStatusNoshowContainer,
      border: colors.statusNoshow,
    },
    CANCELLED_BY_GUEST: { bg: colors.neutral20, fg: colors.neutral80, strike: true },
    CANCELLED_BY_RESTAURANT: { bg: colors.neutral20, fg: colors.neutral80, strike: true },
    REJECTED: { bg: colors.neutral20, fg: colors.neutral80, strike: true },
    EXPIRED: { bg: "transparent", fg: colors.onSurfaceVariant, border: colors.outline },
  };
  const look = looks[status];

  const styles = StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: spacing.gutterXs, flexWrap: "wrap" },
    chip: {
      alignSelf: "flex-start",
      paddingHorizontal: spacing.gutterSm,
      paddingVertical: spacing.gutterXs,
      borderRadius: radii.full,
      backgroundColor: look.bg,
      borderWidth: look.border ? 1 : 0,
      borderColor: look.border ?? "transparent",
    },
    label: {
      ...typography.labelMd,
      color: look.fg,
      textDecorationLine: look.strike ? "line-through" : "none",
    },
    tag: {
      alignSelf: "flex-start",
      paddingHorizontal: spacing.gutterSm,
      paddingVertical: spacing.gutterXs,
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: colors.statusPending,
    },
    tagLabel: { ...typography.labelMd, color: colors.statusPending },
  });

  return (
    <View style={styles.row}>
      <View style={styles.chip}>
        <Text style={styles.label}>{t(`status.${status}`)}</Text>
      </View>
      {late ? (
        <View style={styles.tag}>
          <Text style={styles.tagLabel}>{t("late")}</Text>
        </View>
      ) : null}
    </View>
  );
}
