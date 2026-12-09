import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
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
  useCreateArea,
  useDeleteArea,
  usePatchArea,
  type Area,
  type Failure,
  type SheetCallbacks,
} from "./api";

const KINDS = ["INDOOR", "OUTDOOR", "COUNTER"] as const;

/** Mirrors `CreateAreaRequest` / `PatchAreaRequest`; messages are keys of `floor:errors`. */
const areaSchema = z.object({
  name: z.string().trim().min(1, "required").max(60, "tooLong"),
  kind: z.enum(KINDS),
  bookableOnline: z.boolean(),
});
type AreaValues = z.infer<typeof areaSchema>;

type Props = SheetCallbacks & { area?: Area };

function useSheetStyles(pending: boolean, destructive = false) {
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

/** Create or edit an area in a `FormSheet` (spec 12; design review M9). */
export function AreaForm({ area, onClose, onDone, onGone, onForbidden }: Props) {
  const { t } = useTranslation("floor", { i18n });
  const { colors } = useTheme();
  const client = useQueryClient();
  const create = useCreateArea();
  const patch = usePatchArea();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [serverErrors, setServerErrors] = useState<{ name?: string }>({});
  const inFlight = useRef(false);
  const styles = useSheetStyles(pending);

  const { control, handleSubmit, formState } = useForm<AreaValues>({
    resolver: zodResolver(areaSchema),
    defaultValues: {
      name: area?.name ?? "",
      kind: area?.kind ?? "INDOOR",
      bookableOnline: area?.bookableOnline ?? true,
    },
  });

  const onValid = async (values: AreaValues) => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    setServerErrors({});
    try {
      if (area === undefined) await create.mutateAsync(values);
      else await patch.mutateAsync({ id: area.id, version: area.version, ...values });
      onDone("saved");
    } catch (error) {
      const next = classifyFailure(error);
      if (next.kind === "forbidden") onForbidden();
      else if (next.kind === "notFound") onGone();
      else if (next.kind === "conflict") {
        // Wait for the fresh version so the next save does not fail again.
        await client.refetchQueries({ queryKey: ["areas"] });
        setFailure(next);
      } else if (next.kind === "validation") {
        const name = next.errors.find((item) => item.field === "name");
        const others = next.errors.filter((item) => item.field !== "name");
        setServerErrors({ name: name?.message });
        if (others.length > 0) setFailure({ kind: "validation", errors: others });
      } else setFailure(next);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };
  const submit = () => void handleSubmit(onValid)();

  const clientMessage = formState.errors.name?.message;
  const nameError =
    serverErrors.name ??
    (clientMessage === undefined
      ? undefined
      : clientMessage === "tooLong"
        ? t("errors.tooLong", { max: 60 })
        : t("errors.required"));

  const alertText =
    failure === null || failure.kind === "offline"
      ? undefined
      : failure.kind === "validation"
        ? failure.errors.map((item) => item.message).join(" ")
        : i18n.t(failureMessageKey(failure));

  return (
    <FormSheet
      title={area === undefined ? t("area.form.createTitle") : t("area.form.editTitle")}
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

      <View style={styles.field}>
        <Text style={styles.label}>{t("area.form.name")}</Text>
        <Controller
          control={control}
          name="name"
          render={({ field }) => (
            <TextInput
              accessibilityLabel={t("area.form.name")}
              aria-invalid={nameError === undefined ? undefined : true}
              style={styles.input}
              value={field.value}
              onChangeText={(value) => {
                field.onChange(value);
                setServerErrors({});
              }}
              onBlur={field.onBlur}
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          )}
        />
        {nameError === undefined ? null : <Text style={styles.fieldError}>{nameError}</Text>}
      </View>

      <View style={styles.field}>
        <Controller
          control={control}
          name="kind"
          render={({ field }) => (
            <SegmentedControl
              label={t("area.form.kind")}
              options={KINDS.map((kind) => ({ value: kind, label: t(`area.kind.${kind}`) }))}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.label}>{t("area.form.bookableOnline")}</Text>
        <Controller
          control={control}
          name="bookableOnline"
          render={({ field }) => (
            <Switch
              accessibilityLabel={t("area.form.bookableOnline")}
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

/** Confirmation sheet before deleting an area; `AREA_IN_USE` is explained and the area kept. */
export function AreaDeleteConfirm({
  area,
  onClose,
  onDone,
  onGone,
  onForbidden,
  tableCount,
  shiftCount,
}: Props & { area: Area; tableCount: number; shiftCount?: number }) {
  const { t } = useTranslation("floor", { i18n });
  const remove = useDeleteArea();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const inFlight = useRef(false);
  const styles = useSheetStyles(pending, true);

  // A retry would fail the same way: after `AREA_IN_USE` only the explanation and Cancel stay.
  const refused = failure?.kind === "areaInUse";

  const confirm = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    try {
      await remove.mutateAsync(area.id);
      onDone("deleted");
    } catch (error) {
      const next = classifyFailure(error);
      if (next.kind === "forbidden") onForbidden();
      else if (next.kind === "notFound") onGone();
      else setFailure(next);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  return (
    <FormSheet
      title={t("area.delete.title")}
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
          {refused ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("area.delete.confirm")}
              accessibilityState={{ disabled: pending, busy: pending }}
              disabled={pending}
              onPress={() => void confirm()}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>{t("area.delete.confirm")}</Text>
            </Pressable>
          )}
        </>
      }
    >
      <OfflineBanner offline={failure?.kind === "offline"} />
      {failure === null || failure.kind === "offline" ? null : (
        <>
          <View accessible testID="floor-form-error" accessibilityRole="alert" style={styles.alert}>
            <Text style={styles.alertText}>
              {failure.kind === "validation"
                ? failure.errors.map((item) => item.message).join(" ")
                : i18n.t(failureMessageKey(failure))}
            </Text>
          </View>
          {failure.kind === "generic" && failure.traceId !== undefined ? (
            <Text style={styles.alertTrace}>{failure.traceId}</Text>
          ) : null}
        </>
      )}
      {refused ? null : (
        <>
          <Text style={styles.message}>{t("area.delete.message", { name: area.name })}</Text>
          {shiftCount === undefined ? null : (
            <Text style={styles.message}>
              {t("area.delete.impact", { tables: tableCount, shifts: shiftCount })}
            </Text>
          )}
        </>
      )}
    </FormSheet>
  );
}
