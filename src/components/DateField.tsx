import { useTranslation } from "react-i18next";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

export type DateFieldProps = {
  label: string;
  /** `YYYY-MM-DD`, or the partial text typed so far. */
  value: string;
  /** Earliest date, `YYYY-MM-DD`. Enforced by the browser on the web, by the form schema on native. */
  min?: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  testID?: string;
};

/** Keeps at most eight digits and inserts the dashes: "20261220" gives "2026-12-20". */
export function formatDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

/** Date input for native and Jest: a numeric text field that accepts `YYYY-MM-DD`. */
export function DateField({
  label,
  value,
  onChange,
  error,
  disabled = false,
  testID,
}: DateFieldProps) {
  const { t } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const invalid = error !== undefined && error !== "";

  const styles = StyleSheet.create({
    field: { gap: spacing.gutterXs },
    label: { ...typography.labelLg, color: colors.onSurfaceVariant },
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
    error: { ...typography.labelMd, color: colors.error },
  });

  return (
    <View testID={testID} style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        aria-invalid={invalid ? true : undefined}
        style={styles.input}
        value={value}
        onChangeText={(text) => onChange(formatDate(text))}
        editable={!disabled}
        inputMode="numeric"
        keyboardType="number-pad"
        maxLength={10}
        placeholder={t("dateField.placeholder")}
        placeholderTextColor={colors.onSurfaceVariant}
      />
      {invalid ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
