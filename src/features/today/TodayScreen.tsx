import { useLocalSearchParams, useRouter } from "expo-router";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Icon } from "@/components/Icon";
import { ActionConfirmSheet } from "@/features/reservations/ActionConfirmSheet";
import type { ActionFailure } from "@/features/reservations/actionFailure";
import type { ReservationItem } from "@/features/reservations/api";
import type { ReservationAction } from "@/features/reservations/status";
import { useAreas, useTables } from "@/features/floor/api";
import { ReservationRow } from "@/features/reservations/ReservationRow";
import { useIsOnline } from "@/features/reservations/useIsOnline";
import { traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { formatDate, formatTime } from "@/i18n/format";
import { useBreakpoint, useTheme } from "@/theme";

import { useTodayDashboard, type Dashboard } from "./api";
import { CounterCard } from "./CounterCard";
import {
  NO_SHIFT_VALUE,
  counterOccupancy,
  pendingRequests,
  selectShift,
  shiftOptions,
  timeline,
} from "./dashboard";
import { RequestCard } from "./RequestCard";

const KPI_NAMES = ["reservations", "covers", "pending", "seated"] as const;
const hhmm = (time: string | null | undefined) => (time ?? "").slice(0, 5);

/** Oggi: shift selector, KPIs and timeline of today's service (spec 5). */
export function TodayScreen() {
  const { t } = useTranslation("today", { i18n });
  const { t: tr } = useTranslation("reservations", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const online = useIsOnline();
  const insets = useContext(SafeAreaInsetsContext);
  const router = useRouter();
  const { shift: shiftParam } = useLocalSearchParams<{ shift?: string }>();
  const dashboard = useTodayDashboard();
  const expanded = useBreakpoint() === "expanded";
  const areas = useAreas();
  const tables = useTables();
  const [confirming, setConfirming] = useState<{
    item: ReservationItem;
    action: ReservationAction;
  } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);

  const announce = (text: string, isError = false) => {
    setStatus(text);
    setStatusIsError(isError);
  };
  const failureText = (failure: ActionFailure): string => {
    switch (failure.kind) {
      case "offline":
        return tc("state.offline");
      case "conflict":
        return tr("errors.INVALID_STATE_TRANSITION");
      case "forbidden":
        return tc("errors.FORBIDDEN");
      case "notFound":
        return tc("errors.NOT_FOUND");
      default:
        return tc("errors.generic");
    }
  };

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: {
      width: "100%",
      maxWidth: sizes.contentMaxWidth,
      alignSelf: "center",
      padding: spacing.pageMarginMobile,
      gap: spacing.gutterMd,
    },
    contentWithFab: { paddingBottom: sizes.fab + spacing.gutterMd + (insets?.bottom ?? 0) },
    fab: {
      position: "absolute",
      right: spacing.pageMarginMobile,
      bottom: spacing.pageMarginMobile + (insets?.bottom ?? 0),
      width: sizes.fab,
      height: sizes.fab,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.full,
      backgroundColor: colors.primary,
    },
    newButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.gutterSm,
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      backgroundColor: colors.primary,
    },
    newButtonText: { ...typography.labelMd, color: colors.onPrimary },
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
    columns: { flexDirection: "row", alignItems: "flex-start", gap: spacing.gutterLg },
    mainColumn: { flex: 2, gap: spacing.gutterMd },
    sideColumn: { flex: 1, gap: spacing.gutterMd },
    requests: {
      gap: spacing.gutterSm,
      padding: spacing.gutterMd,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.statusPending,
      backgroundColor: colors.surfaceContainerLow,
    },
    requestsHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.gutterSm,
    },
    requestsTitle: { flexDirection: "row", alignItems: "center", gap: spacing.gutterSm },
    requestsText: { ...typography.headlineSm, color: colors.onSurface },
    badge: {
      paddingHorizontal: spacing.gutterSm,
      paddingVertical: spacing.gutterXs,
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: colors.statusPending,
      backgroundColor: colors.statusPendingContainer,
    },
    badgeText: { ...typography.monoSm, color: colors.onStatusPendingContainer },
    status: { ...typography.bodyMd, color: colors.onSurface },
    statusError: { color: colors.onErrorContainer },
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
      const requestItems = pendingRequests(selected);
      const counter = counterOccupancy(selected, tables.data ?? [], areas.data ?? []);
      const selector = (
        <SegmentedControl
          testID="today-shifts"
          label={t("shift.label")}
          value={value}
          options={options.map((o) => ({ value: o.value, label: o.shift.name ?? t("shift.none") }))}
          onChange={(next) => router.setParams({ shift: next })}
        />
      );
      const timelineBlock = (
        <>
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
                  onQuickSeat={(result) =>
                    result.ok
                      ? announce(tr("actions.seat.done"))
                      : announce(failureText(result.failure), true)
                  }
                />
              ))}
            </View>
          )}
        </>
      );
      const side =
        requestItems.length === 0 && counter.length === 0 ? null : (
          <>
            {requestItems.length === 0 ? null : (
              <View testID="today-requests" style={styles.requests}>
                <View accessible accessibilityRole="header" style={styles.requestsHeader}>
                  <View style={styles.requestsTitle}>
                    <Icon name="hourglass_top" size={sizes.iconMd} color={colors.statusPending} />
                    <Text style={styles.requestsText}>{t("requests.title")}</Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{requestItems.length}</Text>
                  </View>
                </View>
                {requestItems.map((request) => (
                  <RequestCard
                    key={request.id}
                    item={request}
                    timezone={data.timezone}
                    onRequest={(requested, action) => {
                      setStatus(null);
                      setConfirming({ item: requested, action });
                    }}
                  />
                ))}
              </View>
            )}
            <CounterCard lines={counter} timezone={data.timezone} />
          </>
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
          {expanded ? (
            <View style={styles.columns}>
              <View style={styles.mainColumn}>{timelineBlock}</View>
              {side === null ? null : <View style={styles.sideColumn}>{side}</View>}
            </View>
          ) : (
            <>
              {side}
              {timelineBlock}
            </>
          )}
        </>
      );
    }
  }

  const openNew = () => router.push("/reservations/new");

  return (
    <View testID="today-screen" style={styles.root}>
      <OfflineBanner offline={!online} />
      <ScrollView contentContainerStyle={[styles.content, !expanded && styles.contentWithFab]}>
        {data === undefined && !expanded ? null : (
          <View style={styles.header}>
            {data === undefined ? null : (
              <>
                <Text accessibilityRole="header" style={styles.date}>
                  {formatDate(new Date(`${data.date}T12:00:00Z`), data.timezone)}
                </Text>
                <Text testID="today-updated-at" style={styles.updated}>
                  {t("updatedAt", { time: formatTime(new Date(data.generatedAt), data.timezone) })}
                </Text>
              </>
            )}
            {expanded ? (
              <Pressable
                testID="today-new-button"
                accessibilityRole="button"
                accessibilityLabel={t("new")}
                onPress={openNew}
                style={styles.newButton}
              >
                <Icon name="add" size={sizes.iconMd} color={colors.onPrimary} />
                <Text style={styles.newButtonText}>{t("new")}</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        <Text
          testID="today-status"
          accessibilityLiveRegion="polite"
          style={[styles.status, statusIsError && styles.statusError]}
        >
          {status}
        </Text>
        {body}
      </ScrollView>
      {expanded ? null : (
        <Pressable
          testID="today-new-fab"
          accessibilityRole="button"
          accessibilityLabel={t("new")}
          onPress={openNew}
          style={styles.fab}
        >
          <Icon name="add" size={sizes.iconMd} color={colors.onPrimary} />
        </Pressable>
      )}
      {confirming === null ? null : (
        <ActionConfirmSheet
          reservation={confirming.item}
          action={confirming.action}
          onDone={(completed) => {
            const { action } = confirming;
            setConfirming(null);
            if (completed) announce(tr(`actions.${action}.done`));
          }}
        />
      )}
    </View>
  );
}
