import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import type { TextStyle, ViewProps } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { StatusChip } from "@/components/StatusChip";
import { useAreas, useTables } from "@/features/floor/api";
import { tableLabel } from "@/features/today/dashboard";
import { i18n } from "@/i18n";
import { formatDate, formatTime } from "@/i18n/format";
import { useTheme } from "@/theme";

import type { ReservationItem } from "./api";
import { ReservationActions } from "./ReservationActions";
import { isLate, type ReservationAction } from "./status";

type Props = {
  item: ReservationItem;
  /** The current time, for "In ritardo". */
  now: Date;
  /** IANA time zone of the restaurant. */
  timezone: string;
  /** Rendered at the right end of the header row (the presentation's close button). */
  headerAction?: ReactNode;
  /** Called with `true` while an action confirmation is open (the screen ignores Esc then). */
  onConfirmingChange?: (open: boolean) => void;
};

/** Content of the reservation detail (no presentation): header, fields and notes. */
export function ReservationDetail({
  item,
  now,
  timezone,
  headerAction,
  onConfirmingChange,
}: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const areas = useAreas();
  const tables = useTables();
  const [done, setDone] = useState<ReservationAction | null>(null);

  const start = new Date(item.startAt);
  const table = tableLabel(item, tables.data ?? [], areas.data ?? []);
  const { phone, email } = item.guest;

  const styles = StyleSheet.create({
    root: { gap: spacing.gutterMd },
    headerRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.gutterSm },
    header: { flex: 1, gap: spacing.gutterSm },
    chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.gutterSm },
    code: { ...typography.monoMd, color: colors.onSurfaceVariant },
    name: { ...typography.headlineMd, color: colors.onSurface },
    rows: { gap: spacing.gutterXs },
    row: {
      minHeight: sizes.touchTarget,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterMd,
    },
    link: { borderRadius: radii.default },
    text: { ...typography.bodyLg, color: colors.onSurface, flexShrink: 1 },
    muted: { ...typography.bodyMd, color: colors.onSurfaceVariant, flexShrink: 1 },
    phone: { ...typography.monoMd, color: colors.primary, flexShrink: 1 },
    mail: { ...typography.bodyMd, color: colors.primary, flexShrink: 1 },
    note: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: spacing.gutterSm,
      padding: spacing.gutterMd,
      borderRadius: radii.default,
      borderWidth: 1,
    },
    guestNote: {
      backgroundColor: colors.statusPendingContainer,
      borderColor: colors.statusPending,
    },
    internalNote: {
      backgroundColor: colors.surfaceContainer,
      borderColor: colors.outlineVariant,
    },
    noteBody: { flexShrink: 1, gap: spacing.gutterXs },
    noteLabel: { ...typography.labelMd },
    noteText: { ...typography.bodyMd },
    actions: { gap: spacing.gutterSm },
    status: { ...typography.labelLg, color: colors.onSurfaceVariant },
  });

  const icon = (name: IconName, color: string = colors.onSurfaceVariant) => (
    <Icon name={name} color={color} />
  );

  const link = (scheme: "tel" | "mailto", value: string, name: IconName, textStyle: TextStyle) => {
    const href = `${scheme}:${value}`;
    // react-native-web renders `href` as an anchor; native has no `href`, `onPress` opens it.
    const webLink = { href } as unknown as ViewProps;
    return (
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL(href)}
        style={[styles.row, styles.link]}
        {...webLink}
      >
        {icon(name, colors.primary)}
        <Text style={textStyle}>{value}</Text>
      </Pressable>
    );
  };

  return (
    <View testID="reservation-detail" style={styles.root}>
      <View style={styles.headerRow}>
        <View style={styles.header}>
          <View style={styles.chips}>
            <StatusChip status={item.status} late={isLate(item, now)} />
            <Text selectable style={styles.code}>
              {item.code}
            </Text>
          </View>
          <Text accessibilityRole="header" style={styles.name}>
            {item.guest.fullName}
          </Text>
        </View>
        {headerAction}
      </View>

      <View style={styles.rows}>
        <View style={styles.row}>
          {icon("calendar_today")}
          <Text style={styles.text}>
            {`${formatDate(start, timezone)} · ${formatTime(start, timezone)}–${formatTime(new Date(item.endAt), timezone)}`}
          </Text>
        </View>
        <View style={styles.row}>
          {icon("group")}
          <Text style={styles.text}>{t("row.party", { count: item.partySize })}</Text>
        </View>
        {table ? (
          <View style={styles.row}>
            {icon("table_restaurant")}
            <Text style={styles.text}>{table}</Text>
          </View>
        ) : null}
        {phone ? link("tel", phone, "call", styles.phone) : null}
        {email ? link("mailto", email, "mail", styles.mail) : null}
        <View style={styles.row}>
          {icon("language")}
          <Text style={styles.muted}>{t(`source.${item.source}`)}</Text>
        </View>
      </View>

      {item.guestNotes ? (
        <View style={[styles.note, styles.guestNote]}>
          <Icon name="warning" color={colors.onStatusPendingContainer} />
          <View style={styles.noteBody}>
            <Text style={[styles.noteLabel, { color: colors.onStatusPendingContainer }]}>
              {t("detail.guestNote")}
            </Text>
            <Text style={[styles.noteText, { color: colors.onStatusPendingContainer }]}>
              {item.guestNotes}
            </Text>
          </View>
        </View>
      ) : null}
      {item.internalNotes ? (
        <View style={[styles.note, styles.internalNote]}>
          <Icon name="sticky_note_2" color={colors.onSurfaceVariant} />
          <View style={styles.noteBody}>
            <Text style={[styles.noteLabel, { color: colors.onSurfaceVariant }]}>
              {t("detail.internalNote")}
            </Text>
            <Text style={[styles.noteText, { color: colors.onSurface }]}>{item.internalNotes}</Text>
          </View>
        </View>
      ) : null}

      <View testID="reservation-detail-actions" style={styles.actions}>
        <ReservationActions
          reservation={item}
          onDone={setDone}
          onConfirmingChange={onConfirmingChange}
        />
      </View>
      {/* Always mounted so a screen reader announces the result when its text appears. */}
      <View testID="reservation-status" accessibilityLiveRegion="polite">
        {done === null ? null : <Text style={styles.status}>{t(`actions.${done}.done`)}</Text>}
      </View>
    </View>
  );
}
