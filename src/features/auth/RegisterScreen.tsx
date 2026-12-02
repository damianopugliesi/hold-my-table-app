import { zodResolver } from "@hookform/resolvers/zod";
import { MaterialIcons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useRef, useState, type ElementRef } from "react";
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

import { useCooldown } from "./rateLimit";
import {
  isRegisterMessageKey,
  registerSchema,
  type RegisterValues,
} from "./registerSchema";
import {
  isVerificationError,
  useRegister,
  useResendVerification,
} from "./verificationApi";

type FieldName = keyof RegisterValues;
type FieldErrors = Partial<Record<FieldName, string>>;
type FailureKind = "offline" | "generic";

function failureKind(error: unknown): FailureKind {
  return isVerificationError(error) && error.failure.kind === "offline"
    ? "offline"
    : "generic";
}

/** Sign-up form (spec screen 2); after a 201 it asks the user to check the inbox. */
export function RegisterScreen() {
  const { t } = useTranslation("auth", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const expanded = useBreakpoint() === "expanded";
  const register = useRegister();
  const resend = useResendVerification();

  const [showPassword, setShowPassword] = useState(false);
  const [formFailure, setFormFailure] = useState<
    FailureKind | "generic" | null
  >(null);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  // Kept in component state only: the e-mail never goes in the URL.
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [resendFailure, setResendFailure] = useState<FailureKind | null>(null);
  const formCooldown = useCooldown();
  const resendCooldown = useCooldown();
  // The refs guard synchronously: `isPending` only updates after React re-renders.
  const inFlight = useRef(false);
  const resendInFlight = useRef(false);
  const emailRef = useRef<ElementRef<typeof TextInput>>(null);
  const passwordRef = useRef<ElementRef<typeof TextInput>>(null);
  const restaurantRef = useRef<ElementRef<typeof TextInput>>(null);

  const { control, handleSubmit, formState } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      restaurantName: "",
    },
  });

  const blocked = register.isPending || formCooldown.active;
  const resendBlocked = resend.isPending || resendCooldown.active;

  const onValid = (values: RegisterValues) => {
    if (blocked || inFlight.current) return;
    inFlight.current = true;
    setFormFailure(null);
    setServerErrors({});
    register.mutate(
      { ...values, locale: i18n.language === "en" ? "en" : "it" },
      {
        onSettled: () => {
          inFlight.current = false;
        },
        onSuccess: () => setSentTo(values.email),
        onError: (error) => {
          if (!isVerificationError(error)) {
            setFormFailure("generic");
            return;
          }
          const { failure } = error;
          if (failure.kind === "rateLimited") {
            formCooldown.start(failure.retryAfterSeconds);
          } else if (failure.kind === "validation") {
            const next: FieldErrors = {};
            for (const item of failure.errors) {
              if (
                item.field === "fullName" ||
                item.field === "email" ||
                item.field === "password" ||
                item.field === "restaurantName"
              )
                next[item.field] = item.message;
            }
            if (Object.keys(next).length === 0) setFormFailure("generic");
            setServerErrors(next);
          } else {
            setFormFailure(failure.kind === "offline" ? "offline" : "generic");
          }
        },
      },
    );
  };
  const submit = () => handleSubmit(onValid)();

  const onResend = () => {
    if (sentTo === null || resendBlocked || resendInFlight.current) return;
    resendInFlight.current = true;
    setResent(false);
    setResendFailure(null);
    resend.mutate(
      { email: sentTo },
      {
        onSettled: () => {
          resendInFlight.current = false;
        },
        onSuccess: () => setResent(true),
        onError: (error) => {
          if (
            isVerificationError(error) &&
            error.failure.kind === "rateLimited"
          )
            resendCooldown.start(error.failure.retryAfterSeconds);
          else setResendFailure(failureKind(error));
        },
      },
    );
  };

  const fieldMessage = (message: string | undefined) => {
    if (message === undefined) return undefined;
    return t(
      isRegisterMessageKey(message) ? message : "register.errors.generic",
    );
  };
  const errorFor = (name: FieldName) =>
    serverErrors[name] ?? fieldMessage(formState.errors[name]?.message);
  const clearServerError = (name: FieldName) => {
    setFormFailure(null);
    setServerErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const fullNameError = errorFor("fullName");
  const emailError = errorFor("email");
  const passwordError = errorFor("password");
  const restaurantNameError = errorFor("restaurantName");

  const formError =
    formCooldown.initial !== null
      ? t("register.errors.rateLimited", { seconds: formCooldown.initial })
      : formFailure !== null
        ? t(`register.errors.${formFailure}`)
        : undefined;
  const resendError =
    resendCooldown.initial !== null
      ? t("register.errors.rateLimited", { seconds: resendCooldown.initial })
      : resendFailure !== null
        ? t(`register.errors.${resendFailure}`)
        : undefined;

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
    secondary: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: resendBlocked ? colors.outlineVariant : colors.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    secondaryText: {
      ...typography.labelLg,
      color: resendBlocked ? colors.outline : colors.primary,
    },
    linkRow: {
      minHeight: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
    },
    linkText: { ...typography.labelLg, color: colors.primary },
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
          {sentTo !== null ? (
            <View testID="register-success" style={styles.form}>
              <View style={styles.heading}>
                <Text accessibilityRole="header" style={styles.title}>
                  {t("register.success.title")}
                </Text>
                <Text style={styles.subtitle}>
                  {t("register.success.body", { email: sentTo })}
                </Text>
              </View>

              {resent ? (
                <View accessibilityLiveRegion="polite">
                  <Text style={styles.confirmation}>
                    {t("register.success.resent")}
                  </Text>
                </View>
              ) : null}

              {resendError ? (
                <View
                  testID="register-resend-error"
                  accessibilityRole="alert"
                  style={styles.formError}
                >
                  <Text style={styles.formErrorText}>{resendError}</Text>
                </View>
              ) : null}

              {resendCooldown.active ? (
                <View testID="register-resend-cooldown">
                  <Text style={styles.cooldown}>
                    {t("register.cooldown", {
                      seconds: resendCooldown.remaining,
                    })}
                  </Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: resendBlocked,
                  busy: resend.isPending,
                }}
                disabled={resendBlocked}
                onPress={onResend}
                style={styles.secondary}
              >
                <Text style={styles.secondaryText}>
                  {t("register.success.resend")}
                </Text>
              </Pressable>

              <Link href="/login" asChild>
                <Pressable accessibilityRole="link" style={styles.linkRow}>
                  <Text style={styles.linkText}>
                    {t("register.success.loginLink")}
                  </Text>
                </Pressable>
              </Link>
            </View>
          ) : (
            <>
              <View style={styles.heading}>
                <Text accessibilityRole="header" style={styles.title}>
                  {t("register.title")}
                </Text>
                <Text style={styles.subtitle}>{t("register.subtitle")}</Text>
              </View>

              <View style={styles.form}>
                <View style={styles.field}>
                  <Text style={styles.label}>
                    {t("register.fullNameLabel")}
                  </Text>
                  <Controller
                    control={control}
                    name="fullName"
                    render={({ field }) => (
                      <TextInput
                        accessibilityLabel={t("register.fullNameLabel")}
                        aria-invalid={fullNameError ? true : undefined}
                        style={styles.input}
                        value={field.value}
                        onChangeText={(value) => {
                          field.onChange(value);
                          clearServerError("fullName");
                        }}
                        onBlur={field.onBlur}
                        placeholder={t("register.fullNamePlaceholder")}
                        placeholderTextColor={colors.onSurfaceVariant}
                        autoCapitalize="words"
                        autoComplete="name"
                        textContentType="name"
                        returnKeyType="next"
                        onSubmitEditing={() => emailRef.current?.focus()}
                      />
                    )}
                  />
                  {fullNameError ? (
                    <View testID="register-fullName-error">
                      <Text style={styles.fieldError}>{fullNameError}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>{t("register.emailLabel")}</Text>
                  <Controller
                    control={control}
                    name="email"
                    render={({ field }) => (
                      <TextInput
                        ref={emailRef}
                        accessibilityLabel={t("register.emailLabel")}
                        aria-invalid={emailError ? true : undefined}
                        style={styles.input}
                        value={field.value}
                        onChangeText={(value) => {
                          field.onChange(value);
                          clearServerError("email");
                        }}
                        onBlur={field.onBlur}
                        placeholder={t("register.emailPlaceholder")}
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
                    <View testID="register-email-error">
                      <Text style={styles.fieldError}>{emailError}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>
                    {t("register.passwordLabel")}
                  </Text>
                  <View style={styles.passwordRow}>
                    <Controller
                      control={control}
                      name="password"
                      render={({ field }) => (
                        <TextInput
                          ref={passwordRef}
                          accessibilityLabel={t("register.passwordLabel")}
                          aria-invalid={passwordError ? true : undefined}
                          style={[styles.input, styles.inputPassword]}
                          value={field.value}
                          onChangeText={(value) => {
                            field.onChange(value);
                            clearServerError("password");
                          }}
                          onBlur={field.onBlur}
                          secureTextEntry={!showPassword}
                          autoCapitalize="none"
                          autoCorrect={false}
                          autoComplete="new-password"
                          textContentType="newPassword"
                          returnKeyType="next"
                          onSubmitEditing={() => restaurantRef.current?.focus()}
                        />
                      )}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        showPassword
                          ? t("register.hidePassword")
                          : t("register.showPassword")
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
                    <View testID="register-password-error">
                      <Text style={styles.fieldError}>{passwordError}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>
                    {t("register.restaurantNameLabel")}
                  </Text>
                  <Controller
                    control={control}
                    name="restaurantName"
                    render={({ field }) => (
                      <TextInput
                        ref={restaurantRef}
                        accessibilityLabel={t("register.restaurantNameLabel")}
                        aria-invalid={restaurantNameError ? true : undefined}
                        style={styles.input}
                        value={field.value}
                        onChangeText={(value) => {
                          field.onChange(value);
                          clearServerError("restaurantName");
                        }}
                        onBlur={field.onBlur}
                        placeholder={t("register.restaurantNamePlaceholder")}
                        placeholderTextColor={colors.onSurfaceVariant}
                        autoCapitalize="words"
                        textContentType="organizationName"
                        returnKeyType="go"
                        onSubmitEditing={() => void submit()}
                      />
                    )}
                  />
                  {restaurantNameError ? (
                    <View testID="register-restaurantName-error">
                      <Text style={styles.fieldError}>
                        {restaurantNameError}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {formError ? (
                  <View
                    testID="register-form-error"
                    accessibilityRole="alert"
                    style={styles.formError}
                  >
                    <Text style={styles.formErrorText}>{formError}</Text>
                  </View>
                ) : null}

                {formCooldown.active ? (
                  <View testID="register-cooldown">
                    <Text style={styles.cooldown}>
                      {t("register.cooldown", {
                        seconds: formCooldown.remaining,
                      })}
                    </Text>
                  </View>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: blocked,
                    busy: register.isPending,
                  }}
                  disabled={blocked}
                  onPress={() => void submit()}
                  style={styles.submit}
                >
                  <Text style={styles.submitText}>{t("register.submit")}</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </View>
    </ScrollView>
  );
}
