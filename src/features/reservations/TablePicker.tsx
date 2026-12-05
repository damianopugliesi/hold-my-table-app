import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { ViewProps } from "react-native";

import type { Area, Table } from "@/features/floor/api";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { tableFits } from "./newReservationSchema";

type Props = {
  tables: Table[];
  areas: Area[];
  /** The chosen area kind, `null` for any. */
  areaKind: Area["kind"] | null;
  partySize: number;
  /** Id of the chosen table, "" for the automatic assignment. */
  value: string;
  /** Called with a table id, or "" for the automatic assignment (also when a choice stops holding). */
  onChange: (tableId: string) => void;
  disabled?: boolean;
  testID?: string;
};

type KeyEvent = { key: string; preventDefault?: () => void };

// react-native-web props that React Native's types do not declare.
type WebOptionProps = {
  tabIndex: number;
  onKeyDown: (event: KeyEvent) => void;
  onClick: () => void;
  "aria-checked": boolean;
  "aria-disabled": boolean;
};

type Entry = { id: string; title: string; reason: string | null; off: boolean };

const nameOf = (entry: Entry) =>
  entry.reason === null ? entry.title : `${entry.title}. ${entry.reason}`;

/**
 * Optional table of a reservation as a radiogroup: "assign automatically" first, then the active
 * tables of the chosen area kind. A table the party does not fit is disabled and says why (real
 * seat capacity is never forced); a choice that stops fitting or being listed is cleared.
 */
export function TablePicker({
  tables,
  areas,
  areaKind,
  partySize,
  value,
  onChange,
  disabled = false,
  testID = "new-reservation-table",
}: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const refs = useRef<Record<string, { focus?: () => void } | null>>({});
  const changeRef = useRef(onChange);

  const listedAreas = areas
    .filter((area) => areaKind === null || area.kind === areaKind)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const entries: Entry[] = [{ id: "", title: t("new.table.any"), reason: null, off: false }];
  const chosen: { listed: boolean; fits: boolean } = { listed: value === "", fits: true };
  for (const area of listedAreas) {
    const own = tables
      .filter((table) => table.active && table.areaId === area.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    for (const table of own) {
      const limit = table.shared ? (table.maxPartySize ?? table.maxSeats) : table.maxSeats;
      const fits = tableFits(table, partySize);
      const reason = fits ? null : t("new.table.tooSmall", { max: limit });
      const base = table.shared
        ? t("new.table.counterOption", { label: table.label, area: area.name, max: limit })
        : t("new.table.option", {
            label: table.label,
            area: area.name,
            min: table.minSeats,
            max: table.maxSeats,
          });
      entries.push({
        id: table.id,
        title: base,
        reason,
        off: !fits,
      });
      if (table.id === value) {
        chosen.listed = true;
        chosen.fits = fits;
      }
    }
  }
  const holds = chosen.listed && chosen.fits;

  useEffect(() => {
    changeRef.current = onChange;
  });
  useEffect(() => {
    if (value !== "" && !holds) changeRef.current("");
  }, [value, holds]);

  const styles = StyleSheet.create({
    group: { gap: spacing.gutterSm, opacity: disabled ? 0.6 : 1 },
    option: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      paddingVertical: spacing.gutterSm,
      justifyContent: "center",
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surfaceContainer,
    },
    checked: {
      borderColor: colors.secondaryContainer,
      backgroundColor: colors.secondaryContainer,
    },
    text: { ...typography.labelLg, color: colors.onSurface },
    textChecked: { color: colors.onSecondaryContainer },
    reason: { ...typography.labelMd, color: colors.onSurfaceVariant },
  });

  const enabled = entries.filter((entry) => !entry.off);
  const tabStop = enabled.some((entry) => entry.id === value) ? value : enabled[0]?.id;

  const pick = (entry: Entry) => {
    if (!disabled && !entry.off) onChange(entry.id);
  };

  const move = (entry: Entry, step: number) => {
    const at = enabled.indexOf(entry);
    const next = enabled[(at + step + enabled.length) % enabled.length];
    if (next === undefined) return;
    onChange(next.id);
    refs.current[next.id]?.focus?.();
  };

  const onKeyDown = (entry: Entry) => (event: KeyEvent) => {
    if (disabled || entry.off) return;
    if (event.key === " " || event.key === "Enter" || event.key === "Spacebar") {
      event.preventDefault?.();
      onChange(entry.id);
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
    move(entry, step);
  };

  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={t("new.table.label")}
      style={styles.group}
    >
      {entries.map((entry) => {
        const checked = entry.id === value && holds;
        const style = [styles.option, checked && styles.checked, { opacity: entry.off ? 0.6 : 1 }];
        const content = (
          <>
            <Text style={[styles.text, checked && styles.textChecked]}>{entry.title}</Text>
            {entry.reason === null ? null : <Text style={styles.reason}>{entry.reason}</Text>}
          </>
        );
        const setRef = (node: unknown) => {
          refs.current[entry.id] = node as { focus?: () => void } | null;
        };
        if (Platform.OS === "web") {
          const webProps: WebOptionProps = {
            tabIndex: entry.id === tabStop ? 0 : -1,
            onKeyDown: onKeyDown(entry),
            onClick: () => pick(entry),
            "aria-checked": checked,
            "aria-disabled": disabled || entry.off,
          };
          return (
            <View
              key={entry.id === "" ? "auto" : entry.id}
              ref={setRef}
              role="radio"
              aria-label={nameOf(entry)}
              style={style}
              {...(webProps as unknown as ViewProps)}
            >
              {content}
            </View>
          );
        }
        return (
          <Pressable
            key={entry.id === "" ? "auto" : entry.id}
            ref={setRef}
            accessibilityRole="radio"
            accessibilityLabel={nameOf(entry)}
            accessibilityState={{ checked, disabled: disabled || entry.off }}
            disabled={disabled || entry.off}
            onPress={() => pick(entry)}
            style={style}
          >
            {content}
          </Pressable>
        );
      })}
    </View>
  );
}
