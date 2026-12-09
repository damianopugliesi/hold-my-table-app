/**
 * Task 05b-03 (docs/tasks/05b-fixes-03-walk-in-guest.md AC 1-6; chapter 05b Shared conventions:
 * i18n, testIDs). Backend AC E8-7 (manager create, walk-in needs `fullName` or `phone`).
 * Same props and testIDs as NewReservationForm.test.tsx, plus `new-reservation-add-contacts`
 * (button named `new.guest.addContacts`).
 *
 * Labels are matched by the i18n base name plus `new.guest.optional`, whatever the phrasing.
 */
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { i18n } from "@/i18n";
import { settle } from "@/test/act";
import { nameContaining, nameStarting } from "@/test/names";
import { renderWithSession } from "@/test/renderWithSession";
import { mockCreateReservation } from "@/test/reservationHandlers";
import {
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  rollingShift,
  tableFixture,
} from "@/test/setupHandlers";

import { NewReservationForm } from "./NewReservationForm";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

// Thursday 2026-12-03, 19:10 in Rome.
const NOW = new Date("2026-12-03T18:10:00Z");

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

async function renderForm() {
  const onSaved = jest.fn();
  const view = await renderWithSession(
    <NewReservationForm
      shifts={[rollingShift({ dayOfWeek: 4 }), rollingShift({ dayOfWeek: 5 })]}
      areas={[areaFixture, counterAreaFixture]}
      tables={[tableFixture, counterTableFixture]}
      timezone="Europe/Rome"
      defaultLocale="it"
      onSaved={onSaved}
    />,
  );
  return { ...view, onSaved };
}

const g = (key: string) => t(`reservations:new.guest.${key}`);
const submit = (mode: "booking" | "walkIn") =>
  screen.getByRole("button", { name: t(`reservations:new.submit.${mode}`) });
const chooseMode = (mode: "booking" | "walkIn") =>
  fireEvent.press(
    within(screen.getByTestId("new-reservation-mode")).getByRole("radio", {
      name: t(`reservations:new.mode.${mode}`),
    }),
  );
const nameInput = () => screen.getByLabelText(nameStarting(g("name")));
const emailInput = () => screen.getByLabelText(nameStarting(g("email")));
const numberInput = () =>
  within(screen.getByTestId("new-reservation-phone")).getByLabelText(nameStarting(g("phone")));
const codeInput = () =>
  within(screen.getByTestId("new-reservation-phone")).getByLabelText(g("countryCode"));
const addContacts = () => screen.queryByTestId("new-reservation-add-contacts");
const languageRadio = () =>
  screen.queryByRole("radio", { name: t("reservations:new.language.en") });
const phoneVisible = () => screen.queryByTestId("new-reservation-phone") !== null;
const emailVisible = () => screen.queryByLabelText(nameStarting(g("email"))) !== null;

describe("walk-in with no guest data (AC 1, 2)", () => {
  it("is sent with the placeholder name, null phone and e-mail, and comes back SEATED", async () => {
    const bodies = mockCreateReservation();
    const { onSaved } = await renderForm();
    await chooseMode("walkIn");
    await fireEvent.press(submit("walkIn"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies).toHaveLength(1);
    expect(bodies[0].walkIn).toBe(true);
    expect(bodies[0].guest).toEqual({
      fullName: t("reservations:new.guest.walkInName"),
      phone: null,
      email: null,
    });
    expect(g("walkInName")).toBe("Walk-in");
    expect(onSaved.mock.calls[0][0]).toMatchObject({ status: "SEATED" });
  });

  it("shows no name-or-phone error on a walk-in", async () => {
    mockCreateReservation();
    await renderForm();
    await chooseMode("walkIn");
    await fireEvent.press(submit("walkIn"));
    await settle();
    expect(screen.queryByText(t("reservations:new.validation.nameOrPhoneRequired"))).toBeNull();
  });

  it("with a name sends that name", async () => {
    const bodies = mockCreateReservation();
    const { onSaved } = await renderForm();
    await chooseMode("walkIn");
    await fireEvent.changeText(nameInput(), "Luca");
    await fireEvent.press(submit("walkIn"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies[0].guest).toEqual({ fullName: "Luca", phone: null, email: null });
  });

  it("with only a phone (added through Aggiungi contatti) sends fullName null and the phone", async () => {
    const bodies = mockCreateReservation();
    const { onSaved } = await renderForm();
    await chooseMode("walkIn");
    await fireEvent.press(addContacts()!);
    await fireEvent.changeText(codeInput(), "39");
    await fireEvent.changeText(numberInput(), "333 123 4567");
    await fireEvent.press(submit("walkIn"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies[0].guest).toEqual({ fullName: null, phone: "+393331234567", email: null });
  });

  it("an invalid phone typed on a walk-in still blocks the save", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await chooseMode("walkIn");
    await fireEvent.press(addContacts()!);
    await fireEvent.changeText(numberInput(), "12");
    await fireEvent.press(submit("walkIn"));
    await settle();
    expect(bodies).toHaveLength(0);
    expect(screen.getByText(t("reservations:new.validation.phoneInvalid"))).toBeOnTheScreen();
  });
});

describe("booking still needs a name or a phone (AC 3)", () => {
  it("shows the error on both fields and sends nothing", async () => {
    const bodies = mockCreateReservation();
    await renderForm();
    await fireEvent.press(screen.getByTestId("new-reservation-slot-2000"));
    await fireEvent.press(submit("booking"));
    await settle();
    expect(bodies).toHaveLength(0);
    expect(nameInput().props["aria-invalid"]).toBe(true);
    expect(numberInput().props["aria-invalid"]).toBe(true);
    expect(
      screen.getAllByText(t("reservations:new.validation.nameOrPhoneRequired")).length,
    ).toBeGreaterThan(0);
  });
});

describe("optional labels and helper (AC 4)", () => {
  const optional = () => g("optional");

  it("phone and e-mail are labelled optional in booking mode", async () => {
    await renderForm();
    expect(
      within(screen.getByTestId("new-reservation-phone")).getByText(
        nameContaining(g("phone"), optional()),
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText(nameContaining(g("email"), optional()))).toBeOnTheScreen();
  });

  it("phone and e-mail are labelled optional in walk-in mode once contacts are open", async () => {
    await renderForm();
    await chooseMode("walkIn");
    await fireEvent.press(addContacts()!);
    expect(
      within(screen.getByTestId("new-reservation-phone")).getByText(
        nameContaining(g("phone"), optional()),
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText(nameContaining(g("email"), optional()))).toBeOnTheScreen();
  });

  it("the name is required-looking in booking and optional in walk-in", async () => {
    await renderForm();
    expect(nameInput().props.accessibilityLabel).not.toContain(optional());
    await chooseMode("walkIn");
    expect(nameInput().props.accessibilityLabel).toContain(optional());
    await chooseMode("booking");
    expect(nameInput().props.accessibilityLabel).not.toContain(optional());
  });

  it("the name-or-phone helper shows under the guest group in booking mode only", async () => {
    await renderForm();
    const guest = () => within(screen.getByTestId("new-reservation-guest"));
    expect(guest().getByText(g("nameOrPhoneHint"))).toBeOnTheScreen();
    await chooseMode("walkIn");
    expect(screen.queryByText(g("nameOrPhoneHint"))).toBeNull();
    await chooseMode("booking");
    expect(guest().getByText(g("nameOrPhoneHint"))).toBeOnTheScreen();
  });
});

describe("walk-in hides the contacts behind Aggiungi contatti (AC 5)", () => {
  it("phone, e-mail and language are not rendered until the button is pressed", async () => {
    await renderForm();
    expect(addContacts()).toBeNull(); // booking: everything is visible, no button
    await chooseMode("walkIn");
    expect(phoneVisible()).toBe(false);
    expect(emailVisible()).toBe(false);
    expect(languageRadio()).toBeNull();
    expect(nameInput()).toBeOnTheScreen();

    await fireEvent.press(addContacts()!);
    expect(phoneVisible()).toBe(true);
    expect(emailVisible()).toBe(true);
    expect(languageRadio()).toBeOnTheScreen();
    expect(addContacts()).toBeNull();
  });

  it("the button is named and 44 pt", async () => {
    await renderForm();
    await chooseMode("walkIn");
    const button = screen.getByRole("button", { name: g("addContacts") });
    expect(button).toBe(addContacts());
    const style = StyleSheet.flatten(button.props.style) as { minHeight?: number; height?: number };
    expect(Math.max(style.minHeight ?? 0, style.height ?? 0)).toBeGreaterThanOrEqual(44);
  });

  it("once opened the contacts stay open across mode switches", async () => {
    await renderForm();
    await chooseMode("walkIn");
    await fireEvent.press(addContacts()!);
    await chooseMode("booking");
    await chooseMode("walkIn");
    expect(phoneVisible()).toBe(true);
    expect(emailVisible()).toBe(true);
    expect(addContacts()).toBeNull();
  });
});

describe("switching mode keeps the typed values (AC 6)", () => {
  async function typeAll() {
    await fireEvent.changeText(nameInput(), "Anna Verdi");
    await fireEvent.changeText(codeInput(), "39");
    await fireEvent.changeText(numberInput(), "333 123 4567");
    await fireEvent.changeText(emailInput(), "anna@example.test");
  }

  it("booking, walk-in, booking: name, phone and e-mail are still there", async () => {
    await renderForm();
    await typeAll();
    await chooseMode("walkIn");
    await chooseMode("booking");
    expect(nameInput().props.value).toBe("Anna Verdi");
    expect(codeInput().props.value).toBe("39");
    expect(numberInput().props.value).toBe("333 123 4567");
    expect(emailInput().props.value).toBe("anna@example.test");
  });

  it("values typed in booking are sent by the walk-in, even with the contacts closed", async () => {
    const bodies = mockCreateReservation();
    const { onSaved } = await renderForm();
    await typeAll();
    await chooseMode("walkIn");
    expect(phoneVisible()).toBe(false);
    await fireEvent.press(submit("walkIn"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(bodies[0].walkIn).toBe(true);
    expect(bodies[0].guest).toEqual({
      fullName: "Anna Verdi",
      phone: "+393331234567",
      email: "anna@example.test",
    });
  });

  it("the typed values show again when the contacts are opened", async () => {
    await renderForm();
    await typeAll();
    await chooseMode("walkIn");
    await fireEvent.press(addContacts()!);
    expect(numberInput().props.value).toBe("333 123 4567");
    expect(emailInput().props.value).toBe("anna@example.test");
  });
});

describe("a walk-in blocked by a hidden contact error opens the contacts (review note 1)", () => {
  it.each([
    ["phone", () => fireEvent.changeText(numberInput(), "12"), "phoneInvalid"],
    ["e-mail", () => fireEvent.changeText(emailInput(), "not-an-email"), "emailInvalid"],
  ])(
    "an invalid %s typed in booking: the submit opens the contacts and sends nothing",
    async (_n, type, key) => {
      const bodies = mockCreateReservation();
      await renderForm();
      await fireEvent.changeText(nameInput(), "Anna");
      await type();
      await chooseMode("walkIn");
      expect(addContacts()).not.toBeNull();
      expect(phoneVisible()).toBe(false);

      await fireEvent.press(submit("walkIn"));
      await settle();

      expect(bodies).toHaveLength(0);
      expect(addContacts()).toBeNull();
      expect(phoneVisible()).toBe(true);
      expect(emailVisible()).toBe(true);
      expect(screen.getByText(t(`reservations:new.validation.${key}`))).toBeOnTheScreen();
    },
  );

  it("a valid walk-in leaves the contacts closed", async () => {
    mockCreateReservation();
    const { onSaved } = await renderForm();
    await chooseMode("walkIn");
    await fireEvent.press(submit("walkIn"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(addContacts()).not.toBeNull();
    expect(phoneVisible()).toBe(false);
  });
});
