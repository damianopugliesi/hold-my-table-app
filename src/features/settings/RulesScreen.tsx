import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from "react-native";

import { BackButton } from "@/components/BackButton";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ReadOnlyNotice } from "@/components/ReadOnlyNotice";
import { useRole } from "@/features/auth/useRole";
import { ApiProblemError, isNetworkError, traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import {
  BOOKING_SETTINGS_KEY,
  useBookingSettings,
  useUpdateConfirmationMode,
  type ConfirmationMode,
} from "./api";

type Failure = { kind: "conflict" } | { kind: "generic"; traceId?: string } | { kind: "offline" };

const subscribeOnline = (listener: () => void) => onlineManager.subscribe(listener);
const readOnline = () => onlineManager.isOnline();

/**
 * Regole di prenotazione, section "Conferma" (tasks 03-05, 05b-04): one switch, "Conferma
 * automatica", saved as soon as it is toggled. The other rules of the design belong to later tasks.
 */
export function RulesScreen() {
  const { t } = useTranslation("settings", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const client = useQueryClient();
  const role = useRole();
  const settings = useBookingSettings();
  const update = useUpdateConfirmationMode();
  const online = useSyncExternalStore(subscribeOnline, readOnline, readOnline);

  // The value shown while a save is in flight.
  const [choice, setChoice] = useState<ConfirmationMode | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const inFlight = useRef(false);

  const canEdit = role.canEdit && !forbidden;
  const showNotice = forbidden || (!role.isLoading && !role.canEdit);
  const readFailedOffline = settings.isError && isNetworkError(settings.error);
  const offline = !online || readFailedOffline || failure?.kind === "offline";

  const serverMode = settings.data?.confirmationMode;
  const selected = choice ?? serverMode;

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: {
      padding: spacing.pageMarginMobile,
      gap: spacing.gutterMd,
      width: "100%",
      maxWidth: sizes.compactContentMaxWidth,
      alignSelf: "center",
    },
    title: { ...typography.headlineMd, color: colors.onBackground },
    section: {
      gap: spacing.gutterMd,
      padding: spacing.gutterMd,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLowest,
    },
    sectionTitle: { ...typography.headlineSm, color: colors.onSurface },
    value: { ...typography.bodyLg, color: colors.onSurface },
    alert: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
      gap: spacing.gutterXs,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    alertTrace: { ...typography.monoSm, color: colors.onErrorContainer },
    status: { ...typography.bodyMd, color: colors.onSurface },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.gutterMd,
      minHeight: sizes.touchTarget,
    },
    switchText: { flex: 1, gap: spacing.gutterXs },
    switchLabel: { ...typography.labelLg, color: colors.onSurface },
    helper: { ...typography.bodyMd, color: colors.onSurfaceVariant },
  });

  const save = async (checked: boolean) => {
    const mode: ConfirmationMode = checked ? "AUTO" : "MANUAL";
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || serverMode === undefined || !canEdit) return;
    if (!onlineManager.isOnline()) return;
    inFlight.current = true;
    setChoice(mode);
    setPending(true);
    setFailure(null);
    setStatus("");
    try {
      await update.mutateAsync(mode);
      setStatus(t(checked ? "rules.confirmation.statusOn" : "rules.confirmation.statusOff"));
    } catch (error) {
      if (!(error instanceof ApiProblemError)) {
        setFailure({ kind: "offline" });
      } else if (error.status === 403 && error.code === "FORBIDDEN") {
        setForbidden(true);
        void client.invalidateQueries({ queryKey: ["me"] });
      } else if (error.code === "CONCURRENT_MODIFICATION") {
        // The switch shows the server value again once the fresh version is read.
        await client.refetchQueries({ queryKey: BOOKING_SETTINGS_KEY, exact: true });
        setFailure({ kind: "conflict" });
      } else {
        setFailure({ kind: "generic", traceId: error.traceId ?? undefined });
      }
    } finally {
      setChoice(null);
      inFlight.current = false;
      setPending(false);
    }
  };

  const webProps: Record<string, unknown> =
    Platform.OS === "web"
      ? {
          role: "switch",
          "aria-checked": selected === "AUTO",
          "aria-disabled": pending || !online,
          style: { minHeight: sizes.touchTarget, minWidth: sizes.touchTarget },
        }
      : {};

  let body;
  if (settings.isError && !readFailedOffline) {
    body = (
      <ErrorState onRetry={() => void settings.refetch()} traceId={traceIdOf(settings.error)} />
    );
  } else if (readFailedOffline) {
    body = null;
  } else if (serverMode === undefined || selected === undefined || role.isLoading) {
    body = <LoadingState />;
  } else {
    body = (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("rules.confirmation.title")}</Text>
        {canEdit ? (
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchLabel}>{t("rules.confirmation.switchLabel")}</Text>
              <Text style={styles.helper}>
                {t(
                  selected === "AUTO"
                    ? "rules.confirmation.helperOn"
                    : "rules.confirmation.helperOff",
                )}
              </Text>
            </View>
            <Switch
              testID="rules-auto-confirm"
              accessibilityRole="switch"
              accessibilityLabel={t("rules.confirmation.switchLabel")}
              accessibilityState={{ checked: selected === "AUTO", disabled: pending || !online }}
              {...webProps}
              value={selected === "AUTO"}
              disabled={pending || !online}
              onValueChange={(checked) => void save(checked)}
              trackColor={{ true: colors.primary, false: colors.surfaceContainerHighest }}
              thumbColor={colors.surfaceContainerLowest}
            />
          </View>
        ) : (
          <Text style={styles.value}>{t(`rules.confirmation.options.${serverMode}`)}</Text>
        )}
      </View>
    );
  }

  return (
    <View testID="rules-screen" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <BackButton fallbackHref="/settings" />
        <Text accessibilityRole="header" style={styles.title}>
          {t("rules.title")}
        </Text>
        <OfflineBanner offline={offline} />
        {showNotice ? <ReadOnlyNotice /> : null}
        {failure === null || failure.kind === "offline" ? null : (
          <View testID="rules-form-error" accessibilityRole="alert" style={styles.alert}>
            <Text style={styles.alertText}>
              {failure.kind === "conflict"
                ? tc("errors.CONCURRENT_MODIFICATION")
                : tc("errors.generic")}
            </Text>
            {failure.kind === "generic" && failure.traceId !== undefined ? (
              <Text style={styles.alertTrace}>{`${tc("state.traceId")}: ${failure.traceId}`}</Text>
            ) : null}
          </View>
        )}
        <View testID="rules-status" accessibilityLiveRegion="polite">
          {status === "" ? null : <Text style={styles.status}>{status}</Text>}
        </View>
        {body}
      </ScrollView>
    </View>
  );
}
