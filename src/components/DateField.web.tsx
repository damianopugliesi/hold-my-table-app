import { type CSSProperties, useId } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/theme";

import type { DateFieldProps } from "./DateField";

/** Date input for the web: a native `<input type="date">` (browser picker, `min` enforced). */
export function DateField({
  label,
  value,
  min,
  onChange,
  error,
  disabled = false,
  testID,
}: DateFieldProps) {
  const { colors, scheme, typography, spacing, sizes, radii } = useTheme();
  const invalid = error !== undefined && error !== "";
  const errorId = `${useId()}-error`;

  const styles = StyleSheet.create({
    field: { gap: spacing.gutterXs },
    label: { ...typography.labelLg, color: colors.onSurfaceVariant },
    error: { ...typography.labelMd, color: colors.error },
  });

  const inputStyle: CSSProperties = {
    fontFamily: typography.bodyMd.fontFamily,
    fontSize: typography.bodyMd.fontSize,
    minHeight: sizes.touchTarget,
    boxSizing: "border-box",
    paddingLeft: spacing.gutterMd,
    paddingRight: spacing.gutterMd,
    paddingTop: spacing.gutterSm,
    paddingBottom: spacing.gutterSm,
    borderRadius: radii.default,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: invalid ? colors.error : colors.outline,
    backgroundColor: colors.surfaceContainer,
    color: colors.onSurface,
    colorScheme: scheme,
    opacity: disabled ? 0.6 : 1,
  };

  return (
    <View testID={testID} style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <input
        type="date"
        aria-label={label}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? errorId : undefined}
        aria-errormessage={invalid ? errorId : undefined}
        value={value}
        min={min}
        disabled={disabled}
        style={inputStyle}
        onChange={(event) => onChange(event.target.value)}
      />
      {invalid ? (
        <Text id={errorId} style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
