import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { StatusChip } from "@/components/StatusChip";
import { Icon } from "@/components/Icon";
import { useAreas, useTables } from "@/features/floor/api";
import { i18n } from "@/i18n";
import { formatTime } from "@/i18n/format";
import { useBreakpoint, useTheme } from "@/theme";

import { classifyActionFailure, type ActionFailure } from "./actionFailure";
import { useReservationAction, type ReservationItem } from "./api";
import { availableActions, isLate } from "./status";
import { tableLabel } from "./tableLabel";
import { useIsOnline } from "./useIsOnline";

type Props = {
  item: ReservationItem;
  /** The current time, for "In ritardo". */
  now: Date;
  /** IANA time zone of the restaurant. */
  timezone: string;
  testID?: string;
  /** Result of the quick "Arrivato" (from 1024 px), for the host's live region. */
  onQuickSeat?: (result: { ok: true } | { ok: false; failure: ActionFailure }) => void;
};

/** One reservation as a single pressable row: time, guest, party, table and status. */
export function ReservationRow({ item, now, timezone, testID, onQuickSeat }: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const online = useIsOnline();
  const expanded = useBreakpoint() === "expanded";
  const mutation = useReservationAction();
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const areas = useAreas();
  const tables = useTables();

  const late = isLate(item, now);
  const time = formatTime(new Date(item.startAt), timezone);
  const table = tableLabel(item, tables.data ?? [], areas.data ?? []);
  const note = item.guestNotes ? t("row.note", { text: item.guestNotes }) : null;
  const label = [
    time,
    item.guest.fullName,
    t(`status.${item.status}`),
    ...(late ? [t("late")] : []),
    ...(note ? [note] : []),
  ].join(", ");

  const canSeat = expanded && availableActions(item.status).includes("seat");
  const blocked = pending || !online;

  const seat = async () => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || !online) return;
    inFlight.current = true;
    setPending(true);
    try {
      await mutation.mutateAsync({ id: item.id, code: item.code, action: "seat" });
      onQuickSeat?.({ ok: true });
    } catch (error) {
      const failure = classifyActionFailure(error);
      if (failure.kind === "forbidden") void client.invalidateQueries({ queryKey: ["me"] });
      onQuickSeat?.({ ok: false, failure });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const styles = StyleSheet.create({
    wrap: { flexDirection: "row", alignItems: "stretch", gap: spacing.gutterSm },
    row: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: spacing.gutterSm2,
      minHeight: sizes.touchTarget,
      paddingVertical: spacing.gutterSm,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLow,
    },
    time: { ...typography.monoLg, color: colors.tertiary },
    main: { flexGrow: 1, flexShrink: 1, flexBasis: sizes.touchTarget * 3, gap: spacing.gutterXs },
    nameLine: { flexDirection: "row", alignItems: "center", gap: spacing.gutterSm },
    name: { ...typography.titleMd, color: colors.onSurface, flexShrink: 1 },
    detail: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    // One width for every row so the right edges align (from 1024 px).
    slot: { width: sizes.touchTarget * 3, justifyContent: "center" },
    quick: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: blocked ? colors.surfaceContainerHighest : colors.primary,
    },
    quickText: { ...typography.labelLg, color: blocked ? colors.outline : colors.onPrimary },
  });

  return (
    <View style={styles.wrap}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => router.push(`/reservations/${item.code}`)}
        style={styles.row}
      >
        <Text style={styles.time}>{time}</Text>
        <View style={styles.main}>
          <View style={styles.nameLine}>
            <Text style={styles.name}>{item.guest.fullName}</Text>
            {note ? (
              <View accessible accessibilityRole="image" accessibilityLabel={note}>
                <Icon name="sticky_note_2" size={sizes.iconSm} color={colors.onSurfaceVariant} />
              </View>
            ) : null}
          </View>
          <View style={styles.nameLine}>
            <Text style={styles.detail}>{t("row.party", { count: item.partySize })}</Text>
            {table ? <Text style={styles.detail}>{table}</Text> : null}
          </View>
        </View>
        <StatusChip status={item.status} late={late} />
      </Pressable>
      {expanded ? (
        <View testID={testID ? `${testID}-action-slot` : undefined} style={styles.slot}>
          {canSeat ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t("row.arrived")} ${item.guest.fullName}`}
              accessibilityState={{ disabled: blocked, busy: pending }}
              aria-disabled={blocked}
              disabled={blocked}
              onPress={() => void seat()}
              style={styles.quick}
            >
              <Text style={styles.quickText}>{t("row.arrived")}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
