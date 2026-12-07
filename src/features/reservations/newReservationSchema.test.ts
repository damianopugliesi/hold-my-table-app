/**
 * Form schema, request builder and capacity rule of the new reservation (chapter 05, Shared
 * conventions, Form rules; contract `ManagerCreateReservationRequest`).
 *
 * `time` holds the chosen slot's `startAt` (ISO with offset): the date and the time zone are
 * already resolved by `slotsForDay`, `toCreateRequest` sends it as is.
 */
import enReservations from "@/i18n/locales/en/reservations.json";
import itReservations from "@/i18n/locales/it/reservations.json";
import { counterTableFixture, tableFixture } from "@/test/setupHandlers";

import {
  newReservationSchema,
  tableFits,
  toCreateRequest,
  type NewReservationValues,
} from "./newReservationSchema";

const SLOT = "2026-12-11T20:00:00+01:00";

function values(overrides: Partial<NewReservationValues> = {}): NewReservationValues {
  return {
    mode: "booking",
    partySize: 2,
    date: "2026-12-11",
    time: SLOT,
    preferredArea: "",
    fullName: "Anna Verdi",
    phone: "+393478124590",
    email: "",
    locale: "it",
    guestNotes: "",
    internalNotes: "",
    tableId: "",
    ...overrides,
  };
}

/** Issues as `path -> messages`, so a test says which field failed with which key. */
function issues(input: NewReservationValues) {
  const result = newReservationSchema.safeParse(input);
  const byPath: Record<string, string[]> = {};
  if (!result.success) {
    for (const issue of result.error.issues) {
      const path = issue.path.join(".");
      (byPath[path] ??= []).push(issue.message);
    }
  }
  return byPath;
}

const valid = (input: NewReservationValues) => Object.keys(issues(input)).length === 0;

describe("newReservationSchema: mode, date and time", () => {
  it("accepts a complete booking", () => {
    expect(valid(values())).toBe(true);
  });

  it("a walk-in needs no date and no time", () => {
    expect(valid(values({ mode: "walkIn", date: "", time: "" }))).toBe(true);
  });

  it("a booking needs a date and a time", () => {
    expect(issues(values({ date: "" }))).toEqual({ date: ["new.validation.dateRequired"] });
    expect(issues(values({ time: "" }))).toEqual({ time: ["new.validation.timeRequired"] });
    expect(Object.keys(issues(values({ date: "", time: "" }))).sort()).toEqual(["date", "time"]);
  });

  it("rejects a date that is not YYYY-MM-DD", () => {
    expect(issues(values({ date: "11/12/2026" }))).toHaveProperty("date");
  });
});

describe("newReservationSchema: guest identity (at least name or phone)", () => {
  it("neither name nor phone is an error on both fields", () => {
    const result = issues(values({ fullName: "", phone: "" }));
    expect(result.fullName).toEqual(["new.validation.nameOrPhoneRequired"]);
    expect(result.phone).toEqual(["new.validation.nameOrPhoneRequired"]);
  });

  it("blank spaces count as empty", () => {
    const result = issues(values({ fullName: "   ", phone: "" }));
    expect(result).toHaveProperty("fullName");
    expect(result).toHaveProperty("phone");
  });

  it("only a name is enough, only a phone is enough", () => {
    expect(valid(values({ phone: "" }))).toBe(true);
    expect(valid(values({ fullName: "" }))).toBe(true);
  });

  it("a walk-in needs the same identity", () => {
    const result = issues(values({ mode: "walkIn", date: "", time: "", fullName: "", phone: "" }));
    expect(result).toHaveProperty("fullName");
    expect(result).toHaveProperty("phone");
  });
});

describe("newReservationSchema: phone (E.164 after stripping spaces and dashes)", () => {
  it.each(["+39 347 812-4590", "+393478124590", "+1 212 555 0100", "+44-20-7946-0958"])(
    "accepts %s",
    (phone) => {
      expect(valid(values({ phone }))).toBe(true);
    },
  );

  it.each([
    ["country code starting with 0", "+0 347 812 4590"],
    ["no plus sign", "393478124590"],
    ["too short (6 digits)", "+39 3478"],
    ["too long (16 digits)", "+39 3478 1245 9012 345"],
    ["letters", "+39 abc 812 4590"],
  ])("rejects %s", (_name, phone) => {
    expect(issues(values({ phone }))).toEqual({ phone: ["new.validation.phoneInvalid"] });
  });

  it("accepts the shortest (7 digits) and the longest (15 digits) E.164 number", () => {
    expect(valid(values({ phone: "+1234567" }))).toBe(true);
    expect(valid(values({ phone: "+123456789012345" }))).toBe(true);
    expect(valid(values({ phone: "+12345" + "67890123456" }))).toBe(false);
  });
});

describe("newReservationSchema: e-mail", () => {
  it("is optional", () => {
    expect(valid(values({ email: "" }))).toBe(true);
  });

  it("is validated", () => {
    expect(issues(values({ email: "not-an-email" }))).toEqual({
      email: ["new.validation.emailInvalid"],
    });
    expect(valid(values({ email: "anna@example.test" }))).toBe(true);
    expect(valid(values({ email: "  anna@example.test  " }))).toBe(true);
  });

  it("is at most 254 characters", () => {
    // Valid e-mail of exactly n characters: 60-character local part, labels of at most 60.
    const at = (n: number) => {
      const labels: string[] = [];
      let rest = n - 61 - ".it".length;
      while (rest > 61) {
        labels.push("b".repeat(60));
        rest -= 61;
      }
      labels.push("b".repeat(rest));
      return `${"a".repeat(60)}@${labels.join(".")}.it`;
    };
    expect(valid(values({ email: at(254) }))).toBe(true);
    expect(issues(values({ email: at(255) }))).toHaveProperty("email");
  });
});

describe("newReservationSchema: limits", () => {
  it("fullName 120", () => {
    expect(valid(values({ fullName: "a".repeat(120) }))).toBe(true);
    expect(issues(values({ fullName: "a".repeat(121) }))).toEqual({
      fullName: ["new.validation.nameTooLong"],
    });
  });

  it("guestNotes 1000", () => {
    expect(valid(values({ guestNotes: "a".repeat(1000) }))).toBe(true);
    expect(issues(values({ guestNotes: "a".repeat(1001) }))).toEqual({
      guestNotes: ["new.validation.guestNotesTooLong"],
    });
  });

  it("internalNotes 2000", () => {
    expect(valid(values({ internalNotes: "a".repeat(2000) }))).toBe(true);
    expect(issues(values({ internalNotes: "a".repeat(2001) }))).toEqual({
      internalNotes: ["new.validation.internalNotesTooLong"],
    });
  });

  it("limits count the trimmed text", () => {
    expect(valid(values({ fullName: `  ${"a".repeat(120)}  ` }))).toBe(true);
  });
});

describe("newReservationSchema: party size (integer 1-100)", () => {
  it.each([1, 2, 100])("accepts %s", (partySize) => {
    expect(valid(values({ partySize }))).toBe(true);
  });

  it.each([0, -1, 101, 2.5, Number.NaN])("rejects %s", (partySize) => {
    expect(issues(values({ partySize }))).toEqual({
      partySize: ["new.validation.partySizeInvalid"],
    });
  });

  it("does not check the restaurant's min / max party size (the server answers 422)", () => {
    expect(valid(values({ partySize: 60 }))).toBe(true);
  });
});

describe("newReservationSchema: i18n keys", () => {
  it("every message key exists in the it and en reservations files", () => {
    const keys = new Set<string>();
    const inputs = [
      values({ date: "", time: "", fullName: "", phone: "" }),
      values({ phone: "+0123" }),
      values({ email: "x", fullName: "a".repeat(121), partySize: 0 }),
      values({ email: `${"a".repeat(250)}@x.it`, guestNotes: "a".repeat(1001) }),
      values({ internalNotes: "a".repeat(2001) }),
    ];
    for (const input of inputs) {
      for (const messages of Object.values(issues(input))) messages.forEach((m) => keys.add(m));
    }
    expect(keys.size).toBeGreaterThanOrEqual(8);
    const nested = (file: unknown, path: string[]) =>
      path.reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        file,
      );
    for (const key of keys) {
      expect(key).toMatch(/^new\.validation\./);
      expect(typeof nested(itReservations, key.split("."))).toBe("string");
      expect(typeof nested(enReservations, key.split("."))).toBe("string");
    }
  });
});

describe("toCreateRequest", () => {
  it("a booking sends the slot's startAt, walkIn false and no force", () => {
    const body = toCreateRequest(values(), { force: false });
    expect(body).toMatchObject({ startAt: SLOT, partySize: 2, walkIn: false });
    expect(body.force).not.toBe(true);
  });

  it("empty strings become null (guest and notes) and trimmed text is trimmed", () => {
    const body = toCreateRequest(
      values({ fullName: "  Anna Verdi ", email: "", guestNotes: "   ", internalNotes: "" }),
      { force: false },
    );
    expect(body.guest).toEqual({ fullName: "Anna Verdi", email: null, phone: "+393478124590" });
    expect(body.guestNotes).toBeNull();
    expect(body.internalNotes).toBeNull();
  });

  it("empty name and empty phone are null, not empty strings", () => {
    expect(toCreateRequest(values({ fullName: "" }), { force: false }).guest.fullName).toBeNull();
    expect(toCreateRequest(values({ phone: "" }), { force: false }).guest.phone).toBeNull();
  });

  it("sends the phone in E.164, without spaces and dashes", () => {
    const body = toCreateRequest(values({ phone: "+39 347 812-4590" }), { force: false });
    expect(body.guest.phone).toBe("+393478124590");
  });

  it("keeps filled notes and e-mail, and the locale", () => {
    const body = toCreateRequest(
      values({
        email: "anna@example.test",
        guestNotes: "Seggiolone",
        internalNotes: "VIP",
        locale: "en",
      }),
      { force: false },
    );
    expect(body).toMatchObject({
      guestNotes: "Seggiolone",
      internalNotes: "VIP",
      locale: "en",
      guest: { email: "anna@example.test" },
    });
  });

  it("force is sent only when asked", () => {
    expect(toCreateRequest(values(), { force: true }).force).toBe(true);
    expect(toCreateRequest(values(), { force: false }).force).not.toBe(true);
  });

  it("a walk-in has walkIn true and no startAt, even if a time is still in the form", () => {
    const body = toCreateRequest(values({ mode: "walkIn", date: "2026-12-11", time: SLOT }), {
      force: false,
    });
    expect(body.walkIn).toBe(true);
    expect(body).not.toHaveProperty("startAt");
  });

  it("preferredArea: the chosen kind, nothing when none", () => {
    expect(
      toCreateRequest(values({ preferredArea: "OUTDOOR" }), { force: false }).preferredArea,
    ).toBe("OUTDOOR");
    expect(
      toCreateRequest(values({ preferredArea: "" }), { force: false }).preferredArea ?? null,
    ).toBeNull();
  });

  it("tableIds only when a table is chosen, with that one table", () => {
    expect(toCreateRequest(values(), { force: false })).not.toHaveProperty("tableIds");
    expect(
      toCreateRequest(values({ tableId: tableFixture.id }), { force: false }).tableIds,
    ).toEqual([tableFixture.id]);
  });
});

describe("tableFits (capacity, never forced)", () => {
  it("a 2-4 table: 4 fits, 5 does not", () => {
    expect(tableFits(tableFixture, 4)).toBe(true);
    expect(tableFits(tableFixture, 5)).toBe(false);
  });

  it("the minimum seats are not a limit: 1 person fits a 2-4 table", () => {
    expect(tableFits(tableFixture, 1)).toBe(true);
  });

  it("a counter with maxPartySize 4 and 10 seats: 4 fits, 5 does not", () => {
    const counter = { ...counterTableFixture, maxSeats: 10, maxPartySize: 4 };
    expect(tableFits(counter, 4)).toBe(true);
    expect(tableFits(counter, 5)).toBe(false);
  });

  it("a counter without maxPartySize seats up to maxSeats", () => {
    const counter = { ...counterTableFixture, maxSeats: 8, maxPartySize: null };
    expect(tableFits(counter, 8)).toBe(true);
    expect(tableFits(counter, 9)).toBe(false);
  });

  it("maxPartySize on a non-shared table is ignored: maxSeats rules", () => {
    expect(tableFits({ ...tableFixture, maxPartySize: 2 }, 4)).toBe(true);
  });
});
