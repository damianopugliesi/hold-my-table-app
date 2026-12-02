import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { z } from "zod";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { useCooldown } from "./rateLimit";
import { isVerificationError, useResendVerification } from "./verificationApi";

type FailureKind = "offline" | "generic";
type EmailError = "emailRequired" | "emailInvalid";

const emailSchema = z.string().email();

function validate(email: string): EmailError | null {
  if (email === "") return "emailRequired";
  return emailSchema.safeParse(email).success ? null : "emailInvalid";
}

/** E-mail field and resend button for the expired, invalid and missing-link states. */
export function ResendVerificationForm() {
  const { t } = useTranslation("auth", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const resend = useResendVerification();
  const cooldown = useCooldown();

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<EmailError | null>(null);
  const [resent, setResent] = useState(false);
  const [failure, setFailure] = useState<FailureKind | null>(null);
  // Synchronous guard: `isPending` only updates after React re-renders.
  const inFlight = useRef(false);

  const blocked = resend.isPending || cooldown.active;

  const submit = () => {
    if (blocked || inFlight.current) return;
    const trimmed = email.trim();
    const problem = validate(trimmed);
    setEmailError(problem);
    if (problem !== null) return;
    inFlight.current = true;
    setResent(false);
    setFailure(null);
    resend.mutate(
      { email: trimmed },
      {
        onSettled: () => {
          inFlight.current = false;
        },
        onSuccess: () => setResent(true),
        onError: (error) => {
          if (
            isVerificationError(error) &&
            error.failure.kind === "rateLimited"
          )
            cooldown.start(error.failure.retryAfterSeconds);
          else
            setFailure(
              isVerificationError(error) && error.failure.kind === "offline"
                ? "offline"
                : "generic",
            );
        },
      },
    );
  };

  const errorText =
    cooldown.initial !== null
      ? t("verifyEmail.resend.errors.rateLimited", {
          seconds: cooldown.initial,
        })
      : failure !== null
        ? t(`verifyEmail.resend.errors.${failure}`)
        : undefined;

  const styles = StyleSheet.create({
    form: { gap: spacing.gutterMd },
    field: { gap: spacing.gutterXs },
    label: { ...typography.labelLg, color: colors.onSurfaceVariant },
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
    fieldError: { ...typography.labelMd, color: colors.error },
    formError: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
    },
    formErrorText: { ...typography.bodyMd, color: colors.onErrorContainer },
    cooldown: { ...typography.labelMd, color: colors.onSurfaceVariant },
    confirmation: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    submit: {
      minHeight: sizes.buttonPrimaryHeight,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      borderRadius: radii.default,
      backgroundColor: blocked
        ? colors.surfaceContainerHighest
        : colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    submitText: {
      ...typography.labelLg,
      color: blocked ? colors.outline : colors.onPrimary,
    },
  });

  return (
    <View style={styles.form}>
      <View style={styles.field}>
        <Text style={styles.label}>{t("verifyEmail.resend.emailLabel")}</Text>
        <TextInput
          accessibilityLabel={t("verifyEmail.resend.emailLabel")}
          aria-invalid={emailError !== null ? true : undefined}
          style={styles.input}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setEmailError(null);
          }}
          keyboardType="email-address"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {emailError !== null ? (
          <View testID="resend-verification-email-error">
            <Text style={styles.fieldError}>
              {t(`verifyEmail.resend.errors.${emailError}`)}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Always mounted and empty until success: a live region created already filled may not be announced. */}
      <View
        testID="resend-verification-confirmation"
        accessibilityLiveRegion="polite"
      >
        {resent ? (
          <Text style={styles.confirmation}>
            {t("verifyEmail.resend.resent")}
          </Text>
        ) : null}
      </View>

      {errorText ? (
        <View
          testID="resend-verification-error"
          accessibilityRole="alert"
          style={styles.formError}
        >
          <Text style={styles.formErrorText}>{errorText}</Text>
        </View>
      ) : null}

      {cooldown.active ? (
        <View testID="resend-verification-cooldown">
          <Text style={styles.cooldown}>
            {t("verifyEmail.resend.cooldown", { seconds: cooldown.remaining })}
          </Text>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: blocked, busy: resend.isPending }}
        disabled={blocked}
        onPress={submit}
        style={styles.submit}
      >
        <Text style={styles.submitText}>{t("verifyEmail.resend.submit")}</Text>
      </Pressable>
    </View>
  );
}
