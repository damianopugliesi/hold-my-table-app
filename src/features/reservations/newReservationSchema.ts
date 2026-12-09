import { z } from "zod";

import type { components } from "@/api/schema";

type CreateRequest = components["schemas"]["ManagerCreateReservationRequest"];
type Table = components["schemas"]["TableResponse"];

/** i18n keys (namespace `reservations`) used as issue messages. */
export const newReservationMessageKeys = [
  "new.validation.dateRequired",
  "new.validation.timeRequired",
  "new.validation.nameOrPhoneRequired",
  "new.validation.phoneInvalid",
  "new.validation.emailInvalid",
  "new.validation.emailTooLong",
  "new.validation.nameTooLong",
  "new.validation.guestNotesTooLong",
  "new.validation.internalNotesTooLong",
  "new.validation.partySizeInvalid",
] as const;

export type NewReservationMessageKey = (typeof newReservationMessageKeys)[number];

const E164 = /^\+[1-9][0-9]{6,14}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Spaces and dashes removed. */
function normalizePhone(phone: string): string {
  return phone.replace(/[\s-]/g, "");
}

const emailCheck = z.string().email();

/**
 * Mirrors `ManagerCreateReservationRequest` (docs/api-contract/openapi.yaml). Flat: every field
 * is a string or number of the form. `time` holds the chosen slot's `startAt` (ISO with offset).
 * Every message is a key of the `reservations` i18n namespace.
 */
export const newReservationSchema = z
  .object({
    mode: z.enum(["booking", "walkIn"]),
    partySize: z
      .number({ error: "new.validation.partySizeInvalid" })
      .refine((n) => Number.isInteger(n) && n >= 1 && n <= 100, "new.validation.partySizeInvalid"),
    date: z.string(),
    time: z.string(),
    preferredArea: z.enum(["", "INDOOR", "OUTDOOR", "COUNTER"]),
    fullName: z.string().trim().max(120, "new.validation.nameTooLong"),
    phone: z
      .string()
      .refine(
        (value) => normalizePhone(value) === "" || E164.test(normalizePhone(value)),
        "new.validation.phoneInvalid",
      ),
    email: z
      .string()
      .trim()
      .superRefine((value, ctx) => {
        if (value === "") return;
        if (value.length > 254) {
          ctx.addIssue({ code: "custom", message: "new.validation.emailTooLong" });
        } else if (!emailCheck.safeParse(value).success) {
          ctx.addIssue({ code: "custom", message: "new.validation.emailInvalid" });
        }
      }),
    locale: z.enum(["it", "en"]),
    guestNotes: z.string().trim().max(1000, "new.validation.guestNotesTooLong"),
    internalNotes: z.string().trim().max(2000, "new.validation.internalNotesTooLong"),
    tableId: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.mode === "booking") {
      if (!ISO_DATE.test(values.date)) {
        ctx.addIssue({ code: "custom", path: ["date"], message: "new.validation.dateRequired" });
      }
      if (values.time === "") {
        ctx.addIssue({ code: "custom", path: ["time"], message: "new.validation.timeRequired" });
      }
    }
    if (
      values.mode === "booking" &&
      values.fullName.trim() === "" &&
      normalizePhone(values.phone) === ""
    ) {
      for (const path of ["fullName", "phone"]) {
        ctx.addIssue({
          code: "custom",
          path: [path],
          message: "new.validation.nameOrPhoneRequired",
        });
      }
    }
  });

export type NewReservationValues = z.infer<typeof newReservationSchema>;

/** Trimmed text, `null` when empty. */
function orNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * The request body for valid values. A walk-in has `walkIn: true` and no `startAt`; `tableIds`
 * only when a table is chosen; `force` is true only on the retry after a `422`. A walk-in with no
 * name and no phone is sent with `walkInName` as the guest name (the API needs one of the two).
 */
export function toCreateRequest(
  values: NewReservationValues,
  { force, walkInName }: { force: boolean; walkInName?: string },
): CreateRequest {
  const walkIn = values.mode === "walkIn";
  const phone = normalizePhone(values.phone);
  const name = orNull(values.fullName);
  return {
    ...(walkIn ? {} : { startAt: values.time }),
    partySize: values.partySize,
    guest: {
      fullName: walkIn && name === null && phone === "" ? (walkInName ?? null) : name,
      email: orNull(values.email),
      phone: phone === "" ? null : phone,
    },
    preferredArea: values.preferredArea === "" ? null : values.preferredArea,
    ...(values.tableId === "" ? {} : { tableIds: [values.tableId] }),
    walkIn,
    force,
    guestNotes: orNull(values.guestNotes),
    internalNotes: orNull(values.internalNotes),
    locale: values.locale,
  };
}

/** Capacity rule, never forced: the counter seats up to `maxPartySize ?? maxSeats`. */
export function tableFits(table: Table, partySize: number): boolean {
  const limit = table.shared ? (table.maxPartySize ?? table.maxSeats) : table.maxSeats;
  return partySize <= limit;
}
