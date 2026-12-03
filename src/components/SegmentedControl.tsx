import { useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { PressableProps } from "react-native";

import { useTheme } from "@/theme";

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  testID?: string;
};

// react-native-web props that React Native's types do not declare.
type WebProps = {
  tabIndex?: number;
  onKeyDown?: (event: { key: string; preventDefault?: () => void }) => void;
  // react-native-web 0.21 does not turn accessibilityState into ARIA attributes.
  "aria-checked"?: boolean;
  "aria-disabled"?: boolean;
};

/** Radio-group style single choice ("Automatica / Manuale"); arrow keys move it on web. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  testID,
}: Props<T>) {
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const refs = useRef<Record<string, { focus?: () => void } | null>>({});

  const styles = StyleSheet.create({
    group: {
      flexDirection: "row",
      padding: spacing.gutterXs,
      gap: spacing.gutterXs,
      borderRadius: radii.default,
      backgroundColor: colors.surfaceContainer,
      opacity: disabled ? 0.6 : 1,
    },
    option: {
      flex: 1,
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterSm2,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.sm,
    },
    selected: { backgroundColor: colors.surfaceContainerLowest },
    text: {
      ...typography.labelLg,
      color: colors.onSurfaceVariant,
      textAlign: "center",
    },
    textSelected: { color: colors.onSurface },
  });

  const move = (index: number, step: number) => {
    const next = options[(index + step + options.length) % options.length];
    if (next === undefined) return;
    onChange(next.value);
    refs.current[next.value]?.focus?.();
  };

  const onKeyDown = (index: number) => (event: { key: string; preventDefault?: () => void }) => {
    if (disabled) return;
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault?.();
    move(index, step);
  };

  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={styles.group}
    >
      {options.map((option, index) => {
        const checked = option.value === value;
        const webProps: WebProps =
          Platform.OS === "web"
            ? {
                tabIndex: checked ? 0 : -1,
                onKeyDown: onKeyDown(index),
                "aria-checked": checked,
                ...(disabled ? { "aria-disabled": true } : null),
              }
            : {};
        return (
          <Pressable
            key={option.value}
            ref={(node) => {
              refs.current[option.value] = node as unknown as {
                focus?: () => void;
              } | null;
            }}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[styles.option, checked && styles.selected]}
            {...(webProps as PressableProps)}
          >
            <Text style={[styles.text, checked && styles.textSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
