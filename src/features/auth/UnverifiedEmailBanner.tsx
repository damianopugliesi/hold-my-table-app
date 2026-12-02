import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { useCooldown } from "./rateLimit";
import { useMe } from "./useMe";
import { isVerificationError, useResendVerification } from "./verificationApi";

type FailureKind = "offline" | "generic";

/** Reminder for a signed-in user whose e-mail is not verified; renders nothing otherwise. */
export function UnverifiedEmailBanner() {
  const { t } = useTranslation("auth", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const { data: me } = useMe();
  const resend = useResendVerification();
  const cooldown = useCooldown();

  const [resent, setResent] = useState(false);
  const [failure, setFailure] = useState<FailureKind | null>(null);
  // Synchronous guard: `isPending` only updates after React re-renders.
  const inFlight = useRef(false);

  if (me === undefined || me.emailVerified) return null;

  const blocked = resend.isPending || cooldown.active;

  const onResend = () => {
    if (blocked || inFlight.current) return;
    inFlight.current = true;
    setResent(false);
    setFailure(null);
    resend.mutate(
      { email: me.email },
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
      ? t("banner.errors.rateLimited", { seconds: cooldown.initial })
      : failure !== null
        ? t(`banner.errors.${failure}`)
        : undefined;

  const styles = StyleSheet.create({
    banner: {
      padding: spacing.gutterMd,
      gap: spacing.gutterSm,
      backgroundColor: colors.surfaceContainerHigh,
      borderBottomWidth: 1,
      borderBottomColor: colors.outlineVariant,
    },
    title: { ...typography.labelLg, color: colors.onSurface },
    body: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    confirmation: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    error: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
    },
    errorText: { ...typography.bodyMd, color: colors.onErrorContainer },
    cooldown: { ...typography.labelMd, color: colors.onSurfaceVariant },
    button: {
      minHeight: sizes.touchTarget,
      alignSelf: "flex-start",
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: blocked ? colors.outlineVariant : colors.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    buttonText: {
      ...typography.labelLg,
      color: blocked ? colors.outline : colors.primary,
    },
  });

  return (
    <View testID="unverified-email-banner" style={styles.banner}>
      <Text style={styles.title}>{t("banner.title")}</Text>
      <Text style={styles.body}>{t("banner.body")}</Text>

      {/* Always mounted and empty until success: a live region created already filled may not be announced. */}
      <View
        testID="unverified-banner-confirmation"
        accessibilityLiveRegion="polite"
      >
        {resent ? (
          <Text style={styles.confirmation}>{t("banner.resent")}</Text>
        ) : null}
      </View>

      {errorText ? (
        <View
          testID="unverified-banner-error"
          accessibilityRole="alert"
          style={styles.error}
        >
          <Text style={styles.errorText}>{errorText}</Text>
        </View>
      ) : null}

      {cooldown.active ? (
        <View testID="unverified-banner-cooldown">
          <Text style={styles.cooldown}>
            {t("banner.cooldown", { seconds: cooldown.remaining })}
          </Text>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: blocked, busy: resend.isPending }}
        disabled={blocked}
        onPress={onResend}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{t("banner.resend")}</Text>
      </Pressable>
    </View>
  );
}
