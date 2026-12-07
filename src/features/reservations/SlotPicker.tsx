import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { ViewProps } from "react-native";

import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import type { Slot } from "./slots";

type Props = {
  slots: Slot[];
  /** `startAt` of the chosen slot, "" for none. */
  value: string;
  onChange: (slot: Slot) => void;
  disabled?: boolean;
  testID?: string;
};

type KeyEvent = { key: string; preventDefault?: () => void };

// react-native-web props that React Native's types do not declare.
type WebChipProps = {
  tabIndex: number;
  onKeyDown: (event: KeyEvent) => void;
  onClick: () => void;
  "aria-checked": boolean;
  "aria-disabled": boolean;
};

/** Time chips of one service date as a radiogroup; grouped by shift when there are several. */
export function SlotPicker({
  slots,
  value,
  onChange,
  disabled = false,
  testID = "new-reservation-slots",
}: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const refs = useRef<Record<string, { focus?: () => void } | null>>({});

  const styles = StyleSheet.create({
    group: { gap: spacing.gutterMd, opacity: disabled ? 0.6 : 1 },
    shift: { gap: spacing.gutterSm },
    shiftName: { ...typography.labelMd, color: colors.onSurfaceVariant },
    row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.gutterSm },
    chip: {
      minHeight: sizes.touchTarget,
      minWidth: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surfaceContainer,
    },
    chipChecked: {
      borderColor: colors.secondaryContainer,
      backgroundColor: colors.secondaryContainer,
    },
    chipText: { ...typography.labelLg, color: colors.onSurface },
    chipTextChecked: { color: colors.onSecondaryContainer },
    none: { ...typography.bodyMd, color: colors.onSurfaceVariant },
  });

  if (slots.length === 0) {
    return (
      <View testID={testID} accessibilityLabel={t("new.time.label")}>
        <Text style={styles.none}>{t("new.time.none")}</Text>
      </View>
    );
  }

  const shifts: { id: string; name: string; slots: Slot[] }[] = [];
  for (const slot of slots) {
    const last = shifts[shifts.length - 1];
    if (last !== undefined && last.id === slot.shiftId) last.slots.push(slot);
    else shifts.push({ id: slot.shiftId, name: slot.shiftName, slots: [slot] });
  }
  const grouped = shifts.length > 1;

  const move = (index: number, step: number) => {
    const next = slots[(index + step + slots.length) % slots.length];
    if (next === undefined) return;
    onChange(next);
    refs.current[next.startAt]?.focus?.();
  };

  const onKeyDown = (index: number) => (event: KeyEvent) => {
    if (disabled) return;
    if (event.key === " " || event.key === "Enter" || event.key === "Spacebar") {
      event.preventDefault?.();
      const slot = slots[index];
      if (slot !== undefined) onChange(slot);
      return;
    }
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

  // One tab stop: the checked chip, or the first one when nothing is checked.
  const tabStop = slots.some((slot) => slot.startAt === value) ? value : slots[0]?.startAt;

  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={t("new.time.label")}
      style={styles.group}
    >
      {shifts.map((shift) => (
        <View key={shift.id} style={styles.shift}>
          {grouped ? <Text style={styles.shiftName}>{shift.name}</Text> : null}
          <View style={styles.row}>
            {shift.slots.map((slot) => {
              const checked = slot.startAt === value;
              const index = slots.indexOf(slot);
              const label = grouped ? `${slot.time} ${slot.shiftName}` : slot.time;
              const chipStyle = [styles.chip, checked && styles.chipChecked];
              const text = (
                <Text style={[styles.chipText, checked && styles.chipTextChecked]}>
                  {slot.time}
                </Text>
              );
              const testID = `new-reservation-slot-${slot.time.replace(":", "")}`;
              const setRef = (node: unknown) => {
                refs.current[slot.startAt] = node as { focus?: () => void } | null;
              };
              if (Platform.OS === "web") {
                // A View, not a Pressable: React Native's Pressable (Jest) drops `aria-checked`,
                // react-native-web's `accessibilityState` is not turned into ARIA (testing-traps).
                const webProps: WebChipProps = {
                  tabIndex: slot.startAt === tabStop ? 0 : -1,
                  onKeyDown: onKeyDown(index),
                  onClick: () => {
                    if (!disabled) onChange(slot);
                  },
                  "aria-checked": checked,
                  "aria-disabled": disabled,
                };
                return (
                  <View
                    key={slot.startAt}
                    testID={testID}
                    ref={setRef}
                    role="radio"
                    aria-label={label}
                    style={chipStyle}
                    {...(webProps as unknown as ViewProps)}
                  >
                    {text}
                  </View>
                );
              }
              return (
                <Pressable
                  key={slot.startAt}
                  testID={testID}
                  ref={setRef}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ checked, disabled }}
                  disabled={disabled}
                  onPress={() => onChange(slot)}
                  style={chipStyle}
                >
                  {text}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}
