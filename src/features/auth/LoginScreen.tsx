import { zodResolver } from "@hookform/resolvers/zod";
import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ElementRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { i18n } from "@/i18n";
import { useBreakpoint, useTheme } from "@/theme";

import {
  isLoginMessageKey,
  loginSchema,
  type LoginValues,
} from "./loginSchema";
import { isLoginError, useLogin } from "./useLogin";

type FieldErrors = { email?: string; password?: string };
type FormFailure = "invalidCredentials" | "offline" | "generic";

/** Login form (spec screen 1): e-mail, password with show / hide, submit. */
export function LoginScreen() {
  const { t } = useTranslation("auth", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const expanded = useBreakpoint() === "expanded";
  const { reason } = useLocalSearchParams<{ reason?: string | string[] }>();
  const login = useLogin();

  const [showPassword, setShowPassword] = useState(false);
  const [formFailure, setFormFailure] = useState<FormFailure | null>(null);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [cooldown, setCooldown] = useState(0);
  // Seconds announced by the (stable) rate-limit alert; the live countdown is separate.
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | null>(null);
  const inFlight = useRef(false);
  const [cooldownEnd, setCooldownEnd] = useState<number | null>(null);
  const passwordRef = useRef<ElementRef<typeof TextInput>>(null);

  const { control, handleSubmit, setValue, formState } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  // Rate limit: count down to a deadline, so a throttled timer cannot stretch the wait.
  useEffect(() => {
    if (cooldownEnd === null) return undefined;
    const tick = () => {
      const left = Math.ceil((cooldownEnd - Date.now()) / 1000);
      if (left <= 0) {
        setCooldownEnd(null);
        setCooldown(0);
        setRateLimitSeconds(null);
      } else {
        setCooldown(left);
      }
    };
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [cooldownEnd]);

  const blocked = login.isPending || cooldown > 0;

  const onValid = (values: LoginValues) => {
    // The ref guards synchronously: `blocked` only updates after React re-renders.
    if (blocked || inFlight.current) return;
    inFlight.current = true;
    setFormFailure(null);
    setServerErrors({});
    login.mutate(values, {
      onSettled: () => {
        inFlight.current = false;
      },
      onError: (error) => {
        if (!isLoginError(error)) {
          setFormFailure("generic");
          return;
        }
        const { failure } = error;
        if (failure.kind === "invalidCredentials") {
          setValue("password", "");
          setFormFailure("invalidCredentials");
        } else if (failure.kind === "rateLimited") {
          setRateLimitSeconds(failure.retryAfterSeconds);
          setCooldown(failure.retryAfterSeconds);
          setCooldownEnd(Date.now() + failure.retryAfterSeconds * 1000);
        } else if (failure.kind === "validation") {
          const next: FieldErrors = {};
          for (const item of failure.errors) {
            if (item.field === "email") next.email = item.message;
            else if (item.field === "password") next.password = item.message;
          }
          if (next.email === undefined && next.password === undefined)
            setFormFailure("generic");
          setServerErrors(next);
        } else {
          setFormFailure(failure.kind);
        }
      },
    });
  };
  const submit = () => handleSubmit(onValid)();

  const fieldMessage = (message: string | undefined) => {
    if (message === undefined) return undefined;
    return t(isLoginMessageKey(message) ? message : "login.errors.generic");
  };
  const emailError =
    serverErrors.email ?? fieldMessage(formState.errors.email?.message);
  const passwordError =
    serverErrors.password ?? fieldMessage(formState.errors.password?.message);
  const formError =
    rateLimitSeconds !== null
      ? t("login.errors.rateLimited", { seconds: rateLimitSeconds })
      : formFailure !== null
        ? t(`login.errors.${formFailure}`)
        : undefined;
  const expired = reason === "expired";

  const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: colors.background },
    page: {
      flexGrow: 1,
      flexDirection: expanded ? "row" : "column",
      justifyContent: expanded ? "flex-start" : "center",
    },
    brandPanel: {
      flex: 1,
      backgroundColor: colors.surfaceContainerLowest,
      borderRightWidth: 1,
      borderRightColor: colors.outlineVariant,
      padding: spacing.gutterXl,
      justifyContent: "space-between",
      gap: spacing.gutterXl,
    },
    brandHeader: {
      alignItems: expanded ? "flex-start" : "center",
      paddingHorizontal: expanded ? 0 : spacing.gutterLg,
      paddingTop: expanded ? 0 : spacing.gutterLg,
      gap: spacing.gutterMd,
    },
    brandRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm,
    },
    mark: {
      width: sizes.appMark,
      height: sizes.appMark,
      borderRadius: radii.sm,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    brandName: { ...typography.headlineMd, color: colors.onSurface },
    brandHeadlineMobile: {
      ...typography.headlineLg,
      color: colors.onSurface,
      textAlign: "center",
    },
    brandCopy: {
      gap: spacing.gutterMd,
      maxWidth: sizes.compactContentMaxWidth,
    },
    brandHeadline: { ...typography.displayLg, color: colors.onSurface },
    brandBody: { ...typography.bodyLg, color: colors.onSurfaceVariant },
    brandNoteRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm,
    },
    brandDot: {
      width: spacing.gutterSm2,
      height: spacing.gutterSm2,
      borderRadius: radii.full,
      backgroundColor: colors.tertiary,
    },
    brandNote: { ...typography.labelMd, color: colors.onSurfaceVariant },
    main: {
      flex: expanded ? 1 : undefined,
      alignItems: "center",
      justifyContent: "center",
      padding: expanded ? spacing.gutterXl : spacing.gutterLg,
    },
    card: {
      width: "100%",
      maxWidth: sizes.compactContentMaxWidth,
      gap: spacing.gutterLg,
    },
    heading: { gap: spacing.gutterXs },
    title: { ...typography.headlineLg, color: colors.onSurface },
    subtitle: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    notice: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.surfaceContainerHigh,
    },
    noticeText: { ...typography.bodyMd, color: colors.onSurface },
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
    inputPassword: { paddingRight: sizes.touchTarget + spacing.gutterXs },
    passwordRow: { justifyContent: "center" },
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
    formError: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
    },
    cooldown: { ...typography.labelMd, color: colors.onSurfaceVariant },
    formErrorText: { ...typography.bodyMd, color: colors.onErrorContainer },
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

  const brandMark = (
    <View style={styles.brandRow}>
      <View style={styles.mark}>
        <MaterialIcons
          name="table-restaurant"
          size={sizes.iconMd}
          color={colors.onPrimary}
        />
      </View>
      <Text style={styles.brandName}>{t("login.brandName")}</Text>
    </View>
  );

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      {expanded ? (
        <View style={styles.brandPanel}>
          {brandMark}
          <View style={styles.brandCopy}>
            <Text accessibilityRole="header" style={styles.brandHeadline}>
              {t("login.brandHeadline")}
            </Text>
            <Text style={styles.brandBody}>{t("login.brandBody")}</Text>
          </View>
          <View style={styles.brandNoteRow}>
            <View style={styles.brandDot} />
            <Text style={styles.brandNote}>{t("login.brandNote")}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.brandHeader}>
          {brandMark}
          <Text style={styles.brandHeadlineMobile}>
            {t("login.brandHeadline")}
          </Text>
        </View>
      )}

      <View style={styles.main}>
        <View style={styles.card}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>
              {t("login.title")}
            </Text>
            <Text style={styles.subtitle}>{t("login.subtitle")}</Text>
          </View>

          {expired ? (
            <View style={styles.notice} accessibilityLiveRegion="polite">
              <Text style={styles.noticeText}>{t("login.expiredNotice")}</Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={styles.label}>{t("login.emailLabel")}</Text>
              <Controller
                control={control}
                name="email"
                render={({ field }) => (
                  <TextInput
                    accessibilityLabel={t("login.emailLabel")}
                    aria-invalid={emailError ? true : undefined}
                    style={styles.input}
                    value={field.value}
                    onChangeText={(value) => {
                      field.onChange(value);
                      setFormFailure(null);
                      setServerErrors((prev) => ({
                        ...prev,
                        email: undefined,
                      }));
                    }}
                    onBlur={field.onBlur}
                    placeholder={t("login.emailPlaceholder")}
                    placeholderTextColor={colors.onSurfaceVariant}
                    keyboardType="email-address"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="username"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                )}
              />
              {emailError ? (
                <View testID="login-email-error">
                  <Text style={styles.fieldError}>{emailError}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>{t("login.passwordLabel")}</Text>
              <View style={styles.passwordRow}>
                <Controller
                  control={control}
                  name="password"
                  render={({ field }) => (
                    <TextInput
                      ref={passwordRef}
                      accessibilityLabel={t("login.passwordLabel")}
                      aria-invalid={passwordError ? true : undefined}
                      style={[styles.input, styles.inputPassword]}
                      value={field.value}
                      onChangeText={(value) => {
                        field.onChange(value);
                        setFormFailure(null);
                        setServerErrors((prev) => ({
                          ...prev,
                          password: undefined,
                        }));
                      }}
                      onBlur={field.onBlur}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="current-password"
                      textContentType="password"
                      returnKeyType="go"
                      onSubmitEditing={() => void submit()}
                    />
                  )}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword
                      ? t("login.hidePassword")
                      : t("login.showPassword")
                  }
                  onPress={() => setShowPassword((value) => !value)}
                  style={styles.toggle}
                >
                  <MaterialIcons
                    name={showPassword ? "visibility-off" : "visibility"}
                    size={sizes.iconMd}
                    color={colors.onSurfaceVariant}
                  />
                </Pressable>
              </View>
              {passwordError ? (
                <View testID="login-password-error">
                  <Text style={styles.fieldError}>{passwordError}</Text>
                </View>
              ) : null}
            </View>

            {formError ? (
              <View
                testID="login-form-error"
                accessibilityRole="alert"
                style={styles.formError}
              >
                <Text style={styles.formErrorText}>{formError}</Text>
              </View>
            ) : null}

            {cooldown > 0 ? (
              <View testID="login-cooldown">
                <Text style={styles.cooldown}>
                  {t("login.cooldown", { seconds: cooldown })}
                </Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: blocked, busy: login.isPending }}
              disabled={blocked}
              onPress={() => void submit()}
              style={styles.submit}
            >
              <Text style={styles.submitText}>{t("login.submit")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
