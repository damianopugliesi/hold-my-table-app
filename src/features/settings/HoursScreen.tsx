import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/BackButton";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Icon } from "@/components/Icon";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ReadOnlyNotice } from "@/components/ReadOnlyNotice";
import { useRole } from "@/features/auth/useRole";
import { useSession } from "@/features/auth/useSession";
import { useAreas } from "@/features/floor/api";
import { isNetworkError, traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { ShiftForm } from "./ShiftForm";
import { SHIFTS_KEY, useShifts, type Shift } from "./shiftsApi";

type Dialog = { id?: string };

const subscribeOnline = (listener: () => void) => onlineManager.subscribe(listener);
const readOnline = () => onlineManager.isOnline();

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

const byStart = (a: Shift, b: Shift) =>
  a.start.localeCompare(b.start) || a.lastSeating.localeCompare(b.lastSeating);

/** Orari: the weekly shifts, Monday to Sunday (spec 12); the OWNER edits, other roles read. */
export function HoursScreen() {
  const { t } = useTranslation("settings", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const client = useQueryClient();
  const role = useRole();
  // Same moment as `GET /me`, so the controls are known when the list shows up.
  const { status: sessionStatus } = useSession();
  const shifts = useShifts(sessionStatus === "signedIn");
  const areas = useAreas(sessionStatus === "signedIn");

  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [status, setStatus] = useState("");
  const [forbidden, setForbidden] = useState(false);

  const canEdit = role.canEdit && !forbidden;
  const showNotice = forbidden || (!role.isLoading && !role.canEdit);
  const areaList = [...(areas.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const areaName = (id: string | null | undefined) =>
    id == null ? undefined : areaList.find((area) => area.id === id)?.name;

  const online = useSyncExternalStore(subscribeOnline, readOnline, readOnline);
  const hasData = shifts.data !== undefined;
  const offline =
    !online ||
    (shifts.fetchStatus === "paused" && !hasData) ||
    (shifts.isError && isNetworkError(shifts.error));
  const refetch = () => void shifts.refetch();

  const close = () => setDialog(null);
  const openForm = (id?: string) => {
    setStatus("");
    setDialog({ id });
  };
  const dialogShift =
    dialog?.id === undefined ? undefined : shifts.data?.find((shift) => shift.id === dialog.id);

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
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.gutterSm2,
    },
    title: { ...typography.headlineMd, color: colors.onBackground },
    button: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.gutterXs,
      backgroundColor: colors.primary,
    },
    buttonText: { ...typography.labelLg, color: colors.onPrimary },
    status: { ...typography.labelMd, color: colors.onSurfaceVariant },
    day: {
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLow,
      overflow: "hidden",
    },
    dayName: {
      ...typography.titleMd,
      color: colors.onSurface,
      padding: spacing.gutterSm2,
      backgroundColor: colors.surfaceContainer,
    },
    closed: { ...typography.bodyMd, color: colors.onSurfaceVariant, padding: spacing.gutterMd },
    shift: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm2,
      minHeight: sizes.touchTarget,
      paddingLeft: spacing.gutterMd,
      paddingVertical: spacing.gutterXs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.outlineVariant,
    },
    shiftText: { flex: 1, gap: spacing.gutterXs },
    shiftName: { ...typography.titleMd, color: colors.onSurface },
    shiftMeta: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    inactive: { ...typography.labelMd, color: colors.onSurfaceVariant },
    edit: {
      width: sizes.touchTarget,
      height: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
    },
    retry: {
      minHeight: sizes.touchTarget,
      alignSelf: "center",
      paddingHorizontal: spacing.gutterLg,
      justifyContent: "center",
    },
    retryText: { ...typography.labelLg, color: colors.primary },
  });

  const addButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("hours.add")}
      onPress={() => openForm()}
      style={styles.button}
    >
      <Icon name="add" size={sizes.iconSm} color={colors.onPrimary} />
      <Text style={styles.buttonText}>{t("hours.add")}</Text>
    </Pressable>
  );

  const renderShift = (shift: Shift) => {
    const times = `${shift.start}–${shift.lastSeating}`;
    const detail =
      shift.seatingMode === "ROLLING"
        ? `${times} · ${t("hours.shift.every", { minutes: shift.slotInterval ?? 0 })}`
        : `${times} · ${[...shift.seatings].sort().join(", ")}`;
    const area = areaName(shift.areaId);
    return (
      <View key={shift.id} testID={`hours-shift-${shift.id}`} style={styles.shift}>
        <View style={styles.shiftText}>
          <Text style={styles.shiftName}>
            {area === undefined ? shift.name : `${shift.name} · ${area}`}
          </Text>
          <Text style={styles.shiftMeta}>{detail}</Text>
          {shift.crossesMidnight ? (
            <Text style={styles.shiftMeta}>{t("hours.shift.afterMidnight")}</Text>
          ) : null}
          {shift.active ? null : <Text style={styles.inactive}>{t("hours.shift.inactive")}</Text>}
        </View>
        {canEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("hours.shift.edit", {
              name: shift.name,
              day: tc(`weekdays.${shift.dayOfWeek}` as "weekdays.1"),
            })}
            onPress={() => openForm(shift.id)}
            style={styles.edit}
          >
            <Icon name="edit" color={colors.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </View>
    );
  };

  const renderDay = (day: number) => {
    const own = (shifts.data ?? []).filter((shift) => shift.dayOfWeek === day).sort(byStart);
    return (
      <View key={day} testID={`hours-day-${day}`} style={styles.day}>
        <Text accessibilityRole="header" style={styles.dayName}>
          {tc(`weekdays.${day}` as "weekdays.1")}
        </Text>
        {own.length === 0 ? (
          <Text style={styles.closed}>{t("hours.closed")}</Text>
        ) : (
          own.map(renderShift)
        )}
      </View>
    );
  };

  let body;
  if (!hasData && !shifts.isError && !offline) body = <LoadingState />;
  else if (!hasData && !offline)
    body = <ErrorState onRetry={refetch} traceId={traceIdOf(shifts.error)} />;
  else if (!hasData)
    body = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tc("state.retry")}
        onPress={refetch}
        style={styles.retry}
      >
        <Text style={styles.retryText}>{tc("state.retry")}</Text>
      </Pressable>
    );
  else if (shifts.data.length === 0)
    body = (
      <EmptyState
        title={t("hours.empty.title")}
        icon={<Icon name="schedule" size={sizes.iconMd * 2} color={colors.onSurfaceVariant} />}
        action={canEdit ? { label: t("hours.add"), onPress: () => openForm() } : undefined}
      />
    );
  else body = <View style={{ gap: spacing.gutterMd }}>{DAYS.map(renderDay)}</View>;

  const showForm =
    canEdit && dialog !== null && (dialog.id === undefined || dialogShift !== undefined);

  return (
    <View testID="hours-screen" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <BackButton fallbackHref="/settings" />
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {t("hours.title")}
          </Text>
          {canEdit && hasData && shifts.data.length > 0 ? addButton : null}
        </View>
        <OfflineBanner offline={offline} />
        {showNotice ? <ReadOnlyNotice /> : null}
        <View testID="hours-status" accessibilityLiveRegion="polite">
          {status === "" ? null : <Text style={styles.status}>{status}</Text>}
        </View>
        {body}
      </ScrollView>

      {showForm ? (
        <ShiftForm
          shift={dialogShift}
          areas={areaList}
          onClose={close}
          onDone={(outcome) => {
            setStatus(t(outcome === "saved" ? "hours.saved" : "hours.deleted"));
            close();
          }}
          onGone={() => {
            setStatus(tc("errors.NOT_FOUND"));
            close();
            void client.invalidateQueries({ queryKey: [...SHIFTS_KEY] });
          }}
          onForbidden={() => {
            setForbidden(true);
            close();
            void client.invalidateQueries({ queryKey: ["me"] });
          }}
        />
      ) : null}
    </View>
  );
}
