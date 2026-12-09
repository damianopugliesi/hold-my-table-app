import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { BackButton } from "@/components/BackButton";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ReadOnlyNotice } from "@/components/ReadOnlyNotice";
import { useRole } from "@/features/auth/useRole";
import { ApiProblemError, isNetworkError, traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { RESTAURANT_KEY, useRestaurant, useUpdateRestaurant, type Restaurant } from "./api";
import { isRestaurantMessageKey, restaurantSchema } from "./restaurantSchema";

const FIELDS = ["name", "phone", "addressLine", "city", "postalCode"] as const;
type Field = (typeof FIELDS)[number];
type Draft = Record<Field, string>;
type FieldErrors = Partial<Record<Field, string>>;

type Failure = { kind: "conflict" } | { kind: "generic"; traceId?: string } | { kind: "offline" };

const isField = (value: string): value is Field => FIELDS.some((field) => field === value);

const serverDraft = (restaurant: Restaurant): Draft => ({
  name: restaurant.name,
  phone: restaurant.phone ?? "",
  addressLine: restaurant.addressLine ?? "",
  city: restaurant.city ?? "",
  postalCode: restaurant.postalCode ?? "",
});

const subscribeOnline = (listener: () => void) => onlineManager.subscribe(listener);
const readOnline = () => onlineManager.isOnline();

/**
 * Restaurant essentials of the `profile` onboarding step (task 03-05). No Locale design exists
 * (review M10): the layout reuses the Regole form (sections, inputs, "Salva modifiche" /
 * "Annulla"). Only the OWNER edits; other roles read the values as text.
 */
export function RestaurantScreen() {
  const { t } = useTranslation("settings", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const client = useQueryClient();
  const role = useRole();
  // Wait for the role: with several memberships `useRole` reads the same key first.
  const restaurant = useRestaurant(!role.isLoading);
  const update = useUpdateRestaurant();
  const online = useSyncExternalStore(subscribeOnline, readOnline, readOnline);

  // `null` = nothing typed yet: the inputs show the server values.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const inFlight = useRef(false);

  const canEdit = role.canEdit && !forbidden;
  const showNotice = forbidden || (!role.isLoading && !role.canEdit);
  const readFailedOffline = restaurant.isError && isNetworkError(restaurant.error);
  const offline = !online || readFailedOffline || failure?.kind === "offline";

  const values: Draft | null =
    draft ?? (restaurant.data === undefined ? null : serverDraft(restaurant.data));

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
    inputInvalid: { borderColor: colors.error },
    fieldError: { ...typography.labelMd, color: colors.error },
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
    actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.gutterSm2 },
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

  const change = (field: Field, value: string) => {
    if (values === null) return;
    setDraft({ ...values, [field]: value });
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const cancel = () => {
    setDraft(null);
    setFieldErrors({});
    setFailure(null);
    setStatus("");
  };

  const submit = async () => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || values === null || !canEdit || !onlineManager.isOnline()) return;
    setStatus("");
    setFailure(null);
    const parsed = restaurantSchema.safeParse(values);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if (isField(field) && next[field] === undefined && isRestaurantMessageKey(issue.message))
          next[field] = t(issue.message);
      }
      setFieldErrors(next);
      return;
    }
    inFlight.current = true;
    setPending(true);
    setFieldErrors({});
    try {
      await update.mutateAsync(parsed.data);
      setDraft(parsed.data);
      setStatus(t("restaurant.saved"));
    } catch (error) {
      if (!(error instanceof ApiProblemError)) {
        setFailure({ kind: "offline" });
      } else if (error.status === 403 && error.code === "FORBIDDEN") {
        setForbidden(true);
        void client.invalidateQueries({ queryKey: ["me"] });
      } else if (error.code === "CONCURRENT_MODIFICATION") {
        // Wait for the fresh version so the next save does not fail again.
        await client.refetchQueries({ queryKey: RESTAURANT_KEY, exact: true });
        setFailure({ kind: "conflict" });
      } else if (error.status === 400 && error.errors.length > 0) {
        const next: FieldErrors = {};
        for (const item of error.errors)
          if (isField(item.field) && next[item.field] === undefined)
            next[item.field] = item.message;
        setFieldErrors(next);
        if (Object.keys(next).length === 0)
          setFailure({ kind: "generic", traceId: error.traceId ?? undefined });
      } else {
        setFailure({ kind: "generic", traceId: error.traceId ?? undefined });
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };
  const submitNow = () => void submit();

  let body;
  if (restaurant.isError && !readFailedOffline) {
    body = (
      <ErrorState onRetry={() => void restaurant.refetch()} traceId={traceIdOf(restaurant.error)} />
    );
  } else if (readFailedOffline) {
    body = null;
  } else if (values === null || role.isLoading) {
    body = <LoadingState />;
  } else if (!canEdit) {
    body = (
      <View style={styles.section}>
        {FIELDS.map((field) => (
          <View key={field} style={styles.field}>
            <Text style={styles.label}>{t(`restaurant.form.${field}`)}</Text>
            <Text style={styles.value}>
              {values[field] === "" ? t("restaurant.emptyValue") : values[field]}
            </Text>
          </View>
        ))}
      </View>
    );
  } else {
    body = (
      <>
        <View style={styles.section}>
          {FIELDS.map((field) => {
            const error = fieldErrors[field];
            return (
              <View key={field} style={styles.field}>
                <Text style={styles.label}>{t(`restaurant.form.${field}`)}</Text>
                <TextInput
                  accessibilityLabel={t(`restaurant.form.${field}`)}
                  aria-invalid={error === undefined ? undefined : true}
                  style={[styles.input, error === undefined ? null : styles.inputInvalid]}
                  value={values[field]}
                  onChangeText={(value) => change(field, value)}
                  keyboardType={field === "phone" ? "phone-pad" : "default"}
                  autoCapitalize={field === "phone" ? "none" : "sentences"}
                  returnKeyType={field === "postalCode" ? "done" : "next"}
                  onSubmitEditing={field === "postalCode" ? submitNow : undefined}
                />
                {error === undefined ? null : (
                  <View testID={`restaurant-${field}-error`}>
                    <Text style={styles.fieldError}>{error}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("restaurant.actions.cancel")}
            onPress={cancel}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t("restaurant.actions.cancel")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("restaurant.actions.save")}
            accessibilityState={{ disabled: pending || !online, busy: pending }}
            disabled={pending || !online}
            onPress={submitNow}
            style={styles.primary}
          >
            <Text style={styles.primaryText}>{t("restaurant.actions.save")}</Text>
          </Pressable>
        </View>
      </>
    );
  }

  return (
    <View testID="restaurant-screen" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <BackButton fallbackHref="/settings" />
        <Text accessibilityRole="header" style={styles.title}>
          {t("restaurant.title")}
        </Text>
        <OfflineBanner offline={offline} />
        {showNotice ? <ReadOnlyNotice /> : null}
        {failure === null || failure.kind === "offline" ? null : (
          <View testID="restaurant-form-error" accessibilityRole="alert" style={styles.alert}>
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
        <View testID="restaurant-status" accessibilityLiveRegion="polite">
          {status === "" ? null : <Text style={styles.status}>{status}</Text>}
        </View>
        {body}
      </ScrollView>
    </View>
  );
}
