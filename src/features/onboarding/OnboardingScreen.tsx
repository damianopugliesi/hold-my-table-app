import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ErrorState } from "@/components/ErrorState";
import { Icon } from "@/components/Icon";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ReadOnlyNotice } from "@/components/ReadOnlyNotice";
import { useMe } from "@/features/auth/useMe";
import { useRole } from "@/features/auth/useRole";
import { ApiProblemError, isNetworkError, traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { useOnboarding, usePublish, type OnboardingStep } from "./api";

const STEP_KEYS: readonly OnboardingStep[] = ["emailVerified", "profile", "hasTable", "hasShift"];

/** Where each to-do step is completed; the e-mail step has no action (the banner resends). */
const STEP_LINKS = {
  profile: "/settings/restaurant",
  hasTable: "/layout",
  hasShift: "/settings/hours",
} as const;

type PublishFailure =
  | { kind: "incomplete"; missing: OnboardingStep[] }
  | { kind: "emailNotVerified" }
  | { kind: "forbidden" }
  | { kind: "offline" }
  | { kind: "generic"; traceId?: string };

function classify(error: unknown): PublishFailure {
  if (isNetworkError(error)) return { kind: "offline" };
  if (error instanceof ApiProblemError) {
    if (error.status === 422 && error.code === "ONBOARDING_INCOMPLETE")
      return { kind: "incomplete", missing: error.missingSteps };
    if (error.status === 403 && error.code === "EMAIL_NOT_VERIFIED")
      return { kind: "emailNotVerified" };
    if (error.status === 403 && error.code === "FORBIDDEN") return { kind: "forbidden" };
  }
  return { kind: "generic", traceId: traceIdOf(error) };
}

/** Onboarding checklist: four steps, the publish action (OWNER) and the published state. */
export function OnboardingScreen() {
  const { t } = useTranslation("onboarding", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const queryClient = useQueryClient();
  const onboarding = useOnboarding();
  const publish = usePublish();
  const me = useMe();
  const { role, canEdit } = useRole();
  // Read only: `useRole` requests the restaurant when there are several memberships.
  const restaurant = useQuery<{ id: string }>({
    queryKey: ["restaurant"],
    queryFn: skipToken,
  });
  const inFlight = useRef(false);
  const [failure, setFailure] = useState<PublishFailure | null>(null);

  const memberships = me.data?.memberships ?? [];
  const membership =
    memberships.length === 1
      ? memberships[0]
      : memberships.find((m) => m.restaurantId === restaurant.data?.id);

  const data = onboarding.data;
  const doneCount = data ? STEP_KEYS.filter((key) => data.steps[key]).length : 0;
  const published = data?.published === true;
  const readOnly = (role !== undefined && !canEdit) || failure?.kind === "forbidden";
  const offline =
    failure?.kind === "offline" ||
    (data === undefined && onboarding.isError && isNetworkError(onboarding.error));

  const onPublish = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setFailure(null);
    try {
      await publish.mutateAsync();
    } catch (error) {
      const next = classify(error);
      setFailure(next);
      if (next.kind === "incomplete")
        void queryClient.invalidateQueries({ queryKey: ["restaurant", "onboarding"] });
      if (next.kind === "forbidden") void queryClient.invalidateQueries({ queryKey: ["me"] });
    } finally {
      inFlight.current = false;
    }
  };

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.pageMarginMobile, gap: spacing.gutterMd },
    title: { ...typography.headlineMd, color: colors.onBackground },
    name: { ...typography.titleMd, color: colors.onSurfaceVariant },
    progress: { ...typography.labelLg, color: colors.onSurfaceVariant },
    list: {
      borderRadius: radii.lg,
      backgroundColor: colors.surfaceContainerLowest,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      overflow: "hidden",
    },
    step: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterMd,
      padding: spacing.gutterMd,
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.outlineVariant },
    stepBody: { flex: 1, gap: spacing.gutterXs },
    stepTitle: { ...typography.bodyLg, color: colors.onSurface },
    stepStatus: { ...typography.labelMd, color: colors.onSurfaceVariant },
    stepDetail: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    link: {
      minHeight: sizes.touchTarget,
      justifyContent: "center",
      paddingHorizontal: spacing.gutterSm,
    },
    linkText: { ...typography.labelLg, color: colors.primary },
    alert: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
      gap: spacing.gutterXs,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    button: {
      minHeight: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.gutterLg,
      borderRadius: radii.default,
      backgroundColor: colors.primary,
    },
    buttonDisabled: { backgroundColor: colors.surfaceContainerHigh },
    buttonText: { ...typography.labelLg, color: colors.onPrimary },
    buttonTextDisabled: { color: colors.outline },
    status: { gap: spacing.gutterSm },
    statusText: { ...typography.titleMd, color: colors.onSurface },
  });

  const publishDisabled = data?.complete !== true || publish.isPending;

  const alertTexts: string[] = [];
  if (failure?.kind === "incomplete") {
    alertTexts.push(t("errors.ONBOARDING_INCOMPLETE"));
    alertTexts.push(failure.missing.map((key) => t(`steps.${key}.title`)).join(", "));
  } else if (failure?.kind === "emailNotVerified") {
    alertTexts.push(t("errors.EMAIL_NOT_VERIFIED"));
  } else if (failure?.kind === "generic") {
    alertTexts.push(i18n.t("common:errors.generic"));
    if (failure.traceId) alertTexts.push(`${tc("state.traceId")}: ${failure.traceId}`);
  }

  let body;
  if (data === undefined) {
    if (onboarding.isPending) body = <LoadingState />;
    else if (offline) body = null;
    else
      body = (
        <ErrorState
          onRetry={() => void onboarding.refetch()}
          traceId={traceIdOf(onboarding.error)}
        />
      );
  } else {
    body = (
      <>
        <Text style={styles.progress}>
          {t("progress", { done: doneCount, total: STEP_KEYS.length })}
        </Text>
        <View style={styles.list}>
          {STEP_KEYS.map((key, index) => {
            const done = data.steps[key];
            const href = key === "emailVerified" ? undefined : STEP_LINKS[key];
            return (
              <View
                key={key}
                testID={`onboarding-step-${key}`}
                style={[styles.step, index > 0 && styles.divider]}
              >
                <Icon
                  name={done ? "check_circle" : "radio_button_unchecked"}
                  color={done ? colors.primary : colors.outline}
                />
                <View style={styles.stepBody}>
                  <Text style={styles.stepTitle}>{t(`steps.${key}.title`)}</Text>
                  <Text style={styles.stepStatus}>
                    {done ? t("stepStatus.done") : t("stepStatus.todo")}
                  </Text>
                  {key === "emailVerified" && me.data ? (
                    <Text style={styles.stepDetail}>{me.data.email}</Text>
                  ) : null}
                </View>
                {!done && href !== undefined ? (
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={t(`steps.${key as keyof typeof STEP_LINKS}.action`)}
                    onPress={() => router.push(href as never)}
                    style={styles.link}
                  >
                    <Text style={styles.linkText}>
                      {t(`steps.${key as keyof typeof STEP_LINKS}.action`)}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
        {published ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t("publish.goToToday")}
            onPress={() => router.push("/" as never)}
            style={styles.button}
          >
            <Text style={styles.buttonText}>{t("publish.goToToday")}</Text>
          </Pressable>
        ) : canEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("publish.button")}
            accessibilityState={{ disabled: publishDisabled, busy: publish.isPending }}
            disabled={publishDisabled}
            onPress={() => void onPublish()}
            style={[styles.button, publishDisabled && styles.buttonDisabled]}
          >
            <Text style={[styles.buttonText, publishDisabled && styles.buttonTextDisabled]}>
              {t("publish.button")}
            </Text>
          </Pressable>
        ) : null}
      </>
    );
  }

  return (
    <View testID="onboarding-screen" style={styles.root}>
      <OfflineBanner offline={offline} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("title")}
        </Text>
        {membership ? <Text style={styles.name}>{membership.restaurantName}</Text> : null}
        {readOnly ? <ReadOnlyNotice /> : null}
        {alertTexts.length > 0 ? (
          <View
            testID="onboarding-form-error"
            accessible
            accessibilityRole="alert"
            style={styles.alert}
          >
            {alertTexts.map((text) => (
              <Text key={text} style={styles.alertText}>
                {text}
              </Text>
            ))}
          </View>
        ) : null}
        {/* Always mounted and empty until published: a live region created filled may not be announced. */}
        <View testID="onboarding-status" accessibilityLiveRegion="polite" style={styles.status}>
          {published ? <Text style={styles.statusText}>{t("publish.published")}</Text> : null}
        </View>
        {body}
      </ScrollView>
    </View>
  );
}
