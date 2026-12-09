import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch, type FieldPath } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { z } from "zod";

import { FormSheet } from "@/components/FormSheet";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SegmentedControl } from "@/components/SegmentedControl";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import {
  classifyFailure,
  failureMessageKey,
  useCreateTable,
  useDeleteTable,
  usePatchTable,
  type Area,
  type Failure,
  type SheetCallbacks,
  type Table,
} from "./api";

const KINDS = ["TABLE", "COUNTER"] as const;
const MAX_SEATS = 200;

const toInt = (text: string) => (/^\d+$/.test(text) ? Number(text) : Number.NaN);
const validInt = (value: number, max = Number.POSITIVE_INFINITY) =>
  Number.isInteger(value) && value >= 1 && value <= max;

/**
 * Mirrors `CreateTableRequest` / `PatchTableRequest`. Numbers stay text while typing; messages
 * are keys of `floor:errors`. The party limit only counts for the counter.
 */
const tableSchema = z
  .object({
    areaId: z.string(),
    kind: z.enum(KINDS),
    label: z.string().trim().min(1, "required").max(20, "tooLong"),
    minSeats: z.string().trim(),
    maxSeats: z.string().trim(),
    maxPartySize: z.string().trim(),
    active: z.boolean(),
  })
  .superRefine((values, ctx) => {
    const min = toInt(values.minSeats);
    const max = toInt(values.maxSeats);
    const issue = (path: "minSeats" | "maxSeats" | "maxPartySize", message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (!validInt(min, MAX_SEATS)) issue("minSeats", "seatsRange");
    if (!validInt(max, MAX_SEATS)) issue("maxSeats", "seatsRange");
    if (validInt(min, MAX_SEATS) && validInt(max, MAX_SEATS) && min > max)
      issue("minSeats", "minGreaterThanMax");
    if (
      values.kind === "COUNTER" &&
      values.maxPartySize !== "" &&
      !validInt(toInt(values.maxPartySize))
    )
      issue("maxPartySize", "partyRange");
  });
type TableValues = z.infer<typeof tableSchema>;
type FieldName = "label" | "minSeats" | "maxSeats" | "maxPartySize";
const FIELDS: readonly FieldName[] = ["label", "minSeats", "maxSeats", "maxPartySize"];
const isField = (name: string): name is FieldName => FIELDS.some((field) => field === name);

type Props = SheetCallbacks & {
  /** Areas by `sortOrder`; the first one is the default of a new table. */
  areas: Area[];
  table?: Table;
};

function useSheetStyles(pending: boolean, destructive = false) {
  const { colors, typography, spacing, sizes, radii } = useTheme();
  return StyleSheet.create({
    field: { gap: spacing.gutterXs },
    pair: { flexDirection: "row", gap: spacing.gutterMd },
    half: { flex: 1, gap: spacing.gutterXs },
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
    fieldError: { ...typography.labelMd, color: colors.error },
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
      gap: spacing.gutterSm,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    alertTrace: { ...typography.monoSm, color: colors.onSurfaceVariant },
    force: {
      minHeight: sizes.touchTarget,
      paddingHorizontal: spacing.gutterMd,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.onErrorContainer,
      alignItems: "center",
      justifyContent: "center",
      alignSelf: "flex-start",
      opacity: pending ? 0.6 : 1,
    },
    forceText: { ...typography.labelLg, color: colors.onErrorContainer },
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

/** Create or edit a table or the shared counter in a `FormSheet` (spec 12). */
export function TableForm({ areas, table, onClose, onDone, onGone, onForbidden }: Props) {
  const { t } = useTranslation("floor", { i18n });
  const { colors } = useTheme();
  const client = useQueryClient();
  const create = useCreateTable();
  const patch = usePatchTable();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldName, string>>>({});
  const inFlight = useRef(false);
  const styles = useSheetStyles(pending);
  const editing = table !== undefined;

  const { control, handleSubmit, formState } = useForm<TableValues>({
    resolver: zodResolver(tableSchema),
    defaultValues: {
      areaId: table?.areaId ?? areas[0]?.id ?? "",
      kind: table?.kind ?? "TABLE",
      label: table?.label ?? "",
      minSeats: table === undefined ? "" : String(table.minSeats),
      maxSeats: table === undefined ? "" : String(table.maxSeats),
      maxPartySize: table?.maxPartySize == null ? "" : String(table.maxPartySize),
      active: table?.active ?? true,
    },
  });
  const kind = useWatch({ control, name: "kind" });

  const send = async (values: TableValues, force: boolean) => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    // The forced retry keeps the explanation (and its button) on screen while it runs.
    if (!force) setFailure(null);
    setServerErrors({});
    const counter =
      values.kind === "COUNTER" && values.maxPartySize !== ""
        ? { maxPartySize: Number(values.maxPartySize) }
        : {};
    const fields = {
      label: values.label,
      minSeats: Number(values.minSeats),
      maxSeats: Number(values.maxSeats),
      active: values.active,
      ...counter,
    };
    try {
      if (table === undefined)
        await create.mutateAsync({ areaId: values.areaId, kind: values.kind, ...fields });
      else
        await patch.mutateAsync({
          id: table.id,
          version: table.version,
          ...(force ? { force: true } : {}),
          ...fields,
        });
      onDone("saved");
    } catch (error) {
      const next = classifyFailure(error);
      if (next.kind === "forbidden") onForbidden();
      else if (next.kind === "notFound") onGone();
      else if (next.kind === "conflict") {
        // Wait for the fresh version so the next save does not fail again.
        await client.refetchQueries({ queryKey: ["tables"] });
        setFailure(next);
      } else if (next.kind === "validation") {
        const known: Partial<Record<FieldName, string>> = {};
        const others: { field: string; message: string }[] = [];
        for (const item of next.errors) {
          if (isField(item.field)) known[item.field] = item.message;
          else others.push(item);
        }
        setServerErrors(known);
        if (others.length > 0) setFailure({ kind: "validation", errors: others });
      } else setFailure(next);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };
  const submit = () => void handleSubmit((values) => send(values, false))();
  const forceApply = () => void handleSubmit((values) => send(values, true))();

  const messageText = (key: string | undefined) => {
    switch (key) {
      case undefined:
        return undefined;
      case "tooLong":
        return t("errors.tooLong", { max: 20 });
      case "seatsRange":
        return t("errors.seatsRange");
      case "partyRange":
        return t("errors.partyRange");
      case "minGreaterThanMax":
        return t("errors.minGreaterThanMax");
      default:
        return t("errors.required");
    }
  };
  const errorOf = (name: FieldName) =>
    serverErrors[name] ?? messageText(formState.errors[name]?.message);

  const renderInput = (name: FieldName, extra: { numeric: boolean }) => {
    const error = errorOf(name);
    return (
      <>
        <Text style={styles.label}>{t(`table.form.${name}`)}</Text>
        <Controller
          control={control}
          name={name satisfies FieldPath<TableValues>}
          render={({ field }) => (
            <TextInput
              accessibilityLabel={t(`table.form.${name}`)}
              aria-invalid={error === undefined ? undefined : true}
              style={styles.input}
              value={field.value}
              onChangeText={(value) => {
                field.onChange(value);
                setServerErrors((prev) => ({ ...prev, [name]: undefined }));
              }}
              onBlur={field.onBlur}
              inputMode={extra.numeric ? "numeric" : "text"}
              keyboardType={extra.numeric ? "number-pad" : "default"}
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          )}
        />
        {error === undefined ? null : <Text style={styles.fieldError}>{error}</Text>}
      </>
    );
  };

  const alertText =
    failure === null || failure.kind === "offline"
      ? undefined
      : failure.kind === "validation"
        ? failure.errors.map((item) => item.message).join(" ")
        : i18n.t(failureMessageKey(failure));

  return (
    <FormSheet
      title={editing ? t("table.form.editTitle") : t("table.form.createTitle")}
      onClose={onClose}
      actions={
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("form.cancel")}
            onPress={onClose}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t("form.cancel")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("form.save")}
            accessibilityState={{ disabled: pending, busy: pending }}
            disabled={pending}
            onPress={submit}
            style={styles.primary}
          >
            <Text style={styles.primaryText}>{t("form.save")}</Text>
          </Pressable>
        </>
      }
    >
      <OfflineBanner offline={failure?.kind === "offline"} />
      {alertText === undefined ? null : (
        <>
          <View testID="floor-form-error" accessibilityRole="alert" style={styles.alert}>
            <Text style={styles.alertText}>{alertText}</Text>
          </View>
          {failure?.kind === "generic" && failure.traceId !== undefined ? (
            <Text style={styles.alertTrace}>{failure.traceId}</Text>
          ) : null}
        </>
      )}
      {failure?.kind === "futureReservations" && editing ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("table.form.forceApply")}
          accessibilityState={{ disabled: pending, busy: pending }}
          disabled={pending}
          onPress={forceApply}
          style={styles.force}
        >
          <Text style={styles.forceText}>{t("table.form.forceApply")}</Text>
        </Pressable>
      ) : null}

      <Controller
        control={control}
        name="areaId"
        render={({ field }) => (
          <SegmentedControl
            label={t("table.form.area")}
            options={areas.map((area) => ({ value: area.id, label: area.name }))}
            value={field.value}
            onChange={field.onChange}
            disabled={editing}
          />
        )}
      />

      <Controller
        control={control}
        name="kind"
        render={({ field }) => (
          <SegmentedControl
            label={t("table.form.kind")}
            options={KINDS.map((value) => ({ value, label: t(`table.kind.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
            disabled={editing}
          />
        )}
      />

      <View style={styles.field}>{renderInput("label", { numeric: false })}</View>
      <View style={styles.pair}>
        <View style={styles.half}>{renderInput("minSeats", { numeric: true })}</View>
        <View style={styles.half}>{renderInput("maxSeats", { numeric: true })}</View>
      </View>
      {kind === "COUNTER" ? (
        <View style={styles.field}>{renderInput("maxPartySize", { numeric: true })}</View>
      ) : null}

      <View style={styles.switchRow}>
        <Text style={styles.label}>{t("table.form.active")}</Text>
        <Controller
          control={control}
          name="active"
          render={({ field }) => (
            <Switch
              accessibilityLabel={t("table.form.active")}
              value={field.value}
              onValueChange={field.onChange}
              trackColor={{ true: colors.primary, false: colors.surfaceContainerHighest }}
              thumbColor={colors.surfaceContainerLowest}
            />
          )}
        />
      </View>
    </FormSheet>
  );
}

/**
 * Confirmation sheet before deleting a table. When the delete is refused because the table has
 * reservations (future or past), the same sheet explains why and offers "Disattiva tavolo":
 * one forced PATCH `{ active: false, version }` that keeps the table and its history.
 */
export function TableDeleteConfirm({
  table,
  onClose,
  onDone,
  onGone,
  onForbidden,
}: SheetCallbacks & { table: Table }) {
  const { t } = useTranslation("floor", { i18n });
  const client = useQueryClient();
  const remove = useDeleteTable();
  const patch = usePatchTable();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // Why the delete was refused; stays on screen while the deactivation runs.
  const [refused, setRefused] = useState<Failure | null>(null);
  const inFlight = useRef(false);
  const styles = useSheetStyles(pending, refused === null);

  const confirm = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    try {
      await remove.mutateAsync(table.id);
      onDone("deleted");
    } catch (error) {
      const next = classifyFailure(error);
      if (next.kind === "forbidden") onForbidden();
      else if (next.kind === "notFound") onGone();
      else if (next.kind === "futureReservations" || next.kind === "pastReservations")
        setRefused(next);
      else setFailure(next);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const deactivate = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    try {
      await patch.mutateAsync({ id: table.id, version: table.version, force: true, active: false });
      onDone("deactivated");
    } catch (error) {
      const next = classifyFailure(error);
      if (next.kind === "forbidden") onForbidden();
      else if (next.kind === "notFound") onGone();
      else if (next.kind === "conflict") {
        // Wait for the fresh version so the next press does not fail again.
        await client.refetchQueries({ queryKey: ["tables"] });
        setFailure(next);
      } else setFailure(next);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const shown = failure !== null && failure.kind !== "offline" ? failure : refused;
  const alertText =
    shown === null
      ? undefined
      : shown.kind === "futureReservations"
        ? shown.reservationCodes.length > 0
          ? t("table.delete.refusedFuture", { codes: shown.reservationCodes.join(", ") })
          : t("table.delete.refusedFutureNoCodes")
        : shown.kind === "pastReservations"
          ? t("table.delete.refusedPast")
          : shown.kind === "validation"
            ? shown.errors.map((item) => item.message).join(" ")
            : i18n.t(failureMessageKey(shown));

  return (
    <FormSheet
      title={t("table.delete.title")}
      onClose={onClose}
      actions={
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("form.cancel")}
            onPress={onClose}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t("form.cancel")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              refused === null ? t("table.delete.confirm") : t("table.delete.deactivate")
            }
            accessibilityState={{ disabled: pending, busy: pending }}
            disabled={pending}
            onPress={() => void (refused === null ? confirm() : deactivate())}
            style={styles.primary}
          >
            <Text style={styles.primaryText}>
              {refused === null ? t("table.delete.confirm") : t("table.delete.deactivate")}
            </Text>
          </Pressable>
        </>
      }
    >
      <OfflineBanner offline={failure?.kind === "offline"} />
      {alertText === undefined ? null : (
        <>
          <View accessible testID="floor-form-error" accessibilityRole="alert" style={styles.alert}>
            <Text style={styles.alertText}>{alertText}</Text>
          </View>
          {failure?.kind === "generic" && failure.traceId !== undefined ? (
            <Text style={styles.alertTrace}>{failure.traceId}</Text>
          ) : null}
        </>
      )}
      {refused === null ? (
        <Text style={styles.message}>{t("table.delete.message", { label: table.label })}</Text>
      ) : null}
    </FormSheet>
  );
}
