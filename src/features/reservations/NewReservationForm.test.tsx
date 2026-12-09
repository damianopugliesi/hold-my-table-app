/**
 * Task 05-04: NewReservationForm (docs/tasks/05-new-reservation-04-form-screen.md AC 1-6; chapter
 * 05 Shared conventions: Form rules, Slot rules, Error mapping, testIDs). Contract:
 * `createManagerReservation` in docs/api-contract/openapi.yaml; backend ACs E8-7 (manager create,
 * walk-in), E4-1 (slots), E14-3 (guest language defaults to the restaurant's).
 *
 * Assumed API of `./NewReservationForm` (named export `NewReservationForm`):
 *   <NewReservationForm
 *     shifts={Shift[]} areas={Area[]} tables={Table[]}
 *     timezone="Europe/Rome" defaultLocale="it" | "en"
 *     onSaved={(item: ReservationItem) => void}      // after a 201, once
 *     onDirtyChange={(dirty: boolean) => void}       // optional; true once a value differs from its default
 *   />
 *  - Needs a QueryClient and the session (`renderWithSession`); submits with `useCreateReservation`
 *    and never navigates itself (the screen does, from `onSaved`). "Now" is `new Date()` (tests use
 *    `jest.setSystemTime`).
 *  - testIDs (chapter): `new-reservation-form`, `-mode`, `-party`, `-date`, `-slots` (chips
 *    `-slot-<HHmm>`), `-area`, `-guest`, `-phone` (PhoneField default), `-form-error`
 *    (`role="alert"`, the only alert while no offline banner shows), `-status` (polite live region).
 *  - Controls by role and name: mode / area / language are `SegmentedControl`s (radios named by
 *    `new.mode.*`, `new.area.*`, `new.language.*`); stepper buttons `new.party.decrease|increase`;
 *    text inputs by label (`new.date.label`, `new.guest.name`, `new.guest.email`, `new.notes.guest`,
 *    `new.notes.internal`; the phone through `PhoneField`); submit button `new.submit.booking` /
 *    `new.submit.walkIn`.
 *  - Phone: composed as "+" + the digits of the country code + the digits of the number (spaces and
 *    dashes dropped), so "44" and "+44" give the same E.164 (task 05-03 review).
 *  - Counter (BD-11 workaround, chapter Form rules): area COUNTER and no table chosen sends the
 *    first active shared table of a COUNTER area in `tableIds`; a party above `tableFits` shows
 *    `new.capacity.counterTooBig` ({{max}}) in the form and sends nothing.
 *  - 400 `guest.phone` is the error of the phone field. Task 05-05 completes the mapping of the other
 *    failures (see the describe blocks at the end of this file).
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { nameContaining, nameStarting } from "@/test/names";
import { problem } from "@/test/problem";
import { renderWithSession } from "@/test/renderWithSession";
import { createdItem, mockCreateReservation } from "@/test/reservationHandlers";
import {
  areaFixture,
  areaShift,
  counterAreaFixture,
  counterTableFixture,
  outdoorAreaFixture,
  rollingShift,
  tableFixture,
} from "@/test/setupHandlers";

import { NewReservationForm } from "./NewReservationForm";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

// Thursday 2026-12-03, 19:10 in Rome (UTC+1), 13:10 in New York (Jest runs in America/New_York).
const NOW = new Date("2026-12-03T18:10:00Z");
const TOMORROW = "2026-12-04"; // Friday, ISO weekday 5
const SATURDAY = "2026-12-05"; // no shift

const SHIFTS = [rollingShift({ dayOfWeek: 4 }), rollingShift({ dayOfWeek: 5 })];
const AREAS = [areaFixture, counterAreaFixture];
const TABLES = [tableFixture, counterTableFixture];

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

async function renderForm(props: Partial<React.ComponentProps<typeof NewReservationForm>> = {}) {
  const onSaved = jest.fn();
  const onDirtyChange = jest.fn();
  const view = await renderWithSession(
    <NewReservationForm
      shifts={SHIFTS}
      areas={AREAS}
      tables={TABLES}
      timezone="Europe/Rome"
      defaultLocale="it"
      onSaved={onSaved}
      onDirtyChange={onDirtyChange}
      {...props}
    />,
  );
  return { ...view, onSaved, onDirtyChange };
}

const submitName = (mode: "booking" | "walkIn" = "booking") => t(`reservations:new.submit.${mode}`);
const submit = (mode: "booking" | "walkIn" = "booking") =>
  screen.getByRole("button", { name: submitName(mode) });
const radio = (group: string, name: string) =>
  within(screen.getByTestId(`new-reservation-${group}`)).getByRole("radio", { name });
const language = (code: "it" | "en") =>
  screen.getByRole("radio", { name: t(`reservations:new.language.${code}`) });
const chooseMode = (mode: "booking" | "walkIn") =>
  fireEvent.press(radio("mode", t(`reservations:new.mode.${mode}`)));
const chooseArea = (kind: "any" | "INDOOR" | "OUTDOOR" | "COUNTER") =>
  fireEvent.press(radio("area", t(`reservations:new.area.${kind}`)));
const dateInput = () =>
  within(screen.getByTestId("new-reservation-date")).getByLabelText(
    t("reservations:new.date.label"),
  );
const nameInput = () => screen.getByLabelText(nameStarting(t("reservations:new.guest.name")));
const emailInput = () => screen.getByLabelText(nameStarting(t("reservations:new.guest.email")));
const codeInput = () =>
  within(screen.getByTestId("new-reservation-phone")).getByLabelText(
    t("reservations:new.guest.countryCode"),
  );
const numberInput = () =>
  within(screen.getByTestId("new-reservation-phone")).getByLabelText(
    nameStarting(t("reservations:new.guest.phone")),
  );
const chip = (hhmm: string) => screen.getByTestId(`new-reservation-slot-${hhmm}`);
const slotRadios = () =>
  within(screen.getByTestId("new-reservation-slots")).queryAllByRole("radio");
const more = async (times: number) => {
  for (let i = 0; i < times; i += 1) {
    await fireEvent.press(
      screen.getByRole("button", { name: t("reservations:new.party.increase") }),
    );
  }
};
const setDate = (iso: string) => fireEvent.changeText(dateInput(), iso.replaceAll("-", ""));
const fillGuest = async (name = "Anna Verdi", number = "333 123 4567") => {
  await fireEvent.changeText(nameInput(), name);
  await fireEvent.changeText(numberInput(), number);
};
const invalid = (el: { props: Record<string, unknown> }) => el.props["aria-invalid"] === true;
const instant = (iso: string) => Date.parse(iso);
const lastDirty = (fn: jest.Mock) => fn.mock.calls[fn.mock.calls.length - 1]?.[0];

/** The full booking of AC 1: tomorrow 20:00, party 4, Sala. */
async function fillBooking() {
  await setDate(TOMORROW);
  await fireEvent.press(chip("2000"));
  await more(2);
  await chooseArea("INDOOR");
  await fillGuest();
}

describe("NewReservationForm booking (AC 1)", () => {
  it("sends one POST with the typed values, then calls onSaved with the returned item", async () => {
    const bodies = mockCreateReservation();
    const { onSaved } = await renderForm();
    await fillBooking();
    await fireEvent.press(submit());

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies).toHaveLength(1);
    const body = bodies[0];
    expect(instant(String(body.startAt))).toBe(instant("2026-12-04T19:00:00Z")); // 20:00 in Rome
    expect(body.partySize).toBe(4);
    expect(body.preferredArea).toBe("INDOOR");
    expect(body.guest).toMatchObject({ fullName: "Anna Verdi", phone: "+393331234567" });
    expect(body.locale).toBe("it");
    expect(body.walkIn).toBe(false);
    expect(body.force).not.toBe(true);
    expect(body.tableIds).toBeUndefined();
    expect(onSaved.mock.calls[0][0]).toMatchObject({ partySize: 4, status: "CONFIRMED" });
  });

  it("sends the restaurant's default language, and the one chosen on the control", async () => {
    const bodies = mockCreateReservation();
    await renderForm({ defaultLocale: "en" });
    await fillBooking();
    expect(language("en")).toBeChecked();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].locale).toBe("en");
  });

  it("sends the language chosen by the manager", async () => {
    const bodies = mockCreateReservation();
    await renderForm({ defaultLocale: "it" });
    await fillBooking();
    await fireEvent.press(language("en"));
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].locale).toBe("en");
  });

  it("sends the e-mail and both notes, trimmed", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await fillBooking();
    await fireEvent.changeText(emailInput(), " anna@example.test ");
    await fireEvent.changeText(
      screen.getByLabelText(t("reservations:new.notes.guest")),
      "Birthday",
    );
    await fireEvent.changeText(
      screen.getByLabelText(t("reservations:new.notes.internal")),
      "Regular",
    );
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].guest.email).toBe("anna@example.test");
    expect(bodies[0].guestNotes).toBe("Birthday");
    expect(bodies[0].internalNotes).toBe("Regular");
  });

  it("without an area chosen sends no preferred area", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await fillGuest();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].preferredArea ?? null).toBeNull();
  });

  it("today offers only the slots not yet past (19:10 in Rome)", async () => {
    await renderForm();
    expect(screen.queryByTestId("new-reservation-slot-1900")).toBeNull();
    expect(chip("1930")).toBeOnTheScreen();
    expect(chip("2130")).toBeOnTheScreen();
  });

  it("the party stepper goes up and down", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await fillGuest();
    await more(3); // 2 -> 5
    await fireEvent.press(
      screen.getByRole("button", { name: t("reservations:new.party.decrease") }),
    );
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].partySize).toBe(4);
  });
});

describe("NewReservationForm phone (AC 4, task 05-03 review)", () => {
  async function book(code: string | null, number: string) {
    const bodies = mockCreateReservation();
    await renderForm();
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    if (code !== null) await fireEvent.changeText(codeInput(), code);
    await fireEvent.changeText(numberInput(), number);
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    return bodies[0];
  }

  it("a country code typed without the plus is accepted", async () => {
    expect((await book("44", "20 7946 0958")).guest.phone).toBe("+442079460958");
  });

  it("a country code typed with the plus gives the same number", async () => {
    expect((await book("+44", "20-7946-0958")).guest.phone).toBe("+442079460958");
  });

  it("the default country code is Italy", async () => {
    expect((await book(null, "333 123 4567")).guest.phone).toBe("+393331234567");
  });

  it("shows its format hint before any error", async () => {
    await renderForm();
    expect(
      within(screen.getByTestId("new-reservation-phone")).getByText(
        t("reservations:new.guest.phoneHint"),
      ),
    ).toBeOnTheScreen();
  });
});

describe("NewReservationForm walk-in (AC 2)", () => {
  it("hides date and time, sends walkIn true with no startAt", async () => {
    const bodies = mockCreateReservation();
    const { onSaved } = await renderForm();
    await chooseMode("walkIn");
    expect(screen.queryByTestId("new-reservation-date")).toBeNull();
    expect(screen.queryByTestId("new-reservation-slots")).toBeNull();
    expect(
      screen.getByText(t("reservations:new.walkInNow.title"), { exact: false }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: submitName("booking") })).toBeNull();

    await fireEvent.changeText(nameInput(), "Luca");
    await fireEvent.press(submit("walkIn"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies).toHaveLength(1);
    expect(bodies[0].walkIn).toBe(true);
    expect("startAt" in bodies[0]).toBe(false);
    expect(bodies[0].guest.fullName).toBe("Luca");
    expect(onSaved.mock.calls[0][0]).toMatchObject({ status: "SEATED" });
  });

  it("back to booking shows date and time again", async () => {
    await renderForm();
    await chooseMode("walkIn");
    await chooseMode("booking");
    expect(screen.getByTestId("new-reservation-date")).toBeOnTheScreen();
    expect(screen.getByTestId("new-reservation-slots")).toBeOnTheScreen();
  });
});

describe("NewReservationForm validation (AC 4)", () => {
  it("no name and no phone: errors on both fields, no request", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await fireEvent.press(chip("2000"));
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(0);
    expect(invalid(nameInput())).toBe(true);
    expect(invalid(numberInput())).toBe(true);
    expect(
      screen.getAllByText(t("reservations:new.validation.nameOrPhoneRequired")).length,
    ).toBeGreaterThan(0);
  });

  it("a booking without a time: error, no request", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await fillGuest();
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(0);
    expect(screen.getByText(t("reservations:new.validation.timeRequired"))).toBeOnTheScreen();
  });

  it("an invalid phone: error on the phone, no request", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await fireEvent.press(chip("2000"));
    await fireEvent.changeText(nameInput(), "Anna");
    await fireEvent.changeText(numberInput(), "12");
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(0);
    expect(invalid(numberInput())).toBe(true);
    expect(invalid(codeInput())).toBe(true);
    expect(screen.getByText(t("reservations:new.validation.phoneInvalid"))).toBeOnTheScreen();
  });

  it("an invalid e-mail: error on the e-mail, no request", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await fireEvent.press(chip("2000"));
    await fillGuest();
    await fireEvent.changeText(emailInput(), "not-an-email");
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(0);
    expect(invalid(emailInput())).toBe(true);
    expect(screen.getByText(t("reservations:new.validation.emailInvalid"))).toBeOnTheScreen();
  });

  it("fields without errors are not marked invalid", async () => {
    await renderForm();
    expect(invalid(nameInput())).toBe(false);
    expect(invalid(numberInput())).toBe(false);
    expect(invalid(emailInput())).toBe(false);
  });

  it("a 400 with guest.phone puts the server message on the phone field and keeps the input", async () => {
    const bodies = mockCreateReservation(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "guest.phone", message: "phone number is not valid" }],
      }),
    );
    const { onSaved } = await renderForm();
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await fillGuest("Anna Verdi", "333 123 4567");
    await fireEvent.press(submit());

    expect(await screen.findByText("phone number is not valid")).toBeOnTheScreen();
    expect(bodies).toHaveLength(1);
    expect(invalid(numberInput())).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
    expect(nameInput()).toHaveDisplayValue("Anna Verdi");
    expect(numberInput()).toHaveDisplayValue("333 123 4567");
  });
});

describe("NewReservationForm slots (AC 5)", () => {
  const areas = [areaFixture, outdoorAreaFixture];
  const shifts = [
    rollingShift({ name: "Cena", start: "20:00", lastSeating: "20:30" }),
    areaShift(areaFixture.id, { name: "Aperitivo", start: "18:00", lastSeating: "18:30" }),
  ];
  const props = { areas, tables: [tableFixture], shifts };

  it("changing the area kind changes the offered slots", async () => {
    await renderForm(props);
    await setDate(TOMORROW);
    expect(slotRadios().map((r) => String(r.props.accessibilityLabel))).toEqual([
      expect.stringMatching(nameStarting("18:00")),
      expect.stringMatching(nameStarting("18:30")),
      expect.stringMatching(nameStarting("20:00")),
      expect.stringMatching(nameStarting("20:30")),
    ]);

    await chooseArea("OUTDOOR");
    expect(screen.queryByTestId("new-reservation-slot-1800")).toBeNull();
    expect(chip("2000")).toBeOnTheScreen();
    expect(slotRadios()).toHaveLength(2);

    await chooseArea("INDOOR");
    expect(chip("1800")).toBeOnTheScreen();
    expect(slotRadios()).toHaveLength(4);
  });

  it("offers only the kinds that exist among the areas", async () => {
    await renderForm(props);
    const area = within(screen.getByTestId("new-reservation-area"));
    expect(area.getByRole("radio", { name: t("reservations:new.area.any") })).toBeOnTheScreen();
    expect(area.getByRole("radio", { name: t("reservations:new.area.INDOOR") })).toBeOnTheScreen();
    expect(area.getByRole("radio", { name: t("reservations:new.area.OUTDOOR") })).toBeOnTheScreen();
    expect(area.queryByRole("radio", { name: t("reservations:new.area.COUNTER") })).toBeNull();
  });

  it("a chosen time that is no longer offered is cleared", async () => {
    const bodies = mockCreateReservation();
    await renderForm(props);
    await setDate(TOMORROW);
    await fireEvent.press(chip("1800"));
    await fillGuest();
    await chooseArea("OUTDOOR");
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(0);
    expect(screen.getByText(t("reservations:new.validation.timeRequired"))).toBeOnTheScreen();
  });

  it("a chosen time that is still offered is kept", async () => {
    const bodies = mockCreateReservation();
    await renderForm(props);
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await fillGuest();
    await chooseArea("OUTDOOR");
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(instant(String(bodies[0].startAt))).toBe(instant("2026-12-04T19:00:00Z"));
    expect(bodies[0].preferredArea).toBe("OUTDOOR");
  });

  it("a day with no shift shows the empty text; the booking submit is disabled, the walk-in's is not", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await setDate(SATURDAY);
    const slots = within(screen.getByTestId("new-reservation-slots"));
    expect(slots.getByText(t("reservations:new.time.none"))).toBeOnTheScreen();
    expect(screen.getByTestId("new-reservation-blocked-reason")).toBeOnTheScreen();
    expect(slotRadios()).toHaveLength(0);
    await fillGuest();
    expect(isDisabled(submit())).toBe(true);
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(0);

    await chooseMode("walkIn");
    expect(isDisabled(submit("walkIn"))).toBe(false);
    await fireEvent.press(submit("walkIn"));
    await waitFor(() => expect(bodies).toHaveLength(1));
  });
});

describe("NewReservationForm counter (BD-11 workaround)", () => {
  it("area Bancone with no table sends the counter's id in tableIds with preferredArea COUNTER", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await chooseArea("COUNTER");
    await fillGuest();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].preferredArea).toBe("COUNTER");
    expect(bodies[0].tableIds).toEqual([counterTableFixture.id]);
  });

  it("uses the first active counter by sortOrder, skipping inactive ones", async () => {
    const bodies = mockCreateReservation();
    const inactive = {
      ...counterTableFixture,
      id: "bbbbbbbb-0000-4000-8000-0000000000a1",
      active: false,
      sortOrder: 0,
    };
    const later = {
      ...counterTableFixture,
      id: "bbbbbbbb-0000-4000-8000-0000000000a2",
      sortOrder: 9,
    };
    await renderForm({ tables: [tableFixture, later, inactive, counterTableFixture] });
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await chooseArea("COUNTER");
    await fillGuest();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].tableIds).toEqual([counterTableFixture.id]);
  });

  it("a party above the counter limit is a form error and nothing is sent", async () => {
    const bodies = mockCreateReservation();
    await renderForm(); // limit 8: `counterTableFixture` has maxPartySize null and maxSeats 8 (maxPartySize ?? maxSeats)
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await chooseArea("COUNTER");
    await fillGuest();
    await more(7); // 2 -> 9
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(0);
    expect(
      screen.getByText(t("reservations:new.capacity.counterTooBig", { max: 8 })),
    ).toBeOnTheScreen();
  });

  it("a party of exactly the limit is sent", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await chooseArea("COUNTER");
    await fillGuest();
    await more(6); // 2 -> 8
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].partySize).toBe(8);
  });

  it("other areas send no tableIds", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await chooseArea("INDOOR");
    await fillGuest();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].tableIds).toBeUndefined();
  });
});

describe("NewReservationForm submit guards (AC 6)", () => {
  const hold = () => {
    let release: () => void = () => undefined;
    const promise = new Promise<void>((resolve) => {
      release = resolve;
    });
    return { promise, release };
  };

  it("a second press while the first is pending sends nothing; the button is disabled", async () => {
    const gate = hold();
    const bodies = mockCreateReservation(async (body) => {
      await gate.promise;
      return createdItem(body);
    });
    const { onSaved } = await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(isDisabled(submit())).toBe(true);
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(1);

    await act(async () => gate.release());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies).toHaveLength(1);
  });

  it("is disabled while offline, with the offline banner", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await fillBooking();
    await act(async () => onlineManager.setOnline(false));
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(isDisabled(submit())).toBe(true);
    await fireEvent.press(submit());
    await settle();
    expect(bodies).toHaveLength(0);

    await act(async () => onlineManager.setOnline(true));
    await waitFor(() => expect(isDisabled(submit())).toBe(false));
  });

  it("after a server failure the generic alert shows, the input survives and it can be sent again", async () => {
    const bodies = mockCreateReservation((body, n) =>
      n === 1 ? problem(500, "INTERNAL_ERROR") : createdItem(body),
    );
    const { onSaved } = await renderForm();
    await fillBooking();
    await fireEvent.press(submit());

    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(onSaved).not.toHaveBeenCalled();
    expect(nameInput()).toHaveDisplayValue("Anna Verdi");
    expect(numberInput()).toHaveDisplayValue("333 123 4567");
    expect(chip("2000")).toBeChecked();
    expect(isDisabled(submit())).toBe(false);

    await fireEvent.press(submit());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies).toHaveLength(2);
    expect(bodies[1].partySize).toBe(4);
  });

  it("a 409 keeps the input as well", async () => {
    mockCreateReservation(() => problem(409, "SLOT_TAKEN"));
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    expect(nameInput()).toHaveDisplayValue("Anna Verdi");
    expect(chip("2000")).toBeChecked();
  });

  it("a network failure keeps the input and shows an error", async () => {
    mockCreateReservation(() => Response.error());
    const { onSaved } = await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await settle();
    expect(onSaved).not.toHaveBeenCalled();
    expect(nameInput()).toHaveDisplayValue("Anna Verdi");
    expect(isDisabled(submit())).toBe(false);
  });
});

describe("NewReservationForm dirty state (task 06 hook)", () => {
  it("is clean until a value changes, dirty after, clean again when restored", async () => {
    const { onDirtyChange } = await renderForm();
    await settle();
    expect(onDirtyChange.mock.calls.some(([dirty]) => dirty === true)).toBe(false);

    await fireEvent.changeText(nameInput(), "Anna");
    await waitFor(() => expect(lastDirty(onDirtyChange)).toBe(true));

    await fireEvent.changeText(nameInput(), "");
    await waitFor(() => expect(lastDirty(onDirtyChange)).toBe(false));
  });

  it("changing the mode or the area makes it dirty", async () => {
    const { onDirtyChange } = await renderForm();
    await chooseMode("walkIn");
    await waitFor(() => expect(lastDirty(onDirtyChange)).toBe(true));
  });
});

// ---------------------------------------------------------------------------------------------
// Task 05-05: create errors, "Forza le regole", optional table.
// Chapter 05 Shared conventions (Error mapping, Form rules) and the task file, AC 1-6.
// Backend: E8-7 (force lifts the business rules, never the physical constraint), E7-3 (SLOT_TAKEN),
// E2-3 (party limits), E0-1 (error format). Contract: `createManagerReservation`, 400 / 403 / 404 /
// 409 / 422 examples (extras `minPartySize`, `maxPartySize`, `lastBookableDate`).
//
// Assumed behaviour of `NewReservationForm` (new, on top of the task 05-04 API):
//  - Mounts `TablePicker` (testID `new-reservation-table`, see ./TablePicker.test.tsx); a chosen table
//    is sent as `tableIds: [id]`; changing the party or the area clears a choice that no longer fits.
//  - Failure kinds of `classifyCreateFailure` -> ONE `new-reservation-form-error` (`role="alert"`),
//    with `reservations:new.errors.*` / `common:errors.*` text; `kind: "offline"` -> the offline
//    banner only. A rule failure (422) also shows a button named `new.force`, which sends the same
//    body plus `force: true`, once. Any field edit, and a `slotTaken` / other failure, remove it.
//  - The polite live region `new-reservation-status` holds a text after every failed save.
//  - `now` of today's slots is refreshed at least once a minute while the form is open.
// ---------------------------------------------------------------------------------------------

const outdoorTable = {
  ...tableFixture,
  id: "bbbbbbbb-0000-4000-8000-0000000000c1",
  areaId: outdoorAreaFixture.id,
  label: "T9",
  maxSeats: 4,
  sortOrder: 0,
};
const bigTable = {
  ...tableFixture,
  id: "bbbbbbbb-0000-4000-8000-0000000000c2",
  label: "T2",
  maxSeats: 8,
  sortOrder: 1,
};
const TABLE_PROPS = {
  areas: [areaFixture, outdoorAreaFixture, counterAreaFixture],
  tables: [tableFixture, bigTable, outdoorTable, counterTableFixture],
};

const tablePicker = () => screen.getByTestId("new-reservation-table");
const tableOption = (label: string) =>
  within(tablePicker()).getByRole("radio", { name: nameContaining(label) });
const autoTable = () =>
  within(tablePicker()).getByRole("radio", { name: t("reservations:new.table.any") });
const forceButton = () => screen.queryByRole("button", { name: t("reservations:new.force") });
const formError = () => screen.getByTestId("new-reservation-form-error");
const status = () => screen.getByTestId("new-reservation-status");
/** First request answered with `make()`, the next ones created. */
const failFirst = (make: () => Response) =>
  mockCreateReservation((body, n) => (n === 1 ? make() : createdItem(body)));

describe("NewReservationForm optional table (task 05-05 AC 4)", () => {
  it("offers 'Assegna automaticamente' checked by default and sends no tableIds", async () => {
    const bodies = mockCreateReservation();
    await renderForm(TABLE_PROPS);
    expect(autoTable()).toBeChecked();
    await fillBooking();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].tableIds).toBeUndefined();
  });

  it("a chosen table is sent as the only tableIds entry, without force", async () => {
    const bodies = mockCreateReservation();
    await renderForm(TABLE_PROPS);
    await fillBooking(); // party 4
    await fireEvent.press(tableOption("T2"));
    expect(tableOption("T2")).toBeChecked();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].tableIds).toEqual([bigTable.id]);
    expect(bodies[0].force).not.toBe(true);
  });

  it("a table too small for the party is disabled and a press chooses nothing", async () => {
    const bodies = mockCreateReservation();
    await renderForm(TABLE_PROPS);
    await fillBooking();
    await more(1); // party 5, T1 seats 4
    expect(isDisabled(tableOption("T1"))).toBe(true);
    await fireEvent.press(tableOption("T1"));
    expect(autoTable()).toBeChecked();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].tableIds).toBeUndefined();
  });

  it("raising the party above the chosen table's seats clears the choice", async () => {
    const bodies = mockCreateReservation();
    await renderForm(TABLE_PROPS);
    await setDate(TOMORROW);
    await fireEvent.press(chip("2000"));
    await fillGuest();
    await fireEvent.press(tableOption("T1")); // party 2, seats 4
    expect(tableOption("T1")).toBeChecked();
    await more(3); // party 5
    await waitFor(() => expect(autoTable()).toBeChecked());
    expect(tableOption("T1")).not.toBeChecked();
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].partySize).toBe(5);
    expect(bodies[0].tableIds).toBeUndefined();
  });

  it("a table that fits at the exact party size is sent", async () => {
    const bodies = mockCreateReservation();
    await renderForm(TABLE_PROPS);
    await fillBooking();
    await fireEvent.press(tableOption("T2")); // seats 8
    await more(4); // party 8
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].tableIds).toEqual([bigTable.id]);
  });

  it("the tables follow the chosen area; changing it clears a table of another area", async () => {
    const bodies = mockCreateReservation();
    await renderForm(TABLE_PROPS);
    await fillBooking(); // chooses Sala
    await chooseArea("any"); // every table is listed again
    await fireEvent.press(tableOption("T9")); // Terrazza
    expect(tableOption("T9")).toBeChecked();

    await chooseArea("INDOOR");
    expect(within(tablePicker()).queryByRole("radio", { name: nameContaining("T9") })).toBeNull();
    expect(autoTable()).toBeChecked();
    expect(tableOption("T1")).toBeOnTheScreen();

    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].preferredArea).toBe("INDOOR");
    expect(bodies[0].tableIds).toBeUndefined();
  });

  it("a table of the chosen area is kept when the party still fits", async () => {
    const bodies = mockCreateReservation();
    await renderForm(TABLE_PROPS);
    await fillBooking(); // party 4
    await chooseArea("OUTDOOR");
    await fireEvent.press(tableOption("T9"));
    await fireEvent.press(submit());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].tableIds).toEqual([outdoorTable.id]);
    expect(bodies[0].preferredArea).toBe("OUTDOOR");
  });

  it("a 400 on tableIds shows the server message in the form", async () => {
    mockCreateReservation(() =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "tableIds", message: "table is not active" }],
      }),
    );
    const { onSaved } = await renderForm(TABLE_PROPS);
    await fillBooking();
    await fireEvent.press(tableOption("T2"));
    await fireEvent.press(submit());
    expect(await screen.findByText("table is not active")).toBeOnTheScreen();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("NewReservationForm 422 and Forza le regole (task 05-05 AC 1, 2, 6)", () => {
  const rules = [
    {
      code: "PARTY_SIZE_NOT_ALLOWED",
      extras: { minPartySize: 1, maxPartySize: 8 },
      parts: () => String(t("reservations:new.errors.PARTY_SIZE_NOT_ALLOWED", { min: 1, max: 8 })),
    },
    {
      code: "SLOT_NOT_BOOKABLE",
      extras: {},
      parts: () => String(t("reservations:new.errors.SLOT_NOT_BOOKABLE")),
    },
    {
      code: "OUTSIDE_BOOKING_WINDOW",
      extras: { bookingWindowDays: 60, lastBookableDate: "2027-01-17" },
      // The text around the date; the date itself is checked apart.
      parts: () =>
        String(t("reservations:new.errors.OUTSIDE_BOOKING_WINDOW", { date: "\u0000" })).split(
          "\u0000",
        )[0],
    },
  ] as const;

  it.each(rules)(
    "$code: the alert gives the reason and the force button resends once",
    async (rule) => {
      const bodies = failFirst(() => problem(422, rule.code, rule.extras));
      const { onSaved } = await renderForm();
      await fillBooking();
      await fireEvent.press(submit());

      const alert = await screen.findByTestId("new-reservation-form-error");
      expect(alert).toHaveTextContent(rule.parts(), { exact: false });
      expect(screen.getAllByRole("alert")).toHaveLength(1);
      expect(forceButton()).toBeOnTheScreen();
      expect(onSaved).not.toHaveBeenCalled();
      expect(bodies).toHaveLength(1);
      expect(bodies[0].force).not.toBe(true);
      // The input is kept.
      expect(nameInput()).toHaveDisplayValue("Anna Verdi");
      expect(chip("2000")).toBeChecked();

      await fireEvent.press(forceButton() as NonNullable<ReturnType<typeof forceButton>>);
      await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
      expect(bodies).toHaveLength(2);
      expect(bodies[1]).toEqual({ ...bodies[0], force: true });
      expect(onSaved.mock.calls[0][0]).toMatchObject({ partySize: 4 });
    },
  );

  it("PARTY_SIZE_NOT_ALLOWED names the allowed range (1 to 8)", async () => {
    failFirst(() => problem(422, "PARTY_SIZE_NOT_ALLOWED", { minPartySize: 1, maxPartySize: 8 }));
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(/\b1\b/);
    expect(alert).toHaveTextContent(/\b8\b/);
  });

  it("OUTSIDE_BOOKING_WINDOW shows lastBookableDate as the calendar day, whatever the machine zone", async () => {
    // 2027-01-17 read as UTC midnight is 16 January in New York (Jest zone): the text must say 17.
    failFirst(() =>
      problem(422, "OUTSIDE_BOOKING_WINDOW", {
        bookingWindowDays: 60,
        lastBookableDate: "2027-01-17",
      }),
    );
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(/\b17\b/);
    expect(alert).not.toHaveTextContent(/\b16\b/);
  });

  it("the force button has its own name, different from the submit's, and a 44 pt target", async () => {
    failFirst(() => problem(422, "SLOT_NOT_BOOKABLE"));
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    const button = screen.getByRole("button", { name: t("reservations:new.force") });
    expect(t("reservations:new.force")).not.toBe(submitName());
    const style = StyleSheet.flatten(button.props.style) as { minHeight?: number; height?: number };
    expect(Math.max(style.minHeight ?? 0, style.height ?? 0)).toBeGreaterThanOrEqual(44);
  });

  it("a second press on the force button while it is pending sends nothing more", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const bodies = mockCreateReservation(async (body, n) => {
      if (n === 1) return problem(422, "SLOT_NOT_BOOKABLE");
      await gate;
      return createdItem(body);
    });
    const { onSaved } = await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    await fireEvent.press(forceButton() as NonNullable<ReturnType<typeof forceButton>>);
    await waitFor(() => expect(bodies).toHaveLength(2));
    const again = forceButton();
    if (again !== null) await fireEvent.press(again);
    await settle();
    expect(bodies).toHaveLength(2);
    await act(async () => release());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies).toHaveLength(2);
  });

  const edits: [string, () => Promise<unknown>][] = [
    ["the name", () => fireEvent.changeText(nameInput(), "Anna Rossi")],
    ["the party", () => more(1)],
    ["the time", () => fireEvent.press(chip("2030"))],
    ["the area", () => chooseArea("OUTDOOR")],
    ["the e-mail", () => fireEvent.changeText(emailInput(), "anna@example.test")],
    [
      "a note",
      () => fireEvent.changeText(screen.getByLabelText(t("reservations:new.notes.guest")), "Hi"),
    ],
    ["the guest language", () => fireEvent.press(language("en"))],
  ];

  it.each(edits)(
    "editing %s removes the force button and the next save has no force",
    async (_n, edit) => {
      const bodies = failFirst(() => problem(422, "SLOT_NOT_BOOKABLE"));
      const { onSaved } = await renderForm({
        areas: [areaFixture, outdoorAreaFixture],
        tables: [tableFixture],
      });
      await fillBooking();
      await fireEvent.press(submit());
      await screen.findByTestId("new-reservation-form-error");
      expect(forceButton()).toBeOnTheScreen();

      await edit();
      expect(forceButton()).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();

      await fireEvent.press(submit());
      await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
      expect(bodies).toHaveLength(2);
      expect(bodies[1].force).not.toBe(true);
    },
  );

  it("switching to walk-in after a 422 also removes the offer", async () => {
    failFirst(() => problem(422, "SLOT_NOT_BOOKABLE"));
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    await chooseMode("walkIn");
    expect(forceButton()).toBeNull();
  });

  it("a forced retry that is refused by another 422 offers the force button again, once per save", async () => {
    const bodies = mockCreateReservation((body, n) =>
      n <= 2 ? problem(422, "SLOT_NOT_BOOKABLE") : createdItem(body),
    );
    const { onSaved } = await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    await fireEvent.press(forceButton() as NonNullable<ReturnType<typeof forceButton>>);
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1].force).toBe(true);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("the save outcome is written to the polite status region; empty before any save", async () => {
    failFirst(() => problem(422, "SLOT_NOT_BOOKABLE"));
    await renderForm();
    expect(status()).not.toHaveTextContent(/\S/);
    expect(status().props.accessibilityLiveRegion).toBe("polite");
    await fillBooking();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    expect(status()).toHaveTextContent(/\S/);
  });
});

describe("NewReservationForm 409 SLOT_TAKEN (task 05-05 AC 3)", () => {
  it("shows its message, never the force button, and keeps the input", async () => {
    const bodies = mockCreateReservation(() => problem(409, "SLOT_TAKEN"));
    const { onSaved } = await renderForm(TABLE_PROPS);
    await fillBooking();
    await fireEvent.press(tableOption("T2"));
    await fireEvent.press(submit());

    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:new.errors.SLOT_TAKEN"), { exact: false });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(forceButton()).toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
    expect(bodies).toHaveLength(1);
    expect(nameInput()).toHaveDisplayValue("Anna Verdi");
    expect(chip("2000")).toBeChecked();
    expect(tableOption("T2")).toBeChecked();
    expect(status()).toHaveTextContent(/\S/);
  });

  it("also after a forced retry: 422, force, 409 -> its message and no force button", async () => {
    const bodies = mockCreateReservation((body, n) => {
      if (n === 1)
        return problem(422, "PARTY_SIZE_NOT_ALLOWED", { minPartySize: 1, maxPartySize: 2 });
      if (n === 2) return problem(409, "SLOT_TAKEN");
      return createdItem(body);
    });
    const { onSaved } = await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    await fireEvent.press(forceButton() as NonNullable<ReturnType<typeof forceButton>>);

    await waitFor(() => expect(bodies).toHaveLength(2));
    await waitFor(() =>
      expect(formError()).toHaveTextContent(t("reservations:new.errors.SLOT_TAKEN"), {
        exact: false,
      }),
    );
    expect(bodies[1]).toEqual({ ...bodies[0], force: true });
    expect(forceButton()).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(nameInput()).toHaveDisplayValue("Anna Verdi");

    // The next save, with nothing edited, is a normal one: no force.
    await fireEvent.press(submit());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies).toHaveLength(3);
    expect(bodies[2].force).not.toBe(true);
  });
});

describe("NewReservationForm other failures (task 05-05 AC 5, 6)", () => {
  it("403 FORBIDDEN shows the common message, no force button", async () => {
    mockCreateReservation(() => problem(403, "FORBIDDEN"));
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.FORBIDDEN"), { exact: false });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(forceButton()).toBeNull();
    expect(status()).toHaveTextContent(/\S/);
  });

  it("404 with a chosen table: its message, the choice cleared, no force, input kept", async () => {
    const bodies = mockCreateReservation(() => problem(404, "NOT_FOUND"));
    await renderForm(TABLE_PROPS);
    await fillBooking();
    await fireEvent.press(tableOption("T2"));
    await fireEvent.press(submit());

    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("reservations:new.errors.NOT_FOUND"), { exact: false });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(forceButton()).toBeNull();
    expect(autoTable()).toBeChecked();
    expect(nameInput()).toHaveDisplayValue("Anna Verdi");
    expect(status()).toHaveTextContent(/\S/);
    expect(bodies).toHaveLength(1);
  });

  it("500 shows the generic message with the trace id", async () => {
    mockCreateReservation(() => problem(500, "INTERNAL_ERROR", { traceId: "trace-500-x" }));
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(alert).toHaveTextContent("trace-500-x", { exact: false });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(forceButton()).toBeNull();
    expect(status()).toHaveTextContent(/\S/);
  });

  it("429 and an unknown 4xx are generic too, with no force", async () => {
    mockCreateReservation(() => problem(429, "TOO_MANY_REQUESTS", { traceId: "trace-429-x" }));
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(alert).toHaveTextContent("trace-429-x", { exact: false });
    expect(forceButton()).toBeNull();
  });

  it("a 400 on a field the form does not know is a form alert, not a field error", async () => {
    mockCreateReservation(() =>
      problem(400, "VALIDATION_ERROR", { errors: [{ field: "somethingNew", message: "bad" }] }),
    );
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    const alert = await screen.findByTestId("new-reservation-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(forceButton()).toBeNull();
  });

  it("a network failure shows the offline banner only: no form alert, input kept, submit usable", async () => {
    mockCreateReservation(() => Response.error());
    const { onSaved } = await renderForm();
    await fillBooking();
    await fireEvent.press(submit());

    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-form-error")).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1); // the banner
    expect(forceButton()).toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
    expect(nameInput()).toHaveDisplayValue("Anna Verdi");
    expect(isDisabled(submit())).toBe(false);
  });

  it("one alert at a time: a new failure replaces the previous one", async () => {
    mockCreateReservation((_body, n) =>
      n === 1 ? problem(422, "SLOT_NOT_BOOKABLE") : problem(409, "SLOT_TAKEN"),
    );
    await renderForm();
    await fillBooking();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    expect(screen.getAllByRole("alert")).toHaveLength(1);

    await fireEvent.press(forceButton() as NonNullable<ReturnType<typeof forceButton>>);
    await waitFor(() =>
      expect(formError()).toHaveTextContent(t("reservations:new.errors.SLOT_TAKEN"), {
        exact: false,
      }),
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getAllByTestId("new-reservation-form-error")).toHaveLength(1);
  });
});

describe("NewReservationForm today's slots follow the clock (task 05-04 review)", () => {
  it("a slot that falls into the past while the form is open disappears", async () => {
    await renderForm();
    expect(chip("1930")).toBeOnTheScreen(); // 19:10 in Rome
    await fireEvent.press(chip("1930"));
    expect(chip("1930")).toBeChecked();

    // 19:35 in Rome, then a minute passes.
    await act(async () => {
      jest.setSystemTime(new Date("2026-12-03T18:35:00Z"));
      await jest.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.queryByTestId("new-reservation-slot-1930")).toBeNull();
    expect(screen.queryByTestId("new-reservation-slot-2000")).toBeOnTheScreen();
    // The chosen slot went with it: nothing stays checked.
    expect(
      within(screen.getByTestId("new-reservation-slots"))
        .getAllByRole("radio")
        .filter((r) => (r.props.accessibilityState as { checked?: boolean })?.checked === true),
    ).toHaveLength(0);
  });

  it("a vanished chosen slot also removes the force offer of an earlier 422", async () => {
    failFirst(() => problem(422, "SLOT_NOT_BOOKABLE"));
    await renderForm();
    await fireEvent.press(chip("1930"));
    await fillGuest();
    await fireEvent.press(submit());
    await screen.findByTestId("new-reservation-form-error");
    expect(forceButton()).toBeOnTheScreen();

    await act(async () => {
      jest.setSystemTime(new Date("2026-12-03T18:35:00Z"));
      await jest.advanceTimersByTimeAsync(60_000);
    });
    expect(forceButton()).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
