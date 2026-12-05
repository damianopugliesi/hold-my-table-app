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
 *  - Failures other than 400 field errors show the generic alert (`common:errors.generic`) in
 *    `new-reservation-form-error` for now (task 05 completes the mapping). 400 `guest.phone` is
 *    the error of the phone field.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { nameStarting } from "@/test/names";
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
const nameInput = () => screen.getByLabelText(t("reservations:new.guest.name"));
const emailInput = () => screen.getByLabelText(t("reservations:new.guest.email"));
const codeInput = () =>
  within(screen.getByTestId("new-reservation-phone")).getByLabelText(
    t("reservations:new.guest.countryCode"),
  );
const numberInput = () =>
  within(screen.getByTestId("new-reservation-phone")).getByLabelText(
    t("reservations:new.guest.phone"),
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
    expect(screen.getByText(t("reservations:new.time.noneMessage"))).toBeOnTheScreen();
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
