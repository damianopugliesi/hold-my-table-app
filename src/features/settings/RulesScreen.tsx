import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/BackButton";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ReadOnlyNotice } from "@/components/ReadOnlyNotice";
import { SegmentedControl } from "@/components/SegmentedControl";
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

const MODES: readonly ConfirmationMode[] = ["AUTO", "MANUAL"];

type Failure = { kind: "conflict" } | { kind: "generic"; traceId?: string } | { kind: "offline" };

const subscribeOnline = (listener: () => void) => onlineManager.subscribe(listener);
const readOnline = () => onlineManager.isOnline();

/**
 * Regole di prenotazione, section "Conferma" (task 03-05). As in the design the choice is saved
 * with "Salva modifiche", which (with "Annulla" and "Modifiche non salvate") only shows while the
 * choice differs from the server. The other rules of the design belong to later tasks.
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
  const dirty = serverMode !== undefined && selected !== serverMode;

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
    footer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: spacing.gutterSm2,
    },
    unsaved: { ...typography.labelLg, color: colors.onSurfaceVariant },
    actions: { flexDirection: "row", gap: spacing.gutterSm2 },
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
      backgroundColor: pending || !online ? colors.surfaceContainerHighest : colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryText: {
      ...typography.labelLg,
      color: pending || !online ? colors.outline : colors.onPrimary,
    },
  });

  const choose = (mode: ConfirmationMode) => {
    setChoice(mode);
    setStatus("");
  };

  const cancel = () => {
    setChoice(null);
    setFailure(null);
    setStatus("");
  };

  const save = async () => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || !dirty || selected === undefined || !canEdit) return;
    if (!onlineManager.isOnline()) return;
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    setStatus("");
    try {
      await update.mutateAsync(selected);
      setChoice(null);
      setStatus(t("rules.saved"));
    } catch (error) {
      if (!(error instanceof ApiProblemError)) {
        setFailure({ kind: "offline" });
      } else if (error.status === 403 && error.code === "FORBIDDEN") {
        setForbidden(true);
        void client.invalidateQueries({ queryKey: ["me"] });
      } else if (error.code === "CONCURRENT_MODIFICATION") {
        // Show the server value again and wait for the fresh version.
        setChoice(null);
        await client.refetchQueries({ queryKey: BOOKING_SETTINGS_KEY, exact: true });
        setFailure({ kind: "conflict" });
      } else {
        setFailure({ kind: "generic", traceId: error.traceId ?? undefined });
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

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
          <>
            <SegmentedControl
              testID="rules-confirmation"
              label={t("rules.confirmation.label")}
              options={MODES.map((mode) => ({
                value: mode,
                label: t(`rules.confirmation.options.${mode}`),
              }))}
              value={selected}
              onChange={choose}
            />
            {dirty ? (
              <View style={styles.footer}>
                <Text style={styles.unsaved}>{t("rules.unsaved")}</Text>
                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("rules.actions.cancel")}
                    onPress={cancel}
                    style={styles.secondary}
                  >
                    <Text style={styles.secondaryText}>{t("rules.actions.cancel")}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("rules.actions.save")}
                    accessibilityState={{ disabled: pending || !online, busy: pending }}
                    disabled={pending || !online}
                    onPress={() => void save()}
                    style={styles.primary}
                  >
                    <Text style={styles.primaryText}>{t("rules.actions.save")}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </>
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
