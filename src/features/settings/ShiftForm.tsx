import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";

import { FormSheet } from "@/components/FormSheet";
import { Icon } from "@/components/Icon";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SegmentedControl } from "@/components/SegmentedControl";
import { classifyFailure, type Area, type Failure } from "@/features/floor/api";
import { ApiProblemError } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import {
  SHIFTS_KEY,
  useCreateShifts,
  useDeleteShift,
  usePatchShift,
  type CreateShiftFields,
  type Shift,
} from "./shiftsApi";
import {
  TIME_PATTERN,
  isShiftMessageKey,
  shiftSchema,
  type ShiftFormValues,
  type ShiftValues,
} from "./shiftSchema";

type FormFailure = Failure | { kind: "shiftOverlap" } | { kind: "seatingsOverlap" };
type FieldName = keyof ShiftFormValues;

type Props = {
  /** Present when editing; absent when creating. */
  shift?: Shift;
  areas: Area[];
  onClose: () => void;
  onDone: (outcome: "saved" | "deleted") => void;
  /** `404`: the shift no longer exists. */
  onGone: () => void;
  /** `403 FORBIDDEN`: the role changed. */
  onForbidden: () => void;
};

// react-native-web 0.21 does not turn accessibilityState into ARIA attributes.
type WebAriaProps = { "aria-checked"?: boolean; "aria-disabled"?: boolean };

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const INTERVALS = [15, 30, 45] as const;
const MODES = ["ROLLING", "FIXED"] as const;
const SERVER_FIELDS: readonly FieldName[] = [
  "name",
  "start",
  "lastSeating",
  "durationMin",
  "maxCovers",
];

/** Digits only, with the colon after the hour: a numeric keyboard has no `:` key. */
function formatTime(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

function classify(error: unknown): FormFailure {
  if (error instanceof ApiProblemError) {
    if (error.code === "SHIFT_OVERLAP") return { kind: "shiftOverlap" };
    if (error.code === "SEATINGS_OVERLAP") return { kind: "seatingsOverlap" };
  }
  return classifyFailure(error);
}

function initialValues(shift: Shift | undefined): ShiftFormValues {
  return {
    name: shift?.name ?? "",
    days: shift === undefined ? [] : [shift.dayOfWeek],
    start: shift?.start ?? "",
    lastSeating: shift?.lastSeating ?? "",
    seatingMode: shift?.seatingMode ?? "ROLLING",
    slotInterval: shift?.slotInterval ?? 15,
    seatings: shift?.seatings ?? [],
    durationMin: shift?.durationMin == null ? "" : String(shift.durationMin),
    maxCovers: shift?.maxCovers == null ? "" : String(shift.maxCovers),
    areaId: shift?.areaId ?? null,
    active: shift?.active ?? true,
  };
}

function useStyles(pending: boolean, destructive = false) {
  const { colors, typography, spacing, sizes, radii } = useTheme();
  return StyleSheet.create({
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
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.gutterSm,
      alignItems: "center",
    },
    chip: {
      minHeight: sizes.touchTarget,
      minWidth: sizes.touchTarget,
      paddingHorizontal: spacing.gutterSm2,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    chipChecked: {
      backgroundColor: colors.secondaryContainer,
      borderColor: colors.secondaryContainer,
    },
    chipText: { ...typography.labelLg, color: colors.onSurface },
    chipTextChecked: { color: colors.onSecondaryContainer },
    seating: {
      flexDirection: "row",
      alignItems: "center",
      paddingLeft: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.surfaceContainerHigh,
    },
    seatingText: { ...typography.monoMd, color: colors.onSurface },
    remove: {
      width: sizes.touchTarget,
      height: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
    },
    addRow: {
      flexDirection: "row",
      gap: spacing.gutterSm,
      alignItems: "center",
    },
    addInput: { flex: 1 },
    areaList: { gap: spacing.gutterXs },
    areaOption: {
      minHeight: sizes.touchTarget,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm,
      paddingHorizontal: spacing.gutterSm2,
      borderRadius: radii.default,
    },
    areaOptionChecked: { backgroundColor: colors.secondaryContainer },
    areaText: { ...typography.bodyMd, color: colors.onSurface, flexShrink: 1 },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.gutterMd,
      minHeight: sizes.touchTarget,
    },
    alert: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
      gap: spacing.gutterXs,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    alertTrace: { ...typography.monoSm, color: colors.onSurfaceVariant },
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
    danger: {
      minHeight: sizes.buttonPrimaryHeight,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.error,
      alignItems: "center",
      justifyContent: "center",
    },
    dangerText: { ...typography.labelLg, color: colors.error },
    primary: {
      minHeight: sizes.buttonPrimaryHeight,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      backgroundColor: pending
        ? colors.surfaceContainerHighest
        : destructive
          ? colors.error
          : colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryText: {
      ...typography.labelLg,
      color: pending ? colors.outline : destructive ? colors.onError : colors.onPrimary,
    },
    message: { ...typography.bodyMd, color: colors.onSurface },
  });
}

/**
 * Create or edit a shift in a `FormSheet` (task 03-07). Creating takes several days and sends one
 * request per day; editing changes one shift (one day). The delete confirmation replaces the
 * content of the same sheet.
 */
export function ShiftForm({ shift, areas, onClose, onDone, onGone, onForbidden }: Props) {
  const { t } = useTranslation("settings", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors } = useTheme();
  const client = useQueryClient();
  const create = useCreateShifts();
  const patch = usePatchShift();
  const remove = useDeleteShift();
  const editing = shift !== undefined;

  const { control, handleSubmit, setError, clearErrors, setValue, getValues, formState } = useForm<
    ShiftFormValues,
    unknown,
    ShiftValues
  >({
    resolver: zodResolver(shiftSchema),
    defaultValues: initialValues(shift),
  });
  const [seatingDraft, setSeatingDraft] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [traceId, setTraceId] = useState<string | undefined>(undefined);
  const [offline, setOffline] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const alertRef = useRef<{ focus?: () => void } | null>(null);
  const styles = useStyles(pending, confirming);

  const mode = useWatch({ control, name: "seatingMode" });
  const days = useWatch({ control, name: "days" });
  const seatings = useWatch({ control, name: "seatings" });
  const areaId = useWatch({ control, name: "areaId" });

  const weekday = (day: number) => tc(`weekdays.${day}` as "weekdays.1");
  const dayNames = (list: number[]) => list.map(weekday).join(", ");

  /** Client messages are i18n keys; server messages are already text. */
  const errorOf = (field: FieldName): string | undefined => {
    const message = formState.errors[field]?.message;
    if (typeof message !== "string") return undefined;
    return isShiftMessageKey(message) ? t(message) : message;
  };

  const toggleDay = (day: number) => {
    const current = getValues("days");
    setValue(
      "days",
      editing
        ? [day]
        : current.includes(day)
          ? current.filter((d) => d !== day)
          : [...current, day],
    );
    clearErrors("days");
  };

  const addSeating = () => {
    const time = seatingDraft.trim();
    const current = getValues("seatings");
    if (!TIME_PATTERN.test(time)) {
      setError("seatings", { message: t("hours.errors.seatingInvalid") });
      return;
    }
    if (current.includes(time)) {
      setError("seatings", { message: t("hours.errors.seatingsDuplicate") });
      return;
    }
    setValue("seatings", [...current, time].sort());
    clearErrors("seatings");
    setSeatingDraft("");
  };

  const describe = (current: FormFailure): string | undefined => {
    switch (current.kind) {
      case "shiftOverlap":
        return t("hours.errors.SHIFT_OVERLAP");
      case "conflict":
        return tc("errors.CONCURRENT_MODIFICATION");
      case "notFound":
        return tc("errors.NOT_FOUND");
      case "validation":
        return current.errors.map((item) => item.message).join(" ");
      case "generic":
        return tc("errors.generic");
      default:
        return undefined;
    }
  };

  /** Puts what belongs to a field on the field; returns the text left for the form alert. */
  const applyFailure = async (next: FormFailure): Promise<string | undefined> => {
    if (next.kind === "forbidden") onForbidden();
    else if (next.kind === "notFound" && editing) onGone();
    else if (next.kind === "offline") setOffline(true);
    else if (next.kind === "seatingsOverlap")
      setError("seatings", { message: t("hours.errors.SEATINGS_OVERLAP") });
    else if (next.kind === "validation") {
      const others: { field: string; message: string }[] = [];
      for (const item of next.errors) {
        const field = SERVER_FIELDS.find((name) => name === item.field);
        if (field === undefined) others.push(item);
        else setError(field, { message: item.message });
      }
      return others.length === 0 ? undefined : describe({ kind: "validation", errors: others });
    } else {
      if (next.kind === "conflict") {
        // Wait for the fresh version so the next save does not fail again.
        await client.refetchQueries({ queryKey: [...SHIFTS_KEY] });
      }
      if (next.kind === "generic") setTraceId(next.traceId);
      return describe(next);
    }
    return undefined;
  };

  /** Failed days with the same reason share one line; with several reasons each line names its days. */
  const report = async (
    groups: { days: number[]; failure: FormFailure }[],
    sentence: string | null,
  ) => {
    const out: string[] = [];
    for (const group of groups) {
      const text = await applyFailure(group.failure);
      if (text !== undefined)
        out.push(groups.length > 1 ? `${dayNames(group.days)}: ${text}` : text);
    }
    setSummary(sentence);
    setLines(out);
  };

  const submit = () => void handleSubmit(onValid)();

  const onValid = async (parsed: ShiftValues) => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setLines([]);
    setSummary(null);
    setTraceId(undefined);
    setOffline(false);
    try {
      const {
        days: chosen,
        durationMin,
        maxCovers,
        seatings: times,
        slotInterval,
        ...rest
      } = parsed;
      const fields: CreateShiftFields = {
        ...rest,
        ...(rest.seatingMode === "ROLLING" ? { slotInterval } : { seatings: times }),
        ...(durationMin === undefined ? {} : { durationMin }),
        ...(maxCovers === undefined ? {} : { maxCovers }),
      };
      if (shift !== undefined) {
        // `areaId` is not part of `PatchShiftRequest`: the area of a shift is not editable.
        const { areaId: _areaId, ...patchFields } = fields;
        await patch.mutateAsync({
          id: shift.id,
          version: shift.version,
          ...patchFields,
          dayOfWeek: chosen[0],
        });
        onDone("saved");
        return;
      }
      const outcomes = await create.mutateAsync({ days: chosen, ...fields });
      const failed = outcomes.filter((outcome) => outcome.status === "failed");
      if (failed.length === 0) {
        onDone("saved");
        return;
      }
      const createdDays = outcomes
        .filter((outcome) => outcome.status === "created")
        .map((outcome) => outcome.day);
      const failedDays = failed.map((outcome) => outcome.day);
      const reasons = failed.map((outcome) => ({
        day: outcome.day,
        failure: classify(outcome.error),
      }));
      if (reasons.some((reason) => reason.failure.kind === "forbidden")) {
        onForbidden();
        return;
      }
      // Created days are done: only the failed ones stay selected.
      setValue("days", failedDays);
      const groups: { key: string; days: number[]; failure: FormFailure }[] = [];
      for (const reason of reasons) {
        const key = describe(reason.failure) ?? reason.failure.kind;
        const group = groups.find((item) => item.key === key);
        if (group === undefined) groups.push({ key, days: [reason.day], failure: reason.failure });
        else group.days.push(reason.day);
      }
      const sentence =
        createdDays.length > 0
          ? t("hours.form.partialFailure", {
              created: dayNames(createdDays),
              failed: dayNames(failedDays),
            })
          : outcomes.length > 1
            ? t("hours.form.allFailed", { failed: dayNames(failedDays) })
            : null;
      await report(groups, sentence);
    } catch (error) {
      await report([{ days: [], failure: classify(error) }], null);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const confirmDelete = async () => {
    if (shift === undefined || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setLines([]);
    setSummary(null);
    setTraceId(undefined);
    setOffline(false);
    try {
      await remove.mutateAsync(shift.id);
      onDone("deleted");
    } catch (error) {
      const next = classify(error);
      if (next.kind === "forbidden") onForbidden();
      else if (next.kind === "notFound") onGone();
      else await report([{ days: [], failure: next }], null);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  // A failure alert may sit above a sheet scrolled to "Save": focusing it makes the browser bring
  // it into view and screen readers read it. It refocuses whenever the alert content changes
  // (a new summary or new lines), so a new failure is announced again.
  const hasAlert = summary !== null || lines.length > 0;
  useEffect(() => {
    if (hasAlert) alertRef.current?.focus?.();
  }, [hasAlert, summary, lines]);

  const alert =
    summary === null && lines.length === 0 ? null : (
      <>
        <View
          ref={(node) => {
            alertRef.current = node as unknown as { focus?: () => void } | null;
          }}
          testID="hours-form-error"
          accessible
          accessibilityRole="alert"
          tabIndex={-1}
          style={styles.alert}
        >
          {summary === null ? null : <Text style={styles.alertText}>{summary}</Text>}
          {lines.map((line) => (
            <Text key={line} style={styles.alertText}>
              {line}
            </Text>
          ))}
        </View>
        {traceId === undefined ? null : <Text style={styles.alertTrace}>{traceId}</Text>}
      </>
    );

  const cancelButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("hours.form.cancel")}
      onPress={onClose}
      style={styles.secondary}
    >
      <Text style={styles.secondaryText}>{t("hours.form.cancel")}</Text>
    </Pressable>
  );

  if (confirming && shift !== undefined) {
    return (
      <FormSheet
        title={t("hours.delete.title")}
        onClose={onClose}
        actions={
          <>
            {cancelButton}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("hours.delete.confirm")}
              accessibilityState={{ disabled: pending, busy: pending }}
              disabled={pending}
              onPress={() => void confirmDelete()}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>{t("hours.delete.confirm")}</Text>
            </Pressable>
          </>
        }
      >
        <OfflineBanner offline={offline} />
        {alert}
        <Text style={styles.message}>{t("hours.delete.message", { name: shift.name })}</Text>
      </FormSheet>
    );
  }

  const textField = (
    field: "name" | "start" | "lastSeating" | "durationMin" | "maxCovers",
    labelKey: "name" | "start" | "lastSeating" | "duration" | "maxCovers",
    options: { time?: boolean; numeric?: boolean } = {},
  ) => {
    const error = errorOf(field);
    const numeric = options.time === true || options.numeric === true;
    return (
      <View style={styles.field}>
        <Text style={styles.label}>{t(`hours.form.${labelKey}`)}</Text>
        <Controller
          control={control}
          name={field}
          render={({ field: bound }) => (
            <TextInput
              accessibilityLabel={t(`hours.form.${labelKey}`)}
              aria-invalid={error === undefined ? undefined : true}
              style={[styles.input, error === undefined ? null : styles.inputInvalid]}
              value={bound.value}
              onChangeText={(text) => {
                bound.onChange(options.time === true ? formatTime(text) : text);
                clearErrors(field);
              }}
              onBlur={bound.onBlur}
              inputMode={numeric ? "numeric" : "text"}
              keyboardType={numeric ? "number-pad" : "default"}
              maxLength={options.time === true ? 5 : undefined}
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          )}
        />
        {error === undefined ? null : <Text style={styles.fieldError}>{error}</Text>}
      </View>
    );
  };

  const daysError = errorOf("days");
  const seatingsError = errorOf("seatings");

  return (
    <FormSheet
      title={editing ? t("hours.form.editTitle") : t("hours.form.createTitle")}
      onClose={onClose}
      actions={
        <>
          {editing ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("hours.form.delete")}
              accessibilityState={{ disabled: pending }}
              disabled={pending}
              onPress={() => {
                setLines([]);
                setSummary(null);
                setOffline(false);
                setConfirming(true);
              }}
              style={styles.danger}
            >
              <Text style={styles.dangerText}>{t("hours.form.delete")}</Text>
            </Pressable>
          ) : null}
          {cancelButton}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("hours.form.save")}
            accessibilityState={{ disabled: pending, busy: pending }}
            disabled={pending}
            onPress={submit}
            style={styles.primary}
          >
            <Text style={styles.primaryText}>{t("hours.form.save")}</Text>
          </Pressable>
        </>
      }
    >
      <OfflineBanner offline={offline} />
      {alert}

      {textField("name", "name")}

      <View
        testID="hours-form-days"
        accessibilityLabel={t("hours.form.days")}
        aria-invalid={daysError === undefined ? undefined : true}
        style={styles.field}
      >
        <Text style={styles.label}>{t("hours.form.days")}</Text>
        <View style={styles.row}>
          {DAYS.map((day) => {
            const checked = days.includes(day);
            const webProps: WebAriaProps = Platform.OS === "web" ? { "aria-checked": checked } : {};
            return (
              <Pressable
                key={day}
                accessibilityRole="checkbox"
                accessibilityLabel={weekday(day)}
                accessibilityState={{ checked }}
                {...webProps}
                onPress={() => toggleDay(day)}
                style={[styles.chip, checked ? styles.chipChecked : null]}
              >
                <Text style={[styles.chipText, checked ? styles.chipTextChecked : null]}>
                  {tc(`weekdaysShort.${day}` as "weekdaysShort.1")}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {daysError === undefined ? null : <Text style={styles.fieldError}>{daysError}</Text>}
      </View>

      {textField("start", "start", { time: true })}
      {textField("lastSeating", "lastSeating", { time: true })}

      <SegmentedControl
        testID="hours-form-mode"
        label={t("hours.form.mode")}
        options={MODES.map((mode) => ({
          value: mode,
          label: t(`hours.mode.${mode}`),
        }))}
        value={mode}
        onChange={(next) => {
          setValue("seatingMode", next);
          clearErrors("seatings");
        }}
      />

      {mode === "ROLLING" ? (
        <Controller
          control={control}
          name="slotInterval"
          render={({ field }) => (
            <SegmentedControl
              testID="hours-form-interval"
              label={t("hours.form.interval")}
              options={INTERVALS.map((minutes) => ({
                value: String(minutes),
                label: t("hours.form.intervalOption", { minutes }),
              }))}
              value={String(field.value)}
              onChange={(minutes) => field.onChange(Number(minutes))}
            />
          )}
        />
      ) : (
        <View
          testID="hours-form-seatings"
          accessibilityLabel={t("hours.form.seatings")}
          aria-invalid={seatingsError === undefined ? undefined : true}
          style={styles.field}
        >
          <Text style={styles.label}>{t("hours.form.seatings")}</Text>
          <View style={styles.row}>
            {seatings.map((time) => (
              <View key={time} style={styles.seating}>
                <Text style={styles.seatingText}>{time}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("hours.form.removeSeating", { time })}
                  onPress={() => {
                    setValue(
                      "seatings",
                      seatings.filter((item) => item !== time),
                    );
                    clearErrors("seatings");
                  }}
                  style={styles.remove}
                >
                  <Icon name="close" color={colors.onSurfaceVariant} />
                </Pressable>
              </View>
            ))}
          </View>
          <View style={styles.addRow}>
            <TextInput
              accessibilityLabel={t("hours.form.seatingInput")}
              style={[styles.input, styles.addInput]}
              value={seatingDraft}
              onChangeText={(text) => setSeatingDraft(formatTime(text))}
              inputMode="numeric"
              keyboardType="number-pad"
              maxLength={5}
              returnKeyType="done"
              onSubmitEditing={addSeating}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("hours.form.addSeating")}
              onPress={addSeating}
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>{t("hours.form.addSeating")}</Text>
            </Pressable>
          </View>
          {seatingsError === undefined ? null : (
            <Text style={styles.fieldError}>{seatingsError}</Text>
          )}
        </View>
      )}

      {textField("durationMin", "duration", { numeric: true })}
      {textField("maxCovers", "maxCovers", { numeric: true })}

      <View
        testID="hours-form-area"
        accessibilityRole="radiogroup"
        accessibilityLabel={t("hours.form.area")}
        style={styles.field}
      >
        <Text style={styles.label}>{t("hours.form.area")}</Text>
        <View style={styles.areaList}>
          {[{ id: null, name: t("hours.form.allAreas") }, ...areas].map((option) => {
            const checked = areaId === option.id;
            const webProps: WebAriaProps =
              Platform.OS === "web"
                ? { "aria-checked": checked, ...(editing ? { "aria-disabled": true } : null) }
                : {};
            return (
              <Pressable
                key={option.id ?? "all"}
                accessibilityRole="radio"
                accessibilityLabel={option.name}
                accessibilityState={{ checked, disabled: editing }}
                {...webProps}
                // `PatchShiftRequest` has no `areaId`: a shift keeps its area once created.
                disabled={editing}
                onPress={() => setValue("areaId", option.id)}
                style={[styles.areaOption, checked ? styles.areaOptionChecked : null]}
              >
                <Icon
                  name={checked ? "radio_button_checked" : "radio_button_unchecked"}
                  color={colors.onSurfaceVariant}
                />
                <Text style={styles.areaText}>{option.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.label}>{t("hours.form.active")}</Text>
        <Controller
          control={control}
          name="active"
          render={({ field }) => (
            <Switch
              accessibilityLabel={t("hours.form.active")}
              value={field.value}
              onValueChange={field.onChange}
              trackColor={{
                true: colors.primary,
                false: colors.surfaceContainerHighest,
              }}
              thumbColor={colors.surfaceContainerLowest}
            />
          )}
        />
      </View>
    </FormSheet>
  );
}
