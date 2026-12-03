import { useMutationState, useQueryClient } from "@tanstack/react-query";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { ResendVerificationForm } from "./ResendVerificationForm";
import { useSession } from "./useSession";
import {
  isVerificationError,
  useVerifyEmail,
  VERIFY_EMAIL_MUTATION_KEY,
} from "./verificationApi";

type Outcome =
  | "missing"
  | "verifying"
  | "verified"
  | "expired"
  | "invalid"
  | "offline"
  | "error";

type Attempt = {
  status: "idle" | "pending" | "success" | "error";
  error: unknown;
  token: string | undefined;
};

function outcomeOf(attempt: Attempt | undefined, fallback: Outcome): Outcome {
  if (attempt === undefined || attempt.status === "idle") return fallback;
  if (attempt.status === "pending") return "verifying";
  if (attempt.status === "success") return "verified";
  const kind = isVerificationError(attempt.error)
    ? attempt.error.failure.kind
    : null;
  return kind === "expired" || kind === "invalid" || kind === "offline"
    ? kind
    : "error";
}

/** Confirms the e-mail from the link (`/verify-email?token=`) and offers a resend otherwise. */
export function VerifyEmailScreen() {
  const { t } = useTranslation("auth", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { status } = useSession();
  const { token: rawToken } = useLocalSearchParams<{
    token?: string | string[];
  }>();
  const paramToken = (Array.isArray(rawToken) ? rawToken[0] : rawToken) || "";
  const verify = useVerifyEmail();

  // `router.replace` (token out of the URL) remounts this screen, so the outcome and the token
  // for the offline retry live in the mutation cache, not in component state. Never logged.
  const attempts = useMutationState<Attempt>({
    filters: { mutationKey: VERIFY_EMAIL_MUTATION_KEY },
    select: (mutation) => ({
      status: mutation.state.status,
      error: mutation.state.error,
      token: (mutation.state.variables as { token?: string } | undefined)
        ?.token,
    }),
  });
  const last = attempts[attempts.length - 1];

  const started = useRef(false);
  const cleaning = useRef(false);
  // Synchronous guard: `isPending` only updates after React re-renders.
  const inFlight = useRef(false);

  const post = (value: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    verify.mutate(
      { token: value },
      {
        onSettled: () => {
          inFlight.current = false;
          if (paramToken !== "") {
            cleaning.current = true;
            router.replace("/verify-email");
          }
        },
      },
    );
  };

  useEffect(() => {
    if (started.current || paramToken === "") return;
    started.current = true;
    // A token already sent (the URL came back with it) is never posted twice: just clean the URL.
    if (attempts.some((attempt) => attempt.token === paramToken)) {
      cleaning.current = true;
      router.replace("/verify-email");
      return;
    }
    post(paramToken);
    // Once per mount, guarded by the ref; `post` only reads refs and stable callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramToken]);

  // Leaving the screen for good drops the outcome, so a later visit without a link starts clean.
  // A request still pending is removed too: it finishes on its own (the `['me']` refresh still
  // runs) but no longer settles into the cache. The unmount caused by the URL clean-up keeps it
  // (it only happens after the request settled).
  useEffect(
    () => () => {
      if (cleaning.current) return;
      for (const mutation of queryClient.getMutationCache().findAll({
        mutationKey: VERIFY_EMAIL_MUTATION_KEY,
      })) {
        queryClient.getMutationCache().remove(mutation);
      }
    },
    [queryClient],
  );

  // With a token in the URL show the attempt for that token (still "verifying" before it starts).
  const current =
    paramToken === ""
      ? last
      : attempts.filter((attempt) => attempt.token === paramToken).at(-1);
  const outcome = outcomeOf(
    current,
    paramToken === "" ? "missing" : "verifying",
  );

  const retry = () => {
    if (last?.token !== undefined) post(last.token);
  };

  const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.gutterLg,
    },
    page: {
      width: "100%",
      maxWidth: sizes.compactContentMaxWidth,
      gap: spacing.gutterLg,
    },
    pageTitle: { ...typography.labelLg, color: colors.onSurfaceVariant },
    card: {
      width: "100%",
      maxWidth: sizes.compactContentMaxWidth,
      gap: spacing.gutterLg,
    },
    heading: { gap: spacing.gutterXs },
    title: { ...typography.headlineLg, color: colors.onSurface },
    body: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    verifying: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm,
    },
    error: {
      gap: spacing.gutterSm,
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
    },
    errorText: { ...typography.bodyMd, color: colors.onErrorContainer },
    button: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.onErrorContainer,
      alignItems: "center",
      justifyContent: "center",
    },
    buttonText: { ...typography.labelLg, color: colors.onErrorContainer },
    linkRow: {
      minHeight: sizes.touchTarget,
      alignItems: "flex-start",
      justifyContent: "center",
    },
    linkText: { ...typography.labelLg, color: colors.primary },
  });

  const heading = (title: string, body: string) => (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
    </View>
  );

  const resendState = (
    testID: string,
    key: "expired" | "invalid" | "missing",
  ) => (
    <View testID={testID} style={styles.card}>
      {heading(t(`verifyEmail.${key}.title`), t(`verifyEmail.${key}.body`))}
      <ResendVerificationForm />
    </View>
  );

  let content;
  if (outcome === "verifying") {
    content = (
      <View testID="verify-email-verifying" style={styles.verifying}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.body}>{t("verifyEmail.verifying")}</Text>
      </View>
    );
  } else if (outcome === "verified") {
    const signedIn = status === "signedIn";
    content = (
      <View testID="verify-email-verified" style={styles.card}>
        {heading(
          t("verifyEmail.verified.title"),
          t("verifyEmail.verified.body"),
        )}
        <Link href={signedIn ? "/" : "/login"} asChild>
          <Pressable accessibilityRole="link" style={styles.linkRow}>
            <Text style={styles.linkText}>
              {signedIn
                ? t("verifyEmail.verified.openLink")
                : t("verifyEmail.verified.loginLink")}
            </Text>
          </Pressable>
        </Link>
      </View>
    );
  } else if (outcome === "offline" || outcome === "error") {
    content = (
      <View
        testID={`verify-email-${outcome}`}
        accessibilityRole="alert"
        style={styles.error}
      >
        <Text style={styles.errorText}>
          {t(
            outcome === "offline"
              ? "verifyEmail.errors.offline"
              : "verifyEmail.errors.generic",
          )}
        </Text>
        {outcome === "offline" ? (
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={styles.button}
          >
            <Text style={styles.buttonText}>{t("verifyEmail.retry")}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  } else {
    content = resendState(`verify-email-${outcome}`, outcome);
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.page}>
        <Text accessibilityRole="header" style={styles.pageTitle}>
          {t("verifyEmail.title")}
        </Text>
        {content}
      </View>
    </ScrollView>
  );
}
