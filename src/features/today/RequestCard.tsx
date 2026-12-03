import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionConfirmSheet } from "@/features/reservations/ActionConfirmSheet";
import type { ReservationItem } from "@/features/reservations/api";
import type { ReservationAction } from "@/features/reservations/status";
import { useIsOnline } from "@/features/reservations/useIsOnline";
import { i18n } from "@/i18n";
import { formatTime } from "@/i18n/format";
import { useTheme } from "@/theme";

type RequestAction = Extract<ReservationAction, "confirm" | "reject">;

type Props = {
  item: ReservationItem;
  /** IANA time zone of the restaurant. */
  timezone: string;
  /** Called once after a successful confirm / reject. */
  onDone?: (action: ReservationAction) => void;
  /**
   * When given, the host owns the confirmation sheet and `onDone` is not used: the card leaves
   * the list as soon as the optimistic update lands, and a sheet mounted here would go with it
   * before the answer.
   */
  onRequest?: (item: ReservationItem, action: RequestAction) => void;
};

/** One "Da confermare" card: guest, party and time, Conferma / Rifiuta, and the body that opens the detail. */
export function RequestCard({ item, timezone, onDone, onRequest }: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const router = useRouter();
  const online = useIsOnline();
  const [confirming, setConfirming] = useState<RequestAction | null>(null);

  const name = item.guest.fullName;
  const time = formatTime(new Date(item.startAt), timezone);

  const open = (action: RequestAction) => {
    if (!online) return;
    if (onRequest) onRequest(item, action);
    else setConfirming(action);
  };

  const styles = StyleSheet.create({
    card: {
      gap: spacing.gutterSm,
      padding: spacing.gutterSm,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainer,
    },
    body: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm,
      minHeight: sizes.touchTarget,
    },
    time: { ...typography.monoLg, color: colors.tertiary },
    text: { flexShrink: 1, gap: spacing.gutterXs },
    name: { ...typography.titleMd, color: colors.onSurface },
    party: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    footer: { flexDirection: "row", gap: spacing.gutterSm },
    button: {
      flex: 1,
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      alignItems: "center",
      justifyContent: "center",
    },
    reject: {
      backgroundColor: colors.surfaceContainerHigh,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
    },
    confirm: { backgroundColor: colors.primary },
    blocked: {
      backgroundColor: colors.surfaceContainerHighest,
      borderColor: colors.outlineVariant,
    },
    label: { ...typography.labelLg },
  });

  const button = (action: RequestAction) => {
    const text = t(`actions.${action}.label`);
    const look = action === "confirm" ? styles.confirm : styles.reject;
    const color = !online
      ? colors.outline
      : action === "confirm"
        ? colors.onPrimary
        : colors.onSurface;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${text} ${name}`}
        accessibilityState={{ disabled: !online }}
        aria-disabled={!online}
        disabled={!online}
        onPress={() => open(action)}
        style={[styles.button, look, online ? null : styles.blocked]}
      >
        <Text style={[styles.label, { color }]}>{text}</Text>
      </Pressable>
    );
  };

  return (
    <View testID={`today-request-${item.id}`} style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${time}, ${name}, ${t("row.party", { count: item.partySize })}`}
        onPress={() => router.push(`/reservations/${item.code}`)}
        style={styles.body}
      >
        <Text style={styles.time}>{time}</Text>
        <View style={styles.text}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.party}>{t("row.party", { count: item.partySize })}</Text>
        </View>
      </Pressable>
      <View style={styles.footer}>
        {button("reject")}
        {button("confirm")}
      </View>
      {confirming === null ? null : (
        <ActionConfirmSheet
          reservation={item}
          action={confirming}
          onDone={(completed) => {
            setConfirming(null);
            if (completed) onDone?.(confirming);
          }}
        />
      )}
    </View>
  );
}
