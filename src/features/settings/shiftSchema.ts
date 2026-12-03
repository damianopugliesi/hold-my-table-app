import { z } from "zod";

/** i18n keys (namespace `settings`) used as issue messages. */
export const shiftMessageKeys = [
  "hours.errors.nameRequired",
  "hours.errors.nameTooLong",
  "hours.errors.daysRequired",
  "hours.errors.startInvalid",
  "hours.errors.lastSeatingInvalid",
  "hours.errors.intervalInvalid",
  "hours.errors.seatingsRequired",
  "hours.errors.seatingInvalid",
  "hours.errors.seatingsDuplicate",
  "hours.errors.durationInvalid",
  "hours.errors.maxCoversInvalid",
] as const;

export type ShiftMessageKey = (typeof shiftMessageKeys)[number];

export function isShiftMessageKey(value: unknown): value is ShiftMessageKey {
  return shiftMessageKeys.some((key) => key === value);
}

/** 24 h `HH:mm`, two digits each (00:00-23:59). */
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DIGITS = /^\d+$/;

const time = (message: ShiftMessageKey) => z.string().regex(TIME_PATTERN, message);

/** Blank = not set (`undefined`); otherwise digits only, within the contract range. */
const optionalInteger = (min: number, max: number, message: ShiftMessageKey) =>
  z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      if (value === "") return;
      const n = Number(value);
      if (!DIGITS.test(value) || n < min || n > max)
        ctx.addIssue({ code: "custom", message });
    })
    .transform((value) => (value === "" ? undefined : Number(value)));

/**
 * The shift form values (what the inputs hold) against `CreateShiftRequest` in
 * docs/api-contract/openapi.yaml. Parsed data: trimmed name, sorted days and seatings,
 * `durationMin` / `maxCovers` as numbers or `undefined`. ROLLING needs the interval and ignores
 * the seatings, FIXED the other way round. A last seating before the start is valid (the shift
 * ends after midnight).
 */
export const shiftSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "hours.errors.nameRequired")
      .pipe(z.string().max(40, "hours.errors.nameTooLong")),
    days: z
      .array(z.number().int().min(1).max(7))
      .min(1, "hours.errors.daysRequired")
      .transform((days) => [...days].sort((a, b) => a - b)),
    start: time("hours.errors.startInvalid"),
    lastSeating: time("hours.errors.lastSeatingInvalid"),
    seatingMode: z.enum(["ROLLING", "FIXED"]),
    slotInterval: z.number(),
    seatings: z.array(z.string()).transform((seatings) => [...seatings].sort()),
    durationMin: optionalInteger(15, 720, "hours.errors.durationInvalid"),
    maxCovers: optionalInteger(1, Number.MAX_SAFE_INTEGER, "hours.errors.maxCoversInvalid"),
    areaId: z.string().nullable(),
    active: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.seatingMode === "ROLLING") {
      if (![15, 30, 45].includes(value.slotInterval))
        ctx.addIssue({
          code: "custom",
          path: ["slotInterval"],
          message: "hours.errors.intervalInvalid",
        });
      return;
    }
    const fail = (message: ShiftMessageKey) =>
      ctx.addIssue({ code: "custom", path: ["seatings"], message });
    if (value.seatings.length === 0) fail("hours.errors.seatingsRequired");
    else if (!value.seatings.every((seating) => TIME_PATTERN.test(seating)))
      fail("hours.errors.seatingInvalid");
    else if (new Set(value.seatings).size !== value.seatings.length)
      fail("hours.errors.seatingsDuplicate");
  });

export type ShiftValues = z.infer<typeof shiftSchema>;
export type ShiftFormValues = z.input<typeof shiftSchema>;
