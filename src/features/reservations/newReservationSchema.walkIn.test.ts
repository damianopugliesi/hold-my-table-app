/**
 * Task 05b-03 (docs/tasks/05b-fixes-03-walk-in-guest.md AC 1-3): the "name or phone" rule is for
 * bookings only; a walk-in with no guest data sends the placeholder name (backend E8-7 needs
 * `fullName` or `phone`).
 *
 * Assumed API: `toCreateRequest(values, { force, walkInName })`; `walkInName` is the placeholder
 * (i18n key `reservations:new.guest.walkInName`), used only when a walk-in has no name and no phone.
 */
import enReservations from "@/i18n/locales/en/reservations.json";
import itReservations from "@/i18n/locales/it/reservations.json";

import {
  newReservationSchema,
  toCreateRequest,
  type NewReservationValues,
} from "./newReservationSchema";

const PLACEHOLDER = "Walk-in";

function values(overrides: Partial<NewReservationValues> = {}): NewReservationValues {
  return {
    mode: "walkIn",
    partySize: 2,
    date: "",
    time: "",
    preferredArea: "",
    fullName: "",
    phone: "",
    email: "",
    locale: "it",
    guestNotes: "",
    internalNotes: "",
    tableId: "",
    ...overrides,
  };
}

const paths = (input: NewReservationValues) => {
  const result = newReservationSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
};

describe("schema: walk-in guest is optional (AC 1, 2, 3)", () => {
  it("a walk-in with every guest field empty is valid", () => {
    expect(paths(values())).toEqual([]);
  });

  it("a walk-in with only spaces in the name and a blank phone is valid", () => {
    expect(paths(values({ fullName: "   ", phone: " - " }))).toEqual([]);
  });

  it("a walk-in still validates a filled phone and e-mail", () => {
    expect(paths(values({ phone: "123" }))).toEqual(["phone"]);
    expect(paths(values({ email: "nope" }))).toEqual(["email"]);
  });

  it("a booking with neither name nor phone is still an error on both fields", () => {
    const found = paths(
      values({ mode: "booking", date: "2026-12-11", time: "2026-12-11T20:00:00+01:00" }),
    );
    expect(found).toEqual(expect.arrayContaining(["fullName", "phone"]));
  });
});

describe("toCreateRequest: walk-in placeholder (AC 1, 2)", () => {
  const send = (overrides: Partial<NewReservationValues>) =>
    toCreateRequest(values(overrides), { force: false, walkInName: PLACEHOLDER });

  it("no name, no phone: fullName is the placeholder, phone and e-mail null", () => {
    const body = send({});
    expect(body.walkIn).toBe(true);
    expect("startAt" in body).toBe(false);
    expect(body.guest).toEqual({ fullName: PLACEHOLDER, phone: null, email: null });
  });

  it("a blank name counts as no name", () => {
    expect(send({ fullName: "   " }).guest.fullName).toBe(PLACEHOLDER);
  });

  it("a name is sent as typed (trimmed), not the placeholder", () => {
    expect(send({ fullName: " Luca " }).guest.fullName).toBe("Luca");
  });

  it("only a phone: fullName null and the E.164 phone", () => {
    expect(send({ phone: "+39 333 123-4567" }).guest).toEqual({
      fullName: null,
      phone: "+393331234567",
      email: null,
    });
  });

  it("only an e-mail: the placeholder (the backend needs a name or a phone)", () => {
    expect(send({ email: "a@example.test" }).guest).toEqual({
      fullName: PLACEHOLDER,
      phone: null,
      email: "a@example.test",
    });
  });

  it("a booking never gets the placeholder", () => {
    const body = toCreateRequest(
      values({ mode: "booking", time: "2026-12-11T20:00:00+01:00", phone: "+393331234567" }),
      { force: false, walkInName: PLACEHOLDER },
    );
    expect(body.guest.fullName).toBeNull();
  });
});

describe("i18n keys of 05b-03 (IT and EN)", () => {
  it.each([
    ["it", itReservations],
    ["en", enReservations],
  ])("%s has the guest keys", (_lang, json) => {
    const guest = json.new.guest as Record<string, string>;
    for (const key of ["optional", "nameOrPhoneHint", "addContacts", "walkInName"]) {
      expect(typeof guest[key]).toBe("string");
      expect(guest[key]).not.toBe("");
    }
    expect(guest.walkInName).toBe(PLACEHOLDER);
  });
});
