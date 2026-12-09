import { onlineManager } from "@tanstack/react-query";
import { useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Icon } from "@/components/Icon";
import { OfflineBanner } from "@/components/OfflineBanner";
import { useCooldown } from "@/features/auth/rateLimit";
import { ApiProblemError } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { RateLimitedError, useChangePassword } from "./accountApi";

type FieldName = "currentPassword" | "newPassword";
type FieldErrors = Partial<Record<FieldName, string>>;

const subscribeOnline = (listener: () => void) => onlineManager.subscribe(listener);
const readOnline = () => onlineManager.isOnline();

/**
 * Account, "Password" section: current and new password (both with show / hide), one button.
 * Client check is "required" only; strength is judged by the server and its message is shown
 * as is. Passwords are never trimmed. The success message sits in an always-mounted polite
 * live region; the 429 alert states the wait once and the countdown is a separate text.
 */
export function ChangePasswordForm() {
  const { t } = useTranslation("settings", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const change = useChangePassword();
  const online = useSyncExternalStore(subscribeOnline, readOnline, readOnline);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<"generic" | "offline" | null>(null);
  const [done, setDone] = useState(false);
  const cooldown = useCooldown();
  const inFlight = useRef(false);

  const blocked = change.isPending || cooldown.active;

  const styles = StyleSheet.create({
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
    input: {
      ...typography.bodyMd,
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      paddingRight: sizes.touchTarget + spacing.gutterXs,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surfaceContainer,
      color: colors.onSurface,
    },
    inputInvalid: { borderColor: colors.error },
    row: { justifyContent: "center" },
    toggle: {
      position: "absolute",
      right: spacing.gutterXs,
      minWidth: sizes.touchTarget,
      minHeight: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.default,
    },
    fieldError: { ...typography.labelMd, color: colors.error },
    alert: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    cooldown: { ...typography.labelMd, color: colors.onSurfaceVariant },
    success: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.surfaceContainerHigh,
    },
    successText: { ...typography.bodyMd, color: colors.onSurface },
    actions: { flexDirection: "row", justifyContent: "flex-end" },
    primary: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: blocked ? colors.surfaceContainerHighest : colors.primary,
    },
    primaryText: { ...typography.labelLg, color: blocked ? colors.outline : colors.onPrimary },
  });

  const edit = (field: FieldName, value: string) => {
    if (field === "currentPassword") setCurrent(value);
    else setNext(value);
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setFailure(null);
    setDone(false);
  };

  const submit = async () => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || blocked) return;
    setDone(false);
    setFailure(null);
    const missing: FieldErrors = {};
    if (current === "") missing.currentPassword = t("account.password.errors.required");
    if (next === "") missing.newPassword = t("account.password.errors.required");
    setErrors(missing);
    if (Object.keys(missing).length > 0) return;
    inFlight.current = true;
    try {
      await change.mutateAsync({ currentPassword: current, newPassword: next });
      setCurrent("");
      setNext("");
      setDone(true);
    } catch (error) {
      if (error instanceof RateLimitedError) {
        cooldown.start(error.retryAfterSeconds);
      } else if (error instanceof ApiProblemError) {
        const fields: FieldErrors = {};
        if (error.status === 400) {
          for (const item of error.errors) {
            if (item.field === "currentPassword" || item.field === "newPassword")
              fields[item.field] = item.message;
          }
        }
        setErrors(fields);
        if (Object.keys(fields).length === 0) setFailure("generic");
      } else {
        setFailure("offline");
      }
    } finally {
      inFlight.current = false;
    }
  };

  const formError =
    cooldown.initial !== null
      ? t("account.password.errors.rateLimited", { seconds: cooldown.initial })
      : failure === "generic"
        ? t("account.password.errors.generic")
        : null;

  const renderField = (
    field: FieldName,
    id: string,
    label: string,
    value: string,
    shown: boolean,
    toggleShown: () => void,
    extra: Partial<React.ComponentProps<typeof TextInput>>,
    last: boolean,
  ) => {
    const error = errors[field];
    return (
      <View style={styles.field}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.row}>
          <TextInput
            {...extra}
            testID={id}
            accessibilityLabel={label}
            aria-invalid={error === undefined ? undefined : true}
            style={[styles.input, error === undefined ? null : styles.inputInvalid]}
            value={value}
            onChangeText={(text) => edit(field, text)}
            secureTextEntry={!shown}
            onSubmitEditing={last ? () => void submit() : undefined}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable
            testID={`${id}-toggle`}
            accessibilityRole="button"
            accessibilityLabel={shown ? t("account.password.hide") : t("account.password.show")}
            onPress={toggleShown}
            style={styles.toggle}
          >
            <Icon
              name={shown ? "visibility_off" : "visibility"}
              size={sizes.iconMd}
              color={colors.onSurfaceVariant}
            />
          </Pressable>
        </View>
        {error === undefined ? null : (
          <View testID={`${id}-error`}>
            <Text style={styles.fieldError}>{error}</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <View testID="account-password" style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {t("account.password.title")}
      </Text>
      {renderField(
        "currentPassword",
        "account-current-password",
        t("account.password.currentLabel"),
        current,
        showCurrent,
        () => setShowCurrent((v) => !v),
        {
          autoComplete: "current-password",
          textContentType: "password",
          returnKeyType: "next",
        },
        false,
      )}
      {renderField(
        "newPassword",
        "account-new-password",
        t("account.password.newLabel"),
        next,
        showNext,
        () => setShowNext((v) => !v),
        {
          autoComplete: "new-password",
          textContentType: "newPassword",
          returnKeyType: "go",
        },
        true,
      )}
      <OfflineBanner offline={online && failure === "offline"} />
      {formError === null ? null : (
        <View testID="account-password-form-error" accessibilityRole="alert" style={styles.alert}>
          <Text style={styles.alertText}>{formError}</Text>
        </View>
      )}
      {cooldown.active ? (
        <Text style={styles.cooldown}>
          {t("account.password.cooldown", { seconds: cooldown.remaining })}
        </Text>
      ) : null}
      <View accessibilityLiveRegion="polite">
        {done ? (
          <View testID="account-password-status" role="status" accessible style={styles.success}>
            <Text style={styles.successText}>{t("account.password.success")}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("account.password.submit")}
          accessibilityState={{ disabled: blocked, busy: change.isPending }}
          disabled={blocked}
          onPress={() => void submit()}
          style={styles.primary}
        >
          <Text style={styles.primaryText}>{t("account.password.submit")}</Text>
        </Pressable>
      </View>
    </View>
  );
}
