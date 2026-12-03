import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SegmentedControl } from "@/components/SegmentedControl";
import { ReservationRow } from "@/features/reservations/ReservationRow";
import { useIsOnline } from "@/features/reservations/useIsOnline";
import { traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { formatDate, formatTime } from "@/i18n/format";
import { useTheme } from "@/theme";

import { useTodayDashboard, type Dashboard } from "./api";
import { NO_SHIFT_VALUE, selectShift, shiftOptions, timeline } from "./dashboard";

const KPI_NAMES = ["reservations", "covers", "pending", "seated"] as const;
const hhmm = (time: string | null | undefined) => (time ?? "").slice(0, 5);

/** Oggi: shift selector, KPIs and timeline of today's service (spec 5). */
export function TodayScreen() {
  const { t } = useTranslation("today", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const online = useIsOnline();
  const router = useRouter();
  const { shift: shiftParam } = useLocalSearchParams<{ shift?: string }>();
  const dashboard = useTodayDashboard();

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: {
      width: "100%",
      maxWidth: sizes.contentMaxWidth,
      alignSelf: "center",
      padding: spacing.pageMarginMobile,
      gap: spacing.gutterMd,
    },
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: spacing.gutterSm,
    },
    date: { ...typography.headlineMd, color: colors.onSurface },
    updated: { ...typography.labelSm, color: colors.onSurfaceVariant },
    shiftsScroll: { flexGrow: 0 },
    kpis: { flexDirection: "row", flexWrap: "wrap", gap: spacing.gutterSm },
    kpi: {
      flexGrow: 1,
      flexBasis: sizes.touchTarget * 3,
      gap: spacing.gutterXs,
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLow,
    },
    kpiLabel: { ...typography.labelSm, color: colors.onSurfaceVariant },
    kpiValue: { ...typography.headlineMd, color: colors.onSurface },
    kpiPending: { color: colors.statusPending },
    kpiSeated: { color: colors.statusArrived },
    timelineHeader: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: spacing.gutterSm,
    },
    timelineTitle: { ...typography.headlineSm, color: colors.onSurface },
    range: { ...typography.monoSm, color: colors.onSurfaceVariant },
    list: { gap: spacing.gutterSm },
  });

  const data: Dashboard | undefined = dashboard.data;
  let body;
  if (data === undefined) {
    body = dashboard.isError ? (
      <ErrorState onRetry={() => void dashboard.refetch()} traceId={traceIdOf(dashboard.error)} />
    ) : (
      <LoadingState />
    );
  } else {
    const now = new Date();
    const options = shiftOptions(data);
    const selected = selectShift(data, shiftParam, now);
    if (options.length === 0 || selected === undefined) {
      body = <EmptyState title={t("empty.noShifts")} message={t("empty.noShiftsMessage")} />;
    } else {
      const value = selected.shiftId ?? NO_SHIFT_VALUE;
      const items = timeline(selected);
      const shiftName = selected.name ?? t("shift.none");
      const selector = (
        <SegmentedControl
          testID="today-shifts"
          label={t("shift.label")}
          value={value}
          options={options.map((o) => ({ value: o.value, label: o.shift.name ?? t("shift.none") }))}
          onChange={(next) => router.setParams({ shift: next })}
        />
      );
      body = (
        <>
          {options.length > 3 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.shiftsScroll}
              contentContainerStyle={{ minWidth: options.length * sizes.touchTarget * 3 }}
            >
              <View style={{ flex: 1 }}>{selector}</View>
            </ScrollView>
          ) : (
            selector
          )}
          <View style={styles.kpis}>
            {KPI_NAMES.map((name) => (
              <View key={name} testID={`today-kpi-${name}`} style={styles.kpi}>
                <Text style={styles.kpiLabel}>{t(`kpi.${name}`)}</Text>
                <Text
                  style={[
                    styles.kpiValue,
                    name === "pending" && styles.kpiPending,
                    name === "seated" && styles.kpiSeated,
                  ]}
                >
                  {selected[name]}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.timelineHeader}>
            <Text accessibilityRole="header" style={styles.timelineTitle}>
              {t("timeline.title", { shift: shiftName })}
            </Text>
            {selected.start ? (
              <Text style={styles.range}>
                {t("timeline.range", {
                  start: hhmm(selected.start),
                  last: hhmm(selected.lastSeating ?? selected.start),
                })}
              </Text>
            ) : null}
          </View>
          {items.length === 0 ? (
            <EmptyState title={t("empty.timeline")} />
          ) : (
            <View testID="today-timeline" style={styles.list}>
              {items.map((item) => (
                <ReservationRow
                  key={item.id}
                  testID={`today-row-${item.id}`}
                  item={item}
                  now={now}
                  timezone={data.timezone}
                />
              ))}
            </View>
          )}
        </>
      );
    }
  }

  return (
    <View testID="today-screen" style={styles.root}>
      <OfflineBanner offline={!online} />
      <ScrollView contentContainerStyle={styles.content}>
        {data === undefined ? null : (
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.date}>
              {formatDate(new Date(`${data.date}T12:00:00Z`), data.timezone)}
            </Text>
            <Text testID="today-updated-at" style={styles.updated}>
              {t("updatedAt", { time: formatTime(new Date(data.generatedAt), data.timezone) })}
            </Text>
          </View>
        )}
        {body}
      </ScrollView>
    </View>
  );
}
