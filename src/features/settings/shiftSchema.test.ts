/**
 * Task 03-07: `src/features/settings/shiftSchema.ts` (docs/tasks/03-setup-07-weekly-shifts.md;
 * limits from `CreateShiftRequest` in docs/api-contract/openapi.yaml: name max 40, durationMin
 * 15-720, maxCovers >= 1).
 *
 * Contract:
 *  - named export `shiftSchema`: zod object of the FORM values (what the inputs hold):
 *      { name: string, days: number[] (ISO 1-7), start: "HH:mm", lastSeating: "HH:mm",
 *        seatingMode: "ROLLING" | "FIXED", slotInterval: number, seatings: string[],
 *        durationMin: string, maxCovers: string, areaId: string | null, active: boolean }
 *    `durationMin` / `maxCovers` are text inputs: "" (after trim) means "not set" and parses to
 *    `undefined`; otherwise they must be integers (text of digits) in range and parse to numbers.
 *  - Parsed data: name trimmed; days sorted ascending; seatings sorted ascending (FIXED).
 *  - name: required (blank counts as empty), at most 40. days: at least one.
 *  - start and lastSeating: 24 h `HH:mm` (00:00-23:59, two digits each). A lastSeating before the
 *    start is valid (the shift ends after midnight).
 *  - ROLLING: `slotInterval` must be 15, 30 or 45; `seatings` is ignored.
 *  - FIXED: `seatings` needs at least one time, each `HH:mm`, no duplicates; `slotInterval` is
 *    ignored (any number accepted).
 *  - Issue `message` is an i18n key of the `settings` namespace, `path[0]` the field name:
 *      hours.errors.{nameRequired,nameTooLong,daysRequired,startInvalid,lastSeatingInvalid,
 *      intervalInvalid,seatingsRequired,seatingInvalid,seatingsDuplicate,durationInvalid,
 *      maxCoversInvalid}
 *    (seatingsRequired / seatingInvalid / seatingsDuplicate on path `seatings`).
 *  - also exports `shiftMessageKeys` (readonly tuple of those eleven keys, without the
 *    `settings:` prefix), the guard `isShiftMessageKey(value: unknown): value is ...` and the type
 *    `ShiftValues = z.infer<typeof shiftSchema>`.
 */
import { i18n } from "@/i18n";

import { isShiftMessageKey, shiftMessageKeys, shiftSchema } from "./shiftSchema";

const valid = {
  name: "Cena",
  days: [2, 3],
  start: "19:00",
  lastSeating: "21:30",
  seatingMode: "ROLLING" as const,
  slotInterval: 30,
  seatings: [] as string[],
  durationMin: "",
  maxCovers: "",
  areaId: null as string | null,
  active: true,
};

function issues(value: unknown) {
  const result = shiftSchema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map((i) => ({ path: String(i.path[0]), message: i.message }));
}

const fixed = (seatings: string[]) => ({ ...valid, seatingMode: "FIXED" as const, seatings });

describe("shiftSchema", () => {
  it("accepts a valid ROLLING shift", () => {
    const result = shiftSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({
        name: "Cena",
        days: [2, 3],
        start: "19:00",
        lastSeating: "21:30",
        seatingMode: "ROLLING",
        slotInterval: 30,
        areaId: null,
        active: true,
      });
      expect(result.data.durationMin).toBeUndefined();
      expect(result.data.maxCovers).toBeUndefined();
    }
  });

  it("trims the name and sorts the days", () => {
    const result = shiftSchema.safeParse({ ...valid, name: "  Cena  ", days: [5, 2, 3] });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Cena");
      expect(result.data.days).toEqual([2, 3, 5]);
    }
  });

  it("parses duration and max covers to numbers", () => {
    const result = shiftSchema.safeParse({ ...valid, durationMin: " 90 ", maxCovers: "40" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.durationMin).toBe(90);
      expect(result.data.maxCovers).toBe(40);
    }
  });

  it("accepts an area id and an inactive shift", () => {
    const areaId = "aaaaaaaa-0000-4000-8000-000000000002";
    expect(shiftSchema.safeParse({ ...valid, areaId, active: false }).success).toBe(true);
  });

  describe("name", () => {
    it.each([
      ["empty", "", "hours.errors.nameRequired"],
      ["blank", "   ", "hours.errors.nameRequired"],
      ["longer than 40", "x".repeat(41), "hours.errors.nameTooLong"],
    ])("rejects a name that is %s", (_l, name, message) => {
      expect(issues({ ...valid, name })).toEqual([{ path: "name", message }]);
    });

    it("accepts exactly 40 characters", () => {
      expect(shiftSchema.safeParse({ ...valid, name: "x".repeat(40) }).success).toBe(true);
    });
  });

  it("needs at least one day", () => {
    expect(issues({ ...valid, days: [] })).toEqual([
      { path: "days", message: "hours.errors.daysRequired" },
    ]);
  });

  describe("times", () => {
    it.each(["", "9:00", "24:00", "19:60", "19.00", "1900", "ab:cd", "19:0"])(
      "rejects start %j",
      (start) => {
        expect(issues({ ...valid, start })).toEqual([
          { path: "start", message: "hours.errors.startInvalid" },
        ]);
      },
    );

    it.each(["", "25:00", "7:30"])("rejects last seating %j", (lastSeating) => {
      expect(issues({ ...valid, lastSeating })).toEqual([
        { path: "lastSeating", message: "hours.errors.lastSeatingInvalid" },
      ]);
    });

    it.each(["00:00", "23:59", "07:05"])("accepts %s", (time) => {
      expect(shiftSchema.safeParse({ ...valid, start: time, lastSeating: time }).success).toBe(
        true,
      );
    });

    it("accepts a last seating before the start (ends after midnight)", () => {
      expect(
        shiftSchema.safeParse({ ...valid, start: "22:00", lastSeating: "01:00" }).success,
      ).toBe(true);
    });
  });

  describe("ROLLING interval", () => {
    it.each([15, 30, 45])("accepts %i", (slotInterval) => {
      expect(shiftSchema.safeParse({ ...valid, slotInterval }).success).toBe(true);
    });

    it.each([0, 10, 20, 60, 22.5])("rejects %s", (slotInterval) => {
      expect(issues({ ...valid, slotInterval })).toEqual([
        { path: "slotInterval", message: "hours.errors.intervalInvalid" },
      ]);
    });

    it("ignores the seatings", () => {
      expect(shiftSchema.safeParse({ ...valid, seatings: ["nonsense"] }).success).toBe(true);
    });
  });

  describe("FIXED seatings", () => {
    it("accepts one seating and ignores the interval", () => {
      expect(shiftSchema.safeParse({ ...fixed(["19:00"]), slotInterval: 0 }).success).toBe(true);
    });

    it("sorts the seatings", () => {
      const result = shiftSchema.safeParse(fixed(["21:15", "19:00", "20:00"]));
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.seatings).toEqual(["19:00", "20:00", "21:15"]);
    });

    it("needs at least one", () => {
      expect(issues(fixed([]))).toEqual([
        { path: "seatings", message: "hours.errors.seatingsRequired" },
      ]);
    });

    it("rejects an invalid time", () => {
      expect(issues(fixed(["19:00", "25:00"]))).toEqual([
        { path: "seatings", message: "hours.errors.seatingInvalid" },
      ]);
    });

    it("rejects duplicates", () => {
      expect(issues(fixed(["19:00", "21:00", "19:00"]))).toEqual([
        { path: "seatings", message: "hours.errors.seatingsDuplicate" },
      ]);
    });
  });

  describe("optional numbers", () => {
    it.each(["14", "721", "abc", "90.5", "-30", "9 0"])("rejects duration %j", (durationMin) => {
      expect(issues({ ...valid, durationMin })).toEqual([
        { path: "durationMin", message: "hours.errors.durationInvalid" },
      ]);
    });

    it.each(["15", "720"])("accepts duration %s", (durationMin) => {
      expect(shiftSchema.safeParse({ ...valid, durationMin }).success).toBe(true);
    });

    it.each(["0", "-1", "1.5", "x"])("rejects max covers %j", (maxCovers) => {
      expect(issues({ ...valid, maxCovers })).toEqual([
        { path: "maxCovers", message: "hours.errors.maxCoversInvalid" },
      ]);
    });

    it("accepts max covers 1", () => {
      expect(shiftSchema.safeParse({ ...valid, maxCovers: "1" }).success).toBe(true);
    });
  });

  describe("message keys", () => {
    it("lists the eleven keys and recognises them", () => {
      expect([...shiftMessageKeys].sort()).toEqual(
        [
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
        ].sort(),
      );
      for (const key of shiftMessageKeys) expect(isShiftMessageKey(key)).toBe(true);
      expect(isShiftMessageKey("hours.errors.nope")).toBe(false);
      expect(isShiftMessageKey(42)).toBe(false);
    });

    it.each(["it", "en"])("has every key in %s", (lng) => {
      for (const key of shiftMessageKeys) {
        expect(i18n.exists(key, { lng, ns: "settings" })).toBe(true);
      }
    });
  });
});
