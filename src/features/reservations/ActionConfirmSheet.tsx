import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";

import { FormSheet } from "@/components/FormSheet";
import { OfflineBanner } from "@/components/OfflineBanner";
import { useRestaurant } from "@/features/settings/api";
import { ApiProblemError } from "@/features/setup/apiProblem";
import { DASHBOARD_KEY, type Dashboard } from "@/features/today/api";
import { i18n } from "@/i18n";
import { formatDate, formatTime } from "@/i18n/format";
import { useTheme } from "@/theme";

import { useReservationAction, type ReservationItem } from "./api";
import { notifiesGuest, type ReservationAction } from "./status";
import { useIsOnline } from "./useIsOnline";

export const REASON_MAX = 500;

/** How a failed action is shown (chapter 04 Error mapping). */
export type ActionFailure =
  | { kind: "offline" }
  | { kind: "conflict" }
  | { kind: "forbidden" }
  | { kind: "notFound" }
  | { kind: "validation"; reason: string }
  | { kind: "generic"; traceId?: string };

export function classifyActionFailure(error: unknown): ActionFailure {
  if (!(error instanceof ApiProblemError)) return { kind: "offline" };
  if (error.status === 409 && error.code === "INVALID_STATE_TRANSITION") {
    return { kind: "conflict" };
  }
  if (error.status === 403 && error.code === "FORBIDDEN") return { kind: "forbidden" };
  if (error.status === 404) return { kind: "notFound" };
  if (error.status === 400) {
    const reason = error.errors.find((item) => item.field === "reason");
    if (reason !== undefined) return { kind: "validation", reason: reason.message };
  }
  return { kind: "generic", traceId: error.traceId ?? undefined };
}

/**
 * `useReservationAction` invalidates the dashboard, which refetches only while Oggi observes it.
 * When Oggi is not mounted (the detail alone, e.g. a narrow layout without the route behind) its
 * cached data would stay stale until the next visit, so it is refetched here as well.
 */
export function refetchInactiveDashboard(client: QueryClient) {
  return client.refetchQueries({ queryKey: DASHBOARD_KEY, type: "inactive" });
}

type Props = {
  reservation: ReservationItem;
  action: ReservationAction;
  /** `true` after a successful action, `false` when the user dismissed the sheet. */
  onDone: (completed: boolean) => void;
};

/**
 * Confirmation of a status action in a `FormSheet`, mounted by the caller only while open: summary
 * of the reservation, optional reason (<= 500) and, for the actions that e-mail the guest, the
 * "Avvisa l'ospite" switch (on). Errors keep the sheet open; success closes it through `onDone`.
 */
export function ActionConfirmSheet({ reservation, action, onDone }: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const client = useQueryClient();
  const online = useIsOnline();
  const mutation = useReservationAction();
  const cachedZone = client.getQueryData<Dashboard>(DASHBOARD_KEY)?.timezone;
  const restaurant = useRestaurant(cachedZone === undefined);
  const timezone = cachedZone ?? restaurant.data?.timezone;

  const [reason, setReason] = useState("");
  const [notify, setNotify] = useState(true);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const inFlight = useRef(false);
  const finished = useRef(false);

  const notifying = notifiesGuest(action);
  const tooLong = reason.length > REASON_MAX;
  const serverReason = failure?.kind === "validation" ? failure.reason : undefined;
  const reasonError = tooLong ? t("actionForm.reasonTooLong", { max: REASON_MAX }) : serverReason;
  const blocked = pending || !online;
  const destructive = action === "reject" || action === "cancel" || action === "no-show";

  const finish = (completed: boolean) => {
    if (finished.current) return;
    finished.current = true;
    onDone(completed);
  };
  const dismiss = () => {
    // A request in flight keeps the sheet: its result is reported through `onDone(true)`.
    if (inFlight.current) return;
    finish(false);
  };

  const submit = async () => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || !online || tooLong) return;
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    try {
      const text = reason.trim();
      await mutation.mutateAsync({
        id: reservation.id,
        code: reservation.code,
        action,
        ...(text === "" ? null : { reason: text }),
        ...(notifying && !notify ? { notifyGuest: false } : null),
      });
      finish(true);
    } catch (error) {
      const next = classifyActionFailure(error);
      if (next.kind === "forbidden") void client.invalidateQueries({ queryKey: ["me"] });
      setFailure(next);
    } finally {
      void refetchInactiveDashboard(client);
      inFlight.current = false;
      setPending(false);
    }
  };

  const styles = StyleSheet.create({
    summary: { gap: spacing.gutterXs },
    summaryName: { ...typography.labelLg, color: colors.onSurface },
    summaryMeta: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    field: { gap: spacing.gutterXs },
    label: { ...typography.labelLg, color: colors.onSurfaceVariant },
    input: {
      ...typography.bodyMd,
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: reasonError === undefined ? colors.outline : colors.error,
      backgroundColor: colors.surfaceContainer,
      color: colors.onSurface,
    },
    counterRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.gutterSm },
    counter: { ...typography.labelMd, color: colors.onSurfaceVariant },
    fieldError: { ...typography.labelMd, color: colors.error, flexShrink: 1 },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.gutterMd,
      minHeight: sizes.touchTarget,
    },
    switchLabel: { ...typography.bodyMd, color: colors.onSurface, flexShrink: 1 },
    alert: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    alertTrace: { ...typography.monoSm, color: colors.onSurfaceVariant },
    secondary: {
      minHeight: sizes.buttonPrimaryHeight,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    secondaryText: { ...typography.labelLg, color: colors.onSurface },
    primary: {
      minHeight: sizes.buttonPrimaryHeight,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      backgroundColor: blocked
        ? colors.surfaceContainerHighest
        : destructive
          ? colors.error
          : colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryText: {
      ...typography.labelLg,
      color: blocked ? colors.outline : destructive ? colors.onError : colors.onPrimary,
    },
  });

  const alertTexts: Record<ActionFailure["kind"], string | undefined> = {
    offline: undefined,
    validation: undefined,
    conflict: t("errors.INVALID_STATE_TRANSITION"),
    forbidden: tc("errors.FORBIDDEN"),
    notFound: tc("errors.NOT_FOUND"),
    generic: tc("errors.generic"),
  };
  const alertText = failure === null ? undefined : alertTexts[failure.kind];
  const traceId = failure?.kind === "generic" ? failure.traceId : undefined;
  const start = new Date(reservation.startAt);

  return (
    <FormSheet
      title={t(`actions.${action}.title`)}
      onClose={dismiss}
      actions={
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("actionForm.cancel")}
            accessibilityState={{ disabled: pending }}
            aria-disabled={pending}
            disabled={pending}
            onPress={dismiss}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t("actionForm.cancel")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(`actions.${action}.confirm`)}
            accessibilityState={{ disabled: blocked, busy: pending }}
            aria-disabled={blocked}
            aria-busy={pending}
            disabled={blocked}
            onPress={() => void submit()}
            style={styles.primary}
          >
            <Text style={styles.primaryText}>{t(`actions.${action}.confirm`)}</Text>
          </Pressable>
        </>
      }
    >
      <OfflineBanner offline={!online || failure?.kind === "offline"} />
      {alertText === undefined ? null : (
        <View testID="reservation-form-error" accessibilityRole="alert" style={styles.alert}>
          <Text style={styles.alertText}>{alertText}</Text>
          {traceId === undefined ? null : <Text style={styles.alertTrace}>{traceId}</Text>}
        </View>
      )}

      <View style={styles.summary}>
        <Text style={styles.summaryName}>{reservation.guest.fullName}</Text>
        {timezone === undefined ? null : (
          <Text style={styles.summaryMeta}>
            {`${formatDate(start, timezone)} · ${formatTime(start, timezone)}`}
          </Text>
        )}
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t("actionForm.reason")}</Text>
        <TextInput
          accessibilityLabel={t("actionForm.reason")}
          aria-invalid={reasonError === undefined ? undefined : true}
          style={styles.input}
          value={reason}
          onChangeText={(value) => {
            setReason(value);
            if (failure?.kind === "validation") setFailure(null);
          }}
          returnKeyType="done"
          // react-native-web's TextInput stops keydown from reaching `document`, where FormSheet
          // listens for Esc: close from here while the reason field has the focus.
          onKeyPress={(event) => {
            if (event.nativeEvent.key === "Escape") dismiss();
          }}
          onSubmitEditing={() => void submit()}
        />
        <View style={styles.counterRow}>
          {reasonError === undefined ? (
            <View />
          ) : (
            <Text style={styles.fieldError}>{reasonError}</Text>
          )}
          <Text testID="reservation-reason-count" style={styles.counter}>
            {`${reason.length}/${REASON_MAX}`}
          </Text>
        </View>
      </View>

      {notifying ? (
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>{t("actionForm.notifyGuest")}</Text>
          <Switch
            accessibilityLabel={t("actionForm.notifyGuest")}
            value={notify}
            onValueChange={setNotify}
            trackColor={{ true: colors.primary, false: colors.surfaceContainerHighest }}
            thumbColor={colors.surfaceContainerLowest}
          />
        </View>
      ) : null}
    </FormSheet>
  );
}
