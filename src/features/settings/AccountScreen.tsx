import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { BackButton } from "@/components/BackButton";
import { ErrorState } from "@/components/ErrorState";
import { FormSheet } from "@/components/FormSheet";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { LogoutButton } from "@/features/auth/LogoutButton";
import { useCooldown } from "@/features/auth/rateLimit";
import { useLogout, type LogoutAllResult } from "@/features/auth/useLogout";
import { useMe } from "@/features/auth/useMe";
import { ApiProblemError, traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { useUpdateProfile } from "./accountApi";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { accountSchema, isAccountMessageKey } from "./accountSchema";

const subscribeOnline = (listener: () => void) => onlineManager.subscribe(listener);
const readOnline = () => onlineManager.isOnline();

/** `useMe` throws these when the API answered with an error; anything else is the fetch layer. */
const isMeRejection = (error: unknown) =>
  error instanceof Error && (error.message === "me failed" || error.message === "me rejected");

type Failure = { kind: "generic"; traceId?: string } | { kind: "offline" };
type SheetFailure = Exclude<LogoutAllResult, { kind: "signedOut" } | { kind: "busy" }>;

/**
 * Account: profile (e-mail read-only, name editable), sign out and sign out of every device.
 * No Account design exists (review M10): layout of the Locale screen (sections, form, save).
 */
export function AccountScreen() {
  const { t } = useTranslation("settings", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const client = useQueryClient();
  const me = useMe();
  const update = useUpdateProfile();
  const { logoutAll, isPending: logoutPending } = useLogout();
  const online = useSyncExternalStore(subscribeOnline, readOnline, readOnline);

  // `null` = nothing typed yet: the input shows the saved name.
  const [draft, setDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetFailure, setSheetFailure] = useState<SheetFailure | null>(null);
  const cooldown = useCooldown();
  const confirmInFlight = useRef(false);
  const signedOut = useRef(false);

  // `logoutAll` clears the cache, but this screen's `useMe` observer re-creates its query while
  // the session flips; once the screen is gone, clear again so no query outlives the sign-out.
  useEffect(
    () => () => {
      if (signedOut.current) client.clear();
    },
    [client],
  );

  const saved = me.data?.fullName ?? "";
  const value = draft ?? saved;
  const changed = value.trim() !== saved;
  const readFailedOffline = me.isError && !isMeRejection(me.error);
  const offline = !online || readFailedOffline || failure?.kind === "offline";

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
    field: { gap: spacing.gutterXs },
    label: { ...typography.labelLg, color: colors.onSurfaceVariant },
    value: { ...typography.bodyLg, color: colors.onSurface },
    input: {
      ...typography.bodyMd,
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surfaceContainer,
      color: colors.onSurface,
    },
    inputInvalid: { borderColor: colors.error },
    fieldError: { ...typography.labelMd, color: colors.error },
    alert: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
      gap: spacing.gutterXs,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    alertTrace: { ...typography.monoSm, color: colors.onErrorContainer },
    cooldown: { ...typography.labelMd, color: colors.onSurfaceVariant },
    actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.gutterSm2 },
    secondary: {
      minHeight: sizes.touchTarget,
      alignSelf: "flex-start",
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    secondaryText: { ...typography.labelLg, color: colors.onSurface },
    danger: { borderColor: colors.error },
    dangerText: { ...typography.labelLg, color: colors.error },
    primary: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryText: { ...typography.labelLg },
    sheetText: { ...typography.bodyMd, color: colors.onSurface },
  });

  const saveBlocked = !changed || pending || !online;
  const primaryStyle = (blocked: boolean) => [
    styles.primary,
    { backgroundColor: blocked ? colors.surfaceContainerHighest : colors.primary },
  ];
  const primaryTextStyle = (blocked: boolean) => [
    styles.primaryText,
    { color: blocked ? colors.outline : colors.onPrimary },
  ];

  const change = (next: string) => {
    setDraft(next);
    setNameError(null);
  };

  const submit = async () => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || me.data === undefined || !changed || !onlineManager.isOnline()) return;
    setFailure(null);
    const parsed = accountSchema.safeParse({ fullName: value });
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message;
      setNameError(isAccountMessageKey(message) ? t(message) : tc("errors.generic"));
      return;
    }
    inFlight.current = true;
    setPending(true);
    setNameError(null);
    try {
      await update.mutateAsync({ fullName: parsed.data.fullName, locale: me.data.locale });
      setDraft(null);
    } catch (error) {
      if (!(error instanceof ApiProblemError)) {
        setFailure({ kind: "offline" });
      } else {
        const item =
          error.status === 400 ? error.errors.find((e) => e.field === "fullName") : undefined;
        if (item !== undefined) setNameError(item.message);
        else setFailure({ kind: "generic", traceId: error.traceId ?? undefined });
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setSheetFailure(null);
  };

  const confirm = async () => {
    if (confirmInFlight.current || cooldown.active) return;
    confirmInFlight.current = true;
    setSheetFailure(null);
    try {
      const result = await logoutAll();
      if (result.kind === "signedOut") signedOut.current = true;
      if (result.kind === "busy" || result.kind === "signedOut") return;
      if (result.kind === "rateLimited") cooldown.start(result.retryAfterSeconds);
      setSheetFailure(result);
    } finally {
      confirmInFlight.current = false;
    }
  };

  const confirmBlocked = logoutPending || cooldown.active;
  const sheetOffline = sheetFailure?.kind === "offline";

  let body;
  if (me.isError && !readFailedOffline) {
    body = <ErrorState onRetry={() => void me.refetch()} traceId={traceIdOf(me.error)} />;
  } else if (readFailedOffline) {
    body = null;
  } else if (me.data === undefined) {
    body = <LoadingState />;
  } else {
    body = (
      <>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t("account.profile.title")}
          </Text>
          <View style={styles.field}>
            <Text style={styles.label}>{t("account.profile.email")}</Text>
            <Text selectable style={styles.value}>
              {me.data.email}
            </Text>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>{t("account.profile.name")}</Text>
            <TextInput
              testID="account-name"
              accessibilityLabel={t("account.profile.name")}
              aria-invalid={nameError === null ? undefined : true}
              style={[styles.input, nameError === null ? null : styles.inputInvalid]}
              value={value}
              onChangeText={change}
              autoCapitalize="words"
              autoComplete="name"
              returnKeyType="done"
              onSubmitEditing={() => void submit()}
            />
            {nameError === null ? null : (
              <View testID="account-name-error">
                <Text style={styles.fieldError}>{nameError}</Text>
              </View>
            )}
          </View>
          {failure === null || failure.kind === "offline" ? null : (
            <View testID="account-form-error" accessibilityRole="alert" style={styles.alert}>
              <Text style={styles.alertText}>{tc("errors.generic")}</Text>
              {failure.traceId === undefined ? null : (
                <Text
                  style={styles.alertTrace}
                >{`${tc("state.traceId")}: ${failure.traceId}`}</Text>
              )}
            </View>
          )}
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("account.profile.save")}
              accessibilityState={{ disabled: saveBlocked, busy: pending }}
              disabled={saveBlocked}
              onPress={() => void submit()}
              style={primaryStyle(saveBlocked)}
            >
              <Text style={primaryTextStyle(saveBlocked)}>{t("account.profile.save")}</Text>
            </Pressable>
          </View>
        </View>
      </>
    );
  }

  return (
    <View testID="account-screen" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <BackButton fallbackHref="/settings" />
        <Text accessibilityRole="header" style={styles.title}>
          {t("account.title")}
        </Text>
        <OfflineBanner offline={offline} />
        {body}
        <ChangePasswordForm />
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t("account.session.title")}
          </Text>
          <LogoutButton />
          <Pressable
            testID="account-logout-all"
            accessibilityRole="button"
            accessibilityLabel={t("account.session.logoutAll")}
            onPress={() => setSheetOpen(true)}
            style={[styles.secondary, styles.danger]}
          >
            <Text style={styles.dangerText}>{t("account.session.logoutAll")}</Text>
          </Pressable>
        </View>
      </ScrollView>
      {sheetOpen ? (
        <FormSheet
          title={t("account.session.logoutAllTitle")}
          onClose={closeSheet}
          actions={
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("account.session.cancel")}
                onPress={closeSheet}
                style={styles.secondary}
              >
                <Text style={styles.secondaryText}>{t("account.session.cancel")}</Text>
              </Pressable>
              {sheetOffline ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tc("state.retry")}
                  accessibilityState={{ disabled: confirmBlocked }}
                  disabled={confirmBlocked}
                  onPress={() => void confirm()}
                  style={primaryStyle(confirmBlocked)}
                >
                  <Text style={primaryTextStyle(confirmBlocked)}>{tc("state.retry")}</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("account.session.logoutAllAction")}
                accessibilityState={{ disabled: confirmBlocked, busy: logoutPending }}
                disabled={confirmBlocked}
                onPress={() => void confirm()}
                style={primaryStyle(confirmBlocked)}
              >
                <Text style={primaryTextStyle(confirmBlocked)}>
                  {t("account.session.logoutAllAction")}
                </Text>
              </Pressable>
            </>
          }
        >
          <Text style={styles.sheetText}>{t("account.session.logoutAllConfirm")}</Text>
          <OfflineBanner offline={sheetOffline} />
          {sheetFailure === null || sheetFailure.kind === "offline" ? null : (
            <View testID="account-logout-all-error" accessibilityRole="alert" style={styles.alert}>
              <Text style={styles.alertText}>
                {sheetFailure.kind === "rateLimited" && cooldown.initial !== null
                  ? t("account.session.rateLimited", { seconds: cooldown.initial })
                  : tc("errors.generic")}
              </Text>
            </View>
          )}
          {cooldown.active ? (
            <Text style={styles.cooldown}>
              {t("account.session.cooldown", { seconds: cooldown.remaining })}
            </Text>
          ) : null}
        </FormSheet>
      ) : null}
    </View>
  );
}
