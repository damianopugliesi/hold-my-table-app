import { zodResolver } from "@hookform/resolvers/zod";
import { onlineManager } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";

import { DateField } from "@/components/DateField";
import { Icon } from "@/components/Icon";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SegmentedControl } from "@/components/SegmentedControl";
import type { Area, Table } from "@/features/floor/api";
import type { Shift } from "@/features/settings/shiftsApi";
import { traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useTheme } from "@/theme";

import { type ReservationItem, useCreateReservation } from "./api";
import { type CreateFailure, classifyCreateFailure } from "./createFailure";
import {
  type NewReservationMessageKey,
  type NewReservationValues,
  newReservationMessageKeys,
  newReservationSchema,
  tableFits,
  toCreateRequest,
} from "./newReservationSchema";
import { PhoneField, type PhoneValue } from "./PhoneField";
import { SlotPicker } from "./SlotPicker";
import { slotsForDay, todayInZone } from "./slots";
import { useIsOnline } from "./useIsOnline";

type Props = {
  shifts: Shift[];
  areas: Area[];
  tables: Table[];
  /** IANA zone of the restaurant. */
  timezone: string;
  defaultLocale: "it" | "en";
  /** Called once after a `201`, with the created item. */
  onSaved: (item: ReservationItem) => void;
  /** `true` while a value differs from its default. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Dialog layout: the footer gets an "Annulla" button next to the submit. */
  onCancel?: () => void;
};

type Kind = Area["kind"];
type FieldName = keyof NewReservationValues;
type Failure = Extract<CreateFailure, { kind: "offline" | "generic" }>;

const KINDS: readonly Kind[] = ["INDOOR", "OUTDOOR", "COUNTER"];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_COUNTRY_CODE = "+39";

/** Server field names (`ManagerCreateReservationRequest`) to form fields. */
const SERVER_FIELDS: Record<string, FieldName> = {
  startAt: "time",
  partySize: "partySize",
  "guest.fullName": "fullName",
  "guest.phone": "phone",
  "guest.email": "email",
  guestNotes: "guestNotes",
  internalNotes: "internalNotes",
  tableIds: "tableId",
};

const isMessageKey = (value: string): value is NewReservationMessageKey =>
  newReservationMessageKeys.some((key) => key === value);

/**
 * "+" + the digits of the country code + the number, spaces and dashes dropped, so a code typed
 * with or without its "+" gives the same number. Empty when no number was typed.
 */
function composePhone({ countryCode, number }: PhoneValue): string {
  const local = number.replace(/[\s-]/g, "");
  if (local === "") return "";
  return `+${countryCode.replace(/[\s-]/g, "").replace(/^\+/, "")}${local}`;
}

/** The first active shared table of a counter area, by `sortOrder` (BD-11 workaround). */
function counterTableOf(tables: Table[], areas: Area[]): Table | undefined {
  return tables
    .filter(
      (table) =>
        table.active &&
        table.shared &&
        areas.some((area) => area.id === table.areaId && area.kind === "COUNTER"),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)[0];
}

/**
 * The new reservation form (booking or walk-in) of chapter 05: react-hook-form with the schema of
 * `newReservationSchema`, slots from the shifts, one `POST /reservations` through
 * `useCreateReservation`. It never navigates: the screen does, from `onSaved`.
 */
export function NewReservationForm({
  shifts,
  areas,
  tables,
  timezone,
  defaultLocale,
  onSaved,
  onDirtyChange,
  onCancel,
}: Props) {
  const { t } = useTranslation("reservations", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const online = useIsOnline();
  const create = useCreateReservation();
  const inFlight = useRef(false);

  const today = todayInZone(timezone, new Date());
  const { control, getValues, setValue, setError, clearErrors, handleSubmit, trigger, formState } =
    useForm<NewReservationValues>({
      resolver: zodResolver(newReservationSchema),
      defaultValues: {
        mode: "booking",
        partySize: 2,
        date: today,
        time: "",
        preferredArea: "",
        fullName: "",
        phone: "",
        email: "",
        locale: defaultLocale,
        guestNotes: "",
        internalNotes: "",
        tableId: "",
      },
    });
  // The subscription re-renders on every change; the typed snapshot comes from getValues.
  useWatch({ control });
  const values = getValues();
  const [phoneParts, setPhoneParts] = useState<PhoneValue>({
    countryCode: DEFAULT_COUNTRY_CODE,
    number: "",
  });
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, setPending] = useState(false);
  const { errors, isDirty, isSubmitted } = formState;

  const walkIn = values.mode === "walkIn";
  const areaKind: Kind | null = values.preferredArea === "" ? null : values.preferredArea;
  const kinds = KINDS.filter((kind) => areas.some((area) => area.kind === kind));

  const slots = useMemo(
    () =>
      ISO_DATE.test(values.date)
        ? slotsForDay({
            shifts,
            date: values.date,
            timeZone: timezone,
            areas,
            areaKind,
            now: new Date(),
          })
        : [],
    [shifts, values.date, timezone, areas, areaKind],
  );

  // A chosen time that the date or the area no longer offers is cleared.
  useEffect(() => {
    if (values.time !== "" && !slots.some((slot) => slot.startAt === values.time)) {
      setValue("time", "", { shouldDirty: true });
    }
  }, [slots, values.time, setValue]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const set = <K extends FieldName>(name: K, value: NewReservationValues[K]) => {
    // react-hook-form cannot resolve the path type of a generic key.
    setValue(name, value as never, { shouldDirty: true });
    setFailure(null);
    // After a first submit the errors follow the input.
    if (!isSubmitted) return;
    if (name === "fullName" || name === "phone") void trigger(["fullName", "phone"]);
    else void trigger(name);
  };

  const styles = StyleSheet.create({
    root: { flex: 1 },
    content: { padding: spacing.pageMarginMobile, gap: spacing.gutterMd },
    section: { gap: spacing.gutterXs },
    group: { gap: spacing.gutterMd },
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
    notes: { minHeight: sizes.touchTarget * 2, textAlignVertical: "top" },
    invalid: { borderColor: colors.error },
    error: { ...typography.labelMd, color: colors.error },
    helper: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    stepper: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: spacing.gutterXs,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainer,
    },
    stepButton: {
      width: sizes.touchTarget,
      height: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.default,
      backgroundColor: colors.surfaceContainerHigh,
    },
    stepValue: { ...typography.monoLg, color: colors.onSurface },
    now: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm,
      padding: spacing.gutterMd,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.primary,
      backgroundColor: colors.surfaceContainer,
    },
    nowTitle: { ...typography.titleMd, color: colors.onSurface },
    nowBody: { ...typography.bodyMd, color: colors.onSurfaceVariant },
    alert: {
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.errorContainer,
      gap: spacing.gutterXs,
    },
    alertText: { ...typography.bodyMd, color: colors.onErrorContainer },
    alertTrace: { ...typography.monoSm, color: colors.onErrorContainer },
    footer: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: spacing.gutterSm,
      padding: spacing.gutterMd,
      borderTopWidth: 1,
      borderTopColor: colors.outlineVariant,
    },
    secondary: {
      minHeight: sizes.buttonPrimaryHeight,
      paddingHorizontal: spacing.gutterLg,
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surfaceContainerHigh,
      alignItems: "center",
      justifyContent: "center",
    },
    secondaryText: { ...typography.labelLg, color: colors.onSurface },
  });

  const blocked = pending || !online || (!walkIn && slots.length === 0);
  const primary = {
    minHeight: sizes.buttonPrimaryHeight,
    paddingHorizontal: spacing.gutterLg,
    borderRadius: radii.default,
    backgroundColor: blocked ? colors.surfaceContainerHighest : colors.primary,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };

  const errorOf = (name: FieldName): string | undefined => {
    const message = errors[name]?.message;
    if (typeof message !== "string" || message === "") return undefined;
    return isMessageKey(message) ? t(message) : message;
  };

  const fieldError = (name: FieldName) => {
    const message = errorOf(name);
    return message === undefined ? null : <Text style={styles.error}>{message}</Text>;
  };

  const textInput = (
    name: "fullName" | "email" | "guestNotes" | "internalNotes",
    label: string,
    extra: TextInputProps = {},
  ) => {
    const message = errorOf(name);
    return (
      <View style={styles.section}>
        <Text style={styles.label}>{label}</Text>
        <TextInput
          accessibilityLabel={label}
          aria-invalid={message === undefined ? undefined : true}
          style={[styles.input, message === undefined ? null : styles.invalid]}
          value={values[name]}
          onChangeText={(text) => set(name, text)}
          editable={!pending}
          placeholderTextColor={colors.onSurfaceVariant}
          {...extra}
        />
        {fieldError(name)}
      </View>
    );
  };

  /** Checks the form cannot express in the schema; returns whether the values are sendable. */
  const extraChecks = (current: NewReservationValues): boolean => {
    let ok = true;
    if (current.mode === "booking" && ISO_DATE.test(current.date) && current.date < today) {
      setError("date", { type: "validate", message: t("new.validation.datePast") });
      ok = false;
    }
    const counter = current.preferredArea === "COUNTER" ? counterTableOf(tables, areas) : undefined;
    if (counter !== undefined && !tableFits(counter, current.partySize)) {
      setError("preferredArea", {
        type: "validate",
        message: t("new.capacity.counterTooBig", { max: counter.maxPartySize ?? counter.maxSeats }),
      });
      ok = false;
    }
    return ok;
  };

  const applyFailure = (error: unknown) => {
    const classified = classifyCreateFailure(error);
    if (classified.kind === "validation") {
      let unknown = false;
      for (const item of classified.errors) {
        const field = SERVER_FIELDS[item.field];
        if (field === undefined) unknown = true;
        else setError(field, { type: "server", message: item.message });
      }
      if (unknown) setFailure({ kind: "generic", traceId: traceIdOf(error) });
    } else if (classified.kind === "offline") {
      setFailure({ kind: "offline" });
    } else {
      // Task 05 maps 409 / 422 / 403 / 404 to their own messages.
      setFailure({ kind: "generic", traceId: traceIdOf(error) });
    }
  };

  const onValid = async (parsed: NewReservationValues) => {
    // The ref guards synchronously: `pending` only updates after React re-renders.
    if (inFlight.current || !onlineManager.isOnline()) return;
    if (!extraChecks(parsed)) return;
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    const counter = parsed.preferredArea === "COUNTER" ? counterTableOf(tables, areas) : undefined;
    const body = toCreateRequest(
      { ...parsed, tableId: parsed.tableId === "" ? (counter?.id ?? "") : parsed.tableId },
      { force: false },
    );
    try {
      const item = await create.mutateAsync(body);
      // Stays locked after a save: the screen is leaving.
      onSaved(item);
    } catch (error) {
      inFlight.current = false;
      applyFailure(error);
    } finally {
      setPending(false);
    }
  };

  const submit = () => {
    if (inFlight.current || blocked) return;
    void handleSubmit(onValid, () => void extraChecks(values))();
  };

  const submitLabel = t(walkIn ? "new.submit.walkIn" : "new.submit.booking");
  const submitButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={submitLabel}
      accessibilityState={{ disabled: blocked, busy: pending }}
      disabled={blocked}
      onPress={submit}
      style={primary}
    >
      <Text style={[styles.secondaryText, { color: blocked ? colors.outline : colors.onPrimary }]}>
        {submitLabel}
      </Text>
    </Pressable>
  );

  const stepper = (label: string, name: string, icon: "remove" | "add", delta: number) => {
    const next = values.partySize + delta;
    const off = pending || next < 1 || next > 100;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => {
          set("partySize", next);
          clearErrors("preferredArea");
        }}
        style={[styles.stepButton, { opacity: off ? 0.6 : 1 }]}
        testID={name}
      >
        <Icon name={icon} color={colors.onSurface} />
      </Pressable>
    );
  };

  const offline = !online || failure?.kind === "offline";

  return (
    <View testID="new-reservation-form" style={styles.root}>
      <OfflineBanner offline={offline} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SegmentedControl
          testID="new-reservation-mode"
          label={t("new.mode.label")}
          value={values.mode}
          disabled={pending}
          onChange={(mode) => {
            set("mode", mode);
            clearErrors(["date", "time"]);
          }}
          options={[
            { value: "booking", label: t("new.mode.booking") },
            { value: "walkIn", label: t("new.mode.walkIn") },
          ]}
        />

        <View testID="new-reservation-party" style={styles.section}>
          <Text style={styles.label}>{t("new.party.label")}</Text>
          <View style={styles.stepper}>
            {stepper(t("new.party.decrease"), "new-reservation-party-decrease", "remove", -1)}
            <Text style={styles.stepValue}>
              {t("new.party.value", { count: values.partySize })}
            </Text>
            {stepper(t("new.party.increase"), "new-reservation-party-increase", "add", 1)}
          </View>
          {fieldError("partySize")}
        </View>

        {walkIn ? (
          <View style={styles.now}>
            <Icon name="schedule" color={colors.primary} />
            <View>
              <Text style={styles.nowTitle}>{t("new.walkInNow.title")}</Text>
              <Text style={styles.nowBody}>{t("new.walkInNow.body")}</Text>
            </View>
          </View>
        ) : (
          <>
            <DateField
              testID="new-reservation-date"
              label={t("new.date.label")}
              value={values.date}
              min={today}
              disabled={pending}
              error={errorOf("date")}
              onChange={(date) => {
                set("date", date);
                clearErrors("date");
              }}
            />
            <View style={styles.section}>
              <Text style={styles.label}>{t("new.time.label")}</Text>
              <SlotPicker
                slots={slots}
                value={values.time}
                disabled={pending}
                onChange={(slot) => {
                  set("time", slot.startAt);
                  clearErrors("time");
                }}
              />
              {slots.length === 0 ? (
                <Text style={styles.helper}>{t("new.time.noneMessage")}</Text>
              ) : null}
              {fieldError("time")}
            </View>
          </>
        )}

        {kinds.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.label}>{t("new.area.label")}</Text>
            <SegmentedControl
              testID="new-reservation-area"
              label={t("new.area.label")}
              value={values.preferredArea === "" ? "any" : values.preferredArea}
              disabled={pending}
              onChange={(value) => {
                set("preferredArea", value === "any" ? "" : value);
                clearErrors("preferredArea");
              }}
              options={[
                { value: "any", label: t("new.area.any") },
                ...kinds.map((kind) => ({ value: kind, label: t(`new.area.${kind}`) })),
              ]}
            />
            {fieldError("preferredArea")}
          </View>
        ) : null}

        <View testID="new-reservation-guest" style={styles.group}>
          {textInput("fullName", t("new.guest.name"), {
            placeholder: t("new.guest.namePlaceholder"),
            autoCapitalize: "words",
            autoComplete: "name",
          })}
          <PhoneField
            value={phoneParts}
            disabled={pending}
            error={errorOf("phone")}
            onChange={(next) => {
              setPhoneParts(next);
              set("phone", composePhone(next));
            }}
          />
          {textInput("email", t("new.guest.email"), {
            placeholder: t("new.guest.emailPlaceholder"),
            keyboardType: "email-address",
            autoCapitalize: "none",
            autoComplete: "email",
          })}
          <SegmentedControl
            label={t("new.guest.language")}
            value={values.locale}
            disabled={pending}
            onChange={(locale) => set("locale", locale)}
            options={[
              { value: "it", label: t("new.language.it") },
              { value: "en", label: t("new.language.en") },
            ]}
          />
        </View>

        {textInput("guestNotes", t("new.notes.guest"), {
          placeholder: t("new.notes.placeholder"),
          multiline: true,
          style: [styles.input, styles.notes],
        })}
        {textInput("internalNotes", t("new.notes.internal"), {
          multiline: true,
          style: [styles.input, styles.notes],
        })}

        <View testID="new-reservation-status" accessibilityLiveRegion="polite" />
        {failure === null || failure.kind === "offline" ? null : (
          <View
            testID="new-reservation-form-error"
            accessible
            accessibilityRole="alert"
            style={styles.alert}
          >
            <Text style={styles.alertText}>{tc("errors.generic")}</Text>
            {failure.traceId === undefined ? null : (
              <Text style={styles.alertTrace}>{`${tc("state.traceId")}: ${failure.traceId}`}</Text>
            )}
          </View>
        )}
        {onCancel === undefined ? submitButton : null}
      </ScrollView>
      {onCancel === undefined ? null : (
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("new.cancel")}
            onPress={onCancel}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>{t("new.cancel")}</Text>
          </Pressable>
          {submitButton}
        </View>
      )}
    </View>
  );
}
