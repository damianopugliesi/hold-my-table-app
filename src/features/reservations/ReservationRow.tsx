import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { StatusChip } from "@/components/StatusChip";
import { Icon } from "@/components/Icon";
import { useAreas, useTables } from "@/features/floor/api";
import { i18n } from "@/i18n";
import { formatTime } from "@/i18n/format";
import { useTheme } from "@/theme";

import type { ReservationItem } from "./api";
import { isLate } from "./status";
import { tableLabel } from "@/features/today/dashboard";

type Props = {
  item: ReservationItem;
  /** The current time, for "In ritardo". */
  now: Date;
  /** IANA time zone of the restaurant. */
  timezone: string;
  testID?: string;
};

/** One reservation as a single pressable row: time, guest, party, table and status. */
export function ReservationRow({ item, now, timezone, testID }: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const router = useRouter();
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

  const styles = StyleSheet.create({
    row: {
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
  });

  return (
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
  );
}
