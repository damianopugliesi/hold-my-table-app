import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { OfflineBanner } from "@/components/OfflineBanner";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import {
  ActionConfirmSheet,
  classifyActionFailure,
  refetchInactiveDashboard,
  type ActionFailure,
} from "./ActionConfirmSheet";
import { useReservationAction, type ReservationItem } from "./api";
import { availableActions, type ReservationAction } from "./status";
import { useIsOnline } from "./useIsOnline";

type Props = {
  reservation: ReservationItem;
  /** Called once after a successful action (one press or through the confirmation). */
  onDone?: (action: ReservationAction) => void;
  /** Called with `true` while a confirmation sheet is open (the detail ignores Esc then). */
  onConfirmingChange?: (open: boolean) => void;
};

type Look = "primary" | "destructive" | "secondary";

const LOOKS: Record<ReservationAction, Look> = {
  confirm: "primary",
  seat: "primary",
  complete: "primary",
  reject: "destructive",
  cancel: "destructive",
  "no-show": "destructive",
  unseat: "secondary",
};

/** `seat` and `complete` run on one press (host stand speed); the others ask first. */
const ONE_PRESS: ReservationAction[] = ["seat", "complete"];

/**
 * The actions the status allows, as full-width buttons (design: "Segna arrivato" primary,
 * "No-show" and "Cancella prenotazione" below). All are disabled while a request is pending and
 * while offline, with the reason in text.
 */
export function ReservationActions({ reservation, onDone, onConfirmingChange }: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const client = useQueryClient();
  const online = useIsOnline();
  const mutation = useReservationAction();
  const [confirming, setConfirming] = useState<ReservationAction | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const inFlight = useRef(false);

  const open = confirming !== null;
  useEffect(() => {
    if (!open) return;
    onConfirmingChange?.(true);
    return () => onConfirmingChange?.(false);
  }, [open, onConfirmingChange]);

  const actions = availableActions(reservation.status);
  const blocked = pending || !online;

  const press = async (action: ReservationAction) => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || !online) return;
    setFailure(null);
    if (!ONE_PRESS.includes(action)) {
      setConfirming(action);
      return;
    }
    inFlight.current = true;
    setPending(true);
    try {
      await mutation.mutateAsync({ id: reservation.id, code: reservation.code, action });
      onDone?.(action);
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
    root: { gap: spacing.gutterSm },
    button: {
      minHeight: sizes.buttonPrimaryHeight,
      width: "100%",
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      alignItems: "center",
      justifyContent: "center",
    },
    primary: { backgroundColor: colors.primary },
    secondary: {
      backgroundColor: colors.surfaceContainerHigh,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
    },
    destructive: { borderWidth: 1, borderColor: colors.error },
    blocked: {
      backgroundColor: colors.surfaceContainerHighest,
      borderColor: colors.outlineVariant,
    },
    text: { ...typography.labelLg },
    reason: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    alert: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    alertTrace: { ...typography.monoSm, color: colors.onSurfaceVariant },
  });

  const textColor = (look: Look) =>
    blocked
      ? colors.outline
      : look === "primary"
        ? colors.onPrimary
        : look === "destructive"
          ? colors.error
          : colors.onSurface;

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

  return (
    <>
      {actions.length === 0 ? null : (
        <View style={styles.root}>
          <OfflineBanner offline={failure?.kind === "offline"} />
          {alertText === undefined ? null : (
            <View testID="reservation-form-error" accessibilityRole="alert" style={styles.alert}>
              <Text style={styles.alertText}>{alertText}</Text>
              {traceId === undefined ? null : <Text style={styles.alertTrace}>{traceId}</Text>}
            </View>
          )}
          {actions.map((action) => (
            <Pressable
              key={action}
              accessibilityRole="button"
              accessibilityLabel={t(`actions.${action}.label`)}
              accessibilityState={{ disabled: blocked, busy: pending }}
              aria-disabled={blocked}
              disabled={blocked}
              onPress={() => void press(action)}
              style={[styles.button, styles[LOOKS[action]], blocked ? styles.blocked : null]}
            >
              <Text style={[styles.text, { color: textColor(LOOKS[action]) }]}>
                {t(`actions.${action}.label`)}
              </Text>
            </Pressable>
          ))}
          {online ? null : <Text style={styles.reason}>{t("actions.offline")}</Text>}
        </View>
      )}
      {confirming === null ? null : (
        <ActionConfirmSheet
          reservation={reservation}
          action={confirming}
          onDone={(completed) => {
            setConfirming(null);
            if (completed) onDone?.(confirming);
          }}
        />
      )}
    </>
  );
}
