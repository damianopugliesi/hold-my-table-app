/**
 * Task 05-08 (ADR 008): on the web each field error of the new reservation form is linked to its
 * input. Server `400` field errors (`docs/api-contract/notes.md`, the form maps `guest.fullName`,
 * `guest.email`, `guestNotes`, `partySize` to their fields) give every text field an error.
 *
 * Expected: the input (name, e-mail, guest notes) has `aria-describedby` and `aria-errormessage`,
 * equal, naming the id (`id` or `nativeID` prop) of the element holding the error text. For the
 * party stepper the link sits on an element inside the `new-reservation-party` container (the
 * value text or the stepper row: the test accepts any host inside it). Without an error the
 * attributes are absent. All ids are different. On native nothing changes.
 */
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";

import { i18n } from "@/i18n";
import { nameStarting } from "@/test/names";
import { problem } from "@/test/problem";
import { renderWithSession } from "@/test/renderWithSession";
import { mockCreateReservation } from "@/test/reservationHandlers";
import { areaFixture, rollingShift, tableFixture } from "@/test/setupHandlers";
import { installWebDocument } from "@/test/webKeyboard";

import { NewReservationForm } from "./NewReservationForm";

const t = (key: string) => String(i18n.t(key as never));
const globals = globalThis as unknown as Record<string, unknown>;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-03T18:10:00Z"));
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
  delete globals.document;
  delete globals.window;
  jest.restoreAllMocks();
});

async function renderForm() {
  return renderWithSession(
    <NewReservationForm
      shifts={[rollingShift({ dayOfWeek: 4 })]}
      areas={[areaFixture]}
      tables={[tableFixture]}
      timezone="Europe/Rome"
      defaultLocale="it"
      onSaved={jest.fn()}
    />,
  );
}

const idOf = (node: TestInstance): unknown => node.props.id ?? node.props.nativeID;
const allNodes = () => {
  const root = screen.getByTestId("new-reservation-form");
  return [root, ...root.queryAll(() => true)];
};
const nameInput = () => screen.getByLabelText(nameStarting(t("reservations:new.guest.name")));
const emailInput = () => screen.getByLabelText(nameStarting(t("reservations:new.guest.email")));
const notesInput = () => screen.getByLabelText(t("reservations:new.notes.guest"));
const partyHosts = () => {
  const root = screen.getByTestId("new-reservation-party");
  return [root, ...root.queryAll(() => true)];
};

function linkedTo(input: TestInstance, text: string): unknown {
  const describedBy = input.props["aria-describedby"];
  expect(typeof describedBy).toBe("string");
  expect(describedBy).not.toBe("");
  expect(input.props["aria-errormessage"]).toBe(describedBy);
  const targets = allNodes().filter((node) => idOf(node) === describedBy && node !== input);
  expect(targets.length).toBeGreaterThan(0);
  expect(targets[0]).toHaveTextContent(text);
  return describedBy;
}

async function walkInWithServerErrors() {
  mockCreateReservation(() =>
    problem(400, "VALIDATION_ERROR", {
      errors: [
        { field: "guest.fullName", message: "name is too short" },
        { field: "guest.email", message: "email is not valid" },
        { field: "guestNotes", message: "notes are too long" },
        { field: "partySize", message: "party is too big" },
      ],
    }),
  );
  await renderForm();
  await fireEvent.press(
    within(screen.getByTestId("new-reservation-mode")).getByRole("radio", {
      name: t("reservations:new.mode.walkIn"),
    }),
  );
  await fireEvent.press(screen.getByTestId("new-reservation-add-contacts"));
  await fireEvent.changeText(nameInput(), "A");
  await fireEvent.changeText(
    within(screen.getByTestId("new-reservation-phone")).getByLabelText(
      nameStarting(t("reservations:new.guest.phone")),
    ),
    "333 123 4567",
  );
  await fireEvent.press(screen.getByRole("button", { name: t("reservations:new.submit.walkIn") }));
  await screen.findByText("name is too short");
}

describe("NewReservationForm web error links (task 05-08)", () => {
  beforeEach(() => {
    installWebDocument();
  });

  it("no field is linked before an error", async () => {
    await renderForm();
    for (const input of [nameInput(), emailInput(), notesInput()]) {
      expect(input.props["aria-describedby"]).toBeUndefined();
      expect(input.props["aria-errormessage"]).toBeUndefined();
    }
    for (const node of partyHosts()) {
      expect(node.props["aria-describedby"]).toBeUndefined();
      expect(node.props["aria-errormessage"]).toBeUndefined();
    }
  });

  it("name, e-mail, notes and the party value point at their own error text, with unique ids", async () => {
    await walkInWithServerErrors();
    const ids = [
      linkedTo(nameInput(), "name is too short"),
      linkedTo(emailInput(), "email is not valid"),
      linkedTo(notesInput(), "notes are too long"),
    ];
    const party = partyHosts().find((node) => node.props["aria-describedby"] !== undefined);
    expect(party).toBeDefined();
    ids.push(linkedTo(party as TestInstance, "party is too big"));
    expect(new Set(ids).size).toBe(ids.length);
    // The internal notes field has no error: no link.
    const internal = screen.getByLabelText(t("reservations:new.notes.internal"));
    expect(internal.props["aria-describedby"]).toBeUndefined();
  });

  it("the link goes away when the error is cleared by editing", async () => {
    await walkInWithServerErrors();
    expect(nameInput().props["aria-describedby"]).toBeDefined();
    await fireEvent.changeText(nameInput(), "Anna Verdi");
    await waitFor(() => expect(screen.queryByText("name is too short")).toBeNull());
    expect(nameInput().props["aria-describedby"]).toBeUndefined();
    expect(nameInput().props["aria-errormessage"]).toBeUndefined();
  });
});
