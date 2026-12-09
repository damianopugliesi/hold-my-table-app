import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, Text, TextInput, View } from "react-native";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

export type PhoneValue = { countryCode: string; number: string };

type WebErrorLink = { "aria-describedby"?: string; "aria-errormessage"?: string };

type Props = {
  value: PhoneValue;
  onChange: (value: PhoneValue) => void;
  error?: string;
  disabled?: boolean;
  testID?: string;
  /** Visible label above the pair (the number input keeps the plain accessible name); defaults to `new.guest.phone`. */
  label?: string;
};

/** Country code and number side by side under one label, one error for the pair. */
export function PhoneField({
  value,
  onChange,
  error,
  disabled = false,
  testID = "new-reservation-phone",
  label,
}: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const phoneLabel = label ?? t("new.guest.phone");
  const invalid = error !== undefined && error !== "";
  const errorId = `${useId()}-error`;
  // ADR 008: the error link is for the web only.
  const webLink: WebErrorLink =
    Platform.OS === "web" && invalid
      ? { "aria-describedby": errorId, "aria-errormessage": errorId }
      : {};

  const styles = StyleSheet.create({
    field: { gap: spacing.gutterXs },
    label: { ...typography.labelLg, color: colors.onSurfaceVariant },
    row: { flexDirection: "row", gap: spacing.gutterSm },
    input: {
      ...typography.bodyMd,
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: invalid ? colors.error : colors.outline,
      backgroundColor: colors.surfaceContainer,
      color: colors.onSurface,
      opacity: disabled ? 0.6 : 1,
    },
    code: { width: sizes.touchTarget * 2 },
    number: { flex: 1 },
    hint: { ...typography.labelMd, color: colors.onSurfaceVariant },
    error: { ...typography.labelMd, color: colors.error },
  });

  return (
    <View testID={testID} style={styles.field}>
      <Text style={styles.label}>{phoneLabel}</Text>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={t("new.guest.countryCode")}
          aria-invalid={invalid ? true : undefined}
          {...webLink}
          style={[styles.input, styles.code]}
          value={value.countryCode}
          onChangeText={(countryCode) => onChange({ countryCode, number: value.number })}
          editable={!disabled}
          inputMode="numeric"
          keyboardType="number-pad"
          maxLength={6}
        />
        <TextInput
          accessibilityLabel={t("new.guest.phone")}
          aria-invalid={invalid ? true : undefined}
          {...webLink}
          style={[styles.input, styles.number]}
          value={value.number}
          onChangeText={(number) => onChange({ countryCode: value.countryCode, number })}
          editable={!disabled}
          inputMode="tel"
          keyboardType="phone-pad"
          placeholder={t("new.guest.phonePlaceholder")}
          placeholderTextColor={colors.onSurfaceVariant}
          textContentType="telephoneNumber"
          autoComplete="tel-national"
        />
      </View>
      {invalid ? (
        <Text id={errorId} style={styles.error}>
          {error}
        </Text>
      ) : (
        <Text style={styles.hint}>{t("new.guest.phoneHint")}</Text>
      )}
    </View>
  );
}
